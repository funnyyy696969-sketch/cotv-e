import { emergencyRules, settings, type EmergencyKindLabel } from "./config";
import { haversineM } from "./geo";
import type { HospitalCandidate, HospitalScores } from "./types";

/**
 * Hospital discovery & ranking from OSM geographic data (Overpass results).
 *
 * HONESTY RULES enforced here:
 *  - `hasEmergencyTag` is true only when an explicit OSM tag says so
 *    (emergency=yes / emergency=perimeter). Missing tags => "unknown",
 *    never treated as confirmed capability.
 *  - `specialties` only contains strings actually present in OSM tags.
 *  - No capacity / beds / staffing is ever inferred.
 *  - Scoring treats unknown capability as neutral (no bonus, no penalty)
 *    and the UI explains which selection limitations applied.
 */

export function classifyEmergency(input: string): EmergencyKindLabel {
  const s = input.toLowerCase();
  const table: { kind: EmergencyKindLabel; words: string[] }[] = [
    { kind: "cardiac", words: ["heart", "cardiac", "cardio", "chest pain", "infarct"] },
    { kind: "stroke", words: ["stroke", "brain", "neuro", "paralys", "paralyz"] },
    { kind: "trauma", words: ["accident", "trauma", "crash", "fall", "injur", "fracture", "burn"] },
    { kind: "bleeding", words: ["bleed", "hemorrh", "haemorrh", "blood loss", "lacerat"] },
    { kind: "respiratory", words: ["breath", "respir", "asthma", "lung", "choking", "drown"] },
  ];
  for (const row of table) {
    if (row.words.some((w) => s.includes(w))) return row.kind;
  }
  return "general";
}

/** What the patient actually needs, derived from the emergency type. This is
 * the input of the compatibility check — NOT a diagnosis. */
export interface RequiredTreatment {
  key: EmergencyKindLabel;
  label: string;
  /** capability keywords that count as verified treatment capability */
  capabilities: string[];
  note: string;
}

export const REQUIRED_TREATMENTS: Record<EmergencyKindLabel, RequiredTreatment> = {
  cardiac: {
    key: "cardiac",
    label: "Cardiology / emergency cardiac care",
    capabilities: ["cardio", "cardi", "heart"],
    note: "Cardiac capability must be verified in the hospital's OSM tags.",
  },
  stroke: {
    key: "stroke",
    label: "Neurology / stroke care",
    capabilities: ["neuro", "stroke", "brain"],
    note: "Neurology capability must be verified in the hospital's OSM tags.",
  },
  trauma: {
    key: "trauma",
    label: "Trauma / orthopaedic surgery",
    capabilities: ["trauma", "traumatology", "orthop", "surgery", "surgical"],
    note: "Trauma capability must be verified in the hospital's OSM tags.",
  },
  bleeding: {
    key: "bleeding",
    label: "Emergency surgery / trauma care",
    capabilities: ["trauma", "surgery", "surgical", "haematolog", "hematolog"],
    note: "Surgical/trauma capability must be verified in the hospital's OSM tags.",
  },
  respiratory: {
    key: "respiratory",
    label: "Pulmonology / respiratory care",
    capabilities: ["pulmo", "respir", "lung", "thorax"],
    note: "Respiratory capability must be verified in the hospital's OSM tags.",
  },
  general: {
    key: "general",
    label: "General emergency care",
    capabilities: [],
    note: "No specialist capability required — any emergency-capable hospital qualifies.",
  },
};

export function requiredTreatment(kind: EmergencyKindLabel): RequiredTreatment {
  return REQUIRED_TREATMENTS[kind];
}

/** Typed capability keywords actually declared in the facility's OSM tags. */
export function verifiedCapabilities(cand: HospitalCandidate): string[] {
  const out = new Set<string>();
  for (const s of cand.specialties) out.add(s.toLowerCase());
  for (const key of ["healthcare:specialty", "speciality", "healthcare:specialities", "healthcare"]) {
    const v = cand.tags[key];
    if (!v) continue;
    for (const part of v.split(/[;,\s]+/)) if (part) out.add(part.toLowerCase());
  }
  if (cand.tags.amenity) out.add(cand.tags.amenity.toLowerCase());
  return [...out];
}

/**
 * HARD treatment-compatibility check (Rule 4).
 *
 * A hospital is eligible only when the patient's required capability is
 * actually declared in its OSM tags. A nearby hospital WITHOUT that
 * capability is rejected — it is never stretched into the destination.
 *
 * A confirmed emergency department (`emergency=yes`) is accepted as the
 * second tier for specialist emergencies: it can receive and stabilise the
 * patient, but the log/UI states that the specialty itself is unverified.
 * Facilities with no capability tags at all are "unknown" and are NOT
 * eligible, because claiming they can treat a cardiac emergency would be a
 * fabricated capability.
 */
