import { useRef, useState } from "react";
import { FileUp, MapPin, X } from "lucide-react";
import { useSimStore } from "@/lib/cotve/store";
import { getController } from "@/lib/cotve/simulation";
import { parseEmergencyDataset, type DatasetRow } from "@/lib/cotve/emergencies";

/**
 * Upload an emergency dataset (CSV/JSON with lat + lng) and place a row into
 * the active emergency slot. Only what the file contains is shown — no points
 * are generated or estimated.
 */
export default function EmergencyDatasetPanel() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<DatasetRow[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File) => {
    setFileName(file.name);
    try {
      const text = await file.text();
      const res = parseEmergencyDataset(text);
      setRows(res.rows);
      setSkipped(res.skipped);
      setError(res.error ?? null);
    } catch (err) {
      setRows([]);
      setSkipped(0);
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const clear = () => {
    setRows([]);
    setSkipped(0);
    setError(null);
    setFileName(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const place = (row: DatasetRow) => {
    const st = useSimStore.getState();
    const phase = getController().phase;
    const idle = phase === "idle" || phase === "complete" || phase === "error";
    const patch = {
      patient: { lat: row.lat, lng: row.lng },
      emergencies: st.emergencies.map((e) =>
        e.id === st.activeEmergencyId ? { ...e, lat: row.lat, lng: row.lng, label: row.label } : e,
      ),
    };
    st.set(
      idle
        ? {
            ...patch,
            selectedHospital: null,
            dispatchHospital: null,
            routeLatLngs: [],
            patientAccessLatLng: null,
            hospitalAccessLatLng: null,
            blockedPolys: [],
            classification: null,
            saved: false,
          }
        : patch,
    );
  };

  return (
    <div className="rounded-lg border border-border p-3">
      <div className="flex items-center gap-2 text-[12px] font-semibold text-slate-700">
        <FileUp className="h-3.5 w-3.5 text-red-500" />
        Emergency dataset
        {fileName && (
          <button
            type="button"
            onClick={clear}
            className="ml-auto flex items-center gap-1 text-[10.5px] font-normal text-slate-400 hover:text-slate-700"
          >
            <X className="h-3 w-3" /> clear
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".csv,.json,.txt,text/csv,application/json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onFile(f);
        }}
        className="mt-2 block w-full cursor-pointer rounded-md border border-dashed border-[#d8dbe8] bg-[#fafbff] px-2 py-2 text-[11px] text-slate-500 file:mr-2 file:cursor-pointer file:rounded file:border-0 file:bg-slate-200 file:px-2 file:py-1 file:text-[10.5px] file:font-semibold file:text-slate-700"
      />
      <p className="mt-1.5 text-[10.5px] leading-relaxed text-slate-400">
        CSV with a header row containing <span className="font-mono">lat</span> and{" "}
        <span className="font-mono">lng</span> (optional <span className="font-mono">name</span>), or a
        JSON array of <span className="font-mono">{`{ name, lat, lng }`}</span>.
      </p>

      {error && <p className="mt-2 text-[11px] text-red-600">{error}</p>}
      {fileName && !error && (
        <p className="mt-2 text-[11px] text-slate-500">
          {rows.length} point{rows.length === 1 ? "" : "s"} in{" "}
          <span className="font-mono">{fileName}</span>
          {skipped > 0 && ` · ${skipped} row${skipped === 1 ? "" : "s"} skipped (no usable lat/lng)`}
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-2 max-h-56 overflow-y-auto rounded-md border border-[#f1f2f8]">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 bg-[#fafbff] px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-400">
            <span>Name</span>
            <span>Latitude</span>
            <span>Longitude</span>
            <span />
          </div>
          {rows.map((row, i) => (
            <div
              key={`${row.lat}-${row.lng}-${i}`}
              className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 border-t border-[#f1f2f8] px-2 py-1.5 text-[11px]"
            >
              <span className="truncate text-slate-700" title={row.label}>
                {row.label}
              </span>
              <span className="font-mono text-[10.5px] text-slate-500">{row.lat.toFixed(5)}</span>
              <span className="font-mono text-[10.5px] text-slate-500">{row.lng.toFixed(5)}</span>
              <button
                type="button"
                onClick={() => place(row)}
                className="flex items-center gap-1 rounded border border-[#e6e8f1] px-1.5 py-0.5 text-[10px] text-slate-600 hover:border-red-300 hover:text-red-600"
              >
                <MapPin className="h-2.5 w-2.5" /> use
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
