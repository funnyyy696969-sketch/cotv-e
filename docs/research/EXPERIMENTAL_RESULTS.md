# Experimental Results

**Project:** CoTV-E  
**Phase:** Phase 1  
**Date:** 2026-12-18 (research); 2026-12-19 (Phase 1 implementation checks)  
**Status:** Phase 1 model arithmetic and unit checks executed. No benchmark performance result is reported.

## 1. What was actually run

| Check | Result | Nature |
|---|---|---|
| Numerical fixture check for `parseMaxspeed` arithmetic | Plain km/h values returned unchanged; mph value converted correctly | Unit-level arithmetic check, not a model experiment |
| Numerical fixture check for `edgeTravelTime` | 19.978 s matched independent calculation | Arithmetic check of an unverified formula |
| Numerical fixture check for planned ETA | 39.956 s matched independent calculation | Arithmetic check of an unverified formula |
| Numerical fixture check for live ETA | 148.4208 s at speed 0; 89.0525 s at speed 10 m/s, both matched formula after substituting 6 m/s floor | Arithmetic check on demo-grid fixture |
| Numerical fixture check for `scoreHospital` | Known/unknown/missing-travel cases matched arithmetic | Arithmetic check; weights unverified |
| Prior project tests (recorded in the verification report) | 11 files / 71 tests passed; typecheck and build passed | Existing suite from earlier audit, not re-run for model validation |

Detailed records are in `NUMERICAL_CALCULATION_VERIFICATION.md`.

## 2. Published-result comparison table

| Metric | Published result | Reproduced baseline | CoTV-E result | Experimental conditions |
|---|---|---|---|---|
| Not yet defined | Not applicable | Not run | Not run | Phase 1 has no performance experiment |

No published performance result is copied into this table. No CoTV-E performance claim is made.

## 3. Planned experiments after approval and implementation

| Experiment | Purpose | Required conditions | Status |
|---|---|---|---|
| Unit numerical verification of Phase 1 formulas | Confirm software matches approved equations | Test fixtures and exact tolerances | Partly done for existing formulas only |
| ETA prediction error | Compare predicted ETA with actual simulated arrival | Same network, demand, seed, emergency set | Not run |
| Slack ordering | Check positive, zero and negative slack cases | Approved scenario budgets; multiple seeds | Not run |
| Hungarian assignment | Check optimality, no double assignment, infeasible cases | At least 2 incidents and 2 units; ineligible pairs | Not run |
| Hospital ranking | Check hard filter, unknown tags, unreachable candidates | Real or documented test OSM data | Not run |
| Queue clearance and gridlock | Phase 2 | Measured `λ`, `μ`, `Q`, storage; multiple demand levels | Not run (Phase 2) |
| Baseline comparison (Dijkstra, A*, PPO) | Later AI phase | Identical networks, seeds and scenarios | Not run (Phase 4) |
| Bengaluru calibration | Compare model outputs with observed data | Real link-level speed/flow or response-time data | Blocked by data gap |

## 4. Phase 1 implementation checks (2026-12-19)

| Check | Actual result | Nature |
|---|---|---|
| Shared maxspeed parser | km/h and mph fixtures match exact SI conversion; unsupported values return null | Unit test |
| Link-time ETA | Remaining route time uses `L / v_link`; stopped ambulance keeps remaining time instead of a `max(speed, 6)` substitute | Unit test and code inspection |
| Deadline slack | positive, zero, negative slack; invalid budget rejected; tie-break verified | Unit test |
| Hungarian matching | 2×2 optimum total 3; infeasible cases reported; no ineligible assignment | Unit test |
| Storage and queue clearance | storage fixture 28.57 PCU; clearance 83 s / 86 s; `mu <= lambda` infeasible | Unit test |
| Traffic-flow formulas | `q = k v`, Greenshields, Greenberg, Underwood fixtures pass | Unit test |
| Hospital ranking | tier then road time; missing time not replaced by 1200 s; unknown specialty neutral | Unit test |
| Full CoTV-E frontend suite | `npm run build` PASS; 12 test files / 85 tests PASS | Build plus focused suite |

These are unit/fixture results, not Bengaluru field validation. ETA prediction error, multi-seed experiments and benchmark comparisons are still not run.

## 5. Phase 2–6 implementation checks (2026-12-19)

| Check | Actual result | Nature |
|---|---|---|
| Signal timing reference models | Webster cycle 175 s; IRC:93 saturation flow values; amber range check | Unit test |
| Phantom Green Light prevention | Downstream link below one PCU free refuses priority and increments the counter | Unit test and live signal-controller hook |
| Conflict resolver | Least-slack safe axis granted; conflicting/unsafe requests deferred | Unit test |
| Communication scenario | Delivery, loss and stale-message flags behave as configured | Unit test |
| DBSCAN and KDE | Explicit-parameter clustering and density fixtures pass | Unit test |
| GRU and GraphSAGE | Update equations, mean aggregation, sampling and L2 normalization fixtures pass | Unit test |
| PPO reward | Centralized experimental reward fixture passes | Unit test |
| Benchmark registry | RESCO Cologne8, RMTC, METR-LA and PEMS-BAY marked UNAVAILABLE | Unit test / registry |
| Full CoTV-E frontend suite | `npm run build` PASS; 13 test files / 97 tests PASS | Build plus suite |
| Live multi-ambulance signal conflict | Lower-slack unit wins conflicting intersection; higher-slack request deferred | Integration test |
| Synthetic multi-seed runner (seeds 1,2,3; `trainBudgetMs=0`) | 3/3 completed; total time mean 172.10 s, sample std 17.19 s; response time mean 81.97 s, sample std 8.66 s; Phantom Green prevented 0 | Synthetic demo-grid run, not a benchmark result |

No CityFlow multi-seed experiment or published benchmark comparison was run. No published result is presented as a CoTV-E result. The synthetic multi-seed run is labelled `synthetic-demo-grid` and does not claim unavailable benchmark results.

## 6. Honesty rule

Negative or null results will be reported. A result generated by a fixture must not be presented as a Bengaluru field result or as a published benchmark result.
