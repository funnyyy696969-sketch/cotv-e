import { settings, trafficSettings, criticalityConfig } from "./config";
import type {
  AmbulanceState,
  AmbulanceView,
  BuildingFootprint,
  Classification,
  LatLng,
  HospitalCandidate,
  LegMetrics,
  LiveFrame,
  PlannedRoute,
  RoadGraph,
  RoadSnap,
  SimEvent,
  SimPhase,
  RouteDebug,
  RoutingMode,
  TripMetrics,
  UnitStatus,
} from "./types";
import { Projection, toLatLng } from "./geo";
import { edgePoseAt, routeLength } from "./network";
import {
  createRoutingContext,
  planRouteShortest,
  planRouteDijkstra,
  planRouteAstar,
  refreshEmbeddings,
  shouldRecalculate,
  type RoutingContext,
} from "./routeManager";
import { PpoAgent, quickTrain, type QuickTrainResult } from "./ppo";
import { RoadGNN } from "./gnn";
import { SignalController } from "./signals";
import { TrafficSimulator } from "./traffic";
import { astar } from "./baselines";
import { remainingRouteTime, LINK_TIME_ETA_SOURCE } from "./travelTime";
import { computeSlack } from "./deadline";
import { downstreamGreenFeasible } from "./gridlock";
import { resolveConflicts } from "./conflict";
import type { FleetUnit, AmbulanceType } from "./fleet";

export interface DispatchPayload {
  /** which simulated unit is dispatched. When omitted (internal/test callers)
   * the controller picks an available unit based at `dispatchHospital`, and
   * will base a reserve unit there if the hospital has none. It never starts
   * a unit from a non-hospital point. */
  ambulanceId?: string;
  /** emergency this run belongs to (multi-emergency support) */
  emergencyId?: string;
  patient: LatLng;
  emergencyText: string;
  emergencyKind: string;
  /** required treatment label for the run record */
  requiredTreatment?: string;
  /** optional scenario deadline budget B_i (s). CONFIGURABLE scenario input,
   * not a clinical survival threshold. Zero/negative values are rejected. */
  scenarioBudgetS?: number;
  /** treatment hospital (final destination, best match for the emergency) */
  hospital: HospitalCandidate;
  /** the unit's HOME hospital (the ambulance departs from here) */
  dispatchHospital: HospitalCandidate;
  patientAccessNode: number;
  hospitalAccessNode: number;
  /** road-access node of the dispatch hospital (ambulance start) */
  dispatchHospitalNode: number;
  patientAccess: RoadSnap;
  hospitalAccess: RoadSnap;
  dispatchHospitalAccess: RoadSnap;
  classification: Classification;
}

export interface DispatchResult {
  ok: boolean;
  error?: string;
  hospital?: HospitalCandidate;
  ambulanceNode?: number;
  leg1?: PlannedRoute;
  training?: QuickTrainResult;
}

/** One simulated ambulance plus its CURRENT run. Position, route, status and
 * assignment live here and nowhere else — the Leaflet map and the 3D screens
 * both read these fields (Rule 8: one source of truth). */
export interface SimUnit {
  id: string;
  type: AmbulanceType;
  homeHospitalId: string;
  homeHospitalName: string;
  homeNode: number;
  state: AmbulanceState;
  available: boolean;
  status: UnitStatus;
  leg: "to-patient" | "to-hospital" | "return" | null;
  emergencyId: string | null;
  emergencyText: string;
  patientLatLng: LatLng | null;
  patientNode: number | null;
  destinationHospitalId: string | null;
  destinationHospitalName: string | null;
  destinationNode: number | null;
  pickupTimer: number;
  metrics: TripMetrics;
  legMetrics: LegMetrics;
  lastRecalcT: number;
  /** CONFIGURABLE scenario budget and its report time; null when not provided. */
  scenarioBudgetS: number | null;
  reportTimeS: number | null;
  relevantIntersections: Set<number>;
  routeDistanceTraveled: number;
  speedMult: number;
}

export interface ControllerStatus {
  phase: SimPhase;
  t: number;
  errorMessage?: string;
  hospitalName: string;
  hospitalDemo: boolean;
  networkSource: string;
  ambulanceStatus: string;
  ambulanceId: string | null;
  homeHospitalName: string | null;
  routeInfo: string;
  etaPatient: number | null;
  etaHospital: number | null;
  /** estimated remaining mission time (patient + pickup + hospital leg) */
  etaMissionS: number | null;
  /** scenario deadline slack, null when no scenario budget was supplied */
  deadlineBudgetS: number | null;
  deadlineSlackS: number | null;
  deadlineStatus: string | null;
  etaSource: string;
  /** meters remaining on the CURRENT leg (patient or hospital) */
  remainM: number | null;
  distanceTraveled: number;
  signalStatus: string;
  priorityStatus: string;
  progressPct: number;
  routingMode: string;
  criticality: string;
  classificationNote: string;
  patientAccessM: number | null;
  blockedRoads: number;
  reroutes: number;
  activeRuns: number;
}

/**
 * The single shared simulation state for the whole fleet.
 * Both 3D screens, the roster and the dashboard read from this controller,
 * and every ambulance moves strictly along edge geometry (arc-length
 * interpolation, tangent heading) — it can never leave the road corridor.
 */
export class SimulationController {
  graph!: RoadGraph;
  projection!: Projection;
  traffic!: TrafficSimulator;
  signals!: SignalController;
  gnn = new RoadGNN();
  agent = new PpoAgent();
  rc!: RoutingContext;

  phase: SimPhase = "idle";
  t = 0;
  tDispatch = 0;
  speedMult = 1;
  paused = false;
  errorMessage = "";
  events: SimEvent[] = [];

  patient!: LatLng;
  patientNode = 0;
  hospitalCand: HospitalCandidate | null = null;
  /** the dispatched unit's HOME hospital */
  dispatchHospitalCand: HospitalCandidate | null = null;
  hospitalNode = 0;
  depotNode = 0;
  buildings: BuildingFootprint[] = [];
  emergencyText = "";
  emergencyKind = "";
  classification: Classification = { criticality: "uncertain", matchedRule: null, notes: "" };

  /** every hospital candidate discovered for the current network (cache) */
  hospitalCache: HospitalCandidate[] = [];
  /** hospital access-door nodes already inserted into the graph */
  hospitalDoors = new Map<string, number>();

  units: SimUnit[] = [];
  activeUnitId: string | null = null;

  metrics: TripMetrics = emptyMetrics();
  routeDistanceTraveled = 0;
  private trainResult: QuickTrainResult | null = null;
  private arrivalHandlers: ((phase: SimPhase) => void)[] = [];
  private lastConflictKey = "";
  /** request ids already counted as phantom greens, so one refused approach
   * counts once instead of once per tick */
  private phantomDeferredIds = new Set<string>();

  live: LiveFrame = {
    t: 0,
    phase: "idle",
    ambulance: null,
    ambulances: [],
    vehicles: [],
    signals: new Map(),
    routeEdgeIds: [],
    pickupTimer: 0,
  };

