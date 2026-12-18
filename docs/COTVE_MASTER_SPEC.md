# CoTV-E — COMPLETE TECHNICAL MASTER DEVELOPMENT PROMPT

## Bengaluru Emergency Traffic Management Digital Twin

### Full Project Architecture, Algorithms, Mathematical Models, Datasets, AI, Simulation, Database and Visualization

Act as a principal software architect, AI researcher, traffic simulation engineer, GIS engineer, reinforcement-learning specialist, data scientist and full-stack development engineer.

Develop my complete final-year B.Tech CSE project from the beginning.

The project must be implemented as a real, integrated software application, not a collection of disconnected demonstrations.

> **Status:** this file records the requested target specification. It does **not** describe what is
> currently implemented in this repository. See `README.md` for the existing implementation.

---

# 1. PROJECT IDENTITY

**Project Name:** CoTV-E

**Full Title:** Cooperative Traffic and Vehicle Emergency Routing Using Graph Neural Networks and Proximal Policy Optimization in a Realistic 3D Urban Environment.

**Study Area:** Bengaluru (Bangalore), Karnataka, India.

**Primary objective:**

Develop an intelligent emergency traffic management digital twin that models an urban road network, simulates vehicles and traffic conditions, detects and manages emergency incidents, coordinates ambulances and hospitals, predicts traffic conditions using Graph Neural Networks and optimizes emergency routing using PPO reinforcement learning.

The system should provide:

- Real-world geographic infrastructure.
- Historical traffic and accident analysis.
- Dynamic traffic simulation.
- Emergency incident management.
- Ambulance and hospital management.
- Graph-based traffic prediction.
- Reinforcement-learning-based emergency routing.
- Traffic signal prioritization.
- Multi-ambulance coordination.
- Realistic 3D visualization.
- Performance analytics and reproducible experiments.

# 2. NON-NEGOTIABLE TECHNICAL DECISIONS

1. Use Bengaluru as the target study city.
2. Use real geographic data wherever available.
3. Use PostgreSQL and PostGIS as the main database.
4. Use Python and FastAPI for the backend.
5. Use React and TypeScript for the frontend.
6. Use MapLibre and OpenStreetMap for geographic maps.
7. Use Three.js for the 3D urban environment.
8. Use GraphSAGE as the primary Graph Neural Network.
9. Use PPO as the primary reinforcement learning algorithm.
10. Do not implement DQN.
11. Do not use SUMO in the final application.
12. Develop a custom Python traffic simulation.
13. Use Dijkstra and A* only as classical routing baselines.
14. Keep all algorithms modular and independently testable.
15. Use actual data rather than hardcoded dashboard values.
16. Preserve raw datasets and their original provenance.
17. Never invent real ambulance GPS locations, patient information or hospital capacity.
18. Keep a professional light-theme UI only.
19. Complete one phase at a time.
20. Never automatically proceed to the next phase.

# 3. TECHNOLOGY STACK

## Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Axios
- Lucide React
- MapLibre GL JS
- Three.js
- React Three Fiber where appropriate
- Plotly

## Backend

- Python 3.11+
- FastAPI
- Uvicorn
- Pydantic
- SQLAlchemy
- Alembic

## Database

- PostgreSQL
- PostGIS

## GIS

- OSMnx
- NetworkX
- GeoPandas
- Shapely
- PyProj

## AI and ML

- PyTorch
- PyTorch Geometric
- GraphSAGE
- Gymnasium
- Stable-Baselines3 PPO

## Simulation

- Custom Python discrete-time traffic simulation
- NumPy
- NetworkX
- Pandas

## Data processing

- Pandas
- NumPy
- PyArrow
- Parquet

## Testing

- Pytest
- HTTPX
- React Testing Library
- Playwright where appropriate

Do not introduce unnecessary frameworks or replace this stack without documenting and justifying the change.

# 4. COMPLETE PROJECT PHASES

Implement the following 16 phases sequentially.

| Phase | Implementation |
|---|---|
| 1 | Environment, frontend, backend and database foundation |
| 2 | Bengaluru GIS and road-network digital twin |
| 3 | Real-world datasets and data engineering |
| 4 | Accident explorer and historical accident analytics |
| 5 | Emergency reporting and incident detection |
| 6 | Patient, ambulance and hospital management |
| 7 | Realistic 3D urban environment |
| 8 | Custom traffic simulation |
| 9 | Gridlock detection and congestion management |
| 10 | Intelligent traffic signal prioritization |
| 11 | GraphSAGE traffic prediction |
| 12 | PPO emergency routing optimization |
| 13 | Multi-ambulance coordination and dynamic rerouting |
| 14 | Complete operational dashboard and synchronized visualization |
| 15 | Experiment management, database history and analytics |
| 16 | Final testing, validation, documentation and presentation |

At the beginning, inspect the workspace and identify the first incomplete phase.

If the project is empty, start with Phase 1.

