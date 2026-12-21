/**
 * GraphSAGE building blocks (Hamilton, Ying & Leskovec, NeurIPS 2017).
 *
 * This file implements the mean-aggregator equations from the original paper:
 *   h_N(v)^k = mean({ h_u^(k-1) : u in N(v) })
 *   h_v^k    = sigma(W_self * h_v^(k-1) + W_neigh * h_N(v)^k + b)
 *   h_v^k    = h_v^k / ||h_v^k||_2
 * with optional fixed-size neighbourhood sampling. The CoTV-E browser model
 * currently uses untrained demonstration weights; no trained GraphSAGE claim
 * is made until a verified sequence dataset and training run are completed.
 */

import { makeRng } from "./config";

export type Matrix = number[][];

export interface SageWeights {
  Wself: Matrix;
  Wneigh: Matrix;
  b: number[];
  inDim: number;
  outDim: number;
}

export function initSageWeights(inDim: number, outDim: number, seed: number): SageWeights {
  const rng = makeRng(seed);
  const scale = Math.sqrt(2 / (inDim + outDim));
  const mat = (): Matrix => Array.from({ length: outDim }, () =>
    Array.from({ length: inDim }, () => (rng() * 2 - 1) * scale));
  return { Wself: mat(), Wneigh: mat(), b: new Array(outDim).fill(0), inDim, outDim };
}

export function sampleNeighbors(neighbors: number[], maxNeighbors: number, seed: number): number[] {
  if (neighbors.length <= maxNeighbors) return [...neighbors];
  const rng = makeRng(seed);
  const pool = [...neighbors];
  const out: number[] = [];
  for (let i = 0; i < maxNeighbors; i++) {
    const j = Math.floor(rng() * pool.length);
    out.push(pool.splice(j, 1)[0]);
  }
  return out;
}

export function meanAggregate(neighborFeatures: number[][]): number[] {
  if (neighborFeatures.length === 0) return [];
  const dim = neighborFeatures[0].length;
  const out = new Array<number>(dim).fill(0);
  for (const f of neighborFeatures) {
    for (let i = 0; i < dim; i++) out[i] += f[i];
  }
  return out.map((v) => v / neighborFeatures.length);
}

function linear(W: Matrix, v: number[]): number[] {
  return W.map((row) => row.reduce((s, w, i) => s + w * v[i], 0));
}

/** One GraphSAGE mean-aggregator layer for a node. */
export function sageMeanLayer(
  self: number[],
  neighborFeatures: number[][],
  w: SageWeights,
): number[] {
  const agg = meanAggregate(neighborFeatures);
  const selfPart = linear(w.Wself, self);
  const neighPart = agg.length ? linear(w.Wneigh, agg) : new Array(w.outDim).fill(0);
  const out = selfPart.map((v, i) => Math.tanh(v + neighPart[i] + w.b[i]));
  const norm = Math.sqrt(out.reduce((s, v) => s + v * v, 0));
  return norm > 0 ? out.map((v) => v / norm) : out;
}

export interface SageGraphResult {
  embeddings: Map<number, number[]>;
  sampledNeighbors: Map<number, number[]>;
}

/** Forward pass over a small graph with explicit adjacency. */
export function sageForward(
  features: Map<number, number[]>,
  adjacency: Map<number, number[]>,
  w: SageWeights,
  maxNeighbors = 10,
  seed = 42,
): SageGraphResult {
  const embeddings = new Map<number, number[]>();
  const sampledNeighbors = new Map<number, number[]>();
  let idx = 0;
  for (const [id, self] of features) {
    const nbrs = sampleNeighbors(adjacency.get(id) ?? [], maxNeighbors, seed + idx++);
    sampledNeighbors.set(id, nbrs);
    const nfeat = nbrs.map((n) => features.get(n)).filter((f): f is number[] => !!f);
    embeddings.set(id, sageMeanLayer(self, nfeat, w));
  }
  return { embeddings, sampledNeighbors };
}
