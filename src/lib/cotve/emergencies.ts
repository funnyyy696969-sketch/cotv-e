/** Emergency queue: several incidents can be located before dispatching. */

export interface EmergencyPoint {
  id: string;
  label: string;
  /** null until the operator (or a dataset row) places this emergency */
  lat: number | null;
  lng: number | null;
}

export interface DatasetRow {
  label: string;
  lat: number;
  lng: number;
}

let seq = 0;

export function newEmergency(index: number): EmergencyPoint {
  seq += 1;
  return {
    id: `em-${Date.now().toString(36)}-${seq}`,
    label: `Emergency ${index}`,
    lat: null,
    lng: null,
  };
}

const LAT_KEYS = ["lat", "latitude", "lattitude", "y"];
const LNG_KEYS = ["lng", "lon", "long", "longitude", "x"];
const NAME_KEYS = ["name", "label", "title", "emergency", "location", "place", "id"];

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.trim()) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Split one CSV line, honouring double-quoted fields. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === "," || ch === ";" || ch === "\t") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function rowFrom(record: Record<string, unknown>, index: number): DatasetRow | null {
  const keys = Object.keys(record);
  const pick = (candidates: string[]) =>
    keys.find((k) => candidates.includes(k.toLowerCase().trim()));
  const latKey = pick(LAT_KEYS);
  const lngKey = pick(LNG_KEYS);
  if (!latKey || !lngKey) return null;
  const lat = num(record[latKey]);
  const lng = num(record[lngKey]);
  if (lat == null || lng == null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const nameKey = pick(NAME_KEYS);
  const label = nameKey ? String(record[nameKey] ?? "").trim() : "";
  return { label: label || `Dataset point ${index + 1}`, lat, lng };
}

/**
 * Parse an uploaded emergency dataset. Accepts JSON (array, or an object with
 * `emergencies`/`rows`) or CSV with `lat`/`latitude` and `lng`/`lon`/
 * `longitude` columns (header required). Rows without usable coordinates are
 * reported as skipped — never invented.
 */
export function parseEmergencyDataset(text: string): {
  rows: DatasetRow[];
  skipped: number;
  error?: string;
} {
  const trimmed = text.trim();
  if (!trimmed) return { rows: [], skipped: 0, error: "The file is empty." };

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { rows: [], skipped: 0, error: "The file is not valid JSON." };
    }
    const obj = parsed as Record<string, unknown>;
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(obj?.emergencies)
        ? (obj.emergencies as unknown[])
        : Array.isArray(obj?.rows)
          ? (obj.rows as unknown[])
          : null;
    if (!arr) {
      return {
        rows: [],
        skipped: 0,
        error: "JSON must be an array of objects containing lat and lng (or an object with an emergencies array).",
      };
    }
    const rows: DatasetRow[] = [];
    let skipped = 0;
    arr.forEach((item, i) => {
      const row = item && typeof item === "object"
        ? rowFrom(item as Record<string, unknown>, i)
        : null;
      if (row) rows.push(row);
      else skipped += 1;
    });
    return {
      rows,
      skipped,
      error: rows.length === 0 ? "No rows with valid latitude/longitude were found." : undefined,
    };
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = splitCsvLine(lines[0]);
  const lower = header.map((h) => h.toLowerCase());
  const latIdx = lower.findIndex((h) => LAT_KEYS.includes(h));
  const lngIdx = lower.findIndex((h) => LNG_KEYS.includes(h));
  const nameIdx = lower.findIndex((h) => NAME_KEYS.includes(h));
  if (latIdx < 0 || lngIdx < 0) {
    return {
      rows: [],
      skipped: 0,
      error: "CSV needs a header row with latitude (lat) and longitude (lng/lon/longitude) columns.",
    };
  }
  const rows: DatasetRow[] = [];
  let skipped = 0;
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]);
    const lat = num(cells[latIdx]);
    const lng = num(cells[lngIdx]);
    if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      skipped += 1;
      continue;
    }
    const label = nameIdx >= 0 ? (cells[nameIdx] ?? "").trim() : "";
    rows.push({ label: label || `Dataset row ${i}`, lat, lng });
  }
  return {
    rows,
    skipped,
    error: rows.length === 0 ? "No rows with valid latitude/longitude were found." : undefined,
  };
}
