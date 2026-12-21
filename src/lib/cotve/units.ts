/**
 * Shared OpenStreetMap maxspeed parser.
 *
 * Evidence:
 *  - OSM maxspeed values default to km/h (OSM Wiki Key:maxspeed).
 *  - 1 km/h = 1/3.6 m/s (exact SI relation, DERIVED).
 *  - 1 mph = 0.44704 m/s (exact mile definition, DERIVED).
 *
 * The parser preserves the raw OSM text and the original unit. It does not
 * invent a value for missing or unsupported tags.
 */

export type SpeedUnit = "km/h" | "mph";

export type SpeedParseStatus = "parsed" | "missing" | "unsupported" | "invalid";

export interface ParsedMaxspeed {
  raw: string | null;
  /** Original unit as written, or "km/h" when OSM omitted the unit. */
  unit: SpeedUnit | null;
  valueKmh: number | null;
  valueMps: number | null;
  status: SpeedParseStatus;
  reason: string | null;
}

const KMH_TO_MPS = 1 / 3.6;
const MPH_TO_MPS = 0.44704;

export function kmhToMps(kmh: number): number {
  return kmh * KMH_TO_MPS;
}

export function mphToMps(mph: number): number {
  return mph * MPH_TO_MPS;
}

/**
 * Parse one OSM maxspeed tag.
 *
 * Accepted forms: "60", "60 km/h", "60 kmh", "50 mph".
 * "none", "signals", "walk", "variable", multi-value tags and unknown units
 * are not converted: they return a null value with an explicit reason.
 */
export function parseMaxspeed(raw: string | undefined | null): ParsedMaxspeed {
  const rawText = raw === undefined || raw === null ? null : String(raw).trim();
  if (!rawText) {
    return { raw: rawText, unit: null, valueKmh: null, valueMps: null, status: "missing", reason: "maxspeed tag is absent or empty" };
  }

  const normalized = rawText.toLowerCase().replace(/\s+/g, " ");
  if (/^(none|signals|variable|walk)$/.test(normalized)) {
    return {
      raw: rawText,
      unit: null,
      valueKmh: null,
      valueMps: null,
      status: "unsupported",
      reason: `OSM maxspeed value "${rawText}" is not a numeric speed`,
    };
  }

  // Accept a single number with an optional km/h, kmh or mph suffix.
  const match = normalized.match(/^(\d+(?:\.\d+)?)\s*(km\/h|kmh|mph)?$/);
  if (!match) {
    return {
      raw: rawText,
      unit: null,
      valueKmh: null,
      valueMps: null,
      status: "unsupported",
      reason: `unsupported OSM maxspeed format "${rawText}"`,
    };
  }

  const numeric = Number.parseFloat(match[1]);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return {
      raw: rawText,
      unit: null,
      valueKmh: null,
      valueMps: null,
      status: "invalid",
      reason: `OSM maxspeed value "${rawText}" must be a positive number`,
    };
  }

  const unit: SpeedUnit = match[2] === "mph" ? "mph" : "km/h";
  const valueMps = unit === "mph" ? mphToMps(numeric) : kmhToMps(numeric);
  return {
    raw: rawText,
    unit,
    valueKmh: unit === "mph" ? numeric * 1.609344 : numeric,
    valueMps,
    status: "parsed",
    reason: null,
  };
}

/** Compatibility helper for callers that only need the converted m/s value. */
export function parseMaxspeedMps(raw: string | undefined | null): number | null {
  return parseMaxspeed(raw).valueMps;
}
