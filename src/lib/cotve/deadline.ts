/**
 * Deadline slack scheduling helpers (Phase 1).
 *
 * EDF: choose the active task with the smallest absolute deadline D_i.
 * LLF: choose the active task with the smallest laxity/slack:
 *      S_i(t) = D_i - t - C_rem,i(t)
 *
 * CoTV-E uses S_i(t) = (D_i - t) - ETA_i(t), where D_i = report_time_i + B_i
 * and B_i is an explicitly configured scenario budget. It is NOT a clinical
 * survival deadline. Negative slack is retained, never clamped to zero.
 */

export type SlackStatus = "positive" | "zero" | "negative";

export interface SlackInput {
  reportTimeS: number;
  scenarioBudgetS: number;
  nowS: number;
  /** Estimated remaining mission time, s. */
  missionEtaS: number;
}

export interface SlackResult {
  reportTimeS: number;
  scenarioBudgetS: number;
  deadlineS: number;
  remainingBudgetS: number;
  missionEtaS: number;
  slackS: number;
  status: SlackStatus;
  note: string;
}

export function computeSlack(input: SlackInput): SlackResult {
  const { reportTimeS, scenarioBudgetS, nowS, missionEtaS } = input;
  if (!Number.isFinite(scenarioBudgetS) || scenarioBudgetS <= 0) {
    throw new Error("Scenario deadline budget must be a positive number");
  }
  if (!Number.isFinite(missionEtaS) || missionEtaS < 0) {
    throw new Error("Mission ETA must be a non-negative number");
  }
  const deadlineS = reportTimeS + scenarioBudgetS;
  const remainingBudgetS = deadlineS - nowS;
  const slackS = remainingBudgetS - missionEtaS;
  const status: SlackStatus = slackS > 0 ? "positive" : slackS === 0 ? "zero" : "negative";
  return {
    reportTimeS,
    scenarioBudgetS,
    deadlineS,
    remainingBudgetS,
    missionEtaS,
    slackS,
    status,
    note: "Scenario budget slack, not a clinical survival threshold.",
  };
}

export interface DeadlineCandidate {
  id: string;
  deadlineS: number;
  slackS: number;
  missionEtaS: number;
  reportTimeS: number;
}

/**
 * Least-slack-first ordering with the approved tie-break:
 * smallest slack, then smaller ETA, then earlier report time, then id.
 * Safety constraints are outside this ordering and never yield to urgency.
 */
export function compareLeastSlackFirst(a: DeadlineCandidate, b: DeadlineCandidate): number {
  if (a.slackS !== b.slackS) return a.slackS - b.slackS;
  if (a.missionEtaS !== b.missionEtaS) return a.missionEtaS - b.missionEtaS;
  if (a.reportTimeS !== b.reportTimeS) return a.reportTimeS - b.reportTimeS;
  return a.id.localeCompare(b.id);
}
