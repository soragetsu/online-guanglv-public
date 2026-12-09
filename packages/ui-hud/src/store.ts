import { create } from 'zustand';
import type {
  EnginePerformanceStats,
  TransitionState,
  VehicleTelemetry,
  WorldMeta,
} from '@guanglv/shared-protocol';

export type PhotoPoseId = 'stand' | 'wave' | 'cheer';
export type PhotoFilterId = 'none' | 'qinglv-film' | 'warm-vintage' | 'fresh-bright';
export type TimeOfDayId = 'day' | 'golden' | 'sunset';

export interface HudStoreState {
  currentWorld: WorldMeta | null;
  worlds: WorldMeta[];
  telemetry: VehicleTelemetry;
  transition: TransitionState;
  perfStats: EnginePerformanceStats;
  touchControlsVisible: boolean;
  isReady: boolean;

  // v0.3/v0.4 Cultural-Tourism UI State Machine
  debugVisible: boolean;
  pointerLocked: boolean;
  photoMode: boolean;
  photoPose: PhotoPoseId;
  photoFilter: PhotoFilterId;
  photoGridVisible: boolean;
  photoFov: number;
  timeOfDay: TimeOfDayId;
  exhibitionOpen: boolean;
  hqStamped: boolean;
  stampedLandmarks: string[];
  audioMuted: boolean;
  bgmMuted: boolean;
  bgmTrackName: string;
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
  setPhotoPose: (pose: PhotoPoseId) => void;
  setPhotoFilter: (filter: PhotoFilterId) => void;
  togglePhotoGrid: () => void;
  setPhotoFov: (fov: number) => void;
  setTimeOfDay: (preset: TimeOfDayId) => void;
  setExhibitionOpen: (open: boolean) => void;
  setHqStamped: (stamped: boolean) => void;
  addPassportStamp: (landmarkId: string) => boolean;
  setAudioMuted: (muted: boolean) => void;
  setBgmMuted: (muted: boolean) => void;
  setBgmTrackName: (name: string) => void;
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

const readInitialStamps = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('guanglv_passport_stamps');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String);
    }
    if (window.localStorage.getItem('guanglv_hq_stamped') === '1') {
      return ['hq-exhibition-pillar'];
    }
  } catch {
    // Ignore storage errors
  }
  return [];
};

const initialStamps = readInitialStamps();

export const useHudStore = create<HudStoreState>((set, get) => ({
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
  photoPose: 'stand',
  photoFilter: 'none',
  photoGridVisible: true,
  photoFov: 54,
  timeOfDay: 'day',
  exhibitionOpen: false,
  hqStamped: initialStamps.includes('hq-exhibition-pillar'),
  stampedLandmarks: initialStamps,
  audioMuted: false,
  bgmMuted: false,
  bgmTrackName: '青绿漫步',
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
  setPhotoPose: (photoPose) => set({ photoPose }),
  setPhotoFilter: (photoFilter) => set({ photoFilter }),
  togglePhotoGrid: () => set((s) => ({ photoGridVisible: !s.photoGridVisible })),
  setPhotoFov: (photoFov) => set({ photoFov }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  setExhibitionOpen: (exhibitionOpen) => set({ exhibitionOpen }),
  setHqStamped: (hqStamped) => {
    if (hqStamped) {
      get().addPassportStamp('hq-exhibition-pillar');
    } else {
      set({ hqStamped: false });
    }
  },
  addPassportStamp: (landmarkId) => {
    const cur = get().stampedLandmarks;
    if (cur.includes(landmarkId)) return false;
    const next = [...cur, landmarkId];
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('guanglv_passport_stamps', JSON.stringify(next));
        if (next.includes('hq-exhibition-pillar')) {
          window.localStorage.setItem('guanglv_hq_stamped', '1');
        }
      }
    } catch {
      // Ignore storage failures
    }
    set({
      stampedLandmarks: next,
      hqStamped: next.includes('hq-exhibition-pillar'),
    });
    return true;
  },
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setBgmMuted: (bgmMuted) => set({ bgmMuted }),
  setBgmTrackName: (bgmTrackName) => set({ bgmTrackName }),
  setToastMessage: (toastMessage) => set({ toastMessage }),
  setLastPostcardUrl: (lastPostcardUrl) => set({ lastPostcardUrl }),
}));
