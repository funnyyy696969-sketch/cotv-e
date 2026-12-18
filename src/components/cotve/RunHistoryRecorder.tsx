import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { getController, modeLabel } from "@/lib/cotve/simulation";
import { useSimStore } from "@/lib/cotve/store";
import { congestionLabel, saveRun, type RunGeometry, type RunStatus } from "@/lib/cotve/runHistory";
import type { RoutingMode } from "@/lib/cotve/types";
import { STUDY_CITY } from "@/lib/cotve/datasets/registry";

/** Everything captured while the ambulance drives, before the summary exists. */
interface PendingRun {
  startedAt: number;
  leg1: number[];
  leg2: number[];
  leg1Planned: number | null;
  leg2Planned: number | null;
  routingMode: RoutingMode | null;
  sceneArrival: number | null;
  saved: boolean;
}

/** [lat,lng][] → flat [lat,lng,lat,lng,…] at ~0.1 m precision. */
function flatten(points: [number, number][]): number[] {
  const out: number[] = [];
  for (const [lat, lng] of points) {
    out.push(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
  }
  return out;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Saves one Run History record per finished simulation. Mounted on the
 * simulation page only; it renders nothing and never asks the user for input.
 * Every number below is read from the live engine — missing metrics stay null.
 */
export default function RunHistoryRecorder() {
  const phase = useSimStore((s) => s.status?.phase ?? "idle");
  const route = useSimStore((s) => s.routeLatLngs);
  const routeDebug = useSimStore((s) => s.routeDebug);
  const pending = useRef<PendingRun | null>(null);

  // start a new capture when the ambulance is dispatched to the scene
  useEffect(() => {
    // a reset/idle (or an unfinished capture abandoned by a reset) starts clean
    if (phase === "idle") {
      pending.current = null;
      return;
    }
    if (phase === "to-patient" && !pending.current) {
      const st = useSimStore.getState();
      if (!st.patient) return;
      pending.current = {
        startedAt: Date.now(),
        leg1: [],
        leg2: [],
        leg1Planned: null,
        leg2Planned: null,
        routingMode: null,
        sceneArrival: null,
        saved: false,
      };
    }
    if (phase === "pickup" && pending.current) {
      const st = useSimStore.getState();
      pending.current.sceneArrival = Date.now();
      if (st.routeLatLngs.length > 1) pending.current.leg1 = flatten(st.routeLatLngs);
    }
  }, [phase]);

  // freeze each leg's driven geometry while that leg is active
  useEffect(() => {
    const p = pending.current;
    if (!p || route.length < 2) return;
    if (phase === "to-patient") p.leg1 = flatten(route);
    else if (phase === "to-hospital") p.leg2 = flatten(route);
  }, [route, phase]);

  // planned (A*) distance per leg, before any reroute
  useEffect(() => {
    const p = pending.current;
    if (!p || !routeDebug) return;
    if (routeDebug.leg === "to-patient" && p.leg1Planned === null) p.leg1Planned = routeDebug.roadDistanceM;
    if (routeDebug.leg === "to-hospital" && p.leg2Planned === null) p.leg2Planned = routeDebug.roadDistanceM;
    p.routingMode = routeDebug.mode;
  }, [routeDebug]);

  useEffect(() => {
    if (phase !== "complete" && phase !== "error") return;
    const p = pending.current;
    if (!p || p.saved) return;
    p.saved = true;
    pending.current = null;

    const st = useSimStore.getState();
    const metrics = st.metrics;
    const status = st.status;
    const patient = st.patient;
    const hospital = st.selectedHospital;
    const dispatchHospital = st.dispatchHospital;
    if (!metrics || !status || !patient) return;

    const complete = phase === "complete";
    const algorithm = p.routingMode ? modeLabel(p.routingMode) : status.routingMode;
    const ctrl = getController();
    const vehicles = ctrl.traffic?.vehicles ?? [];
    const edges = ctrl.graph?.edges ?? [];
    const speed = mean(vehicles.map((v) => v.speed * 3.6));
    const density = mean(edges.map((e) => e.density * 100));
    const waitSec =
      (metrics.legs.toPatient?.signalWaitTime ?? 0) + (metrics.legs.toHospital?.signalWaitTime ?? 0);

    const leg1 = metrics.legs.toPatient;
    const leg2 = metrics.legs.toHospital;
    const plannedBoth =
      p.leg1Planned !== null || p.leg2Planned !== null
        ? (p.leg1Planned ?? 0) + (p.leg2Planned ?? 0)
        : null;
    const treatment = hospital?.treatment;
    const geometry: RunGeometry = { leg1: p.leg1, leg2: p.leg2 };
    const runStatus: RunStatus = complete ? (leg2 ? "COMPLETED" : "PARTIAL") : "FAILED";
    const completedAt = Date.now();
    const hospitalArrival =
      complete && metrics.totalTime > 0 ? p.startedAt + metrics.totalTime * 1000 : null;

    const row = saveRun({
      createdAt: completedAt,
      status: runStatus,
      simulationDurationSec: metrics.totalTime,
      area: STUDY_CITY,
      latitude: patient.lat,
      longitude: patient.lng,

      caseId: st.activeEmergencyId,
      accidentLatitude: patient.lat,
      accidentLongitude: patient.lng,
      accidentLocation: `${STUDY_CITY} · map-selected incident point`,
      severity: status.criticality,
      emergencyType: st.emergencyText || "—",

      evId: status.ambulanceId,
      dispatchLocation: dispatchHospital?.name ?? status.homeHospitalName ?? "N/A",
      dispatchLatitude: dispatchHospital?.lat ?? null,
      dispatchLongitude: dispatchHospital?.lng ?? null,
      dispatchTime: p.startedAt,
      sceneArrivalTime: p.sceneArrival,
      hospitalArrivalTime: hospitalArrival,
      sceneTravelTimeSec: leg1?.travelTime ?? (metrics.responseTime || null),
      hospitalTravelTimeSec: leg2?.travelTime ?? null,
      totalTravelTimeSec: metrics.totalTime || null,

      hospitalName: hospital?.name ?? status.hospitalName,
      hospitalLatitude: hospital?.lat ?? null,
      hospitalLongitude: hospital?.lng ?? null,
      hospitalDistanceM: leg2?.distance ?? null,
      hospitalSuitability: treatment ? `${treatment.level}${treatment.reason ? ` — ${treatment.reason}` : ""}` : null,

      traffic: {
        averageSpeedKmh: speed,
        densityPct: density,
        activeVehicles: vehicles.length > 0 ? vehicles.length : null,
        congestionLevel: congestionLabel(density),
        averageQueueLength: null,
        trafficThroughput: null,
        intersectionWaitSec: waitSec,
        gridlockEvents: null,
        downstreamBlockages: null,
        reroutingCount: metrics.reroutes,
      },

      routing: {
        algorithm,
        initialRouteDistanceM: plannedBoth,
        actualRouteDistanceM: ctrl.routeDistanceTraveled || null,
        totalTravelTimeSec: metrics.totalTime || null,
        reroutes: metrics.reroutes,
        congestionAvoidancePct: null,
        completion: runStatus,
        leg1DistanceM: leg1?.distance ?? null,
        leg2DistanceM: leg2?.distance ?? null,
      },

      gridlock: { events: null, clearanceRatePct: null, resolutionTimeSec: null },
      downstream: { blockages: null, clearanceTimeSec: null, vehiclesReleased: null },

      final: {
        emergencyTripCompleted: complete,
        hospitalReached: complete && !!leg2,
        collisionFree: null,
        overallSuccess: complete,
      },

      routeGeometry: geometry,
      networkSource: status.networkSource,
      routingMode: algorithm,
      blockedRoads: status.blockedRoads,
    });

    toast.success(
      complete
        ? `Simulation completed and saved as ${row.runId}`
        : `Simulation ended without completing — saved as ${row.runId} (failed)`,
      { description: "Open Run History to review every stored run." },
    );
  }, [phase]);

  return null;
}
