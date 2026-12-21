import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Download, ListOrdered } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageHeading, Panel } from "@/components/cotve/studio/StudioShell";
import { ProgressRing } from "@/components/cotve/results/ProgressRing";
import { useSimStore } from "@/lib/cotve/store";
import { getController } from "@/lib/cotve/simulation";
import { listTrips, type TripRecord } from "@/lib/cotve/localRecords";
import type { LegMetrics, TripMetrics } from "@/lib/cotve/types";

function fmt(v: number | null | undefined, digits = 1): string {
  return v === null || v === undefined || v < 0 ? "—" : `${v.toFixed(digits)} s`;
}
function km(m: number | null | undefined): string {
  return m === null || m === undefined ? "—" : `${(m / 1000).toFixed(2)} km`;
}
function pct(part: number, whole: number): number | null {
  return whole > 0 ? (part / whole) * 100 : null;
}

/** Small wrapper so every chart shares the same frame and spacing. */
function ChartCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#eef0f6] bg-white px-3 pb-2 pt-3">
      <div className="px-1">
        <div className="text-[11.5px] font-semibold text-slate-700">{title}</div>
        <div className="text-[10.5px] leading-snug text-slate-400">{hint}</div>
      </div>
      <div className="mt-2 h-[190px]">{children}</div>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-[#eef0f6] bg-[#fbfcfe] px-4 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-400">{label}</div>
      <div className="mt-1.5 font-mono text-[16px] font-semibold leading-none text-slate-800">{value}</div>
      {hint && <div className="mt-1 text-[10.5px] leading-snug text-slate-400">{hint}</div>}
    </div>
  );
}

const RING_GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";

/** Every ring value is nullable: null means "this engine does not measure it". */
type RingValues = {
  systemSuccess: number | null;
  routingSuccess: number | null;
  routeSuccess: number | null;
  congestionAvoidance: number | null;
  gridlockDetection: number | null;
  gridlockClearance: number | null;
  downstreamClearance: number | null;
  unsafeEntryPrevention: number | null;
  routeCompletion: number | null;
  successfulTrips: number | null;
  ppoDecisionSuccess: number | null;
  collisionFree: number | null;
  jainPercent: number | null;
  jainValue: number | null;
};

