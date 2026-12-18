import { useEffect } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { RunRecord } from "@/lib/cotve/runHistory";

/** Decode a flat [lat,lng,…] polyline back into Leaflet positions. */
function decode(flat: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
  return out;
}

function FitToRun({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    map.fitBounds(points as LatLngBoundsExpression, { padding: [26, 26] });
  }, [map, points]);
  return null;
}

function Dot({
  at,
  color,
  label,
  value,
}: {
  at: [number, number] | null;
  color: string;
  label: string;
  value: string;
}) {
  if (!at) return null;
  return (
    <CircleMarker
      center={at}
      radius={7}
      pathOptions={{ color: "#ffffff", weight: 2, fillColor: color, fillOpacity: 1 }}
    >
      <Tooltip direction="top" offset={[0, -6]}>
        <span className="text-[11px]">
          <strong>{label}</strong>
          <br />
          {value}
        </span>
      </Tooltip>
    </CircleMarker>
  );
}

/**
 * Small interactive map for one saved run. Uses the project's existing
 * Leaflet/OSM stack and the exact coordinates stored with the run.
 */
export default function RunRouteMap({ run }: { run: RunRecord }) {
  const dispatch: [number, number] | null =
    run.dispatchLatitude !== null && run.dispatchLongitude !== null
      ? [run.dispatchLatitude, run.dispatchLongitude]
      : null;
  const accident: [number, number] = [run.accidentLatitude, run.accidentLongitude];
  const hospital: [number, number] | null =
    run.hospitalLatitude !== null && run.hospitalLongitude !== null
      ? [run.hospitalLatitude, run.hospitalLongitude]
      : null;

  const leg1 = decode(run.routeGeometry.leg1);
  const leg2 = decode(run.routeGeometry.leg2);
  const all: [number, number][] = [dispatch, accident, hospital, ...leg1, ...leg2].filter(
    (p): p is [number, number] => p !== null,
  );

  return (
    <div className="overflow-hidden rounded-xl border border-[#eceef5]">
      <div className="h-[260px] w-full">
        <MapContainer
          key={run.runId}
          center={accident}
          zoom={14}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {leg1.length > 1 && (
            <Polyline positions={leg1} pathOptions={{ color: "#f97316", weight: 4, opacity: 0.85 }} />
          )}
          {leg2.length > 1 && (
            <Polyline positions={leg2} pathOptions={{ color: "#f97316", weight: 4, opacity: 0.85 }} />
          )}
          <Dot
            at={dispatch}
            color="#2563eb"
            label="Dispatch"
            value={run.dispatchLocation}
          />
          <Dot
            at={accident}
            color="#dc2626"
            label="Accident / scene"
            value={`${run.accidentLatitude.toFixed(6)}, ${run.accidentLongitude.toFixed(6)}`}
          />
          <Dot
            at={hospital}
            color="#059669"
            label="Hospital"
            value={run.hospitalName}
          />
          <FitToRun points={all} />
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#f1f3f8] bg-[#fbfcfe] px-3 py-2 text-[10.5px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#2563eb]" /> Dispatch
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#dc2626]" /> Accident
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#059669]" /> Hospital
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-[#f97316]" /> Actual ambulance route
        </span>
      </div>
    </div>
  );
}