If previous phases already exist, verify them before continuing.

Never recreate completed phases unnecessarily.

---

# 5. PHASE 1 — APPLICATION AND DATABASE FOUNDATION

Build the complete software foundation.

### Frontend modules

- Dashboard.
- Live Map.
- Emergency Reports.
- Ambulances.
- Hospitals.
- Traffic Simulation.
- AI Routing.
- Analytics.
- Dataset Management.
- Settings.

Create responsive layouts, reusable components, routing, Axios configuration and typed API interfaces.

### Backend modules

Create modular FastAPI architecture:

- `core`
- `api`
- `database`
- `models`
- `schemas`
- `services`
- `tests`

Implement:

- Configuration management.
- Environment variables.
- Logging.
- CORS.
- Exception handling.
- Health checks.
- API versioning.

### Database

Configure PostgreSQL and PostGIS.

Implement SQLAlchemy sessions, migrations, database verification and connection-pooling configuration.

### Initial APIs

- GET `/api/health`
- GET `/api/version`
- GET `/api/system/status`
- GET `/api/dashboard/overview`

Do not show fabricated operational statistics.

### Phase completion

Verify frontend build, backend endpoints and database connection.

---

# 6. PHASE 2 — BENGALURU GEOGRAPHIC DIGITAL TWIN

Build the geographic foundation using real OpenStreetMap information.

### Study area

- Bengaluru.
- Bengaluru Urban.
- Karnataka.
- India.

Use the BBMP boundary if compatible with the configured study area.

### Data acquisition

Use:

- OpenStreetMap.
- OSMnx.
- Overpass API.
- Appropriate administrative boundary sources.

Acquire:

- Administrative boundary.
- Road network.
- Buildings.
- Hospitals.
- Healthcare facilities.
- Intersections.
- Traffic signals where mapped.

### Road graph

Represent the city using:

\[
G=(V,E)
\]

Where:

- \(V\) = road nodes.
- \(E\) = directed road edges.

Use an OSMnx directed MultiDiGraph.

Preserve:

- One-way restrictions.
- Parallel edges.
- Road classifications.
- Road names.
- Road lengths.
- Speed limits where mapped.
- Lane counts where mapped.
- Bridge and tunnel information.
- Road geometry.
- OSM identifiers.

### Geographic processing

Use:

- OSMnx for road acquisition.
- NetworkX for graph processing.
- GeoPandas for spatial operations.
- Shapely for geometry operations.
- PyProj for coordinate transformations.

Identify intersections from graph topology.

Calculate road lengths using a projected CRS.

Store geographic geometry in EPSG:4326.

### Database tables

- study_areas
- geographic_datasets
- road_nodes
- road_edges
- buildings
- healthcare_facilities
- intersections
- traffic_signals
- geographic_processing_jobs

### Frontend

Create a MapLibre geographic map showing real Bengaluru geographic features.

Add layer controls, popups, legends and geographic statistics.

---

# 7. PHASE 3 — REAL-WORLD DATASET ACQUISITION

Build a reusable dataset engineering pipeline.

## A. Bengaluru accident data

Investigate:

- Bengaluru Road Crashes Data.
- Bengaluru Road Accidents Data.
- Bengaluru Traffic Police datasets.
- Karnataka road accident reports.

Source catalog:

https://data.opencity.in/group/bengaluru

Acquire available:

- Accident ID.
- Date.
- Time.
- Location.
- Coordinates.
- Severity.
- Injuries.
- Fatalities.
- Vehicle category.
- Accident classification.

## B. Traffic violations

Investigate Bengaluru Traffic Police violation datasets.

Acquire source-provided:

- Violation type.
- Date.
- Location.
- Violation counts.
- Source identifiers.

Do not interpret violation counts as live traffic speeds.

## C. Traffic infrastructure

Investigate:

- Bengaluru One Way Roads.
- Bengaluru traffic signals.
- Traffic police jurisdictions.
- Traffic police station locations.

Use source data to validate Phase 2 infrastructure.

Do not invent signal timings.

## D. Healthcare

Investigate:

- BBMP hospitals.
- BBMP maternity hospitals.
- BBMP referral hospitals.
- Urban Public Health Centres.
- Namma Clinics.
- Urban Community Health Centres.

Sources:

https://data.opencity.in/dataset/bengaluru-hospitals

https://data.opencity.in/dataset/bengaluru-urban-public-health-centres

Merge with Phase 2 healthcare data after deduplication.

## E. Traffic datasets

Investigate genuine Bengaluru traffic measurements from:

- Bengaluru Traffic Police.
- BBMP.
- Karnataka government.
- Authorized TomTom APIs.
- Authorized HERE APIs.
- Research datasets with verified Bengaluru coverage.

## F. Weather

Use:

https://open-meteo.com/en/docs/historical-weather-api

Collect historical weather information for Bengaluru.

## G. External traffic benchmarks

Investigate:

