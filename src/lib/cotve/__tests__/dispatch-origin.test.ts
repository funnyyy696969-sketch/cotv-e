/**
 * Dispatch-origin correctness suite (incident regression).
 *
 * Pinned here:
 *  1. STALE SPLIT: hospital access nodes must attach to their OWN road when the
 *     dispatch hospital differs from the treatment hospital.
 *  2. FLAT MEASURE: hospital travel time must count the along-edge offset and
 *     the one-way direction.
 *  3. HOSPITAL-BASED UNITS: the dispatched ambulance starts at its home
 *     hospital's road access node, never at an arbitrary point and never on a
 *     synthetic straight-line connector through buildings.
 *
 * The road network is a synthetic but graph-real lattice supplied through the
 * `fetchRoads` dependency — the production dispatch never builds a synthetic
 * grid, it only consumes real OSM ways through this same interface.
 */
import { describe, it, expect } from "vitest";
import { buildGraph, type RawWay } from "../network";
import { approachTimeToSnap, astar, exitTimeFromSnap } from "../baselines";
import { runDispatchFlow } from "../dispatchFlow";
import { getController } from "../simulation";
import { toLocal } from "../geo";
import type { LatLng, LocalPt, RoadGraph } from "../types";

const center: LatLng = { lat: 12.9716, lng: 77.5946 }; // Bengaluru centre

const dLat = (m: number) => m / 111320;
const dLng = (m: number) => m / (111320 * Math.cos((center.lat * Math.PI) / 180));

/** distance from p to segment ab */
function pointSegDist(p: LocalPt, a: LocalPt, b: LocalPt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function pristineSegments(g: RoadGraph): { a: LocalPt; b: LocalPt }[] {
  const segs: { a: LocalPt; b: LocalPt }[] = [];
  for (const e of g.edges) for (let i = 0; i < e.geom.length - 1; i++) segs.push({ a: e.geom[i], b: e.geom[i + 1] });
  return segs;
}

function assertOutEdgesOnRoad(graph: RoadGraph, node: number, segs: { a: LocalPt; b: LocalPt }[], label: string) {
  const outs = (graph.out.get(node) ?? []).map((id) => graph.edgesById.get(id)!);
  expect(outs.length, `${label}: access node must connect to the road network`).toBeGreaterThan(0);
  const n = graph.nodesById.get(node)!;
  for (const e of outs) {
    expect(e.highwayType, `${label}: synthetic service connector must not be in the graph`).not.toBe("service");
    const p1 = e.geom[1] ?? e.geom[0];
    const mid: LocalPt = { x: (n.x + p1.x) / 2, y: (n.y + p1.y) / 2 };
    const minD = Math.min(...segs.map((s) => pointSegDist(mid, s.a, s.b)));
    expect(minD, `${label}: out-edge leaves the road network (phantom segment — likely stale split)`).toBeLessThan(0.75);
  }
}

/** A real-shaped OSM way set: a 7×7 lattice of two-way residential streets. */
function latticeWays(at: LatLng, size = 7, spacingM = 150): RawWay[] {
  const ways: RawWay[] = [];
  let wid = 1;
  const pt = (r: number, c: number) => ({
    id: r * size + c,
    lat: at.lat + dLat((r - (size - 1) / 2) * spacingM),
    lng: at.lng + dLng((c - (size - 1) / 2) * spacingM),
  });
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (c < size - 1) {
        ways.push({ id: wid++, nodes: [pt(r, c), pt(r, c + 1)], oneway: false, type: r % 3 === 0 ? "secondary" : "residential", maxspeed: null, lanes: null });
      }
      if (r < size - 1) {
        ways.push({ id: wid++, nodes: [pt(r, c), pt(r + 1, c)], oneway: false, type: c % 3 === 0 ? "secondary" : "residential", maxspeed: null, lanes: null });
      }
    }
  }
  return ways;
}

function hospitalElement(id: number, lat: number, lng: number, tags: Record<string, string>) {
  return { type: "node" as const, id, lat, lng, tags };
}