  onArrival(cb: (phase: SimPhase) => void) {
    this.arrivalHandlers.push(cb);
  }

  log(kind: string, message: string) {
    this.events.push({ t: this.t, kind, message });
    if (this.events.length > 300) this.events.shift();
  }

  setup(graph: RoadGraph, projection: Projection, opts?: { trafficSeed?: number }) {
    this.graph = graph;
    this.projection = projection;
    this.traffic = new TrafficSimulator(graph, opts?.trafficSeed ?? 7);
    this.signals = new SignalController(graph);
    // ambient vehicles obey the same signal states as the ambulance
    this.traffic.canPass = (nodeId, fromNodeId) =>
      this.signals.canPass(nodeId, this.signals.arrivalAxis(nodeId, fromNodeId));
    this.rc = createRoutingContext(graph, this.gnn, this.agent);
    this.phase = "idle";
    this.t = 0;
    this.events = [];
    this.units = [];
    this.activeUnitId = null;
    this.hospitalDoors.clear();
    this.hospitalCache = [];
    this.log(
      "network",
      `Real OSM road network ready: ${graph.nodes.length} junctions, ${graph.edges.length} directed segments with real geometry (source: OpenStreetMap, ${graph.signalNodeCount} signal locations)`,
    );
  }

  /** True when the existing network already covers this point, so a further
   * emergency can be dispatched on the SAME graph instead of a new one. */
  canReuseNetwork(ll: LatLng): boolean {
    if (!this.graph || !this.projection || this.graph.source !== "osm") return false;
    if (this.units.length === 0) return false;
    return distanceM(ll, this.graph.center) <= settings.networkRadiusM * 0.9;
  }

  registerFleet(fleet: FleetUnit[]) {
    const existing = new Map(this.units.map((u) => [u.id, u]));
    const next: SimUnit[] = [];
    for (const f of fleet) {
      if (!f.post) continue; // Rule 1/2: no position, no unit
      const prev = existing.get(f.id);
      if (prev && prev.homeNode === f.post.nodeId) {
        next.push({ ...prev, homeHospitalId: f.homeHospitalId, homeHospitalName: f.homeHospitalName });
        continue;
      }
      const n = this.graph.nodesById.get(f.post.nodeId);
      if (!n) continue;
      next.push({
        id: f.id,
        type: f.type,
        homeHospitalId: f.homeHospitalId,
        homeHospitalName: f.homeHospitalName,
        homeNode: f.post.nodeId,
        state: {
          nodeId: f.post.nodeId,
          edgeId: null,
          edgePos: 0,
          x: n.x,
          y: n.y,
          heading: 0,
          speed: 0,
          waiting: false,
          route: null,
          routeIdx: 0,
        },
        available: true,
        status: "at-hospital",
        leg: null,
        emergencyId: null,
        emergencyText: "",
        patientLatLng: null,
        patientNode: null,
        destinationHospitalId: null,
        destinationHospitalName: null,
        destinationNode: null,
        pickupTimer: 0,
        metrics: emptyMetrics(),
        legMetrics: emptyLeg(),
        lastRecalcT: 0,
        scenarioBudgetS: null,
        reportTimeS: null,
        relevantIntersections: new Set(),
        routeDistanceTraveled: 0,
        speedMult: 1,
      });
    }
    this.units = next;
    this.syncLive();
  }

  /** Simulated units currently sitting available at the given hospitals. */
  availableUnitsFor(hospitalIds: Set<string>): SimUnit[] {
    return this.units.filter((u) => u.available && hospitalIds.has(u.homeHospitalId));
  }

  unitById(id: string | null): SimUnit | null {
    return this.units.find((u) => u.id === id) ?? null;
  }

  get activeUnit(): SimUnit | null {
    return this.unitById(this.activeUnitId) ?? this.units.find((u) => u.leg !== null) ?? null;
  }

  /** Active unit's ambulance state (3D screens / dashboard follow this one). */
  get ambulance(): AmbulanceState | null {
    return this.activeUnit?.state ?? null;
  }

  get currentRoute(): PlannedRoute | null {
    return this.activeUnit?.state.route ?? null;
  }

  get leg(): "to-patient" | "to-hospital" | "return" | null {
    return this.activeUnit?.leg ?? null;
  }

  /** Block a road segment (accident / closure). Both directions close, as a
   * physical road closure would. Triggers connected rerouting if needed. */
  blockEdge(edgeId: number, reason: string): boolean {
    const e = this.graph.edgesById.get(edgeId);
    if (!e) return false;
    e.blocked = true;
    const rev = this.graph.edges.find((x) => x.from === e.to && x.to === e.from && x.wayId === e.wayId);
    if (rev) rev.blocked = true;
    this.metrics.blockageEvents++;
    this.log("accident", `${reason}: segment #${edgeId} (${e.highwayType}, ${e.length.toFixed(0)} m) blocked — ${rev ? "both directions" : "one-way"}`);
    for (const u of this.units) if (u.leg) this.checkRouteIntegrity(u, "road blocked by accident scenario");
    return true;
  }

