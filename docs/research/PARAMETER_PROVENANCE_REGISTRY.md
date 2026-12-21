# Parameter Provenance Registry

**Project:** CoTV-E  
**Phase:** Phase 1  
**Last verified:** 2026-12-18  
**Machine-readable copy:** `docs/research/parameter_registry.json`

This registry lists Phase 1 parameters. It distinguishes published values, derived values, existing unverified settings and missing values. `UNAVAILABLE` means no reliable source is recorded; it does not mean the value is absent from the code.

## 1. Published and derived reference values

| ID | Parameter | Symbol | Value | Unit | Evidence | Source / reference | Bengaluru applicability |
|---|---|---|---|---:|---|---|---|
| P01 | km/h to m/s factor | — | 1/3.6 = 0.277777... | (m/s)/(km/h) | DERIVED | Exact SI relation: 1000 m / 3600 s | Universal |
| P02 | mph to m/s factor | — | 0.44704 | (m/s)/mph | DERIVED | Exact mile definition (1 mile = 1609.344 m; 1 h = 3600 s) | Universal |
| P03 | OSM maxspeed default unit | — | km/h | text convention | PUBLISHED | OSM Wiki Key:maxspeed (R16) | Applies to OSM data |
| P04 | BPR coefficient alpha | α | 0.15 | dimensionless | PUBLISHED | BPR 1964, p. V-20 (R01) | US 1964 assignment; not Bengaluru-calibrated |
| P05 | BPR exponent beta | β | 4 | dimensionless | PUBLISHED | BPR 1964, p. V-20 (R01) | US 1964 assignment; not Bengaluru-calibrated |
| P06 | BPR base-time factor | — | 0.87 | dimensionless | PUBLISHED | BPR 1964 p. V-20: T0 = 0.87 × travel time at practical capacity (R01) | US 1964; not Bengaluru-calibrated |
| P07 | IRC:93 maximum preferred cycle | C_max | 120 | s | PUBLISHED | IRC:93-1985 §22 (R11) | Indian guidance; old standard |
| P08 | IRC:93 amber range | — | 2 to 5 | s | PUBLISHED | IRC:93-1985 controller specification (R11) | Indian guidance; not a site setting |
| P09 | IRC:93 saturation flow | s | 525 × approach width | PCU/h | PUBLISHED | IRC:93-1985 Appendix 3, widths 5.5–18 m (R11) | Indian generic; not Bengaluru measured |
| P10 | IRC:93 narrow-width saturation values | s | 1850, 1890, 1950, 2250, 2550, 2990 | PCU/h | PUBLISHED | IRC:93-1985 Appendix 3 for widths 3, 3.5, 4, 4.5, 5, 5.5 m (R11) | Indian generic; old |
| P11 | IRC:106 PCU two-wheeler | — | 0.5 (5% mix) / 0.75 (≥10%) | PCU/veh | PUBLISHED | IRC:106-1990 Table 1 (R12) | Mid-block urban roads; old; not Bengaluru measured |
| P12 | IRC:106 PCU car | — | 1.0 / 1.0 | PCU/veh | PUBLISHED | IRC:106-1990 Table 1 (R12) | Same limitation |
| P13 | IRC:106 PCU auto-rickshaw | — | 1.2 / 2.0 | PCU/veh | PUBLISHED | IRC:106-1990 Table 1 (R12) | Same limitation |
| P14 | IRC:106 PCU LCV | — | 1.4 / 2.0 | PCU/veh | PUBLISHED | IRC:106-1990 Table 1 (R12) | Same limitation |
| P15 | IRC:106 PCU truck or bus | — | 2.2 / 3.7 | PCU/veh | PUBLISHED | IRC:106-1990 Table 1 (R12); bus/truck combined | Same limitation |
| P16 | MoRTH municipal speed limit for M1 | — | 70 | km/h | PUBLISHED | MoRTH S.O. 1522(E), 2018 (R15) | National maximum; local lower limits may apply |
| P17 | WHO response interval | — | no international standard | — | PUBLISHED | WHO 2025 (R24) | Local metrics required; not a deadline value |

## 2. Existing implementation constants with no recorded evidence

These values are in the code. They are marked `UNAVAILABLE` because no source, calibration or approved scenario input is recorded.