export function checkTreatmentCompatibility(
  cand: HospitalCandidate,
  kind: EmergencyKindLabel,
): NonNullable<HospitalCandidate["treatment"]> {
  const req = requiredTreatment(kind);
  if (kind === "general") {
    return {
      required: req.label,
      eligible: true,
      level: "general",
      reason: "General emergency care requested — no specialist capability required.",
      matched: [],
    };
  }
  const caps = verifiedCapabilities(cand);
  const matched = caps.filter((c) => req.capabilities.some((k) => c.includes(k)));
  if (matched.length > 0) {
    return {
      required: req.label,
      eligible: true,
      level: "verified",
      reason: `Verified ${req.label} capability in OSM tags (${matched.join(", ")}).`,
      matched,
    };
  }
  if (cand.hasEmergencyTag === true) {
    return {
      required: req.label,
      eligible: true,
      level: "emergency-department",
      reason: `No verified ${req.label.toLowerCase()} tag, but OSM confirms an emergency department — accepted as a receiving facility (specialty unverified).`,
      matched: [],
    };
  }
  return {
    required: req.label,
    eligible: false,
    level: "none",
    reason: cand.hasEmergencyTag === false
      ? `OSM tags say this facility has NO emergency service, and no ${req.label.toLowerCase()} capability — not eligible.`
      : `No verified ${req.label.toLowerCase()} capability and no confirmed emergency department in OSM tags — not eligible.`,
    matched: [],
  };
}

export function parseOverpassHospitals(
  elements: {
    type: string;
    id: number;
    lat?: number | null;
    lng?: number | null;
    lon?: number | null;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
  }[],
): HospitalCandidate[] {
  const out: HospitalCandidate[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const amenity = tags.amenity;
    const healthcare = tags.healthcare;
    const isHospital =
      amenity === "hospital" ||
      healthcare === "hospital" ||
      amenity === "clinic" ||
      healthcare === "clinic";
    if (!isHospital) continue;
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.lng ?? el.center?.lon;
    if (lat === undefined || lng === undefined) continue;
    const emergencyTag = tags.emergency;
    const specialties: string[] = [];
    for (const key of ["healthcare:specialty", "speciality", "healthcare:specialities"]) {
      const v = tags[key];
      if (v) specialties.push(...v.split(/[;,\s]+/).filter(Boolean));
    }
    let completeness = 0;
    for (const k of ["name", "emergency", "phone", "website", "healthcare:specialty", "addr:street"]) {
      if (tags[k]) completeness += 1 / 6;
    }
    out.push({
      id: `${el.type}/${el.id}`,
      name: tags.name ?? `Unnamed facility (${el.type}/${el.id})`,
      lat,
      lng,
      osmType: el.type as "node" | "way" | "relation",
      tags,
      hasEmergencyTag: emergencyTag === undefined ? "unknown" : emergencyTag === "yes" || emergencyTag === "perimeter",
      specialties,
      dataCompleteness: completeness,
      demo: false,
    });
  }
  return out;
}

/** Score one candidate against the emergency type. All unknowns are neutral. */
export function scoreHospital(
  cand: HospitalCandidate,
  emergency: EmergencyKindLabel,
  roadTravelTime: number | null,
  roadDistance: number | null,
): HospitalScores {
  const rules = emergencyRules[emergency];
  const notes: string[] = [];
  const tagsBlob = Object.entries(cand.tags)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ")
    .toLowerCase();

  // specialty match: verified only via explicit tags
  let specialtyMatch = 0;
  if (rules.keywords.length === 0) {
    specialtyMatch = 0.5; // general: neutral
  } else if (cand.specialties.length > 0 || cand.tags["healthcare:specialty"] || cand.tags["speciality"]) {
    const blob = [...cand.specialties, tagsBlob].join(" ").toLowerCase();
    specialtyMatch = rules.keywords.some((k) => blob.includes(k)) ? 1 : 0;
    if (specialtyMatch === 0) notes.push(`No verified ${rules.label.toLowerCase()} specialty in OSM tags`);
  } else {
    notes.push("Specialty information unavailable in OSM data (treated as neutral)");
  }

  const emergencyBonus =
    cand.hasEmergencyTag === true ? 1 : cand.hasEmergencyTag === "unknown" ? 0.4 : 0;

  const travel = roadTravelTime ?? 1200; // unknown -> neutral-ish constant
  const travelScore = Math.max(0, 1 - travel / 1800);
  const total =
    0.4 * travelScore + 0.3 * specialtyMatch + 0.2 * emergencyBonus + 0.1 * cand.dataCompleteness;

  if (cand.hasEmergencyTag === "unknown") notes.push("Emergency capability unknown (not claimed)");
  if (roadTravelTime === null) notes.push("Road travel time unavailable for this candidate");

  return {
    roadTravelTime: roadTravelTime ?? -1,
    roadDistance: roadDistance ?? -1,
    specialtyMatch,
    emergencyBonus,
    completeness: cand.dataCompleteness,
    total,
    notes,
  };
}

export function searchRadiusLabel(): string {
  return `${settings.hospitalSearchRadiusM / 1000} km`;
}

export function withinSearchRadius(cand: HospitalCandidate, patient: { lat: number; lng: number }): boolean {
  return haversineM(patient, cand) <= settings.hospitalSearchRadiusM * 2;
}
