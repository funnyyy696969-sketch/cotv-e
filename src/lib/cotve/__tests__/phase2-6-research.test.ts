import { describe, it, expect } from "vitest";
import { websterCycle, effectiveGreenS, irc93SaturationFlow, clearanceCheck } from "../signalTiming";
import { downstreamGreenFeasible, edgeOccupancy } from "../gridlock";
import { resolveConflicts } from "../conflict";
import { deliverMessage, makeCommunicationRng } from "../communication";
import { dbscan, kDistances, gaussianKde } from "../spatial";
import { gruStep, gruSequence } from "../gru";
import { meanAggregate, sageForward, initSageWeights } from "../graphsage";
import { routingStepReward, routingRewardConfig } from "../reward";
import { benchmarkStatus } from "../benchmarks";
import { generateDemoGrid } from "../network";
import { SimulationController, type SimUnit } from "../simulation";
import { SignalController } from "../signals";
import { runMultiSeedExperiment } from "../experiments";
import { edgeStorageCapacity } from "../storage";
import type { VehicleState } from "../types";

const center = { lat: 12.9716, lng: 77.5946 };

describe("Phase 2 signal timing and gridlock", () => {
  it("computes Webster cycle and effective green; rejects Y >= 1", () => {
    const w = websterCycle(20, 0.8);
    expect(w.feasible).toBe(true);
    expect(w.cycleS).toBeCloseTo(175, 9);
    expect(effectiveGreenS(175, 20, 0.4, 0.8)).toBeCloseTo(77.5, 9);
    expect(websterCycle(20, 1).feasible).toBe(false);
  });

  it("uses IRC:93 saturation flow and amber range", () => {
    expect(irc93SaturationFlow(6)).toBe(3150);
    expect(irc93SaturationFlow(3.5)).toBe(1890);
    expect(() => irc93SaturationFlow(10)).not.toThrow();
    expect(clearanceCheck(3, 1.2).ok).toBe(true);
    expect(clearanceCheck(1, 1.2).ok).toBe(false);
  });

  it("prevents Phantom Green Light when downstream space is below one PCU", () => {
    const g = generateDemoGrid(center).graph;
    const edge = g.edges.find((e) => e.length > 100)!;
    const cap = edgeStorageCapacity(edge).maxPcu;
    const vehicles: VehicleState[] = [];
    let pcu = 0;
    let id = 0;
    while (pcu < cap) {
      vehicles.push({ id: id++, edgeId: edge.id, pos: 10 + pcu, speed: 0, color: 0, kind: "bus" });
      pcu += 3.7;
    }
    const occ = edgeOccupancy(g, vehicles, edge.id)!;
    expect(occ.spillback).toBe(true);
    const decision = downstreamGreenFeasible(g, vehicles, edge.id);
    expect(decision.clear).toBe(false);

    const ctrl = new SignalController(g);
    const node = g.nodes.find((n) => n.signalized)!;
    const s = ctrl.states.get(node.id)!;
    const axis = s.greenAxis === 0 ? 1 : 0;
    const before = ctrl.phantomGreenPrevented;
    ctrl.update(0.1, [{ nodeId: node.id, distanceM: 100, axis, passed: false, downstreamClear: false }]);
    expect(ctrl.phantomGreenPrevented).toBe(before + 1);
    expect(s.priority).toBe("none");
  });

  it("counts the same refused approach once, not once per tick", () => {
    const g = generateDemoGrid(center).graph;
    const ctrl = new SignalController(g);
    const node = g.nodes.find((n) => n.signalized)!;
    const s = ctrl.states.get(node.id)!;
    const axis = s.greenAxis === 0 ? 1 : 0;
    const before = ctrl.phantomGreenPrevented;
    ctrl.update(0.1, [{ nodeId: node.id, distanceM: 100, axis, passed: false, downstreamClear: false }]);
    ctrl.update(0.1, [{ nodeId: node.id, distanceM: 90, axis, passed: false, downstreamClear: false }]);
    expect(ctrl.phantomGreenPrevented).toBe(before + 1);
  });

  it("resolves conflicting ambulance axes by slack and safety", () => {
    const res = resolveConflicts([
      { id: "a", nodeId: 1, axis: 0, distanceM: 80, slackS: 20, missionEtaS: 100, reportTimeS: 0, downstreamClear: true },
      { id: "b", nodeId: 1, axis: 1, distanceM: 70, slackS: 5, missionEtaS: 100, reportTimeS: 0, downstreamClear: true },
      { id: "c", nodeId: 1, axis: 1, distanceM: 20, slackS: -10, missionEtaS: 50, reportTimeS: 0, downstreamClear: false },
    ]);
    expect(res.granted.map((r) => r.id)).toEqual(["b"]);
    expect(res.deferred.map((r) => r.request.id).sort()).toEqual(["a", "c"]);
  });

  it("uses the conflict resolver for live multi-ambulance signal requests", () => {
    const built = generateDemoGrid(center, 7);
    const ctrl = new SimulationController();
    ctrl.setup(built.graph, built.projection, { trafficSeed: 7 });
    const node = built.graph.nodes.find((n) =>
      n.signalized && n.signalAxes && n.signalAxes[0].length > 0 && n.signalAxes[1].length > 0,
    )!;
    expect(node).toBeTruthy();
    const incomingForAxis = (axis: 0 | 1) => built.graph.edges.find((e) =>
      e.to === node.id && node.signalAxes![axis].some((id) => built.graph.edgesById.get(id)!.to === e.from),
    )!;
    const edgeA = incomingForAxis(0);
    const edgeB = incomingForAxis(1);
    expect(edgeA).toBeTruthy();
    expect(edgeB).toBeTruthy();
    const nodeA = built.graph.nodesById.get(edgeA.from)!;
    const nodeB = built.graph.nodesById.get(edgeB.from)!;
    ctrl.registerFleet([
      { id: "A", type: "ALS", homeHospitalId: "HA", homeHospitalName: "HA", post: { nodeId: nodeA.id, lat: nodeA.lat, lng: nodeA.lng } },
      { id: "B", type: "ALS", homeHospitalId: "HB", homeHospitalName: "HB", post: { nodeId: nodeB.id, lat: nodeB.lat, lng: nodeB.lng } },
    ]);
    const prepare = (u: SimUnit, edgeId: number, budgetS: number) => {
      const edge = built.graph.edgesById.get(edgeId)!;
      u.available = false;
      u.status = "en-route-patient";
      u.leg = "to-patient";
      u.emergencyId = u.id;
      u.emergencyText = "cardiac";
      u.metrics.criticality = "critical";
      u.patientNode = node.id;
      u.destinationNode = node.id;
      u.reportTimeS = 0;
      u.scenarioBudgetS = budgetS;
      u.state.nodeId = edge.from;
      u.state.edgeId = edge.id;
      u.state.edgePos = 0;
      u.state.routeIdx = 0;
      u.state.route = {
        nodePath: [edge.from, node.id], edgeIds: [edge.id], length: edge.length,
        estimatedTime: edge.length / edge.speedLimit, mode: "astar-distance",
        invalidActionCount: 0, steps: 1,
      };
      u.relevantIntersections.add(node.id);
    };
    // A has more slack; B must win the conflicting intersection.
    prepare(ctrl.units[0], edgeA.id, 1000);
    prepare(ctrl.units[1], edgeB.id, 10);
    ctrl.tick(0.05);
    const state = ctrl.signals.states.get(node.id)!;
    expect(state.priorityAxis).toBe(1);
    expect(state.priority).not.toBe("none");
  });
});

