import type { RoadGraph, VehicleState } from "./types";

/**
 * Traffic-flow theory helpers (Phase 1).
 *
 * Fundamental relation: q = k * v.
 * With k in veh/km and v in m/s, q in veh/h is k * v * 3.6.
 *
 * Greenshields, Greenberg and Underwood are provided as reference models.
 * They are not claimed as calibrated Bengaluru models.
 */

export function fundamentalFlow(kVehPerKm: number, vMps: number): number {
  return kVehPerKm * vMps * 3.6;
}

/** Greenshields (1934), modern form: v = vf * (1 - k / kj). */
export function greenshieldsSpeed(vfMps: number, kjVehPerKm: number, kVehPerKm: number): number {
  if (kjVehPerKm <= 0) throw new Error("Jam density must be positive");
  const ratio = Math.max(0, Math.min(1, kVehPerKm / kjVehPerKm));
  return vfMps * (1 - ratio);
}

/** Greenberg (1959), standard form: v = vm * ln(kj / k). */
export function greenbergSpeed(vmMps: number, kjVehPerKm: number, kVehPerKm: number): number {
  if (kjVehPerKm <= 0 || kVehPerKm <= 0) throw new Error("Density and jam density must be positive");
  return vmMps * Math.log(kjVehPerKm / kVehPerKm);
}

/** Underwood (1961), standard form: v = vf * exp(-k / k0). */
export function underwoodSpeed(vfMps: number, k0VehPerKm: number, kVehPerKm: number): number {
  if (k0VehPerKm <= 0) throw new Error("k0 must be positive");
  return vfMps * Math.exp(-kVehPerKm / k0VehPerKm);
}

export interface EdgeTrafficMeasurement {
  edgeId: number;
  vehicleCount: number;
  densityVehPerKm: number;
  meanSpeedMps: number;
  flowVehPerH: number;
}

/**
 * Measure flow, density and mean speed from the current simulation vehicles.
 * This uses actual VehicleState speed values; it does not claim field data.
 */
export function measureEdgeTraffic(graph: RoadGraph, vehicles: VehicleState[]): EdgeTrafficMeasurement[] {
  const byEdge = new Map<number, VehicleState[]>();
  for (const v of vehicles) {
    const list = byEdge.get(v.edgeId);
    if (list) list.push(v);
    else byEdge.set(v.edgeId, [v]);
  }
  const out: EdgeTrafficMeasurement[] = [];
  for (const e of graph.edges) {
    const list = byEdge.get(e.id) ?? [];
    const lengthKm = Math.max(e.length, 0.001) / 1000;
    const density = list.length / lengthKm;
    const meanSpeed = list.length > 0 ? list.reduce((s, v) => s + v.speed, 0) / list.length : 0;
    out.push({
      edgeId: e.id,
      vehicleCount: list.length,
      densityVehPerKm: density,
      meanSpeedMps: meanSpeed,
      flowVehPerH: fundamentalFlow(density, meanSpeed),
    });
  }
  return out;
}
