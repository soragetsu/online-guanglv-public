import { create } from 'zustand';
import type { MiniGameSlotId } from '@guanglv/mini-games';
import {
  DEFAULT_AVATAR_CONFIG,
  FREE_COSMETIC_IDS,
  type EconomySnapshot,
  type EnginePerformanceStats,
  type PhotoFilterId,
  type PlayerProfile,
  type TransitionState,
  type VehicleTelemetry,
  type WorldMeta,
} from '@guanglv/shared-protocol';

export type { PhotoFilterId } from '@guanglv/shared-protocol';

export type PhotoPoseId = 'stand' | 'wave' | 'cheer';
export type TimeOfDayId = 'day' | 'golden' | 'sunset';
export type NetworkStatus = 'connecting' | 'online' | 'offline-fallback';

export interface ActiveMiniGameSession {
  gameId: MiniGameSlotId;
  interactableId?: string;
  payload?: Record<string, unknown>;
}

export interface FishingHudState {
  active: boolean;
  pierId: string;
  pierLabel: string;
  phase:
    | 'inactive'
    | 'ready'
    | 'charging'
    | 'casting'
    | 'waiting'
    | 'biting'
    | 'reeling'
    | 'caught'
    | 'escaped';
  chargePower: number;
  castDistanceM: number;
  biteTimeLeft: number;
  fishPos: number;
  barPos: number;
  barSize: number;
  captureProgress: number;
  isBarOverlapping: boolean;
  hooked: {
    speciesId: string;
    speciesName: string;
    rarity: string;
    rarityLabel: string;
    icon: string;
  } | null;
  statusHint: string;
  sessionCatches: number;
}

export interface FishCatchBanner {
  speciesId: string;
  speciesName: string;
  rarity: string;
  rarityLabel: string;
  icon: string;
  weightKg: number;
  lengthCm: number;
  deltaCoins: number;
  isNewSpecies: boolean;
  isNewRecord: boolean;
  description: string;
  bonusVoucherCode?: string;
}

export interface CoinGainPopup {
  id: string;
  delta: number;
  label: string;
}

export interface HudStoreState {
  currentWorld: WorldMeta | null;
  worlds: WorldMeta[];
  telemetry: VehicleTelemetry;
  transition: TransitionState;
  perfStats: EnginePerformanceStats;
  touchControlsVisible: boolean;
  isReady: boolean;

  // Unified Player Identity, Economy & Multiplayer State (synced from HybridGuanglvBridge)
  networkStatus: NetworkStatus;
  onlineCount: number;
  profile: PlayerProfile;
  economy: EconomySnapshot;
  onboardingOpen: boolean;
  wardrobeOpen: boolean;
  walletOpen: boolean;
  coinPopups: CoinGainPopup[];

  // Cultural-Tourism UI State Machine
  debugVisible: boolean;
  colliderDebugVisible: boolean;
  pointerLocked: boolean;
  photoMode: boolean;
  photoPose: PhotoPoseId;
  photoFilter: PhotoFilterId;
  photoGridVisible: boolean;
  photoFov: number;
  timeOfDay: TimeOfDayId;
  tiltShiftEnabled: boolean;
  exhibitionOpen: boolean;
  activeMiniGame: ActiveMiniGameSession | null;
  miniGameHubOpen: boolean;
  miniGameHubTab: 'games' | 'dex' | 'garage';
  fishing: FishingHudState;
  lastFishCatchBanner: FishCatchBanner | null;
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

  setNetworkStatus: (status: NetworkStatus) => void;
  setOnlineCount: (count: number) => void;
  setProfile: (profile: PlayerProfile) => void;
  setEconomy: (economy: EconomySnapshot) => void;
  setOnboardingOpen: (open: boolean) => void;
  setWardrobeOpen: (open: boolean) => void;
  setWalletOpen: (open: boolean) => void;
  pushCoinPopup: (delta: number, label: string) => void;
  dismissCoinPopup: (id: string) => void;

