# Algorithm Source References

**Project:** CoTV-E  
**Phase:** Phase 1  
**Date:** 2026-12-18  
**Status:** Phase 1 references. Phase 2–6 algorithms will be added when those phases are researched.

| Calculation or algorithm | Original / primary source | Equation / reference | Parameter source | Current implementation | Current verification status |
|---|---|---|---|---|---|
| Speed conversion | SI unit relation; OSM maxspeed tagging R16 | `v_mps = v_kmh / 3.6`; `v_mps = v_mph * 0.44704` | DERIVED exact | `src/lib/cotve/osmClient.ts:97-110`; duplicate `src/convex/osm.ts:78-85`, `scripts/smoke-e2e.ts:55-62` | **INCORRECT** for km/h |
| BPR link travel time | BPR 1964, R01 | Chapter V p. V-20: `T = T0 [1 + 0.15 (V/C)^4]` | α=0.15, β=4, T0 factor=0.87 PUBLISHED; applicability unverified | Not implemented. Current `edgeTravelTime` uses `(1 + 2*density)` with UNAVAILABLE parameters (`network.ts:313-315`) | Current formula **UNVERIFIED** |
| Greenshields flow model | Greenshields 1934, R02 | Modern form `v = vf(1-k/kj)`; original p. 469 derivation differs | `vf`, `kj` UNAVAILABLE | Not implemented | NOT IMPLEMENTED |
| Greenberg flow model | Greenberg 1959, R03 | Secondary form `v = vm ln(kj/k)`; original equation not verified | `vm`, `kj` UNAVAILABLE | Not implemented | NOT IMPLEMENTED |
| Underwood flow model | Underwood 1961, R04 | Secondary form `v = vf exp(-k/k0)`; original equation not verified | `vf`, `k0` UNAVAILABLE | Not implemented | NOT IMPLEMENTED |
| Fundamental flow relation | Traffic-flow theory | `q = k v` | Measured/derived | Not computed | NOT IMPLEMENTED |
| LWR / CTM | Lighthill–Whitham 1955 R05; Richards 1956 R06; Daganzo 1994 R07 | Conservation and cell update; original equation numbers not verified | Calibration UNAVAILABLE | Not implemented | NOT IMPLEMENTED (Phase 2) |
| Webster cycle length | Webster 1958 R08; formula verified in FHWA 2008 R09 | `C0 = (1.5L + 5)/(1 - Y)` (FHWA Eq. 6-1) | `L`, `Y` from traffic/signal model UNAVAILABLE | Not implemented; current signal timings 9/3/1.2 s UNAVAILABLE | NOT IMPLEMENTED (Phase 2) |
| HCM control delay | TRB HCM 7th ed. R10 | `d = d1 + d2 + d3` (Eq. 19-18 per excerpt) | Local measurements UNAVAILABLE | Not implemented | NOT IMPLEMENTED (Phase 2) |
| Fluid queue clearance | Conservation; TRB SR165 R31 | `T_clear = t_startup + Q/(μ-λ)` if Q is at service start; `μ>λ` | `Q`, `λ`, `μ`, `t_startup` UNAVAILABLE | Not implemented | NOT IMPLEMENTED (Phase 2) |
| Road storage capacity | Derived geometry/conservation | `N_max = n_lanes L / (l_pcu + g_s)` | PCU from IRC:106 R12; lengths/gaps UNAVAILABLE | Not implemented; all vehicles share same gap | NOT IMPLEMENTED |
| ETA (planned and live) | Kinematic relation plus current link model; no single original ETA paper extracted | `ETA = Σ t_link` (planned); `ETA_live = remaining / max(speed, 6)` | Link model and minimum speed UNAVAILABLE | `simulation.ts:870-885`; `routeManager.ts:43-58`; `network.ts:529-533` | **PARTIAL / UNVERIFIED** |
| EDF scheduling | Liu & Layland 1973 R18 | Highest priority to most imminent deadline | Deadlines UNAVAILABLE | Not implemented | NOT IMPLEMENTED |
| Least Laxity First | Mok 1983 R19 | `L(t) = D - t - C_rem`; choose smallest laxity | Deadlines and `C_rem` UNAVAILABLE | Not implemented | NOT IMPLEMENTED |
| Ambulance travel-time empirical reference | Budge et al. 2010 R20; Ingolfsson et al. 2008 R21 | Empirical travel-time model; random delay model | Not Bengaluru; model not extracted | Not implemented | Not used |
| Hungarian assignment | Kuhn 1955 R17 | Maximise `Σ s_ij x_ij` with one-to-one constraints; adapt to min cost | Weights UNAVAILABLE | Not implemented; greedy min A* time used (`dispatchFlow.ts:349-364`) | NOT IMPLEMENTED |
| Hospital destination selection | Drabecki et al. 2023 R23 | Multi-criteria MILP using ETA and ED specialty | Local weights UNAVAILABLE | Weighted heuristic `scoreHospital` (`hospitalDiscovery.ts:210-255`) | **PARTIAL / INCORRECT neutrality** |
| Haversine distance | Sinnott 1984 R27 | `a = sin²(Δφ/2) + cosφ1 cosφ2 sin²(Δλ/2)`; `d = 2R asin(√a)` | R = 6371000 in `geo.ts`; 6371008.8 in `simulation.ts` (both UNAVAILABLE source) | `geo.ts:5-12`; `simulation.ts:1085` | Implemented; radius inconsistent |
| DBSCAN | Ester et al. 1996 R28 | Density clustering; Eps and MinPts | To be selected in Phase 3 | Not implemented | NOT IMPLEMENTED (Phase 3) |
| Kernel density estimation | Rosenblatt 1956 R29; Parzen 1962 R30 | Nonparametric density estimate | Bandwidth to be selected in Phase 3 | Not implemented | NOT IMPLEMENTED (Phase 3) |

