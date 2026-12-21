# Scientific Limitations

**Project:** CoTV-E  
**Phase:** Phase 1  
**Date:** 2026-12-18

## 1. Evidence limitations

1. **Not all original equations were accessible.** Publisher records verified the existence and metadata of Greenberg (1959), Underwood (1961), Lighthill–Whitham (1955), Richards (1956), Daganzo (1994) and Webster (1958). Their original equation numbers/pages were not always visible. Later sources or standard presentations are marked as such.
2. **BPR is a 1964 US model.** Its coefficients are published, but their applicability to Bengaluru mixed traffic is not established.
3. **Indian standards are old or not openly complete.** IRC:93-1985 and IRC:106-1990 were inspected through non-IRC text copies. The full Indo-HCM 2018 manual was not openly available. PCU values are generic and old.
4. **No universal clinical survival deadline was found.** WHO 2025 states there is no international standard response interval. Cardiac-arrest studies show condition-specific associations, not a universal cutoff. Scenario deadline budgets are not clinical thresholds.
5. **Bengaluru data gaps.** Public accident summaries and station-wise files exist. Open downloadable historical link-level speed/flow data and incident-level ambulance dispatch/arrival feeds were not verified. Hospital lists exist, but a current, complete, geocoded Bengaluru feed with verified emergency capability/capacity was not verified.
6. **OSM data quality.** Many roads lack `maxspeed`; many hospitals lack specialty or emergency tags. Missing data cannot be treated as confirmed capability.
7. **Backend cannot be run here.** Python packages (`cityflow`, `fastapi`, `numpy`) are absent in the workspace; no backend tests exist. Backend statements remain static-only and UNVERIFIED.
8. **No new performance experiment was run in Phase 1.** Only arithmetic/fixture checks were executed.

## 2. Model limitations in the current code

| Area | Limitation | Consequence |
|---|---|---|
| Speed conversion | Plain km/h values are treated as m/s | Travel times and ETA can be 3.6× too small for tagged roads |
| Missing speed | Unverified class defaults | Results depend on unapproved values |
| Link travel time | `(1 + 2*density)` is not BPR and has no source | Travel time and ETA are uncalibrated |
| Traffic simulation | Point vehicles of equal size; no PCU, occupancy or lane capacity; 0.14 density per vehicle | No valid road storage or mixed-traffic queue model |
| ETA | Planned and live formulas differ; live floor 6 m/s; no queue/signal delay | ETA is not a validated arrival estimate |
| Deadline slack | Not implemented | No urgency measure beyond keyword criticality |
| Assignment | Greedy single-incident selection | No global optimum for multiple incidents/units |
| Hospital ranking | Unverified weights; hidden 1200 s placeholder; unknown specialty scored as zero | Ranking can be misleading and is not source-backed |
| Geography | Spherical haversine with two different Earth radii; local equirectangular projection | Small distance inconsistency; not ellipsoidal geodesic |
| Signal timing | 9/3/1.2 s and 170 m have no source | Phase 2 must not treat them as validated |

## 3. Scope limitations for the research-only step

- This section records the earlier research-only pass; Phase 1 was implemented on 2026-12-19 after the user instruction “continue”.
- No clinical claim is made.
- No claim of Bengaluru calibration is made.
- No claim of paper-level performance is made.

## 4. Phase 2–6 limitations (2026-12-19)

1. **Signal timings are not Bengaluru-calibrated.** Webster and IRC:93 functions are reference models; the live 9/3/1.2 s values remain CONFIGURABLE.
2. **Phantom Green Light is a proposed term.** It is a CoTV-E operational metric defined in `gridlock.ts`, not attributed to an existing paper.
3. **Multi-ambulance conflict handling is live-wired for signal requests, but general multi-incident dispatch workflow is still limited.** `conflict.ts` resolves all live critical units' approaches before `SignalController.update`, and this is tested. The UI dispatch flow is not claimed as a full multi-incident dispatcher.
4. **Communication model is not a transport.** `communication.ts` models latency, loss and stale messages as scenario inputs; it is not measured Bengaluru V2I performance.
5. **No verified Bengaluru link-level traffic, incident or ambulance feed.** Phase 3 spatial functions are implemented, but calibration data remains unavailable.
6. **GraphSAGE and GRU are not trained predictors.** Equations are implemented; browser weights and sequence use are not claimed as trained on Bengaluru data. The backend GNN is online-trained but is not claimed as original GraphSAGE.
7. **PPO reward weights are proposed EXPERIMENTAL values.** They are centralized in `reward.ts`; sensitivity analysis is not yet run.
8. **Benchmark execution is blocked.** RESCO Cologne8, RMTC, METR-LA and PEMS-BAY are marked UNAVAILABLE in `benchmarks.ts`. CityFlow/Python dependencies and benchmark data are not available here, so no benchmark result is reported.
9. **The multi-seed runner is synthetic.** `experiments.ts` runs the current in-browser simulation on the demo grid with explicit seeds. It is reproducible and useful for regression checks, but it is not Bengaluru field evidence and not a benchmark result.