- METR-LA.
- PEMS-BAY.
- PEMS03.
- PEMS04.
- PEMS07.
- PEMS08.

Use only as external benchmarks.

Never assign their sensor coordinates to Bengaluru.

## H. Vehicle trajectories

Investigate:

- highD.
- inD.
- INTERACTION.
- CityFlow.

Use as external research benchmarks.

## I. Ambulance data

Use authorized ambulance datasets where available.

If unavailable, create clearly labelled synthetic development records.

Never present synthetic locations as real ambulances.

### Dataset processing

Implement:

- Source registry.
- Downloads.
- CSV, JSON, KML and PDF parsing.
- Schema validation.
- Missing-value handling.
- Duplicate detection.
- Coordinate validation.
- CRS normalization.
- Timestamp normalization.
- Geographic coverage checks.
- Data quality reports.
- Database imports.

Preserve original raw files.

### Database tables

- dataset_registry
- accident_records
- traffic_violations
- traffic_sensors
- traffic_measurements
- traffic_infrastructure
- weather_records
- vehicle_trajectories
- dataset_processing_jobs
- dataset_quality_reports

Reuse existing healthcare tables.

---

# 8. PHASE 4 — ACCIDENT EXPLORER

Create a historical accident analysis module.

### Features

- Display accidents on the Bengaluru map.
- Filter by date.
- Filter by severity.
- Filter by location.
- Filter by accident category.
- View individual accident details.
- Display accident density.
- Display road-level accident counts.
- Generate time-based analytics.

### Algorithms

**1. DBSCAN clustering**

Use DBSCAN to identify spatial concentrations of accident locations.

\[
N_\epsilon(p)=\{q:d(p,q)\leq\epsilon\}
\]

Parameters:

- `eps`: configurable geographic distance, calculated in metres using a projected CRS.
- `min_samples`: configurable minimum accident count.

Identify clusters and noise points.

Do not interpret every cluster as a statistically proven blackspot.

**2. Kernel Density Estimation**

Use KDE to estimate spatial accident intensity.

\[
\hat f(x)=\frac{1}{nh^2}\sum_{i=1}^{n}
K\left(\frac{x-x_i}{h}\right)
\]

Use an appropriate spatial kernel and bandwidth.

**3. Temporal analysis**

Analyze:

- Accidents by hour.
- Accidents by day.
- Accidents by month.
- Accident severity distribution.

**4. Road association**

Use spatial nearest-neighbour matching to associate valid accidents with nearby road segments.

Record matching distance and confidence/status.

Do not silently match distant incidents.

---

# 9. PHASE 5 — EMERGENCY REPORTING AND INCIDENT DETECTION

Build a manual and automatic emergency incident management module.

### Manual reporting

Allow an authorized user to submit:

- Incident category.
- Description.
- Location.
- Coordinates.
- Timestamp.
- Severity classification selected by the reporter.
- Optional image.
- Reporter information subject to privacy controls.

Categories may include:

- Road accident.
- Medical emergency.
- Fire.
- Traffic obstruction.
- Other emergency.

Do not present category labels as medical diagnosis.

### Automatic incident detection

Develop a rule-based event detection module first.

Possible signals:

- Sudden speed reduction.
- Abnormal road occupancy.
- Traffic queue growth.
- Sudden vehicle stoppage.
- Multiple reports near the same location.

Use a configurable event correlation window and geographic radius.

**Algorithms:**

1. DBSCAN for spatial report grouping.
2. Sliding-window statistics for traffic anomalies.
3. Threshold-based congestion detection.
4. Duplicate incident detection using location, time and category.

Do not claim that an accident has been automatically confirmed merely because a traffic anomaly was detected.

Use statuses:

- Reported.
- Under verification.
- Confirmed by authorized operator.
- Resolved.
- Rejected.

---

# 10. PHASE 6 — PATIENT, AMBULANCE AND HOSPITAL MANAGEMENT

Build emergency resource management.

### Patient/incident management

Store only the minimum necessary patient information.

Use access controls and avoid unnecessary sensitive medical data.

### Ambulance management

Track authorized or simulated ambulances.

Attributes:

- Ambulance ID.
- Location.
- Availability.
- Status.
- Capacity category.
- Current incident.
- Current destination.
- Last location timestamp.
- Data source.

### Hospital management

Use verified hospital information.

Do not invent:

- Available beds.
- ICU capacity.
- Emergency department availability.
- Medical specialties.

Show unavailable values explicitly.

### Algorithms

**1. Nearest hospital selection**

Use a candidate-generation process:

1. Find hospitals within an appropriate geographic radius.
2. Verify accessibility on the road graph.
3. Calculate graph-based travel costs.
4. Rank eligible hospitals.

Do not select hospitals based solely on straight-line distance.

**2. Ambulance assignment**

Use the Hungarian algorithm or OR-Tools for multi-ambulance-to-incident assignment.

Minimize an assignment cost such as:

