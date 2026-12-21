import { compareLeastSlackFirst } from "./deadline";

/**
 * Multi-ambulance conflict resolution (Phase 2).
 *
 * Rule: at one intersection, conflicting axes cannot both receive green.
 * The allowed axis is chosen by least deadline slack first. If slack is not
 * available, the candidate with the smaller ETA is chosen. Safety is checked
 * before priority: a request without downstream space is never granted.
 * This is a proposed CoTV-E scheduling rule built on EDF/LLF and intersection
 * conflict constraints, not a published combined algorithm.
 */

export interface ConflictRequest {
  id: string;
  nodeId: number;
  axis: 0 | 1;
  distanceM: number;
  /** null when no scenario deadline budget is configured */
  slackS: number | null;
  missionEtaS: number;
  reportTimeS: number;
  downstreamClear: boolean;
}

export interface ConflictResolution {
  granted: ConflictRequest[];
  deferred: { request: ConflictRequest; reason: string }[];
}

export function resolveConflicts(requests: ConflictRequest[]): ConflictResolution {
  const granted: ConflictRequest[] = [];
  const deferred: { request: ConflictRequest; reason: string }[] = [];
  const byNode = new Map<number, ConflictRequest[]>();
  for (const r of requests) {
    const list = byNode.get(r.nodeId) ?? [];
    list.push(r);
    byNode.set(r.nodeId, list);
  }
  for (const group of byNode.values()) {
    const safe = group.filter((r) => r.downstreamClear);
    for (const r of group) {
      if (!r.downstreamClear) deferred.push({ request: r, reason: "downstream has no receiving space (Phantom Green Light prevention)" });
    }
    const sorted = [...safe].sort((a, b) => {
      if (a.slackS !== null && b.slackS !== null) {
        return compareLeastSlackFirst(
          { id: a.id, deadlineS: a.reportTimeS + a.missionEtaS + a.slackS, slackS: a.slackS, missionEtaS: a.missionEtaS, reportTimeS: a.reportTimeS },
          { id: b.id, deadlineS: b.reportTimeS + b.missionEtaS + b.slackS, slackS: b.slackS, missionEtaS: b.missionEtaS, reportTimeS: b.reportTimeS },
        );
      }
      if (a.slackS !== null) return -1;
      if (b.slackS !== null) return 1;
      if (a.missionEtaS !== b.missionEtaS) return a.missionEtaS - b.missionEtaS;
      return a.id.localeCompare(b.id);
    });
    const winnerAxis = sorted[0]?.axis ?? null;
    for (const r of sorted) {
      if (winnerAxis === null) continue;
      if (r.axis === winnerAxis) granted.push(r);
      else deferred.push({ request: r, reason: "conflicting axis; safety conflict resolved by deadline slack" });
    }
  }
  return { granted, deferred };
}