| ID | Parameter | Value | Unit | Evidence | Implementation location | Finding |
|---|---|---:|---|---|---|---|
| P20 | Class default speed: motorway | 27 | m/s (97.2 km/h) | UNAVAILABLE | `network.ts:46-49`; duplicate `config.ts:28-39` | Existing simulation default; not validated for Bengaluru urban roads |
| P21 | Class default speed: trunk | 22 | m/s (79.2 km/h) | UNAVAILABLE | same | same |
| P22 | Class default speed: primary | 16 | m/s (57.6 km/h) | UNAVAILABLE | same | same |
| P23 | Class default speed: secondary | 13 | m/s (46.8 km/h) | UNAVAILABLE | same | same |
| P24 | Class default speed: tertiary | 11 | m/s (39.6 km/h) | UNAVAILABLE | same | same |
| P25 | Class default speed: residential | 8 | m/s (28.8 km/h) | UNAVAILABLE | same | same |
| P26 | Class default speed: unclassified | 8 | m/s (28.8 km/h) | UNAVAILABLE | same | same |
| P27 | Class default speed: living_street | 6 | m/s (21.6 km/h) | UNAVAILABLE | same | same |
| P28 | Class default speed: service | 5 | m/s (18 km/h) | UNAVAILABLE | same | same |
| P29 | Unknown class fallback speed | 10 | m/s (36 km/h) | UNAVAILABLE | `network.ts:66` | Existing fallback |
| P30 | Link travel-time coefficient | 2 | dimensionless | UNAVAILABLE | `network.ts:313-315` | `edgeTravelTime = baseTravelTime * (1 + 2 * density)`; not BPR |
| P31 | Density per vehicle | 0.14 | 1/vehicle | UNAVAILABLE | `config.ts:194`; `traffic.ts:129` | Existing simulation setting |
| P32 | Maximum density | 0.95 | dimensionless | UNAVAILABLE | `traffic.ts:131` | Existing simulation setting |
| P33 | Speed-density slope | 0.85 | dimensionless | UNAVAILABLE | `traffic.ts:147` | Existing simulation setting |
| P34 | Minimum speed factor | 0.18 | dimensionless | UNAVAILABLE | `config.ts:196`; `traffic.ts:147` | Existing simulation setting |
| P35 | Ambient vehicle maximum speed | 11 | m/s | UNAVAILABLE | `config.ts:193` | Existing simulation setting |
| P36 | Ambient vehicle count cap | 4000 | vehicles | UNAVAILABLE | `config.ts` `vehicleCount`; `traffic.ts` `defaultVehicleCount` | Simulation setting; fleet = min(cap, max(44, 0.5·edges + 3·max(0, edges−500))) |
| P37 | Minimum car-following gap | 7 | m | UNAVAILABLE | `config.ts` `minGapM`; `traffic.ts` `targetSpeed` | Same gap for all vehicle classes; enforced by kinematic braking P81 |
| P38 | Ambulance speed factor | 1.15 | dimensionless | UNAVAILABLE | `config.ts:198`; `simulation.ts:572` | Existing simulation setting |
| P39 | Ambulance maximum speed | 16 | m/s | UNAVAILABLE | `config.ts:199` | Existing simulation setting |
| P40 | Live ETA minimum speed | 6 | m/s | UNAVAILABLE | `simulation.ts:882` | `v = max(a.speed, 6)` |
| P41 | Hospital travel score denominator | 1800 | s | UNAVAILABLE | `hospitalDiscovery.ts:239` | No source |
| P42 | Hospital unknown-travel substitute | 1200 | s | UNAVAILABLE | `hospitalDiscovery.ts:238` | Placeholder substituted when travel time is null |
| P43 | Hospital score weight: travel | 0.4 | dimensionless | UNAVAILABLE | `hospitalDiscovery.ts:241` | No source |
| P44 | Hospital score weight: specialty | 0.3 | dimensionless | UNAVAILABLE | `hospitalDiscovery.ts:241` | No source |
| P45 | Hospital score weight: emergency tag | 0.2 | dimensionless | UNAVAILABLE | `hospitalDiscovery.ts:241` | No source |
| P46 | Hospital score weight: completeness | 0.1 | dimensionless | UNAVAILABLE | `hospitalDiscovery.ts:241` | No source |
| P47 | Emergency-unknown bonus | 0.4 | dimensionless | UNAVAILABLE | `hospitalDiscovery.ts:236` | No source |
| P48 | Critical pickup duration | 8 | s | UNAVAILABLE | `config.ts:146`; `simulation.ts:709-710` | Simulated pickup, not clinical |
| P49 | Non-critical pickup duration | 14 | s | UNAVAILABLE | `config.ts:147`; `simulation.ts:709-710` | Simulated pickup, not clinical |
| P50 | Signal green duration | 9 | s | UNAVAILABLE | `config.ts:204` | Phase 2; no source |
| P51 | Signal yellow duration | 3 | s | UNAVAILABLE | `config.ts:205` | Phase 2; no source |
| P52 | Signal all-red duration | 1.2 | s | UNAVAILABLE | `config.ts:206` | Phase 2; no source |
| P53 | Priority approach distance | 170 | m | UNAVAILABLE | `config.ts:208`; `simulation.ts:528-544` | Phase 2; no source |
| P54 | Earth radius (geo.ts) | 6371000 | m | UNAVAILABLE | `geo.ts:3` | No source recorded; differs from `simulation.ts` constant |
| P55 | Earth radius (simulation.ts helper) | 6371008.8 | m | UNAVAILABLE | `simulation.ts:1085` | No source recorded; differs from `geo.ts` |
| P56 | Haversine edge-snap limit | 150 | m | UNAVAILABLE | `config.ts:17` | Scenario setting |
| P57 | Hospital road-access snap limit | 600 | m | UNAVAILABLE | `dispatchFlow.ts` (`maxSnapM * 4`) | Scenario setting; service roads resolve to the public-road gate; private service roads are not through-routes; no synthetic connector |
| P58 | Network radius | 1000 | m | UNAVAILABLE | `config.ts:14` | Scenario setting |
| P59 | Hospital search radius | 1400 | m | UNAVAILABLE | `config.ts:41` | Scenario setting |
| P60 | Recalculation interval | 8 | s | UNAVAILABLE | `config.ts:46` | Simulation setting |
| P61 | Recalculation improvement ratio | 1.2 | dimensionless | UNAVAILABLE | `config.ts:45` | Simulation setting |
| P62 | PPO training wall budget | 3000 | ms | UNAVAILABLE | `config.ts:51` | Phase 4 |
| P63 | Simulation seed | 42 | integer | CONFIGURABLE | `config.ts:54` | Reproducibility setting; no scientific claim |