\[
C_{ij}=\alpha T_{ij}+\beta D_{ij}+\gamma U_j
\]

Where:

- \(T_{ij}\) = estimated travel time.
- \(D_{ij}\) = road-network distance.
- \(U_j\) = unavailability or operational penalty.

Define eligibility constraints before assignment.

**3. Resource availability**

Use a finite-state machine for ambulance statuses:

- Available.
- Assigned.
- En route to incident.
- At incident.
- Transporting patient.
- At hospital.
- Returning.
- Out of service.

Persist every status transition.

---

# 11. PHASE 7 — REALISTIC 3D BENGALURU ENVIRONMENT

Create a realistic 3D visualization using Three.js.

### Requirements

- Road geometry based on Phase 2 data.
- Building footprints based on real GIS geometry.
- Intersections.
- Hospitals.
- Traffic signals.
- Vehicles.
- Ambulances.
- Emergency incident markers.
- Road labels where useful.
- Camera controls.
- Zoom and pan.
- Vehicle tracking.
- Route highlighting.

### Integration

Convert geographic coordinates to a suitable local projected coordinate system for rendering.

Do not render latitude/longitude directly as metres.

Use road and building geometries from PostGIS.

Use real building heights only when available.

Where building heights are missing, use clearly labelled visual approximation values. Never claim these are real building heights.

Support:

- First-person camera.
- Follow-vehicle camera.
- Top-down camera.
- Free camera.

Keep 3D visualization synchronized with the 2D MapLibre map.

---

# 12. PHASE 8 — CUSTOM TRAFFIC SIMULATION

Develop a custom Python traffic simulation.

Do not use SUMO.

Do not implement only static vehicle animation.

The simulation must model road segments, vehicle states, traffic queues, intersections, lane occupancy, travel times and signal states.

### A. Road network simulation

Use the Phase 2 graph.

Represent:

- Road segments.
- Lanes where data exists.
- Intersections.
- Signal-controlled approaches.
- Vehicle positions.
- Queue lengths.
- Road capacity.
- Vehicle density.

### B. Vehicle model

Each vehicle must maintain:

- Vehicle ID.
- Vehicle class.
- Current road.
- Current lane.
- Position.
- Speed.
- Acceleration.
- Destination.
- Route.
- Simulation state.

### C. Intelligent Driver Model (IDM)

Implement IDM for longitudinal car-following.

\[
\frac{dv}{dt}
=
a\left[
1-\left(\frac{v}{v_0}\right)^\delta
-\left(\frac{s^*}{s}\right)^2
\right]
\]

Where:

\[
s^*=s_0+vT+
\frac{v\Delta v}{2\sqrt{ab}}
\]

Parameters:

- \(v\): current speed.
- \(v_0\): desired speed.
- \(a\): maximum acceleration.
- \(b\): comfortable deceleration.
- \(s\): actual gap.
- \(s_0\): minimum gap.
- \(T\): desired time headway.
- \(\delta\): acceleration exponent.
- \(\Delta v\): relative speed.

Use safe numerical bounds and validate units.

### D. MOBIL lane-changing model

Use MOBIL for lane changes where the simulation includes multiple lanes.

Evaluate:

- Ego vehicle acceleration gain.
- Follower braking impact.
- Safety constraints.
- Lane-change incentive threshold.

If lane-level information is unavailable, use a simplified lane model and clearly document its assumptions.

### E. Traffic generation

Generate traffic using configurable demand profiles.

Support:

- Low traffic.
- Medium traffic.
- High traffic.
- Peak-hour traffic.
- Incident-induced traffic.

Use real traffic measurements for calibration where available.

Clearly label synthetic demand profiles.

### F. Intersection simulation

Model:

- Signal state.
- Approach queues.
- Discharge flow.
- Turning movements where available.
- Vehicle conflicts using simplified rules.

### G. Simulation engine

Use a configurable simulation time step.

Update:

1. Vehicle state.
2. Following behavior.
3. Lane changes.
4. Signal permissions.
5. Queue positions.
6. Vehicle movement.
7. Road occupancy.
8. Traffic statistics.

Support deterministic random seeds.

### H. Simulation metrics

Calculate:

- Average speed.
- Average travel time.
- Queue length.
- Vehicle throughput.
- Vehicle density.
- Road occupancy.
- Waiting time.
- Congestion level.

Store simulation configurations and results.

---

# 13. PHASE 9 — GRIDLOCK DETECTION AND CONGESTION MANAGEMENT

Develop gridlock detection using road-network and traffic-simulation information.

### Algorithms

**1. Queue threshold detection**

Identify roads where queue length exceeds configurable capacity thresholds.

**2. Occupancy threshold detection**

Identify road segments with sustained high occupancy.

**3. Spillback detection**

Detect when a downstream queue extends into an upstream intersection or blocks its discharge.

**4. Graph-based congestion propagation**

Represent congestion as weights on road edges.

Analyze neighboring roads and congestion propagation.

