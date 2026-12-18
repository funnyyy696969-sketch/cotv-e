import { PenLine, Sparkles } from "lucide-react";
import { PageHeading, Panel } from "@/components/cotve/studio/StudioShell";
import { useSimStore } from "@/lib/cotve/store";
import { getController } from "@/lib/cotve/simulation";

function fmt(v: number | null | undefined): string {
  return v === null || v === undefined || v < 0 ? "—" : `${v.toFixed(1)} s`;
}

function km(v: number | null | undefined): string {
  return v === null || v === undefined || v < 0 ? "—" : `${(v / 1000).toFixed(2)} km`;
}

export default function StudioComparison() {
  const metrics = useSimStore((s) => s.metrics);
  const status = useSimStore((s) => s.status);
  const ctrl = getController();

  return (
    <div className="mx-auto max-w-[1150px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeading
        eyebrow="Evidence review"
        title="Research comparison"
        subtitle="Compare simulation outputs with the planning baselines computed on the same network."
      />

      <div className="mt-7 flex items-center gap-4 rounded-2xl border border-[#f3eaea] bg-white px-5 py-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#fef2f2] text-[#dc2626]">
          <Sparkles className="h-4 w-4" />
        </span>
        <div>
          <div className="text-[13px] font-semibold text-slate-800">Evidence-led comparison</div>
          <div className="text-[11.5px] text-slate-400">
            Baselines are evaluated on the same network and initial congestion snapshot as the GNN + PPO run.
          </div>
        </div>
      </div>

      <Panel
        title="Comparison records"
        subtitle="Planner baselines and reported simulation values"
        className="mt-4"
      >
        {!metrics || metrics.totalTime <= 0 || !metrics.baseline ? (
          <div className="flex h-[340px] flex-col items-center justify-center text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#eceef5] bg-white">
              <PenLine className="h-4.5 w-4.5 text-slate-300" />
            </span>
            <div className="mt-3 text-[13px] font-medium text-slate-600">No comparison data available</div>
            <p className="mt-1 max-w-md text-[12px] leading-relaxed text-slate-400">
              Complete a simulation to populate this view with Dijkstra, A*, and GNN + PPO records.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
            <table className="w-full min-w-[460px] text-[12.5px]">
              <thead>
                <tr className="border-b border-[#eceef5] text-left text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-medium">Planner</th>
                  <th className="pb-2 text-right font-medium">Travel time</th>
                  <th className="pb-2 text-right font-medium">Distance</th>
                  <th className="pb-2 text-right font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f3f4f9]">
                <tr>
                  <td className="py-3 font-medium text-slate-700">Dijkstra</td>
                  <td className="py-3 text-right font-mono text-slate-600">{fmt(metrics.baseline.dijkstraTime)}</td>
                  <td className="py-3 text-right font-mono text-slate-600">
                    {km(metrics.baseline.dijkstraDistance)}
                  </td>
                  <td className="py-3 text-right text-slate-400">baseline</td>
                </tr>
                <tr>
                  <td className="py-3 font-medium text-slate-700">A*</td>
                  <td className="py-3 text-right font-mono text-slate-600">{fmt(metrics.baseline.astarTime)}</td>
                  <td className="py-3 text-right font-mono text-slate-600">
                    {km(metrics.baseline.astarDistance)}
                  </td>
                  <td className="py-3 text-right text-slate-400">baseline</td>
                </tr>
                <tr className="bg-[#fafafa]">
                  <td className="py-3 font-medium text-slate-700">GNN + PPO</td>
                  <td className="py-3 text-right font-mono text-slate-600">{fmt(metrics.totalTime)}</td>
                  <td className="py-3 text-right font-mono text-slate-600">
                    {km(ctrl.routeDistanceTraveled)}
                  </td>
                  <td className="py-3 text-right text-slate-400">
                    {status?.routingMode ?? "simulated"} · {metrics.ppoEpisodes} episodes
                  </td>
                </tr>
              </tbody>
            </table>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Values come from the synthetic simulation only. They are not real-world performance claims, and the
              baselines estimate travel time on the initial congestion snapshot rather than re-simulating the trip.
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
}
