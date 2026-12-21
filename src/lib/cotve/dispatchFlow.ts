import {
  classifyEmergency,
  parseOverpassHospitals,
  scoreHospital,
  compareHospitals,
  requiredTreatment,
  checkTreatmentCompatibility,
} from "./hospitalDiscovery";
import { buildGraph, snapToRoad, insertAccessNode, validateNetwork, findHospitalGate, snapAtNode, type BuiltGraph } from "./network";
import { buildFootprints, type RawBuilding } from "./buildings";
import { astar, exitTimeFromSnap } from "./baselines";
import { settings, classifyCriticality, criticalityConfig, emergencyRules, type EmergencyKindLabel } from "./config";
import { hungarianMinCost } from "./assignment";
import { getController } from "./simulation";
import type { Classification, HospitalCandidate, LatLng, NetworkValidation } from "./types";
import type { QuickTrainResult } from "./ppo";
import { STUDY_CITY } from "./datasets/registry";
import {
  assignFleetToHospitals,
  baseFleetAtHospitals,
  type FleetPost,
  type FleetUnit,
} from "./fleet";

/** Everything the operator needs to see for one dispatch (requirement: the
 * emergency workflow must be readable without opening the logs). */
export interface DispatchPlan {
  emergencyText: string;
  patient: LatLng;
  requiredTreatment: string;
  requiredTreatmentNote: string;
  ambulanceId: string;
  ambulanceType: string;
  homeHospitalId: string;
  homeHospitalName: string;
  destinationHospitalId: string;
  destinationHospitalName: string;
  capabilityLevel: string;
  capabilityVerified: boolean;
  routeLabel: string;
  etaToPatientS: number | null;
  etaToHospitalS: number | null;
  eligibleHospitals: number;
  excludedHospitals: number;
  availableAmbulances: number;
}

export interface DispatchFlowResult {
  ok: boolean;
  error?: string;
  graph?: BuiltGraph;
  /** treatment hospital (final destination) */
  hospital?: HospitalCandidate;
  /** the home hospital of the dispatched ambulance (may equal `hospital`) */
  dispatchHospital?: HospitalCandidate;
  candidates?: HospitalCandidate[];
  training?: QuickTrainResult;
  classification?: Classification;
  validation?: NetworkValidation;
  /** SIMULATED fleet, based at hospitals on the built network */
  fleet?: FleetUnit[];
  ambulanceId?: string;
  requiredTreatment?: string;
  plan?: DispatchPlan;
}

interface FlowDeps {
  fetchHospitals: (args: { lat: number; lng: number; radiusM: number }) => Promise<
    | { ok: true; elements: { type: string; id: number; lat?: number | null; lng?: number | null; tags: Record<string, string> }[] }
    | { ok: false; error: string }
  >;
  fetchRoads: (args: { lat: number; lng: number; radiusM: number }) => Promise<
    | {
        ok: true;
        network: {
          ways: { id: number; nodes: { id: number; lat: number; lng: number }[]; oneway: boolean; type: string; maxspeed: number | null; lanes: number | null; privateAccess?: boolean }[];
          signals: { lat: number; lng: number }[];
          restrictions: { viaLat: number; viaLng: number; fromWay: number; toWay: number; restriction: string }[];
          source: "osm";
        };
        meta: { osmSignalNodes: number; turnRestrictions: number; fetchedAt: number; license: string; endpoint: string };
      }
    | { ok: false; error: string }
  >;
  saveManifest: (args: {
    kind: string; endpoint: string; license: string; lat: number; lng: number; radiusM: number;
    nodeCount: number; edgeCount: number; osmSignalNodes: number; studyCity: string;
  }) => Promise<unknown>;
  /** real OSM building footprints (optional) */
  fetchBuildings?: (args: { lat: number; lng: number; radiusM: number }) => Promise<
    | {
        ok: true;
        buildings: { id: number; ring: { lat: number; lng: number }[]; building: string; heightM: number | null; levels: number | null; name: string | null }[];
        meta: { count: number; fetchedAt: number; license: string; endpoint: string };
      }
    | { ok: false; error: string }
  >;
  /** configured escalation policy for uncertain classification */
  uncertainAsCritical?: boolean;
  /** optional scenario deadline budget B_i (s). Not a clinical threshold. */
  scenarioBudgetS?: number;
  /** allow the existing real network to be reused for a further emergency */
  reuseNetwork?: boolean;
}

const MAX_HOSPITALS = 8;

