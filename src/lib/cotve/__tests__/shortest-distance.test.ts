/**
 * Shortest-road-distance routing regression.
 *
 * The ambulance route must be the minimum ACTUAL OSM road distance, not the
 * minimum travel time. The bug this pins: with congestion in the cost, A* sent
 * the ambulance on a long arterial detour even when a direct street existed.
 */
import { describe, expect, it } from "vitest";
import { buildGraph, makeProjection, routePolyline, snapToRoad, insertAccessNode } from "../network";
import { astar, astarDistance } from "../baselines";
import { planRouteShortest } from "../routeManager";
import { dist } from "../geo";
import type { LatLng, RoadGraph } from "../types";

const center: LatLng = { lat: 12.9716, lng: 77.5946 };
const dLat = (m: number) => m / 111320;
const dLng = (m: number) => m / (111320 * Math.cos((center.lat * Math.PI) / 180));

/** S --A-- G  (short residential street)
 *  S -B- C -G (long primary detour, free-flowing)                    */
function diamond(): RoadGraph {
  const S = { lat: center.lat, lng: center.lng };
  const A = { lat: center.lat, lng: center.lng + dLng(200) };
  const G = { lat: center.lat, lng: center.lng + dLng(220) };
  const B = { lat: center.lat + dLat(500), lng: center.lng + dLng(60) };
  const C = { lat: center.lat + dLat(500), lng: center.lng + dLng(500) };
  const n = (lat: number, lng: number, id: number) => ({ id, lat, lng });
  const raw = {
    ways: [
      { id: 1, nodes: [n(S.lat, S.lng, 1), n(A.lat, A.lng, 2)], oneway: false, type: "living_street", maxspeed: null, lanes: null },
      { id: 2, nodes: [n(A.lat, A.lng, 2), n(G.lat, G.lng, 3)], oneway: false, type: "living_street", maxspeed: null, lanes: null },
      { id: 3, nodes: [n(S.lat, S.lng, 1), n(B.lat, B.lng, 4)], oneway: false, type: "primary", maxspeed: null, lanes: null },
      { id: 4, nodes: [n(B.lat, B.lng, 4), n(C.lat, C.lng, 5)], oneway: false, type: "primary", maxspeed: null, lanes: null },
      { id: 5, nodes: [n(C.lat, C.lng, 5), n(G.lat, G.lng, 3)], oneway: false, type: "primary", maxspeed: null, lanes: null },
    ],
    signals: [],
    restrictions: [],
    source: "osm" as const,
  };
  const g = buildGraph(raw, center).graph;
  // heavy congestion on the direct street, free-flowing arterial
  for (const e of g.edges) e.density = e.highwayType === "living_street" ? 0.95 : 0;
  return g;
}

function nodeByLatLng(g: RoadGraph, lat: number, lng: number): number {
  const found = g.nodes.find((n) => Math.abs(n.lat - lat) < 1e-9 && Math.abs(n.lng - lng) < 1e-9);
  if (!found) throw new Error("fixture node missing");
  return found.id;
}

function chainLength(g: RoadGraph, edgeIds: number[]): number {
  return edgeIds.reduce((s, id) => s + (g.edgesById.get(id)?.length ?? 0), 0);
}

function polylineLength(g: RoadGraph, edgeIds: number[]): number {
  const pts = routePolyline(g, edgeIds);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
  return len;
}

