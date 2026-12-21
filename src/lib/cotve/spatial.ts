import { haversineM } from "./geo";
import type { LatLng } from "./types";

/**
 * Geographic clustering and density helpers (Phase 3).
 *
 * DBSCAN is the original Ester et al. (1996) algorithm. Epsilon and minPts
 * are required inputs; this module does not pick arbitrary defaults.
 * KDE is the Rosenblatt/Parzen estimator with a required bandwidth.
 */

export interface DbscanResult {
  labels: number[]; // -1 = noise, 0..k-1 = cluster
  clusterCount: number;
  noiseCount: number;
}

export function dbscan(points: LatLng[], epsM: number, minPts: number): DbscanResult {
  if (!(epsM > 0)) throw new Error("DBSCAN eps must be > 0");
  if (!Number.isInteger(minPts) || minPts < 1) throw new Error("DBSCAN minPts must be a positive integer");
  const n = points.length;
  const labels = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  const neighbors = (i: number): number[] => {
    const out: number[] = [];
    for (let j = 0; j < n; j++) if (haversineM(points[i], points[j]) <= epsM) out.push(j);
    return out;
  };
  let cluster = 0;
  for (let i = 0; i < n; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const neigh = neighbors(i);
    if (neigh.length < minPts) continue;
    labels[i] = cluster;
    const queue = [...neigh];
    for (let q = 0; q < queue.length; q++) {
      const j = queue[q];
      if (!visited[j]) {
        visited[j] = true;
        const n2 = neighbors(j);
        if (n2.length >= minPts) queue.push(...n2.filter((k) => !queue.includes(k)));
      }
      if (labels[j] === -1) labels[j] = cluster;
    }
    cluster++;
  }
  return { labels, clusterCount: cluster, noiseCount: labels.filter((l) => l === -1).length };
}

/** k-distance for parameter selection (k = minPts - 1 typically). */
export function kDistances(points: LatLng[], k: number): number[] {
  if (!Number.isInteger(k) || k < 1) throw new Error("k must be a positive integer");
  return points.map((p, i) => {
    const ds = points
      .map((q, j) => (i === j ? Infinity : haversineM(p, q)))
      .sort((a, b) => a - b);
    return ds[Math.min(k - 1, ds.length - 1)] ?? 0;
  });
}

export interface KdePoint extends LatLng {
  density: number;
}

/** Gaussian KDE using metric haversine distances. Bandwidth must be supplied. */
export function gaussianKde(points: LatLng[], grid: LatLng[], bandwidthM: number): KdePoint[] {
  if (!(bandwidthM > 0)) throw new Error("KDE bandwidth must be > 0");
  const factor = 1 / (2 * bandwidthM * bandwidthM);
  return grid.map((g) => {
    let sum = 0;
    for (const p of points) {
      const d = haversineM(p, g);
      sum += Math.exp(-(d * d) * factor);
    }
    return { ...g, density: sum / (points.length * 2 * Math.PI * bandwidthM * bandwidthM) };
  });
}