describe("dispatch origin (stale edge-split regression)", () => {
  it("attaches every access node to its OWN road and starts the unit at its home hospital", async () => {
    const patient: LatLng = { lat: center.lat + dLat(60), lng: center.lng + dLng(60) };
    const ways = latticeWays(patient);
    const pristine = buildGraph({ ways, signals: [], restrictions: [], source: "osm" }, patient);
    const segs = pristineSegments(pristine.graph);

    // near hospital: emergency department, no declared specialty -> eligible
    // as a receiving facility AND the nearest dispatch origin
    const nearH = hospitalElement(1, center.lat + dLat(70), center.lng + dLng(110), {
      amenity: "hospital", name: "Near General Hospital", emergency: "yes",
    });
    // far hospital: verified cardiology capability -> best treatment match
    const farH = hospitalElement(2, center.lat - dLat(220), center.lng - dLng(220), {
      amenity: "hospital", name: "Far Cardiac Centre", emergency: "yes",
      "healthcare:specialty": "cardiology", phone: "x", website: "x", "addr:street": "x",
    });

    const res = await runDispatchFlow(patient, "Heart emergency", {
      fetchRoads: async () => ({
        ok: true as const,
        network: { ways, signals: [], restrictions: [], source: "osm" as const },
        meta: { osmSignalNodes: 0, turnRestrictions: 0, fetchedAt: Date.now(), license: "ODbL 1.0 — © OpenStreetMap contributors", endpoint: "unit-test OSM ways" },
      }),
      fetchHospitals: async () => ({ ok: true as const, elements: [nearH, farH] }),
      saveManifest: async () => undefined,
    });

    expect(res.ok, res.ok ? "" : res.error).toBe(true);
    if (!res.ok) return;
    expect(res.hospital!.name).toContain("Cardiac");
    expect(res.dispatchHospital!.name).toContain("Near");
    expect(res.dispatchHospital!.id).not.toBe(res.hospital!.id); // exercise the two-insert path
    expect(res.ambulanceId).toBeTruthy();

    const ctrl = getController();
    assertOutEdgesOnRoad(ctrl.graph, ctrl.patientNode, segs, "patient access");

    assertOutEdgesOnRoad(ctrl.graph, ctrl.hospitalNode, segs, "treatment-hospital access");
    assertOutEdgesOnRoad(ctrl.graph, ctrl.depotNode, segs, "dispatch-hospital access");

    // no synthetic service connector exists anywhere in the graph
    expect(ctrl.graph.edges.some((e) => e.highwayType === "service")).toBe(false);

    // the ambulance starts at its home hospital's ROAD access node (on-road),
    // not at a building centroid reached by a straight line through buildings
    const depot = ctrl.graph.nodesById.get(ctrl.depotNode)!;
    const hpt = toLocal(ctrl.projection, { lat: nearH.lat, lng: nearH.lng });
    expect(Math.hypot(depot.x - hpt.x, depot.y - hpt.y)).toBeLessThan(500);

    // every edge on the live route lies on a real OSM road segment
    for (const eId of ctrl.currentRoute!.edgeIds) {
      const e = ctrl.graph.edgesById.get(eId)!;
      expect(e.highwayType).not.toBe("service");
      expect(e.wayId).toBeGreaterThan(0);
      for (let i = 1; i < e.geom.length; i++) {
        const a = e.geom[i - 1], b = e.geom[i];
        const mid: LocalPt = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const minD = Math.min(...segs.map((s) => pointSegDist(mid, s.a, s.b)));
        expect(minD, "route segment must stay on the OSM road network").toBeLessThan(0.75);
      }
    }

    // Rule 1: every simulated unit has a home hospital on this network, and
    // the dispatched unit is based at the hospital it departed from.
    const unit = ctrl.unitById(res.ambulanceId!)!;
    expect(unit).toBeTruthy();
    expect(unit.homeHospitalId).toBe(res.dispatchHospital!.id);
    expect(unit.available).toBe(false);
    expect(unit.homeNode).toBe(ctrl.depotNode);
  });

  it("starts the ambulance at the hospital gate on the public road, not inside a private campus", async () => {
    // far from the previous test's patient so the controller does not reuse its graph
    const patient: LatLng = { lat: center.lat + 0.1 + dLat(60), lng: center.lng + 0.1 + dLng(60) };
    const ways = latticeWays(patient);
    const gridPt = (r: number, c: number) => ({
      id: r * 10 + c,
      lat: patient.lat + dLat((r - 3) * 150),
      lng: patient.lng + dLng((c - 3) * 150),
    });
    const gate = gridPt(2, 2); // public lattice junction
    const inner = { id: 9001, lat: gate.lat + dLat(50), lng: gate.lng + dLng(50) };
    ways.push({
      id: 9999,
      nodes: [gate, inner],
      oneway: false,
      type: "service",
      maxspeed: null,
      lanes: null,
      privateAccess: true,
    });
    const hospital = hospitalElement(7, inner.lat + dLat(5), inner.lng + dLng(5), {
      amenity: "hospital",
      name: "Campus Hospital",
      emergency: "yes",
    });

    const res = await runDispatchFlow(patient, "General illness", {
      fetchRoads: async () => ({
        ok: true as const,
        network: { ways, signals: [], restrictions: [], source: "osm" as const },
        meta: { osmSignalNodes: 0, turnRestrictions: 0, fetchedAt: Date.now(), license: "ODbL 1.0 — © OpenStreetMap contributors", endpoint: "unit-test OSM ways" },
      }),
      fetchHospitals: async () => ({ ok: true as const, elements: [hospital] }),
      saveManifest: async () => undefined,
    });

    expect(res.ok, res.ok ? "" : res.error).toBe(true);
    if (!res.ok) return;
    const ctrl = getController();
    const depot = ctrl.graph.nodesById.get(ctrl.depotNode)!;
    // the unit starts at the public gate, not at the service road inside the campus
    expect(Math.hypot(depot.x - toLocal(ctrl.projection, gate).x, depot.y - toLocal(ctrl.projection, gate).y)).toBeLessThan(1);
    expect(res.dispatchHospital!.access!.lat).toBeCloseTo(gate.lat, 5);
    expect(res.dispatchHospital!.access!.lng).toBeCloseTo(gate.lng, 5);
    const unit = ctrl.unitById(res.ambulanceId!)!;
    expect(unit.homeNode).toBe(ctrl.depotNode);
    // the private service road stays in the graph but is never used as a through-route
    expect(ctrl.graph.edges.some((e) => e.highwayType === "service" && e.privateAccess)).toBe(true);
    for (const edgeId of ctrl.currentRoute!.edgeIds) {
      const e = ctrl.graph.edgesById.get(edgeId)!;
      expect(e.highwayType).not.toBe("service");
      expect(e.privateAccess).toBeFalsy();
    }
  });
});

