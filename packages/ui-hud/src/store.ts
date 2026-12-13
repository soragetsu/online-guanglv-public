import { create } from 'zustand';
import type { MiniGameSlotId } from '@guanglv/mini-games';
import {
  DEFAULT_AVATAR_CONFIG,
  DEFAULT_GAME_DAY_CYCLE_SEC,
  FREE_COSMETIC_IDS,
  type EconomySnapshot,
  type EnginePerformanceStats,
  type PhotoFilterId,
  type PlayerProfile,
  type TransitionState,
  type VehicleTelemetry,
  type VisualQualityTier,
  type WorldEnvironmentSnapshot,
  type WorldMeta,
} from '@guanglv/shared-protocol';

export type { PhotoFilterId } from '@guanglv/shared-protocol';

export type PhotoPoseId = 'stand' | 'wave' | 'cheer';
export type TimeOfDayId = 'day' | 'golden' | 'sunset';
export type NetworkStatus = 'connecting' | 'online' | 'offline-fallback';
export type MobileDrivingControlMode = 'arcade' | 'pedals' | 'joystick';

export interface MobileUiState {
  isTouchDevice: boolean;
  isCompactViewport: boolean;
  isPortrait: boolean;
  isFullscreen: boolean;
  isStandalonePwa: boolean;
  fullscreenSupported: boolean;
  isIosSafariPromptable: boolean;
  drivingMode: MobileDrivingControlMode;
  autoCruiseActive: boolean;
  cameraSensitivity: number;
  hapticsEnabled: boolean;
  menuDrawerOpen: boolean;
  landscapeHintDismissed: boolean;
  iosPwaHintDismissed: boolean;
  iosPwaModalOpen: boolean;
}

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

export interface RaftingHudState {
  active: boolean;
  finished: boolean;
  mode: 'fun' | 'relaxed';
  progressPct: number;
  speedKmh: number;
  actIndex: number;
  actTitle: string;
  actSubtitle: string;
  badgesCollected: number;
  badgesTotal: number;
  elapsedSec: number;
  collisionCount: number;
  boostReadyPct: number;
  inCave: boolean;
  inStarlightCave: boolean;
  starsEarned?: number;
  score?: number;
  rewardCoins?: number;
}

export interface BotanyGuideCardState {
  id: string;
  title: string;
  latinName: string;
  eraTag: string;
  protectionLevel: string;
  summary: string;
  highlights: string[];
  accentColor: string;
}

export interface HudStoreState {
  currentWorld: WorldMeta | null;
  worlds: WorldMeta[];
  telemetry: VehicleTelemetry;
  transition: TransitionState;
  perfStats: EnginePerformanceStats;
  touchControlsVisible: boolean;
  isReady: boolean;
  mobileUi: MobileUiState;

  // Unified Player Identity, Economy & Multiplayer State (synced from HybridGuanglvBridge)
  networkStatus: NetworkStatus;
  onlineCount: number;
  profile: PlayerProfile;
  economy: EconomySnapshot;
  onboardingOpen: boolean;
  wardrobeOpen: boolean;
  walletOpen: boolean;
  guideRequest: string | null;
  coinPopups: CoinGainPopup[];

