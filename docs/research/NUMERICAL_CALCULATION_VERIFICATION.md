# Numerical Calculation Verification

**Project:** CoTV-E  
**Phase:** Phase 1  
**Date:** 2026-12-18  
**Source code changed:** No.

## 1. Method

All software results below were produced from the current repository code with `npx --yes bun@1.4.5` using temporary scripts outside the repository (`/tmp/phase1_verify.ts`, `/tmp/phase1_route_verify.ts`, `/tmp/phase1_eta_verify.ts`). Independent results were calculated with a separate Node.js arithmetic script.

All examples are **test fixtures**. They are not published research values and not Bengaluru field measurements. `parseMaxspeed` is not exported; its arithmetic was evaluated by reproducing the exact lines from `osmClient.ts:97-110` in Node, and the source code was inspected directly.

## 2. Verification table

| ID | Calculation | Original equation / rule | Source | Inputs and input source | Units | Independent result | Software result | Absolute error | Relative error | Tolerance | Status |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| N01 | Convert `60 km/h` to m/s | `v = v_kmh / 3.6` | DERIVED SI | Tag `"60"`; OSM default km/h (R16) | m/s | 16.666666666666668 | 60 | 43.33333333333333 | 2.6 (260%) | 1e-9 | **FAIL — INCORRECT** |
| N02 | Convert `50 km/h` to m/s | `v = v_kmh / 3.6` | DERIVED SI | Tag `"50 km/h"` | m/s | 13.88888888888889 | 50 | 36.11111111111111 | 2.6 (260%) | 1e-9 | **FAIL — INCORRECT** |
| N03 | Convert `30 mph` to m/s | `v = v_mph * 0.44704` | DERIVED | Tag `"30 mph"` | m/s | 13.4112 | 13.4112 | 0 | 0 | 1e-9 | **PASS** (mph branch only) |
| N04 | Missing maxspeed `"none"` | parser returns null | Source code | Tag absent/invalid | — | null | null | 0 | 0 | — | **PASS** (falls back to unverified class default) |
| N05 | Edge travel time | `t = (L/v) * (1 + 2*density)` | Current code; evidence UNAVAILABLE | Test graph: `L = 99.89 m`, `v = 10 m/s`, `density = 0.5`; synthetic one-way road | s | 19.978 | 19.978 | 0 | 0 | 1e-9 | **ARITHMETIC PASS; FORMULA UNVERIFIED** |
| N06 | Planned ETA for two-edge route | `Σ edgeTravelTime(e)` | Current code | Two synthetic one-way edges, total `L = 199.78 m`, `v = 10 m/s`, `density = 0.5` | s | 39.956 | 39.956 (`estimatedTime`) | 0 | 0 | 1e-9 | **ARITHMETIC PASS; FORMULA UNVERIFIED** |
| N07 | Live ETA with zero speed | `remaining / max(speed, 6)` | Current code, `simulation.ts:882-883` | Demo grid fixture; `remaining = 890.5249538339125 m`; `speed = 0 m/s` | s | 148.4208256389854 | 148.4208256389854 (`etaPatient`) | 0 | 0 | 1e-9 | **ARITHMETIC PASS; BEHAVIOUR UNVERIFIED** |
| N08 | Live ETA with moving speed | `remaining / max(speed, 6)` | Current code | Same fixture; `speed = 10 m/s` | s | 89.05249538339125 | 89.05249538339125 | 0 | 0 | 1e-9 | **ARITHMETIC PASS** |
| N09 | Hospital score, known data | `0.4*sT + 0.3*sS + 0.2*sE + 0.1*sC` | Current code; weights UNAVAILABLE | Test candidate: travel = 600 s, specialty match = 1, emergency = 1, completeness = 1 | dimensionless | 0.8666666666666667 | 0.8666666666666666 | 1.11e-16 | 1.28e-16 | 1e-12 | **ARITHMETIC PASS; SEMANTICS UNVERIFIED** |
| N10 | Hospital score, unknown specialty and emergency | Same | Current code | travel = 300 s, specialty match = 0, emergency bonus = 0.4, completeness = 1 | dimensionless | 0.5133333333333333 | 0.5133333333333334 | <1e-15 | <1e-15 | 1e-12 | **ARITHMETIC PASS; SPECIALTY NEUTRALITY INCORRECT** |
| N11 | Hospital score, missing travel time | Same, with travel substituted by 1200 s | Current code | `roadTravelTime = null`, specialty match = 0, emergency bonus = 0.4, completeness = 1; software returns `roadTravelTime = -1` | dimensionless | 0.31333333333333335 | 0.31333333333333335 | 0 | 0 | 1e-12 | **ARITHMETIC PASS; PLACEHOLDER UNVERIFIED** |

