import { useEffect, useRef, useState } from "react";
import { FastForward, MapPin, Pause, Play, Radar, Route as RouteIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import MapPicker from "@/components/cotve/MapPicker";
import DispatchPanel from "@/components/cotve/DispatchPanel";
import FleetPanel from "@/components/cotve/FleetPanel";
import EmergencyDatasetPanel from "@/components/cotve/EmergencyDatasetPanel";
import RunHistoryRecorder from "@/components/cotve/RunHistoryRecorder";
import DashboardPanel from "@/components/cotve/DashboardPanel";
import SimViewAmbulance from "@/components/cotve/SimViewAmbulance";
import SimViewSignals from "@/components/cotve/SimViewSignals";
import SimViewTraffic from "@/components/cotve/SimViewTraffic";
import { PageHeading } from "@/components/cotve/studio/StudioShell";
import { getController } from "@/lib/cotve/simulation";
import { routePolyline } from "@/lib/cotve/network";
import { toLatLng } from "@/lib/cotve/geo";
import { useSimStore } from "@/lib/cotve/store";
import { newEmergency } from "@/lib/cotve/emergencies";

/** Drives the shared SimulationController from requestAnimationFrame and
 * syncs a UI snapshot into the store at 4 Hz. */
function useSimulationLoop() {
  const raf = useRef(0);
  useEffect(() => {
    const ctrl = getController();
    let last = performance.now();
    let accum = 0;
    let lastRoute: unknown = null;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      ctrl.tick(dt);
      accum += dt;
      if (accum >= 0.25) {
        accum = 0;
        const st = useSimStore.getState();
        if (ctrl.currentRoute !== lastRoute) {
          lastRoute = ctrl.currentRoute;
          const pts: [number, number][] =
            ctrl.currentRoute && ctrl.projection
              ? routePolyline(ctrl.graph, ctrl.currentRoute.edgeIds).map((p) => {
                  const ll = toLatLng(ctrl.projection, p.x, p.y);
                  return [ll.lat, ll.lng] as [number, number];
                })
              : [];
          st.set({
            routeLatLngs: pts,
            // the SAME path A* planned (nodeIds → edge geometry)
            routeDebug: ctrl.routeDebug(),
            patientAccessLatLng:
              ctrl.patientAccessXY() && ctrl.projection
                ? (() => {
                    const p = ctrl.patientAccessXY()!;
                    const ll = toLatLng(ctrl.projection, p.x, p.y);
                    return [ll.lat, ll.lng] as [number, number];
                  })()
                : null,
            hospitalAccessLatLng:
              ctrl.hospitalAccessXY() && ctrl.projection
                ? (() => {
                    const p = ctrl.hospitalAccessXY()!;
                    const ll = toLatLng(ctrl.projection, p.x, p.y);
                    return [ll.lat, ll.lng] as [number, number];
                  })()
                : null,
          });
        }
        st.set({
          status: ctrl.status(),
          metrics: ctrl.metrics,
          events: [...ctrl.events],
          // map + roster read the SAME simulation units (one source of truth)
          fleet: ctrl.fleetView(),
          routeDebug: ctrl.routeDebug(),
        });
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, []);
}

function NumberedCard({
  number,
  title,
  subtitle,
  children,
}: {
  number: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#eceef5] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center gap-3 px-5 py-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fef2f2] text-[11px] font-semibold text-[#dc2626]">
          {number}
        </span>
        <div>
          <h2 className="text-[14px] font-semibold text-slate-800">{title}</h2>
          <p className="text-[11.5px] text-slate-400">{subtitle}</p>
        </div>
      </div>
      <div className="px-5 pb-5">{children}</div>
    </section>
  );
}

function FootChip({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">{label}</div>
      <div className={`truncate text-[12px] ${mono ? "font-mono" : ""} text-slate-700`}>{value}</div>
    </div>
  );
}

export default function StudioSimulation() {
  useSimulationLoop();
  const status = useSimStore((s) => s.status);
  const setStore = useSimStore((s) => s.set);
  const emergencies = useSimStore((s) => s.emergencies);
  const activeEmergencyId = useSimStore((s) => s.activeEmergencyId);
  const fleet = useSimStore((s) => s.fleet);
  const [simName, setSimName] = useState("Emergency response");
  const [placeMode, setPlaceMode] = useState(true);

  // always keep at least one emergency slot with one of them active
  useEffect(() => {
    const st = useSimStore.getState();
    if (st.emergencies.length === 0) {
      const e = newEmergency(1);
      st.set({ emergencies: [e], activeEmergencyId: e.id });
    } else if (!st.emergencies.some((x) => x.id === st.activeEmergencyId)) {
      st.set({ activeEmergencyId: st.emergencies[0].id });
    }
  }, []);

  const activate = (id: string) => {
    const st = useSimStore.getState();
    const e = st.emergencies.find((x) => x.id === id);
    if (!e) return;
    const phase = getController().phase;
    const idle = phase === "idle" || phase === "complete" || phase === "error";
    const next = e.lat != null && e.lng != null ? { lat: e.lat, lng: e.lng } : null;
    const changed = st.patient?.lat !== next?.lat || st.patient?.lng !== next?.lng;
    st.set({
      activeEmergencyId: id,
      patient: next,
      ...(idle && changed
        ? {
            selectedHospital: null,
            dispatchHospital: null,
            routeLatLngs: [],
            patientAccessLatLng: null,
            hospitalAccessLatLng: null,
            blockedPolys: [],
            classification: null,
            saved: false,
          }
        : {}),
    });
  };

  const setCount = (n: number) => {
    const st = useSimStore.getState();
    const list = [...st.emergencies];
    while (list.length < n) list.push(newEmergency(list.length + 1));
    while (list.length > n) list.pop();
    st.set({ emergencies: list });
    activate(list.some((e) => e.id === st.activeEmergencyId) ? st.activeEmergencyId! : list[0].id);
  };

  const ctrl = getController();
  const running = !ctrl.paused && status?.phase !== "complete";
  const phase = status?.phase ?? "idle";
  const speedKmh = (ctrl.live.ambulance?.speed ?? 0) * 3.6;

  const distPatient =
    phase === "pickup"
      ? "at patient"
      : phase === "to-patient" && status?.remainM != null
        ? `${status.remainM.toFixed(0)} m`
        : phase === "to-hospital" || phase === "complete"
          ? "picked up"
          : "—";
  const distHospital =
    phase === "to-hospital" && status?.remainM != null
      ? `${status.remainM.toFixed(0)} m`
      : phase === "complete"
        ? "arrived"
        : "—";

  return (
    <div className="flex min-h-full flex-col">
      {/* saves one Run History record per finished simulation (renders nothing) */}
      <RunHistoryRecorder />
      <div className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8">
        <PageHeading
          eyebrow="Live simulation"
          title="Emergency dispatch"
          subtitle="Choose one to three emergencies. They will share one simulation clock and visualization workspace."
        />

        <div className="mt-7 grid gap-4 lg:grid-cols-[360px_1fr]">
          {/* ---------------- left column ---------------- */}
          <div className="space-y-4">
            <section className="rounded-2xl border border-[#eceef5] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <label className="text-[12px] text-slate-500">Number of emergencies</label>
              <Select value={String(emergencies.length || 1)} onValueChange={(v) => setCount(Number(v))}>
                <SelectTrigger className="mt-1.5 h-10 w-full rounded-lg border-[#e6e8f1] bg-white text-[13px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n} emergenc{n === 1 ? "y" : "ies"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="mt-2 space-y-1">
                {emergencies.map((e, i) => {
                  const active = e.id === activeEmergencyId;
                  const placed = e.lat != null && e.lng != null;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => activate(e.id)}
                      className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-[11px] ${
                        active
                          ? "border-red-400 bg-red-50/60 ring-1 ring-red-100"
                          : "border-[#eceef5] hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[10px] font-semibold ${
                          active ? "bg-red-600 text-white" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-slate-700">{e.label}</span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">
                        {placed ? `${e.lat!.toFixed(4)}, ${e.lng!.toFixed(4)}` : "no location"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <label className="mt-4 block text-[12px] text-slate-500">Simulation name</label>
              <Input
                value={simName}
                onChange={(e) => setSimName(e.target.value)}
                className="mt-1.5 h-10 rounded-lg border-[#e6e8f1] text-[13px]"
              />

              <div className="mt-3 flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPlaceMode(true)}
                  className={`h-9 flex-1 rounded-lg border-[#e6e8f1] text-[12px] ${
                    placeMode ? "bg-white font-semibold text-slate-800" : "text-slate-500"
                  }`}
                >
                  Place manually
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPlaceMode(false)}
                  className={`h-9 flex-1 rounded-lg border-[#e6e8f1] text-[12px] ${
                    !placeMode ? "bg-white font-semibold text-slate-800" : "text-slate-500"
                  }`}
                >
                  Select from dataset
                </Button>
              </div>

              <div className="mt-4 h-[320px]">
                <MapPicker />
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                {placeMode
                  ? "Click the map to place the active emergency. Pick another slot above to place the next one."
                  : "Upload a dataset of emergencies and place a row into the active slot."}
              </p>

              {!placeMode && (
                <div className="mt-2">
                  <EmergencyDatasetPanel />
                </div>
              )}
            </section>

            <DispatchPanel />

            <FleetPanel />

            <div className="h-[520px]">
              <DashboardPanel />
            </div>
          </div>

          {/* ---------------- right column ---------------- */}
          <div className="space-y-4">
            <section className="rounded-2xl border border-[#eceef5] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-2 text-[12.5px] font-medium text-slate-700">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      phase === "error" ? "bg-red-500" : phase === "idle" ? "bg-red-400" : "bg-emerald-500"
                    }`}
                  />
                  {phase === "idle" ? "Standby" : phase === "error" ? "Error" : phase.replace("-", " ")}
                </span>
                <span className="text-[12px] text-slate-400">n/a</span>
                <span className="text-[12px] text-slate-400">
                  Time: <span className="font-mono">{status ? `${status.t.toFixed(1)}s` : "—"}</span>
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    className="flex h-8 items-center gap-1 rounded-lg border border-[#e6e8f1] px-2.5 text-[11.5px] text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    disabled={!status || phase === "idle" || phase === "complete"}
                    onClick={() => {
                      const controller = getController();
                      controller.paused = !controller.paused;
                      setStore({});
                    }}
                  >
                    {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {running ? "Pause" : "Resume"}
                  </button>
                  {[1, 2, 4].map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        getController().speedMult = m;
                        setStore({});
                      }}
                      className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] ${
                        ctrl.speedMult === m
                          ? "border-[#dc2626] bg-[#dc2626] text-white"
                          : "border-[#e6e8f1] text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      <FastForward className="h-3 w-3" />
                      {m}×
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <NumberedCard number="01" title="Journey" subtitle="Three-dimensional vehicle journey">
              <div className="h-[420px]">
                <SimViewAmbulance />
              </div>
            </NumberedCard>

            <NumberedCard number="02" title="Recovery" subtitle="Recovery and response view">
              <div className="h-[420px]">
                <SimViewSignals />
              </div>
            </NumberedCard>

            <NumberedCard number="03" title="Traffic & signals" subtitle="Watch the traffic flow and the traffic lights">
              <div className="h-[420px]">
                <SimViewTraffic />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <FootChip label="Avg speed" value={`${speedKmh.toFixed(0)} km/h`} mono />
                <FootChip
                  label="Priority requests"
                  value={status ? `${ctrl.metrics?.signalRequests ?? 0}` : "—"}
                  mono
                />
                <FootChip label="Reroutes" value={status ? `${status.reroutes}` : "—"} mono />
                <FootChip
                  label="Network"
                  value={status ? `${status.networkSource === "osm" ? "OSM roads" : "—"} · ${fleet.length} units` : "—"}
                />
              </div>
            </NumberedCard>
          </div>
        </div>
      </div>

      {/* ---------------- sticky metrics strip ---------------- */}
      <footer className="sticky bottom-0 z-20 border-t border-[#ebeef5] bg-white/95 px-6 py-3 backdrop-blur">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4 lg:grid-cols-9">
          <FootChip
            label="Emergencies"
            value={`${emergencies.filter((e) => e.lat != null).length}/${emergencies.length} placed`}
          />
          <FootChip label="Status" value={status?.ambulanceStatus ?? "Standby"} />
          <FootChip label="Speed" value={`${speedKmh.toFixed(0)} km/h`} mono />
          <FootChip label="To patient" value={distPatient} mono />
          <FootChip
            label="Pickup"
            value={phase === "pickup" ? "loading…" : phase === "to-hospital" || phase === "complete" ? "done" : "—"}
          />
          <FootChip label="To hospital" value={distHospital} mono />
          <FootChip
            label="Route"
            value={status ? `${status.routingMode} · ${status.progressPct.toFixed(0)}%` : "—"}
            mono
          />
          <FootChip
            label="Signal priority"
            value={status?.priorityStatus ?? "—"}
          />
          <FootChip label="Roads blocked" value={status ? `${status.blockedRoads} · ${status.reroutes} reroutes` : "—"} />
        </div>
        <div className="mx-auto mt-2 flex max-w-[1500px] items-center gap-2 text-[10.5px] text-slate-400">
          <RouteIcon className="h-3 w-3" />
          GNN + PPO routing · route-specific signal preemption · all movement is simulated
          <Radar className="ml-auto h-3 w-3" />
        </div>
      </footer>
    </div>
  );
}