describe("hospital travel metrics (offset + one-way aware)", () => {
  it("counts the along-edge offset instead of measuring from the edge's from-junction", () => {
    // U --w1--> V --w2--> P ; hospital sits near V on the two-way w1
    const U: LatLng = { lat: center.lat + dLat(320), lng: center.lng };
    const V: LatLng = { lat: center.lat + dLat(4), lng: center.lng };
    const P: LatLng = { lat: V.lat, lng: center.lng + dLng(320) };
    const raw = {
      ways: [
        { id: 1, nodes: [{ id: 0, ...U }, { id: 1, ...V }], oneway: false, type: "residential", maxspeed: null, lanes: null },
        { id: 2, nodes: [{ id: 1, ...V }, { id: 2, ...P }], oneway: false, type: "residential", maxspeed: null, lanes: null },
      ],
      signals: [], restrictions: [], source: "osm" as const,
    };
    const g = buildGraph(raw, center).graph;
    const nodeId = (ll: LatLng) => g.nodes.find((n) => Math.abs(n.lat - ll.lat) < 1e-9 && Math.abs(n.lng - ll.lng) < 1e-9)!.id;
    const u = nodeId(U), v = nodeId(V), p = nodeId(P);
    // hospital 5 m south of V, on w1 (U->V)
    const hosp: LatLng = { lat: V.lat - dLat(5), lng: V.lng };
    const hx = (hosp.lng - center.lng) * (111320 * Math.cos((center.lat * Math.PI) / 180));
    const hy = (hosp.lat - center.lat) * 111320;
    const w1 = g.edges.find((e) => e.from === u && e.to === v)!;
    const snap = { edgeId: w1.id, arcPos: w1.length - 5, x: hx, y: hy, lat: hosp.lat, lng: hosp.lng, distanceM: 5 };

    const oldCost = astar(g, u, p)!.cost;                 // previous flat metric (from-junction)
    const fixed = approachTimeToSnap(g, p, snap)!;        // patient -> hospital access point
    expect(fixed.cost).toBeLessThan(oldCost - 1);         // offset actually counted
    expect(fixed.cost).toBeLessThanOrEqual(astar(g, v, p)!.cost + 1); // <= via V junction

    const exitOld = astar(g, u, p)!.cost;                 // previous dispatch metric
    const exitFixed = exitTimeFromSnap(g, snap, p)!;      // hospital access -> patient
    expect(exitFixed.cost).toBeLessThan(exitOld - 1);
  });

  it("one-way access: exit forward only; never through the closed direction", () => {
    // A ->(oneway) B ->(oneway) C ; hospital just inside A->B, patient at C
    const A: LatLng = { lat: center.lat + dLat(300), lng: center.lng };
    const B: LatLng = { lat: center.lat + dLat(4), lng: center.lng };
    const C: LatLng = { lat: center.lat, lng: center.lng + dLng(300) };
    const raw = {
      ways: [
        { id: 1, nodes: [{ id: 0, ...A }, { id: 1, ...B }], oneway: true, type: "residential", maxspeed: null, lanes: null },
        { id: 2, nodes: [{ id: 1, ...B }, { id: 2, ...C }], oneway: true, type: "residential", maxspeed: null, lanes: null },
      ],
      signals: [], restrictions: [], source: "osm" as const,
    };
    const g = buildGraph(raw, center).graph;
    const nodeId = (ll: LatLng) => g.nodes.find((n) => Math.abs(n.lat - ll.lat) < 1e-9 && Math.abs(n.lng - ll.lng) < 1e-9)!.id;
    const a = nodeId(A), c = nodeId(C);
    const hosp: LatLng = { lat: A.lat - dLat(3), lng: A.lng };
    const w1 = g.edges.find((e) => e.from === a && e.to === nodeId(B))!;
    const snap = { edgeId: w1.id, arcPos: 3, x: 0, y: 0, lat: hosp.lat, lng: hosp.lng, distanceM: 3 };

    // forward exit (to B, then to C) is legal and strictly cheaper than the
    // old from-junction measure (which included the full first edge)
    const exit = exitTimeFromSnap(g, snap, c)!;
    expect(exit.cost).toBeGreaterThan(0);
    expect(exit.cost).toBeLessThan(astar(g, a, c)!.cost);
    // destination in the CLOSED direction (back behind A) is unreachable
    expect(exitTimeFromSnap(g, snap, a)).toBeNull();
  });
});
