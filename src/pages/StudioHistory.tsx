import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Clock,
  History,
  MapPin,
  Search,
  X,
} from "lucide-react";
import { PageHeading, Panel } from "@/components/cotve/studio/StudioShell";
import RunRouteMap from "@/components/cotve/runhistory/RunRouteMap";
import {
  RUN_HISTORY_EVENT,
  listRuns,
  type RunRecord,
  type RunStatus,
} from "@/lib/cotve/runHistory";

type Filter = "ALL" | RunStatus;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "ALL", label: "All runs" },
  { key: "COMPLETED", label: "Completed" },
  { key: "FAILED", label: "Failed" },
  { key: "PARTIAL", label: "Partial" },
];

const BADGE: Record<RunStatus, string> = {
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  PARTIAL: "bg-amber-50 text-amber-700 ring-amber-100",
  FAILED: "bg-red-50 text-red-700 ring-red-100",
};

function StatusBadge({ status }: { status: RunStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] ring-1 ${BADGE[status]}`}
    >
      {status}
    </span>
  );
}

function fmtDateTime(ts: number | null): string {
  if (ts === null) return "N/A";
  return new Date(ts).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtDate(ts: number | null): string {
  if (ts === null) return "N/A";
  return new Date(ts).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtTime(ts: number | null): string {
  if (ts === null) return "N/A";
  return new Date(ts).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" });
}

function dur(sec: number | null | undefined): string {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec <= 0) return "N/A";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

function km(m: number | null | undefined): string {
  return m === null || m === undefined ? "N/A" : `${(m / 1000).toFixed(2)} km`;
}

function pctText(v: number | null): string {
  return v === null ? "N/A" : `${v.toFixed(1)}%`;
}

function coord(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null) return "N/A";
  return `Lat: ${lat.toFixed(6)}   Lon: ${lng.toFixed(6)}`;
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0 border-b border-[#f3f4f9] pb-2 last:border-0">
      <div className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-slate-400">{label}</div>
      <div className={`mt-0.5 break-words text-[12.5px] text-slate-700 ${mono ? "font-mono text-[12px]" : ""}`}>
        {value}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#eef0f6] bg-white px-4 py-3">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{title}</h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function JourneyChain({ run }: { run: RunRecord }) {
  return (
    <div className="space-y-1.5 text-[12px]">
      {[
        {
          label: "DISPATCH",
          name: run.dispatchLocation,
          lat: run.dispatchLatitude,
          lng: run.dispatchLongitude,
          dot: "bg-[#2563eb]",
        },
        {
          label: "ACCIDENT / SCENE",
          name: run.accidentLocation,
          lat: run.accidentLatitude,
          lng: run.accidentLongitude,
          dot: "bg-[#dc2626]",
        },
        {
          label: "HOSPITAL",
          name: run.hospitalName,
          lat: run.hospitalLatitude,
          lng: run.hospitalLongitude,
          dot: "bg-[#059669]",
        },
      ].map((step, i) => (
        <div key={step.label}>
          <div className="flex gap-2.5 rounded-lg border border-[#f1f3f8] bg-[#fbfcfe] px-3 py-2">
            <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${step.dot}`} />
            <div className="min-w-0">
              <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                {step.label}
              </div>
              <div className="truncate text-[12px] font-medium text-slate-700">{step.name || "N/A"}</div>
              <div className="font-mono text-[11px] text-slate-500">{coord(step.lat, step.lng)}</div>
            </div>
          </div>
          {i < 2 && (
            <div className="flex justify-center py-0.5 text-slate-300">
              <ArrowDown className="h-3.5 w-3.5" />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function RunDetails({ run, onClose }: { run: RunRecord; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 px-3 py-6 backdrop-blur-sm sm:px-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Run details for ${run.runId}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[980px] rounded-2xl border border-[#eceef5] bg-[#f8f9fc] shadow-[0_18px_50px_-12px_rgba(16,24,40,0.35)]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-t-2xl border-b border-[#eceef5] bg-white px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#fef2f2]">
              <History className="h-4 w-4 text-[#dc2626]" />
            </span>
            <div>
              <div className="text-[15px] font-semibold tracking-tight text-slate-900">{run.runId}</div>
              <div className="text-[11px] text-slate-400">{fmtDateTime(run.createdAt)}</div>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <StatusBadge status={run.status} />
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#e6e8f1] bg-white text-slate-500 hover:bg-slate-50"
              aria-label="Close run details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="space-y-3 px-4 py-4 sm:px-6">
          <div className="grid gap-3 lg:grid-cols-[1.35fr_1fr]">
            <div className="space-y-2">
              <RunRouteMap run={run} />
              <div className="rounded-xl border border-[#eef0f6] bg-white px-4 py-3">
                <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Selected point · {run.area}
                </div>
                <div className="mt-1 font-mono text-[12.5px] text-slate-700">{coord(run.latitude, run.longitude)}</div>
              </div>
            </div>
            <div className="rounded-xl border border-[#eef0f6] bg-white px-4 py-3">
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                Dispatch → scene → hospital
              </h3>
              <JourneyChain run={run} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Section title="Run information">
              <Field label="Run ID" value={run.runId} mono />
              <Field label="Date" value={fmtDate(run.createdAt)} />
              <Field label="Time" value={fmtTime(run.createdAt)} />
              <Field label="Simulation duration" value={dur(run.simulationDurationSec)} mono />
              <Field label="Status" value={run.status} />
              <Field label="Simulation area" value={run.area} />
            </Section>

            <Section title="Location">
              <Field label="Latitude" value={run.latitude.toFixed(6)} mono />
              <Field label="Longitude" value={run.longitude.toFixed(6)} mono />
              <Field label="Road network" value={run.networkSource} />
              <Field label="Blocked roads" value={String(run.blockedRoads)} mono />
            </Section>

            <Section title="Accident / incident">
              <Field label="Case ID" value={run.caseId ?? "N/A"} mono />
              <Field label="Emergency type" value={run.emergencyType} />
              <Field label="Severity" value={run.severity} />
              <Field label="Accident location" value={run.accidentLocation} />
              <Field
                label="Coordinates"
                value={coord(run.accidentLatitude, run.accidentLongitude)}
                mono
              />
            </Section>

            <Section title="Ambulance dispatch">
              <Field label="EV ID" value={run.evId ?? "N/A"} mono />
              <Field label="Dispatch location" value={run.dispatchLocation} />
              <Field label="Dispatch coordinates" value={coord(run.dispatchLatitude, run.dispatchLongitude)} mono />
              <Field label="Dispatch time" value={fmtTime(run.dispatchTime)} mono />
              <Field label="Accident arrival" value={fmtTime(run.sceneArrivalTime)} mono />
              <Field label="Dispatch → scene" value={dur(run.sceneTravelTimeSec)} mono />
              <Field label="Scene → hospital" value={dur(run.hospitalTravelTimeSec)} mono />
              <Field label="Total emergency travel" value={dur(run.totalTravelTimeSec)} mono />
            </Section>

            <Section title="Hospital">
              <Field label="Selected hospital" value={run.hospitalName} />
              <Field label="Coordinates" value={coord(run.hospitalLatitude, run.hospitalLongitude)} mono />
              <Field label="Hospital distance" value={km(run.hospitalDistanceM)} mono />
              <Field label="Arrival time" value={fmtTime(run.hospitalArrivalTime)} mono />
              <Field label="Suitability" value={run.hospitalSuitability ?? "N/A"} />
            </Section>

            <Section title="Routing">
              <Field label="Routing algorithm" value={run.routing.algorithm} />
              <Field label="Initial route distance" value={km(run.routing.initialRouteDistanceM)} mono />
              <Field label="Actual route distance" value={km(run.routing.actualRouteDistanceM)} mono />
              <Field label="Total travel time" value={dur(run.routing.totalTravelTimeSec)} mono />
              <Field label="Reroutes" value={String(run.routing.reroutes)} mono />
              <Field label="Congestion avoidance" value={pctText(run.routing.congestionAvoidancePct)} />
              <Field label="Route completion" value={run.routing.completion} />
            </Section>

            <Section title="Traffic">
              <Field label="Average vehicle speed" value={run.traffic.averageSpeedKmh === null ? "N/A" : `${run.traffic.averageSpeedKmh.toFixed(1)} km/h`} mono />
              <Field label="Traffic density" value={pctText(run.traffic.densityPct)} mono />
              <Field label="Average queue length" value={run.traffic.averageQueueLength === null ? "N/A" : String(run.traffic.averageQueueLength)} />
              <Field label="Traffic throughput" value={run.traffic.trafficThroughput === null ? "N/A" : String(run.traffic.trafficThroughput)} />
              <Field label="Congestion level" value={run.traffic.congestionLevel ?? "N/A"} />
              <Field label="Intersection waiting time" value={dur(run.traffic.intersectionWaitSec)} mono />
              <Field label="Active vehicles" value={run.traffic.activeVehicles === null ? "N/A" : String(run.traffic.activeVehicles)} mono />
              <Field label="Dynamic rerouting count" value={String(run.traffic.reroutingCount)} mono />
            </Section>

            <Section title="Gridlock">
              <Field label="Gridlock events" value={run.gridlock.events === null ? "N/A" : String(run.gridlock.events)} />
              <Field label="Clearance success" value={pctText(run.gridlock.clearanceRatePct)} />
              <Field label="Resolution time" value={dur(run.gridlock.resolutionTimeSec)} />
            </Section>

            <Section title="Downstream">
              <Field label="Blockages" value={run.downstream.blockages === null ? "N/A" : String(run.downstream.blockages)} />
              <Field label="Clearance time" value={dur(run.downstream.clearanceTimeSec)} />
              <Field label="Vehicles released" value={run.downstream.vehiclesReleased === null ? "N/A" : String(run.downstream.vehiclesReleased)} />
            </Section>

            <Section title="Final status">
              <Field label="Emergency trip completed" value={run.final.emergencyTripCompleted ? "Yes" : "No"} />
              <Field label="Hospital reached" value={run.final.hospitalReached ? "Yes" : "No"} />
              <Field label="Collision-free" value={run.final.collisionFree === null ? "N/A" : run.final.collisionFree ? "Yes" : "No"} />
              <Field label="Overall success" value={run.final.overallSuccess ? "Yes" : "No"} />
              <Field label="Routing mode" value={run.routingMode} />
            </Section>
          </div>

          <p className="px-1 pb-1 text-[11px] leading-relaxed text-slate-400">
            Every value here was recorded from the simulation that produced this run. Metrics this engine does not
            measure (queue length, throughput, gridlock/DQCT control, collision detection) are stored and shown as N/A —
            nothing is estimated or generated.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function StudioHistory() {
  const [runs, setRuns] = useState<RunRecord[]>(() => listRuns());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [date, setDate] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setRuns(listRuns());
    window.addEventListener(RUN_HISTORY_EVENT, refresh);
    return () => window.removeEventListener(RUN_HISTORY_EVENT, refresh);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return runs.filter((r) => {
      if (filter !== "ALL" && r.status !== filter) return false;
      if (date) {
        const d = new Date(r.createdAt);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (key !== date) return false;
      }
      if (!q) return true;
      return [r.runId, r.evId ?? "", r.caseId ?? "", r.hospitalName, r.area, r.accidentLocation, r.emergencyType]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [runs, query, filter, date]);

  const selected = useMemo(() => runs.find((r) => r.runId === selectedId) ?? null, [runs, selectedId]);

  return (
    <div className="mx-auto max-w-[1150px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeading
        eyebrow="History"
        title="Simulation Run History"
        subtitle="Every completed simulation is saved automatically with its location, incident, ambulance, hospital, route and traffic conditions."
        action={
          <div className="rounded-xl border border-[#eceef5] bg-white px-4 py-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">Total runs</div>
            <div className="font-mono text-[18px] font-semibold leading-tight text-slate-800">{runs.length}</div>
          </div>
        }
      />

      {/* ---------------- search + filters ---------------- */}
      <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-[#eceef5] bg-white p-3 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search run ID, EV ID, case ID, hospital or location"
            className="h-9 w-full rounded-lg border border-[#e6e8f1] bg-white pl-9 pr-3 text-[12.5px] text-slate-700 outline-none placeholder:text-slate-400 focus:border-[#dc2626]/40"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`h-8 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors ${
                filter === f.key
                  ? "border-[#dc2626] bg-[#fef2f2] text-[#b91c1c]"
                  : "border-[#e6e8f1] text-slate-500 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </button>
          ))}
          <label className="flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e8f1] px-2 text-[11.5px] text-slate-500">
            <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent text-[11.5px] text-slate-600 outline-none"
              aria-label="Filter by date"
            />
          </label>
          {(query || date || filter !== "ALL") && (
            <button
              onClick={() => {
                setQuery("");
                setDate("");
                setFilter("ALL");
              }}
              className="h-8 rounded-lg px-2 text-[11.5px] font-medium text-slate-400 hover:text-slate-700"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <Panel
        title="Recent simulations"
        subtitle={`${filtered.length} of ${runs.length} run(s) shown · newest first`}
        className="mt-4"
      >
        {runs.length === 0 ? (
          <div className="flex h-[280px] flex-col items-center justify-center text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#eceef5] bg-white">
              <History className="h-4.5 w-4.5 text-slate-300" />
            </span>
            <div className="mt-3 text-[13px] font-medium text-slate-600">No runs saved yet</div>
            <p className="mt-1 max-w-md text-[12px] leading-relaxed text-slate-400">
              Run the simulation from the Simulation page. When the journey finishes, the run is stored here
              automatically with its own RUN-XXXX id — no manual upload needed.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-[200px] flex-col items-center justify-center text-center text-[12px] text-slate-400">
            No run matches this search or filter.
          </div>
        ) : (
          <>
            {/* ---------- desktop table ---------- */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[980px] border-separate border-spacing-y-1 text-[12px]">
                <thead>
                  <tr className="text-left text-[9.5px] uppercase tracking-[0.08em] text-slate-400">
                    <th className="px-2 pb-1 font-semibold">Run ID</th>
                    <th className="px-2 pb-1 font-semibold">Date &amp; time</th>
                    <th className="px-2 pb-1 font-semibold">Location</th>
                    <th className="px-2 pb-1 font-semibold">Accident</th>
                    <th className="px-2 pb-1 font-semibold">Ambulance</th>
                    <th className="px-2 pb-1 font-semibold">Hospital</th>
                    <th className="px-2 pb-1 text-right font-semibold">Travel time</th>
                    <th className="px-2 pb-1 text-right font-semibold">Distance</th>
                    <th className="px-2 pb-1 font-semibold">Traffic</th>
                    <th className="px-2 pb-1 font-semibold">Status</th>
                    <th className="px-2 pb-1" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr
                      key={r.runId}
                      className="group rounded-xl bg-white transition-colors hover:bg-[#fbfcfe]"
                    >
                      <td className="rounded-l-xl border-y border-l border-[#f1f3f8] px-2 py-2.5 font-mono text-[11.5px] font-semibold text-slate-800 group-hover:border-[#e6e8f1]">
                        {r.runId}
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 text-slate-600 group-hover:border-[#e6e8f1]">
                        <div>{fmtDate(r.createdAt)}</div>
                        <div className="text-[10.5px] text-slate-400">{fmtTime(r.createdAt)}</div>
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 text-slate-600 group-hover:border-[#e6e8f1]">
                        <div className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0 text-slate-300" />
                          <span className="whitespace-nowrap">{r.area.split(",")[0]}</span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}
                        </div>
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 text-slate-600 group-hover:border-[#e6e8f1]">
                        <div className="max-w-[150px] truncate">{r.emergencyType}</div>
                        <div className="text-[10.5px] text-slate-400">{r.severity}</div>
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 font-mono text-[11px] text-slate-600 group-hover:border-[#e6e8f1]">
                        {r.evId ?? "N/A"}
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 text-slate-600 group-hover:border-[#e6e8f1]">
                        <div className="max-w-[170px] truncate">{r.hospitalName}</div>
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 text-right font-mono text-[11px] text-slate-600 group-hover:border-[#e6e8f1]">
                        {dur(r.totalTravelTimeSec)}
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 text-right font-mono text-[11px] text-slate-600 group-hover:border-[#e6e8f1]">
                        {km(r.routing.actualRouteDistanceM)}
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 text-slate-600 group-hover:border-[#e6e8f1]">
                        {r.traffic.congestionLevel ?? "N/A"}
                      </td>
                      <td className="border-y border-[#f1f3f8] px-2 py-2.5 group-hover:border-[#e6e8f1]">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="rounded-r-xl border-y border-r border-[#f1f3f8] px-2 py-2.5 text-right group-hover:border-[#e6e8f1]">
                        <button
                          onClick={() => setSelectedId(r.runId)}
                          className="inline-flex h-7 whitespace-nowrap items-center gap-1 rounded-lg border border-[#e6e8f1] bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:border-[#dc2626]/40 hover:text-[#b91c1c]"
                        >
                          View details <ChevronRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* ---------- compact cards ---------- */}
            <div className="space-y-2.5 lg:hidden">
              {filtered.map((r) => (
                <article
                  key={r.runId}
                  className="rounded-xl border border-[#eef0f6] bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[12.5px] font-semibold text-slate-800">{r.runId}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-400">
                        <Clock className="h-3 w-3" /> {fmtDateTime(r.createdAt)}
                      </div>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-2.5 space-y-1.5 border-t border-[#f3f4f9] pt-2.5 text-[11.5px] text-slate-600">
                    <div className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-slate-300" />
                      {r.area.split(",")[0]} · <span className="font-mono text-[10.5px]">{r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}</span>
                    </div>
                    <div className="flex items-start gap-1">
                      Accident <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-slate-300" />
                      <span className="truncate">{r.hospitalName}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1">
                      <div>Ambulance: <span className="font-mono">{r.evId ?? "N/A"}</span></div>
                      <div>Travel: <span className="font-mono">{dur(r.totalTravelTimeSec)}</span></div>
                      <div>Distance: <span className="font-mono">{km(r.routing.actualRouteDistanceM)}</span></div>
                      <div>Reroutes: <span className="font-mono">{r.routing.reroutes}</span></div>
                      <div>Traffic: {r.traffic.congestionLevel ?? "N/A"}</div>
                      <div>Gridlocks: {r.gridlock.events ?? "N/A"}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedId(r.runId)}
                    className="mt-2.5 flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-[#e6e8f1] text-[11.5px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    View details <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </article>
              ))}
            </div>
          </>
        )}
      </Panel>

      <p className="mt-4 px-1 text-[11px] leading-relaxed text-slate-400">
        Runs are stored in this browser's persistent storage and stay available after a page refresh, a browser restart
        or another simulation. Each finished run receives the next RUN-XXXX id; earlier runs are never overwritten.
      </p>

      {selected && <RunDetails run={selected} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
