import {
  generateDemoGrid,
  insertAccessNode,
  snapToRoad,
  type BuiltGraph,
} from "./network";
import { SimulationController, type DispatchPayload } from "./simulation";
import type { HospitalCandidate, LatLng } from "./types";

/**
 * Reproducible multi-seed experiment runner for the CURRENT in-browser
 * simulation on the synthetic demo grid. Seeds control the demo graph and
 * traffic simulator. This is a synthetic, single-vehicle, scripted scenario;
 * it is NOT a Bengaluru field experiment and does NOT claim unavailable
 * benchmark results.
 */
export interface MultiSeedExperimentConfig {
  seeds?: number[];
  center?: LatLng;
  /** 0 skips PPO quick-training and uses the shortest-path planner. */
  trainBudgetMs?: number;
  dt?: number;
  maxTicks?: number;
  /** Optional CONFIGURABLE scenario budget, not a clinical threshold. */
  scenarioBudgetS?: number;
}

export interface SeedExperimentResult {
  seed: number;
  completed: boolean;
  error: string | null;
  ticks: number;
  responseTimeS: number | null;
  pickupDurationS: number | null;
  transportTimeS: number | null;
  totalTimeS: number | null;
  routeDistanceM: number | null;
  signalWaitS: number | null;
  signalRequests: number | null;
  signalActivations: number | null;
  signalRestorations: number | null;
  phantomGreenPrevented: number | null;
  reroutes: number | null;
  initialEtaToPatientS: number | null;
  etaErrorS: number | null;
}

export interface MultiSeedExperimentResult {
  protocol: {
    type: "synthetic-demo-grid";
    note: string;
    seeds: number[];
    center: LatLng;
    trainBudgetMs: number;
    dt: number;
    maxTicks: number;
    scenarioBudgetS: number | null;
  };
  runs: SeedExperimentResult[];
  summary: Record<string, { n: number; mean: number | null; std: number | null; min: number | null; max: number | null }>;
}

const METRIC_KEYS = [
  "responseTimeS",
  "pickupDurationS",
  "transportTimeS",
  "totalTimeS",
  "routeDistanceM",
  "signalWaitS",
  "signalRequests",
  "signalActivations",
  "signalRestorations",
  "phantomGreenPrevented",
  "reroutes",
  "initialEtaToPatientS",
  "etaErrorS",
] as const;

function makePayload(built: BuiltGraph, center: LatLng): DispatchPayload {
  const patient = { lat: center.lat + 0.0005, lng: center.lng + 0.0005 };
  const hospital: HospitalCandidate = {
    id: "experiment-hospital",
    name: "Experiment Hospital",
    lat: center.lat + 0.004,
    lng: center.lng - 0.004,
    osmType: "node",
    tags: { amenity: "hospital", name: "Experiment Hospital" },
    hasEmergencyTag: true,
    specialties: ["cardiology"],
    dataCompleteness: 0.5,
    demo: true,
  };
  const px = (patient.lng - built.projection.center.lng) * built.projection.mPerDegLng;
  const py = (patient.lat - built.projection.center.lat) * built.projection.mPerDegLat;
  const snap = snapToRoad(built.graph, built.projection, px, py, 200);
  const hx = (hospital.lng - built.projection.center.lng) * built.projection.mPerDegLng;
  const hy = (hospital.lat - built.projection.center.lat) * built.projection.mPerDegLat;
  const hsnap = snapToRoad(built.graph, built.projection, hx, hy, 500);
  if (!snap || !hsnap) throw new Error("Experiment fixture could not snap patient or hospital to a road.");
  const patientAccessNode = insertAccessNode(built.graph, snap, "patient-access");
  const hospitalAccessNode = insertAccessNode(built.graph, hsnap, "hospital-access");
  return {
    patient,
    emergencyText: "Heart emergency",
    emergencyKind: "cardiac",
    hospital,
    dispatchHospital: hospital,
    patientAccessNode,
    hospitalAccessNode,
    dispatchHospitalNode: hospitalAccessNode,
    patientAccess: snap,
    hospitalAccess: hsnap,
    dispatchHospitalAccess: hsnap,
    classification: {
      criticality: "critical",
      matchedRule: "cardiac emergency",
      notes: "synthetic experiment fixture",
    },
  };
}

