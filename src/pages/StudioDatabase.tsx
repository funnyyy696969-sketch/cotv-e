import DatasetsPanel from "@/components/cotve/DatasetsPanel";
import { PageHeading, Panel } from "@/components/cotve/studio/StudioShell";
import { STUDY_CITY } from "@/lib/cotve/datasets/registry";

export default function StudioDatabase() {
  return (
    <div className="mx-auto max-w-[1150px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeading
        eyebrow="Reference data"
        title="Dataset library"
        subtitle={`Datasets, licenses and measured context for the ${STUDY_CITY} study area.`}
      />

      <div className="mt-7 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                  <Panel title="Datasets" subtitle="Nothing loaded">
          <DatasetsPanel />
        </Panel>

        <div className="space-y-4">
          <Panel title="Measured city context" subtitle="Awaiting dataset">
            <dl className="space-y-3 text-[13px]">
              <div className="flex items-center justify-between border-b border-[#f3f4f9] pb-2.5">
                <dt className="text-slate-500">Study city</dt>
                <dd className="font-medium text-slate-800">{STUDY_CITY}</dd>
              </div>
              <div className="flex items-center justify-between border-b border-[#f3f4f9] pb-2.5">
                <dt className="text-slate-500">Hospital nodes</dt>
                <dd className="font-mono text-slate-400">not loaded</dd>
              </div>
              <div className="flex items-center justify-between border-b border-[#f3f4f9] pb-2.5">
                <dt className="text-slate-500">Traffic-signal nodes</dt>
                <dd className="font-mono text-slate-400">not loaded</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">License</dt>
                <dd className="text-slate-400">—</dd>
              </div>
            </dl>
            <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
              No dataset files are bundled with the app right now. Nothing is substituted or
              estimated: the panels show only what a loaded dataset actually contains.
              All ambulance movement, signal timings and congestion remain simulated and are labeled as such.
            </p>
          </Panel>

        </div>
      </div>
    </div>
  );
}
