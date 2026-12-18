import { makeRng, trafficSettings, vehicleKinds } from "./config";
import type { RoadEdge, RoadGraph, VehicleKind, VehicleState } from "./types";

/**
 * Lightweight traffic simulation. Vehicles follow connected directed edges
 * (no teleporting, no invalid transitions), slow down with congestion and
 * keep a simple gap to the vehicle ahead on the same edge. Congestion per
 * edge (density 0..1) feeds back into edge travel times -> GNN features ->
 * routing. This is simulated traffic, clearly labeled as such.
 */
/** Default fleet size grows with the road network: small graphs (unit-test
 * lattices) keep a modest fleet, dense real networks get a large fleet so
 * every road carries visible traffic and queues form at signals. */
export function defaultVehicleCount(graph: RoadGraph): number {
  const n = graph.edges.length;
  const base = Math.round(n * 0.35);
  const dense = Math.round(Math.max(0, n - 500) * 3);
  return Math.min(trafficSettings.vehicleCount, Math.max(44, base + dense));
}

export class TrafficSimulator {
  vehicles: VehicleState[] = [];
  /** optional check set by the controller: true when a vehicle arriving from
   * `fromNodeId` may cross `nodeId` (ambient vehicles obey the signals) */
  canPass: ((nodeId: number, fromNodeId: number) => boolean) | null = null;
  private rng: () => number;
  private graph: RoadGraph;

  constructor(graph: RoadGraph, seed = 7, count: number = defaultVehicleCount(graph)) {
    this.graph = graph;
    this.rng = makeRng(seed);
    this.spawn(count);
  }