**5. Congestion severity score**

Develop a configurable score using:

\[
C_e=w_qQ_e+w_oO_e+w_tT_e
\]

Where:

- \(Q_e\) = normalized queue length.
- \(O_e\) = normalized occupancy.
- \(T_e\) = normalized delay.

Weights must be documented and calibrated.

### Gridlock management

- Identify affected road segments.
- Identify blocked intersections.
- Estimate congestion extent.
- Suggest alternative routes.
- Evaluate whether rerouting increases load elsewhere.
- Preserve emergency routes.

Do not claim gridlock prevention unless demonstrated through simulation experiments.

---

# 14. PHASE 10 — INTELLIGENT TRAFFIC SIGNAL PRIORITIZATION

Develop a signal-control system that prioritizes authorized emergency vehicles.

### Signal states

Represent:

- Red.
- Yellow.
- Green.
- Clearance phase.
- Emergency priority phase.

Respect safe phase-transition rules.

Never instantly switch conflicting approaches to green.

### Priority logic

When an emergency vehicle approaches:

1. Identify its route.
2. Identify the next signalized intersection.
3. Estimate arrival time.
4. Identify current signal state.
5. Evaluate the safe priority transition.
6. Apply preemption or priority.
7. Restore normal signal operation safely.

### Algorithms

**1. Rule-based emergency preemption**

Use a deterministic baseline.

**2. Queue-aware priority**

Consider:

- Emergency vehicle ETA.
- Queue length.
- Conflicting traffic.
- Current phase.
- Minimum green.
- Yellow clearance.
- All-red clearance.

**3. PPO-based signal policy**

If implemented experimentally, use PPO to optimize signal decisions under safety constraints.

Do not mix signal optimization with emergency routing without clearly defining separate agents and action spaces.

### Evaluation

Compare:

- Normal signal operation.
- Rule-based emergency priority.
- Queue-aware priority.
- PPO policy if implemented.

---

# 15. PHASE 11 — GRAPHSAGE TRAFFIC PREDICTION

Build a Graph Neural Network using PyTorch Geometric.

**Primary model: GraphSAGE.**

### Graph representation

Use:

\[
G=(V,E,X)
\]

Where:

- \(V\) = road segments or road nodes.
- \(E\) = road connectivity.
- \(X\) = traffic and road features.

Choose and document whether each graph node represents a road intersection, road segment or sensor. Maintain consistent mapping between the GIS graph and the model graph.

### Node features

Possible features:

- Average speed.
- Traffic flow.
- Vehicle density.
- Queue length.
- Road length.
- Road class.
- Lane count where available.
- Signal state.
- Historical traffic statistics.
- Time-of-day encoding.
- Day-of-week encoding.
- Weather features.
- Incident indicators.

Handle unavailable features using documented missing-value strategies.

### Edge features

Possible features:

- Road distance.
- Travel time.
- Direction.
- Road connectivity.
- Road type.
- Speed limit where mapped.

GraphSAGE message passing must use the selected graph topology.

### GraphSAGE aggregation

For layer \(k\):

\[
h_{\mathcal N(v)}^{(k)}
=
AGGREGATE_k
\left(
\{h_u^{(k-1)}:u\in\mathcal N(v)\}
\right)
\]

Then:

\[
h_v^{(k)}
=
\sigma\left(
W^{(k)}
\cdot
CONCAT
\left(
h_v^{(k-1)},
h_{\mathcal N(v)}^{(k)}
\right)
\right)
\]

Normalize embeddings where appropriate.

Use configurable hidden dimensions, number of layers, dropout and aggregation method.

### Temporal modelling

Traffic data is time-dependent.

Implement a temporal component after GraphSAGE, such as a GRU, to learn historical patterns.

Architecture:

```text
Traffic Time-Series
       |
       v
Feature Engineering
       |
       v
GraphSAGE Spatial Encoder
       |
       v
Temporal GRU
       |
       v
Prediction Head
       |
       v
Future Traffic Prediction
```

Document the temporal window and prediction horizon.

### Training

Use time-aware train, validation and test splits.

Prevent data leakage by ensuring future observations do not enter training features.

Use:

- Adam optimizer.
- Learning-rate scheduling.
- Early stopping.
- Checkpoint saving.
- Reproducible seeds.
- TensorBoard logging.

### Prediction targets

Depending on available real data:

- Traffic speed.
- Traffic flow.
- Vehicle density.
- Congestion level.

### Loss functions

For regression:

\[
MAE=\frac{1}{n}\sum_{i=1}^{n}|y_i-\hat y_i|
\]

\[
RMSE=
\sqrt{
\frac{1}{n}\sum_{i=1}^{n}(y_i-\hat y_i)^2
}
\]

For classification, use cross-entropy only if congestion classes have defensible labels.

### Baselines

Compare GraphSAGE against:

- Historical average.
- Persistence model.
- A suitable non-graph temporal baseline.

