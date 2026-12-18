import { Link } from "react-router";
import { Activity, ArrowRight, Clock3, Gauge, Sparkles, Database } from "lucide-react";
import { PageHeading, Panel } from "@/components/cotve/studio/StudioShell";
import { useSimStore } from "@/lib/cotve/store";
import { getController } from "@/lib/cotve/simulation";

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-[#eceef5] bg-white px-5 py-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f5f5f5] text-[#dc2626]">
          {icon}
        </span>
        <span className="text-[12.5px] text-slate-500">{label}</span>
      </div>
      <div className="mt-5 text-[22px] font-semibold leading-none tracking-tight text-slate-900">{value}</div>
      <div className="mt-2 text-[11.5px] text-slate-400">{hint}</div>
    </div>
  );
}

function fmtClock(t: number): string {
  const total = Math.max(0, Math.floor(t));
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export default function StudioDashboard() {
  const status = useSimStore((s) => s.status);
  const events = useSimStore((s) => s.events);
  const hospitals = useSimStore((s) => s.hospitals);
  const ctrl = getController();
  const running = status?.phase === "to-patient" || status?.phase === "pickup" || status?.phase === "to-hospital";

  return (
    <div className="mx-auto max-w-[1150px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeading
        eyebrow="Overview"
        title="Simulation dashboard"
        subtitle="Your connected and automated vehicle research workspace."
      />

      <div className="mt-7 flex items-center gap-4 rounded-2xl border border-[#f3eaea] bg-white px-5 py-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fef2f2] text-[#dc2626]">
          <Sparkles className="h-5 w-5" />
        </span>
        <div>
          <div className="text-[13.5px] font-semibold text-slate-800">Welcome to your simulation workspace</div>
          <div className="mt-0.5 text-[12px] text-slate-400">
            Monitor simulation activity, results, and research data.
          </div>
        </div>
      </div>

      <div className="mt-8 flex items-center justify-between">
        <div>
          <h2 className="text-[15px] font-semibold text-slate-800">Workspace snapshot</h2>
          <p className="mt-0.5 text-[12px] text-slate-400">Live information from the simulation engine</p>
        </div>
        <span className="rounded-md border border-[#e7e9f2] bg-white px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          Simulation state
        </span>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <StatCard
          icon={<Activity className="h-4 w-4" />}
          label="Active simulation"
          value={status?.phase && status.phase !== "idle" ? status.phase.replace("-", " ") : "—"}
          hint={running ? "Ambulance en route" : "No active simulation"}
        />
        <StatCard
          icon={<Clock3 className="h-4 w-4" />}
          label="Current simulation time"
          value={status ? fmtClock(status.t) : "—"}
          hint="Synced from simulation state"
        />
        <StatCard
          icon={<Gauge className="h-4 w-4" />}
          label="Simulation connection"
          value={status?.phase === "error" ? "Engine error" : "In-browser engine"}
          hint={status?.phase === "error" ? "See the simulation log" : "Client-side GNN + PPO routing"}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <Panel
          title="Recent activity"
          subtitle="Simulation events reported by the engine"
          action={<Activity className="h-4 w-4 text-slate-300" />}
          className="min-h-[360px]"
        >
          {events.length === 0 ? (
            <div className="flex h-[250px] flex-col items-center justify-center text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#eceef5] bg-white">
                <Clock3 className="h-4.5 w-4.5 text-slate-300" />
              </span>
              <div className="mt-3 text-[13px] font-medium text-slate-600">Nothing here yet</div>
              <p className="mt-1 max-w-xs text-[12px] leading-relaxed text-slate-400">
                Once you run a simulation, engine activity will appear here.
              </p>
              <Link
                to="/simulation"
                className="mt-4 rounded-lg bg-[#dc2626] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#b91c1c]"
              >
                Start a simulation
              </Link>
            </div>
          ) : (
            <ul className="space-y-2">
              {[...events]
                .reverse()
                .slice(0, 8)
                .map((e, i) => (
                  <li key={i} className="flex gap-3 rounded-lg border border-[#f0f2f8] px-3 py-2 text-[12px]">
                    <span className="shrink-0 font-mono text-[11px] text-slate-400">{e.t.toFixed(1)}s</span>
                    <span className="shrink-0 rounded bg-[#fef2f2] px-1.5 text-[10px] font-medium uppercase text-[#dc2626]">
                      {e.kind}
                    </span>
                    <span className="min-w-0 break-words text-slate-600">{e.message}</span>
                  </li>
                ))}
            </ul>
          )}
        </Panel>

        <Panel title="Workspace" subtitle="Review live activity and simulation records">
          <div className="-mx-6 -mb-6 divide-y divide-[#f0f2f8]">
            <Link to="/simulation" className="flex items-center gap-3 px-6 py-4 hover:bg-slate-50/70">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eafaf1] text-emerald-500">
                <Activity className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-slate-800">Open simulation monitor</span>
                <span className="block text-[11.5px] text-slate-400">
                  {hospitals.length > 0 ? `${hospitals.length} hospitals discovered` : "View live route and vehicle status"}
                </span>
              </span>
              <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-slate-300" />
            </Link>
            <Link to="/results" className="flex items-center gap-3 px-6 py-4 hover:bg-slate-50/70">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#fef2f2] text-[#dc2626]">
                <Database className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-slate-800">View simulation results</span>
                <span className="block text-[11.5px] text-slate-400">
                  {ctrl.metrics?.totalTime ? "Browse and export the last run" : "Browse and export available records"}
                </span>
              </span>
              <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-slate-300" />
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
