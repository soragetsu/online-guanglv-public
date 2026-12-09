import { create } from 'zustand';
import type {
  EnginePerformanceStats,
  TransitionState,
  VehicleTelemetry,
  WorldMeta,
} from '@guanglv/shared-protocol';

export interface HudStoreState {
  currentWorld: WorldMeta | null;
  worlds: WorldMeta[];
  telemetry: VehicleTelemetry;
  transition: TransitionState;
  perfStats: EnginePerformanceStats;
  touchControlsVisible: boolean;
  isReady: boolean;

  setWorlds: (worlds: WorldMeta[]) => void;
  setCurrentWorld: (world: WorldMeta) => void;
  setTelemetry: (telemetry: VehicleTelemetry) => void;
  setTransition: (transition: TransitionState) => void;
  setPerfStats: (stats: EnginePerformanceStats) => void;
  setTouchControlsVisible: (visible: boolean) => void;
  toggleTouchControls: () => void;
  setReady: (ready: boolean) => void;
}

const DEFAULT_TELEMETRY: VehicleTelemetry = {
  mode: 'on-foot',
  activeVehicleId: null,
  activeVehicleName: null,
  activeVehicleKind: null,
  nearbyVehicle: null,
  speedKmh: 0,
  gear: 'W',
  rpmNormalized: 0,
  headingDeg: 0,
  position: [0, 0, 0],
  isBoosting: false,
  isHonking: false,
  isAutopilot: false,
  nearestPortal: null,
};

const DEFAULT_TRANSITION: TransitionState = {
  active: false,
  phase: 'idle',
  type: 'highway-tunnel',
  fromWorldId: null,
  toWorldId: null,
  targetMeta: null,
  progress: 0,
  distanceRemainingM: 0,
  bloomOpacity: 0,
  statusText: '',
};

const DEFAULT_PERF: EnginePerformanceStats = {
  fps: 60,
  drawCalls: 0,
  triangles: 0,
  activeWorldId: null,
};

const detectInitialTouch = (): boolean => {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 820;
};

export const useHudStore = create<HudStoreState>((set) => ({
  currentWorld: null,
  worlds: [],
  telemetry: DEFAULT_TELEMETRY,
  transition: DEFAULT_TRANSITION,
  perfStats: DEFAULT_PERF,
  touchControlsVisible: detectInitialTouch(),
  isReady: false,

  setWorlds: (worlds) => set({ worlds }),
  setCurrentWorld: (currentWorld) => set({ currentWorld }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setTransition: (transition) => set({ transition }),
  setPerfStats: (perfStats) => set({ perfStats }),
  setTouchControlsVisible: (touchControlsVisible) => set({ touchControlsVisible }),
  toggleTouchControls: () =>
    set((s) => ({ touchControlsVisible: !s.touchControlsVisible })),
  setReady: (isReady) => set({ isReady }),
}));