Do not claim GraphSAGE is better unless measured results support the claim.

---

# 16. PHASE 12 — PPO EMERGENCY ROUTING OPTIMIZATION

Implement Proximal Policy Optimization as the primary reinforcement-learning algorithm for emergency routing.

Do not implement DQN.

### Environment

Create a Gymnasium-compatible environment.

The environment must connect to the custom traffic simulation and the Bengaluru road graph.

### State space

Include suitable normalized features:

- Current ambulance node or road segment.
- Destination.
- Candidate neighboring roads.
- Predicted traffic.
- Current road speed.
- Queue length.
- Road density.
- Incident information.
- Estimated travel time.
- Distance to destination.
- Signal state.
- Road closures or restrictions.

Avoid creating an unbounded or inconsistent state representation.

Document exact tensor dimensions.

### Action space

Use a discrete action space representing a valid next-road selection among candidate neighboring edges.

Apply action masks so invalid roads, illegal directions and inaccessible edges cannot be selected.

Alternative route-level actions may be considered only if their interface is clearly specified.

### Reward function

Design a documented multi-objective reward.

One possible formulation:

\[
R_t=
-w_1\Delta T_t
-w_2Q_t
-w_3D_t
-w_4C_t
+w_5P_t
\]

Where:

- \(\Delta T_t\) = travel-time penalty.
- \(Q_t\) = queue penalty.
- \(D_t\) = distance-related penalty.
- \(C_t\) = collision or safety violation penalty.
- \(P_t\) = progress toward the destination.

Use reward shaping carefully.

Do not reward the agent for unsafe driving.

Include:

- Route progress.
- Travel-time efficiency.
- Congestion avoidance.
- Legal road movement.
- Collision avoidance.
- Route completion.
- Dead-end avoidance.

Document units, normalization, coefficients and calibration experiments.

### PPO algorithm

Use Stable-Baselines3 PPO.

Implement:

- Actor network.
- Critic network.
- Advantage estimation.
- Generalized Advantage Estimation (GAE).
- Clipped policy objective.
- Entropy regularization.
- Value-function loss.
- Gradient clipping.

The clipped objective is:

\[
L^{CLIP}(\theta)
=
\mathbb E_t
\left[
\min
\left(
r_t(\theta)\hat A_t,
clip(r_t(\theta),1-\epsilon,1+\epsilon)\hat A_t
\right)
\right]
\]

Where:

\[
r_t(\theta)=
\frac{\pi_\theta(a_t|s_t)}
{\pi_{\theta_{old}}(a_t|s_t)}
\]

Use:

- Configurable learning rate.
- Configurable discount factor.
- Configurable GAE lambda.
- Configurable clip range.
- Configurable batch size.
- Configurable rollout length.
- Checkpointing.
- Evaluation callbacks.
- Reproducible seeds.

### Model training

Separate training from inference.

During training:

- Use training scenarios.
- Record rewards.
- Record episode lengths.
- Record route success.
- Record collisions.
- Record response times.

During inference:

- Load the trained model.
- Evaluate the current state.
- Select a valid action.
- Return the recommended next edge.
- Record model version and decision metadata.

Do not retrain automatically during live emergency operation.

### Baseline comparisons

Compare PPO against:

1. Dijkstra shortest-path routing.
2. A* heuristic routing.
3. Traffic-weighted shortest-path routing.
4. Rule-based congestion-aware routing.

These are comparison baselines, not alternative RL algorithms.

### Evaluation metrics

- Mean emergency response time.
- Route travel time.
- Route distance.
- Congestion exposure.
- Waiting time.
- Route completion rate.
- Invalid action rate.
- Collision count.
- Rerouting frequency.
- Inference latency.

Use the same scenarios, graph and traffic conditions for fair comparisons.

---

# 17. PHASE 13 — MULTI-AMBULANCE COORDINATION

Develop multi-emergency coordination.

Support multiple:

- Ambulances.
- Incidents.
- Hospitals.
- Active routes.

### Algorithms

**1. Hungarian assignment**

Assign available ambulances to incidents based on estimated response costs.

**2. PPO routing**

Use PPO to optimize the selected ambulance's route.

**3. Conflict detection**

Identify:

- Multiple ambulances using congested roads.
- Duplicate assignment.
- Competing incident priorities.
- Route overlap.
- Hospital destination conflicts.

**4. Dynamic rerouting**

Recalculate route recommendations when:

- Traffic conditions change.
- A road becomes unavailable.
- An incident location changes.
- An ambulance becomes unavailable.
- A hospital becomes ineligible.

Use rate limits and hysteresis to avoid unnecessary rerouting.

Do not continuously change routes for insignificant predicted variations.

**5. Priority scheduling**

Use configurable emergency priority levels and estimated response costs.

Document how priority is determined.

---

# 18. PHASE 14 — COMPLETE OPERATIONAL DASHBOARD

Integrate all modules.

### Dashboard

