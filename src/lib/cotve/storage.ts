import { phase1Scenario } from "./config";
import type { RoadEdge, VehicleKind } from "./types";

/**
 * Road storage capacity and deterministic queue clearance (Phase 1).
 *
 * IRC:106-1990 Table 1 PCU values are PUBLISHED but limited: they apply to
 * Indian urban mid-block roads and are old, not Bengaluru-calibrated.
 * Effective PCU length and standstill gap are EXPERIMENTAL scenario values,
 * recorded in config.ts and the parameter registry.
 */

export type TrafficMixColumn = "5_percent" | "10_percent_or_more";

export const IRC106_PCU: Record<VehicleKind, Record<TrafficMixColumn, number>> = {
  "two-wheeler": { "5_percent": 0.5, "10_percent_or_more": 0.75 },
  car: { "5_percent": 1.0, "10_percent_or_more": 1.0 },
  auto: { "5_percent": 1.2, "10_percent_or_more": 2.0 },
  // IRC:106 combines truck and bus. The simulator's bus class uses the same
  // combined value and marks this as a limitation.
  bus: { "5_percent": 2.2, "10_percent_or_more": 3.7 },
  truck: { "5_percent": 2.2, "10_percent_or_more": 3.7 },
};

export function pcuForVehicle(kind: VehicleKind, mix: TrafficMixColumn): number {
  return IRC106_PCU[kind][mix];
}

export interface StorageCapacity {
  lanes: number;
  effectiveSpacingM: number;
  maxPcu: number;
  evidence: "EXPERIMENTAL";
}

/**
 * Lane storage model: N_max = n_lanes * L / (l_pcu + g_s).
 * `lanes` comes from OSM when present; otherwise the approved scenario default.
 */
export function edgeStorageCapacity(edge: Pick<RoadEdge, "length" | "lanes">): StorageCapacity {
  const lanes = edge.lanes && edge.lanes > 0 ? edge.lanes : phase1Scenario.defaultLanesWhenMissing;
  const spacing = phase1Scenario.effectivePcuLengthM + phase1Scenario.standstillGapM;
  return {
    lanes,
    effectiveSpacingM: spacing,
    maxPcu: (lanes * edge.length) / spacing,
    evidence: "EXPERIMENTAL",
  };
}

export interface QueueClearanceInput {
  queuePcu: number;
  /** Continuing arrival rate, PCU/s */
  arrivalRatePcuPerS: number;
  /** Discharge rate, PCU/s */
  dischargeRatePcuPerS: number;
  /** Startup lost time, s. Required: no hidden default. */
  startupLostTimeS: number;
  /** Whether queuePcu is measured at service start or before startup. */
  timing?: "at-service-start" | "before-startup";
}

export interface QueueClearanceResult {
  feasible: boolean;
  status: "no-queue" | "cleared" | "infeasible-equal-rates" | "infeasible-arrival-exceeds-discharge";
  clearanceTimeS: number | null;
  basis: "T = t_startup + Q / (mu - lambda)";
  note: string;
}

/**
 * Deterministic fluid-queue clearance (DERIVED from queue conservation):
 * T_clear = t_startup + Q / (mu - lambda), valid only when mu > lambda.
 * If the queue is measured before startup, continuing arrivals add
 * lambda * t_startup to Q.
 */
export function queueClearance(input: QueueClearanceInput): QueueClearanceResult {
  const { queuePcu, arrivalRatePcuPerS: lambda, dischargeRatePcuPerS: mu, startupLostTimeS } = input;
  if (!Number.isFinite(queuePcu) || queuePcu < 0) throw new Error("queuePcu must be >= 0");
  if (!Number.isFinite(lambda) || lambda < 0) throw new Error("arrival rate must be >= 0");
  if (!Number.isFinite(mu) || mu < 0) throw new Error("discharge rate must be >= 0");
  if (!Number.isFinite(startupLostTimeS) || startupLostTimeS < 0) throw new Error("startup lost time must be >= 0");

  if (queuePcu === 0) {
    return {
      feasible: true,
      status: "no-queue",
      clearanceTimeS: 0,
      basis: "T = t_startup + Q / (mu - lambda)",
      note: "No queue is present; no clearance time is required.",
    };
  }
  if (mu <= lambda) {
    return {
      feasible: false,
      status: mu === lambda ? "infeasible-equal-rates" : "infeasible-arrival-exceeds-discharge",
      clearanceTimeS: null,
      basis: "T = t_startup + Q / (mu - lambda)",
      note: mu === lambda
        ? "Arrival rate equals discharge rate; the queue cannot be cleared under constant-rate assumptions."
        : "Arrival rate exceeds discharge rate; the queue grows and has no finite clearance time.",
    };
  }
  const Q = input.timing === "before-startup" ? queuePcu + lambda * startupLostTimeS : queuePcu;
  return {
    feasible: true,
    status: "cleared",
    clearanceTimeS: startupLostTimeS + Q / (mu - lambda),
    basis: "T = t_startup + Q / (mu - lambda)",
    note: "Finite clearance time because discharge rate exceeds arrival rate.",
  };
}
