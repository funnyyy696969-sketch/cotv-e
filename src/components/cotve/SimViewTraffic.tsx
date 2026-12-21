import { useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Car, TrafficCone } from "lucide-react";
import CityScene, { SKY_COLOR, SKY_FOG } from "./CityScene";
import { getController } from "@/lib/cotve/simulation";
import { useSimStore } from "@/lib/cotve/store";

/** Bird's-eye camera: frames the ambulance and the next traffic lights, wide
 * enough to watch the surrounding traffic flow. */
function TrafficCamera({ zoomRef }: { zoomRef: React.MutableRefObject<number> }) {
  const ctrl = getController();
  const { camera } = useThree();
  const posTarget = useRef(new THREE.Vector3(0, 150, 260));
  const lookTarget = useRef(new THREE.Vector3());
  const look = useRef(new THREE.Vector3());

  useFrame((_, dt) => {
    if (!ctrl.graph) return;
    const z = zoomRef.current;
    const a = ctrl.live.ambulance;
    const next = ctrl.nextSignalNode();
    const focus = next && next.distanceM < 400 ? ctrl.graph.nodesById.get(next.nodeId)! : null;
    const cx = focus ? focus.x : a ? a.x : (ctrl.graph.bounds.minX + ctrl.graph.bounds.maxX) / 2;
    const cy = focus ? focus.y : a ? a.y : (ctrl.graph.bounds.minY + ctrl.graph.bounds.maxY) / 2;
    // high, slightly angled: junction + its approach lanes stay in frame
    posTarget.current.set(cx - 70 * z, 130 * z, cy + 110 * z);
    lookTarget.current.set(cx, 0, cy);
    const k = 1 - Math.exp(-dt * 2.5);
    camera.position.lerp(posTarget.current, k);
    look.current.lerp(lookTarget.current, k);
    camera.lookAt(look.current);
  });
  return null;
}

const LIGHT: Record<string, string> = { green: "#22c55e", yellow: "#eab308", red: "#ef4444" };

function Light({ color }: { color: string }) {
  return (
    <span
      className="inline-block h-2.5 w-2.5 rounded-full ring-1 ring-black/40"
      style={{ background: LIGHT[color] ?? "#64748b" }}
    />
  );
}

/**
 * Screen 3 — traffic and traffic lights.
 *
 * Shows the junction the ambulance is heading for with its real (simulated)
 * light state per axis, how close queued traffic is, and the live vehicle
 * count, so the signal preemption can be OBSERVED rather than inferred.
 */
