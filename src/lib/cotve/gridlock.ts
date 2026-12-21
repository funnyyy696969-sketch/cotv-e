import { edgeStorageCapacity, pcuForVehicle, type TrafficMixColumn } from "./storage";
import type { RoadGraph, VehicleState } from "./types";

/**
 * Downstream storage and Phantom Green Light checks (Phase 2).
 *
 * CoTV-E defines "Phantom Green Light" as a proposed operational metric:
 * a green signal that cannot be used because the downstream link has no
 * receiving space. It is not claimed as an established term from a paper.
 *
 * The available-space test is derived from the Phase 1 lane-storage model.
 * One PCU is the minimum space needed for the emergency vehicle to enter the
 * downstream link. No arbitrary occupancy percentage is used.
 */

export const MIX_COLUMN: TrafficMixColumn = "10_percent_or_more";

export interface EdgeOccupancy {
  edgeId: number;
  occupiedPcu: number;
  maxPcu: number;
  availablePcu: number;
  spillback: boolean;
}

export function edgeOccupancy(graph: RoadGraph, vehicles: VehicleState[], edgeId: number): EdgeOccupancy | null {
  const edge = graph.edgesById.get(edgeId);
  if (!edge) return null;
  const capacity = edgeStorageCapacity(edge);
  let occupiedPcu = 0;
  for (const v of vehicles) {
    if (v.edgeId !== edgeId) continue;
    occupiedPcu += pcuForVehicle(v.kind, MIX_COLUMN);
  }
  return {
    edgeId,
    occupiedPcu,
    maxPcu: capacity.maxPcu,
    availablePcu: Math.max(0, capacity.maxPcu - occupiedPcu),
    spillback: occupiedPcu >= capacity.maxPcu,
  };
}

export interface DownstreamDecision {
  clear: boolean;
  reason: string;
  occupancy: EdgeOccupancy | null;
}

/** One PCU of free receiving space is required before granting emergency green. */
export function downstreamGreenFeasible(
  graph: RoadGraph,
  vehicles: VehicleState[],
  downstreamEdgeId: number | null,
): DownstreamDecision {
  if (downstreamEdgeId === null) {
    return { clear: true, reason: "No downstream edge in the current route (approach is at the route end).", occupancy: null };
  }
  const occ = edgeOccupancy(graph, vehicles, downstreamEdgeId);
  if (!occ) return { clear: false, reason: "Downstream edge is missing from the graph.", occupancy: null };
  const requiredPcu = 1;
  const clear = occ.availablePcu >= requiredPcu;
  return {
    clear,
    reason: clear
      ? `Downstream has ${occ.availablePcu.toFixed(2)} PCU free; one PCU required.`
      : `Downstream has ${occ.availablePcu.toFixed(2)} PCU free; one PCU required. Phantom Green Light prevented.`,
    occupancy: occ,
  };
}

/** Secondary-gridlock check: any spillback on the downstream link blocks a new green. */
export function secondaryGridlockRisk(graph: RoadGraph, vehicles: VehicleState[], edgeId: number): boolean {
  const occ = edgeOccupancy(graph, vehicles, edgeId);
  return !!occ && occ.spillback;
}
