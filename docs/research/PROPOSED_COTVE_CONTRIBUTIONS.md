# Proposed CoTV-E Contributions

**Project:** CoTV-E  
**Phase:** Phase 1  
**Date:** 2026-12-18  
**Status:** Proposals only. None of these is implemented or experimentally validated yet.

## 1. Rule for attribution

Items in this file are **proposed or adapted CoTV-E contributions**. They must not be attributed to a published paper unless the paper actually contains them.

| ID | Item | Published basis | CoTV-E adaptation | Status | Evidence needed |
|---|---|---|---|---|---|
| C01 | Deadline-budget slack for emergency routing | LLF slack `L = D − t − C_rem` (Mok 1983); EDF (Liu & Layland 1973) | Use `S_i = (D_i − t) − ETA_i` where `D_i = report_time + B_i`; `B_i` is an approved scenario budget, not a clinical survival deadline. Apply smallest-slack priority with safety constraints. | PROPOSED | Approved scenario budgets; simulation experiments; report deadline violation rate |
| C02 | Traffic-state-aware ETA with separated delay terms | Kinematic relation and queue conservation; Webster/HCM for signal delay | Compute link travel time from current traffic state; add signal delay and queue delay only when each is measured or modelled without double-counting; separate response ETA and mission ETA. | PROPOSED | Link-speed model approval; signal and queue parameters; predicted-vs-actual ETA evaluation |
| C03 | Fluid-queue feasibility check for emergency green | Queue conservation; TRB SR165; LWR/CTM literature | Compute downstream `T_clear = t_startup + Q/(μ−λ)` with `μ > λ` check; compare with ambulance ETA; refuse or defer green if clearance is infeasible. | PROPOSED (Phase 2) | Measured/approved `Q`, `λ`, `μ`, `t_startup`, storage; validation against simulated clearance time |
| C04 | Phantom Green Light prevention metric | No claim that the term is from existing literature at this stage; terminology search is a Phase 2 task | Define a CoTV-E operational metric for a green phase that cannot discharge because downstream storage is unavailable; detect and log it. | PROPOSED (Phase 2) | Terminology check; threshold approval; reproducible experiment |
| C05 | Multi-criterion hospital and ambulance assignment | Hungarian assignment (Kuhn 1955); Drabecki et al. 2023 multi-criteria MILP | Hard eligibility filter. Use Hungarian assignment for available units. Recommended baseline cost: travel time only. Optional multi-criterion cost requires approved weights. | PROPOSED (Phase 1) | Weight approval or sensitivity analysis; tests for infeasible matching |
| C06 | Hospital ranking with declared-capability tiers | Drabecki et al. 2023 uses ED specialty and ETA; OSM capability tags are incomplete | Do not use an unverified weighted score. Rank by declared-capability tier (verified specialty, confirmed ED, unverified general fallback) and then by road travel time. Mark unverified capability clearly. | PROPOSED (Phase 1) | Approval of ranking rule; no fabricated capacity/ED data |
| C07 | Composition-aware road storage and PCU accounting | IRC:106-1990 PCU table; IRC:93-1985 saturation flow | Replace equal-size point vehicles with PCU-based density and storage. Bus/truck and two-wheeler space must not be treated as one car. | PROPOSED (Phase 1/2) | Approved PCU table; effective PCU length and standstill gap; calibration or sensitivity analysis |

## 2. What is not claimed

- The current simulation is not a validated Bengaluru traffic model.
- The current keyword criticality rule is not a clinical diagnosis.
- The current hospital score is not a published model.
- No current result demonstrates that PPO, GraphSAGE or any CoTV-E component outperforms a baseline.
- Phantom Green Light is not claimed as an established research term until the Phase 2 literature search is complete.

## 3. Publication-quality reporting requirement

For any proposed contribution that is later implemented, report:

1. Exact formulation.
2. Difference from the original published formulation.
3. Parameter sources.
4. Simulation and data conditions.
5. Baseline comparison.
6. Multiple seeds.
7. Sensitivity analysis.
8. Negative results and limitations.