  private spawn(count: number) {
    const g = this.graph;
    // Car density follows road importance: more cars on arterials, fewer on
    // service lanes. Weight = road-class factor × road length.
    const classWeight: Record<string, number> = {
      motorway: 5, trunk: 5, primary: 4.2, secondary: 3.2, tertiary: 2.4,
      residential: 1.5, unclassified: 1.5, living_street: 1.1, service: 0.8, demo: 1.5,
    };
    if (g.edges.length === 0) return;
    // Group the two directed edges of every two-way road into one road pair.
    // A vehicle picks a road pair (weighted by class and length) and then a
    // direction with the FEWEST vehicles so far, so every two-way road carries
    // traffic both ways — never one direction only.
    const groups = new Map<string, RoadEdge[]>();
    for (const e of g.edges) {
      const key = `${e.wayId}:${Math.min(e.from, e.to)}-${Math.max(e.from, e.to)}`;
      const list = groups.get(key);
      if (list) list.push(e);
      else groups.set(key, [e]);
    }
    const pairs: { dirs: RoadEdge[]; counts: number[] }[] = [];
    const cumulative: number[] = [];
    let total = 0;
    for (const dirs of groups.values()) {
      const e0 = dirs[0];
      total += (classWeight[e0.highwayType] ?? 1.2) * Math.max(e0.length, 10);
      cumulative.push(total);
      pairs.push({ dirs, counts: dirs.map(() => 0) });
    }
    const pickPair = (r: number) => {
      const target = r * total;
      let lo = 0;
      let hi = cumulative.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cumulative[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      return pairs[lo];
    };
    // realistic Indian-city mix: mostly cars/two-wheelers, some autos, a few
    // buses/trucks. Weights sum to 1.
    const mix: { kind: VehicleKind; colors: readonly number[]; w: number }[] = [
      { kind: "car", colors: vehicleKinds[0].colors, w: 0.42 },
      { kind: "two-wheeler", colors: vehicleKinds[1].colors, w: 0.34 },
      { kind: "auto", colors: vehicleKinds[2].colors, w: 0.12 },
      { kind: "bus", colors: vehicleKinds[3].colors, w: 0.07 },
      { kind: "truck", colors: vehicleKinds[4].colors, w: 0.05 },
    ];
    const pick = () => {
      let r = this.rng();
      for (const m of mix) {
        r -= m.w;
        if (r <= 0) return m;
      }
      return mix[0];
    };
    const spawnOn = (edge: RoadEdge) => {
      const m = pick();
      const color = m.colors[Math.floor(this.rng() * m.colors.length)];
      this.vehicles.push({
        id: this.vehicles.length,
        edgeId: edge.id,
        pos: this.rng() * edge.length,
        speed: 0,
        color,
        kind: m.kind,
      });
    };
    // Pass 1: one vehicle on every road direction first, so traffic uses every
    // road and BOTH directions of every two-way road.
    let placed = 0;
    for (const pair of pairs) {
      for (let d = 0; d < pair.dirs.length && placed < count; d++) {
        spawnOn(pair.dirs[d]);
        pair.counts[d]++;
        placed++;
      }
    }
    // Pass 2: the rest of the fleet follows road importance (busy arterials,
    // quieter lanes) and stays balanced between the two directions.
    for (; placed < count; placed++) {
      const pair = pickPair(this.rng());
      let dIdx = 0;
      if (pair.dirs.length > 1) {
        let min = Infinity;
        for (const c of pair.counts) min = Math.min(min, c);
        const options = pair.dirs.map((_, k) => k).filter((k) => pair.counts[k] === min);
        dIdx = options[Math.floor(this.rng() * options.length)];
      }
      pair.counts[dIdx]++;
      spawnOn(pair.dirs[dIdx]);
    }
    this.updateDensities();
  }

  private updateDensities() {
    const counts = new Map<number, number>();
    for (const v of this.vehicles) counts.set(v.edgeId, (counts.get(v.edgeId) ?? 0) + 1);
    for (const e of this.graph.edges) {
      const dirCount = (counts.get(e.id) ?? 0) * trafficSettings.densityPerVehicle;
      // symmetric edge: opposite direction contributes too
      e.density = Math.min(0.95, dirCount);
    }
  }

  private targetSpeed(v: VehicleState, density: number, onEdge: VehicleState[]): number {
    const e = this.graph.edgesById.get(v.edgeId)!;
    const limit = Math.min(e.speedLimit, trafficSettings.vehicleMaxSpeed);
    const byCongestion = limit * Math.max(trafficSettings.minSpeedFactor, 1 - 0.85 * density);
    // simple car-following: gap to nearest vehicle ahead on same edge
    // (only the vehicles on this edge are checked, not the whole fleet)
    let gap = Infinity;
    for (const o of onEdge) {
      if (o === v || o.pos <= v.pos) continue;
      gap = Math.min(gap, o.pos - v.pos);
    }
    if (gap < trafficSettings.minGapM) return 0;
    if (gap < trafficSettings.minGapM * 2) return byCongestion * 0.4;
    return byCongestion;
  }

  tick(dt: number) {
    // group vehicles by edge once per tick so car-following stays fast with a
    // large fleet
    const onEdge = new Map<number, VehicleState[]>();
    for (const v of this.vehicles) {
      const list = onEdge.get(v.edgeId);
      if (list) list.push(v);
      else onEdge.set(v.edgeId, [v]);
    }
    // red/stop state per edge, evaluated once per tick
    const redAt = new Map<number, boolean>();
    for (const v of this.vehicles) {
      const e = this.graph.edgesById.get(v.edgeId)!;
      let red = redAt.get(e.id);
      if (red === undefined) {
        red = !!(this.canPass && this.graph.nodesById.get(e.to)?.signalized && !this.canPass(e.to, e.from));
        redAt.set(e.id, red);
      }
      let target = this.targetSpeed(v, e.density, onEdge.get(v.edgeId) ?? [v]);
      const remain = e.length - v.pos;
      if (red) {
        // brake and queue at the stop line; the queue moves again on green
        if (remain < 16) target = Math.min(target, Math.max(0, (remain - 1.2) * 0.8));
        if (remain <= 1.4) target = 0;
      }
      // accelerate / decelerate toward target
      if (v.speed < target) v.speed = Math.min(target, v.speed + 4 * dt);
      else v.speed = Math.max(target, v.speed - 8 * dt);
      v.pos += v.speed * dt;
      if (red && v.pos >= e.length - 1.2) {
        // hold just before the red signal (never cross on red)
        v.pos = e.length - 1.2;
        v.speed = 0;
      } else if (v.pos >= e.length) {
        // move to next connected edge (avoid immediate backtrack when possible)
        const outs = (this.graph.out.get(e.to) ?? []).filter((id) => id !== v.edgeId);
        const pool = outs.length ? outs : this.graph.out.get(e.to) ?? [];
        if (pool.length === 0) {
          // dead end: respawn on a random edge
          const ne = this.graph.edges[Math.floor(this.rng() * this.graph.edges.length)];
          v.edgeId = ne.id;
          v.pos = 0;
        } else {
          v.edgeId = pool[Math.floor(this.rng() * pool.length)];
          v.pos = 0;
        }
        v.speed *= 0.6;
      }
    }
    this.updateDensities();
  }

  /** Vehicles blocking directly ahead of the ambulance on its edge. */
  ambulanceBlockedAhead(edgeId: number, ambulancePos: number): boolean {
    for (const v of this.vehicles) {
      if (v.edgeId === edgeId && v.pos > ambulancePos && v.pos - ambulancePos < 10) return true;
    }
    return false;
  }
}
