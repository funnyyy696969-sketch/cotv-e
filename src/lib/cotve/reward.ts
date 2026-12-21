/**
 * PPO routing reward (Phase 4).
 *
 * This is a proposed CoTV-E reward formulation, not a published equation.
 * Weights are EXPERIMENTAL simulation settings. They are kept in one place
 * so sensitivity analysis and later benchmark experiments can vary them.
 */

export const routingRewardConfig = {
  evidence: "EXPERIMENTAL",
  gamma: 0.95,
  timeNormS: 120,
  progressWeight: 1,
  timePenalty: 0.02,
  densityPenalty: 0.05,
  revisitPenalty: 0.2,
  goalBonus: 10,
  failurePenalty: -5,
} as const;

export interface StepRewardInput {
  progressDeltaM: number;
  maxDistM: number;
  edgeTravelTimeS: number;
  edgeDensity: number;
  relaxedMove: boolean;
}

export function routingStepReward(input: StepRewardInput): number {
  const c = routingRewardConfig;
  let r = c.progressWeight * (input.progressDeltaM / Math.max(input.maxDistM, 1));
  r -= c.timePenalty * (input.edgeTravelTimeS / c.timeNormS);
  r -= c.densityPenalty * input.edgeDensity;
  if (input.relaxedMove) r -= c.revisitPenalty;
  return r;
}

export function goalReward(): number {
  return routingRewardConfig.goalBonus;
}

export function failureReward(): number {
  return routingRewardConfig.failurePenalty;
}