describe("A* shortest road distance", () => {
  it("minimises real OSM segment length instead of congested travel time", () => {
    const g = diamond();
    const S = nodeByLatLng(g, center.lat, center.lng);
    const G = nodeByLatLng(g, center.lat, center.lng + dLng(220));

    const distanceRoute = astarDistance(g, S, G)!;
    const timeRoute = astar(g, S, G)!;
    expect(distanceRoute).not.toBeNull();

    const shortLen = chainLength(g, distanceRoute.edgeIds);
    const longLen = chainLength(g, timeRoute.edgeIds);
    // the time-based planner prefers the long free-flowing arterial ...
    expect(longLen).toBeGreaterThan(shortLen);
    // ... but the distance planner must take the direct street
    expect(shortLen).toBeLessThan(longLen);
    expect(distanceRoute.cost).toBeCloseTo(shortLen, 6); // cost IS distance
    expect(distanceRoute.distance).toBeCloseTo(shortLen, 6);

    // the drawn polyline is exactly the calculated path, in metres
    expect(polylineLength(g, distanceRoute.edgeIds)).toBeCloseTo(shortLen, 3);

    // no longer route exists: every simple alternative is longer
    expect(shortLen).toBeLessThan(chainLength(g, timeRoute.edgeIds));
  });

  it("planRouteShortest returns the A* path with a connected node sequence", () => {
    const g = diamond();
    const S = nodeByLatLng(g, center.lat, center.lng);
    const G = nodeByLatLng(g, center.lat, center.lng + dLng(220));
    const route = planRouteShortest(g, S, G);
    expect(route.mode).toBe("astar-distance");
    expect(route.nodePath[0]).toBe(S);
    expect(route.nodePath[route.nodePath.length - 1]).toBe(G);
    expect(route.nodePath).toHaveLength(route.edgeIds.length + 1);
    for (let i = 0; i < route.edgeIds.length; i++) {
      const e = g.edgesById.get(route.edgeIds[i])!;
      expect(e.from).toBe(route.nodePath[i]);
      expect(e.to).toBe(route.nodePath[i + 1]);
    }
  });

  it("routes from a mid-road snapped access node (nearest road, not nearest junction)", () => {
    const g = diamond();
    const proj = makeProjection(center);
    // a point beside the middle of the direct street (3 m off the road)
    const snap = snapToRoad(g, proj, 100, 3, 50)!;
    expect(snap).not.toBeNull();
    expect(snap.distanceM).toBeLessThan(6);
    expect(snap.arcPos).toBeGreaterThan(50); // mid-edge, not an endpoint
    const access = insertAccessNode(g, snap, "patient-access");
    const G = nodeByLatLng(g, center.lat, center.lng + dLng(220));
    const route = planRouteShortest(g, access, G);
    expect(route.nodePath[0]).toBe(access);
    expect(route.length).toBeGreaterThan(0);
    // the drawn geometry begins at the snapped access node
    const pts = routePolyline(g, route.edgeIds);
    const accessNode = g.nodesById.get(access)!;
    expect(dist(pts[0].x, pts[0].y, accessNode.x, accessNode.y)).toBeLessThan(0.5);
  });

  it("returns the minimum road distance on randomized one-way grids (matches a length Dijkstra)", () => {
    // deterministic LCG so the test is reproducible
    let seed = 42;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const size = 6;
    const step = 100;
    for (let round = 0; round < 20; round++) {
      const ways: { id: number; nodes: { id: number; lat: number; lng: number }[]; oneway: boolean; type: string; maxspeed: number | null; lanes: number | null }[] = [];
      let wid = 1;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const at = (lat: number, lng: number, id: number) => ({ id, lat, lng });
          const ll = (rr: number, cc: number, id: number) =>
            at(center.lat + dLat((rr - 2) * step), center.lng + dLng((cc - 2) * step), id);
          if (c < size - 1 && rnd() > 0.12) {
            ways.push({ id: wid++, nodes: [ll(r, c, r * size + c), ll(r, c + 1, r * size + c + 1)], oneway: rnd() < 0.35, type: "residential", maxspeed: null, lanes: null });
          }
          if (r < size - 1 && rnd() > 0.12) {
            ways.push({ id: wid++, nodes: [ll(r, c, r * size + c), ll(r + 1, c, (r + 1) * size + c)], oneway: rnd() < 0.35, type: "residential", maxspeed: null, lanes: null });
          }
        }
      }
      const g = buildGraph({ ways, signals: [], restrictions: [], source: "osm" }, center).graph;
      const from = g.nodes.find((n) => Math.abs(n.lat - (center.lat - dLat(2 * step))) < 1e-9 && Math.abs(n.lng - (center.lng - dLng(2 * step))) < 1e-9);
      const to = g.nodes.find((n) => Math.abs(n.lat - (center.lat + dLat(2 * step))) < 1e-9 && Math.abs(n.lng - (center.lng + dLng(2 * step))) < 1e-9);
      if (!from || !to) continue;

      // independent reference: node-based Dijkstra with the same length cost
      const best = new Map<number, number>([[from.id, 0]]);
      const queue: [number, number][] = [[0, from.id]];
      const settled = new Set<number>();
      let reference: number | null = null;
      while (queue.length) {
        queue.sort((a, b) => a[0] - b[0]);
        const [d, u] = queue.shift()!;
        if (settled.has(u)) continue;
        settled.add(u);
        if (u === to.id) { reference = d; break; }
        for (const eid of g.out.get(u) ?? []) {
          const e = g.edgesById.get(eid)!;
          const nd = d + e.length;
          if (nd < (best.get(e.to) ?? Infinity)) { best.set(e.to, nd); queue.push([nd, e.to]); }
        }
      }

      const route = astarDistance(g, from.id, to.id);
      if (reference === null) {
        expect(route).toBeNull();
        continue;
      }
      expect(route).not.toBeNull();
      expect(route!.cost).toBeCloseTo(reference, 6);
      expect(chainLength(g, route!.edgeIds)).toBeCloseTo(reference, 6);
      // and the polyline that Leaflet draws has that same length
      expect(polylineLength(g, route!.edgeIds)).toBeCloseTo(reference, 3);
    }
  });
});