## Validation note

A source citation does not make a parameter valid for Bengaluru. The source context, units and assumptions must match the CoTV-E use case. Where they do not, the parameter must be calibrated or explicitly approved as a scenario setting.

## Phase 2–6 implementation update (2026-12-19)

| Algorithm | Source | Implementation | Status |
|---|---|---|---|
| Speed conversion | SI relation + OSM wiki | `units.ts`, `network.ts`, OSM clients | Implemented; phase1 tests |
| Link travel time `L / v_link` | Approved Phase 1 derived/experimental design | `network.ts` | Implemented; no BPR double-count |
| Fluid queue clearance | Queue conservation; TRB SR165 | `storage.ts` | Implemented and tested |
| Webster cycle / IRC:93 saturation flow | Webster 1958; FHWA Eq. 6-1; IRC:93-1985 | `signalTiming.ts` | Implemented reference model; live signal timings remain CONFIGURABLE |
| Downstream storage / Phantom Green | Derived from lane storage; proposed CoTV-E metric | `gridlock.ts`, `signals.ts`, `simulation.ts` | Integrated and tested |
| Conflict resolution | Proposed CoTV-E rule using EDF/LLF | `conflict.ts` | Implemented and unit-tested |
| Communication scenario | Scenario latency/loss model; values CONFIGURABLE | `communication.ts` | Implemented model layer |
| DBSCAN / k-distance / KDE | Ester et al. 1996; Rosenblatt 1956; Parzen 1962 | `spatial.ts` | Implemented; explicit parameters |
| GraphSAGE | Hamilton et al. 2017 | `graphsage.ts` | Mean-aggregator equations implemented; untrained browser weights not claimed as trained |
| GRU | Cho et al. 2014 | `gru.ts` | Equations implemented; not trained |
| PPO | Schulman et al. 2017 | `ppo.ts`, `reward.ts` | Implemented; reward weights EXPERIMENTAL |
| Dijkstra / A* | Standard shortest-path formulations | `baselines.ts` | Existing; A* heuristic admissible |
| Benchmarks | RESCO/RMTC/METR-LA/PEMS-BAY | `benchmarks.ts` | Unavailable; no fabricated results |
