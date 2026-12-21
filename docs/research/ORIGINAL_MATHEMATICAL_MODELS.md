# Original Mathematical Models and Current Implementation Mapping

**Project:** CoTV-E  
**Phase:** Phase 1  
**Date:** 2026-12-18  
**Status:** Research evidence only. No source code was changed.

This file extracts equations from the sources in `RESEARCH_PAPER_REGISTRY.md` and compares them with the current code. An equation marked "not verified from original" is a standard or later-source presentation; it is not attributed to the original paper's equation number or page.

## 1. Notation and units

| Symbol | Meaning | Unit |
|---|---|---|
| `L` | Road segment length | m |
| `v` | Speed | m/s unless stated |
| `v_f` | Free-flow speed | m/s |
| `v_m` | Speed at maximum flow (Greenberg parameter) | m/s |
| `k` | Traffic density | veh/km or PCU/km |
| `k_j` | Jam density | veh/km or PCU/km |
| `k_0` | Critical density for Underwood model | veh/km |
| `q` | Traffic flow | veh/h or PCU/h |
| `V` | Assigned traffic volume | veh/h or PCU/h |
| `C` | Road capacity | veh/h or PCU/h |
| `T`, `T_0` | Travel time and free-flow/base travel time | s |
| `C_0` | Signal cycle length | s |
| `L_sig` | Total lost time per signal cycle | s |
| `Y` | Sum of critical flow ratios | dimensionless |
| `Q` | Queue at start of service | veh or PCU |
| `μ` | Discharge (service) rate | veh/s or PCU/s |
| `λ` | Arrival rate | veh/s or PCU/s |
| `t_startup` | Startup lost time | s |
| `D_i` | Scenario deadline for emergency `i` | s |
| `t` | Current simulation time | s |
| `ETA_i` | Estimated remaining mission time for emergency `i` | s |
| `S_i` | Deadline slack | s |

## 2. Speed conversion

### M1. Exact SI conversion — **DERIVED**

- `1 km/h = 1000 m / 3600 s = 1/3.6 m/s = 0.277777... m/s`.
- `v [m/s] = v [km/h] / 3.6`.
- `1 mph = 0.44704 m/s` (exact definition used by the code).
- OpenStreetMap `maxspeed` values default to km/h; another unit is written as a suffix (`maxspeed=50 mph`). Source: R16.

**Current implementation:** `src/lib/cotve/osmClient.ts:97-110` (`parseMaxspeed`; same logic in `src/convex/osm.ts:78-85` and `scripts/smoke-e2e.ts:55-62`). It multiplies only values matching `mph` by `0.44704`. Plain km/h values are returned unchanged and stored as m/s.

**Finding:** INCORRECT for plain km/h. Example: `maxspeed=60` becomes 60 m/s instead of 16.6667 m/s. Raw speed text and unit are not preserved.

**Required correction before use:** parse the numeric value and unit; preserve the original tag; apply the exact conversion; reject or flag unsupported unit strings. A single shared parser is needed.

## 3. Road travel time and traffic flow

### M2. Bureau of Public Roads capacity-restraint function — **PUBLISHED** (R01)

Original equation, BPR (1964), Chapter V, printed p. V-20:

```text
T = T0 * [1 + 0.15 * (assigned volume / practical capacity)^4]
```

where `T0 = 0.87 × travel time at practical capacity`.

- Variables: `T` = travel time at assigned volume; `T0` = base travel time; denominator = practical capacity.
- Units: if `T0` is seconds, `T` is seconds; the ratio is dimensionless.
- Original context: 1964 US traffic assignment. This is not a Bengaluru mixed-traffic calibration.
- Do not use a traffic density ratio `ρ` in place of `V/C` unless a documented conversion exists.

**Current implementation:** `src/lib/cotve/network.ts:313-315`:

```text
edgeTravelTime(e) = e.baseTravelTime * (1 + 2 * e.density)
baseTravelTime   = length / speedLimit
```

This is not the BPR equation. It has an implicit `α = 2`, `β = 1`, no capacity term, and uses simulated density `0..1`. Its values are UNAVAILABLE in the code: no source or calibration is recorded.

### M3. Fundamental traffic-flow relation — **PUBLISHED / standard relation**

```text
q = k * v
```

Use consistent units. If `k` is veh/km and `v` is km/h, `q` is veh/h. If `v` is m/s, convert: `q [veh/h] = k [veh/km] * v [m/s] * 3.6`.

