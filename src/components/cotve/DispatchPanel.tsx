import { useState } from "react";
import { Siren, MapPin, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSimStore } from "@/lib/cotve/store";
import { getController } from "@/lib/cotve/simulation";
import { runDispatchFlow } from "@/lib/cotve/dispatchFlow";
import { emergencyCategories, classifyCriticality } from "@/lib/cotve/config";
import { priorityFor } from "@/lib/cotve/fleet";
import { fetchBuildings, fetchRoads, searchHospitals } from "@/lib/cotve/osmClient";
import { saveOsmManifest } from "@/lib/cotve/localRecords";
import { toast } from "sonner";

/** sentinel value: user wants to describe an emergency not in the list */
const CUSTOM = "__custom";

export default function DispatchPanel() {
  const [emergency, setEmergency] = useState("Cardiac emergency");
  const [customText, setCustomText] = useState("");
  const [escalateUncertain, setEscalateUncertain] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);
  const finalEmergency = emergency === CUSTOM ? customText.trim() : emergency;
  const patient = useSimStore((s) => s.patient);
  const dispatching = useSimStore((s) => s.dispatching);
  const training = useSimStore((s) => s.training);
  const status = useSimStore((s) => s.status);
  const classification = useSimStore((s) => s.classification);
  const plan = useSimStore((s) => s.plan);
  const emergencies = useSimStore((s) => s.emergencies);
  const activeEmergencyId = useSimStore((s) => s.activeEmergencyId);
  const setStore = useSimStore((s) => s.set);

  // Dispatch priority preview — the SAME documented keyword policy that runs
  // inside the dispatch flow, so the operator sees the class before assigning.
  const baseClass = classifyCriticality(finalEmergency || "");
  const previewCriticality =
    escalateUncertain && baseClass.criticality === "uncertain" ? "critical" : baseClass.criticality;
  const priority = priorityFor(previewCriticality);

  const onDispatch = async () => {
    if (!patient) {
      toast.error("Select the patient location on the map first (click the map).");
      return;
    }
    if (!finalEmergency) {
      toast.error(
        emergency === CUSTOM
          ? "Describe the emergency in the text field."
          : "Select the emergency type from the dropdown.",
      );
      return;
    }
    setDispatchError(null);
    setStore({
      dispatching: true,
      saved: false,
      training: null,
      plan: null,
      emergencyText: finalEmergency,
      // drop the PREVIOUS run's results immediately so the hospital, route
      // and access points can never linger on the map/dashboard while a new
      // dispatch is being computed (they are replaced on success).
      selectedHospital: null,
      dispatchHospital: null,
      hospitals: [],
      routeLatLngs: [],
      routeDebug: null,
      patientAccessLatLng: null,
      hospitalAccessLatLng: null,
      blockedPolys: [],
      depotLatLng: null,
    });
    try {
      const res = await runDispatchFlow(patient, finalEmergency, {
        fetchHospitals: (a) => searchHospitals(a),
        fetchRoads: (a) => fetchRoads(a),
        fetchBuildings: (a) => fetchBuildings(a),
        saveManifest: async (a) => saveOsmManifest(a),
        uncertainAsCritical: escalateUncertain,
      });
      if (!res.ok) {
        setDispatchError(res.error ?? "Dispatch failed");
        toast.error(res.error ?? "Dispatch failed");
        setStore({ dispatching: false });
        return;
      }
      const ctrl = getController();
      setStore({
        dispatching: false,
        networkReady: true,
        simVersion: useSimStore.getState().simVersion + 1,
        classification: res.classification ?? null,
        hospitals: res.candidates ?? [],
        selectedHospital: res.hospital ?? null,
        dispatchHospital: res.dispatchHospital ?? null,
        fleet: ctrl.fleetView(),
        plan: res.plan ?? null,
        networkInfo: ctrl.events.find((e) => e.kind === "network")?.message ?? null,
        training: res.training ?? null,
        depotLatLng: ctrl.depotXY()
          ? {
              lat: ctrl.graph.nodesById.get(ctrl.depotNode)!.lat,
              lng: ctrl.graph.nodesById.get(ctrl.depotNode)!.lng,
            }
          : null,
      });
      toast.success(`Dispatched ${res.ambulanceId ?? "unit"} from ${res.dispatchHospital?.name ?? "hospital"} → ${res.hospital?.name ?? "hospital"}`);
    } catch (err) {
      setDispatchError(`Dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
      toast.error(`Dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
      setStore({ dispatching: false });
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <MapPin className="h-4 w-4 text-red-500" />
        Patient location
        <span className="ml-auto font-mono text-xs text-muted-foreground">
          {patient ? `${patient.lat.toFixed(5)}, ${patient.lng.toFixed(5)}` : "not selected"}
        </span>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Emergency type</label>
        <Select value={emergency} onValueChange={setEmergency}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select emergency type" />
          </SelectTrigger>
          <SelectContent position="popper" align="start" sideOffset={4} className="max-h-72">
            {emergencyCategories.map((label) => (
              <SelectItem key={label} value={label}>
                {label}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>Other / describe another emergency…</SelectItem>
          </SelectContent>
        </Select>
        {emergency === CUSTOM && (
          <Input
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder="Describe the emergency, e.g. snake bite…"
          />
        )}
        <p className="text-[11px] text-muted-foreground">
          CoTV-E does not diagnose disease — the selection only steers criticality and hospital specialty matching.
        </p>
        <label className="flex items-center gap-2 pt-1 text-[11px] text-muted-foreground">
          <input type="checkbox" checked={escalateUncertain} onChange={(e) => setEscalateUncertain(e.target.checked)} className="accent-red-600" />
          Escalation policy: treat UNCLASSIFIED emergencies as critical
        </label>
      </div>
      {/* fixed-height slots: the panel must not grow/shrink while dispatching
          or when the classification arrives (it used to reflow the whole
          dashboard below every time) */}
      <div className="min-h-[72px]">
        {classification ? (
          <div className={`rounded-md border px-3 py-2 text-xs ${
            classification.criticality === "critical" ? "border-red-500/50 bg-red-50 text-red-800" :
            classification.criticality === "non-critical" ? "border-emerald-500/50 bg-emerald-50 text-emerald-800" :
            "border-amber-500/50 bg-amber-50 text-amber-800"
          }`}>
            <div className="font-semibold uppercase">{classification.criticality}</div>
            <div className="mt-0.5 text-[11px] opacity-90">{classification.notes}</div>
            {classification.criticality !== "critical" && (
              <div className="mt-1 text-[11px]">Emergency signal priority stays OFF for this class.</div>
            )}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
            Criticality classification appears here after dispatch (keyword policy — not a clinical diagnosis).
          </div>
        )}
      </div>
      <div className="rounded-md border border-border px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          Dispatch priority
          <span
            className={`ml-auto rounded px-1.5 py-0.5 font-mono text-[10px] ${
              priority.level === 1
                ? "bg-red-100 text-red-700"
                : priority.level === 2
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-700"
            }`}
          >
            {priority.code} · {priority.label}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{priority.note}</p>
      </div>

      {plan && (
        <div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-[11px]">
          <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            <span>Dispatch plan</span>
            <span className="font-mono normal-case tracking-normal">
              {emergencies.find((e) => e.id === activeEmergencyId)?.label ?? "Emergency"}
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
            <dt className="text-muted-foreground">Emergency</dt>
            <dd className="truncate font-medium">{plan.emergencyText}</dd>
            <dt className="text-muted-foreground">Patient</dt>
            <dd className="font-mono">{plan.patient.lat.toFixed(5)}, {plan.patient.lng.toFixed(5)}</dd>
            <dt className="text-muted-foreground">Required</dt>
            <dd>
              {plan.requiredTreatment}{" "}
              <span className={plan.capabilityVerified ? "text-emerald-700" : "text-amber-700"}>
                ({plan.capabilityVerified ? "capability verified" : "capability unverified"})
              </span>
            </dd>
            <dt className="text-muted-foreground">Ambulance</dt>
            <dd className="font-mono">{plan.ambulanceId} · {plan.ambulanceType}</dd>
            <dt className="text-muted-foreground">Home base</dt>
            <dd className="truncate">{plan.homeHospitalName}</dd>
            <dt className="text-muted-foreground">Destination</dt>
            <dd className="truncate">{plan.destinationHospitalName}</dd>
            <dt className="text-muted-foreground">Route</dt>
            <dd className="truncate">{plan.routeLabel}</dd>
            <dt className="text-muted-foreground">Status</dt>
            <dd className="truncate">{status?.ambulanceStatus ?? "dispatched"}</dd>
            <dt className="text-muted-foreground">ETA</dt>
            <dd className="font-mono">
              {status?.etaPatient != null
                ? `patient ${status.etaPatient.toFixed(0)} s`
                : status?.etaHospital != null
                  ? `hospital ${status.etaHospital.toFixed(0)} s`
                  : plan.etaToPatientS != null
                    ? `patient ${plan.etaToPatientS.toFixed(0)} s`
                    : "—"}
            </dd>
          </dl>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {plan.eligibleHospitals} hospital(s) passed the treatment check · {plan.excludedHospitals} excluded · {plan.availableAmbulances} ambulance(s) available
          </p>
        </div>
      )}

      {dispatchError && (
        <div className="flex items-start gap-2 rounded-md border border-red-500/50 bg-red-50 px-3 py-2 text-xs text-red-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {dispatchError}
        </div>
      )}

      <Button
        onClick={onDispatch}
        disabled={dispatching}
        className="w-full bg-red-600 text-white hover:bg-red-500 font-semibold tracking-wide"
        size="lg"
      >
        <Siren className="mr-2 h-4 w-4" />
        {dispatching ? "DISPATCHING…" : "DISPATCH AMBULANCE"}
      </Button>
      <div className="min-h-[40px]">
        {dispatching && (
          <div className="rounded-md border border-amber-500/50 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Fetching OpenStreetMap data, discovering hospitals, quick-training the PPO agent…
            {training === null && <span className="ml-1 animate-pulse">⣾</span>}
          </div>
        )}
      </div>
      {status?.phase === "error" && status.errorMessage && (
        <div className="flex items-start gap-2 rounded-md border border-red-500/50 bg-red-50 px-3 py-2 text-xs text-red-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {status.errorMessage}
        </div>
      )}
    </div>
  );
}
