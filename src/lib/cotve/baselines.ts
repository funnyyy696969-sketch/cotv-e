import type { RoadGraph, RoadSnap } from "./types";
import { edgeTravelTime, isTurnAllowed } from "./network";

export interface PathResult {
  nodePath: number[];
  edgeIds: number[];
  cost: number; // estimated travel time (s)
  distance: number; // meters
}

function finish(
  graph: RoadGraph,
  edgeChain: number[],
  start: number,
  costOf: (e: RoadGraph["edges"][number]) => number,
): PathResult {
  const nodePath = [start];
  let distance = 0;
  let cost = 0;
  for (const id of edgeChain) {
    const e = graph.edgesById.get(id)!;
    nodePath.push(e.to);
    distance += e.length;
    cost += costOf(e);
  }
  return { nodePath, edgeIds: edgeChain, cost, distance };
}

/**
 * Edge-based Dijkstra over estimated travel time with LIVE congestion.
 * Skips blocked edges and rejects turns banned by real OSM restrictions.
 */
export function dijkstra(graph: RoadGraph, start: number, goal: number): PathResult | null {
  if (start === goal) return { nodePath: [start], edgeIds: [], cost: 0, distance: 0 };
  const distE = new Map<number, number>();
  const prevE = new Map<number, number>();
  const done = new Set<number>();
  const pq: [number, number][] = [];
  for (const eId of graph.out.get(start) ?? []) {
    const e = graph.edgesById.get(eId)!;
    if (e.blocked || e.privateAccess) continue;
    distE.set(eId, edgeTravelTime(e));
    prevE.set(eId, -1);
    pq.push([distE.get(eId)!, eId]);
  }
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, eId] = pq.shift()!;
    if (done.has(eId)) continue;
    done.add(eId);
    const e = graph.edgesById.get(eId)!;
    if (e.to === goal) {
      const chain: number[] = [];
      let cur = eId;
      while (cur !== -1) {
        chain.push(cur);
        cur = prevE.get(cur)!;
      }
      chain.reverse();
      return finish(graph, chain, start, edgeTravelTime);
    }
    for (const nId of graph.out.get(e.to) ?? []) {
      const n = graph.edgesById.get(nId)!;
      if (n.blocked || n.privateAccess || done.has(nId)) continue;
      if (!isTurnAllowed(graph, e, n)) continue;
      const nd = d + edgeTravelTime(n);
      if (nd < (distE.get(nId) ?? Infinity)) {
        distE.set(nId, nd);
        prevE.set(nId, eId);
        pq.push([nd, nId]);
      }
    }
  }
  return null;
}

/**
 * Edge-based A* on the REAL OSM road graph.
 *
 * Generic core used by both cost models below. `g` is the accumulated edge
 * cost, `f = g + h`, and the queue is kept ordered by `f`. `h` must be
 * admissible for the chosen cost (never overestimate the remaining cost).
 * Blocked edges are skipped and real OSM turn restrictions are honoured.
 *
 * The parent map is keyed by EDGE id, which makes `came_from` unambiguous at
 * junctions where the same node can be reached by several roads; the chain is
 * reversed once at the end to produce start → … → goal.
 */
function astarCore(
  graph: RoadGraph,
  start: number,
  goal: number,
  costOf: (e: RoadGraph["edges"][number]) => number,
  h: (nodeId: number) => number,
): PathResult | null {
  if (start === goal) return { nodePath: [start], edgeIds: [], cost: 0, distance: 0 };
  const gE = new Map<number, number>();
  const prevE = new Map<number, number>();
  const done = new Set<number>();
  const pq: [number, number][] = []; // [f, edgeId]
  for (const eId of graph.out.get(start) ?? []) {
    const e = graph.edgesById.get(eId)!;
    if (e.blocked || e.privateAccess) continue;
    const g = costOf(e);
    gE.set(eId, g);
    prevE.set(eId, -1);
    pq.push([g + h(e.to), eId]);
  }
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [, eId] = pq.shift()!;
    if (done.has(eId)) continue;
    done.add(eId);
    const e = graph.edgesById.get(eId)!;
    if (e.to === goal) {
      const chain: number[] = [];
      let cur = eId;
      while (cur !== -1) {
        chain.push(cur);
        cur = prevE.get(cur)!;
      }
      chain.reverse();
      return finish(graph, chain, start, costOf);
    }
    const ge = gE.get(eId)!;
    for (const nId of graph.out.get(e.to) ?? []) {
      const n = graph.edgesById.get(nId)!;
      if (n.blocked || n.privateAccess || done.has(nId)) continue;
      if (!isTurnAllowed(graph, e, n)) continue;
      const ng = ge + costOf(n);
      if (ng < (gE.get(nId) ?? Infinity)) {
        gE.set(nId, ng);
        prevE.set(nId, eId);
        pq.push([ng + h(n.to), nId]);
      }
    }
  }
  return null;
}