## 3. Reference calculations for proposed / derived models

These are independent numerical checks only. They are not implemented in CoTV-E.

| ID | Calculation | Equation | Inputs (test fixture) | Independent result | New software result | Status |
|---|---|---|---|---:|---|---|
| R1 | BPR travel time | `T = T0 [1 + 0.15 (V/C)^4]` | `T0 = 100 s`, `V/C = 0.8` | 106.144 s | Not implemented | Reference fixture |
| R2 | BPR implied practical-capacity time | `T0 = 0.87 * T_capacity` | `T0 = 100 s` | `T_capacity = 114.94252873563218 s` | Not implemented | Reference fixture |
| R3 | Greenshields speed and flow | `v = vf (1 - k/kj)`, `q = k v` | `vf = 15 m/s`, `kj = 150 veh/km`, `k = 50 veh/km` | `v = 10 m/s`, `q = 1800 veh/h` | Not implemented | Reference fixture |
| R4 | Greenberg speed | `v = vm ln(kj/k)` | `vm = 15 m/s`, `kj = 150`, `k = 50` | 16.479184330021642 m/s | Not implemented | Reference fixture |
| R5 | Underwood speed | `v = vf exp(-k/k0)` | `vf = 15 m/s`, `k0 = 60`, `k = 50` | 6.518973127606173 m/s | Not implemented | Reference fixture |
| R6 | Webster cycle | `C0 = (1.5L + 5)/(1 - Y)` | `L = 20 s`, `Y = 0.8` | 175 s | Not implemented | Reference fixture; exceeds IRC preferred 120 s |
| R7 | Fluid queue clearance (Q at service start) | `T = t_startup + Q/(mu - lambda)` | `Q = 20 PCU`, `mu = 0.5 PCU/s`, `lambda = 0.25 PCU/s`, `t_startup = 3 s` | 83 s | Not implemented | Reference fixture |
| R8 | Fluid queue clearance (Q before startup) | `T = t_startup + (Q + lambda*t_startup)/(mu - lambda)` | Same plus arrivals during startup | 86 s | Not implemented | Reference fixture |
| R9 | Slack (positive) | `S = D - t - ETA` | `D = 600 s`, `t = 120 s`, `ETA = 300 s` | 180 s | Not implemented | Reference fixture |
| R10 | Slack (negative) | `S = D - t - ETA` | `D = 600 s`, `t = 400 s`, `ETA = 300 s` | -100 s | Not implemented | Reference fixture |
| R11 | Hungarian 2x2 | `min Σ c_ij x_ij` | costs `[[4,1],[2,3]]` | 3 (assign row 1 to column 2, row 2 to column 1) | Not implemented | Reference fixture |

## 4. Tolerance and status rules

- Tolerance for exact unit/fixture arithmetic: `1e-9` (seconds, m/s) and `1e-12` (dimensionless scores).
- "Arithmetic PASS" means the current code evaluates its own formula correctly on the fixture. It does **not** mean the formula or its parameters are scientifically validated.
- A formula with UNAVAILABLE parameters cannot be marked scientifically verified even when its arithmetic is correct.

## 5. Findings that needed correction before Phase 1 implementation

1. `parseMaxspeed` is incorrect for km/h and does not preserve the raw unit.
2. `edgeTravelTime` is an unverified density rule, not BPR.
3. Planned ETA and live ETA use different formulas; live ETA has a hard-coded 6 m/s floor and no queue or signal term.
4. Hospital score uses unverified weights and a 1200 s placeholder. Unknown specialty is scored as zero although the note says neutral.
5. No numerical test existed yet for queue clearance, slack, assignment, or a validated ETA.