## 2A. Phase 1 implementation decisions (2026-12-19)

| ID | Parameter / decision | Implemented value or rule | Evidence | Implementation |
|---|---|---|---|---|
| P20–P29 | Missing OSM maxspeed defaults | Existing road-class values retained | **CONFIGURABLE** (approved scenario input, not measured) | `network.ts` `makeEdge`, `config.ts` `defaultSpeeds` |
| P30 | Old density travel-time coefficient `2` | Removed from active travel-time model | **UNAVAILABLE**, not used | `network.ts` now uses `t = L / v_link` |
| P31–P35 | Simulation density, speed floor, ambient max speed | Existing values used in `v_link` model | **EXPERIMENTAL** | `network.ts` `linkSpeedMps`, `traffic.ts` |
| P41–P47 | Hospital weights, 1200 s substitute, 1800 s denominator | Removed from ranking | Not used | `hospitalDiscovery.ts` now uses capability tier then road travel time |
| P64 | Effective PCU length | 5.0 m | **EXPERIMENTAL** scenario value | `config.ts` `phase1Scenario`, `storage.ts` |
| P65 | Standstill gap | 2.0 m | **EXPERIMENTAL** scenario value | `config.ts` `phase1Scenario`, `storage.ts` |
| P66 | Default lanes when OSM lanes missing | 1 lane | **CONFIGURABLE** scenario value | `config.ts` `phase1Scenario`, `storage.ts` |
| P67 | Speed-density slope | 0.85 | **EXPERIMENTAL** | `config.ts` `trafficSettings`, `network.ts`, `traffic.ts` |
| M07 | Scenario deadline budgets `B_i` | No default; caller supplies positive `scenarioBudgetS` | **CONFIGURABLE** when supplied | `deadline.ts`, `simulation.ts`, `dispatchFlow.ts` |
| M09 | Assignment cost | Travel time only | Approved Phase 1 rule | `assignment.ts`, `dispatchFlow.ts` |
| M10 | Hospital ranking | Capability tier then road travel time | Approved Phase 1 rule | `hospitalDiscovery.ts` |
| — | IRC:106-1990 PCU values | 0.5/0.75; 1.0/1.0; 1.2/2.0; 2.2/3.7 by composition | **PUBLISHED** with geographic limitation | `storage.ts` |

## 2B. Phase 2–6 parameters (2026-12-19)