  dispatch(payload: DispatchPayload, trainBudgetMs: number = settings.ppoTrainBudgetMs): DispatchResult {
    try {
      let unit = payload.ambulanceId ? this.unitById(payload.ambulanceId) : null;
      if (!unit && !payload.ambulanceId) {
        unit = this.units.find((u) => u.available && u.homeHospitalId === payload.dispatchHospital.id) ?? null;
        if (!unit) {
          const n = this.graph.nodesById.get(payload.dispatchHospitalNode);
          if (!n) return { ok: false, error: `Dispatch hospital ${payload.dispatchHospital.name} has no road access node — dispatch refused.` };
          const q = (this.graph.nodesById.get(payload.dispatchHospitalNode))!;
          this.registerFleet([{
            id: `RESERVE-${this.units.length + 1}`,
            type: "ALS",
            homeHospitalId: payload.dispatchHospital.id,
            homeHospitalName: payload.dispatchHospital.name,
            post: { nodeId: q.id, lat: q.lat, lng: q.lng },
          }]);
          unit = this.units.find((u) => u.homeHospitalId === payload.dispatchHospital.id) ?? null;
        }
      }
      if (!unit) {
        return { ok: false, error: `Simulated unit ${payload.ambulanceId ?? "(unassigned)"} is not based on this road network — dispatch refused (an ambulance can only start from its hospital).` };
      }
      if (!unit.available) {
        return { ok: false, error: `${unit.id} is already committed to another emergency — the same ambulance cannot run two emergencies at once.` };
      }
      if (payload.dispatchHospital.id !== unit.homeHospitalId) {
        return { ok: false, error: `${unit.id} is based at ${unit.homeHospitalName}, not ${payload.dispatchHospital.name} — dispatch refused (Rule 2: no ambulance starts from an arbitrary hospital).` };
      }

      if (payload.scenarioBudgetS !== undefined && (!Number.isFinite(payload.scenarioBudgetS) || payload.scenarioBudgetS <= 0)) {
        return { ok: false, error: "Scenario deadline budget B_i must be a positive number (CONFIGURABLE scenario input, not a clinical threshold)." };
      }

      this.patient = payload.patient;
      this.emergencyText = payload.emergencyText;
      this.emergencyKind = payload.emergencyKind;
      this.hospitalCand = payload.hospital;
      this.classification = payload.classification;
      unit.emergencyId = payload.emergencyId ?? null;
      unit.emergencyText = payload.emergencyText;
      unit.patientLatLng = payload.patient;
      unit.patientNode = payload.patientAccessNode;
      unit.destinationHospitalId = payload.hospital.id;
      unit.destinationHospitalName = payload.hospital.name;
      unit.destinationNode = payload.hospitalAccessNode;
      unit.available = false;
      unit.scenarioBudgetS = payload.scenarioBudgetS ?? null;
      unit.reportTimeS = payload.scenarioBudgetS !== undefined ? this.t : null;
      unit.metrics = emptyMetrics();
      unit.metrics.criticality = payload.classification.criticality;
      unit.metrics.patientAccessDistance = payload.patientAccess.distanceM;
      unit.metrics.hospitalAccessDistance = payload.hospitalAccess.distanceM;
      unit.legMetrics = emptyLeg();
      unit.relevantIntersections = new Set();
      unit.routeDistanceTraveled = 0;
      unit.speedMult = 1;
      this.activeUnitId = unit.id;
      this.patientNode = payload.patientAccessNode;
      this.hospitalNode = payload.hospitalAccessNode;
      this.dispatchHospitalCand = payload.dispatchHospital;
      this.depotNode = payload.dispatchHospitalNode;
      this.metrics = unit.metrics;
      this.routeDistanceTraveled = 0;
      // per-run signal counters: metrics recorded for this run only count
      // priority requests/activations/restorations that happened in this run
      this.signals.requests = 0;
      this.signals.activations = 0;
      this.signals.restorations = 0;
      this.signals.phantomGreenPrevented = 0;
      this.phantomDeferredIds.clear();
      this.phase = "dispatching";

      this.log("dispatch", `Emergency "${payload.emergencyText}" — classified ${payload.classification.criticality.toUpperCase()} (${payload.classification.matchedRule ?? "no rule match"}). Required treatment: ${payload.requiredTreatment ?? payload.emergencyKind}.`);
      this.log("dispatch", `Assigned ${unit.id} (${unit.type}) from its home hospital ${unit.homeHospitalName}. Destination: ${payload.hospital.name}.`);
      if (payload.scenarioBudgetS !== undefined) {
        this.log("deadline", `Scenario deadline budget B_i = ${payload.scenarioBudgetS.toFixed(1)} s (CONFIGURABLE scenario input, not a clinical survival threshold).`);
      }

      const priorityOn = payload.classification.criticality === "critical";
      this.log("signals", priorityOn
        ? "CRITICAL emergency: route-specific signal priority ARMED (simulated signal timing)"
        : `NON-CRITICAL/uncertain emergency: signal priority stays OFF — normal simulated cycles`);

      const dn = this.graph.nodesById.get(unit.homeNode)!;
      this.log("ambulance", `Ambulance ${unit.id} starts at ${unit.homeHospitalName}${payload.dispatchHospital.demo ? " (DEMO)" : ""} (${dn.lat.toFixed(4)}, ${dn.lng.toFixed(4)}) — its assigned home base.`);
      this.log("access", `Patient road access: ${payload.patientAccess.distanceM.toFixed(0)} m from the selected point (marker stays at the original point).`);

      refreshEmbeddings(this.rc, payload.patientAccessNode, payload.hospitalAccessNode);
      const trainResult = quickTrain(this.agent, this.graph, this.rc.emb!, trainBudgetMs, settings.seed);
      this.trainResult = trainResult;
      unit.metrics.ppoEpisodes = trainResult.episodes;
      unit.metrics.ppoRewardCurve = trainResult.rewardCurve;
      this.log("ppo", `PPO quick-train: ${trainResult.episodes} episodes in ${trainResult.wallMs}ms (demonstration scale)`);

      const dLeg1 = planRouteDijkstra(this.graph, unit.homeNode, payload.patientAccessNode);
      const dLeg2 = planRouteDijkstra(this.graph, payload.patientAccessNode, payload.hospitalAccessNode);
      const aLeg1 = planRouteAstar(this.graph, unit.homeNode, payload.patientAccessNode);
      const aLeg2 = planRouteAstar(this.graph, payload.patientAccessNode, payload.hospitalAccessNode);
      unit.metrics.baseline = {
        dijkstraTime: dLeg1.estimatedTime + dLeg2.estimatedTime,
        astarTime: aLeg1.estimatedTime + aLeg2.estimatedTime,
        dijkstraDistance: dLeg1.length + dLeg2.length,
        astarDistance: aLeg1.length + aLeg2.length,
      };

      // SHORTEST ACTUAL ROAD DISTANCE via A* (edge length + straight-line
      // heuristic). No traffic / priority / preference penalties.
      const leg1 = planRouteShortest(this.graph, unit.homeNode, payload.patientAccessNode);
      unit.state.route = leg1;
      unit.state.routeIdx = 0;
      unit.state.edgeId = leg1.edgeIds[0] ?? null;
      unit.state.edgePos = 0;
      unit.leg = "to-patient";
      unit.status = "en-route-patient";
      for (const n of leg1.nodePath) {
        if (this.graph.nodesById.get(n)!.signalized) unit.relevantIntersections.add(n);
      }
      const firstEdge = leg1.edgeIds.length ? this.graph.edgesById.get(leg1.edgeIds[0])! : null;
      unit.state.nodeId = unit.homeNode;
      unit.state.heading = firstEdge ? edgePoseAt(firstEdge, 0).heading : 0;
      this.tDispatch = this.t;
      unit.lastRecalcT = this.t;
      this.phase = "to-patient";
      // arm/disarm route-specific priority now that the run is actually live
      this.applyPriorityPolicy();
      this.log("route", `${unit.id} route hospital → patient: shortest OSM road distance ${leg1.length.toFixed(0)} m over ${leg1.nodePath.length} nodes, ETA ${leg1.estimatedTime.toFixed(0)} s — mode: ${modeLabel(leg1.mode)}`);
      this.logRouteDebug(unit, "to-patient");
      this.syncLive();
      return { ok: true, hospital: payload.hospital, ambulanceNode: unit.homeNode, leg1, training: trainResult };
    } catch (err) {
      this.phase = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.log("error", this.errorMessage);
      return { ok: false, error: this.errorMessage };
    }
  }

  reset() {
    this.phase = "idle";
    this.t = 0;
    this.paused = false;
    for (const u of this.units) {
      const home = this.graph?.nodesById.get(u.homeNode);
      u.available = true;
      u.status = "at-hospital";
      u.leg = null;
      u.emergencyId = null;
      u.state = {
        nodeId: u.homeNode,
        edgeId: null,
        edgePos: 0,
        x: home?.x ?? 0,
        y: home?.y ?? 0,
        heading: 0,
        speed: 0,
        waiting: false,
        route: null,
        routeIdx: 0,
      };
      u.metrics = emptyMetrics();
      u.scenarioBudgetS = null;
      u.reportTimeS = null;
    }
    this.activeUnitId = null;
    this.metrics = emptyMetrics();
    this.errorMessage = "";
    this.hospitalCand = null;
    this.dispatchHospitalCand = null;
    this.classification = { criticality: "uncertain", matchedRule: null, notes: "" };
    this.syncLive();
  }

