import { useState } from "react";
import { Database, MapPin } from "lucide-react";
import { listOsmManifests, type OsmManifestRecord } from "@/lib/cotve/localRecords";

/** Live provenance of every real OSM fetch this browser made. */
function OsmManifestList() {
  const [manifests] = useState<OsmManifestRecord[]>(() => listOsmManifests(6));
  if (manifests.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No OSM fetches recorded yet — run a dispatch and the request, counts and license appear here.
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      {manifests.map((m) => (
        <div key={m.id} className="rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs">
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-red-500" />
            <span className="font-medium">{m.kind}</span>
            <span className="ml-auto font-mono text-[10px] text-muted-foreground">
              {new Date(m.fetchedAt).toLocaleTimeString()}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
            {m.lat != null && m.lng != null ? `@ (${m.lat.toFixed(4)}, ${m.lng.toFixed(4)}) r=${m.radiusM}m · ` : ""}
            {m.nodeCount} nodes · {m.edgeCount} directed edges · {m.osmSignalNodes} OSM signal nodes
          </div>
          <div className="text-[10px] text-muted-foreground">{m.license} · via {m.endpoint}</div>
        </div>
      ))}
    </div>
  );
}

export default function DatasetsPanel() {
  return (
    <div className="space-y-4 overflow-y-auto pr-1">
      <div className="rounded-md border border-dashed border-border px-3 py-6 text-center">
        <Database className="mx-auto h-5 w-5 text-slate-300" />
        <div className="mt-2 text-sm font-semibold text-slate-700">No datasets loaded</div>
        <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-slate-400">
          The dataset library is empty. Nothing is substituted or estimated — entries, counts and
          licenses appear only once a dataset is supplied. All ambulance movement, signal timings and
          congestion remain simulated and are labeled as such.
        </p>
      </div>

      <div className="rounded-md border border-border p-3">
        <div className="text-sm font-semibold">Live OSM provenance (this browser)</div>
        <div className="mt-2">
          <OsmManifestList />
        </div>
      </div>
    </div>
  );
}
