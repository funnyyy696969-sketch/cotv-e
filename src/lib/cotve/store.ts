import { create } from "zustand";
import type {
  AmbulanceView,
  Classification,
  HospitalCandidate,
  LatLng,
  RouteDebug,
  SimEvent,
  TripMetrics,
} from "./types";
import type { ControllerStatus } from "./simulation";
import type { QuickTrainResult } from "./ppo";
import type { EmergencyPoint } from "./emergencies";
import type { DispatchPlan } from "./dispatchFlow";

export interface UiState {
  patient: LatLng | null;
  /** emergencies located for this simulation (one is active at a time) */
  emergencies: EmergencyPoint[];
  activeEmergencyId: string | null;
  emergencyText: string;
  networkInfo: string | null;
  hospitals: HospitalCandidate[];
  hospitalsLoading: boolean;
  hospitalsError: string | null;
  /** treatment hospital (destination) */
  selectedHospital: HospitalCandidate | null;
  /** the dispatched unit's HOME hospital */
  dispatchHospital: HospitalCandidate | null;
  depotLatLng: LatLng | null;
  dispatching: boolean;
  status: ControllerStatus | null;
  metrics: TripMetrics | null;
  events: SimEvent[];
  training: QuickTrainResult | null;
  routeLatLngs: [number, number][];
  /** auditable A* numbers for the active route (start/dest nodes, distances) */
  routeDebug: RouteDebug | null;
  /** patient + hospital ROAD-ACCESS points (lat,lng) for map display */
  patientAccessLatLng: [number, number] | null;
  hospitalAccessLatLng: [number, number] | null;
  /** blocked road polylines (accident scenarios), geometry-true */
  blockedPolys: [number, number][][];
  classification: Classification | null;
  /** live state of EVERY simulated ambulance (hospital-based) */
  fleet: AmbulanceView[];
  /** the dispatch plan for the active emergency (requirement 15) */
  plan: DispatchPlan | null;
  saved: boolean;
  /** true once a real road network has been built (3D scene gate) */
  networkReady: boolean;
  /** bumped per dispatch so the 3D scene remounts on a fresh graph */
  simVersion: number;
  /** bumped when a road is blocked (accident) so renderers refresh */
  blockVersion: number;
  set: (p: Partial<UiState>) => void;
}

export const useSimStore = create<UiState>((set) => ({
  patient: null,
  emergencies: [],
  activeEmergencyId: null,
  emergencyText: "",
  networkInfo: null,
  hospitals: [],
  hospitalsLoading: false,
  hospitalsError: null,
  selectedHospital: null,
  dispatchHospital: null,
  depotLatLng: null,
  dispatching: false,
  status: null,
  metrics: null,
  events: [],
  training: null,
  routeLatLngs: [],
  routeDebug: null,
  patientAccessLatLng: null,
  hospitalAccessLatLng: null,
  blockedPolys: [],
  classification: null,
  fleet: [],
  plan: null,
  saved: false,
  networkReady: false,
  simVersion: 0,
  blockVersion: 0,
  set: (p) => set(p),
}));