  tick(dtReal: number) {
    if (this.paused) return;
    if (!this.graph || this.units.length === 0) return;
    const dt = Math.min(0.06, dtReal) * this.speedMult;
    this.updateTrafficBlocker();
    if (this.units.every((u) => !u.leg)) {
      this.t += dt;
      this.traffic.tick(dt);
      this.applyPriorityPolicy(); // no live run -> priority is off
      this.updateSignals(dt, []);
      this.syncLive();
      return;
    }
    this.t += dt;
    this.traffic.tick(dt);
    // priority is armed only while a CRITICAL run is actually live
    this.applyPriorityPolicy();

    // Route-specific priority: only a live CRITICAL run to the patient or
    // to the hospital may request preemption. A returning unit (or a
    // non-critical run) never preempts a signal.
    // Requests are grouped per intersection and resolved before signals see
    // them: conflicting axes use least slack first and unsafe downstream
    // requests are deferred.
    const rawApproaches = this.units
      .filter((u) => u.leg !== null && u.leg !== "return" && u.metrics.criticality === "critical")
      .flatMap((u) => {
        const missionEtaS = this.missionEtaFor(u);
        const slackS = this.slackFor(u, missionEtaS);
        return this.approachesFor(u).map((a) => ({
          ...a,
          id: `${u.id}:${a.nodeId}:${a.axis}`,
          missionEtaS: missionEtaS ?? 0,
          slackS,
          reportTimeS: u.reportTimeS ?? 0,
        }));
      });
    const resolved = resolveConflicts(rawApproaches.map((a) => ({
      id: a.id, nodeId: a.nodeId, axis: a.axis, distanceM: a.distanceM,
      slackS: a.slackS, missionEtaS: a.missionEtaS, reportTimeS: a.reportTimeS,
      downstreamClear: a.downstreamClear,
    })));
    const grantedIds = new Set(resolved.granted.map((g) => g.id));
    // Keep the Phantom Green Light metric in sync when the conflict resolver
    // defers a request for missing downstream space before SignalController.
    const deferredDownstream = resolved.deferred.filter((d) => d.reason.includes("downstream"));
    const deferredIds = new Set(deferredDownstream.map((d) => d.request.id));
    // forget requests that left the approach set (the vehicle passed or rerouted)
    const activeRequestIds = new Set(rawApproaches.map((a) => a.id));
    for (const id of [...this.phantomDeferredIds]) if (!activeRequestIds.has(id)) this.phantomDeferredIds.delete(id);
    for (const id of deferredIds) {
      if (this.phantomDeferredIds.has(id)) continue;
      this.phantomDeferredIds.add(id);
      this.signals.phantomGreenPrevented++;
    }
    const priorityApproaches = rawApproaches
      .filter((a) => grantedIds.has(a.id))
      .map(({ nodeId, distanceM, axis, passed, downstreamClear }) => ({ nodeId, distanceM, axis, passed, downstreamClear }));
    const conflictKey = resolved.deferred.map((d) => `${d.request.id}:${d.reason}`).sort().join("|");
    if (conflictKey && conflictKey !== this.lastConflictKey) {
      this.log("signal", `Conflict resolver deferred ${resolved.deferred.length} signal request(s): ${resolved.deferred.map((d) => d.reason).join("; ")}`);
    }
    this.lastConflictKey = conflictKey;
    const phantomBefore = this.signals.phantomGreenPrevented;
    this.updateSignals(dt, priorityApproaches);
    if (this.signals.phantomGreenPrevented > phantomBefore) {
      this.log("gridlock", `Phantom Green Light prevented: downstream receiving space is below one PCU (${this.signals.phantomGreenPrevented - phantomBefore} request(s) deferred).`);
    }

    for (const u of this.units) {
      if (!u.leg) continue;
      if (u.status === "on-scene") {
        u.pickupTimer -= dt;
        if (u.pickupTimer <= 0) this.startHospitalLeg(u);
        continue;
      }
      this.moveUnit(u, dt);
      this.checkRouteIntegrity(u, "route integrity check");
      this.maybeRecalculate(u);
    }
    // refresh the ambulance position for the next ambient-traffic step
    this.updateTrafficBlocker();
    this.syncLive();
  }

  /** Tell the traffic simulator where the ambulance is so ambient vehicles
   * keep the same gap to it as to any other vehicle. */
  private updateTrafficBlocker() {
    const u = this.activeUnit;
    this.traffic.blocker =
      u && u.state.edgeId !== null ? { edgeId: u.state.edgeId, pos: u.state.edgePos } : null;
  }

  private applyPriorityPolicy() {
    const anyCritical = this.units.some(
      (u) => u.leg !== null && u.metrics.criticality === "critical" && u.status !== "returning",
    );
    this.signals.setPriorityEnabled(anyCritical);
  }

  private approachesFor(u: SimUnit): { nodeId: number; distanceM: number; axis: 0 | 1; passed: boolean; downstreamClear: boolean }[] {
    const route = u.state.route;
    if (!route) return [];
    const out: { nodeId: number; distanceM: number; axis: 0 | 1; passed: boolean; downstreamClear: boolean }[] = [];
    let d = route.length !== 0 ? this.edgeLen(u) - u.state.edgePos : 0;
    let prevNode = u.state.nodeId;
    for (let i = u.state.routeIdx; i < route.edgeIds.length; i++) {
      const e = this.graph.edgesById.get(route.edgeIds[i])!;
      if (i > u.state.routeIdx) d += e.length;
      const n = this.graph.nodesById.get(e.to)!;
      if (n.signalized) {
        const downstreamEdgeId = i + 1 < route.edgeIds.length ? route.edgeIds[i + 1] : null;
        const downstream = downstreamGreenFeasible(this.graph, this.traffic.vehicles, downstreamEdgeId);
        out.push({
          nodeId: n.id, distanceM: d, axis: this.signals.arrivalAxis(n.id, prevNode),
          passed: false, downstreamClear: downstream.clear,
        });
      }
      prevNode = e.to;
      if (out.length >= 3) break;
    }
    return out;
  }

  private updateSignals(
    dt: number,
    approaches: { nodeId: number; distanceM: number; axis: 0 | 1; passed: boolean; downstreamClear?: boolean }[],
  ) {
    // Any junction still held/transitioning that no longer appears on an
    // approaching route must be restored to its normal cycle (a signal cannot
    // stay green for a unit that rerouted, finished its leg or returned home).
    for (const s of this.signals.states.values()) {
      if ((s.priority === "holding" || s.priority === "transition") && !approaches.some((a) => a.nodeId === s.nodeId)) {
        approaches.push({ nodeId: s.nodeId, distanceM: -1, axis: 0, passed: true });
      }
    }
    this.signals.update(dt, approaches);
  }