### M4. Greenshields linear speed-density model — **PUBLISHED** (attribution R02, modern form)

Standard modern form:

```text
v = v_f * (1 - k / k_j)
q = k * v = v_f * (k - k^2 / k_j)
```

Capacity occurs at `k = k_j / 2`; maximum flow is `q_max = v_f * k_j / 4`.

**Qualification:** Greenshields' 1934 paper was checked in the original scan. The derivation on p. 469 writes `S = F' − mD/S` and derives a quadratic. The compact form above is the modern statement, not a verbatim equation confirmed in that paper. Do not cite it as an original printed equation.

### M5. Greenberg logarithmic speed-density model — **PUBLISHED** (metadata R03; equation from secondary presentation)

```text
v = v_m * ln(k_j / k)
q = v_m * k * ln(k_j / k)
```

**Qualification:** The original equation and page were not verified from the accessible INFORMS record. It is listed as a standard model, not as an extracted original formula.

### M6. Underwood exponential speed-density model — **PUBLISHED** (metadata R04; equation from secondary presentation)

```text
v = v_f * exp(-k / k_0)
q = v_f * k * exp(-k / k_0)
```

**Qualification:** The original chapter equation was not verified. A later IIT Bombay teaching source shows this form.

### M7. Current traffic simulation — **UNAVAILABLE / unverified simulation model**

`src/lib/cotve/traffic.ts` uses:

```text
density_e = min(0.95, number_of_vehicles_on_edge * 0.14)
v_target  = min(speedLimit_e, 11) * max(0.18, 1 - 0.85 * density_e)
```

It also has a gap rule (`minGapM = 7`, target speed capped by `√(2·8·(gap − 7))`), acceleration 4 m/s², braking deceleration 8 m/s², a 1.2 m signal hold-back distance, and a vehicle count cap of 4000 (graph-size formula). Ambient vehicles stop at red/yellow/all-red signals, skip closed and private-access edges, obey OSM turn restrictions, avoid immediate U-turns at junctions, and only enter a next edge when its start has `minGapM` free. These values have no recorded source or calibration in the repository. The code does not compute `q = k v`, PCU, occupancy or capacity. It is not Greenshields, Greenberg or Underwood as written.

**Finding:** The current simulator is a lightweight scenario model. It must be labelled as simulated and uncalibrated until parameters are approved or calibrated. Do not present it as a traffic-flow theory validation.

## 4. Road storage capacity and queue clearance

### M8. Lane storage — **DERIVED**

For a lane of length `L_lane`, effective PCU length `l_pcu`, and standstill gap `g_s`:

```text
s_eff = l_pcu + g_s
N_max = n_lanes * L_lane / s_eff
```

- `N_max` is vehicles or PCU; `s_eff` is metres per vehicle/PCU.
- Mixed vehicle sizes need PCU or class-specific effective lengths.
- The formula is conservation/geometry. It is not a published equation extracted from one paper.

**Published Indian input evidence:**

- IRC:106-1990 (R12) gives PCU values by vehicle share. For 5% / ≥10% composition: two-wheeler 0.5 / 0.75; car 1.0 / 1.0; auto-rickshaw 1.2 / 2.0; LCV 1.4 / 2.0; truck or bus 2.2 / 3.7. It groups bus and truck together.
- IRC SP:41-1994 (R13) covers mixed traffic at at-grade intersections. PCU values are cited in later literature; the original table was not independently read in this pass.
- Indo-HCM 2018 (R14) includes signalized-intersection PCU and saturation-flow work, but the full manual was not openly available for extraction.

**Missing evidence:** Effective PCU length and standstill gap for Bengaluru mixed traffic are UNAVAILABLE. Do not pick them silently.

**Current implementation:** No storage capacity exists. `TrafficSimulator` treats every vehicle as a point with the same gap rule (`minGapM = 7`); buses, trucks, cars, auto-rickshaws and two-wheelers occupy the same road space. `lanes` is stored from OSM but not used for capacity.

### M9. Deterministic fluid queue clearance — **DERIVED**

Let `Q` be the queue at the start of service, `λ` the continuing arrival rate, `μ` the discharge rate, and `t_startup` the startup lost time.

If `Q` is measured at the start of service (after startup loss):

```text
T_clear = t_startup + Q / (μ - λ),   valid only when μ > λ
```

If `Q` is measured before startup and arrivals continue during startup (`λ * t_startup`), the backlog at service start is `Q + λ * t_startup`:

```text
T_clear = t_startup + (Q + λ * t_startup) / (μ - λ)
```

Conditions:

- `μ > λ` and `Q > 0`: finite clearance time.
- `μ = λ` and `Q > 0`: denominator is zero; queue cannot be cleared by this constant-rate model (infinite clearance time).
- `μ < λ`: queue grows; no finite clearance.
- `Q = 0`: no clearance is required; do not report a positive clearance time without stating the convention.

**Basis:** Queue conservation. TRB Special Report 165 (R31) derives queue clearance from cumulative arrivals and departures (`q(r + t0) = s t0`). An FHWA-supported report also uses the net-rate form. The exact formula above is a derived fluid-queue model for CoTV-E, not a verbatim named equation from one paper.

**Current implementation:** NOT IMPLEMENTED in frontend or active flow. No `Q`, `λ`, `μ`, storage, or feasibility check exists.

### M10. Lighthill–Whitham–Richards (LWR) and Cell Transmission Model — **PUBLISHED** (R05, R06, R07)

LWR conservation (standard form):

```text
∂k/∂t + ∂q/∂x = 0
```

CTM discrete conservation (standard form; original equation number not verified):

```text
n_i(t+1) = n_i(t) + y_{i-1}(t) - y_i(t)
```

where `n_i` is vehicles in cell `i`, and `y_i` is flow across the boundary, limited by upstream sending and downstream receiving capacity. Sources: R05, R06, R07. These models support queue spillback and gridlock work in Phase 2. They are not implemented.

## 5. Signal timing (needed to avoid double-counting delay)

### M11. Webster cycle length — **PUBLISHED** (R08; formula verified in R09)

```text
C_0 = (1.5 * L_sig + 5) / (1 - Y)
```

- `C_0` = optimum cycle length, s.
- `L_sig` = total lost time per cycle, s.
- `Y` = sum of critical flow ratios, dimensionless; `Y < 1` is required.
- Verified as Equation 6-1 in FHWA's later Traffic Signal Timing Manual (R09). The original Webster report was not accessible for equation-number verification.

**Indian guidance (R11, IRC:93-1985):** cycle lengths in multiples of 5 s, maximum preferably 120 s; amber adjustable 2–5 s; saturation flow `525 × approach width (m)` PCU/h for widths 5.5–18 m; narrower-width table: 3 m = 1,850; 3.5 m = 1,890; 4 m = 1,950; 4.5 m = 2,250; 5 m = 2,550; 5.5 m = 2,990 PCU/h. These are old standard values, not Bengaluru site measurements.

### M12. HCM signalized control delay — **PUBLISHED** (R10)

HCM7 Equation 19-18 (per National Academies excerpt):

```text
d = d1 + d2 + d3
```

`d1` = uniform delay; `d2` = incremental delay; `d3` = initial queue delay; `d` = control delay, s/veh. The full HCM chapter was not inspected. The current simulator uses 9 s green, 3 s yellow and 1.2 s all-red; these are UNAVAILABLE as traffic-engineering settings (not sourced).

**Double-counting rule:** If link travel time already uses a congestion/queue model, do not add a full signal control-delay term that also contains queue delay without separating the components.

## 6. Ambulance ETA

### M13. Current planned and live ETA — **UNVERIFIED / PARTIAL**

- Planned ETA: `routeEstimatedTime(graph, edgeIds) = Σ edgeTravelTime(e)` (`network.ts:529-533`, used by `makeRoute` in `routeManager.ts:43-58`). This sums the unverified density-based link time. It does not include a separately validated intersection delay or queue delay.
- Live ETA in `simulation.ts status()` (lines 870-885):

```text
remaining = (length of current edge - edgePos) + lengths of remaining route edges
v_live = max(current_speed, 6)
ETA_live = remaining / v_live
```

- `v_live` uses a hard-coded minimum 6 m/s; when the ambulance is stopped at a signal, `ETA_live` can decrease or stay small instead of including the wait.
- Planned ETA and live ETA use different formulas. No measured ETA error (predicted vs actual arrival) is recorded.
- The actual response time is measured as `t - tDispatch` on arrival (`simulation.ts:702-706`).

**Required Phase 1 design (pending approval):** define response ETA and mission ETA separately. ETA must use remaining route, current or modelled speed, and explicitly separated delay terms. Do not call estimated time "actual arrival time".

## 7. Deadline and slack scheduling

### M14. Earliest Deadline First and Least Laxity First — **PUBLISHED** (R18, R19)

EDF (deadline driven): choose the active task with the smallest absolute deadline `D_i`.

LLF: for remaining work `C_rem,i(t)` and current time `t`:

```text
L_i(t) = D_i - t - C_rem,i(t)
```

Choose the active job with the smallest `L_i(t)`. Priorities can change as `C_rem` or `t` changes.

**CoTV-E adaptation (PROPOSED, not implemented):**

```text
D_i = report_time_i + B_i                  (B_i is an approved scenario budget)
remaining deadline budget = D_i - t
S_i(t) = (D_i - t) - ETA_i(t)
```

- If ETA covers the remaining mission, `S_i` is the mission slack.
- If ETA covers only the next leg, `S_i` is a leg slack; label it clearly.
- `B_i` is a CONFIGURABLE scenario input. It is not a clinically validated survival deadline.
- Negative slack means the estimated remaining mission exceeds the remaining budget. It must not be hidden, clamped to zero, or called clinically impossible.

**Current implementation:** NOT IMPLEMENTED. No deadline, slack, EDF or LLF code exists.

## 8. Ambulance assignment

### M15. Hungarian assignment — **PUBLISHED** (R17)

Original maximum-score form:

```text
maximise   Σ_i Σ_j s_ij x_ij
subject to Σ_j x_ij = 1   for every person i
           Σ_i x_ij = 1   for every job j
           x_ij ∈ {0, 1}
