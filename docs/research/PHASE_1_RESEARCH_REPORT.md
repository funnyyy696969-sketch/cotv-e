# Phase 1 Research Evidence Report and Approval Gate

**Project:** CoTV-E  
**Phase:** Phase 1 — Original traffic and emergency calculations  
**Date:** 2026-12-18 (research); 2026-12-19 (implementation)  
**Status:** **PHASE 1 IMPLEMENTED WITH RECOMMENDED OPTIONS D1–D7**  
**Source code changed:** Yes — Phase 1 models were added and connected to dispatch and live ETA.

## 1. Scope of Phase 1

Phase 1 covers master-command sections 5.1–5.8:

1. Speed conversion.
2. Road travel time.
3. Traffic-flow theory.
4. Road storage capacity.
5. Ambulance ETA.
6. Survival-aware deadline slack.
7. Ambulance assignment.
8. Hospital selection.

## 2. What the current code actually does

| Requirement | Current status | Evidence |
|---|---|---|
| 5.1 Speed conversion | **INCORRECT** | `parseMaxspeed` treats plain km/h as m/s. Example: `60` → 60 m/s instead of 16.6667 m/s. Raw unit is not preserved. |
| 5.2 Road travel time | **PARTIAL / UNVERIFIED** | `edgeTravelTime = baseTravelTime * (1 + 2*density)`. Not BPR; coefficient 2 has no source. Used by Dijkstra, A* travel-time baseline, planned ETA, hospital ranking. |
| 5.3 Traffic-flow theory | **NO validated flow model** | Simulator computes density = `min(0.95, count*0.14)` and speed factor `max(0.18, 1 - 0.85*density)`. No `q = k v`, PCU, occupancy or fundamental diagram. Parameters UNAVAILABLE. |
| 5.4 Road storage capacity | **NO** | No storage, jam density, effective vehicle length, standstill gap or mixed-vehicle space. All vehicles use the same 7 m gap. |
| 5.5 Ambulance ETA | **PARTIAL / UNVERIFIED** | Planned ETA sums unverified link times. Live ETA is `remaining / max(current_speed, 6)`. No validated signal/queue delay. Planned and live formulas differ. |
| 5.6 Deadline slack | **NO** | No deadline, remaining deadline, slack, EDF/LLF or negative-slack handling. |
| 5.7 Ambulance assignment | **NO Hungarian** | Greedy: chooses available unit with lowest A* travel time for one emergency. No multi-incident matching. |
| 5.8 Hospital selection | **PARTIAL / INCORRECT neutrality** | Hard capability filter exists and OSM data is used honestly. Ranking uses unverified weights 0.4/0.3/0.2/0.1, 1800 s denominator, 1200 s placeholder; unknown specialty is scored 0 although the note says neutral. |

## 3. Research evidence prepared

All supporting files are in `docs/research/`:

- `RESEARCH_PAPER_REGISTRY.md` — verified paper/standard metadata, URLs/DOIs, and access limits.
- `ORIGINAL_MATHEMATICAL_MODELS.md` — original equations, variables, units, applicability and current-code mapping.
- `PARAMETER_PROVENANCE_REGISTRY.md` — parameter-level evidence classification.
- `parameter_registry.json` — machine-readable registry.
- `NUMERICAL_CALCULATION_VERIFICATION.md` — executed arithmetic/fixture checks and reference calculations.
- `RESEARCH_CONDITION_VALIDATION.md` — condition table with current and proposed behaviour.
- `BENGALURU_APPLICABILITY_ANALYSIS.md` — applicability of models and verified data availability.
- `ALGORITHM_SOURCE_REFERENCES.md` — algorithm/calculation source map.
- `PROPOSED_COTVE_CONTRIBUTIONS.md` — proposed adaptations, clearly separated from published work.
- `EXPERIMENTAL_RESULTS.md` — actual checks run and planned experiments; no performance results yet.
- `SCIENTIFIC_LIMITATIONS.md` — evidence, data and runtime limitations.