  private edgeLen(u: SimUnit): number {
    return u.state.edgeId !== null ? this.graph.edgesById.get(u.state.edgeId)!.length : 0;
  }

  /** Estimated remaining mission time for one unit (same link-time model as status). */
  private missionEtaFor(u: SimUnit): number | null {
    const route = u.state.route;
    if (!route || !u.leg || u.leg === "return") return null;
    const legTime = remainingRouteTime(this.graph, route, u.state.edgeId, u.state.edgePos, u.state.routeIdx);
    if (u.leg === "to-hospital") return legTime;
    const pickupS = u.metrics.criticality === "critical"
      ? criticalityConfig.pickupDurationCriticalS
      : criticalityConfig.pickupDurationNonCriticalS;
    if (u.patientNode === null || u.destinationNode === null) return null;
    const hospitalLeg = astar(this.graph, u.patientNode, u.destinationNode);
    if (!hospitalLeg) return null;
    return u.status === "on-scene"
      ? u.pickupTimer + hospitalLeg.cost
      : legTime + pickupS + hospitalLeg.cost;
  }

  private slackFor(u: SimUnit, missionEtaS: number | null): number | null {
    if (missionEtaS === null || u.scenarioBudgetS === null || u.reportTimeS === null) return null;
    return computeSlack({
      reportTimeS: u.reportTimeS,
      scenarioBudgetS: u.scenarioBudgetS,
      nowS: this.t,
      missionEtaS,
    }).slackS;
  }

  /** Move along the REAL edge geometry (arc-length interpolation). */
  private moveUnit(u: SimUnit, dt: number) {
    const a = u.state;
    const route = a.route;
    if (!route) return;
    if (a.routeIdx >= route.edgeIds.length) { this.arrive(u); return; }
    const e = this.graph.edgesById.get(route.edgeIds[a.routeIdx])!;
    const nn = this.graph.nodesById.get(e.to)!;
    let v = Math.min(e.speedLimit * trafficSettings.ambulanceSpeedFactor, trafficSettings.ambulanceMaxSpeed);
    v *= Math.max(0.35, 1 - 0.5 * e.density);
    // never drive into the vehicle ahead: brake with the same kinematic rule
    // (v <= sqrt(2 a free)) and keep minGapM to the vehicle in front
    const gapAhead = this.traffic.nearestVehicleAhead(e.id, a.edgePos);
    if (gapAhead < Infinity) {
      const free = Math.max(0, gapAhead - trafficSettings.minGapM);
      v = Math.min(v, Math.sqrt(2 * trafficSettings.brakeDecelMps2 * free));
    }
    const stopLine = Math.max(0, e.length - 2.5);
    let nextPos = a.edgePos + v * dt;
    // hard limit: never move closer than minGapM to the vehicle ahead, even
    // when a large time step would otherwise step past the braking point
    if (gapAhead < Infinity) {
      nextPos = Math.max(a.edgePos, Math.min(nextPos, a.edgePos + gapAhead - trafficSettings.minGapM));
    }
    if (nn.signalized) {
      const axis = this.signals.arrivalAxis(e.to, a.nodeId);
      if (!this.signals.canPass(e.to, axis) && nextPos >= stopLine) {
        // stop at the stop line and never cross on red/yellow, even when a
        // large time step (4x speed, slow frame) would jump past the junction
        nextPos = Math.max(a.edgePos, Math.min(nextPos, stopLine));
        const moved = nextPos - a.edgePos;
        a.edgePos = nextPos;
        a.waiting = true;
        a.speed = 0;
        u.legMetrics.distance += moved;
        u.routeDistanceTraveled += moved;
        if (u.id === this.activeUnitId) this.routeDistanceTraveled = u.routeDistanceTraveled;
        u.legMetrics.signalWaitTime += dt;
        const pose = edgePoseAt(e, a.edgePos);
        a.x = pose.x; a.y = pose.y; a.heading = pose.heading;
        return;
      }
    }
    // do not enter the next road while its start is occupied (queue spillback):
    // hold at the end of the current edge without crossing the junction
    const nextEdgeId = route.edgeIds[a.routeIdx + 1];
    if (nextEdgeId !== undefined && nextPos >= e.length && this.traffic.entryOccupied(nextEdgeId)) {
      const moved = Math.max(0, e.length - a.edgePos);
      a.edgePos = e.length;
      a.waiting = false;
      a.speed = 0;
      u.legMetrics.distance += moved;
      u.routeDistanceTraveled += moved;
      if (u.id === this.activeUnitId) this.routeDistanceTraveled = u.routeDistanceTraveled;
      const pose = edgePoseAt(e, a.edgePos);
      a.x = pose.x; a.y = pose.y; a.heading = pose.heading;
      return;
    }
    a.waiting = false;
    a.speed = v;
    const moved = Math.max(0, nextPos - a.edgePos);
    a.edgePos += moved;
    u.legMetrics.distance += moved;
    u.routeDistanceTraveled += moved;
    if (u.id === this.activeUnitId) this.routeDistanceTraveled = u.routeDistanceTraveled;
    if (a.edgePos >= e.length) {
      a.nodeId = e.to;
      a.edgePos = 0;
      a.routeIdx++;
      if (a.routeIdx >= route.edgeIds.length) { this.arrive(u); return; }
      a.edgeId = route.edgeIds[a.routeIdx];
    } else {
      a.edgeId = e.id;
    }
    const pose = edgePoseAt(this.graph.edgesById.get(a.edgeId!)!, a.edgePos);
    a.x = pose.x; a.y = pose.y; a.heading = pose.heading;
  }

  /** Reject routes through blocked roads; reroute via a CONNECTED transition
   * (keep the edge we are already on, rejoin the graph at its end node). */
  checkRouteIntegrity(u: SimUnit, reason: string) {
    const route = u.state.route;
    const a = u.state;
    if (!route || !u.leg) return;
    const dest = this.destinationOf(u);
    if (dest === null) return;
    for (let i = Math.max(a.routeIdx, 0); i < route.edgeIds.length; i++) {
      if (this.graph.edgesById.get(route.edgeIds[i])?.blocked) {
        this.rerouteFromCurrent(u, reason, dest);
        return;
      }
    }
  }

  private destinationOf(u: SimUnit): number | null {
    if (u.leg === "to-patient") return u.patientNode;
    if (u.leg === "to-hospital") return u.destinationNode;
    if (u.leg === "return") return u.homeNode;
    return null;
  }

