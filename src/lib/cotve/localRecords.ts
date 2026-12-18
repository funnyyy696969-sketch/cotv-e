/**
 * Local records for the browser-only build: completed trips and OSM fetch
 * provenance are kept in localStorage instead of a Convex deployment, so the
 * app (including results/history and dataset provenance) works with no
 * backend at all.
 */

export interface TripRecord {
  id: string;
  createdAt: number;
  emergencyText: string;
  emergencyKind: string;
  patientLat: number;
  patientLng: number;
  hospitalName: string;
  hospitalLat: number;
  hospitalLng: number;
  hospitalDemo: boolean;
  networkSource: string;
  responseTimeSec: number;
  totalTimeSec: number;
  totalDistanceM: number;
  routingMode: string;
  signalRequests: number;
  signalActivations: number;
  ppoEpisodes: number;
  metrics: unknown;
}

export interface OsmManifestRecord {
  id: string;
  fetchedAt: number;
  kind: string;
  endpoint: string;
  license: string;
  lat?: number;
  lng?: number;
  radiusM?: number;
  nodeCount: number;
  edgeCount: number;
  osmSignalNodes: number;
  studyCity: string;
}

const TRIPS_KEY = "cotve.trips.v1";
const MANIFESTS_KEY = "cotve.osmManifests.v1";
const MAX_RECORDS = 50;

function read<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, rows: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(rows.slice(0, MAX_RECORDS)));
  } catch {
    // storage full or unavailable (private mode) — records are best-effort
  }
}

export function saveTrip(record: Omit<TripRecord, "id" | "createdAt">): TripRecord {
  const row: TripRecord = {
    ...record,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };
  write(TRIPS_KEY, [row, ...read<TripRecord>(TRIPS_KEY)]);
  return row;
}

export function listTrips(limit = 10): TripRecord[] {
  return read<TripRecord>(TRIPS_KEY).slice(0, limit);
}

export function saveOsmManifest(record: Omit<OsmManifestRecord, "id" | "fetchedAt">): OsmManifestRecord {
  const row: OsmManifestRecord = {
    ...record,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fetchedAt: Date.now(),
  };
  write(MANIFESTS_KEY, [row, ...read<OsmManifestRecord>(MANIFESTS_KEY)]);
  return row;
}

export function listOsmManifests(limit = 6): OsmManifestRecord[] {
  return read<OsmManifestRecord>(MANIFESTS_KEY).slice(0, limit);
}