Display actual information:

- Active incidents.
- Available ambulances.
- Assigned ambulances.
- Completed missions.
- Hospital information where verified.
- Current simulation state.
- Traffic congestion.
- AI model status.
- Active routes.

### Live map

Show:

- Roads.
- Intersections.
- Incidents.
- Ambulances.
- Hospitals.
- Emergency routes.
- Traffic congestion.
- Signal status.

### 3D city

Synchronize the 3D environment with:

- Current traffic simulation.
- Ambulance movement.
- Emergency routes.
- Signal changes.
- Incidents.

### Camera system

Provide:

- City overview camera.
- Ambulance follow camera.
- Intersection camera.
- Free navigation camera.

Do not claim real CCTV integration unless authorized camera feeds are actually connected.

### AI explanation panel

For each routing decision, display:

- Model version.
- Current state summary.
- Recommended next road.
- Predicted travel time if available.
- Relevant traffic conditions.
- Baseline comparison.
- Decision timestamp.

Do not expose misleading AI confidence scores if the model does not produce calibrated probabilities.

---

# 19. PHASE 15 — EXPERIMENT MANAGEMENT AND ANALYTICS

Build a reproducible experiment system.

Store:

- Experiment ID.
- Scenario ID.
- Study-area version.
- Dataset versions.
- Graph version.
- Simulation configuration.
- Random seed.
- GNN checkpoint.
- PPO checkpoint.
- Hyperparameters.
- Start time.
- End time.
- Metrics.
- Results.
- Error logs.

### Compare algorithms

Compare:

- Dijkstra.
- A*.
- Traffic-weighted shortest path.
- Rule-based emergency routing.
- PPO emergency routing.

For traffic prediction compare:

- Historical average.
- Persistence.
- Temporal baseline.
- GraphSAGE.
- GraphSAGE + GRU.

### Statistical evaluation

Use:

- Multiple independent simulation seeds.
- Mean.
- Standard deviation.
- Confidence intervals.
- Paired comparisons where scenarios are matched.
- Appropriate statistical tests.

Do not make unsupported claims of statistical significance.

### Charts

Display:

- Response-time comparison.
- Travel-time distribution.
- Congestion exposure.
- Traffic speed.
- Queue length.
- Model training rewards.
- Prediction MAE/RMSE.
- Route completion rate.
- Inference latency.

---

# 20. PHASE 16 — FINAL VALIDATION

Perform complete testing.

### Unit tests

Test each algorithm independently.

### Integration tests

Test:

- Database.
- Backend.
- Frontend.
- GIS pipeline.
- Simulation.
- AI inference.
- Map integration.
- 3D visualization.

### End-to-end test scenario

Create a reproducible Bengaluru emergency-response scenario:

1. Select an incident location within the study area.
2. Create an emergency report.
3. Find eligible ambulances.
4. Select a destination hospital from verified facilities.
5. Assign an ambulance.
6. Generate a baseline route.
7. Generate a PPO route if the trained model is available.
8. Simulate surrounding traffic.
9. Apply signal priority where supported.
10. Track ambulance movement.
11. Record response time.
12. Store the experiment.
13. Compare the results.

If the model has not been trained, show that the PPO result is unavailable. Do not invent predictions.

### Final documentation

Produce:

- Full project architecture.
- Dataset source catalog.
- Database schema.
- Algorithm documentation.
- Mathematical model documentation.
- Simulation configuration guide.
- GraphSAGE training guide.
- PPO training guide.
- API documentation.
- Installation guide.
- Testing report.
- Experiment results.
- Known limitations.
- Final project report.
- Presentation material.

---

# 21. REQUIRED DATABASE ARCHITECTURE

Organize database tables by module.

### Geographic foundation

- study_areas
- geographic_datasets
- road_nodes
- road_edges
- buildings
- healthcare_facilities
- intersections
- traffic_signals

### Dataset engineering

- dataset_registry
- traffic_sensors
- traffic_measurements
- accident_records
- traffic_violations
- traffic_infrastructure
- weather_records
- vehicle_trajectories
- dataset_processing_jobs
- dataset_quality_reports

### Emergency management

- emergency_incidents
- incident_reports
- patients (only minimum authorized information)
- ambulances
- ambulance_status_history
- ambulance_assignments
- hospital_destinations

### Simulation

- simulation_scenarios
- simulation_configurations
- simulation_runs
- simulated_vehicles
- simulation_events
- traffic_snapshots
- signal_states

### AI

- model_registry
- model_versions
- model_training_runs
- model_checkpoints
- graph_versions
- prediction_records
- routing_decisions

### Experiment analytics

- experiments
- experiment_metrics
- route_comparisons
- evaluation_reports

Use foreign keys, indexes, spatial indexes, timestamps, transactions and migrations.

Avoid storing every simulation time step indefinitely in the operational tables. Use appropriate bulk storage, retention and snapshot strategies.

---