  private rerouteFromCurrent(u: SimUnit, reason: string, dest: number, requireImprovement = false): boolean {
    const a = u.state;
    const route = a.route!;
    const currentEdge = this.graph.edgesById.get(route.edgeIds[a.routeIdx])!;
    let rest: PlannedRoute;
    try {
      rest = planRouteShortest(this.graph, currentEdge.to, dest);
    } catch {
      // honest route-unavailable handling: never fabricate a route
      this.phase = "error";
      this.errorMessage = `Route unavailable: ${reason} — no connected road route remains to the destination. The blockage cut off the final approach. Please retry (the simulation will re-plan from a fresh dispatch).`;
      u.leg = null;
      u.status = "at-hospital";
      this.log("error", this.errorMessage);
      this.syncLive();
      return false;
    }
    if (requireImprovement) {
      const oldCost = route.edgeIds
        .slice(a.routeIdx + 1)
        .reduce((t, id) => t + (this.graph.edgesById.get(id)?.baseTravelTime ?? 0), 0);
      if (oldCost <= 0 || rest.estimatedTime > oldCost / settings.recalcImprovementRatio) {
        return false; // not worth it — continue on the current route
      }
    }
    const combined: PlannedRoute = {
      nodePath: [a.nodeId, ...rest.nodePath],
      edgeIds: [currentEdge.id, ...rest.edgeIds],
      length: currentEdge.length + rest.length,
      estimatedTime: currentEdge.baseTravelTime + rest.estimatedTime,
      mode: rest.mode,
      fallbackReason: rest.fallbackReason,
      invalidActionCount: rest.invalidActionCount,
      steps: rest.steps,
    };
    u.state.route = combined;
    a.routeIdx = 0; // still ON currentEdge (index 0) — no teleporting
    a.edgeId = currentEdge.id;
    u.metrics.reroutes++;
    u.legMetrics.recalcs++;
    this.log("reroute", `${u.id}: ${reason} — rerouted from the next connected junction, new route ${combined.length.toFixed(0)} m via ${modeLabel(combined.mode)}`);
    return true;
  }

  private maybeRecalculate(u: SimUnit) {
    const route = u.state.route;
    if (!route || !u.leg) return;
    const dest = this.destinationOf(u);
    if (dest === null) return;
    if (this.t - u.lastRecalcT < settings.recalcIntervalS) return;
    u.lastRecalcT = this.t;
    const cur = route.edgeIds[u.state.routeIdx];
    const e = cur !== undefined ? this.graph.edgesById.get(cur)! : null;
    if (!e) return;
    if (shouldRecalculate(this.graph, route, u.state.routeIdx + 1, e.to, dest)) {
      this.rerouteFromCurrent(u, "traffic change made a faster connected route available", dest, true);
    }
  }

  private arrive(u: SimUnit) {
    const a = u.state;
    if (u.leg === "to-patient") {
      const pn = this.graph.nodesById.get(u.patientNode!)!;
      a.x = pn.x; a.y = pn.y; a.speed = 0; a.waiting = false;
      u.metrics.responseTime = this.t - this.tDispatch;
      u.metrics.legs.toPatient = { ...u.legMetrics, travelTime: u.metrics.responseTime, ppoSteps: u.state.route?.steps ?? 0 };
      u.pickupTimer = u.metrics.criticality === "critical"
        ? criticalityConfig.pickupDurationCriticalS
        : criticalityConfig.pickupDurationNonCriticalS;
      u.metrics.pickupDuration = u.pickupTimer;
      u.status = "on-scene";
      this.log("patient", `${u.id} reached the patient's road-access point. Response time ${u.metrics.responseTime.toFixed(1)} s — SIMULATED pickup starting (${u.pickupTimer.toFixed(0)} s, not a real pickup)`);
      this.phase = "pickup";
      this.emitArrival();
      return;
    }
    if (u.leg === "to-hospital") {
      const hn = this.graph.nodesById.get(u.destinationNode!)!;
      a.x = hn.x; a.y = hn.y; a.speed = 0;
      u.metrics.transportTime = this.t - this.tDispatch - u.metrics.responseTime - u.metrics.pickupDuration;
      u.metrics.legs.toHospital = { ...u.legMetrics, travelTime: u.metrics.transportTime, ppoSteps: u.state.route?.steps ?? 0 };
      u.metrics.totalTime = this.t - this.tDispatch;
      u.metrics.signalRequests = this.signals.requests;
      u.metrics.signalActivations = this.signals.activations;
      u.metrics.signalRestorations = this.signals.restorations;
      u.metrics.relevantIntersections = u.relevantIntersections.size;
      u.metrics.phantomGreenPrevented = this.signals.phantomGreenPrevented;
      u.metrics.ambientRedLightCrossings = this.traffic?.redLightCrossings ?? 0;
      u.status = "returning";
      this.log("hospital", `${u.id} delivered the patient to ${u.destinationHospitalName} (road door). Total journey ${u.metrics.totalTime.toFixed(1)} s, distance ${u.routeDistanceTraveled.toFixed(0)} m.`);
      if (u.id === this.activeUnitId) this.phase = "complete";
      this.emitArrival();
      this.startReturnLeg(u);
      return;
    }
    // return to base
    this.markAtHome(u);
    this.log("ambulance", `${u.id} returned to its home hospital ${u.homeHospitalName} and is available again.`);
  }

  private markAtHome(u: SimUnit) {
    const home = this.graph.nodesById.get(u.homeNode)!;
    u.state = {
      nodeId: u.homeNode,
      edgeId: null,
      edgePos: 0,
      x: home.x,
      y: home.y,
      heading: 0,
      speed: 0,
      waiting: false,
      route: null,
      routeIdx: 0,
    };
    u.available = true;
    u.status = "at-hospital";
    u.leg = null;
    u.emergencyId = null;
  }

  private startHospitalLeg(u: SimUnit) {
    const from = u.patientNode!;
    const to = u.destinationNode!;
    if (from === to) { this.markArrivedAtHospital(u); return; }
    let leg2: PlannedRoute;
    try {
      leg2 = planRouteShortest(this.graph, from, to);
    } catch {
      this.phase = "error";
      this.errorMessage = `No valid road route found from the patient to ${u.destinationHospitalName}.`;
      this.log("error", this.errorMessage);
      return;
    }
    u.state.route = leg2;
    u.state.routeIdx = 0;
    u.state.edgeId = leg2.edgeIds[0] ?? null;
    u.state.edgePos = 0;
    u.leg = "to-hospital";
    u.status = "transporting";
    u.legMetrics = emptyLeg();
    u.lastRecalcT = this.t;
    for (const n of leg2.nodePath) {
      if (this.graph.nodesById.get(n)!.signalized) u.relevantIntersections.add(n);
    }
    this.phase = "to-hospital";
    this.log("patient", `${u.id}: patient aboard (simulated). Routing to ${u.destinationHospitalName}'s road door.`);
    this.log("route", `Hospital route: shortest OSM road distance ${leg2.length.toFixed(0)} m over ${leg2.nodePath.length} nodes, ETA ${leg2.estimatedTime.toFixed(0)} s — mode: ${modeLabel(leg2.mode)}`);
    this.logRouteDebug(u, "to-hospital");
  }

  private markArrivedAtHospital(u: SimUnit) {
    u.status = "returning";
    this.log("hospital", `${u.id} delivered the patient to ${u.destinationHospitalName}.`);
    this.startReturnLeg(u);
  }