describe("Phase 2 communication scenario", () => {
  it("delivers, drops and flags stale messages", () => {
    const rng = makeCommunicationRng(1);
    const delivered = deliverMessage({ sentAtMs: 0, payload: "eta" }, 200, rng, { latencyMs: 100, packetLossProbability: 0, staleAfterMs: 500 });
    expect(delivered.delivered).toBe(true);
    expect(delivered.receivedAtMs).toBe(100);
    expect(delivered.stale).toBe(false);
    const lost = deliverMessage({ sentAtMs: 0, payload: "eta" }, 200, rng, { latencyMs: 100, packetLossProbability: 1, staleAfterMs: 500 });
    expect(lost.delivered).toBe(false);
    const stale = deliverMessage({ sentAtMs: 0, payload: "eta" }, 1000, rng, { latencyMs: 100, packetLossProbability: 0, staleAfterMs: 500 });
    expect(stale.stale).toBe(true);
  });
});

describe("Phase 3 geographic calculations", () => {
  it("runs DBSCAN, k-distance and Gaussian KDE with explicit parameters", () => {
    const pts = [
      { lat: 12.9716, lng: 77.5946 },
      { lat: 12.9717, lng: 77.5947 },
      { lat: 12.9718, lng: 77.5948 },
      { lat: 12.98, lng: 77.60 },
    ];
    const res = dbscan(pts, 100, 2);
    expect(res.clusterCount).toBe(1);
    expect(res.noiseCount).toBe(1);
    expect(kDistances(pts, 1).length).toBe(4);
    const kde = gaussianKde(pts, [{ lat: 12.9717, lng: 77.5947 }], 100);
    expect(kde[0].density).toBeGreaterThan(0);
  });
});