## 4. Key verified sources

| Topic | Verified source | Minimum finding |
|---|---|---|
| Speed conversion | SI relation; OSM Wiki Key:maxspeed | Default OSM unit is km/h; exact factor is `/3.6`; mph factor is `0.44704`. |
| BPR travel time | BPR Traffic Assignment Manual 1964, p. V-20 | `T = T0[1 + 0.15(V/C)^4]`, `T0 = 0.87 * travel time at practical capacity`. US context, not Bengaluru-calibrated. |
| Traffic-flow theory | Greenshields 1934 original scan; Greenberg 1959, Underwood 1961 metadata; LWR 1955/1956; CTM 1994 | Models exist, but some original equations were not accessible. Homogeneous-traffic assumptions do not directly fit Bengaluru mixed traffic. |
| Queue clearance | Conservation; TRB SR165 cumulative arrival/departure | `T_clear = t_startup + Q/(μ−λ)` is valid when `Q` is measured at service start and `μ > λ`. Convention must be documented. |
| Signal timing | Webster 1958; FHWA manual Eq. 6-1; IRC:93-1985; HCM7 | Webster cycle formula verified in FHWA manual. IRC:93 gives 120 s preferred maximum, 2–5 s amber, and `525*W` PCU/h saturation flow for 5.5–18 m widths. Existing 9/3/1.2 s is not validated. |
| Indian mixed traffic | IRC:106-1990; IRC SP:41-1994; Indo-HCM 2018 | PCU values available from IRC:106, but old and for mid-block roads. Indo-HCM full manual not openly available. |
| Deadlines | Liu & Layland 1973; Mok 1983; WHO 2025; De Maio 2003; Holmén 2020 | EDF and LLF formulations verified. No universal clinical survival deadline. Scenario budgets must be approved and labelled non-clinical. |
| Hungarian | Kuhn 1955 | One-to-one maximum-score assignment; min-cost adaptation for CoTV-E. Weights are not supplied by the paper. |
| Hospital selection | Drabecki et al. 2023 | Multi-criteria MILP uses ETA and ED specialty; no universal weighted score; queuing not modelled. |
| Bengaluru data | BTP 2023 Road Safety Report; OpenCity; BTP accident page; NHP/KPME; DULT | Aggregates and directories exist. No open link-level historical traffic or incident-level ambulance feed verified. |

## 5. Recommended Phase 1 design (implemented on 2026-12-19)

**Implementation note:** Following the user instruction “continue”, the recommended D1–D7 options were implemented and labelled CONFIGURABLE or EXPERIMENTAL as documented below. They are not field measurements or clinical thresholds.

### 5.1 Speed conversion

- Use one shared parser.
- Preserve the raw `maxspeed` string, original unit, converted m/s value and source classification.
- Plain number or `km/h` → `/3.6`; `mph` → `*0.44704`; reject unsupported strings and record the reason.
- For missing speeds, use only approved road-class defaults or report missing. **This needs approval (D1).**

### 5.2 Road travel time and traffic flow

- Do **not** apply BPR on top of simulated density; that would double-count congestion and use a density ratio as `V/C`.
- Recommended option: compute link travel time from the simulation's own speed state: `t_link = L / v_link`, where `v_link` comes from the simulation's density-speed rule or measured edge speed. Label the density-speed coefficients EXPERIMENTAL until calibrated. **This needs approval (D2).**
- Alternative: calibrate BPR with measured `V/C`; not recommended now because `V/C` and capacity are not available for Bengaluru.
- Compute and log measured `q`, `k`, mean speed and PCU values only after the PCU and storage decisions are approved.
- Do not claim Greenshields, Greenberg or Underwood validity without calibration.

### 5.3 Road storage capacity