# 22. REQUIRED BACKEND MODULE STRUCTURE

Use a modular structure similar to:

```text
backend/app/
    api/
        routes/
            geography.py
            datasets.py
            accidents.py
            emergencies.py
            ambulances.py
            hospitals.py
            simulation.py
            signals.py
            prediction.py
            routing.py
            analytics.py

    core/
        config.py
        security.py
        logging.py

    database/
        connection.py
        session.py
        migrations/

    models/
    schemas/

    geography/
    datasets/
    accidents/
    emergency/
    dispatch/
    simulation/
    traffic/
    signals/
    ai/
        graphsage/
        ppo/
        training/
        inference/
        evaluation/

    routing/
        dijkstra.py
        astar.py
        traffic_weighted.py
        ppo_router.py

    services/
    tests/
```

Adapt to the existing architecture rather than blindly replacing it.

---

# 23. REQUIRED FRONTEND STRUCTURE

```text
frontend/src/
    components/
    layouts/

    pages/
        Dashboard/
        GeographicMap/
        DatasetManagement/
        AccidentExplorer/
        EmergencyReports/
        AmbulanceManagement/
        HospitalManagement/
        TrafficSimulation/
        GridlockManagement/
        SignalControl/
        AIModels/
        EmergencyRouting/
        ThreeDEnvironment/
        Experiments/
        Analytics/
        Settings/

    services/
    hooks/
    contexts/
    types/
    utils/

    visualization/
        MapLibre/
        ThreeJS/
        Charts/
```

Use reusable typed components.

Keep the UI professional and consistent.

---

# 24. VISUAL DESIGN REQUIREMENTS

Professional LIGHT THEME ONLY.

Use:

- Background: `#F5F7FA`
- Cards: `#FFFFFF`
- Primary text: `#24364B`
- Secondary text: `#64748B`
- Blue: `#356FA8`
- Teal: `#398875`
- Emergency coral: `#D96C60`
- Borders: `#DCE3EA`

Use:

- Responsive design.
- Clear typography.
- Professional navigation.
- Map-focused layouts.
- Consistent cards.
- Charts.
- Tables.
- Status indicators.
- Loading states.
- Error states.
- Empty states.

Do not add dark mode.

---

# 25. SCIENTIFIC AND ENGINEERING QUALITY REQUIREMENTS

For every algorithm:

1. Explain its purpose.
2. Document its inputs.
3. Document its outputs.
4. Document its parameters.
5. Document its mathematical formulation.
6. Document its assumptions.
7. Implement it as a reusable module.
8. Create unit tests.
9. Evaluate it using appropriate metrics.
10. Record its version and configuration.

For every dataset:

1. Record the source.
2. Record the license.
3. Record geographic coverage.
4. Record the retrieval date.
5. Record its schema.
6. Preserve raw data.
7. Validate records.
8. Report missing values.
9. Report duplicates.
10. Record database import counts.

For every experiment:

1. Record random seed.
2. Record scenario configuration.
3. Record dataset versions.
4. Record model versions.
5. Record metrics.
6. Preserve results.
7. Support reproducibility.

Never fabricate results, model accuracy, response-time improvements or dataset counts.

---

# 26. IMPLEMENTATION AND PHASE CONTROL

At the beginning:

1. Inspect the workspace.
2. Check whether the project is empty or already implemented.
3. Identify completed phases.
4. Identify incomplete phases.
5. Ask me whether to continue if previous phases are incomplete or their status is uncertain.

Implement only the first incomplete phase.

For every phase:

- Inspect existing code.
- Plan implementation.
- Modify only necessary files.
- Preserve existing working modules.
- Implement functionality.
- Run tests.
- Fix errors.
- Update documentation.
- Generate a phase completion report.
- Wait for my approval.

Do not implement the entire project in one operation.

Do not automatically move to the next phase.

---

# 27. FINAL SUCCESS CRITERIA

The final CoTV-E application must demonstrate a connected workflow:

```text
REAL BENGALURU GEOGRAPHIC DATA
              |
              v
REAL-WORLD DATASETS
              |
              v
POSTGRESQL + POSTGIS
              |
              v
FASTAPI BACKEND
              |
              v
CUSTOM TRAFFIC SIMULATION
              |
              v
GRAPHSAGE TRAFFIC PREDICTION
              |
              v
PPO EMERGENCY ROUTING
              |
              v
AMBULANCE AND SIGNAL COORDINATION
              |
              v
MAPLIBRE + THREE.JS
              |
              v
OPERATIONAL DASHBOARD
              |
              v
EXPERIMENTS AND PERFORMANCE ANALYTICS
```

The final system must be tested using reproducible scenarios and measurable results.

The objective is not merely to display an animated city. It is to build a technically defensible, data-driven emergency traffic management digital twin.

**FINAL INSTRUCTION:** Start with the first incomplete phase only. Preserve existing work. Never skip phases, fabricate data or automatically proceed without my approval.