## 6. Phase 1 implementation verification (2026-12-19)

These results were produced by the new Phase 1 tests in `src/lib/cotve/__tests__/phase1-research.test.ts`. They are test fixtures, not Bengaluru field measurements or published experiment results.

| ID | Calculation | Software result | Independent reference | Status |
|---|---|---|---|---|
| I01 | `parseMaxspeed("60")` | `16.666666666666668 m/s` | `60 / 3.6 = 16.666666666666668` | PASS |
| I02 | `parseMaxspeed("50 km/h")` | `13.88888888888889 m/s` | `50 / 3.6 = 13.88888888888889` | PASS |
| I03 | `parseMaxspeed("30 mph")` | `13.4112 m/s` | `30 * 0.44704 = 13.4112` | PASS |
| I04 | Unsupported/missing maxspeed | `null` | no invented speed | PASS |
| I05 | Link travel time at density 0.5 | `L / (10 * max(0.18, 1 - 0.85 * 0.5))` | same formula | PASS |
| I06 | Slack cases | positive 180 s, zero 0 s, negative -100 s | `(D - t) - ETA` | PASS |
| I07 | Zero/negative scenario budget | rejected | must be positive | PASS |
| I08 | Hungarian 2×2 `[[4,1],[2,3]]` | assignment `[1,0]`, total 3 | minimum total 3 | PASS |
| I09 | Hungarian infeasible pairs / rows > columns | reported infeasible | no invalid matching | PASS |
| I10 | Storage `L=100, lanes=2` | `200 / 7 = 28.571428... PCU` | same formula | PASS |
| I11 | Queue clearance fixtures | 83 s; before-startup 86 s; infeasible when `mu <= lambda`; no-queue 0 s | derived conservation formula | PASS |
| I12 | Traffic flow fixtures | `q=1800`; Greenshields 10; Greenberg 16.479184...; Underwood 6.518973... | reference formulas | PASS |
| I13 | Hospital missing travel time | sentinel -1 for display; no 1200 s substitution; tier ranking | approved rule | PASS |

### Executed checks

- `npm run build`: PASS (exit 0).
- `npx vitest run src/lib/cotve/__tests__`: 12 files / 85 tests PASS.
- New Phase 1 test file: 14 tests PASS.

Tolerance used for floating-point checks: `toBeCloseTo` with 9–12 decimal places in fixture checks; exact integers for queue and assignment costs.

## 7. Phase 2–6 implementation verification (2026-12-19)

| ID | Calculation | Software / fixture result | Status |
|---|---|---|---|
| J01 | Webster cycle `L=20, Y=0.8` | `175 s`; `Y=1` infeasible | PASS |
| J02 | Effective green `C=175, L=20, y=0.4, Y=0.8` | `77.5 s` | PASS |
| J03 | IRC:93 saturation flow width 6 m / 3.5 m | `3150 / 1890 PCU/h` | PASS |
| J04 | Amber clearance check | 3 s inside 2–5 s; 1 s rejected | PASS |
| J05 | Downstream spillback / Phantom Green | Full downstream link returns `clear=false`; signal records one prevented priority request | PASS |
| J06 | Conflict resolver | Lowest slack safe axis `b` granted; conflicting `a` and unsafe `c` deferred | PASS |
| J07 | Communication scenario | Delivery at 100 ms; packet loss; stale message flagged | PASS |
| J08 | DBSCAN / k-distance / KDE fixtures | 1 cluster + 1 noise; density > 0 | PASS |
| J09 | GRU fixture `h=2, x=1, zero gates` | `1.0` then `0.5` | PASS |
| J10 | GraphSAGE mean aggregate and L2 norm | `[2,4]`; unit norm; neighbor sampling deterministic | PASS |
| J11 | PPO reward fixture | Matches the centralized experimental formula | PASS |
| J12 | Benchmark registry | All four listed benchmarks remain UNAVAILABLE | PASS |

Executed checks: `npm run build` PASS; `npx vitest run src/lib/cotve/__tests__` 13 files / 95 tests PASS (10 new Phase 2–6 tests).
