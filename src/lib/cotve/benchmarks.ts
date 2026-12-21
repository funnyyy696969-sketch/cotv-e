/**
 * Phase 6 benchmark availability registry.
 *
 * No published benchmark result is copied into CoTV-E. Only an entry that is
 * marked AVAILABLE may be used by an experiment; all others remain blocked
 * until the official source, license and evaluation protocol are verified.
 */

export interface BenchmarkEntry {
  id: string;
  title: string;
  source: string;
  availability: "AVAILABLE" | "UNAVAILABLE";
  reason: string;
}

export const BENCHMARKS: BenchmarkEntry[] = [
  {
    id: "rescO-cologne8",
    title: "RESCO Cologne8",
    source: "RESCO benchmark project",
    availability: "UNAVAILABLE",
    reason: "No verified benchmark data or official license file is present in this repository or connected runtime.",
  },
  {
    id: "rmtc",
    title: "RMTC emergency coordination benchmark",
    source: "RMTC benchmark",
    availability: "UNAVAILABLE",
    reason: "Exact official source, license, scenario and protocol were not verified in this pass.",
  },
  {
    id: "metr-la",
    title: "METR-LA",
    source: "DCRNN benchmark release",
    availability: "UNAVAILABLE",
    reason: "No verified dataset file is present; the benchmark source and license must be checked before download.",
  },
  {
    id: "pems-bay",
    title: "PEMS-BAY",
    source: "DCRNN benchmark release",
    availability: "UNAVAILABLE",
    reason: "No verified dataset file is present; the benchmark source and license must be checked before download.",
  },
];

export function benchmarkStatus(id: string): BenchmarkEntry | null {
  return BENCHMARKS.find((b) => b.id === id) ?? null;
}
