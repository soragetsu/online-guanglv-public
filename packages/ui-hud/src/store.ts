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

  // v0.3 Cultural-Tourism UI State Machine
  debugVisible: boolean;
  pointerLocked: boolean;
  photoMode: boolean;
  exhibitionOpen: boolean;
  hqStamped: boolean;
  audioMuted: boolean;
  toastMessage: string | null;
  lastPostcardUrl: string | null;

  setWorlds: (worlds: WorldMeta[]) => void;
  setCurrentWorld: (world: WorldMeta) => void;
  setTelemetry: (telemetry: VehicleTelemetry) => void;
  setTransition: (transition: TransitionState) => void;
  setPerfStats: (stats: EnginePerformanceStats) => void;
  setTouchControlsVisible: (visible: boolean) => void;
  toggleTouchControls: () => void;
  setReady: (ready: boolean) => void;

  setDebugVisible: (visible: boolean) => void;
  toggleDebugVisible: () => void;
  setPointerLocked: (locked: boolean) => void;
  setPhotoMode: (active: boolean) => void;
  togglePhotoMode: () => void;
  setExhibitionOpen: (open: boolean) => void;
  setHqStamped: (stamped: boolean) => void;
  setAudioMuted: (muted: boolean) => void;
  setToastMessage: (msg: string | null) => void;
  setLastPostcardUrl: (url: string | null) => void;
}

const DEFAULT_TELEMETRY: VehicleTelemetry = {
  mode: 'on-foot',
  activeVehicleId: null,
  activeVehicleName: null,
  activeVehicleKind: null,
  nearbyVehicle: null,
  nearbyInteractable: null,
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

const detectInitialDebug = (): boolean => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('debug') === '1';
};

const readInitialHqStamped = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('guanglv_hq_stamped') === '1';
  } catch {
    return false;
  }
};

export const useHudStore = create<HudStoreState>((set) => ({
  currentWorld: null,
  worlds: [],
  telemetry: DEFAULT_TELEMETRY,
  transition: DEFAULT_TRANSITION,
  perfStats: DEFAULT_PERF,
  touchControlsVisible: detectInitialTouch(),
  isReady: false,

  debugVisible: detectInitialDebug(),
  pointerLocked: false,
  photoMode: false,
  exhibitionOpen: false,
  hqStamped: readInitialHqStamped(),
  audioMuted: false,
  toastMessage: null,
  lastPostcardUrl: null,

  setWorlds: (worlds) => set({ worlds }),
  setCurrentWorld: (currentWorld) => set({ currentWorld }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setTransition: (transition) => set({ transition }),
  setPerfStats: (perfStats) => set({ perfStats }),
  setTouchControlsVisible: (touchControlsVisible) => set({ touchControlsVisible }),
  toggleTouchControls: () =>
    set((s) => ({ touchControlsVisible: !s.touchControlsVisible })),
  setReady: (isReady) => set({ isReady }),

  setDebugVisible: (debugVisible) => set({ debugVisible }),
  toggleDebugVisible: () => set((s) => ({ debugVisible: !s.debugVisible })),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setPhotoMode: (photoMode) => set({ photoMode }),
  togglePhotoMode: () => set((s) => ({ photoMode: !s.photoMode })),
  setExhibitionOpen: (exhibitionOpen) => set({ exhibitionOpen }),
  setHqStamped: (hqStamped) => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('guanglv_hq_stamped', hqStamped ? '1' : '0');
      }
    } catch {
      // Ignore storage failures
    }
    set({ hqStamped });
  },
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setToastMessage: (toastMessage) => set({ toastMessage }),
  setLastPostcardUrl: (lastPostcardUrl) => set({ lastPostcardUrl }),
}));