function runOneSeed(config: Required<Pick<MultiSeedExperimentConfig, "center" | "trainBudgetMs" | "dt" | "maxTicks">> & { seed: number; scenarioBudgetS: number | null }): SeedExperimentResult {
  const empty: SeedExperimentResult = {
    seed: config.seed,
    completed: false,
    error: null,
    ticks: 0,
    responseTimeS: null,
    pickupDurationS: null,
    transportTimeS: null,
    totalTimeS: null,
    routeDistanceM: null,
    signalWaitS: null,
    signalRequests: null,
    signalActivations: null,
    signalRestorations: null,
    phantomGreenPrevented: null,
    reroutes: null,
    initialEtaToPatientS: null,
    etaErrorS: null,
  };
  try {
    const built = generateDemoGrid(config.center, config.seed);
    const ctrl = new SimulationController();
    ctrl.setup(built.graph, built.projection, { trafficSeed: config.seed });
    const payload = makePayload(built, config.center);
    if (config.scenarioBudgetS !== null) payload.scenarioBudgetS = config.scenarioBudgetS;
    const dispatched = ctrl.dispatch(payload, config.trainBudgetMs);
    if (!dispatched.ok) return { ...empty, error: dispatched.error ?? "dispatch failed" };
    const initialEta = ctrl.status().etaPatient;
    let ticks = 0;
    while (ctrl.phase !== "complete" && ctrl.phase !== "error" && ticks < config.maxTicks) {
      ctrl.tick(config.dt);
      ticks++;
    }
    if (ctrl.phase !== "complete") {
      return { ...empty, ticks, error: ctrl.phase === "error" ? ctrl.errorMessage : `timeout after ${config.maxTicks} ticks` };
    }
    const m = ctrl.metrics;
    const responseTimeS = m.responseTime;
    return {
      seed: config.seed,
      completed: true,
      error: null,
      ticks,
      responseTimeS,
      pickupDurationS: m.pickupDuration,
      transportTimeS: m.transportTime,
      totalTimeS: m.totalTime,
      routeDistanceM: ctrl.routeDistanceTraveled,
      signalWaitS: (m.legs.toPatient?.signalWaitTime ?? 0) + (m.legs.toHospital?.signalWaitTime ?? 0),
      signalRequests: m.signalRequests,
      signalActivations: m.signalActivations,
      signalRestorations: m.signalRestorations,
      phantomGreenPrevented: ctrl.signals.phantomGreenPrevented,
      reroutes: m.reroutes,
      initialEtaToPatientS: initialEta,
      etaErrorS: initialEta !== null ? initialEta - responseTimeS : null,
    };
  } catch (err) {
    return { ...empty, error: err instanceof Error ? err.message : String(err) };
  }
}

function summarize(runs: SeedExperimentResult[]): MultiSeedExperimentResult["summary"] {
  const completed = runs.filter((r) => r.completed);
  const out: MultiSeedExperimentResult["summary"] = {};
  for (const key of METRIC_KEYS) {
    const values = completed
      .map((r) => r[key])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const n = values.length;
    if (n === 0) {
      out[key] = { n: 0, mean: null, std: null, min: null, max: null };
      continue;
    }
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const variance = n > 1 ? values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
    out[key] = {
      n,
      mean,
      std: Math.sqrt(variance),
      min: Math.min(...values),
      max: Math.max(...values),
    };
  }
  out.ticks = (() => {
    const values = completed.map((r) => r.ticks);
    const n = values.length;
    if (n === 0) return { n: 0, mean: null, std: null, min: null, max: null };
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const variance = n > 1 ? values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
    return { n, mean, std: Math.sqrt(variance), min: Math.min(...values), max: Math.max(...values) };
  })();
  return out;
}

export function runMultiSeedExperiment(config: MultiSeedExperimentConfig = {}): MultiSeedExperimentResult {
  const seeds = config.seeds ?? [1, 2, 3, 4, 5];
  const center = config.center ?? { lat: 12.9716, lng: 77.5946 };
  const trainBudgetMs = config.trainBudgetMs ?? 0;
  const dt = config.dt ?? 0.05;
  const maxTicks = config.maxTicks ?? 100000;
  const scenarioBudgetS = config.scenarioBudgetS ?? null;
  if (seeds.length === 0) throw new Error("At least one seed is required.");
  const runs = seeds.map((seed) => runOneSeed({ seed, center, trainBudgetMs, dt, maxTicks, scenarioBudgetS }));
  return {
    protocol: {
      type: "synthetic-demo-grid",
      note: "Reproducible run of the current in-browser simulation on the synthetic demo grid. Not a Bengaluru field experiment and not a benchmark result.",
      seeds,
      center,
      trainBudgetMs,
      dt,
      maxTicks,
      scenarioBudgetS,
    },
    runs,
    summary: summarize(runs),
  };
}
