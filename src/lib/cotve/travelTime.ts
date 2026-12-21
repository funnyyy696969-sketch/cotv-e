import { edgeTravelTime } from "./network";
import type { PlannedRoute, RoadGraph } from "./types";

/**
 * Remaining link-time ETA for an in-progress route.
 *
 * Model (Phase 1 approved design):
 *   t_link = L / v_link
 *   v_link = min(speedLimit, vehicleMaxSpeed)
 *            * max(minSpeedFactor, 1 - speedDensitySlope * density)
 *
 * The speed-density coefficients are EXPERIMENTAL simulation settings, not a
 * calibrated Bengaluru travel-time model. Signal and queue delay are not
 * added here, so congestion is not counted twice.
 */
export function remainingRouteTime(
  graph: RoadGraph,
  route: PlannedRoute,
  edgeId: number | null,
  edgePos: number,
  routeIdx: number,
): number {
  let total = 0;
  let startIdx = routeIdx;

  if (edgeId !== null) {
    const current = graph.edgesById.get(edgeId);
    if (current) {
      const remainingM = Math.max(0, current.length - Math.max(0, edgePos));
      const frac = current.length > 0 ? Math.min(1, remainingM / current.length) : 0;
      total += edgeTravelTime(current) * frac;
    }
    startIdx = routeIdx + 1;
  }

  for (let i = startIdx; i < route.edgeIds.length; i++) {
    const e = graph.edgesById.get(route.edgeIds[i]);
    if (e) total += edgeTravelTime(e);
  }
  return total;
}

export interface EtaSource {
  model: "link-time";
  evidence: "EXPERIMENTAL";
  equation: "t_link = L / v_link";
  note: string;
}

export const LINK_TIME_ETA_SOURCE: EtaSource = {
  model: "link-time",
  evidence: "EXPERIMENTAL",
  equation: "t_link = L / v_link",
  note: "Uses the simulated traffic speed-density state. No signal or queue delay is added in Phase 1.",
};
