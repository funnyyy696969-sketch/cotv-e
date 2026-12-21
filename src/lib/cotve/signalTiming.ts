/**
 * Signal-timing reference models (Phase 2).
 *
 * Sources:
 *  - Webster (1958) cycle formula: C0 = (1.5 L + 5) / (1 - Y), verified in
 *    FHWA Traffic Signal Timing Manual Eq. 6-1.
 *  - IRC:93-1985: preferred maximum cycle 120 s; amber 2–5 s; saturation
 *    flow 525 * approach width (PCU/h) for widths 5.5–18 m.
 *
 * The existing simulator's 9 s green / 3 s yellow / 1.2 s all-red are
 * CONFIGURABLE simulation settings, not validated Bengaluru timings.
 *
 * STATUS: REFERENCE-ONLY. These functions are not wired into the live
 * SignalController because site flow ratios, lost time and saturation flow
 * are not calibrated for Bengaluru.
 */

export const SIGNAL_TIMING_STATUS = "REFERENCE-ONLY — not wired into live SignalController";

export interface WebsterCycleResult {
  cycleS: number;
  lostTimeS: number;
  criticalFlowRatioSumY: number;
  feasible: boolean;
  note: string;
}

export function websterCycle(lostTimeS: number, criticalFlowRatioSumY: number): WebsterCycleResult {
  if (!Number.isFinite(lostTimeS) || lostTimeS < 0) throw new Error("Lost time must be >= 0");
  if (!Number.isFinite(criticalFlowRatioSumY) || criticalFlowRatioSumY < 0) throw new Error("Y must be >= 0");
  if (criticalFlowRatioSumY >= 1) {
    return {
      cycleS: NaN,
      lostTimeS,
      criticalFlowRatioSumY,
      feasible: false,
      note: "Y >= 1: demand exceeds capacity; Webster cycle is not defined.",
    };
  }
  return {
    cycleS: (1.5 * lostTimeS + 5) / (1 - criticalFlowRatioSumY),
    lostTimeS,
    criticalFlowRatioSumY,
    feasible: true,
    note: "Webster optimum cycle; original report not accessed for equation number, verified via FHWA Eq. 6-1.",
  };
}

export function effectiveGreenS(cycleS: number, lostTimeS: number, criticalFlowRatio: number, sumY: number): number {
  if (!(cycleS > 0) || sumY <= 0 || criticalFlowRatio < 0) throw new Error("Invalid green-time inputs");
  return ((cycleS - lostTimeS) * criticalFlowRatio) / sumY;
}

/** Saturation flow from IRC:93-1985 Appendix 3. */
export function irc93SaturationFlow(approachWidthM: number): number {
  const table: [number, number][] = [
    [3, 1850], [3.5, 1890], [4, 1950], [4.5, 2250], [5, 2550], [5.5, 2990],
  ];
  if (approachWidthM >= 5.5 && approachWidthM <= 18) return 525 * approachWidthM;
  for (const [w, s] of table) {
    if (Math.abs(approachWidthM - w) < 1e-9) return s;
  }
  throw new Error(`No IRC:93 saturation-flow value for width ${approachWidthM} m`);
}

export interface ClearanceCheck {
  ok: boolean;
  yellowS: number;
  allRedS: number;
  note: string;
}

/** Clearance is a safety constraint: yellow and all-red must stay positive. */
export function clearanceCheck(yellowS: number, allRedS: number): ClearanceCheck {
  const ok = Number.isFinite(yellowS) && yellowS >= 2 && yellowS <= 5
    && Number.isFinite(allRedS) && allRedS >= 0;
  return {
    ok,
    yellowS,
    allRedS,
    note: ok ? "Amber is inside the published IRC:93 2–5 s range." : "Amber is outside the IRC:93 2–5 s range or clearance is invalid.",
  };
}