/**
 * Full dispatch pipeline — REAL OSM ROADS ONLY.
 *
 * Emergency → patient location → required treatment → hospitals with that
 * capability (hard filter) → hospitals with an available HOME-BASED
 * ambulance → real road travel time → best ambulance → route hospital →
 * patient → route patient → treatment hospital.
 *
 * There is no synthetic road grid and no fabricated hospital in this path.
 * If real OSM data cannot be loaded, the dispatch fails with an explicit
 * message instead of silently simulating somewhere else.
 */
export async function runDispatchFlow(
  patient: LatLng,
  emergencyText: string,
  deps: FlowDeps,
): Promise<DispatchFlowResult> {
  const ctrl = getController();
  const kind: EmergencyKindLabel = classifyEmergency(emergencyText);
  const req = requiredTreatment(kind);

  // ---- criticality classification (documented keyword policy) ----
  const base = classifyCriticality(emergencyText);
  const classification: Classification = deps.uncertainAsCritical && base.criticality === "uncertain"
    ? { ...base, notes: `${base.notes} — escalation policy ACTIVE: uncertain treated as critical` }
    : base;

  const reuse = deps.reuseNetwork !== false && ctrl.canReuseNetwork(patient) && ctrl.hospitalCache.length > 0;

  // ---- road network: REAL OSM, reused when it already covers this point ----
  let built: BuiltGraph | null = null;
  const hospitalsPromise = reuse
    ? null
    : deps
        .fetchHospitals({ lat: patient.lat, lng: patient.lng, radiusM: settings.hospitalSearchRadiusM })
        .catch((err: unknown) => ({ ok: false as const, error: err instanceof Error ? err.message : String(err) }));

  if (reuse) {
    built = { graph: ctrl.graph, projection: ctrl.projection };
    ctrl.log("network", `Reusing the existing real OSM road network centred at ${ctrl.graph.center.lat.toFixed(4)}, ${ctrl.graph.center.lng.toFixed(4)} — the new emergency is dispatched on the SAME graph as the running units.`);
  } else {
    try {
      const res = await deps.fetchRoads({ lat: patient.lat, lng: patient.lng, radiusM: settings.networkRadiusM });
      if (!res.ok) {
        return {
          ok: false,
          candidates: [],
          error: `Could not load the OpenStreetMap road network (${res.error}). The simulation only drives on real OSM roads — no synthetic grid is used. Check the connection and dispatch again.`,
        };
      }
      built = buildGraph(res.network, patient);
      const v = validateNetwork(built.graph);
      if (!v.ok) {
        return {
          ok: false,
          graph: built,
          candidates: [],
          error: `OpenStreetMap road network failed connectivity validation (${v.issues.map((i) => i.detail).join("; ")}) — no synthetic fallback is used. Pick a location nearer a connected road and dispatch again.`,
        };
      }
      ctrl.setup(built.graph, built.projection);
      ctrl.log("network", `OpenStreetMap road network: ${v.nodes} junctions, ${v.edges} directed segments with real geometry, ${built.graph.signalNodeCount} OSM signal locations, ${v.turnRestrictions} real turn restrictions (source: ${res.meta.endpoint})`);
      await deps.saveManifest({
        kind: "osm-roads", endpoint: res.meta.endpoint, license: res.meta.license,
        lat: patient.lat, lng: patient.lng, radiusM: settings.networkRadiusM,
        nodeCount: v.nodes, edgeCount: v.edges, osmSignalNodes: res.meta.osmSignalNodes, studyCity: STUDY_CITY,
      }).catch(() => undefined);

      // real OSM building footprints (optional decoration only)
      ctrl.buildings = [];
      if (deps.fetchBuildings) {
        try {
          const bres = await deps.fetchBuildings({ lat: patient.lat, lng: patient.lng, radiusM: settings.buildingRadiusM });
          if (bres.ok) {
            ctrl.buildings = buildFootprints(bres.buildings as RawBuilding[], built.projection, built.graph);
            const measured = ctrl.buildings.filter((b) => b.heightSource === "osm").length;
            ctrl.log("buildings", `Real OSM building footprints: ${ctrl.buildings.length} rendered (${measured} with measured height tags, ${ctrl.buildings.length - measured} estimated).`);
          } else {
            ctrl.log("buildings", `Building fetch failed (${bres.error}) — 3D view shows roads only (no fabricated buildings)`);
          }
        } catch (err) {
          ctrl.log("buildings", `Building fetch failed (${err instanceof Error ? err.message : String(err)}) — 3D view shows roads only (no fabricated buildings)`);
        }
      }
    } catch (err) {
      return {
        ok: false,
        candidates: [],
        error: `Could not build the OpenStreetMap road network (${err instanceof Error ? err.message : String(err)}). No synthetic grid is used.`,
      };
    }
  }

  const validation = validateNetwork(built.graph);
  for (const issue of validation.issues) ctrl.log("validate", `${issue.severity}: ${issue.detail}`);

  // ---- patient snapping to a REAL road ----
  const px = (patient.lng - built.projection.center.lng) * built.projection.mPerDegLng;
  const py = (patient.lat - built.projection.center.lat) * built.projection.mPerDegLat;
  const patientSnap = snapToRoad(built.graph, built.projection, px, py, settings.maxSnapM, (e) => !e.privateAccess);
  if (!patientSnap) {
    return {
      ok: false, graph: built, candidates: [],
      error: `No valid road route found: there is no public OSM road within ${settings.maxSnapM} m of the selected location. Place the emergency on or beside a public road and dispatch again.`,
    };
  }
  const patientAccessNode = insertAccessNode(built.graph, patientSnap, "patient-access");

  // ---- hospital discovery (real OSM only) ----
  let candidates: HospitalCandidate[] = [];
  if (reuse && ctrl.hospitalCache.length > 0) {
    candidates = ctrl.hospitalCache;
    ctrl.log("hospital", `Reusing ${candidates.length} OSM hospital candidates discovered for this road network.`);
  } else {
    const res = await hospitalsPromise!;
    if (res.ok) {
      candidates = parseOverpassHospitals(res.elements);
      ctrl.log("hospital", `OpenStreetMap hospital discovery: ${candidates.length} facilities in ${settings.hospitalSearchRadiusM} m.`);
    } else {
      return {
        ok: false, graph: built, candidates: [],
        error: `Hospital discovery failed (${res.error}). No hospital locations are invented, so the dispatch cannot continue — retry in a moment.`,
      };
    }
    ctrl.hospitalCache = candidates;
  }
  if (candidates.length === 0) {
    return {
      ok: false, graph: built, candidates: [],
      error: "No suitable hospital with the required treatment capability was found. OpenStreetMap lists no hospital or clinic near this location.",
    };
  }

  // ---- HARD capability filter (Rule 4) ----
  for (const c of candidates) c.treatment = checkTreatmentCompatibility(c, kind);
  let eligible = candidates.filter((c) => c.treatment!.eligible);
  let capabilityVerified = true;
  if (eligible.length === 0) {
    // No facility declares the required capability (common in OSM data). Fall
    // back ONLY to full hospitals with no explicit "no emergency service" tag,
    // and say plainly that the capability is unverified. Clinics are never
    // promoted to emergency destinations.
    const general = candidates.filter(
      (c) => c.tags.amenity === "hospital" && c.hasEmergencyTag !== false,
    );
    capabilityVerified = false;
    if (general.length === 0) {
      return {
        ok: false, graph: built, candidates,
        error: `No suitable hospital with the required treatment capability was found. ${candidates.length} facilities were checked; none declares ${req.label.toLowerCase()} capability or an emergency department.`,
      };
    }
    eligible = general.map((c) => ({
      ...c,
      treatment: {
        required: req.label,
        eligible: true,
        level: "unverified" as const,
        reason: `General hospital; ${req.label.toLowerCase()} capability is NOT declared in OSM tags — accepted only because no verified facility is reachable. Capability unverified.`,
        matched: [],
      },
    }));
    ctrl.log("hospital", `No facility declares ${req.label} capability — falling back to ${eligible.length} general hospitals with UNVERIFIED capability (clearly labelled).`);
  }
  ctrl.log("hospital", `${eligible.length} of ${candidates.length} hospitals pass the ${req.label} compatibility check${capabilityVerified ? "" : " (capability unverified)"}.`);

  // ---- road access for every eligible hospital (cached per hospital) ----
  const doorFor = (c: HospitalCandidate): { node: number; distanceM: number } | null => {
    const cached = ctrl.hospitalDoors.get(c.id);
    if (cached !== undefined) return { node: cached, distanceM: c.access?.distanceM ?? 0 };
    const gate = findHospitalGate(built!.graph, built!.projection, c, settings.maxSnapM * 4);
    if (!gate) return null;
    if (gate.kind === "node") {
      c.access = gate.snap;
      ctrl.hospitalDoors.set(c.id, gate.nodeId);
      ctrl.log("access", `${c.name}: ambulance gate is on the public road where the hospital access road meets it (${gate.snap.distanceM.toFixed(0)} m from the hospital point). Fleet starts at this gate.`);
      return { node: gate.nodeId, distanceM: gate.snap.distanceM };
    }
    const accessNode = insertAccessNode(built!.graph, gate.snap, `hospital-access:${c.id}`);
    const anchored = snapAtNode(built!.graph, accessNode, gate.snap.distanceM) ?? gate.snap;
    c.access = anchored;
    ctrl.hospitalDoors.set(c.id, accessNode);
    if (gate.snap.distanceM > 1) {
      ctrl.log("access", `${c.name}: road access point is ${gate.snap.distanceM.toFixed(0)} m from the hospital building point. Routes use public roads only.`);
    }
    return { node: accessNode, distanceM: gate.snap.distanceM };
  };

  type Reachable = { cand: HospitalCandidate; door: number; accessCost: number; accessDistance: number };
  const reachable: Reachable[] = [];
  const excluded: { name: string; reason: string }[] = [];
  for (const c of eligible) {
    const door = doorFor(c);
    if (!door) {
      excluded.push({ name: c.name, reason: `no OSM road within ${settings.maxSnapM * 4} m of the facility` });
      continue;
    }
    const approach = astar(built.graph, patientAccessNode, door.node);
    if (!approach) {
      excluded.push({ name: c.name, reason: "the patient cannot reach this facility on the directed road network" });
      continue;
    }
    c.scores = scoreHospital(c, kind, approach.cost, approach.distance);
    reachable.push({ cand: c, door: door.node, accessCost: approach.cost, accessDistance: approach.distance });
  }
  if (excluded.length) {
    ctrl.log("hospital", `${excluded.length} eligible hospital(s) excluded from selection: ${excluded.slice(0, 4).map((e) => `${e.name} (${e.reason})`).join("; ")}${excluded.length > 4 ? " …" : ""}`);
  }
  if (reachable.length === 0) {
    return {
      ok: false, graph: built, candidates,
      error: `No valid road route found to any treatment-capable hospital. ${excluded.length} candidate(s) could not be connected to the ${settings.networkRadiusM} m OSM network.`,
    };
  }
  reachable.sort((a, b) => compareHospitals(a.cand, b.cand));
  const pool = reachable.slice(0, MAX_HOSPITALS);

  // ---- SIMULATED fleet, based at hospitals (Rule 1/3) ----
  if (ctrl.units.length === 0) {
    const fleet = assignFleetToHospitals(pool.map((r) => ({ id: r.cand.id, name: r.cand.name })));
    const doors = new Map<string, FleetPost>();
    for (const u of fleet) {
      const r = pool.find((x) => x.cand.id === u.homeHospitalId);
      if (!r) continue;
      const n = built.graph.nodesById.get(r.door);
      if (n) doors.set(u.homeHospitalId, { nodeId: r.door, lat: n.lat, lng: n.lng });
    }
    ctrl.registerFleet(baseFleetAtHospitals(fleet, doors));
    ctrl.log("fleet", `Simulated fleet based at hospitals: ${[...doors.keys()].length} hospitals, ${fleet.length} units. A hospital with no unit can never release an ambulance.`);
  }
  const available = ctrl.availableCountByHospital();
  for (const c of candidates) {
    c.ambulanceIds = ctrl.units.filter((u) => u.homeHospitalId === c.id).map((u) => u.id);
    c.availableAmbulanceCount = available.get(c.id) ?? 0;
  }

  const eligibleIds = new Set(pool.map((r) => r.cand.id));
  const availableUnits = ctrl.availableUnitsFor(eligibleIds);
  if (availableUnits.length === 0) {
    const withUnits = ctrl.units.filter((u) => eligibleIds.has(u.homeHospitalId));
    return {
      ok: false, graph: built, candidates,
      error: withUnits.length === 0
        ? "No available ambulance from eligible hospitals. None of the treatment-capable hospitals has a simulated unit based at it."
        : "Suitable hospital found, but no ambulance is currently available. Every based unit is already committed to another emergency.",
    };
  }

  // ---- choose the ambulance: Hungarian minimum-cost matching on road travel time ----
  // One incident row, one column per available eligible unit. Ineligible or
  // unreachable pairs are null and never assigned.
  const unitRows: { unitId: string; homeId: string; door: number; cost: number }[] = [];
  const costRow: (number | null)[] = [];
  for (const u of availableUnits) {
    const r = pool.find((x) => x.cand.id === u.homeHospitalId);
    if (!r) {
      unitRows.push({ unitId: u.id, homeId: u.homeHospitalId, door: -1, cost: NaN });
      costRow.push(null);
      continue;
    }
    const exit = astarTracking(built, r.door, patientAccessNode);
    if (!exit) {
      unitRows.push({ unitId: u.id, homeId: u.homeHospitalId, door: r.door, cost: NaN });
      costRow.push(null);
    } else {
      unitRows.push({ unitId: u.id, homeId: u.homeHospitalId, door: r.door, cost: exit.cost });
      costRow.push(exit.cost);
    }
  }
  const match = hungarianMinCost([costRow]);
  const chosenIndex = match.feasible ? match.assignment[0] : -1;
  if (!match.feasible || chosenIndex < 0) {
    return {
      ok: false, graph: built, candidates,
      error: "No valid road route found from any hospital with an available ambulance to the patient on the OSM network.",
    };
  }
  const bestUnit = unitRows[chosenIndex];
  const dispatchHosp = pool.find((r) => r.cand.id === bestUnit!.homeId)!.cand;

  // ---- destination hospital: best treatment match reachable from the patient ----
  let destination: Reachable | null = null;
  for (const r of pool) {
    if (!astarTracking(built, patientAccessNode, r.door)) continue;
    destination = r;
    break;
  }
  if (!destination) {
    return {
      ok: false, graph: built, candidates,
      error: "No valid road route found from the patient to any treatment-capable hospital on the OSM network.",
    };
  }

  // ---- PPO quick-train + routing (inside the controller) ----
  await new Promise((r) => setTimeout(r, 30));
  const result = ctrl.dispatch({
    ambulanceId: bestUnit.unitId,
    scenarioBudgetS: deps.scenarioBudgetS,
    patient,
    emergencyText,
    emergencyKind: kind,
    requiredTreatment: req.label,
    hospital: destination.cand,
    dispatchHospital: dispatchHosp,
    patientAccessNode,
    hospitalAccessNode: destination.door,
    dispatchHospitalNode: bestUnit.door,
    patientAccess: { ...patientSnap },
    hospitalAccess: { ...destination.cand.access! },
    dispatchHospitalAccess: { ...dispatchHosp.access! },
    classification,
  });
  if (!result.ok) return { ok: false, error: result.error, graph: built, candidates };

  const plan: DispatchPlan = {
    emergencyText,
    patient,
    requiredTreatment: req.label,
    requiredTreatmentNote: req.note,
    ambulanceId: bestUnit.unitId,
    ambulanceType: ctrl.unitById(bestUnit.unitId)?.type ?? "BLS",
    homeHospitalId: dispatchHosp.id,
    homeHospitalName: dispatchHosp.name,
    destinationHospitalId: destination.cand.id,
    destinationHospitalName: destination.cand.name,
    capabilityLevel: destination.cand.treatment?.level ?? "unknown",
    capabilityVerified,
    routeLabel: `${dispatchHosp.name} → Patient → ${destination.cand.name}`,
    etaToPatientS: result.leg1?.estimatedTime ?? null,
    etaToHospitalS: (destination.cand.scores?.roadTravelTime ?? -1) >= 0 ? destination.cand.scores!.roadTravelTime : null,
    eligibleHospitals: eligible.length,
    excludedHospitals: excluded.length,
    availableAmbulances: availableUnits.length,
  };
  ctrl.log("plan", `Assigned ${plan.ambulanceId} (${plan.ambulanceType}) · home ${plan.homeHospitalName} · destination ${plan.destinationHospitalName} · required ${plan.requiredTreatment}${capabilityVerified ? "" : " (capability unverified)"}`);

  return {
    ok: true,
    graph: built,
    hospital: destination.cand,
    dispatchHospital: dispatchHosp,
    candidates,
    training: result.training,
    classification,
    validation,
    fleet: ctrl.units.map((u) => ({
      id: u.id,
      type: u.type,
      homeHospitalId: u.homeHospitalId,
      homeHospitalName: u.homeHospitalName,
      post: (() => {
        const n = built!.graph.nodesById.get(u.homeNode);
        return n ? { nodeId: n.id, lat: n.lat, lng: n.lng } : null;
      })(),
    })),
    ambulanceId: bestUnit.unitId,
    requiredTreatment: req.label,
    plan,
  };
}

/** astar() returns null when the graph cannot connect the two nodes — that is
 * the honest "no valid road route" signal, never a straight-line substitute. */
function astarTracking(built: BuiltGraph, from: number, to: number) {
  return astar(built.graph, from, to);
}

export { criticalityConfig, classifyCriticality, exitTimeFromSnap, emergencyRules };
