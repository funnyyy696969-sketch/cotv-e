import { makeRng, trafficSettings, vehicleKinds } from "./config";
import { isTurnAllowed } from "./network";
import type { RoadEdge, RoadGraph, VehicleKind, VehicleState } from "./types";

/**
 * Lightweight traffic simulation. Vehicles follow connected directed edges
 * (no teleporting, no invalid transitions), slow down with congestion, keep
 * a safe gap to the vehicle ahead on the same edge, stop at red signals, skip
 * blocked/private road segments and do not make immediate U-turns. Congestion
 * per edge (density 0..1) feeds back into edge travel times -> GNN features ->
 * routing. This is simulated traffic, clearly labeled as such.
 */

/** Edges ambient traffic may use: public roads that are not closed. */
function isPassableEdge(e: RoadEdge): boolean {
  return !e.blocked && !e.privateAccess;
}

/** Default fleet size grows with the road network: small graphs (unit-test
 * lattices) keep a modest fleet, dense real networks get a large fleet so
 * every road carries visible traffic and queues form at signals. */
export function defaultVehicleCount(graph: RoadGraph): number {
  const n = graph.edges.length;
  const base = Math.round(n * 0.5);
  const dense = Math.round(Math.max(0, n - 500) * 3);
  return Math.min(trafficSettings.vehicleCount, Math.max(44, base + dense));
}

export interface TrafficReport {
  total: number;
  moving: number;
  stopped: number;
  /** vehicles stopped on the stop line of a red signal */
  stoppedAtRed: number;
  /** vehicles currently on a closed (accident) edge */
  onBlockedEdges: number;
  /** vehicles currently on a private-access edge */
  onPrivateEdges: number;
  /** cumulative red-light crossings counted by the simulator (0 when rules hold) */
  redLightCrossings: number;
}