  private startReturnLeg(u: SimUnit) {
    const from = u.destinationNode!;
    if (from === u.homeNode) {
      this.markAtHome(u);
      return;
    }
    let route: PlannedRoute;
    try {
      route = planRouteShortest(this.graph, from, u.homeNode);
    } catch {
      this.log("ambulance", `${u.id}: no connected return route to ${u.homeHospitalName}; unit stays at ${u.destinationHospitalName} (off its base).`);
      u.status = "at-hospital";
      u.leg = null;
      u.available = true;
      u.state.route = null;
      return;
    }
    u.state.route = route;
    u.state.routeIdx = 0;
    u.state.edgeId = route.edgeIds[0] ?? null;
    u.state.edgePos = 0;
    u.leg = "return";
    u.legMetrics = emptyLeg();
    u.lastRecalcT = this.t;
    this.log("route", `${u.id} returning to ${u.homeHospitalName}: ${route.length.toFixed(0)} m, ETA ${route.estimatedTime.toFixed(0)} s`);
    this.logRouteDebug(u, "return");
  }

  private emitArrival() {
    for (const cb of this.arrivalHandlers) cb(this.phase);
  }

  fleetView(): AmbulanceView[] {
    if (!this.projection) return [];
    return this.units.map((u) => {
      const ll = toLatLng(this.projection, u.state.x, u.state.y);
      return {
        id: u.id,
        type: u.type,
        homeHospitalId: u.homeHospitalId,
        homeHospitalName: u.homeHospitalName,
        lat: ll.lat,
        lng: ll.lng,
        speed: u.state.speed,
        waiting: u.state.waiting,
        available: u.available,
        status: u.status,
        emergencyId: u.emergencyId,
        leg: u.leg,
      };
    });
  }

  availableCountByHospital(): Map<string, number> {
    const m = new Map<string, number>();
    for (const u of this.units) {
      if (!u.available) continue;
      m.set(u.homeHospitalId, (m.get(u.homeHospitalId) ?? 0) + 1);
    }
    return m;
  }

  private syncLive() {
    this.live.t = this.t;
    this.live.phase = this.phase;
    const active = this.activeUnit;
    this.live.ambulance = active?.state ?? null;
    this.live.ambulances = this.fleetView();
    this.live.vehicles = this.traffic?.vehicles ?? [];
    this.live.signals = this.signals?.states ?? new Map();
    this.live.routeEdgeIds = active?.state.route?.edgeIds ?? [];
    this.live.pickupTimer = active && active.status === "on-scene" ? active.pickupTimer : 0;
  }

  status(): ControllerStatus {
    const u = this.activeUnit;
    const a = u?.state ?? null;
    const route = a?.route ?? null;
    let etaPatient: number | null = null;
    let etaHospital: number | null = null;
    let etaMissionS: number | null = null;
    let deadlineBudgetS: number | null = null;
    let deadlineSlackS: number | null = null;
    let deadlineStatus: string | null = null;
    let remainM: number | null = null;
    if (u && a && route) {
      let remaining = 0;
      if (a.edgeId !== null) {
        const e = this.graph.edgesById.get(a.edgeId);
        if (e) {
          remaining = Math.max(0, e.length - a.edgePos);
          for (let i = a.routeIdx + 1; i < route.edgeIds.length; i++) {
            remaining += this.graph.edgesById.get(route.edgeIds[i])!.length;
          }
        }
      } else {
        for (let i = a.routeIdx; i < route.edgeIds.length; i++) {
          remaining += this.graph.edgesById.get(route.edgeIds[i])!.length;
        }
      }
      remainM = remaining;
      const legTime = remainingRouteTime(this.graph, route, a.edgeId, a.edgePos, a.routeIdx);
      if (u.leg === "to-patient") etaPatient = legTime;
      else if (u.leg === "to-hospital" || u.leg === "return") etaHospital = legTime;

      // Mission ETA: remaining response + simulated pickup + remaining
      // patient-to-hospital link time. It uses the same approved link model.
      const pickupS = u.metrics.criticality === "critical"
        ? criticalityConfig.pickupDurationCriticalS
        : criticalityConfig.pickupDurationNonCriticalS;
      if (u.leg === "to-patient") {
        const hospitalLeg = astar(this.graph, u.patientNode!, u.destinationNode!);
        if (hospitalLeg) {
          etaMissionS = u.status === "on-scene"
            ? u.pickupTimer + hospitalLeg.cost
            : legTime + pickupS + hospitalLeg.cost;
        }
      } else if (u.leg === "to-hospital") {
        etaMissionS = legTime;
      }

      deadlineBudgetS = u.scenarioBudgetS;
      if (u.scenarioBudgetS !== null && u.reportTimeS !== null && etaMissionS !== null) {
        const slack = computeSlack({
          reportTimeS: u.reportTimeS,
          scenarioBudgetS: u.scenarioBudgetS,
          nowS: this.t,
          missionEtaS: etaMissionS,
        });
        deadlineSlackS = slack.slackS;
        deadlineStatus = slack.status;
      }
    }
    let signalStatus = "—";
    let priorityStatus = "—";
    if (u && route) {
      const next = this.nextSignalNode();
      if (next) {
        const s = this.signals.states.get(next.nodeId);
        const src = this.graph.nodesById.get(next.nodeId)!.signalSource;
        const srcLabel =
          src === "osm" ? "OSM-verified location" : "inferred junction — no OSM signal tag";
        signalStatus = s ? `${s.phase} (${srcLabel})` : "unsignalized junction";
        priorityStatus = !this.signals.priorityEnabled
          ? "inactive (non-critical)"
          : s?.priority === "none" ? "armed — normal cycle" : s ? `EMERGENCY ${s.priority}` : "—";
      } else {
        signalStatus = "no signalized junction on remaining route";
        priorityStatus = this.signals.priorityEnabled ? "armed — normal cycle" : "inactive (non-critical)";
      }
    }
    const totalLen = route ? routeLength(this.graph, route.edgeIds) : 0;
    const progressPct = u && route && totalLen > 0
      ? Math.min(100, (100 * routeProgress(this.graph, route, u.state)) / totalLen)
      : 0;
    return {
      phase: this.phase,
      t: this.t,
      errorMessage: this.errorMessage || undefined,
      hospitalName: this.hospitalCand?.name ?? "—",
      hospitalDemo: this.hospitalCand?.demo ?? false,
      networkSource: this.graph?.source ?? "—",
      ambulanceStatus: u ? unitStatus(u) : "Standby",
      ambulanceId: u?.id ?? null,
      homeHospitalName: u?.homeHospitalName ?? null,
      routeInfo: route ? `${route.edgeIds.length} segments · ${totalLen.toFixed(0)} m · ${modeLabel(route.mode)}` : "—",
      etaPatient,
      etaHospital,
      etaMissionS,
      deadlineBudgetS,
      deadlineSlackS,
      deadlineStatus,
      etaSource: `${LINK_TIME_ETA_SOURCE.evidence} link-time model (${LINK_TIME_ETA_SOURCE.equation})`,
      remainM,
      distanceTraveled: u?.routeDistanceTraveled ?? 0,
      signalStatus,
      priorityStatus,
      progressPct,
      routingMode: route ? modeLabel(route.mode) : "—",
      criticality: this.classification.criticality,
      classificationNote: this.classification.notes,
      patientAccessM: u?.metrics.patientAccessDistance || null,
      blockedRoads: this.graph ? this.graph.edges.filter((e) => e.blocked).length : 0,
      reroutes: u?.metrics.reroutes ?? 0,
      activeRuns: this.units.filter((x) => x.leg !== null).length,
    };
  }

