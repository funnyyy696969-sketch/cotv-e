# Bengaluru Applicability Analysis

**Project:** CoTV-E  
**Phase:** Phase 1  
**Date:** 2026-12-18

## 1. Why foreign or homogeneous models need care

Bengaluru traffic is heterogeneous and often non-lane-based. Cars, two-wheelers, auto-rickshaws, buses, trucks and ambulances share road space. A model developed for lane-based homogeneous traffic in the United States or Europe cannot be called valid for Bengaluru without calibration and validation.

Sources checked:

- IRC:106-1990 (R12) gives mixed-traffic PCU values for Indian urban roads. It states that PCU depends on vehicle dimensions, speed and share of traffic.
- IRC SP:41-1994 (R13) covers mixed and heterogeneous conditions at at-grade intersections and gives `Capacity = (g × s)/c`.
- Indo-HCM 2018 (R14) includes signalized-intersection saturation flow and control delay methods, but the full manual was not openly available in this research pass.
- BTP Road Safety Report 2023 (B01) reports posted speed limits of 40–80 km/h in Bengaluru Metropolitan Region, depending on road and vehicle class, and observed average speeds of 62 km/h on expressways, 45 km/h on collector roads and 48 km/h on arterial roads.

## 2. Applicability of each Phase 1 model

| Model / parameter | Source context | Bengaluru applicability | Required action |
|---|---|---|---|
| Exact SI speed conversion | Universal | Applies directly | Implement shared parser; preserve raw tag |
| Current class speed defaults (motorway 97.2 km/h, trunk 79.2, primary 57.6, etc.) | No source | **Not established** | Treat as unapproved scenario inputs or replace with approved source/calibration. Do not call them Bengaluru values. |
| BPR function (`α = 0.15, β = 4`) | 1964 US traffic assignment | **Not established**. BPR uses volume/capacity; it was not calibrated for Bengaluru mixed traffic. | Do not use silently. Run applicability analysis and calibration, or keep only as a documented baseline. |
| Greenshields linear model | 1934 US study; homogeneous lane traffic | **Not directly established** for non-lane-based mixed traffic | Use only after PCU conversion and calibration, or use as a theoretical reference. |
| Greenberg / Underwood models | Homogeneous traffic literature | **Not directly established** | Same as Greenshields. Original equations were not verified from original text in this pass. |
| LWR / CTM | General kinematic-wave / cell models | Conceptually applicable to queues and spillback, but cell size, fundamental diagram and parameters need calibration | Phase 2; calibrate before using for control decisions. |
| Webster cycle formula | 1958 UK signal research; shown in FHWA manual | **Not directly established** for Bengaluru mixed traffic; old IRC:93 values are generic | Phase 2; compare with IRC:93 and Indo-HCM; do not adopt 9/3/1.2 s as validated. |
| IRC:93 saturation flow `525 × width` | 1985 Indian standard; old generic value | **Limited**. Indian source, but old and not site-specific. | Use only as a documented reference or baseline until local survey/calibration exists. |
| IRC:106 PCU table | 1990 Indian mid-block values | **Limited**. Indian source, but old; bus and truck combined; not for intersections. | If used, choose the 5% or ≥10% column from measured/simulated composition and document the limitation. |
| Fluid queue clearance `T_clear` | Derived from conservation; TRB SR165 derivation | Applicable only if `Q`, `λ`, `μ`, `t_startup` are measured or approved and constant-rate assumptions hold | Do not use arbitrary values. Add variable-demand and spillback checks in Phase 2. |
| Emergency deadline budgets | No universal clinical deadline (WHO 2025; R25–R26) | **Not available** as clinically validated Bengaluru thresholds | Use approved CONFIGURABLE scenario budgets and label them as simulated, not clinical. |
| Hospital selection weights | No source | **Not established** | Use hard clinical compatibility filter + approved ranking rule. Do not fabricate capacity, beds or ED availability. |
| Ambulance travel-time empirical models (R20, R21) | Calgary / location studies | **Not directly transferable** | Could be a methodological reference after Phase 3 data collection; not a Bengaluru parameter source. |

## 3. Real-data availability checked

| Data | Verified source | Status | Use in Phase 1 |
|---|---|---|---|
| Yearly city accident totals | BTP accident statistics page (B02) | Official aggregate available | Context only; not geocoded incidents |
| Station-wise accident/fatality CSV | OpenCity 2018–2023 (B03) | Public files verified; not confirmed complete geocoded database | Phase 3 exploratory analysis |
| Road network / road width | OpenCity KML and road-width map (B08) | Public resources exist; not live speed/flow | May supplement OSM in Phase 3 |
| Hospital directory | National Health Portal catalog (B06); Karnataka KPME PDF (B07) | Exist; clean current geocoded Bengaluru feed not verified | Must not fabricate capacity or emergency status |
| Link-level historical speed / flow | BTP congestion map and DULT ATIMS pages (B04, B09) | Public descriptions verified; open downloadable link-level history not verified | **Gap** for calibration |
| Ambulance dispatch / arrival feed | BTP ambulance priority page (B04); Karnataka 108 evaluation (B05) | Programme/historical report only; no open incident-level feed verified | **Gap** for Bengaluru ETA calibration |

## 4. Conclusions for Phase 1

1. Only the exact unit conversion is directly universal.
2. No Phase 1 numerical model can yet be called Bengaluru-calibrated.
3. Current code constants must be labelled as simulation settings or replaced with approved data.
4. Any clinical deadline or hospital capacity figure must not be invented.
5. Phase 1 can implement the traceable calculation structure now, but model parameters require the approvals listed in `PHASE_1_RESEARCH_REPORT.md`.

## 5. Phase 2–6 applicability update (2026-12-19)

| Area | Applicability to Bengaluru | Current status |
|---|---|---|
| Webster / IRC:93 timing | Generic Indian guidance, not Bengaluru-calibrated | Reference functions added; live settings remain scenario inputs |
| Downstream PCU storage | IRC:106 PCU values plus experimental length/gap | Used for spillback and Phantom Green prevention; sensitivity analysis pending |
| Conflict resolution | EDF/LLF plus intersection safety, proposed for CoTV-E | Unit-tested; not claimed as a published combined model |
| V2I communication | No measured Bengaluru infrastructure values | Scenario model only; values CONFIGURABLE |
| DBSCAN / KDE | Generic metric spatial methods | Explicit parameters required; no arbitrary epsilon/bandwidth |
| GraphSAGE / GRU | Method applicable; no verified Bengaluru sequence data connected | Equations implemented; no trained-predictor claim |
| PPO | Existing browser quick-train is demonstration scale | Reward centralized and labelled EXPERIMENTAL |
| Benchmarks | RESCO/RMTC/METR-LA/PEMS-BAY are not Bengaluru data and are not connected | Marked UNAVAILABLE; no results reported |
