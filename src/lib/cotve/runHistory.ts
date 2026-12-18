/**
 * Persistent Simulation Run History.
 *
 * Every completed (or failed) simulation is written to durable browser
 * storage as its own record with a sequential RUN-XXXX id. Earlier runs are
 * never overwritten. Values come straight from the simulation engine — a
 * metric the engine does not measure is stored as `null` and rendered "N/A"
 * by the UI, never as a generated number.
 */

export type RunStatus = "COMPLETED" | "PARTIAL" | "FAILED";

/** Traffic conditions measured at the moment the run finished. */
export interface RunTrafficRecord {
  averageSpeedKmh: number | null;
  densityPct: number | null;
  activeVehicles: number | null;
  /** label derived from the measured mean edge density (thresholds below) */
  congestionLevel: string | null;
  averageQueueLength: number | null;
  trafficThroughput: number | null;
  intersectionWaitSec: number | null;
  gridlockEvents: number | null;
  downstreamBlockages: number | null;
  reroutingCount: number;
}

export interface RunRoutingRecord {
  algorithm: string;
  /** distance A* planned before driving (sum of both legs), metres */
  initialRouteDistanceM: number | null;
  /** distance actually driven, metres */
  actualRouteDistanceM: number | null;
  totalTravelTimeSec: number | null;
  reroutes: number;
  /** not measured per-leg by this engine → null */
  congestionAvoidancePct: number | null;
  completion: RunStatus;
  leg1DistanceM: number | null;
  leg2DistanceM: number | null;
}

export interface RunGridlockRecord {
  events: number | null;
  clearanceRatePct: number | null;
  resolutionTimeSec: number | null;
}

export interface RunDownstreamRecord {
  blockages: number | null;
  clearanceTimeSec: number | null;
  vehiclesReleased: number | null;
}

export interface RunFinalRecord {
  emergencyTripCompleted: boolean;
  hospitalReached: boolean;
  /** no collision detector in the traffic model → null */
  collisionFree: boolean | null;
  overallSuccess: boolean;
}

/** Flat [lat, lng, lat, lng, …] polylines at 6-decimal precision. */
export interface RunGeometry {
  leg1: number[];
  leg2: number[];
}

export interface RunRecord {
  runId: string;
  createdAt: number;
  status: RunStatus;
  simulationDurationSec: number;
  area: string;
  latitude: number;
  longitude: number;

  caseId: string | null;
  accidentLatitude: number;
  accidentLongitude: number;
  accidentLocation: string;
  severity: string;
  emergencyType: string;

  evId: string | null;
  dispatchLocation: string;
  dispatchLatitude: number | null;
  dispatchLongitude: number | null;
  dispatchTime: number;
  sceneArrivalTime: number | null;
  hospitalArrivalTime: number | null;
  sceneTravelTimeSec: number | null;
  hospitalTravelTimeSec: number | null;
  totalTravelTimeSec: number | null;

  hospitalName: string;
  hospitalLatitude: number | null;
  hospitalLongitude: number | null;
  hospitalDistanceM: number | null;
  hospitalSuitability: string | null;

  traffic: RunTrafficRecord;
  routing: RunRoutingRecord;
  gridlock: RunGridlockRecord;
  downstream: RunDownstreamRecord;
  final: RunFinalRecord;

  routeGeometry: RunGeometry;
  networkSource: string;
  routingMode: string;
  blockedRoads: number;
}

const HISTORY_KEY = "cotve.runHistory.v1";
const SEQ_KEY = "cotve.runHistory.seq";
const MAX_RUNS = 100;

/** Fired after a run is stored so an open Run History page can refresh. */
export const RUN_HISTORY_EVENT = "cotve:run-history";

function readAll(): RunRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RunRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAll(rows: RunRecord[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(rows.slice(0, MAX_RUNS)));
  } catch {
    // storage unavailable (private mode / quota) — the run stays unsaved
  }
}

function nextRunId(): string {
  let n = 1;
  try {
    const raw = localStorage.getItem(SEQ_KEY);
    const parsed = raw ? Number(raw) : 0;
    n = Number.isFinite(parsed) && parsed > 0 ? parsed + 1 : 1;
    localStorage.setItem(SEQ_KEY, String(n));
  } catch {
    n = 1;
  }
  return `RUN-${String(n).padStart(4, "0")}`;
}

/** Newest first. */
export function listRuns(): RunRecord[] {
  return readAll().sort((a, b) => b.createdAt - a.createdAt);
}

export function getRun(runId: string): RunRecord | null {
  return readAll().find((r) => r.runId === runId) ?? null;
}

/** Store one completed run under the next sequential id. */
export function saveRun(record: Omit<RunRecord, "runId">): RunRecord {
  const row: RunRecord = { ...record, runId: nextRunId() };
  writeAll([row, ...readAll()]);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(RUN_HISTORY_EVENT));
  }
  return row;
}

export function congestionLabel(densityPct: number | null): string | null {
  if (densityPct === null || !Number.isFinite(densityPct)) return null;
  if (densityPct < 25) return "Low";
  if (densityPct < 50) return "Moderate";
  if (densityPct < 75) return "High";
  return "Severe";
}