  /** Audit record for the active unit's current route: the exact snapped
   * start/destination, both nodes, the summed OSM segment length, the
   * straight-line distance and the complete A* node sequence. */
  routeDebug(unit: SimUnit | null = this.activeUnit): RouteDebug | null {
    const leg = unit?.leg;
    const route = unit?.state.route;
    if (!leg || !route || !this.projection) return null;
    const startNode = route.nodePath[0];
    const destNode = route.nodePath[route.nodePath.length - 1];
    const sn = this.graph.nodesById.get(startNode);
    const dn = this.graph.nodesById.get(destNode);
    if (!sn || !dn) return null;
    const straight = Math.hypot(dn.x - sn.x, dn.y - sn.y);
    return {
      leg,
      mode: route.mode,
      startNode,
      destNode,
      start: { lat: sn.lat, lng: sn.lng },
      destination: { lat: dn.lat, lng: dn.lng },
      roadDistanceM: route.length,
      straightLineM: straight,
      nodeCount: route.nodePath.length,
      detourFactor: straight > 0 ? route.length / straight : 1,
      nodes: [...route.nodePath],
    };
  }

  private logRouteDebug(u: SimUnit, leg: "to-patient" | "to-hospital" | "return") {
    const d = this.routeDebug(u);
    if (!d || d.leg !== leg) return;
    this.log(
      "routing",
      `${u.id} ${leg}: start (${d.start.lat.toFixed(5)}, ${d.start.lng.toFixed(5)}) node ${d.startNode} → destination (${d.destination.lat.toFixed(5)}, ${d.destination.lng.toFixed(5)}) node ${d.destNode} · A* road distance ${d.roadDistanceM.toFixed(0)} m over ${d.nodeCount} nodes · straight line ${d.straightLineM.toFixed(0)} m · detour ×${d.detourFactor.toFixed(2)} · path [${d.nodes.join(" → ")}]`,
    );
    if (typeof console !== "undefined") console.info(`[A* shortest road route] ${u.id} ${leg}`, d);
  }

  nextSignalNode(): { nodeId: number; distanceM: number } | null {
    const u = this.activeUnit;
    const route = u?.state.route;
    if (!u || !route) return null;
    let d = -u.state.edgePos;
    for (let i = u.state.routeIdx; i < route.edgeIds.length; i++) {
      const e = this.graph.edgesById.get(route.edgeIds[i])!;
      d += e.length;
      if (this.graph.nodesById.get(e.to)!.signalized) return { nodeId: e.to, distanceM: d };
    }
    return null;
  }

  patientXY(): { x: number; y: number } {
    const ll = this.patient ?? { lat: 0, lng: 0 };
    return {
      x: (ll.lng - this.projection.center.lng) * this.projection.mPerDegLng,
      y: (ll.lat - this.projection.center.lat) * this.projection.mPerDegLat,
    };
  }

  patientAccessXY(): { x: number; y: number } | null {
    const n = this.graph?.nodesById.get(this.patientNode);
    return n && this.patient ? { x: n.x, y: n.y } : null;
  }

  hospitalXY(): { x: number; y: number } | null {
    if (!this.hospitalCand || !this.projection) return null;
    return {
      x: (this.hospitalCand.lng - this.projection.center.lng) * this.projection.mPerDegLng,
      y: (this.hospitalCand.lat - this.projection.center.lat) * this.projection.mPerDegLat,
    };
  }

  hospitalAccessXY(): { x: number; y: number } | null {
    const n = this.graph?.nodesById.get(this.hospitalNode);
    return n && this.hospitalCand ? { x: n.x, y: n.y } : null;
  }

  depotXY(): { x: number; y: number } | null {
    if (!this.graph) return null;
    const n = this.graph.nodesById.get(this.depotNode);
    return n ? { x: n.x, y: n.y } : null;
  }

  /** geographic (projected) location of the dispatched unit's home hospital. */
  dispatchHospitalXY(): { x: number; y: number } | null {
    if (!this.dispatchHospitalCand || !this.projection) return null;

    return {
      x: (this.dispatchHospitalCand.lng - this.projection.center.lng) * this.projection.mPerDegLng,
      y: (this.dispatchHospitalCand.lat - this.projection.center.lat) * this.projection.mPerDegLat,
    };
  }
}

function routeProgress(graph: RoadGraph, route: PlannedRoute, a: AmbulanceState): number {
  let d = 0;
  for (let i = 0; i < a.routeIdx && i < route.edgeIds.length; i++) d += graph.edgesById.get(route.edgeIds[i])!.length;
  return d + a.edgePos;
}

function unitStatus(u: SimUnit): string {
  switch (u.status) {
    case "at-hospital":
      return `Available at ${u.homeHospitalName}`;
    case "en-route-patient":
      return u.state.waiting ? "Waiting at signal" : "En route to patient";
    case "on-scene":
      return `On scene — simulated pickup (${u.pickupTimer.toFixed(0)} s left)`;
    case "transporting":
      return u.state.waiting ? "Waiting at signal" : `Transporting to ${u.destinationHospitalName}`;
    case "returning":
      return `Returning to ${u.homeHospitalName}`;
    default:
      return "Standby";
  }
}

export function modeLabel(mode: RoutingMode): string {
  switch (mode) {
    case "astar-distance": return "A* shortest road distance";
    case "ppo": return "GNN+PPO";
    case "ppo-quicktrained": return "GNN+PPO (quick-trained)";
    case "fallback-astar": return "A* fallback";
    case "dijkstra": return "Dijkstra";
    case "astar": return "A*";
  }
}

export function emptyMetrics(): TripMetrics {
  return {
    dispatchDelay: 0, responseTime: 0, pickupDuration: 0, transportTime: 0, totalTime: 0,
    legs: { toPatient: null, toHospital: null },
    signalRequests: 0, signalActivations: 0, signalRestorations: 0, relevantIntersections: 0,
    ppoEpisodes: 0, ppoRewardCurve: [], baseline: null,
    patientAccessDistance: 0, hospitalAccessDistance: 0,
    blockageEvents: 0, reroutes: 0, criticality: "uncertain",
    phantomGreenPrevented: 0, ambientRedLightCrossings: 0,
  };
}

export function emptyLeg(): LegMetrics {
  return { distance: 0, travelTime: 0, estimatedTime: 0, signalWaitTime: 0, recalcs: 0, invalidActions: 0, ppoSteps: 0 };
}

function distanceM(a: LatLng, b: LatLng): number {
  const R = 6371008.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la = (a.lat * Math.PI) / 180;
  const lb = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

let _controller: SimulationController | null = null;
export function getController(): SimulationController {
  if (!_controller) _controller = new SimulationController();
  return _controller;
}