/**
 * SHORTEST ROAD DISTANCE A* — the ambulance's route planner.
 *
 * g_score = actual OSM segment length in metres (no traffic, no congestion,
 * no priority, no hospital preference, no turn penalty).
 * h_score = straight-line (projected geodesic) distance to the goal in metres,
 * which can never exceed the remaining road distance, so it is admissible.
 * f_score = g_score + h_score. The result is the minimum total road distance.
 */
export function astarDistance(graph: RoadGraph, start: number, goal: number): PathResult | null {
  const gNode = graph.nodesById.get(goal);
  if (!gNode) return null;
  return astarCore(
    graph,
    start,
    goal,
    (e) => e.length,
    (nodeId) => {
      const n = graph.nodesById.get(nodeId)!;
      return Math.hypot(n.x - gNode.x, n.y - gNode.y);
    },
  );
}

/** A* on estimated TRAVEL TIME with live congestion (used only for the
 * baseline comparison — never for the ambulance's shortest-distance route). */
export function astar(graph: RoadGraph, start: number, goal: number): PathResult | null {
  const gNode = graph.nodesById.get(goal);
  if (!gNode) return null;
  const maxSpeed = Math.max(...graph.edges.map((e) => e.speedLimit), 1);
  return astarCore(
    graph,
    start,
    goal,
    (e) => edgeTravelTime(e),
    (nodeId) => {
      const a = graph.nodesById.get(nodeId)!;
      return Math.hypot(a.x - gNode.x, a.y - gNode.y) / maxSpeed;
    },
  );
}

export function closestNodeTo(graph: RoadGraph, x: number, y: number): number {
  let best = graph.nodes[0].id;
  let bd = Infinity;
  for (const n of graph.nodes) {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bd) { bd = d; best = n.id; }
  }
  return best;
}

export interface SnapTravel {
  cost: number;
  distance: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * Travel time/distance from a road-access SNAP POINT (hospital entrance,
 * patient access) to node `dest`, honoring oneway direction and the
 * along-edge offset.
 *
 * The vehicle sits ON edge e at arcPos: it may always continue FORWARD to
 * e.to; it may travel back to e.from only when the road is two-way (a
 * one-way forbids reversing). Measuring from e.from instead — the previous
 * approach — ignores where on the edge the access point actually is and can
 * rank a hospital that is physically nearest as the wrong dispatch origin.
 *
 * Returns null when no legal directed path exists from the access point.
 */
export function exitTimeFromSnap(graph: RoadGraph, snap: RoadSnap, dest: number): SnapTravel | null {
  const e = graph.edgesById.get(snap.edgeId);
  if (!e || e.blocked || e.privateAccess) return null;
  const frac = e.length > 0 ? clamp01(snap.arcPos / e.length) : 0;
  const tEdge = edgeTravelTime(e);
  let best: SnapTravel | null = null;
  const fwd = astar(graph, e.to, dest);
  if (fwd) {
    best = { cost: tEdge * (1 - frac) + fwd.cost, distance: e.length * (1 - frac) + fwd.distance };
  }
  if (!e.oneway) {
    const bwd = astar(graph, e.from, dest);
    if (bwd) {
      const via: SnapTravel = { cost: tEdge * frac + bwd.cost, distance: e.length * frac + bwd.distance };
      if (!best || via.cost < best.cost) best = via;
    }
  }
  return best;
}

/**
 * Travel time/distance from node `src` to a road-access SNAP POINT on edge e
 * (the patient→hospital / approach side). Enter at e.from and drive `frac`
 * of the edge — always legal; or, on two-way roads only, arrive via e.to
 * and drive back the remaining part. Returns null when the access point is
 * not legally reachable from src.
 */
export function approachTimeToSnap(graph: RoadGraph, src: number, snap: RoadSnap): SnapTravel | null {
  const e = graph.edgesById.get(snap.edgeId);
  if (!e || e.blocked || e.privateAccess) return null;
  const frac = e.length > 0 ? clamp01(snap.arcPos / e.length) : 0;
  const tEdge = edgeTravelTime(e);
  let best: SnapTravel | null = null;
  const viaFrom = astar(graph, src, e.from);
  if (viaFrom) {
    best = { cost: viaFrom.cost + tEdge * frac, distance: viaFrom.distance + e.length * frac };
  }
  if (!e.oneway) {
    const viaTo = astar(graph, src, e.to);
    if (viaTo) {
      const via: SnapTravel = { cost: viaTo.cost + tEdge * (1 - frac), distance: viaTo.distance + e.length * (1 - frac) };
      if (!best || via.cost < best.cost) best = via;
    }
  }
  return best;
}