  // Cultural-Tourism UI State Machine
  debugVisible: boolean;
  perfOverlayVisible: boolean;
  qualityTier: VisualQualityTier;
  colliderDebugVisible: boolean;
  pointerLocked: boolean;
  photoMode: boolean;
  photoPose: PhotoPoseId;
  photoFilter: PhotoFilterId;
  photoGridVisible: boolean;
  photoFov: number;
  timeOfDay: TimeOfDayId;
  environment: WorldEnvironmentSnapshot;
  tiltShiftEnabled: boolean;
  exhibitionOpen: boolean;
  activeMiniGame: ActiveMiniGameSession | null;
  miniGameHubOpen: boolean;
  miniGameHubTab: 'games' | 'dex' | 'garage';
  fishing: FishingHudState;
  lastFishCatchBanner: FishCatchBanner | null;
  rafting: RaftingHudState;
  activeBotanyGuide: BotanyGuideCardState | null;
  unlockedBotanyIds: string[];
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
  setMobileViewport: (
    patch: Partial<
      Pick<
        MobileUiState,
        | 'isTouchDevice'
        | 'isCompactViewport'
        | 'isPortrait'
        | 'isFullscreen'
        | 'isStandalonePwa'
        | 'fullscreenSupported'
        | 'isIosSafariPromptable'
      >
    >
  ) => void;
  setMobileDrivingMode: (mode: MobileDrivingControlMode) => void;
  setMobileAutoCruiseActive: (active: boolean) => void;
  setMobileCameraSensitivity: (scale: number) => void;
  setMobileHapticsEnabled: (enabled: boolean) => void;
  setMobileMenuDrawerOpen: (open: boolean) => void;
  dismissLandscapeHint: () => void;
  dismissIosPwaHint: () => void;
  setIosPwaModalOpen: (open: boolean) => void;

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
  setPerfOverlayVisible: (visible: boolean) => void;
  togglePerfOverlayVisible: () => void;
  setQualityTier: (tier: VisualQualityTier) => void;
  setColliderDebugVisible: (visible: boolean) => void;
  setPointerLocked: (locked: boolean) => void;
  setPhotoMode: (active: boolean) => void;
  togglePhotoMode: () => void;
  setPhotoPose: (pose: PhotoPoseId) => void;
  setPhotoFilter: (filter: PhotoFilterId) => void;
  togglePhotoGrid: () => void;
  setPhotoFov: (fov: number) => void;
  setTimeOfDay: (preset: TimeOfDayId) => void;
  setEnvironment: (environment: WorldEnvironmentSnapshot) => void;
  setTiltShiftEnabled: (enabled: boolean) => void;
  setExhibitionOpen: (open: boolean) => void;
  setActiveMiniGame: (session: ActiveMiniGameSession | null) => void;
  setMiniGameHubOpen: (open: boolean, tab?: 'games' | 'dex' | 'garage') => void;
  setMiniGameHubTab: (tab: 'games' | 'dex' | 'garage') => void;
  setFishingState: (state: FishingHudState) => void;
  setLastFishCatchBanner: (banner: FishCatchBanner | null) => void;
  setRaftingState: (state: Partial<RaftingHudState>) => void;
  setActiveBotanyGuide: (guide: BotanyGuideCardState | null) => void;
  markBotanyUnlocked: (id: string) => void;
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

const DEFAULT_ENVIRONMENT: WorldEnvironmentSnapshot = {
  timeHours: 10.5,
  timeFormatted: '10:30',
  phaseId: 'day',
  phaseLabel: '清透晴昼',
  phaseIcon: '☀️',
  legacyTimeOfDay: 'day',
  sunElevationDeg: 58,
  isNight: false,
  nightFactor: 0,
  warmGlowFactor: 0.14,
  headlightsRecommended: false,
  weather: 'clear',
  targetWeather: 'clear',
  weatherLabel: '晴朗',
  weatherIcon: '☀️',
  weatherTransition: 1,
  rainIntensity: 0,
  wetness: 0,
  cloudCoverage: 0.24,
  fogDensityFactor: 1,
  windStrength: 1,
  lightningPulse: 0,
  timeMode: 'server',
  timeScale: 1,
  weatherMode: 'server',
  authority: 'offline-fallback',
  cycleDurationSec: DEFAULT_GAME_DAY_CYCLE_SEC,
  serverSynced: false,
  serverNowMs: Date.now(),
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

const MOBILE_PREFS_KEY = 'guanglv_mobile_prefs_v1';

interface PersistedMobilePrefs {
  drivingMode?: MobileDrivingControlMode;
  cameraSensitivity?: number;
  hapticsEnabled?: boolean;
  iosPwaHintDismissed?: boolean;
}

function loadMobilePrefs(): PersistedMobilePrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MOBILE_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedMobilePrefs;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveMobilePrefs(patch: PersistedMobilePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    const cur = loadMobilePrefs();
    window.localStorage.setItem(MOBILE_PREFS_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {
    // Ignore storage errors in private mode
  }
}

const detectInitialTouch = (): boolean => {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(pointer: coarse)').matches) return true;
    if (window.matchMedia('(pointer: fine)').matches) return window.innerWidth < 820;
  }
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return (
    (('ontouchstart' in window || navigator.maxTouchPoints > 0) && shortSide <= 920) ||
    window.innerWidth < 820
  );
};

const resolveDrivingMode = (saved?: string): MobileDrivingControlMode => {
  if (saved === 'pedals' || saved === 'joystick' || saved === 'arcade') return saved;
  return 'arcade';
};

const createInitialMobileUi = (): MobileUiState => {
  const prefs = loadMobilePrefs();
  if (typeof window === 'undefined') {
    return {
      isTouchDevice: false,
      isCompactViewport: false,
      isPortrait: false,
      isFullscreen: false,
      isStandalonePwa: false,
      fullscreenSupported: false,
      isIosSafariPromptable: false,
      drivingMode: resolveDrivingMode(prefs.drivingMode),
      autoCruiseActive: false,
      cameraSensitivity:
        typeof prefs.cameraSensitivity === 'number'
          ? Math.max(0.5, Math.min(2.0, prefs.cameraSensitivity))
          : 1.0,
      hapticsEnabled: prefs.hapticsEnabled ?? true,
      menuDrawerOpen: false,
      landscapeHintDismissed: false,
      iosPwaHintDismissed: Boolean(prefs.iosPwaHintDismissed),
      iosPwaModalOpen: false,
    };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const touch = detectInitialTouch();
  const shortSide = Math.min(w, h);
  return {
    isTouchDevice: touch,
    isCompactViewport: w < 900 || (touch && shortSide <= 560),
    isPortrait: h > w,
    isFullscreen: false,
    isStandalonePwa: false,
    fullscreenSupported: false,
    isIosSafariPromptable: false,
    drivingMode: resolveDrivingMode(prefs.drivingMode),
    autoCruiseActive: false,
    cameraSensitivity:
      typeof prefs.cameraSensitivity === 'number'
        ? Math.max(0.5, Math.min(2.0, prefs.cameraSensitivity))
        : 1.0,
    hapticsEnabled: prefs.hapticsEnabled ?? true,
    menuDrawerOpen: false,
    landscapeHintDismissed: false,
    iosPwaHintDismissed: Boolean(prefs.iosPwaHintDismissed),
    iosPwaModalOpen: false,
  };
};

const detectInitialDebug = (): boolean => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('debug') === '1';
};

const detectInitialPerfOverlay = (): boolean => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('perf') === '1';
};

export const useHudStore = create<HudStoreState>((set) => ({
  currentWorld: null,
  worlds: [],
  telemetry: DEFAULT_TELEMETRY,
  transition: DEFAULT_TRANSITION,
  perfStats: DEFAULT_PERF,
  touchControlsVisible: detectInitialTouch(),
  isReady: false,
  mobileUi: createInitialMobileUi(),

  networkStatus: 'connecting',
  onlineCount: 1,
  profile: DEFAULT_PROFILE,
  economy: DEFAULT_ECONOMY,
  onboardingOpen: false,
  wardrobeOpen: false,
  walletOpen: false,
  guideRequest: null,
  coinPopups: [],

  debugVisible: detectInitialDebug(),
  perfOverlayVisible: detectInitialPerfOverlay(),
  qualityTier: detectInitialTouch() ? 'mobile-60' : 'ultra',
  colliderDebugVisible: false,
  pointerLocked: false,
  photoMode: false,
  photoPose: 'stand',
  photoFilter: 'none',
  photoGridVisible: true,
  photoFov: 54,
  timeOfDay: 'day',
  environment: DEFAULT_ENVIRONMENT,
  tiltShiftEnabled: false,
  exhibitionOpen: false,
  activeMiniGame: null,
  miniGameHubOpen: false,
  miniGameHubTab: 'games',
  fishing: DEFAULT_FISHING,
  lastFishCatchBanner: null,
  rafting: {
    active: false,
    finished: false,
    mode: 'fun',
    progressPct: 0,
    speedKmh: 0,
    actIndex: 1,
    actTitle: '',
    actSubtitle: '',
    badgesCollected: 0,
    badgesTotal: 10,
    elapsedSec: 0,
    collisionCount: 0,
    boostReadyPct: 100,
    inCave: false,
    inStarlightCave: false,
  },
  activeBotanyGuide: null,
  unlockedBotanyIds: [],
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
  setMobileViewport: (patch) =>
    set((s) => {
      const nextMobileUi = { ...s.mobileUi, ...patch };
      const shouldSyncTouch =
        patch.isCompactViewport !== undefined || patch.isTouchDevice !== undefined;
      return {
        mobileUi: nextMobileUi,
        touchControlsVisible: shouldSyncTouch
          ? nextMobileUi.isCompactViewport || nextMobileUi.isTouchDevice
          : s.touchControlsVisible,
      };
    }),
  setMobileDrivingMode: (drivingMode) => {
    saveMobilePrefs({ drivingMode });
    set((s) => ({ mobileUi: { ...s.mobileUi, drivingMode, autoCruiseActive: false } }));
  },
  setMobileAutoCruiseActive: (autoCruiseActive) =>
    set((s) =>
      s.mobileUi.autoCruiseActive === autoCruiseActive
        ? s
        : { mobileUi: { ...s.mobileUi, autoCruiseActive } }
    ),
  setMobileCameraSensitivity: (scale) => {
    const cameraSensitivity = Math.max(0.5, Math.min(2.0, Number(scale.toFixed(2))));
    saveMobilePrefs({ cameraSensitivity });
    set((s) => ({ mobileUi: { ...s.mobileUi, cameraSensitivity } }));
  },
  setMobileHapticsEnabled: (hapticsEnabled) => {
    saveMobilePrefs({ hapticsEnabled });
    set((s) => ({ mobileUi: { ...s.mobileUi, hapticsEnabled } }));
  },
  setMobileMenuDrawerOpen: (menuDrawerOpen) =>
    set((s) => ({ mobileUi: { ...s.mobileUi, menuDrawerOpen } })),
  dismissLandscapeHint: () =>
    set((s) => ({ mobileUi: { ...s.mobileUi, landscapeHintDismissed: true } })),
  dismissIosPwaHint: () => {
    saveMobilePrefs({ iosPwaHintDismissed: true });
    set((s) => ({
      mobileUi: { ...s.mobileUi, iosPwaHintDismissed: true, iosPwaModalOpen: false },
    }));
  },
  setIosPwaModalOpen: (iosPwaModalOpen) =>
    set((s) => ({ mobileUi: { ...s.mobileUi, iosPwaModalOpen } })),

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
  setPerfOverlayVisible: (perfOverlayVisible) => set({ perfOverlayVisible }),
  togglePerfOverlayVisible: () =>
    set((s) => ({ perfOverlayVisible: !s.perfOverlayVisible })),
  setQualityTier: (qualityTier) => set({ qualityTier }),
  setColliderDebugVisible: (colliderDebugVisible) => set({ colliderDebugVisible }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  setPhotoMode: (photoMode) => set({ photoMode }),
  togglePhotoMode: () => set((s) => ({ photoMode: !s.photoMode })),
  setPhotoPose: (photoPose) => set({ photoPose }),
  setPhotoFilter: (photoFilter) => set({ photoFilter }),
  togglePhotoGrid: () => set((s) => ({ photoGridVisible: !s.photoGridVisible })),
  setPhotoFov: (photoFov) => set({ photoFov }),
  setTimeOfDay: (timeOfDay) => set({ timeOfDay }),
  setEnvironment: (environment) =>
    set({
      environment,
      timeOfDay: environment.legacyTimeOfDay,
    }),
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
  setRaftingState: (patch) =>
    set((s) => ({
      rafting: { ...s.rafting, ...patch },
    })),
  setActiveBotanyGuide: (activeBotanyGuide) => set({ activeBotanyGuide }),
  markBotanyUnlocked: (id) =>
    set((s) => ({
      unlockedBotanyIds: s.unlockedBotanyIds.includes(id)
        ? s.unlockedBotanyIds
        : [...s.unlockedBotanyIds, id],
    })),
  setAudioMuted: (audioMuted) => set({ audioMuted }),
  setBgmMuted: (bgmMuted) => set({ bgmMuted }),
  setBgmTrackName: (bgmTrackName) => set({ bgmTrackName }),
  setToastMessage: (toastMessage) => set({ toastMessage }),
  setLastPostcardUrl: (lastPostcardUrl) => set({ lastPostcardUrl }),
}));