```

For CoTV-E, use a minimum-cost form `minimise Σ c_ij x_ij` with eligible pairs only. Ineligible pairs can be excluded from the matrix or assigned a large cost with an explicit feasibility check. For rectangular matrices, add dummy rows or columns with documented costs.

The master specification suggests:

```text
C_ij = α T_ij + β D_ij + γ U_j
```

where `T_ij` is estimated travel time, `D_ij` is road distance, and `U_j` is an unavailability/operational penalty. The weights `α, β, γ` are not established in the source material. They require approval, calibration or sensitivity analysis.

**Current implementation:** No Hungarian method. `dispatchFlow.ts:349-364` selects the available unit with the lowest A* travel time for one emergency (greedy). `fleet.assignFleetToHospitals` is a round-robin simulated roster allocation, not an assignment optimizer.

## 9. Hospital selection

### M16. Published destination-selection research — **PUBLISHED** (R23)

Drabecki et al. (2023) formulate a patient-to-hospital multi-criteria MILP using estimated time of arrival and ED specialty. It does not claim a universal weighted score, does not model queuing and assumes enough units are available.

### M17. Current CoTV-E hospital score — **UNAVAILABLE / part INCORRECT**

`src/lib/cotve/hospitalDiscovery.ts:210-255`:

```text
travelScore     = max(0, 1 - travelTime / 1800)
emergencyBonus  = 1 if emergency tag is yes; 0.4 if unknown; 0 if no
specialtyMatch  = 1 if matched; 0 if no match; 0.5 for general
total           = 0.4 * travelScore
                + 0.3 * specialtyMatch
                + 0.2 * emergencyBonus
                + 0.1 * dataCompleteness