| ID | Parameter | Value | Unit | Evidence | Implementation / note |
|---|---|---:|---|---|---|
| P68 | Signal green duration | 9 | s | **CONFIGURABLE** | `config.ts`; unvalidated simulation setting |
| P69 | Signal yellow duration | 3 | s | **CONFIGURABLE** | Inside IRC:93 2–5 s range but not site-calibrated |
| P70 | Signal all-red duration | 1.2 | s | **CONFIGURABLE** | Unvalidated simulation setting |
| P71 | Priority approach distance | 170 | m | **CONFIGURABLE** | Existing simulation setting |
| P72 | V2I scenario latency | 120 | ms | **CONFIGURABLE** | `communication.ts`; not measured Bengaluru V2I |
| P73 | V2I scenario packet loss | 0.02 | probability | **CONFIGURABLE** | `communication.ts` |
| P74 | V2I scenario update interval | 1000 | ms | **CONFIGURABLE** | `communication.ts` |
| P75 | V2I stale threshold | 3000 | ms | **CONFIGURABLE** | `communication.ts` |
| P76 | PPO discount gamma | 0.95 | dimensionless | **EXPERIMENTAL** | `reward.ts`; proposed CoTV-E setting |
| P77 | PPO time normalizer | 120 | s | **EXPERIMENTAL** | `reward.ts` |
| P78 | PPO reward weights | progress 1; time 0.02; density 0.05; revisit 0.2; goal 10; failure -5 | mixed | **EXPERIMENTAL** | `reward.ts`; proposed, sensitivity analysis pending |
| P79 | Phantom Green required free space | 1 | PCU | **DERIVED** | Minimum space for the emergency vehicle from the storage model |
| P80 | Ambient vehicle acceleration | 4 | m/s² | **EXPERIMENTAL** | `config.ts` `trafficSettings.accelerateMps2`; existing constant made explicit |
| P81 | Ambient vehicle braking deceleration | 8 | m/s² | **EXPERIMENTAL** | `config.ts` `trafficSettings.brakeDecelMps2`; also sets gap rule `v ≤ √(2·a·(gap − minGapM))` |
| P82 | Signal stop-line hold-back distance | 1.2 | m | **EXPERIMENTAL** | `config.ts` `trafficSettings.signalHoldBackM`; ambient vehicles stop at `length − 1.2` on red/yellow |

## 2C. Ambient traffic rule audit (2026-12-19)

Rules enforced by `traffic.ts` and checked by `simulation.test.ts` (red signals, closed/private roads, illegal U-turns) and by `trafficReport()` in the traffic screen:

- Red/yellow/all-red: a vehicle before the stop line brakes with `v ≤ √(2·a·distance_to_stop_line)` and is held at the stop line. A vehicle already past the stop line clears the junction.
- Closed (accident) edges and `privateAccess` edges are never used for spawning or for junction turns.
- Immediate U-turns are avoided at junctions when another legal exit exists; dead-end turnarounds remain allowed.
- A vehicle only enters the next edge when no vehicle is within `minGapM` of that edge's start (no overlap, queue spillback held at the junction).
- OSM `no_*` turn restrictions are checked with `isTurnAllowed`.
- None of these are calibrated traffic models; all are simplified simulation rules.

## 3. Required but currently missing parameters

| ID | Parameter | Needed for | Evidence | Status |
|---|---|---|---|---|
| M01 | Effective vehicle length / PCU length for each class | Road storage capacity | UNAVAILABLE | Required before M8 can be implemented |
| M02 | Standstill gap for mixed traffic | Road storage capacity | UNAVAILABLE | Required before M8 can be implemented |
| M03 | Lane capacity / saturation flow for each Bengaluru approach | Travel time, queue clearance | UNAVAILABLE (generic IRC:93 value exists, not calibrated) | Need approval or calibration |
| M04 | Arrival rate λ per approach | Queue clearance, ETA | UNAVAILABLE | Must be measured in simulation or approved |
| M05 | Discharge rate μ per approach | Queue clearance, ETA | UNAVAILABLE | Must be measured or derived from approved saturation flow |
| M06 | Startup lost time t_startup | Queue clearance | UNAVAILABLE | Need source or approved value |
| M07 | Scenario deadline budgets B_i by emergency category | Slack scheduling | UNAVAILABLE | Must be CONFIGURABLE and approved; not clinical |
| M08 | Negative-slack policy and tie-break rule | Slack scheduling | UNAVAILABLE | Needs approval |
| M09 | Assignment weights α, β, γ or a decision to use travel time only | Hungarian assignment | UNAVAILABLE | Needs approval or sensitivity analysis |
| M10 | Hospital selection weights or rule | Hospital ranking | UNAVAILABLE | Needs approval or source |
| M11 | Signal delay model / signal timing parameters | ETA and Phase 2 | UNAVAILABLE | Phase 2 dependency; do not invent |
| M12 | Communication latency / loss values | Phase 2 | UNAVAILABLE | Phase 2; not selected |
| M13 | Clinical survival deadlines | Survival-aware prioritisation | UNAVAILABLE | No universal clinical deadline exists; use approved scenario budgets and say so |
