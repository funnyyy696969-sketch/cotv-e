import { describe, expect, it } from "vitest";
import { FLEET_CATALOG, formatPost, postFleet, priorityFor } from "../fleet";

describe("fleet priorities", () => {
  it("maps criticality onto documented P1/P2/P3", () => {
    expect(priorityFor("critical").code).toBe("P1");
    expect(priorityFor("uncertain").code).toBe("P2");
    expect(priorityFor("non-critical").code).toBe("P3");
    expect(priorityFor(null).level).toBe(2);
  });
});

describe("fleet posting", () => {
  const node = (id: number, x: number, y: number, degree = 3) => ({
    id,
    x,
    y,
    lat: 12.9 + id * 0.001,
    lng: 77.5 + id * 0.001,
    degree,
    signalized: false,
  });
  const graph = {
    source: "demo-grid",
    center: { lat: 12.9, lng: 77.5 },
    nodes: [node(1, 0, 0), node(2, 500, 0), node(3, 0, 500), node(4, 500, 500)],
    edges: [],
    nodesById: new Map(),
    edgesById: new Map(),
    out: new Map(),
    bounds: { minX: 0, minY: 0, maxX: 500, maxY: 500 },
    turnRestrictions: new Map(),
    signalNodeCount: 0,
    droppedNodes: 0,
    droppedEdges: 0,
  } as unknown as Parameters<typeof postFleet>[0];

  it("stages every unit on a distinct real junction, deterministically", () => {
    const a = postFleet(graph);
    const b = postFleet(graph);
    expect(a).toHaveLength(FLEET_CATALOG.length);
    expect(a.map((u) => u.post?.nodeId)).toEqual(b.map((u) => u.post?.nodeId));
    expect(new Set(a.map((u) => u.post?.nodeId)).size).toBe(FLEET_CATALOG.length);
    for (const u of a) expect(u.post?.lat).toBeGreaterThan(12.9);
  });

  it("formats a missing post honestly", () => {
    expect(formatPost(null)).toBe("post pending network");
    expect(formatPost({ nodeId: 1, lat: 12.9716, lng: 77.5946 })).toBe("12.9716, 77.5946");
  });
});