  setDebugVisible: (visible: boolean) => void;
  toggleDebugVisible: () => void;
  setColliderDebugVisible: (visible: boolean) => void;
  setPointerLocked: (locked: boolean) => void;
  setPhotoMode: (active: boolean) => void;
  togglePhotoMode: () => void;
  setPhotoPose: (pose: PhotoPoseId) => void;
  setPhotoFilter: (filter: PhotoFilterId) => void;
  togglePhotoGrid: () => void;
  setPhotoFov: (fov: number) => void;
  setTimeOfDay: (preset: TimeOfDayId) => void;
  setTiltShiftEnabled: (enabled: boolean) => void;
  setExhibitionOpen: (open: boolean) => void;
  setActiveMiniGame: (session: ActiveMiniGameSession | null) => void;
  setMiniGameHubOpen: (open: boolean, tab?: 'games' | 'dex' | 'garage') => void;
  setMiniGameHubTab: (tab: 'games' | 'dex' | 'garage') => void;
  setFishingState: (state: FishingHudState) => void;
  setLastFishCatchBanner: (banner: FishCatchBanner | null) => void;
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

const DEFAULT_PROFILE: PlayerProfile = {
  userId: 'guest',
  nickname: '青绿旅人',
  avatar: { ...DEFAULT_AVATAR_CONFIG },
  onboarded: false,
  createdAt: 0,
  updatedAt: 0,
};

const DEFAULT_ECONOMY: EconomySnapshot = {
  coins: 100,
  totalEarnedCoins: 100,
  stamps: [],
  unlockedItems: [...FREE_COSMETIC_IDS],
  vouchers: [],
  recentLedger: [],
  miniGameScores: {},
  fishingDex: {},
  miniGameAchievements: [],
};

const DEFAULT_FISHING: FishingHudState = {
  active: false,
  pierId: 'north',
  pierLabel: '邕江北木码头',
  phase: 'inactive',
  chargePower: 0,
  castDistanceM: 12,
  biteTimeLeft: 0,
  fishPos: 0.5,
  barPos: 0.35,
  barSize: 0.28,
  captureProgress: 0,
  isBarOverlapping: false,
  hooked: null,
  statusHint: '',
  sessionCatches: 0,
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

export const useHudStore = create<HudStoreState>((set) => ({
  currentWorld: null,
  worlds: [],
  telemetry: DEFAULT_TELEMETRY,
  transition: DEFAULT_TRANSITION,
  perfStats: DEFAULT_PERF,
  touchControlsVisible: detectInitialTouch(),
  isReady: false,

  networkStatus: 'connecting',
  onlineCount: 1,
  profile: DEFAULT_PROFILE,
  economy: DEFAULT_ECONOMY,
  onboardingOpen: false,
  wardrobeOpen: false,
  walletOpen: false,
  coinPopups: [],

  debugVisible: detectInitialDebug(),
  colliderDebugVisible: false,
  pointerLocked: false,
  photoMode: false,
  photoPose: 'stand',
  photoFilter: 'none',
  photoGridVisible: true,
  photoFov: 54,
  timeOfDay: 'day',
  tiltShiftEnabled: false,
  exhibitionOpen: false,
  activeMiniGame: null,
  miniGameHubOpen: false,
  miniGameHubTab: 'games',
  fishing: DEFAULT_FISHING,
  lastFishCatchBanner: null,
  hqStamped: false,
  stampedLandmarks: [],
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

  setNetworkStatus: (networkStatus) => set({ networkStatus }),
  setOnlineCount: (onlineCount) => set({ onlineCount: Math.max(1, onlineCount) }),
  setProfile: (profile) => set({ profile }),
  setEconomy: (economy) => {
    const stampedLandmarks = economy.stamps.map((s) => s.stampId);
    set({
      economy,
      stampedLandmarks,
      hqStamped: stampedLandmarks.includes('hq-exhibition-pillar'),
    });
  },
  setOnboardingOpen: (onboardingOpen) => set({ onboardingOpen }),
  setWardrobeOpen: (wardrobeOpen) => set({ wardrobeOpen }),
  setWalletOpen: (walletOpen) => set({ walletOpen }),
  pushCoinPopup: (delta, label) =>
    set((s) => ({
      coinPopups: [
        ...s.coinPopups.slice(-3),
        { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, delta, label },
      ],
    })),
  dismissCoinPopup: (id) =>
    set((s) => ({ coinPopups: s.coinPopups.filter((p) => p.id !== id) })),

  setDebugVisible: (debugVisible) => set({ debugVisible }),
  toggleDebugVisible: () => set((s) => ({ debugVisible: !s.debugVisible })),
  setColliderDebugVisible: (colliderDebugVisible) => set({ colliderDebugVisible }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setPhotoMode: (photoMode) => set({ photoMode }),
  togglePhotoMode: () => set((s) => ({ photoMode: !s.photoMode })),
  setPhotoPose: (photoPose) => set({ photoPose }),
  setPhotoFilter: (photoFilter) => set({ photoFilter }),
  togglePhotoGrid: () => set((s) => ({ photoGridVisible: !s.photoGridVisible })),
  setPhotoFov: (photoFov) => set({ photoFov }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  setTiltShiftEnabled: (tiltShiftEnabled) => set({ tiltShiftEnabled }),
  setExhibitionOpen: (exhibitionOpen) => set({ exhibitionOpen }),
  setActiveMiniGame: (activeMiniGame) => set({ activeMiniGame }),
  setMiniGameHubOpen: (miniGameHubOpen, tab) =>
    set((s) => ({
      miniGameHubOpen,
      miniGameHubTab: tab ?? s.miniGameHubTab,
    })),
  setMiniGameHubTab: (miniGameHubTab) => set({ miniGameHubTab }),
  setFishingState: (fishing) => set({ fishing }),
  setLastFishCatchBanner: (lastFishCatchBanner) => set({ lastFishCatchBanner }),
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setBgmMuted: (bgmMuted) => set({ bgmMuted }),
  setBgmTrackName: (bgmTrackName) => set({ bgmTrackName }),
  setToastMessage: (toastMessage) => set({ toastMessage }),
  setLastPostcardUrl: (lastPostcardUrl) => set({ lastPostcardUrl }),
}));
