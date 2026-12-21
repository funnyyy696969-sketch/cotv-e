import { describe, it, expect } from "vitest";
import { parseMaxspeed, parseMaxspeedMps } from "../units";
import { buildGraph, edgeTravelTime } from "../network";
import { computeSlack, compareLeastSlackFirst } from "../deadline";
import { hungarianMinCost } from "../assignment";
import { edgeStorageCapacity, queueClearance, IRC106_PCU } from "../storage";
import { fundamentalFlow, greenshieldsSpeed, greenbergSpeed, underwoodSpeed } from "../trafficFlow";
import { scoreHospital, compareHospitals } from "../hospitalDiscovery";
import type { HospitalCandidate, LatLng } from "../types";

const center: LatLng = { lat: 12.9716, lng: 77.5946 };
const P = (lat: number, lng: number, id: number) => ({ id, lat, lng });

function hospital(partial: Partial<HospitalCandidate> = {}): HospitalCandidate {
  return {
    id: "h/1", name: "Test Hospital", lat: center.lat, lng: center.lng,
    osmType: "node", tags: { amenity: "hospital" },
    hasEmergencyTag: "unknown", specialties: [], dataCompleteness: 0.5, demo: false,
    ...partial,
  };
}

describe("Phase 1 speed conversion", () => {
  it("converts OSM km/h and mph values exactly", () => {
    expect(parseMaxspeedMps("60")).toBeCloseTo(60 / 3.6, 12);
    expect(parseMaxspeedMps("50 km/h")).toBeCloseTo(50 / 3.6, 12);
    expect(parseMaxspeedMps("30 mph")).toBeCloseTo(30 * 0.44704, 12);
  });

  it("preserves raw text and unit and rejects unsupported values", () => {
    const p = parseMaxspeed("30 mph");
    expect(p.raw).toBe("30 mph");
    expect(p.unit).toBe("mph");
    expect(p.status).toBe("parsed");
    expect(parseMaxspeedMps("none")).toBeNull();
    expect(parseMaxspeedMps("60; 50")).toBeNull();
    expect(parseMaxspeedMps("")).toBeNull();
  });

  it("preserves the OSM tag on the built edge and labels missing values", () => {
    const built = buildGraph({
      ways: [
        { id: 1, nodes: [P(center.lat, center.lng, 1), P(center.lat, center.lng + 0.001, 2)], oneway: true, type: "primary", maxspeed: 60 / 3.6, maxspeedRaw: "60", maxspeedUnit: "km/h", speedSource: "osm", lanes: 2 },
        { id: 2, nodes: [P(center.lat, center.lng + 0.001, 2), P(center.lat + 0.001, center.lng + 0.001, 3)], oneway: true, type: "residential", maxspeed: null, lanes: null },
      ],
      signals: [], restrictions: [], source: "osm",
    }, center).graph;
    const e1 = built.edges.find((e) => e.wayId === 1)!;
    expect(e1.speedLimit).toBeCloseTo(60 / 3.6, 12);
    expect(e1.speedLimitRaw).toBe("60");
    expect(e1.speedLimitUnit).toBe("km/h");
    expect(e1.speedLimitSource).toBe("osm");
    const e2 = built.edges.find((e) => e.wayId === 2)!;
    expect(e2.speedLimitSource).toBe("configurable-default");
    expect(e2.speedLimitRaw).toBeNull();
  });
});

describe("Phase 1 link travel time", () => {
  it("uses t = L / v_link and does not apply BPR on top of density", () => {
    const built = buildGraph({
      ways: [{ id: 1, nodes: [P(center.lat, center.lng, 1), P(center.lat, center.lng + 0.001, 2)], oneway: true, type: "primary", maxspeed: 10, speedSource: "osm", lanes: 1 }],
      signals: [], restrictions: [], source: "osm",
    }, center).graph;
    const e = built.edges[0];
    e.density = 0.5;
    const expectedSpeed = 10 * Math.max(0.18, 1 - 0.85 * 0.5);
    expect(edgeTravelTime(e)).toBeCloseTo(e.length / expectedSpeed, 9);
  });
});

describe("Phase 1 deadline slack", () => {
  it("computes positive, zero and negative slack without clamping", () => {
    expect(computeSlack({ reportTimeS: 0, scenarioBudgetS: 600, nowS: 120, missionEtaS: 300 }).slackS).toBe(180);
    expect(computeSlack({ reportTimeS: 0, scenarioBudgetS: 600, nowS: 300, missionEtaS: 300 }).slackS).toBe(0);
    expect(computeSlack({ reportTimeS: 0, scenarioBudgetS: 600, nowS: 400, missionEtaS: 300 }).slackS).toBe(-100);
  });

  it("rejects zero or negative scenario budgets", () => {
    expect(() => computeSlack({ reportTimeS: 0, scenarioBudgetS: 0, nowS: 0, missionEtaS: 10 })).toThrow();
    expect(() => computeSlack({ reportTimeS: 0, scenarioBudgetS: -1, nowS: 0, missionEtaS: 10 })).toThrow();
  });

  it("tie-breaks by slack, ETA, report time and id", () => {
    const rows = [
      { id: "b", deadlineS: 600, slackS: 10, missionEtaS: 100, reportTimeS: 0 },
      { id: "a", deadlineS: 600, slackS: 10, missionEtaS: 100, reportTimeS: 0 },
      { id: "c", deadlineS: 600, slackS: 0, missionEtaS: 200, reportTimeS: 0 },
    ].sort(compareLeastSlackFirst);
    expect(rows.map((r) => r.id)).toEqual(["c", "a", "b"]);
  });
});

