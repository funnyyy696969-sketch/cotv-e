import { makeRng } from "./config";

/**
 * V2I communication realism model (Phase 2).
 *
 * The simulation is single-process, so this is a clearly labelled scenario
 * communication model, not measured Bengaluru infrastructure performance.
 * Values are CONFIGURABLE scenario inputs until calibrated or replaced by
 * published V2I measurements for the chosen technology.
 *
 * STATUS: SCENARIO MODEL ONLY. It is not wired into the live in-process
 * simulator and is not a network transport.
 */

export const COMMUNICATION_STATUS = "SCENARIO MODEL ONLY — not wired into live in-process simulation";

export const communicationScenario = {
  evidence: "CONFIGURABLE",
  latencyMs: 120,
  packetLossProbability: 0.02,
  updateIntervalMs: 1000,
  staleAfterMs: 3000,
} as const;

export interface Message {
  sentAtMs: number;
  payload: string;
}

export interface DeliveryResult {
  delivered: boolean;
  receivedAtMs: number | null;
  stale: boolean;
  reason: string;
}

export function deliverMessage(
  message: Message,
  nowMs: number,
  rng: () => number,
  config: { latencyMs: number; packetLossProbability: number; staleAfterMs: number } = communicationScenario,
): DeliveryResult {
  if (rng() < config.packetLossProbability) {
    return { delivered: false, receivedAtMs: null, stale: true, reason: "packet lost in scenario communication model" };
  }
  const receivedAtMs = message.sentAtMs + config.latencyMs;
  return {
    delivered: true,
    receivedAtMs,
    stale: nowMs - receivedAtMs > config.staleAfterMs,
    reason: "delivered with configured scenario latency",
  };
}

export function makeCommunicationRng(seed: number): () => number {
  return makeRng(seed);
}
