# Phases 2–6 Research and Implementation Report

**Project:** CoTV-E  
**Date:** 2026-12-19  
**Status:** Phase 2–5 model code and unit checks implemented. Phase 6 benchmark execution is blocked by missing verified benchmark data and runtime dependencies. No fabricated benchmark result is reported.

## 1. Phase 2 — Signal control, gridlock and coordination

### 1.1 Signal timing

Verified reference formulas:

- Webster (1958) cycle: `C0 = (1.5 * L + 5) / (1 - Y)`. Verified in FHWA Traffic Signal Timing Manual Eq. 6-1; original Webster report was not accessed for an equation number.
- IRC:93-1985: preferred maximum cycle 120 s; amber range 2–5 s; saturation flow `525 * approach width` PCU/h for widths 5.5–18 m, with tabulated values for narrower widths.

Implementation: `src/lib/cotve/signalTiming.ts` provides `websterCycle`, `effectiveGreenS`, `irc93SaturationFlow` and `clearanceCheck`. The module exports `SIGNAL_TIMING_STATUS = "REFERENCE-ONLY — not wired into live SignalController"`.

Limitation: the live simulator still uses the earlier 9 s green, 3 s yellow and 1.2 s all-red values. They are CONFIGURABLE simulation settings, not validated Bengaluru timings. Webster cycle calculation is not forced into the live controller because approach flow ratios and site saturation flow are not measured.

### 1.2 Downstream queue clearance

Queue conservation model from Phase 1 is in `src/lib/cotve/storage.ts`:

`T_clear = t_startup + Q / (mu - lambda)`, valid only when `mu > lambda`.

The software reports `cleared`, `no-queue`, `infeasible-equal-rates` or `infeasible-arrival-exceeds-discharge`. Startup lost time is a required input.

### 1.3 Secondary gridlock and Phantom Green Light

`src/lib/cotve/gridlock.ts` computes downstream PCU occupancy from the lane-storage model and actual simulated vehicles. The emergency green is refused when the downstream link has less than one PCU of free receiving space. One PCU is the minimum space for the emergency vehicle to enter; no arbitrary occupancy percentage is used.

**Terminology:** “Phantom Green Light” is a proposed CoTV-E operational metric, defined as a green signal that cannot be used because the downstream link has no receiving space. It is not attributed to an existing paper.

Integration: `SimulationController` checks the next route edge for each approaching signal. `SignalController` increments `phantomGreenPrevented` and keeps normal cycling instead of granting priority. The event is logged as `gridlock`.

### 1.4 Multi-ambulance conflict resolution

`src/lib/cotve/conflict.ts` implements a proposed intersection conflict rule: conflicting axes are resolved by least deadline slack first (then ETA), and requests without downstream space are deferred. Safety is checked before priority. It is built on EDF/LLF and intersection conflict constraints, not claimed as a published combined algorithm.

Status: implemented and wired into the live signal request path. `SimulationController` builds requests for all live critical units, computes each unit's mission ETA and slack, resolves conflicts per intersection, and sends only granted approaches to `SignalController`. Unsafe requests deferred by the resolver still increment the Phantom Green Light counter. A live integration test checks that the lower-slack unit wins a conflicting intersection.

### 1.5 Communication realism

`src/lib/cotve/communication.ts` provides a scenario V2I model with latency, packet loss, update interval and stale threshold. Values are CONFIGURABLE scenario settings, not measured Bengaluru infrastructure performance. The in-process simulator still shares state synchronously; the module is a reproducible model layer, not a network transport. It exports `COMMUNICATION_STATUS = "SCENARIO MODEL ONLY — not wired into live in-process simulation"`.

## 2. Phase 3 — Real data and geographic calculations

Implemented in `src/lib/cotve/spatial.ts`:

- Haversine distance already existed in `geo.ts`.
- DBSCAN (Ester et al., 1996) with required `epsM` and `minPts`; no arbitrary defaults.
- k-distance helper for parameter selection.
- Gaussian KDE (Rosenblatt/Parzen) with required metric bandwidth.

