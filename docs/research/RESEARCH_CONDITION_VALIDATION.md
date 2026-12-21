# Research Condition Validation

**Project:** CoTV-E  
**Phase:** Phase 1 (with cross-phase conditions clearly marked)  
**Date:** 2026-12-18 (research); 2026-12-19 (Phase 1 implementation)  
**Status:** Phase 1 conditions implemented and tested. Phase 2 and later conditions remain not implemented.

## 1. Condition table

| ID | Condition | Mathematical condition | Scientific justification | Parameter source | True behaviour | False behaviour | Boundary behaviour | Failure handling | Implementation location | Test status |
|---|---|---|---|---|---|---|---|---|---|---|
| C01 | Speed unit is plain number or km/h | no `mph` unit; OSM default km/h | OSM tagging R16; exact SI conversion | DERIVED | Should convert by `/3.6` | mph uses `*0.44704` | Empty/missing string → null | Current code returns number unchanged as m/s | `osmClient.ts:97-110` | **INCORRECT**; arithmetic check N01/N02 |
| C02 | Missing or invalid maxspeed | no numeric match | Do not invent a speed value | UNAVAILABLE fallback | Should use approved road-class default or report missing | Should not silently invent | null when no digits | Current code falls back to `SPEED_DEFAULTS` or 10 m/s | `network.ts:66` | **PARTIAL**; fallback unverified |
| C03 | Route exists | connected directed path | Graph routing | Graph data | Route returned | No route → error, no straight-line substitute | Start == goal → zero-length route | Exceptions in `planRouteShortest` are caught where used | `baselines.ts`, `routeManager.ts` | Existing tests pass (prior audit) |
| C04 | No compatible hospital | `eligible.length == 0` | Do not fabricate capability | OSM tags | Fallback to general hospitals only if no verified compatible; mark `capabilityVerified=false` | If none, error | Clinics never promoted | Error with explanation | `dispatchFlow.ts:238-269` | Existing code; verify later |
| C05 | No available ambulance | `availableUnits.length == 0` | Do not assign an unavailable unit | Fleet state | Error: no available ambulance | Not dispatched | Hospital with zero units cannot dispatch | Error | `dispatchFlow.ts:333-345` | Existing code |
| C06 | Hospital travel time unavailable | `roadTravelTime == null` | Do not rank with a fake time | UNAVAILABLE | Current code substitutes 1200 s | Prompts note but still scores | Null becomes -1 in output | Placeholder is silent in score | `hospitalDiscovery.ts:238-249` | **INCORRECT / needs approval** |
| C07 | Specialist capability unknown | no specialty tags | Unknown must not be called verified or incorrectly penalised | OSM tags | Current code sets `specialtyMatch = 0` | Note says "neutral" | No specialty tags | Result total is lowered | `hospitalDiscovery.ts:223-229` | **INCORRECT semantics**; numeric check N10 |
| C08 | Deadline budget `B_i` valid | `B_i > 0` | Scenario input, not clinical | CONFIGURABLE; currently UNAVAILABLE | Should set `D_i = report_time + B_i` | Invalid/zero → reject configuration | `B_i = 0` is immediate deadline; not approved | Not implemented | None | **NO** |
| C09 | Positive slack | `S_i > 0` | LLF/EDF scheduling R18–R19 | ETA + deadline | Smallest positive slack gets highest urgency in tie-break | Not applicable | — | Not implemented | None | **NO** |
| C10 | Zero slack | `S_i = 0` | Boundary of LLF | ETA + deadline | Flag at deadline boundary; keep safety constraints | — | Tie with another zero-slack emergency must use approved tie-break | Not implemented | None | **NO** |
| C11 | Negative slack | `S_i < 0` | LLF; negative slack is a real state | ETA + deadline | Do not clamp; report violation; schedule by smallest slack while preserving safety | Not applicable | Magnitude shows lateness | Not implemented | None | **NO**; policy approval needed |
| C12 | Feasible queue clearance | `μ > λ` and `Q > 0` | Conservation; finite net discharge | λ, μ, t_startup missing | `T_clear = t_startup + Q/(μ-λ)` | Not applicable | Very small `μ-λ` gives large finite time | Not implemented | None (Phase 2) | **NO** |
| C13 | Equal arrival and discharge | `μ = λ` and `Q > 0` | Net rate zero | λ, μ | Queue cannot be cleared under constant rates | If `Q = 0`, no queue to clear | Division by zero must be guarded | Not implemented | None (Phase 2) | **NO** |
| C14 | Arrival exceeds discharge | `μ < λ` | Net rate negative | λ, μ | Queue grows; clearance infeasible | — | No finite clearance | Not implemented | None (Phase 2) | **NO** |
| C15 | No queue | `Q = 0` | No clearance needed | Q | Do not report a positive clearance time without stating convention | — | Startup lost time alone is not queue clearance | Not implemented | None (Phase 2) | **NO** |
| C16 | Insufficient downstream capacity | available storage < required | Do not grant green into blocked exit | storage parameters missing | Refuse or defer green; log reason | No preemption when unsafe | Exact equality requires approved rule | Not implemented | None (Phase 2) | **NO** |
| C17 | Conflicting ambulance movements | two urgent axes conflict | Intersection safety; conflict matrix | Phase 2 | One axis served; other waits or gets scheduled later with bound | Compatible movements may be served together | Starvation guard needed | Current code holds first axis; second can wait indefinitely | `signals.ts:122,168-180` | Prior probe reproduced deadlock 20 s |
| C18 | Emergency signal eligibility | critical and approaching on route | Current policy | criticality + 170 m | Current code triggers only critical within 170 m | Non-critical gets normal cycle | 170 m is unverified setting | Edge at 170 m | `simulation.ts:500-525`; `signals.ts` | Prior tests; parameter unverified |
| C19 | Phantom Green Light | green but downstream cannot accept vehicle | Proposed CoTV-E metric; Phase 2 | downstream queue model | Should detect and prevent ineffective green | No event if exit is clear | Exact occupancy boundary needs approved threshold | Not implemented | None (Phase 2) | **NO** |
| C20 | Secondary gridlock | spillback/blocked intersection | Queue propagation; Phase 2 | queue/storage model | Detect and prevent spread | — | — | Not implemented | None (Phase 2) | **NO** |
| C21 | Invalid route selection | path disconnected, blocked edge, or banned turn | Routing correctness | Graph | Route rejected | Fallback or error | Start == goal allowed | `validatePath` throws/returns false | `routeManager.ts:146-160` | Existing tests |
| C22 | Missing model prediction | GraphSAGE/PPO output absent | Do not present fake prediction | Phase 4 | Fallback or explicit unavailable state | — | — | Not implemented as model fallback policy | None (Phase 4) | **NO** |
| C23 | Unavailable ambulance selected | `unit.available == false` | Do not double-assign | Fleet state | Dispatch refused | — | — | Error message | `simulation.ts:342-345` | Existing code |
| C24 | Unreachable hospital | no directed path | Do not use straight-line | Graph | Excluded reason or error | — | — | Error | `dispatchFlow.ts:289-383` | Existing code |
| C25 | Communication failure | packet loss/latency/timeout | Phase 2 V2I research | Phase 2 | Stale data should be flagged and safe fallback used | Fresh data used | Timeout boundary needs approved value | Not implemented | None (Phase 2) | **NO** |
| C26 | Assignment infeasible | fewer eligible units than incidents, or no eligible pair | Hungarian feasibility | Fleet + eligibility | Report infeasible or leave some unassigned explicitly | No double assignment | Rectangular matrix handled with dummy rows/cols | Not implemented | None (Phase 1 proposal) | **NO** |