export default function SimViewTraffic() {
  const zoomRef = useRef(1);
  const status = useSimStore((s) => s.status);
  const ctrl = getController();
  const running = status != null && status.phase !== "idle";

  // next three signalized junctions along the active route
  const upcoming: { nodeId: number; distanceM: number }[] = [];
  if (running && ctrl.ambulance && ctrl.currentRoute) {
    const a = ctrl.ambulance;
    let d = -a.edgePos;
    for (let i = a.routeIdx; i < ctrl.currentRoute.edgeIds.length; i++) {
      const e = ctrl.graph.edgesById.get(ctrl.currentRoute.edgeIds[i]);
      if (!e) continue;
      d += e.length;
      if (ctrl.graph.nodesById.get(e.to)?.signalized) {
        upcoming.push({ nodeId: e.to, distanceM: d });
        if (upcoming.length >= 3) break;
      }
    }
  }

  const vehicles = ctrl.live.vehicles ?? [];
  const head = upcoming[0];
  // vehicles on the approaches of the junction in focus (queued traffic)
  const approach = head
    ? vehicles.filter((v) => ctrl.graph.edgesById.get(v.edgeId)?.to === head.nodeId).length
    : 0;
  const currentEdge = ctrl.ambulance?.edgeId != null ? ctrl.graph.edgesById.get(ctrl.ambulance.edgeId) : null;
  const signalCount = ctrl.graph ? [...ctrl.signals.states.keys()].length : 0;
  const report = ctrl.traffic ? ctrl.traffic.trafficReport() : null;

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-lg border border-border bg-[#cfe6f5]"
      onWheel={(e) => {
        zoomRef.current = Math.min(3, Math.max(0.4, zoomRef.current + e.deltaY * 0.001));
      }}
    >
      <Canvas dpr={[1, 1.5]} gl={{ antialias: false, powerPreference: "low-power" }} camera={{ fov: 50, near: 0.5, far: 4000, position: [0, 150, 260] }}>
        <color attach="background" args={[SKY_COLOR]} />
        <fog attach="fog" args={[SKY_COLOR, SKY_FOG[0], SKY_FOG[1]]} />
        <CityScene zoomRef={zoomRef} />
        <TrafficCamera zoomRef={zoomRef} />
      </Canvas>

      {/* traffic-light observer */}
      <div className="absolute left-3 top-3 w-[236px] space-y-1.5">
        <div className="rounded-md bg-black/70 px-2.5 py-1.5 text-[11px] text-slate-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <TrafficCone className="h-3.5 w-3.5 text-amber-400" />
            Traffic lights ahead
            <span className="ml-auto font-mono text-[10px] text-slate-400">{signalCount} signals</span>
          </div>
          {!running && <p className="mt-1 text-[10px] text-slate-400">Dispatch to observe signal states.</p>}
          {upcoming.length === 0 && running && (
            <p className="mt-1 text-[10px] text-slate-400">No signalized junction on the remaining route.</p>
          )}
          {upcoming.map((u, i) => {
            const s = ctrl.signals.states.get(u.nodeId);
            if (!s) return null;
            const node = ctrl.graph.nodesById.get(u.nodeId);
            const inferred = node?.signalSource !== "osm";
            const ns = ctrl.signals.colorOf(s, 0);
            const ew = ctrl.signals.colorOf(s, 1);
            return (
              <div key={u.nodeId} className={`mt-1 rounded border px-1.5 py-1 ${i === 0 ? "border-red-500/50 bg-red-600/10" : "border-slate-700"}`}>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10.5px] text-slate-100">#{u.nodeId}</span>
                  <span className="font-mono text-[10px] text-slate-400">{u.distanceM.toFixed(0)} m</span>
                  <span className="ml-auto font-mono text-[10px] text-slate-400">{s.tInPhase.toFixed(0)}s</span>
                </div>
                {inferred && (
                  <div className="mt-0.5 inline-block rounded bg-amber-500/15 px-1 text-[9px] text-amber-300">
                    inferred signal — no OSM tag here
                  </div>
                )}
                <div className="mt-0.5 flex items-center gap-3 text-[10px] text-slate-300">
                  <span className="flex items-center gap-1"><Light color={ns} />NS</span>
                  <span className="flex items-center gap-1"><Light color={ew} />EW</span>
                  <span className={`ml-auto ${s.priority === "none" ? "text-slate-400" : "font-semibold text-red-400"}`}>
                    {s.priority === "none" ? "normal cycle" : `EMERGENCY ${s.priority}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* live traffic */}
      <div className="pointer-events-none absolute bottom-3 left-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-black/65 px-3 py-1.5 font-mono text-[11px] text-slate-200">
        <span className="flex items-center gap-1"><Car className="h-3.5 w-3.5 text-cyan-400" />{vehicles.length} vehicles</span>
        <span>approaching next signal: {approach}</span>
        <span>current road load: {currentEdge ? `${Math.round(currentEdge.density * 100)}%` : "—"}</span>
        {report && (
          <>
            <span>stopped at red: {report.stoppedAtRed}</span>
            <span>red-light crossings: {report.redLightCrossings}</span>
            <span>on blocked/private roads: {report.onBlockedEdges + report.onPrivateEdges}</span>
          </>
        )}
      </div>

      <div className="pointer-events-none absolute right-3 top-3 rounded bg-black/55 px-2 py-1 text-[10px] text-slate-400">
        Screen 3 · traffic &amp; signals · scroll = zoom
      </div>
    </div>
  );
}