Data availability remains limited: verified OSM hospitals/roads/signals and user-supplied accident CSV loading exist. The project does not claim a verified open Bengaluru point-level historical traffic or incident feed. Accident records are never moved to a road if they do not snap.

## 3. Phase 4 — AI algorithms

### 3.1 GraphSAGE

`src/lib/cotve/graphsage.ts` implements the original mean-aggregator equations from Hamilton, Ying and Leskovec (NeurIPS 2017): neighbor sampling, mean aggregation, self/neighbor transform, tanh activation and L2 normalization.

Limitation: the existing browser `RoadGNN` uses deterministic untrained demonstration weights and is labelled untrained. No claim of a trained GraphSAGE traffic predictor is made. A verified sequence dataset and training run are required before that claim.

### 3.2 GRU

`src/lib/cotve/gru.ts` implements the Cho et al. (2014) GRU update and reset gates and hidden-state equation. It is not claimed as trained on Bengaluru traffic.

### 3.3 PPO and reward

Existing `src/lib/cotve/ppo.ts` implements the clipped surrogate PPO update with an actor-critic structure. `src/lib/cotve/reward.ts` now centralizes the proposed CoTV-E routing reward: progress, link time, density, revisit penalty, goal bonus and failure penalty. Weights are marked EXPERIMENTAL and are not presented as published optimal values. GAE is not claimed; the current return uses discounted returns.

### 3.4 Baselines

Dijkstra, A* and shortest-road-distance A* are implemented in `baselines.ts`. A* uses `distance / maxSpeed`; because link speed never exceeds `maxSpeed`, the heuristic is admissible. DQN is not implemented and is not claimed.

## 4. Phase 5 — Integration and validation

- Phase 1 ETA, slack, Hungarian assignment and hospital ranking use live dispatch/simulation inputs.
- Phase 2 downstream feasibility uses actual simulated vehicles and route edges.
- PPO reward uses actual edge travel time, density and progress.
- Important events are logged with source/classification labels in simulation logs.
- Values remain separated as observed, simulated, configured or unavailable in the research documents.

## 5. Phase 6 — Benchmarks and actual experiments

`src/lib/cotve/benchmarks.ts` records benchmark availability:

| Benchmark | Status | Reason |
|---|---|---|
| RESCO Cologne8 | UNAVAILABLE | No verified benchmark data or license file is connected. |
| RMTC | UNAVAILABLE | Official source, license and protocol not verified in this pass. |
| METR-LA | UNAVAILABLE | No verified dataset file is connected. |
| PEMS-BAY | UNAVAILABLE | No verified dataset file is connected. |

No published result is copied into CoTV-E. CityFlow backend runtime and benchmark experiments were not executed because the Python simulation dependencies and verified benchmark data are unavailable in this environment.

### 5.1 Reproducible synthetic multi-seed runner

`src/lib/cotve/experiments.ts` and `scripts/multiseed-experiment.ts` run the current in-browser simulation on the synthetic demo grid for explicit seeds. Each seed sets the demo graph and traffic simulator seed. The runner reports per-seed and summary metrics (response, transport and total time, distance, signal waits, signal counters, reroutes and ETA error) with the protocol note: “synthetic demo grid; not a Bengaluru field experiment and not a benchmark result”.

Command: `npm run experiment:multiseed -- --seeds=1,2,3 --train-budget=0 --out=/tmp/multiseed.json`.

Actual 3-seed synthetic check: all 3 runs completed; total-time mean 172.10 s (sample std 17.19 s); response-time mean 81.97 s (sample std 8.66 s); Phantom Green prevented was 0 in all 3 runs. These are synthetic demo results only, not benchmark results.

## 6. Executed checks

- `npm run build`: PASS.
- Vitest CoTV-E suite: 13 files, 97 tests PASS.
- Added `src/lib/cotve/__tests__/phase2-6-research.test.ts`.