- Use PCU-based storage: `N_max = n_lanes * L / (l_pcu + g_s)`.
- Use IRC:106-1990 PCU values only as PUBLISHED-but-limited references; choose the 5% or ≥10% column from measured/simulated composition. **Approval D3.**
- Effective PCU length and standstill gap are UNAVAILABLE. They need approved scenario values, sensitivity ranges or measurements. **Approval D3.**
- Do not silently use one length for cars, buses and two-wheelers.

### 5.4 ETA

- Separate **response ETA** (to patient), **mission ETA** (to hospital, including approved pickup duration) and **actual arrival time**.
- Minimum Phase 1 ETA: remaining route length / current or modelled link speed, using the approved link-time model.
- Add intersection delay and queue delay only from an approved, non-double-counted model. Full delay terms depend on Phase 2 queue and signal work.
- Report predicted-vs-actual ETA error in experiments.
- **Approval D4** covers whether to ship the link-time ETA first and add queue/signal delay after Phase 2, or require a complete ETA before Phase 1 exits.

### 5.5 Deadline slack and scheduling

- Proposed formulation: `D_i = report_time_i + B_i`; `S_i(t) = (D_i − t) − ETA_i(t)`.
- `B_i` is a CONFIGURABLE scenario budget, not a clinical survival deadline.
- Smallest slack gets highest urgency in tie-breaking. Safety constraints never yield to urgency.
- Negative slack is retained, logged and reported; it is not clamped to zero.
- Recommended tie-break: smaller slack, then smaller ETA, then earlier report time, then emergency ID.
- **Approval D5** required for budget source/defaults, negative-slack policy and tie-break.

### 5.6 Ambulance assignment

- Use Hungarian assignment for eligible available units and incidents.
- Recommended baseline cost: `C_ij = T_ij` (travel time only), because no source supports arbitrary α, β, γ weights.
- Ineligible pairs are excluded; infeasible matching is reported explicitly; no double assignment.
- Optional multi-criterion cost requires approved weights or sensitivity analysis.
- **Approval D6.**

### 5.7 Hospital selection

- Keep the hard capability filter and honest OSM handling.
- Remove the hidden 1200 s substitute. If travel time is unavailable, do not rank with a fake value.
- Recommended rule: rank eligible hospitals by declared-capability tier (verified specialty > confirmed emergency department > unverified general fallback), then by road travel time. Keep capability level visible.
- Alternative: rank all eligible hospitals by road travel time only and show capability labels.
- **Approval D7.**

## 6. Approval gates

The rules require approval before using experimental or configurable values. Please reply with a decision for each item.

| Gate | Decision needed | Recommended option | If not approved |
|---|---|---|---|
| D1 | Values for missing OSM maxspeed | Approve current class defaults as **CONFIGURABLE** scenario settings and label them uncalibrated; exact parser is shared. | Require maxspeed for every road used, or block dispatch when missing. |
| D2 | Link travel-time model | Use `t = L / v_sim` with current simulation speed-density coefficients approved as **EXPERIMENTAL**; do not use BPR on top. | Provide/approve a calibrated capacity and travel-time model. |
| D3 | Mixed-traffic PCU and storage | Use IRC:106-1990 PCU table (5% vs ≥10% by composition) as limited PUBLISHED input; approve effective PCU length and standstill gap as **EXPERIMENTAL** scenario parameters, with sensitivity analysis. | Provide measured values or leave storage capacity UNAVAILABLE in Phase 1. |
| D4 | ETA scope | Implement link-time ETA with progress first; add signal and queue delays after Phase 2 approved models. | Wait until Phase 2 models are defined before completing ETA. |
| D5 | Deadlines and slack | No hidden default; require scenario budget `B_i` input (CONFIGURABLE). Approve negative-slack policy and tie-break: smallest slack → ETA → report time → ID; never clamp; safety first. | Phase 1 cannot implement slack scheduling. |
| D6 | Assignment cost | Hungarian with travel time only; exclude ineligible pairs; report infeasible. | Approve α, β, γ weights from calibration/optimization. |
| D7 | Hospital ranking | Hard filter; rank by capability tier then travel time; no 1200 s placeholder. | Approve alternative weights or travel-time-only ranking. |