export default function StudioResults() {
  const storeMetrics = useSimStore((s) => s.metrics);
  const status = useSimStore((s) => s.status);
  const selected = useSimStore((s) => s.selectedHospital);
  const dispatchHospital = useSimStore((s) => s.dispatchHospital);
  const emergency = useSimStore((s) => s.emergencyText);
  const training = useSimStore((s) => s.training);
  const ctrl = getController();

  // The live store only exists in the tab that ran the trip. Opening /results
  // in a fresh tab (or the deployed link) therefore falls back to the most
  // recent trip saved in this browser — otherwise the page would always look
  // empty even though runs have been completed.
  const [lastRecord] = useState<TripRecord | null>(() => listTrips(1)[0] ?? null);
  const restored = useMemo(() => {
    if (storeMetrics && storeMetrics.totalTime > 0) return null;
    const saved = (lastRecord?.metrics ?? null) as TripMetrics | null;
    if (!saved || typeof saved.totalTime !== "number" || saved.totalTime <= 0) return null;
    return { record: lastRecord as TripRecord, metrics: saved };
  }, [storeMetrics, lastRecord]);

  const metrics: TripMetrics | null = restored ? restored.metrics : storeMetrics;
  const live = !restored && !!storeMetrics && storeMetrics.totalTime > 0;
  const complete = live ? status?.phase === "complete" : !!restored;
  const hasResults = !!metrics && metrics.totalTime > 0;
  const emergencyLabel = live ? emergency : (restored?.record.emergencyText ?? emergency);
  const hospitalLabel = live
    ? (selected?.name ?? "—")
    : restored
      ? `${restored.record.hospitalName}${restored.record.hospitalDemo ? " (demo)" : ""}`
      : "—";
  const dispatchLabel = live ? (dispatchHospital?.name ?? "—") : "—";
  const distanceM = live ? ctrl.routeDistanceTraveled : (restored?.record.totalDistanceM ?? 0);
  const routingMode = live ? (status?.routingMode ?? "—") : (restored?.record.routingMode ?? "—");

  /**
   * Percentages are derived ONLY from values this run actually reported.
   * Anything the engine does not compute stays `null` and renders as N/A.
   */
  const rings = useMemo<RingValues>(() => {
    if (!metrics || metrics.totalTime <= 0) {
      return {
        systemSuccess: null,
        routingSuccess: null,
        routeSuccess: null,
        congestionAvoidance: null,
        gridlockDetection: null,
        gridlockClearance: null,
        downstreamClearance: null,
        unsafeEntryPrevention: null,
        routeCompletion: null,
        successfulTrips: null,
        ppoDecisionSuccess: null,
        collisionFree: null,
        jainPercent: null,
        jainValue: null,
      };
    }
    const legs: LegMetrics[] = [metrics.legs.toPatient, metrics.legs.toHospital].filter(
      (l): l is LegMetrics => l !== null,
    );
    const planned = legs.length;
    // a leg counts as routed once it actually drove metres on the OSM graph
    const routed = legs.filter((l) => l.distance > 0).length;
    const ppoSteps = legs.reduce((a, l) => a + l.ppoSteps, 0);
    const invalidActions = legs.reduce((a, l) => a + l.invalidActions, 0);
    const ppoRouted = /ppo/i.test(routingMode);
    const tripsCompleted = complete ? 1 : 0;
    // Phantom Green Light: an emergency priority request refused because the
    // receiving link had less than one PCU free (downstream PCU storage check)
    const prevented = metrics.phantomGreenPrevented ?? 0;
    const requests = metrics.signalRequests;
    return {
      // completed journeys / journeys dispatched (this record is one journey)
      systemSuccess: pct(tripsCompleted, 1),
      // legs that were planned on a valid OSM route / legs attempted
      routingSuccess: pct(routed, planned),
      // legs that reached their destination / legs planned
      routeSuccess: complete ? pct(planned, planned) : pct(routed, planned),
      // the engine discards per-segment density once a leg ends
      congestionAvoidance: null,
      gridlockDetection: null,
      gridlockClearance: null,
      // priority requests granted with downstream receiving space free, over all
      // priority approaches (granted + refused). Refused ones count once.
      downstreamClearance: requests > 0 || prevented > 0
        ? pct(requests, requests + prevented)
        : null,
      unsafeEntryPrevention: null,
      routeCompletion: complete ? pct(planned, planned) : pct(routed, planned),
      successfulTrips: pct(tripsCompleted, 1),
      // only a PPO rollout produces PPO decisions — an A* leg is not one
      ppoDecisionSuccess: ppoRouted && ppoSteps > 0 ? (1 - invalidActions / ppoSteps) * 100 : null,
      collisionFree: null,
      jainPercent: null,
      jainValue: null,
    };
  }, [metrics, complete, routingMode]);

  const traffic = useMemo(() => {
    if (!live) {
      // traffic is a live snapshot; a saved trip does not keep the vehicle set
      return {
        live: false,
        vehicles: 0,
        edges: 0,
        speedByKind: [] as { name: string; kmh: number }[],
        meanDensity: 0,
        densityBuckets: [] as { name: string; edges: number }[],
        avgSpeed: 0,
        stoppedAtRed: 0,
        redLightCrossings: 0,
      };
    }
    const vehicles = ctrl.traffic?.vehicles ?? [];
    const edges = ctrl.graph?.edges ?? [];
    const byKind = new Map<string, { total: number; count: number }>();
    for (const v of vehicles) {
      const row = byKind.get(v.kind) ?? { total: 0, count: 0 };
      row.total += v.speed * 3.6;
      row.count += 1;
      byKind.set(v.kind, row);
    }
    const speedByKind = [...byKind.entries()].map(([kind, r]) => ({
      name: kind.replace("-", " ").replace(/^\w/, (c) => c.toUpperCase()),
      kmh: r.count ? Number((r.total / r.count).toFixed(1)) : 0,
    }));
    const meanDensity = edges.length ? edges.reduce((a, e) => a + e.density, 0) / edges.length : 0;
    const buckets = [0, 0, 0, 0, 0];
    for (const e of edges) buckets[Math.min(4, Math.floor(e.density * 5))] += 1;
    const densityBuckets = ["0–20%", "20–40%", "40–60%", "60–80%", "80–100%"].map((name, i) => ({
      name,
      edges: buckets[i],
    }));
    const avgSpeed = vehicles.length ? vehicles.reduce((a, v) => a + v.speed * 3.6, 0) / vehicles.length : 0;
    const report = ctrl.traffic ? ctrl.traffic.trafficReport() : null;
    return {
      live: true,
      vehicles: vehicles.length,
      edges: edges.length,
      speedByKind,
      meanDensity,
      densityBuckets,
      avgSpeed,
      stoppedAtRed: report?.stoppedAtRed ?? 0,
      redLightCrossings: report?.redLightCrossings ?? 0,
    };
  }, [ctrl, live]);

  // Unsafe intersection entry prevention: simulated vehicles that reached a red
  // stop line / red-light crossings counted by the traffic simulator
  const unsafeEntryRate =
    traffic.live && traffic.stoppedAtRed + traffic.redLightCrossings > 0
      ? (100 * traffic.stoppedAtRed) / (traffic.stoppedAtRed + traffic.redLightCrossings)
      : null;

  const legData = useMemo(() => {
    if (!metrics) return [];
    const rows: { name: string; km: number; seconds: number }[] = [];
    if (metrics.legs.toPatient) {
      rows.push({
        name: "To patient",
        km: Number((metrics.legs.toPatient.distance / 1000).toFixed(2)),
        seconds: Number(metrics.legs.toPatient.travelTime.toFixed(1)),
      });
    }
    if (metrics.legs.toHospital) {
      rows.push({
        name: "To hospital",
        km: Number((metrics.legs.toHospital.distance / 1000).toFixed(2)),
        seconds: Number(metrics.legs.toHospital.travelTime.toFixed(1)),
      });
    }
    return rows;
  }, [metrics]);

  const phaseData = useMemo(() => {
    if (!metrics) return [];
    return [
      { name: "Response", seconds: Number(metrics.responseTime.toFixed(1)) },
      { name: "Pickup", seconds: Number(metrics.pickupDuration.toFixed(1)) },
      { name: "Transport", seconds: Number(metrics.transportTime.toFixed(1)) },
    ];
  }, [metrics]);

  const signalData = useMemo(() => {
    if (!metrics) return [];
    return [
      { name: "Requests", value: metrics.signalRequests },
      { name: "Activations", value: metrics.signalActivations },
      { name: "Restorations", value: metrics.signalRestorations },
    ];
  }, [metrics]);

  const rewardData = useMemo(
    () => (training?.rewardCurve ?? metrics?.ppoRewardCurve ?? []).map((r, i) => ({ ep: i, reward: r })),
    [training, metrics],
  );

  // saved trips keep the reward curve but not the training object, so the
  // reported mean is recomputed from the same curve the chart plots
  const finalMeanReward = useMemo(() => {
    if (training) return training.finalMeanReward;
    if (rewardData.length === 0) return null;
    const tail = rewardData.slice(-10).map((r) => r.reward);
    return tail.reduce((a, b) => a + b, 0) / tail.length;
  }, [training, rewardData]);

  const totalLegDistance = (metrics?.legs.toPatient?.distance ?? 0) + (metrics?.legs.toHospital?.distance ?? 0);
  const totalSignalWait = (metrics?.legs.toPatient?.signalWaitTime ?? 0) + (metrics?.legs.toHospital?.signalWaitTime ?? 0);

  const exportCsv = () => {
    if (!metrics) return;
    const rows: string[][] = [
      ["metric", "value", "unit"],
      ["emergency", emergencyLabel, ""],
      ["hospital", hospitalLabel, ""],
      ["network_source", status?.networkSource ?? "", ""],
      ["response_time", metrics.responseTime.toFixed(1), "s"],
      ["pickup_duration_simulated", metrics.pickupDuration.toFixed(1), "s"],
      ["transport_time", metrics.transportTime.toFixed(1), "s"],
      ["total_journey_time", metrics.totalTime.toFixed(1), "s"],
      ["distance_traveled", distanceM.toFixed(0), "m"],
      ["signal_priority_requests", String(metrics.signalRequests), ""],
      ["signal_priority_activations", String(metrics.signalActivations), ""],
      ["signal_restorations", String(metrics.signalRestorations), ""],
      ["relevant_intersections", String(metrics.relevantIntersections), ""],
      ["ppo_episodes_quicktrain", String(metrics.ppoEpisodes), ""],
      ["ppo_routing_mode", routingMode, ""],
      ["criticality", status?.criticality ?? "", ""],
      ["blockage_events", String(metrics.blockageEvents), ""],
      ["reroutes", String(metrics.reroutes), ""],
      ["baseline_dijkstra_est_time", metrics.baseline?.dijkstraTime?.toFixed(1) ?? "", "s"],
      ["baseline_astar_est_time", metrics.baseline?.astarTime?.toFixed(1) ?? "", "s"],
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "cotve_trip_metrics.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1150px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeading
        eyebrow="Analysis"
        title="Simulation results"
        subtitle="Percentage indicators are computed from the completed run; metrics this engine does not measure are marked N/A."
        action={
          <button
            onClick={exportCsv}
            disabled={!hasResults}
            className="flex h-10 items-center gap-2 rounded-lg border border-[#e6e8f1] bg-white px-4 text-[12.5px] font-medium text-slate-600 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-slate-50 disabled:opacity-45"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
        }
      />

      {!hasResults || !metrics ? (
        <Panel title="Results" subtitle="Select or complete a simulation to view its results." className="mt-7">
          <div className="flex h-[360px] flex-col items-center justify-center text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#eceef5] bg-white">
              <ListOrdered className="h-4.5 w-4.5 text-slate-300" />
            </span>
            <div className="mt-3 text-[13px] font-medium text-slate-600">No results available</div>
            <p className="mt-1 max-w-md text-[12px] leading-relaxed text-slate-400">
              No completed run was found in this browser yet. Results are saved automatically when a journey finishes, and
              this page then restores the most recent one. No metrics are estimated or generated here.
            </p>
            <Link
              to="/simulation"
              className="mt-4 flex h-9 items-center gap-2 rounded-lg bg-[#dc2626] px-4 text-[12.5px] font-semibold text-white hover:bg-[#b91c1c]"
            >
              Run a simulation
            </Link>
          </div>
        </Panel>
      ) : (
        <div className="mt-7 space-y-5">
          {/* ---------------- summary strip ---------------- */}
          <section className="rounded-2xl border border-[#eceef5] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
              {[
                ["Emergency", emergencyLabel || "—"],
                ["Treatment hospital", hospitalLabel],
                ["Dispatched from", dispatchLabel],
                ["Routing", routingMode],
                ["Journey", fmt(metrics.totalTime)],
                ["Distance", km(distanceM)],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</div>
                  <div className="mt-0.5 max-w-[240px] truncate text-[12.5px] font-medium text-slate-700">{value}</div>
                </div>
              ))}
            </div>
            {restored && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#f1f3f8] pt-3 text-[11px] text-slate-400">
                <span className="rounded-full bg-[#f3f6fb] px-2 py-0.5 font-medium text-slate-500">
                  Most recent saved run · {new Date(restored.record.createdAt).toLocaleString()}
                </span>
                <span>
                  Restored from this browser's trip records — <Link to="/simulation" className="font-medium text-[#dc2626] hover:underline">run a new simulation</Link> to refresh it.
                </span>
              </div>
            )}
          </section>

          {/* ---------------- overall system performance ---------------- */}
          <Panel
            title="Overall system performance"
            subtitle="Journey-level outcome for this run"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ProgressRing
                value={rings.systemSuccess}
                title="Overall System Success Rate"
                subtitle={complete ? "Journey completed end to end" : "Journey not completed"}
              />
              <ProgressRing
                value={rings.routingSuccess}
                title="Overall Routing Success Rate"
                subtitle="Legs planned on the real OSM graph"
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Kpi label="Average emergency response time" value={fmt(metrics.responseTime)} hint="Dispatch → patient road access" />
              <Kpi label="Average total travel time" value={fmt(metrics.totalTime)} hint="Response + simulated pickup + transport" />
              <Kpi label="Average ambulance waiting time" value={fmt(totalSignalWait)} hint="Signal wait across both legs" />
            </div>
          </Panel>

          {/* ---------------- routing ---------------- */}
          <Panel title="Routing performance" subtitle="Shortest OSM road-distance routing">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ProgressRing
                value={rings.routeSuccess}
                title="Route Success Rate"
                subtitle="Legs that reached their destination"
              />
              <ProgressRing
                value={rings.congestionAvoidance}
                title="Congestion Avoidance Rate"
                inactiveReason="Per-segment congestion of a finished leg is not retained"
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <ChartCard title="Travel time by leg" hint="Simulated seconds actually driven on each leg">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={legData} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef0f6" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                    <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" width={46} unit="s" />
                    <Tooltip formatter={(v: number | string) => `${Number(v).toFixed(1)} s`} />
                    <Bar dataKey="seconds" fill="#0ea5e9" radius={4} name="driven" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title="Route distance by leg" hint="Metres driven per leg, summed from the OSM segments traversed">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={legData} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef0f6" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                    <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" width={46} unit="km" />
                    <Tooltip formatter={(v: number | string) => `${Number(v).toFixed(2)} km`} />
                    <Bar dataKey="km" fill="#dc2626" radius={4} name="distance" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Kpi label="Actual road distance" value={km(totalLegDistance)} hint="Sum of traversed OSM segments" />
              <Kpi label="Rerouting count" value={String(metrics.reroutes)} hint={`${metrics.blockageEvents} blockage event(s)`} />
              <Kpi label="Patient access distance" value={`${metrics.patientAccessDistance.toFixed(0)} m`} hint="Selected point → road access" />
            </div>
          </Panel>

          {/* ---------------- gridlock ---------------- */}
          <Panel
            title="Gridlock detection & clearance"
            subtitle="Spillback check on every emergency priority approach: a green is refused when the receiving link has less than one PCU free"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ProgressRing
                value={rings.gridlockDetection}
                title="Gridlock Detection Accuracy"
                inactiveReason="No labelled ground truth exists; the spillback detector is simulated"
              />
              <ProgressRing
                value={rings.gridlockClearance}
                title="Gridlock Clearance Success Rate"
                inactiveReason="Clearance is preventive (green withheld); later queue dissipation is not tracked"
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi
                label="Traffic density"
                value={traffic.live ? `${(traffic.meanDensity * 100).toFixed(1)}%` : "—"}
                hint={traffic.live ? "Mean edge congestion right now" : "Live snapshot only"}
              />
              <Kpi
                label="Simulated vehicles"
                value={traffic.live ? String(traffic.vehicles) : "—"}
                hint={traffic.live ? `${traffic.edges} directed segments` : "Live snapshot only"}
              />
              <Kpi
                label="Average vehicle speed"
                value={traffic.live ? `${traffic.avgSpeed.toFixed(1)} km/h` : "—"}
                hint={traffic.live ? "Across all simulated vehicles" : "Live snapshot only"}
              />
              <Kpi
                label="Phantom greens prevented"
                value={String(metrics.phantomGreenPrevented ?? 0)}
                hint="Green refused with downstream link below 1 PCU free; one count per approach"
              />
            </div>
          </Panel>

          {/* ---------------- downstream clearance ---------------- */}
          <Panel
            title="Downstream clearance"
            subtitle="Emergency green is refused when the receiving link has less than one PCU free (downstream PCU storage check)"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ProgressRing
                value={rings.downstreamClearance}
                title="Downstream Clearance Success Rate"
                subtitle="Priority requests granted with downstream receiving space free"
                inactiveReason="No emergency priority request was made in this run"
              />
              <ProgressRing
                value={unsafeEntryRate ?? rings.unsafeEntryPrevention}
                title="Unsafe Intersection Entry Prevention Rate"
                subtitle="Simulated vehicles held at red stop lines"
                inactiveReason="Needs a live traffic snapshot; saved trips keep no vehicle state"
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Kpi label="Priority granted" value={String(metrics.signalRequests)} hint="Priority requests granted with downstream space free" />
              <Kpi label="Priority refused" value={String(metrics.phantomGreenPrevented ?? 0)} hint="Refused once per approach (downstream below 1 PCU)" />
              <Kpi label="Total approaches" value={String((metrics.signalRequests ?? 0) + (metrics.phantomGreenPrevented ?? 0))} hint="Granted + refused priority approaches" />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Kpi label="Stopped at red (live)" value={traffic.live ? String(traffic.stoppedAtRed) : "—"} hint="Simulated vehicles held at a red stop line" />
              <Kpi label="Red-light crossings (live)" value={traffic.live ? String(traffic.redLightCrossings) : "—"} hint="Vehicles counted crossing on red (0 when rules hold)" />
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
              Ambient vehicles and the ambulance obey the same simulated signal state. A vehicle before the stop line brakes and
              holds on red; a vehicle already past the line clears the junction. The queue-spillback check computes free
              downstream PCU space from the lane-storage model and the simulated vehicles.
            </p>
          </Panel>

          {/* ---------------- dynamic traffic ---------------- */}
          <Panel title="Dynamic traffic" subtitle="Live snapshot of the simulated network at results time">
            {!traffic.live ? (
              <div className="rounded-xl border border-dashed border-[#e8ebf0] bg-[#fbfcfe] px-4 py-8 text-center text-[12px] leading-relaxed text-slate-400">
                Traffic charts need a live network snapshot. This view is restored from a saved trip, which keeps the
                journey metrics but not the simulated vehicle set — run a new simulation to populate them.
              </div>
            ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <ChartCard title="Average speed by vehicle class" hint="km/h, measured from the simulated vehicles">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={traffic.speedByKind} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef0f6" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                    <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" width={46} unit="km/h" />
                    <Tooltip formatter={(v: number | string) => `${Number(v).toFixed(1)} km/h`} />
                    <Bar dataKey="kmh" fill="#7c3aed" radius={4} name="avg speed" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title="Congestion distribution" hint="Directed segments per density band">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={traffic.densityBuckets} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef0f6" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                    <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" width={46} />
                    <Tooltip formatter={(v: number | string) => `${Number(v)} segments`} />
                    <Bar dataKey="edges" fill="#f59e0b" radius={4} name="segments" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
            )}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Kpi label="Intersection waiting time" value={fmt(totalSignalWait)} hint="Ambulance time held at signals" />
              <Kpi label="Average queue length" value="—" hint="Not tracked by the traffic model" />
              <Kpi label="Traffic throughput" value="—" hint="No completed-trip counter per segment" />
            </div>
          </Panel>

          {/* ---------------- ambulance ---------------- */}
          <Panel title="Ambulance performance" subtitle="Response, transport and simulated pickup">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ProgressRing
                value={rings.routeCompletion}
                title="Emergency Route Completion Rate"
                subtitle="Legs delivered on the planned road route"
              />
              <ProgressRing
                value={rings.successfulTrips}
                title="Successful Emergency Trips Rate"
                subtitle="Trips completed / trips dispatched"
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
              <ChartCard title="Journey phase durations" hint="Simulated seconds per phase">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={phaseData} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef0f6" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                    <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" width={46} unit="s" />
                    <Tooltip formatter={(v: number | string) => `${Number(v).toFixed(1)} s`} />
                    <Bar dataKey="seconds" fill="#059669" radius={4} name="duration" />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
              <div className="rounded-xl border border-[#eef0f6] bg-white px-3 pb-3 pt-3">
                <div className="text-[11.5px] font-semibold text-slate-700">Leg breakdown</div>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[300px] text-[12px]">
                    <thead>
                      <tr className="border-b border-[#eceef5] text-left text-[10px] uppercase tracking-wide text-slate-400">
                        <th className="pb-2 font-medium">Leg</th>
                        <th className="pb-2 text-right font-medium">Distance</th>
                        <th className="pb-2 text-right font-medium">Driven</th>
                        <th className="pb-2 text-right font-medium">Wait</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f3f4f9]">
                      {[
                        ["Hospital → patient", metrics.legs.toPatient],
                        ["Patient → hospital", metrics.legs.toHospital],
                      ].map(([label, leg]) => {
                        const l = leg as LegMetrics | null;
                        return (
                          <tr key={label as string}>
                            <td className="py-2 text-slate-700">{label as string}</td>
                            <td className="py-2 text-right font-mono text-slate-600">{l ? km(l.distance) : "—"}</td>
                            <td className="py-2 text-right font-mono text-slate-600">{l ? fmt(l.travelTime) : "—"}</td>
                            <td className="py-2 text-right font-mono text-slate-600">{l ? fmt(l.signalWaitTime) : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-500">
                  <div>
                    Accident → hospital arrival
                    <div className="font-mono text-[12.5px] text-slate-800">
                      {fmt(metrics.pickupDuration + metrics.transportTime)}
                    </div>
                  </div>
                  <div>
                    Emergency response time
                    <div className="font-mono text-[12.5px] text-slate-800">{fmt(metrics.responseTime)}</div>
                  </div>
                </div>
              </div>
            </div>
          </Panel>

          {/* ---------------- GNN + PPO ---------------- */}
          <Panel title="GNN + PPO performance" subtitle="Demonstration-scale in-browser policy training">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <ChartCard
                title="Reward vs episode"
                hint={`${training?.episodes ?? metrics.ppoEpisodes} episodes · ${training?.wallMs ?? "—"} ms`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rewardData} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eef0f6" />
                    <XAxis dataKey="ep" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                    <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" width={46} />
                    <Tooltip formatter={(v: number | string) => Number(v).toFixed(2)} />
                    <Line dataKey="reward" stroke="#0284c7" dot={false} strokeWidth={1.6} name="mean reward" />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
              <div className="grid grid-cols-2 gap-3">
                <Kpi
                  label="Average episode reward"
                  value={finalMeanReward === null ? "—" : finalMeanReward.toFixed(2)}
                  hint="Mean of the last 10 batches"
                />
                <Kpi label="PPO latency" value={training ? `${training.wallMs} ms` : "—"} hint="Quick-train wall clock" />
                <Kpi label="Policy loss" value="—" hint="Not exposed by this PPO implementation" />
                <Kpi label="Value loss" value="—" hint="Not exposed by this PPO implementation" />
              </div>
            </div>
            <div className="mt-4">
              <ProgressRing
                value={rings.ppoDecisionSuccess}
                title="Decision Success Rate"
                inactiveReason="The ambulance is routed by A*, so no PPO rollout steps were recorded"
                className="sm:max-w-[360px]"
              />
            </div>
          </Panel>

          {/* ---------------- Jain's fairness ---------------- */}
          <Panel title="Severity-weighted Jain's fairness" subtitle="Jw ∈ [0, 1]; the ring plots Jw × 100">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr]">
              <ProgressRing
                value={rings.jainPercent}
                title="Severity-Weighted Jain's Fairness"
                exact={rings.jainValue === null ? "Jw = —" : `Jw = ${rings.jainValue.toFixed(2)}`}
                inactiveReason="No fairness index is computed for a single-ambulance trip"
              />
              <div className="flex items-center rounded-xl border border-dashed border-[#e8ebf0] bg-[#fbfcfe] px-4 py-4 text-[11.5px] leading-relaxed text-slate-500">
                Jain's fairness compares how evenly service is shared across competing requests. This run dispatches one
                simulated ambulance, so there is no allocation set to score — the ring stays empty rather than showing an
                invented index.
              </div>
            </div>
          </Panel>

          {/* ---------------- reliability ---------------- */}
          <Panel
            title="Overall system reliability"
            subtitle="Indicators the engine can measure, plus the ones it cannot yet"
            className="border-[#f3eaea]"
          >
            <div className={RING_GRID}>
              <ProgressRing value={rings.systemSuccess} title="System Success" />
              <ProgressRing value={rings.routingSuccess} title="Routing Success" />
              <ProgressRing
                value={rings.gridlockClearance}
                title="Gridlock Clearance"
                inactiveReason="Clearance is preventive; later queue dissipation is not tracked"
              />
              <ProgressRing
                value={rings.downstreamClearance}
                title="Downstream Clearance"
                inactiveReason="No emergency priority request was made in this run"
              />
              <ProgressRing value={rings.routeSuccess} title="Route Success" />
              <ProgressRing
                value={rings.collisionFree}
                title="Collision-Free Operation"
                inactiveReason="Vehicle gaps are enforced by a hard rule; no collision counter is recorded"
              />
            </div>
          </Panel>

          {/* ---------------- final summary ---------------- */}
          <Panel title="Final simulation summary" subtitle="What this run actually reported">
            <div className="space-y-4">
              <p className="text-[12.5px] leading-relaxed text-slate-600">
                {complete ? "Completed" : "Incomplete"} journey for <strong>{emergencyLabel || "the emergency"}</strong> from{" "}
                {live ? <strong>{dispatchLabel}</strong> : "its dispatch hospital"} to <strong>{hospitalLabel}</strong>:{" "}
                {fmt(metrics.responseTime)} response,{" "}
                {fmt(metrics.pickupDuration)} simulated pickup, {fmt(metrics.transportTime)} transport — {fmt(metrics.totalTime)}{" "}
                total over {km(totalLegDistance)} of OSM roads, with {metrics.signalRequests} priority request(s) and{" "}
                {metrics.reroutes} reroute(s). Routing mode: {routingMode}.
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Kpi label="Priority requests / activations" value={`${metrics.signalRequests} / ${metrics.signalActivations}`} />
                <Kpi label="Restorations · intersections" value={`${metrics.signalRestorations} · ${metrics.relevantIntersections}`} />
                <Kpi label="Blockage events · reroutes" value={`${metrics.blockageEvents} · ${metrics.reroutes}`} />
              </div>

              {signalData.length > 0 && (
                <ChartCard title="Signal priority actions" hint="Route-specific preemption events at signalised junctions">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={signalData} margin={{ top: 6, right: 8, left: -22, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#eef0f6" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                      <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" width={46} />
                      <Tooltip formatter={(v: number | string) => `${Number(v)} events`} />
                      <Bar dataKey="value" fill="#dc2626" radius={4} name="events" />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartCard>
              )}

              {metrics.baseline && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-[12.5px]">
                    <thead>
                      <tr className="border-b border-[#eceef5] text-left text-[11px] uppercase tracking-wide text-slate-400">
                        <th className="pb-2 font-medium">Planner</th>
                        <th className="pb-2 text-right font-medium">Est. time</th>
                        <th className="pb-2 text-right font-medium">Distance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f3f4f9]">
                      <tr>
                        <td className="py-2.5 text-slate-700">Dijkstra</td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{fmt(metrics.baseline.dijkstraTime)}</td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{km(metrics.baseline.dijkstraDistance)}</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 text-slate-700">A*</td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{fmt(metrics.baseline.astarTime)}</td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{km(metrics.baseline.astarDistance)}</td>
                      </tr>
                      <tr>
                        <td className="py-2.5 text-slate-700">Simulated ambulance (actual)</td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{fmt(metrics.totalTime)}</td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{km(distanceM)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-slate-400">
                Every number above is reported by the simulation engine for this run — no estimate, sample or random value
                is shown. Times come from synthetic traffic, and the baseline planners are evaluated on the initial
                congestion snapshot.
              </p>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
