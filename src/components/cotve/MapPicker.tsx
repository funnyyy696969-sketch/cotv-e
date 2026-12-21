import { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, CircleMarker, Polyline, Polygon, Marker, Tooltip, useMap, useMapEvents, ZoomControl } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useSimStore } from "@/lib/cotve/store";
import { getController } from "@/lib/cotve/simulation";
import { haversineM, toLatLng } from "@/lib/cotve/geo";
import { settings } from "@/lib/cotve/config";
import { STUDY_CITY_CENTER } from "@/lib/cotve/datasets/registry";
import MapSearchBar from "@/components/cotve/MapSearchBar";

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

/** Fly the map to the patient when a dispatch starts. */
function FollowPatient({ patient }: { patient: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (patient) map.flyTo(patient, Math.max(map.getZoom(), 14), { duration: 0.8 });
  }, [patient?.[0], patient?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Ambulance marker: the position is the simulation's own position — the map
 * does not keep a second copy (requirement: one source of truth). */
const ambulanceIcon = (label: string, status: string, available: boolean) => L.divIcon({
  className: "",
  html: `<div style="display:inline-flex;align-items:center;gap:3px;transform:translate(-50%,-50%);white-space:nowrap;padding:2px 5px;border-radius:5px;font:700 10px ui-monospace,SFMono-Regular,Menlo,monospace;color:#fff;background:${
    available ? "#0f766e" : status === "at-hospital" ? "#475569" : "#b91c1c"
  };border:1.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)">${label}</div>`,
  iconSize: [0, 0],
  iconAnchor: [0, 0],
});

const accessIcon = (color: string) => L.divIcon({
  className: "", html: `<div style="width:12px;height:12px;border-radius:9999px;background:${color};border:2px solid #fff"></div>`,
  iconSize: [12, 12], iconAnchor: [6, 6],
});

/**
 * The EXACT vector data the 3D scene renders, drawn on the 2D map: real OSM
 * road polylines (one per physical road) + real building footprints. There is
 * no synthetic grid overlay any more — if the OSM network is not loaded yet,
 * the map simply shows the tiles.
 */
function useNetworkOverlay(simVersion: number, patient: { lat: number; lng: number } | null) {
  return useMemo(() => {
    const ctrl = getController();
    const g = ctrl.graph;
    const proj = ctrl.projection;
    if (!g || !proj || !g.nodes.length) return { roads: [], buildings: [] };
    // The built network belongs to the location it was dispatched for. After
    // the user picks/searches a DIFFERENT place, drawing the old roads there is
    // a lie on the map — hide them until a dispatch builds the network there.
    if (patient && haversineM(patient, proj.center) > settings.networkRadiusM) {
      return { roads: [], buildings: [] };
    }
    const seen = new Set<string>();
    const roads: [number, number][][] = [];
    for (const e of g.edges) {
      // Never draw a synthetic connector as a real OSM road. Routes must stay
      // on the road network, so a straight line through buildings cannot appear.
      if (e.wayId <= 0) continue;
      // two-way roads exist as two mirrored directed edges — draw once
      const key = `${e.wayId}:${Math.min(e.from, e.to)}:${Math.max(e.from, e.to)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      roads.push(e.geom.map((p) => { const ll = toLatLng(proj, p.x, p.y); return [ll.lat, ll.lng] as [number, number]; }));
    }
    const buildings: [number, number][][] = [];
    for (const b of ctrl.buildings) {
      buildings.push(b.ring.map((p) => { const ll = toLatLng(proj, p.x, p.y); return [ll.lat, ll.lng] as [number, number]; }));
    }
    return { roads, buildings };
  }, [simVersion, patient]); // eslint-disable-line react-hooks/exhaustive-deps
}

export default function MapPicker() {
  const patient = useSimStore((s) => s.patient);
  const simVersion = useSimStore((s) => s.simVersion);
  const hospitals = useSimStore((s) => s.hospitals);
  const selected = useSimStore((s) => s.selectedHospital);
  const home = useSimStore((s) => s.dispatchHospital);
  const emergencies = useSimStore((s) => s.emergencies);
  const activeEmergencyId = useSimStore((s) => s.activeEmergencyId);
  const fleet = useSimStore((s) => s.fleet);
  const depot = useSimStore((s) => s.depotLatLng);
  const route = useSimStore((s) => s.routeLatLngs);
  const patientAccess = useSimStore((s) => s.patientAccessLatLng);
  const hospitalAccess = useSimStore((s) => s.hospitalAccessLatLng);
  const blocked = useSimStore((s) => s.blockedPolys);
  const setStatus = useSimStore((s) => s.set);

  const onPick = (lat: number, lng: number) => {
    const st = useSimStore.getState();
    const prev = st.patient;
    const changed =
      !prev || Math.abs(prev.lat - lat) > 1e-7 || Math.abs(prev.lng - lng) > 1e-7;
    const controller = getController();
    const phase = controller.phase;
    // a point outside the built network means every stored result (route,
    // hospital, fleet) describes somewhere else
    const outsideNetwork =
      !!controller.graph &&
      !!controller.projection &&
      haversineM({ lat, lng }, controller.projection.center) > settings.networkRadiusM;
    const idle = phase === "idle" || phase === "complete" || phase === "error";
    // the click always lands on the ACTIVE emergency slot
    const emergencies = st.emergencies.some((e) => e.id === st.activeEmergencyId)
      ? st.emergencies.map((e) =>
          e.id === st.activeEmergencyId ? { ...e, lat, lng } : e,
        )
      : [...st.emergencies, { id: `em-${Date.now().toString(36)}`, label: "Emergency 1", lat, lng }];
    if (changed && idle) {
      // a NEW patient invalidates the previous run's results — clear the
      // stale hospital selection, route and access points so the map never
      // keeps showing a hospital that belongs to the old location
      setStatus({
        patient: { lat, lng },
        emergencies,
        selectedHospital: null,
        dispatchHospital: null,
        routeLatLngs: [],
        routeDebug: null,
        patientAccessLatLng: null,
        hospitalAccessLatLng: null,
        blockedPolys: [],
        classification: null,
        plan: null,
        saved: false,
        ...(outsideNetwork
          ? { networkReady: false, hospitals: [], fleet: [], depotLatLng: null }
          : {}),
      });
      return;
    }
    setStatus({ patient: { lat, lng }, emergencies });
  };

  const routeLine = useMemo(() => route, [route]);
  const overlay = useNetworkOverlay(simVersion, patient);
  // one canvas renderer for the whole overlay (fast with hundreds of shapes)
  const canvasRenderer = useMemo(() => L.canvas(), []);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-lg border border-border">
      <MapContainer
        center={[STUDY_CITY_CENTER.lat, STUDY_CITY_CENTER.lng]}
        zoom={14}
        zoomControl={false}
        className="h-full w-full"
        style={{ background: "#0b1120" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <ClickHandler onPick={onPick} />
        {/* zoom buttons moved off the top-left so the place search bar owns that corner */}
        <ZoomControl position="bottomright" />
        <MapSearchBar onPlace={onPick} />
        <FollowPatient patient={patient ? [patient.lat, patient.lng] : null} />

        {/* the SAME real OSM infrastructure the 3D scene renders */}
        {overlay.buildings.map((poly, i) => (
          <Polygon
            key={`ovb-${i}`}
            positions={poly}
            pathOptions={{
              renderer: canvasRenderer,
              color: "#94a3b8",
              weight: 0.6,
              opacity: 0.8,
              fillColor: "#64748b",
              fillOpacity: 0.12,
            }}
          />
        ))}
        {overlay.roads.map((poly, i) => (
          <Polyline
            key={`ovr-${i}`}
            positions={poly}
            pathOptions={{ renderer: canvasRenderer, color: "#2563eb", weight: 2.5, opacity: 0.65 }}
          />
        ))}

        {/* every placed emergency; the active slot is larger */}
        {emergencies.map((e, i) => {
          if (e.lat == null || e.lng == null) return null;
          const active = e.id === activeEmergencyId;
          return (
            <CircleMarker
              key={e.id}
              center={[e.lat, e.lng]}
              radius={active ? 9 : 6}
              pathOptions={{
                color: active ? "#ef4444" : "#f87171",
                fillColor: "#ef4444",
                fillOpacity: active ? 0.9 : 0.55,
                weight: 2,
              }}
            >
              <Tooltip direction="top" offset={[0, -6]} permanent={active}>
                {`Emergency ${i + 1}`}
              </Tooltip>
            </CircleMarker>
          );
        })}

        {/* hospitals (real OSM facilities), with their SIMULATED ambulance counts */}
        {hospitals.map((h) => (
          <CircleMarker
            key={h.id}
            center={[h.lat, h.lng]}
            radius={selected?.id === h.id || home?.id === h.id ? 8 : 5}
            pathOptions={{
              color: selected?.id === h.id ? "#38bdf8" : home?.id === h.id ? "#22c55e" : "#94a3b8",
              fillColor: selected?.id === h.id ? "#38bdf8" : home?.id === h.id ? "#22c55e" : "#64748b",
              fillOpacity: 0.85,
              weight: 2,
            }}
          >
            <Tooltip direction="top" offset={[0, -6]}>
              {`${h.name}${h.availableAmbulanceCount != null ? ` · ${h.availableAmbulanceCount}/${h.ambulanceIds?.length ?? 0} ambulances available` : ""}`}
            </Tooltip>
          </CircleMarker>
        ))}

        {/* SIMULATED ambulances — live simulation position, one marker each */}
        {fleet.map((u) => (
          <Marker key={u.id} position={[u.lat, u.lng]} icon={ambulanceIcon(u.id, u.status, u.available)}>
            <Tooltip direction="top" offset={[0, -8]}>
              {`${u.id} · ${u.homeHospitalName} · ${u.available ? "available" : u.leg ?? u.status}`}
            </Tooltip>
          </Marker>
        ))}

        {depot && (
          <CircleMarker
            center={[depot.lat, depot.lng]}
            radius={6}
            pathOptions={{ color: "#22c55e", fillColor: "#22c55e", fillOpacity: 0.9, weight: 2 }}
          >
            <Tooltip direction="top" offset={[0, -6]}>Ambulance departure point (hospital gate)</Tooltip>
          </CircleMarker>
        )}

        {/* patient + hospital ROAD-ACCESS points (dashed link line) */}
        {patient && patientAccess && (
          <>
            <Polyline positions={[[patient.lat, patient.lng], patientAccess]} pathOptions={{ color: "#f8fafc", weight: 1.5, dashArray: "4 4" }} />
            <Marker position={patientAccess} icon={accessIcon("#fca5a5")}>
              <Tooltip direction="top">Patient snapped to road</Tooltip>
            </Marker>
          </>
        )}
        {selected && hospitalAccess && (
          // No straight connector from the hospital point to its gate: that
          // line would cut through buildings. The gate marker sits on the
          // public road; the route itself follows real roads only.
          <Marker position={hospitalAccess} icon={accessIcon("#7dd3fc")}>
            <Tooltip direction="top">Destination hospital gate (public road)</Tooltip>
          </Marker>
        )}

        {/* blocked roads (SIMULATED accidents) in red, real geometry */}
        {blocked.map((poly, i) => (
          <Polyline key={`blocked-${i}`} positions={poly} pathOptions={{ color: "#ef4444", weight: 5, opacity: 0.85 }} />
        ))}

        {/* route follows the REAL road geometry (same polyline as routing) */}
        {routeLine.length > 1 && (
          <Polyline positions={routeLine} pathOptions={{ color: "#f59e0b", weight: 4, opacity: 0.9 }} />
        )}
      </MapContainer>

      <div className="pointer-events-none absolute bottom-2 left-2 z-[500] max-w-[calc(100%-3rem)] rounded-md bg-background/85 px-2 py-1 text-[11px] leading-snug text-muted-foreground shadow">
        Click the map or search a place to place the active emergency · blue = real OSM roads used by the simulation · orange = active route (public roads only) · green = ambulance home hospital and gate · red = emergency · grey/green labels = simulated ambulances at their hospital gates
      </div>
    </div>
  );
}