export class TrafficSimulator {
  vehicles: VehicleState[] = [];
  /** optional check set by the controller: true when a vehicle arriving from
   * `fromNodeId` may cross `nodeId` (ambient vehicles obey the signals) */
  canPass: ((nodeId: number, fromNodeId: number) => boolean) | null = null;
  /** guard counter: edges changed into a junction while the approach was red */
  redLightCrossings = 0;
  /** ambulance position on the road: ambient vehicles keep the same gap to it
   * as to any other vehicle, so no vehicle drives into the ambulance */
  blocker: { edgeId: number; pos: number } | null = null;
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
    // Ambient traffic only spawns on public roads that are not closed.
    const eligible = g.edges.filter(isPassableEdge);
    if (eligible.length === 0) return;
    // Group the two directed edges of every two-way road into one road pair.
    // A vehicle picks a road pair (weighted by class and length) and then a
    // direction with the FEWEST vehicles so far, so every two-way road carries
    // traffic both ways — never one direction only.
    const groups = new Map<string, RoadEdge[]>();
    for (const e of eligible) {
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
    // remember spawned positions per edge so no two vehicles start on top of
    // each other (at least minGapM apart when the edge is long enough)
    const placedPositions = new Map<number, number[]>();
    const spawnOn = (edge: RoadEdge) => {
      const m = pick();
      const color = m.colors[Math.floor(this.rng() * m.colors.length)];
      const taken = placedPositions.get(edge.id) ?? [];
      let pos = this.rng() * edge.length;
      for (let attempt = 0; attempt < 8; attempt++) {
        const p = this.rng() * edge.length;
        if (taken.every((q) => Math.abs(q - p) >= trafficSettings.minGapM)) { pos = p; break; }
        if (attempt === 7) pos = p;
      }
      taken.push(pos);
      placedPositions.set(edge.id, taken);
      this.vehicles.push({
        id: this.vehicles.length,
        edgeId: edge.id,
        pos,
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

  /** Speed allowed by congestion and by the vehicle ahead on the same edge.
   * The gap limit uses v = sqrt(2 a d): the highest speed from which the
   * vehicle can still brake to the minimum gap at brakeDecelMps2. */
  private targetSpeed(v: VehicleState, density: number, onEdge: VehicleState[]): number {
    const e = this.graph.edgesById.get(v.edgeId)!;
    const limit = Math.min(e.speedLimit, trafficSettings.vehicleMaxSpeed);
    let target = limit * Math.max(trafficSettings.minSpeedFactor, 1 - trafficSettings.speedDensitySlope * density);
    // simple car-following: gap to nearest vehicle ahead on same edge
    // (only the vehicles on this edge are checked, not the whole fleet)
    let gap = Infinity;
    for (const o of onEdge) {
      if (o === v) continue;
      // tie-break equal positions by id so two vehicles never ignore each other
      if (o.pos < v.pos || (o.pos === v.pos && o.id < v.id)) continue;
      gap = Math.min(gap, o.pos - v.pos);
    }
    if (this.blocker && this.blocker.edgeId === v.edgeId && this.blocker.pos >= v.pos) {
      gap = Math.min(gap, this.blocker.pos - v.pos);
    }
    if (gap < Infinity) {
      const free = gap - trafficSettings.minGapM;
      if (free <= 0) return 0;
      target = Math.min(target, Math.sqrt(2 * trafficSettings.brakeDecelMps2 * free));
    }
    return target;
  }

  /** Pick the next road at a junction: only public, open roads that allow the
   * turn. An immediate U-turn back along the same road is avoided when any
   * other legal exit exists. Returns null when the vehicle hit a dead end. */
  private nextEdge(v: VehicleState, e: RoadEdge): RoadEdge | null {
    const candidates: RoadEdge[] = [];
    for (const id of this.graph.out.get(e.to) ?? []) {
      const ne = this.graph.edgesById.get(id);
      if (!ne || ne.id === e.id || !isPassableEdge(ne)) continue;
      if (!isTurnAllowed(this.graph, e, ne)) continue;
      candidates.push(ne);
    }
    const noUturn = candidates.filter((ne) => ne.to !== e.from);
    const pool = noUturn.length ? noUturn : candidates;
    if (pool.length === 0) return null;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  private removeFromList(map: Map<number, VehicleState[]>, v: VehicleState) {
    const list = map.get(v.edgeId);
    if (!list) return;
    const i = list.indexOf(v);
    if (i >= 0) list.splice(i, 1);
  }

  private addToList(map: Map<number, VehicleState[]>, v: VehicleState) {
    const list = map.get(v.edgeId);
    if (list) {
      if (!list.includes(v)) list.push(v);
    } else {
      map.set(v.edgeId, [v]);
    }
  }

  /** Move a vehicle to a random public open road (dead-end fallback). */
  private respawn(v: VehicleState) {
    const eligible = this.graph.edges.filter(isPassableEdge);
    if (eligible.length === 0) { v.speed = 0; return; }
    const ne = eligible[Math.floor(this.rng() * eligible.length)];
    v.edgeId = ne.id;
    v.pos = 0;
    v.speed = 0;
  }

  tick(dt: number) {
    // group vehicles by edge once per tick so car-following stays fast with a
    // large fleet; the lists are kept up to date as vehicles change edges
    const onEdge = new Map<number, VehicleState[]>();
    for (const v of this.vehicles) {
      const list = onEdge.get(v.edgeId);
      if (list) list.push(v);
      else onEdge.set(v.edgeId, [v]);
    }
    // red/stop state per edge, evaluated once per tick
    const redAt = new Map<number, boolean>();
    for (const v of this.vehicles) {
      const e = this.graph.edgesById.get(v.edgeId);
      if (!e) {
        this.removeFromList(onEdge, v);
        this.respawn(v);
        this.addToList(onEdge, v);
        continue;
      }
      let red = redAt.get(e.id);
      if (red === undefined) {
        red = !!(this.canPass && this.graph.nodesById.get(e.to)?.signalized && !this.canPass(e.to, e.from));
        redAt.set(e.id, red);
      }
      let target = this.targetSpeed(v, e.density, onEdge.get(v.edgeId) ?? [v]);
      const stopLine = Math.max(0, e.length - trafficSettings.signalHoldBackM);
      // A vehicle already past the stop line (it entered on green) clears the
      // junction; only vehicles before the line stop for red.
      const pastStopLine = v.pos > stopLine + 1e-6;
      if (red && !pastStopLine) {
        const toLine = stopLine - v.pos;
        target = Math.min(
          target,
          toLine <= 0 ? 0 : Math.sqrt(2 * trafficSettings.brakeDecelMps2 * toLine),
        );
      }
      // accelerate / decelerate toward target
      if (v.speed < target) v.speed = Math.min(target, v.speed + trafficSettings.accelerateMps2 * dt);
      else v.speed = Math.max(target, v.speed - trafficSettings.brakeDecelMps2 * dt);
      const prevPos = v.pos;
      v.pos += v.speed * dt;
      // hard limit: a vehicle behind the ambulance never moves closer than
      // minGapM to it, even when a large time step overshoots the braking point
      if (this.blocker && this.blocker.edgeId === e.id && this.blocker.pos > prevPos) {
        const maxPos = this.blocker.pos - trafficSettings.minGapM;
        if (v.pos > maxPos) {
          v.pos = Math.max(prevPos, maxPos);
          v.speed = 0;
        }
      }
      if (red && !pastStopLine && v.pos >= stopLine) {
        // hold at the stop line (never cross on red/yellow)
        if (v.pos >= e.length) this.redLightCrossings++;
        v.pos = stopLine;
        v.speed = 0;
        continue;
      }
      if (v.pos < e.length) continue;
      // reached the junction at the end of this edge: pick the next road
      const next = this.nextEdge(v, e);
      if (!next) {
        this.removeFromList(onEdge, v);
        this.respawn(v);
        this.addToList(onEdge, v);
        continue;
      }
      // Do not enter the next road when its start is still occupied by a
      // queued vehicle; hold at the junction until there is room (no overlap,
      // and a queue cannot spill back through the whole edge).
      let entryBlocked = false;
      for (const o of onEdge.get(next.id) ?? []) {
        if (o !== v && o.pos < trafficSettings.minGapM) { entryBlocked = true; break; }
      }
      if (this.blocker && this.blocker.edgeId === next.id && this.blocker.pos < trafficSettings.minGapM) {
        entryBlocked = true;
      }
      if (entryBlocked) {
        v.pos = e.length;
        v.speed = 0;
        continue;
      }
      this.removeFromList(onEdge, v);
      v.edgeId = next.id;
      v.pos = 0;
      v.speed *= 0.6;
      this.addToList(onEdge, v);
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

  /** Distance (m) from `pos` to the nearest vehicle centre ahead on the edge,
   * or Infinity when no vehicle is ahead. Used by the ambulance to brake
   * kinematically instead of driving into the vehicle in front. */
  nearestVehicleAhead(edgeId: number, pos: number): number {
    let best = Infinity;
    for (const v of this.vehicles) {
      if (v.edgeId !== edgeId || v.pos <= pos) continue;
      const gap = v.pos - pos;
      if (gap < best) best = gap;
    }
    return best;
  }

  /** True when a vehicle sits within minGapM of the start of the edge (queue
   * spillback at the junction). */
  entryOccupied(edgeId: number): boolean {
    for (const v of this.vehicles) {
      if (v.edgeId === edgeId && v.pos < trafficSettings.minGapM) return true;
    }
    return false;
  }

  /** Live traffic-rule check for the HUD and tests. */
  trafficReport(): TrafficReport {
    let moving = 0;
    let stopped = 0;
    let stoppedAtRed = 0;
    let onBlockedEdges = 0;
    let onPrivateEdges = 0;
    for (const v of this.vehicles) {
      const e = this.graph.edgesById.get(v.edgeId);
      if (!e) continue;
      if (e.blocked) onBlockedEdges++;
      if (e.privateAccess) onPrivateEdges++;
      if (v.speed > 0.1) {
        moving++;
        continue;
      }
      stopped++;
      const signalized = this.graph.nodesById.get(e.to)?.signalized;
      if (signalized && this.canPass && !this.canPass(e.to, e.from) && e.length - v.pos <= 2.5) {
        stoppedAtRed++;
      }
    }
    return {
      total: this.vehicles.length,
      moving,
      stopped,
      stoppedAtRed,
      onBlockedEdges,
      onPrivateEdges,
      redLightCrossings: this.redLightCrossings,
    };
  }
}