describe("Phase 4 GRU, GraphSAGE and PPO reward", () => {
  it("follows the original GRU update equations", () => {
    const p = {
      Wz: [[0]], Wr: [[0]], Wh: [[0]], Uz: [[0]], Ur: [[0]], Uh: [[0]],
      bz: [0], br: [0], bh: [0],
    };
    // z=0.5, r=0.5, h~=0 => h' = 0.5 * h
    expect(gruStep([1], [2], p).h[0]).toBeCloseTo(1, 12);
    expect(gruSequence([[1], [1]], [2], p)).toEqual([[1], [0.5]]);
  });

  it("implements GraphSAGE mean aggregation and L2 normalization", () => {
    expect(meanAggregate([[1, 3], [3, 5]])).toEqual([2, 4]);
    const w = {
      Wself: [[1, 0], [0, 1]], Wneigh: [[0, 0], [0, 0]], b: [0, 0], inDim: 2, outDim: 2,
    };
    const out = sageForward(
      new Map([[1, [1, 0]], [2, [0, 1]]]),
      new Map([[1, [2]], [2, [1]]]),
      w,
      1,
      42,
    );
    const e = out.embeddings.get(1)!;
    expect(Math.hypot(...e)).toBeCloseTo(1, 9);
    expect(out.sampledNeighbors.get(1)).toEqual([2]);
    expect(initSageWeights(2, 4, 1).Wself.length).toBe(4);
  });

  it("uses documented experimental reward terms", () => {
    const r = routingStepReward({ progressDeltaM: 50, maxDistM: 500, edgeTravelTimeS: 60, edgeDensity: 0.2, relaxedMove: false });
    expect(r).toBeCloseTo(0.1 - 0.02 * (60 / routingRewardConfig.timeNormS) - 0.05 * 0.2, 12);
    expect(routingRewardConfig.evidence).toBe("EXPERIMENTAL");
  });
});

describe("Phase 6 benchmark availability", () => {
  it("marks unverified benchmarks unavailable instead of inventing results", () => {
    expect(benchmarkStatus("metr-la")?.availability).toBe("UNAVAILABLE");
    expect(benchmarkStatus("rescO-cologne8")?.availability).toBe("UNAVAILABLE");
    expect(benchmarkStatus("rmtc")).toBeTruthy();
  });

  it("runs a reproducible synthetic multi-seed experiment without benchmark claims", () => {
    const opts = { seeds: [1], trainBudgetMs: 0, dt: 0.05, maxTicks: 100000 };
    const first = runMultiSeedExperiment(opts);
    const second = runMultiSeedExperiment(opts);
    expect(first.runs[0].completed).toBe(true);
    expect(first.runs[0]).toEqual(second.runs[0]);
    expect(first.protocol.type).toBe("synthetic-demo-grid");
    expect(first.protocol.note.toLowerCase()).toContain("not a benchmark result");
    expect(first.summary.totalTimeS.n).toBe(1);
  }, 60000);
});