## 2. Minimum Phase 1 conditions that must be tested after implementation

1. Plain km/h, explicit km/h, mph, missing maxspeed, and malformed maxspeed.
2. Positive, zero, and negative slack.
3. Missing travel time must not be replaced by a hidden constant.
4. Unknown specialty must behave exactly as documented (neutral or explicitly penalised).
5. Zero/negative deadline budget must be rejected at configuration time.
6. Hungarian must never assign an unavailable or ineligible unit.
7. ETA must not decrease when the ambulance is stopped at a red signal unless the remaining route or the specified model changes.

## 4. Phase 1 implementation update (2026-12-19)

| Condition IDs | Implemented behaviour | Test / file |
|---|---|---|
| C01, C02 | Shared parser converts km/h and mph exactly; preserves raw text/unit; rejects unsupported; missing speed uses approved CONFIGURABLE class default and labels source. | `units.ts`, `network.ts`, `phase1-research.test.ts` |
| C06, C07 | Missing road travel time is not replaced by 1200 s. Unknown specialty is neutral (0.5), and ranking uses capability tier then road time. | `hospitalDiscovery.ts`, `phase1-research.test.ts` |
| C08–C11 | `B_i > 0` is required when supplied; zero/negative rejected; slack is positive, zero or negative without clamping; tie-break is slack → ETA → report time → ID. | `deadline.ts`, `simulation.ts`, `phase1-research.test.ts` |
| C12–C15 | Queue clearance returns `cleared`, `no-queue`, `infeasible-equal-rates` or `infeasible-arrival-exceeds-discharge`; startup lost time is a required input. | `storage.ts`, `phase1-research.test.ts` |
| C26 | Hungarian matching returns feasible minimum cost or explicit infeasibility; null pairs are never assigned; rows > columns is infeasible. | `assignment.ts`, `phase1-research.test.ts` |
| ETA stopped-at-red rule | Live ETA uses remaining link time, not `max(speed, 6)`; remaining time stays tied to remaining route/density. | `travelTime.ts`, `simulation.ts` |

**Still open (Phase 2+):** C16–C20 (downstream capacity, gridlock, Phantom Green Light), C22, C25, and communication/signal conditions. Phase 1 did not change signal timing or priority safety.

## 5. Phase 2–6 implementation update (2026-12-19)

| Condition ID | Implemented behaviour | Status |
|---|---|---|
| C16 Insufficient downstream capacity | `downstreamGreenFeasible` uses lane-storage PCU occupancy and requires at least one PCU free. Signal refuses priority and counts a prevented Phantom Green Light. | Implemented and unit-tested |
| C17 Conflicting ambulance movements | `resolveConflicts` grants one axis per node, choosing least slack then ETA, and defers unsafe or conflicting requests. The live controller now sends all critical units' requests through this resolver before signal update. | Implemented, live-wired and tested |
| C18 Emergency signal eligibility | Existing critical-only policy retained; downstream safety check runs before granting priority. | Partially updated; 170 m and signal timings remain unverified scenario settings |
| C19 Phantom Green Light | Proposed CoTV-E metric; detection uses downstream free PCU < 1 and is logged. | Implemented and tested |
| C20 Secondary gridlock | `edgeOccupancy` flags spillback when occupied PCU >= lane storage capacity; downstream spillback blocks new green. | Implemented as function and hooked to approach check |
| C22 Missing model prediction | Existing honest fallback/labels retained; GraphSAGE/GRU are not claimed as trained predictors. | Partially open |
| C25 Communication failure | Scenario latency, packet loss and stale message model added. | Model layer implemented; not a network transport |

## 6. Safety rule

Urgency, negative slack and emergency priority must never override physical safety constraints. This rule is adopted from the master specification and Phase 2 intersection-safety requirements.