describe("Phase 1 Hungarian assignment", () => {
  it("finds the minimum-cost matching", () => {
    const r = hungarianMinCost([[4, 1], [2, 3]]);
    expect(r.feasible).toBe(true);
    expect(r.assignment).toEqual([1, 0]);
    expect(r.totalCost).toBe(3);
  });

  it("reports infeasible pairs and rows greater than columns", () => {
    expect(hungarianMinCost([[null, null], [1, 2]]).feasible).toBe(false);
    expect(hungarianMinCost([[1, 2], [3, 4], [5, 6]]).feasible).toBe(false);
    expect(hungarianMinCost([[null, 5]]).assignment).toEqual([1]);
  });
});

describe("Phase 1 storage and queue clearance", () => {
  it("uses IRC:106-1990 PCU values with explicit evidence limitation", () => {
    expect(IRC106_PCU.car["10_percent_or_more"]).toBe(1.0);
    expect(IRC106_PCU.bus["10_percent_or_more"]).toBe(3.7);
  });

  it("computes lane storage with experimental scenario length and gap", () => {
    const s = edgeStorageCapacity({ length: 100, lanes: 2 });
    expect(s.maxPcu).toBeCloseTo((2 * 100) / (5.0 + 2.0), 9);
    expect(s.evidence).toBe("EXPERIMENTAL");
  });

  it("computes feasible and infeasible queue clearance", () => {
    expect(queueClearance({ queuePcu: 20, arrivalRatePcuPerS: 0.25, dischargeRatePcuPerS: 0.5, startupLostTimeS: 3 }).clearanceTimeS).toBe(83);
    expect(queueClearance({ queuePcu: 20, arrivalRatePcuPerS: 0.25, dischargeRatePcuPerS: 0.5, startupLostTimeS: 3, timing: "before-startup" }).clearanceTimeS).toBe(86);
    expect(queueClearance({ queuePcu: 20, arrivalRatePcuPerS: 0.5, dischargeRatePcuPerS: 0.5, startupLostTimeS: 3 }).feasible).toBe(false);
    expect(queueClearance({ queuePcu: 20, arrivalRatePcuPerS: 0.6, dischargeRatePcuPerS: 0.5, startupLostTimeS: 3 }).feasible).toBe(false);
    expect(queueClearance({ queuePcu: 0, arrivalRatePcuPerS: 0.5, dischargeRatePcuPerS: 0.5, startupLostTimeS: 3 }).status).toBe("no-queue");
  });
});

describe("Phase 1 traffic-flow reference models", () => {
  it("matches the independent reference fixtures", () => {
    expect(fundamentalFlow(50, 10)).toBe(1800);
    expect(greenshieldsSpeed(15, 150, 50)).toBeCloseTo(10, 12);
    expect(greenbergSpeed(15, 150, 50)).toBeCloseTo(16.479184330021642, 10);
    expect(underwoodSpeed(15, 60, 50)).toBeCloseTo(6.518973127606173, 10);
  });
});

describe("Phase 1 hospital ranking", () => {
  it("ranks by capability tier then travel time and never uses a fake travel time", () => {
    const verified = hospital({ id: "h/v", treatment: { required: "cardiac", eligible: true, level: "verified", reason: "tag", matched: ["cardiology"] } });
    const emergency = hospital({ id: "h/e", hasEmergencyTag: true, treatment: { required: "cardiac", eligible: true, level: "emergency-department", reason: "ed", matched: [] } });
    const unknown = hospital({ id: "h/u", treatment: { required: "cardiac", eligible: true, level: "unverified", reason: "fallback", matched: [] } });
    const sv = scoreHospital(verified, "cardiac", null, null);
    expect(sv.roadTravelTime).toBe(-1); // unavailable sentinel, not 1200
    expect(sv.notes.some((n) => n.toLowerCase().includes("unavailable"))).toBe(true);
    expect(sv.total).toBe(3);
    expect(scoreHospital(emergency, "cardiac", 500, 1000).total).toBe(2);
    expect(scoreHospital(unknown, "cardiac", 100, 500).total).toBe(0);
    const sorted = [unknown, emergency, verified].sort(compareHospitals);
    expect(sorted.map((h) => h.id)).toEqual(["h/v", "h/e", "h/u"]);
  });
});