```

Problems:

- Weights `0.4/0.3/0.2/0.1`, cutoffs `1800 s` and fallback `1200 s`, and `0.4` emergency-unknown bonus have no source in the code.
- For a specialist emergency, unavailable specialty data produces `specialtyMatch = 0` while the code note says "treated as neutral". That is not neutral in the resulting total. The arithmetic is correct; the condition semantics are INCORRECT.
- If `roadTravelTime` is null, `scoreHospital` silently uses `1200 s`. That is a placeholder, not a measured value.

**Approval required:** either approve these weights as EXPERIMENTAL/CONFIGURABLE, or replace the score with a source-backed rule. A simple alternative is: keep the hard compatibility filter, then rank eligible hospitals by road travel time; display capability and data completeness as labels. That choice also needs approval.

## 10. Geographic distance

### M18. Haversine distance — **PUBLISHED** (R27)

```text
a = sin²(Δφ/2) + cos(φ1) * cos(φ2) * sin²(Δλ/2)
d = 2R * asin(sqrt(a))
```

`φ` = latitude in radians, `λ` = longitude in radians, `R` = sphere radius in metres. `src/lib/cotve/geo.ts:5-12` uses `R = 6371000 m`. `src/lib/cotve/simulation.ts` uses `R = 6371008.8 m` in a private helper. The radii differ by 8.8 m. The projection is equirectangular and local; it is not an ellipsoidal geodesic. This is a Phase 3 issue; note the inconsistency here.

## 11. Summary of model status

| Model | Source status | Current implementation status |
|---|---|---|
| Speed conversion | DERIVED exact | INCORRECT for km/h |
| BPR travel time | PUBLISHED | NOT USED; density model is unverified |
| Greenshields / Greenberg / Underwood | PUBLISHED with caveats | NOT IMPLEMENTED |
| Fundamental flow `q = k v` | Standard | NOT COMPUTED |
| Road storage | DERIVED; parameters missing | NOT IMPLEMENTED |
| Queue clearance `T_clear` | DERIVED from conservation | NOT IMPLEMENTED |
| LWR / CTM | PUBLISHED | NOT IMPLEMENTED |
| Webster / HCM delay | PUBLISHED | NOT USED; signal settings unverified |
| ETA | Derived kinematics + unverified link time | PARTIAL; two inconsistent formulas |
| EDF / LLF slack | PUBLISHED | NOT IMPLEMENTED |
| Hungarian | PUBLISHED | NOT IMPLEMENTED (greedy used) |
| Hospital score | Unverified weights | Replaced in Phase 1 with capability tier then road travel time |
| Haversine | PUBLISHED | Implemented; radius inconsistency recorded for Phase 3 |

## 12. Phase 2–6 mathematical model additions (2026-12-19)

### Phase 2 — Signal timing and downstream safety

- Webster: `C0 = (1.5 L + 5) / (1 - Y)`, valid when `Y < 1`. Source: Webster 1958; verified in FHWA Eq. 6-1. Implemented in `signalTiming.ts`.
- Effective green: `g_i = (C - L) * y_i / Y`. Implemented in `signalTiming.ts`.
- IRC:93 saturation flow: `s = 525 * w` PCU/h for 5.5–18 m, tabulated narrow widths. Implemented in `signalTiming.ts`.
- Lane-storage downstream check: `available_PCU = n_lanes * L / (l_pcu + g_s) - occupied_PCU`. One PCU is required before emergency green. Implemented in `gridlock.ts`; Phantom Green Light is a proposed CoTV-E metric.
- Queue clearance: `T_clear = t_startup + Q / (mu - lambda)` for `mu > lambda`. Implemented in `storage.ts`.
- Conflict rule: at one intersection, grant the safe axis with smallest slack (then ETA); defer conflicting or unsafe requests. Proposed CoTV-E rule in `conflict.ts`.

### Phase 3 — Geographic methods

- DBSCAN neighborhood: `N_eps(p) = { q : d(p,q) <= eps }`; a point is core when `|N_eps(p)| >= minPts`. Implemented in `spatial.ts` with explicit `eps` and `minPts`.
- Gaussian KDE: `f(x) = (1 / (n * 2*pi*h^2)) * sum_i exp(-d_i^2 / (2*h^2))`. Implemented in `spatial.ts` with required `h`.

### Phase 4 — AI equations

- GRU: `z_t = sigma(W_z x_t + U_z h_{t-1} + b_z)`, `r_t = sigma(W_r x_t + U_r h_{t-1} + b_r)`, `h_tilde = tanh(W_h x_t + U_h (r_t * h_{t-1}) + b_h)`, `h_t = (1-z_t) * h_{t-1} + z_t * h_tilde`. Implemented in `gru.ts`.
- GraphSAGE mean aggregator: `h_N(v)^k = mean({h_u^{k-1} : u in N(v)})`; `h_v^k = sigma(W_self h_v^{k-1} + W_neigh h_N(v)^k + b)`; L2 normalize. Implemented in `graphsage.ts`.
- PPO clipped surrogate: `L = E[min(r_t A_t, clip(r_t, 1-eps, 1+eps) A_t)]`, `r_t = pi_theta(a|s) / pi_old(a|s)`. Existing `ppo.ts`; reward centralized in `reward.ts` as proposed EXPERIMENTAL terms.
- A* admissibility: heuristic `h(n) = Euclidean distance / maxSpeed`; because `v_link <= maxSpeed`, `h` does not overestimate remaining link time. Existing `baselines.ts`.
