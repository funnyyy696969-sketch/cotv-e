/**
 * Hungarians / Kuhn-Munkres minimum-cost assignment (Phase 1).
 *
 * Original source: Kuhn (1955), "The Hungarian method for the assignment
 * problem", Naval Research Logistics Quarterly. The original maximum-score
 * form is adapted to minimum cost for CoTV-E. Cost weights are not supplied
 * by the paper; Phase 1 uses travel time only.
 *
 * `costs[i][j]` is the cost of assigning row i to column j. `null` marks an
 * ineligible or unreachable pair. Rows are incidents; columns are units.
 */

export interface AssignmentResult {
  feasible: boolean;
  /** For every row: assigned column index, or -1 when unassigned. */
  assignment: number[];
  totalCost: number | null;
  reason?: string;
}

const BIG = 1e12;

export function hungarianMinCost(costs: (number | null)[][]): AssignmentResult {
  const rows = costs.length;
  if (rows === 0) return { feasible: true, assignment: [], totalCost: 0 };
  const cols = costs[0]?.length ?? 0;
  if (cols === 0) return { feasible: false, assignment: new Array(rows).fill(-1), totalCost: null, reason: "No columns in cost matrix" };
  if (rows > cols) {
    return {
      feasible: false,
      assignment: new Array(rows).fill(-1),
      totalCost: null,
      reason: "More rows than columns: not every incident can receive a distinct unit",
    };
  }

  // Standard O(n^3) Hungarian for n <= m, 1-indexed internally.
  const n = rows;
  const m = cols;
  const a: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const c = costs[i - 1][j - 1];
      a[i][j] = c === null || !Number.isFinite(c) ? BIG : c;
    }
  }
  const u = new Array(n + 1).fill(0);
  const v = new Array(m + 1).fill(0);
  const p = new Array(m + 1).fill(0);
  const way = new Array(m + 1).fill(0);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array(m + 1).fill(Infinity);
    const used = new Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = a[i0][j] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array(rows).fill(-1);
  for (let j = 1; j <= m; j++) {
    const row = p[j];
    if (row >= 1 && row <= n) assignment[row - 1] = j - 1;
  }

  let total = 0;
  for (let i = 0; i < n; i++) {
    const col = assignment[i];
    if (col < 0 || costs[i][col] === null || !Number.isFinite(costs[i][col] as number)) {
      return {
        feasible: false,
        assignment: assignment.map((c, r) => (c >= 0 && costs[r][c] !== null && Number.isFinite(costs[r][c] as number) ? c : -1)),
        totalCost: null,
        reason: "No eligible complete matching exists for all rows",
      };
    }
    total += costs[i][col] as number;
  }
  return { feasible: true, assignment, totalCost: total };
}