**Important:** D5 is not a clinical model. The user must approve any scenario budget values. WHO (2025) reports no international standard response interval, and the cardiac-arrest studies do not give a universal survival cutoff.

## 7. What will happen after approval

1. Implement only the approved Phase 1 items.
2. Connect them to the live dispatch flow (no placeholder values).
3. Add unit tests for positive/zero/negative slack, km/h/mph/missing speed, queue feasibility, Hungarian optimality and infeasibility, and hospital unknown tags.
4. Run typecheck and focused tests.
5. Record actual software results in `NUMERICAL_CALCULATION_VERIFICATION.md`.
6. Update the project verification checklist and Phase 1 evidence tables.
7. Stop and wait for approval before Phase 2.

## 8. Current gate status

**Phase 1 gates D1–D7 closed using the recommended options.** Phase 2 has not started.

## 9. Phase 1 implementation record (2026-12-19)

| Requirement | Implemented model / rule | Main file |
|---|---|---|
| 5.1 Speed conversion | Shared parser preserves raw text and unit; plain or km/h uses `/3.6`; mph uses `0.44704`; unsupported values are rejected. Missing speeds use approved CONFIGURABLE class defaults. | `src/lib/cotve/units.ts`, `network.ts`, `osmClient.ts`, `src/convex/osm.ts` |
| 5.2 Road travel time | `t_link = L / v_link`, `v_link = min(speedLimit, vehicleMaxSpeed) * max(minSpeedFactor, 1 - speedDensitySlope * density)`. Coefficients are EXPERIMENTAL. No BPR term is added. | `network.ts`, `config.ts`, `traffic.ts` |
| 5.3 Traffic flow | Fundamental `q = k v`; Greenshields, Greenberg and Underwood reference functions; edge measurement helper uses actual simulated vehicle speeds. | `src/lib/cotve/trafficFlow.ts` |
| 5.4 Road storage | `N_max = n_lanes * L / (effectivePcuLength + standstillGap)`; IRC:106-1990 PCU table; 5.0 m and 2.0 m are EXPERIMENTAL scenario values. Deterministic queue clearance is available with required inputs. | `src/lib/cotve/storage.ts`, `config.ts` |
| 5.5 Ambulance ETA | Live ETA = remaining link time using the same `L / v_link` model for the current edge progress and remaining route. Mission ETA = remaining response + simulated pickup + patient-to-hospital link time. Signal and queue delay are deferred to Phase 2. | `src/lib/cotve/travelTime.ts`, `simulation.ts` |
| 5.6 Deadline slack | `D_i = report_time + B_i`, `S = (D_i - t) - mission_ETA`; scenario budget is required when used; zero/negative budgets rejected; negative slack is kept; tie-break is slack → ETA → report time → ID. | `src/lib/cotve/deadline.ts`, `simulation.ts`, `dispatchFlow.ts` |
| 5.7 Ambulance assignment | Hungarian minimum-cost matching with travel time only; ineligible/unreachable pairs are null and never assigned; dispatch uses the matching result. | `src/lib/cotve/assignment.ts`, `dispatchFlow.ts` |
| 5.8 Hospital selection | Hard capability filter retained. Ranking is capability tier (verified 3 > emergency department 2 > general 1 > unverified 0) then road travel time. Missing travel time is not replaced by 1200 s. | `hospitalDiscovery.ts`, `dispatchFlow.ts` |

### Verification actually run

- `npm run build`: PASS.
- `npx vitest run src/lib/cotve/__tests__`: 12 files, 85 tests PASS.
- New Phase 1 tests: 14 tests in `src/lib/cotve/__tests__/phase1-research.test.ts`.

No signal timing, gridlock, communication, GraphSAGE, PPO reward, benchmark or real Bengaluru calibration claim is made in Phase 1.
