import * as THREE from 'three';
import {
  landmarkToInteractable,
  registerLandmark,
  type ActiveEmoteState,
  type ActivityPresenceState,
  type AvatarConfig,
  type ControlMode,
  type EnginePerformanceStats,
  type IWorldModule,
  type LandmarkDefinition,
  type LocalPosePacket,
  type NearbyInteractableHint,
  type NearbyVehicleHint,
  type NearestPortalHint,
  type PlayerPresenceState,
  type QualityProfileSpec,
  type ServerEnvironmentState,
  type TransitionState,
  type Vec3Tuple,
  type VehiclePaintId,
  type VehicleTelemetry,
  type VisualQualityTier,
  type VisualQualityTierInput,
  type WorldEnvironmentControlPatch,
  type WorldEnvironmentSnapshot,
  type WorldMeta,
  type WorldPortalConfig,
  type WorldVehicleSpawnConfig,
} from '@guanglv/shared-protocol';
import { AssetKit } from './asset-kit';
import { AudioManager } from './audio-manager';
import { YongjiangFishingController, type FishingStartOptions } from './fishing-3d';
import { setActiveWorldSurfaceQuery } from './handling-profiles';
import { InputManager, type TouchActionKey } from './input-manager';
import { PhotoCameraController, type PhotoCameraStatus } from './photo-camera';
import { PhysicsWorld } from './physics';
import { PlayerAvatarActor } from './player-avatar';
import { RemotePlayerManager } from './remote-players';
import { EngineSeatSystem } from './seat-system';
import { StyleUnifier, type TimeOfDayPreset } from './style-unifier';
import {
  IDLE_TRANSITION_STATE,
  TransitionManager,
} from './transition/transition-manager';
import { VehicleActor } from './vehicle';
import { VehicleEffectsLayer } from './vehicle-effects';
import { applyVehicleLiveryToActor } from './vehicle-livery';
import { VehicleTweakpaneController } from './vehicle-tweakpane';
import {
  applyWorldQualityPolicy,
  detectDefaultQualityTier,
  DynamicDprGuard,
  getQualityProfileSpec,
  normalizeVisualQualityTier,
  saveQualityTier,
  syncPerfDomAttributes,
} from './visual/quality-profile';
import { RenderPipeline } from './visual/render-pipeline';
import { EnvironmentCycleController } from './visual/environment-cycle';
import { LightSourceManager } from './visual/light-source-manager';
import { enhanceMountedWorld } from './visual/scene-visual-enhancer';
import { setWorldWetShoreLines } from './visual/shader-hooks';
import { WeatherFxLayer } from './visual/weather-fx';
import type {
  GuanglvWorldRegistryEntry,
  WorldActivityOverride,
  WorldInteractableConfig,
  WorldRuntimeContext,
} from './world-context';

export interface EngineCallbacks {
  onWorldChanged?: (meta: WorldMeta) => void;
  onTransitionChange?: (state: TransitionState) => void;
  onTelemetry?: (telemetry: VehicleTelemetry) => void;
  onPerfStats?: (stats: EnginePerformanceStats) => void;
  onPortalApproach?: (portal: NearestPortalHint | null) => void;
  onPointerLockChange?: (locked: boolean) => void;
  onInteractableTriggered?: (interactable: WorldInteractableConfig) => void;
  onWorldEvent?: (eventType: string, payload?: Record<string, unknown>) => void;
  onLocalPoseSample?: (pose: LocalPosePacket) => void;
  onQualityChanged?: (profile: QualityProfileSpec) => void;
  onEnvironmentChange?: (snapshot: WorldEnvironmentSnapshot) => void;
}

export interface GuanglvEngineOptions {
  container: HTMLElement;
  registry: readonly GuanglvWorldRegistryEntry[];
  callbacks?: EngineCallbacks;
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/**
 * GuanglvEngine v0.2 (GTA-style Open World Core):
 * - Spawns players ON FOOT with a rigged CC0 character (walk / sprint / jump).
 * - Worlds populate multiple parked drivable vehicles (Nanning E-Scooter, Sports Convertible,
 *   Guanglv SUV, Taxi, Shuttle Bus). Approach any vehicle and press F/E (or tap button) to board/exit!
 * - Drive ANY vehicle into a highway gantry to trigger the infinite tunnel async world swap!
 */
export class GuanglvEngine {
  private readonly container: HTMLElement;
  private readonly registry: readonly GuanglvWorldRegistryEntry[];
  private readonly callbacks: EngineCallbacks;

  public readonly renderer: THREE.WebGLRenderer;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderPipeline: RenderPipeline;
  public readonly styleUnifier: StyleUnifier;
  public readonly assetKit: AssetKit;
  public readonly audio: AudioManager;
  public readonly input: InputManager;
  public readonly photoCamera: PhotoCameraController;
  public readonly player: PlayerAvatarActor;
  public readonly remotePlayers: RemotePlayerManager;
  public readonly defaultVehicle: VehicleActor;
  public readonly vehicleEffects: VehicleEffectsLayer;
  public readonly environmentCycle: EnvironmentCycleController;
  public readonly lighting: LightSourceManager;
  public readonly weatherFx: WeatherFxLayer;
  public readonly vehicleTweakpane: VehicleTweakpaneController;
  public readonly transitions: TransitionManager;
  public readonly fishing = new YongjiangFishingController();
  public readonly seatSystem = new EngineSeatSystem();

  /** Points to whichever vehicle is currently active (or defaultVehicle for legacy callers). */
  public get vehicle(): VehicleActor {
    return this.activeVehicle ?? this.defaultVehicle;
  }

  private readonly hornListeners = new Set<(pos: Vec3Tuple) => void>();
  private readonly worldQualityListeners = new Set<(profile: QualityProfileSpec) => void>();
  private readonly worldEnvironmentListeners = new Set<
    (snapshot: WorldEnvironmentSnapshot) => void
  >();
  private lastAutoHeadlights = false;
  private qualityProfile: QualityProfileSpec;
  private readonly dprGuard: DynamicDprGuard;
  private readonly maxAnisotropy: number;
  private activeVehiclePaint: VehiclePaintId = 'default';
  private modalOpen = false;
  private fallbackBeaconGroup: THREE.Group | null = null;
  private worldActivityOverride: WorldActivityOverride | null = null;
  private localActivityPresence: ActivityPresenceState | null = null;
  private latestInputState: ReturnType<InputManager['sample']> | null = null;

  private controlMode: ControlMode = 'on-foot';
  private activeVehicle: VehicleActor | null = null;
  private worldVehicles: VehicleActor[] = [];
  private parkingSpot: {position: Vec3Tuple; yaw: number} | null = null;
  private tunnelVehicle: VehicleActor | null = null;

  private worldScene: THREE.Scene | null = null;
  private worldPhysics: PhysicsWorld | null = null;
  private currentWorld: IWorldModule<WorldRuntimeContext> | null = null;
  private currentWorldCtx: WorldRuntimeContext | null = null;
  private activePortals: WorldPortalConfig[] = [];
  private activeInteractables: WorldInteractableConfig[] = [];

  // Staged target world built asynchronously during tunnel cruise
  private stagedScene: THREE.Scene | null = null;
  private stagedPhysics: PhysicsWorld | null = null;
  private stagedWorld: IWorldModule<WorldRuntimeContext> | null = null;
  private stagedCtx: WorldRuntimeContext | null = null;
  private stagedPortals: WorldPortalConfig[] = [];
  private stagedInteractables: WorldInteractableConfig[] = [];
  private stagedVehicles: VehicleActor[] = [];

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private portalCooldownSec = 0;
  private telemetryAccum = 0;
  private poseSyncAccum = 0;
  private avatarPreviewMode = false;
  private colliderDebugEnabled = false;
  private colliderDebugMesh: THREE.LineSegments | null = null;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private resetWasDown = false;
  private interactWasDown = false;
  private prevDrivingSpeedMs = 0;
  private collisionAudioCooldown = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(options: GuanglvEngineOptions) {
    this.container = options.container;
    this.registry = options.registry;
    this.callbacks = options.callbacks ?? {};

    const initialTier = detectDefaultQualityTier();
    this.qualityProfile = getQualityProfileSpec(initialTier);
    this.dprGuard = new DynamicDprGuard(this.qualityProfile);
    syncPerfDomAttributes(this.qualityProfile);

    // Enable hardware antialias at context creation:
    // - On `ultra`/`balanced` composer path, rendering targets an offscreen HalfFloat RT (negligible overhead)
    // - On `mobile-60`/`battery` direct-msaa path, activates zero-bandwidth on-chip Apple TBDR 4x MSAA!
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    this.renderer.setPixelRatio(this.dprGuard.getCurrentDpr());
    this.renderer.setSize(
      Math.max(1, this.container.clientWidth),
      Math.max(1, this.container.clientHeight)
    );
    this.applyRendererShadowConfig(this.qualityProfile);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    // Far clip adapts cleanly per quality tier (sky dome uses far-plane xyww projection so it never clips!)
    this.camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight),
      0.2,
      this.qualityProfile.cameraFar
    );

    this.styleUnifier = new StyleUnifier();
    this.styleUnifier.attachRenderer(this.renderer);
    this.styleUnifier.attachCamera(this.camera);
    this.styleUnifier.applyQualityProfile(this.qualityProfile);

    this.lighting = new LightSourceManager();
    this.styleUnifier.attachLightSourceManager(this.lighting);

    this.renderPipeline = new RenderPipeline(
      this.renderer,
      Math.max(1, this.container.clientWidth),
      Math.max(1, this.container.clientHeight),
      this.qualityProfile.tier
    );
    this.styleUnifier.setExposureHandler((exp, bloom) => {
      this.renderPipeline.setExposureBias(exp);
      this.renderPipeline.setBloomStrength(bloom);
    });
    this.assetKit = new AssetKit();
    this.audio = new AudioManager();
    this.input = new InputManager();
    this.photoCamera = new PhotoCameraController();
    this.input.attach(this.renderer.domElement);
    this.input.setPhotoHandlers(
      (dx, dy) => this.photoCamera.applyLookDelta(dx, dy),
      (dy) => this.photoCamera.applyWheelZoom(dy)
    );
    this.input.setOnPointerLockChange((locked) => {
      this.callbacks.onPointerLockChange?.(locked);
    });
    this.input.setOnFirstUserGesture(() => {
      this.audio.unlock();
    });

    this.player = new PlayerAvatarActor(this.styleUnifier);
    this.remotePlayers = new RemotePlayerManager(this.assetKit, this.styleUnifier);
    this.defaultVehicle = new VehicleActor(this.styleUnifier, {
      id: 'guanglv-express-suv',
      kind: 'suv',
      name: '广旅高速专车 SUV',
    });
    this.defaultVehicle.setHornHandler((kind, freqs) => {
      this.audio.playHorn(kind, freqs);
      this.emitHornEvent(this.defaultVehicle.getPosition());
    });
    this.vehicleEffects = new VehicleEffectsLayer();
    this.defaultVehicle.setEffectsLayer(this.vehicleEffects);
    this.weatherFx = new WeatherFxLayer();
    this.environmentCycle = new EnvironmentCycleController({
      onThunderStrike: (delaySec, intensity) => {
        if (!this.transitions.isInTunnel()) {
          this.audio.playThunder(delaySec, intensity);
        }
      },
    });
    this.environmentCycle.subscribe((snap) => {
      this.callbacks.onEnvironmentChange?.(snap);
      for (const listener of this.worldEnvironmentListeners) {
        listener(snap);
      }
    });
    this.vehicleTweakpane = new VehicleTweakpaneController({
      getActiveVehicleKind: () => this.activeVehicle?.kind ?? null,
      getHandlingProfile: (kind) => {
        const active = this.activeVehicle?.kind === kind ? this.activeVehicle : null;
        const match = active ?? this.worldVehicles.find((v) => v.kind === kind) ?? null;
        return match ? match.handling : null;
      },
      resetHandlingProfile: (kind) => {
        let updated = null;
        for (const v of this.worldVehicles) {
          if (v.kind === kind) updated = v.resetHandlingProfile();
        }
        if (this.defaultVehicle.kind === kind) {
          updated = this.defaultVehicle.resetHandlingProfile();
        }
        return updated;
      },
    });
    window.addEventListener('keydown', this.handleTweakpaneKeyDown);

    this.transitions = new TransitionManager({
      getDriverContext: () => ({
        vehicleRoot: (this.tunnelVehicle ?? this.defaultVehicle).root,
      }),
      executeWorldSwap: (fromId, toId, onProgress) =>
        this.executeAsyncWorldSwap(fromId, toId, onProgress),
      onCommitTargetWorld: (fromId, toId) => this.commitStagedWorld(fromId, toId),
      onStateChange: (state) => this.callbacks.onTransitionChange?.(state),
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener('resize', this.handleResize);
  }

  public async start(initialWorldId: string): Promise<void> {
    await Promise.all([
      PhysicsWorld.ensureInitialized(),
      this.player.loadModel(this.assetKit),
      this.defaultVehicle.loadModel(this.assetKit),
    ]);
    if (this.disposed) return;

    const entry = this.findPlayableEntry(initialWorldId);
    if (!entry || !entry.load) {
      throw new Error(`World "${initialWorldId}" is not registered or playable.`);
    }

    const mod = await entry.load();
    if (this.disposed) return;

    if (mod.preload) {
      await mod.preload();
      if (this.disposed) return;
    }

    const scene = new THREE.Scene();
    const physics = await PhysicsWorld.create();
    if (this.disposed) {
      physics.dispose();
      return;
    }

    const portals: WorldPortalConfig[] = [];
    const interactables: WorldInteractableConfig[] = [];
    const vehicles: VehicleActor[] = [];
    const ctx = this.createWorldContext(scene, physics, portals, interactables, vehicles);

    await mod.mount(ctx);
    if (this.disposed) {
      await mod.unmount(ctx);
      StyleUnifier.disposeSubtree(scene);
      physics.dispose();
      return;
    }
    this.registerModuleLandmarks(mod, interactables);
    this.applyWorldEnvironmentHooks(mod);
    enhanceMountedWorld(scene, this.styleUnifier, mod.meta.id);
    applyWorldQualityPolicy(scene, this.qualityProfile, this.maxAnisotropy);

    if (mod.getPortals) {
      for (const p of mod.getPortals()) {
        if (!portals.some((existing) => existing.id === p.id)) {
          portals.push(p);
        }
      }
    }

    this.worldScene = scene;
    this.worldPhysics = physics;
    this.currentWorld = mod;
    this.currentWorldCtx = ctx;
    this.activePortals = portals;
    this.activeInteractables = interactables;
    this.worldVehicles = vehicles;
    this.remotePlayers.attachToScene(this.worldScene);
    this.vehicleEffects.attachToScene(this.worldScene);
    this.weatherFx.attachToScene(this.worldScene);
    this.lighting.attachToScene(this.worldScene, this.qualityProfile);
    this.styleUnifier.applyResolvedAtmosphere(this.environmentCycle.getAtmosphere());
    this.callbacks.onEnvironmentChange?.(this.environmentCycle.getSnapshot());
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('colliders') === '1'
    ) {
      this.setColliderDebugVisible(true);
    }
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('tweakpane') === '1'
    ) {
      this.vehicleTweakpane.setVisible(true);
    }

    // Start ON FOOT just like GTA / 网上南宁!
    const spawn = mod.getSpawnPoint ? mod.getSpawnPoint() : mod.meta.spawnPoint;
    this.controlMode = 'on-foot';
    this.activeVehicle = null;
    this.worldScene.add(this.player.root);
    this.styleUnifier.registerDynamicSubtree(this.player.root);
    this.player.attachToPhysics(this.worldPhysics, spawn.position, spawn.yaw);
    this.input.alignCameraTo(spawn.yaw);
    this.syncWorldLighting(0, spawn.position);
    // Warm up all shaders once at boot with constant NUM_POINT_LIGHTS & NUM_SPOT_LIGHTS -> 0 runtime stutters!
    if (mod.meta.isHub || mod.meta.id === 'world-gulongshan') this.renderPipeline.compileWorld(scene, this.camera);
    else this.renderer.compile(scene, this.camera);

    this.callbacks.onWorldChanged?.(mod.meta);
    this.callbacks.onQualityChanged?.(this.qualityProfile);
    this.callbacks.onTransitionChange?.({ ...IDLE_TRANSITION_STATE });

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public isUiOrActivityBlocking(): boolean {
    return (
      this.modalOpen ||
      this.fishing.isActive() ||
      Boolean(this.worldActivityOverride?.active) ||
      this.photoCamera.isActive() ||
      this.avatarPreviewMode ||
      this.transitions.isBusy()
    );
  }

  public sendWorldCommand(command: string, payload?: Record<string, unknown>): void {
    this.currentWorld?.onWorldCommand?.(command, payload);
  }

  public isWorldActivityActive(): boolean {
    return Boolean(this.worldActivityOverride?.active);
  }

  public toggleSeatAction(): boolean {
    if (this.isUiOrActivityBlocking() || this.controlMode !== 'on-foot') return false;
    return this.seatSystem.toggleSeat();
  }

  private emitHornEvent(pos: Vec3Tuple): void {
    for (const listener of this.hornListeners) {
      try {
        listener(pos);
      } catch (err) {
        console.warn('[GuanglvEngine] Horn listener error:', err);
      }
    }
  }

  private registerModuleLandmarks(
    mod: IWorldModule<WorldRuntimeContext>,
    interactables: WorldInteractableConfig[]
  ): void {
    const landmarks = mod.getLandmarks?.();
    if (!landmarks) return;
    for (const lm of landmarks) {
      registerLandmark(lm);
      const item = landmarkToInteractable(lm);
      if (!interactables.some((existing) => existing.id === item.id)) {
        interactables.push(item);
      }
    }
  }

  private applyWorldEnvironmentHooks(mod: IWorldModule<WorldRuntimeContext>): void {
    setActiveWorldSurfaceQuery(
      mod.querySurface ? (pos, slope) => mod.querySurface!(pos, slope) : null
    );
    this.audio.setWorldAcousticZones(mod.getAcousticZones?.() ?? []);
    setWorldWetShoreLines(mod.getWetShoreLines?.());
  }

  private renderTunnelScene(): void {
    const prevToneMapping = this.renderer.toneMapping;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.render(this.transitions.highwayTunnelDriver.scene, this.camera);
    this.renderer.toneMapping = prevToneMapping;
  }

  /**
   * Pause/resume pointer lock, 3D actor displacement & BGM ducking when UI modals or mini-games open/close.
   */
  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.input.exitPointerLock();
      this.input.clearTouchInputs();
      if (this.seatSystem.isSeated()) {
        this.seatSystem.standUp(true);
      }
    }
    const keepLockedOut = open || this.fishing.isActive() || this.avatarPreviewMode;
    this.input.setPointerLockEnabled(!keepLockedOut);
    this.audio.setExhibitionDucking(open || this.fishing.isActive());
    if (!this.photoCamera.isActive() && !this.avatarPreviewMode && !this.fishing.isActive()) {
      this.player.setMovementFrozen(open);
      this.activeVehicle?.setMovementFrozen(open);
    }
  }

  public enterPhotoMode(): void {
    if (this.transitions.isBusy() || this.photoCamera.isActive()) return;
    const anchorPos =
      this.worldActivityOverride?.active && this.worldActivityOverride.actorPosition
        ? this.worldActivityOverride.actorPosition
        : this.controlMode === 'driving' && this.activeVehicle
          ? this.activeVehicle.getPosition()
          : this.player.getPosition();

    this.player.setMovementFrozen(true);
    if (this.controlMode === 'on-foot') {
      this.player.setPhotoPose('stand');
    }
    this.activeVehicle?.setMovementFrozen(true);
    this.photoCamera.enter(this.camera, anchorPos);
    this.input.setPhotoModeActive(true);
  }

  public exitPhotoMode(): void {
    if (!this.photoCamera.isActive()) return;
    this.input.setPhotoModeActive(false);
    const currentCamPos = this.camera.position.clone();
    this.photoCamera.exit(this.camera, 58);

    if (this.controlMode === 'driving' && this.activeVehicle) {
      this.activeVehicle.seedCameraPosition(currentCamPos);
      this.activeVehicle.setMovementFrozen(false);
    } else {
      this.player.seedCameraPosition(currentCamPos);
    }
    this.player.setMovementFrozen(false);
  }

  public setPhotoPose(pose: 'stand' | 'wave' | 'cheer'): void {
    if (this.controlMode === 'on-foot') {
      this.player.setPhotoPose(pose);
    }
  }

  public setPhotoFov(fov: number): void {
    this.photoCamera.setFov(fov);
  }

  public getPhotoCameraStatus(): PhotoCameraStatus {
    return this.photoCamera.getStatus();
  }

  private getActiveFocusPosition(): Vec3Tuple {
    if (this.controlMode === 'driving' && this.activeVehicle) {
      return this.activeVehicle.getPosition();
    }
    return this.player.getPosition();
  }

  private syncWorldLighting(dt: number, focusPos?: Vec3Tuple): void {
    const pos = focusPos ?? this.getActiveFocusPosition();
    this.lighting.update(
      dt,
      this.environmentCycle.getSnapshot(),
      this.environmentCycle.getAtmosphere(),
      pos,
      this.qualityProfile
    );
    if (this.controlMode === 'driving' && this.activeVehicle) {
      const res = this.lighting.syncActiveVehicleHeadlights(
        this.activeVehicle.getHeadlightBeamAnchors(),
        false
      );
      this.activeVehicle.setHeadlightLensState(res.active, res.intensity);
    } else {
      this.lighting.syncActiveVehicleHeadlights(null, false);
    }
  }

  public setTimeOfDay(preset: TimeOfDayPreset): void {
    this.environmentCycle.setLegacyTimeOfDay(preset);
    this.styleUnifier.applyResolvedAtmosphere(this.environmentCycle.getAtmosphere());
    this.syncWorldLighting(0);
  }

  public getTimeOfDay(): TimeOfDayPreset {
    return this.environmentCycle.getSnapshot().legacyTimeOfDay;
  }

  /**
   * Apply authoritative server clock & weather state from WebSocket or REST bootstrap.
   */
  public applyServerEnvironment(state: ServerEnvironmentState): void {
    this.environmentCycle.applyServerState(state);
    this.styleUnifier.applyResolvedAtmosphere(this.environmentCycle.getAtmosphere());
    this.syncWorldLighting(0);
  }

  /**
   * Unified environment control API (24h time scrub, phase jump, flow speed, weather lock, server resync).
   */
  public updateEnvironment(patch: WorldEnvironmentControlPatch): WorldEnvironmentSnapshot {
    const snap = this.environmentCycle.applyControlPatch(patch);
    this.styleUnifier.applyResolvedAtmosphere(this.environmentCycle.getAtmosphere());
    this.syncWorldLighting(0);
    return snap;
  }

  public getEnvironmentSnapshot(): WorldEnvironmentSnapshot {
    return this.environmentCycle.getSnapshot();
  }

  public setTiltShiftEnabled(enabled: boolean): void {
    this.renderPipeline.setTiltShiftEnabled(enabled);
  }

  public isTiltShiftEnabled(): boolean {
    return this.renderPipeline.isTiltShiftEnabled();
  }

  public async setAvatarAppearance(avatar: AvatarConfig, nickname?: string): Promise<void> {
    await this.player.setAppearance(this.assetKit, avatar, nickname);
    if (avatar.vehiclePaint) {
      this.setVehiclePaint(avatar.vehiclePaint);
    }
  }

  public setVehiclePaint(paintId: VehiclePaintId): number {
    this.activeVehiclePaint = paintId;
    let total = applyVehicleLiveryToActor(this.defaultVehicle, paintId, this.styleUnifier);
    for (const v of this.worldVehicles) {
      total += applyVehicleLiveryToActor(v, paintId, this.styleUnifier);
    }
    return total;
  }

  public getVehiclePaint(): VehiclePaintId {
    return this.activeVehiclePaint;
  }

  /**
   * Registers fallback landmark/activity interactables only when not already registered
   * by the active world module (e.g. M2 world-hub-port), ensuring 0 duplicates & 0 merge conflicts.
   */
  public ensureInteractables(items: readonly WorldInteractableConfig[]): number {
    if (!this.worldScene) return 0;
    let added = 0;
    for (const item of items) {
      if (this.activeInteractables.some((existing) => existing.id === item.id)) {
        continue;
      }
      this.activeInteractables.push(item);
      added += 1;

      if (!this.fallbackBeaconGroup) {
        this.fallbackBeaconGroup = new THREE.Group();
        this.fallbackBeaconGroup.name = 'm5-fallback-interactable-beacons';
        this.worldScene.add(this.fallbackBeaconGroup);
      }
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({ color: 0xfde047 })
      );
      beacon.position.set(item.position[0], item.position[1] + 2.3, item.position[2]);
      beacon.userData.__baseY = beacon.position.y;
      this.fallbackBeaconGroup.add(beacon);
    }
    return added;
  }

  public teleportOnFoot(position: Vec3Tuple, yaw: number): void {
    if (!this.worldScene || !this.worldPhysics || this.transitions.isInTunnel()) return;
    if (this.seatSystem.isSeated()) {
      this.seatSystem.standUp(true);
    }
    if (this.fishing.isActive()) {
      this.exitFishingSession();
    }
    if (this.controlMode === 'driving' && this.activeVehicle) {
      this.exitCurrentVehicle();
    }
    this.player.teleport(position, yaw);
    this.player.snapCameraNextFrame();
    this.input.alignCameraTo(yaw);
    this.input.resetCameraOrbit(yaw);
  }

  public startFishingSession(options: FishingStartOptions): boolean {
    if (!this.worldScene || !this.worldPhysics || this.transitions.isInTunnel()) return false;
    if (this.seatSystem.isSeated()) {
      this.seatSystem.standUp(true);
    }
    if (this.controlMode === 'driving' && this.activeVehicle) {
      this.exitCurrentVehicle();
    }
    if (this.photoCamera.isActive()) {
      this.exitPhotoMode();
    }
    const legacyDirX = options.castDirX ?? -1;
    const standYaw = options.castYaw ?? (legacyDirX < 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    this.player.teleport(options.standPos, standYaw);
    this.player.setMovementFrozen(true);
    this.input.exitPointerLock();
    this.input.setPointerLockEnabled(false);
    this.audio.setExhibitionDucking(true);
    this.fishing.start(this.worldScene, this.camera, options, this.styleUnifier);
    return true;
  }

  public exitFishingSession(): void {
    if (!this.fishing.isActive()) return;
    this.fishing.stop();
    this.player.setMovementFrozen(this.modalOpen || this.avatarPreviewMode);
    this.player.snapCameraNextFrame();
    this.input.setPointerLockEnabled(!this.modalOpen && !this.avatarPreviewMode);
    this.audio.setExhibitionDucking(this.modalOpen);
  }

  public setAvatarPreviewMode(active: boolean): void {
    if (this.avatarPreviewMode === active) return;
    this.avatarPreviewMode = active;
    if (active) {
      if (this.controlMode === 'driving' && this.activeVehicle) {
        this.exitCurrentVehicle();
      }
      this.input.exitPointerLock();
      this.input.setPointerLockEnabled(false);
      this.player.setMovementFrozen(true);
    } else {
      this.player.setMovementFrozen(false);
      this.input.setPointerLockEnabled(true);
      this.player.snapCameraNextFrame();
    }
  }

  public triggerLocalEmote(text: string, anim?: 'wave' | 'cheer', nickname?: string): void {
    this.player.triggerQuickEmote(text, anim, nickname);
  }

  public getLocalPosePacket(): LocalPosePacket {
    const boat = this.player.root.userData.raftingPose;
    if (this.worldActivityOverride?.active && boat) {
      const {x,y,z,yaw,stroke,phase,moored} = boat;
      return {mode:'on-foot',vehicleKind:null,position:[x,y,z],yaw,anim:'sit',
        speedKmh:this.worldActivityOverride.speedKmh ?? 0,raft:{stroke,phase,moored},activity:this.localActivityPresence};
    }
    if (this.controlMode === 'driving' && this.activeVehicle) {
      return {
        mode: 'driving',
        vehicleKind: this.activeVehicle.kind,
        position: this.activeVehicle.getPosition(),
        yaw: this.activeVehicle.getYaw(),
        speedKmh: Math.round(this.activeVehicle.getSpeedKmh()),
        anim: 'drive',
        activity: this.localActivityPresence,
      };
    }
    return {
      mode: this.controlMode,
      vehicleKind: null,
      position: this.player.getPosition(),
      yaw: this.player.getYaw(),
      speedKmh: Math.round(this.player.getSpeedKmh()),
      anim: this.player.getCurrentAnim(),
      activity: this.localActivityPresence,
    };
  }

  public setLocalActivityPresence(activity: ActivityPresenceState | null): void {
    this.localActivityPresence = activity;
  }

  public setLocalSessionId(sessionId: string | null): void {
    this.remotePlayers.setLocalSessionId(sessionId);
  }

  public syncRemoteSnapshot(players: PlayerPresenceState[]): void {
    this.remotePlayers.applySnapshot(players);
  }

  public upsertRemotePlayer(player: PlayerPresenceState): void {
    this.remotePlayers.upsertPlayer(player);
  }

  public patchRemotePlayer(sessionId: string, patch: Partial<PlayerPresenceState>): void {
    this.remotePlayers.patchPlayer(sessionId, patch);
  }

  public removeRemotePlayer(sessionId: string): void {
    this.remotePlayers.removePlayer(sessionId);
  }

  public triggerRemoteEmote(sessionId: string, emote: ActiveEmoteState): void {
    this.remotePlayers.triggerEmote(sessionId, emote);
  }

  public setColliderDebugVisible(visible: boolean): void {
    this.colliderDebugEnabled = visible;
    if (!visible && this.colliderDebugMesh) {
      this.colliderDebugMesh.parent?.remove(this.colliderDebugMesh);
      this.colliderDebugMesh.geometry.dispose();
      (this.colliderDebugMesh.material as THREE.Material).dispose();
      this.colliderDebugMesh = null;
    } else if (visible) {
      this.refreshColliderDebugMesh();
    }
  }

  public toggleColliderDebug(): boolean {
    this.setColliderDebugVisible(!this.colliderDebugEnabled);
    return this.colliderDebugEnabled;
  }

  public isColliderDebugVisible(): boolean {
    return this.colliderDebugEnabled;
  }

  private refreshColliderDebugMesh(): void {
    if (!this.colliderDebugEnabled || !this.worldScene || !this.worldPhysics) return;
    const buffers = this.worldPhysics.getDebugRenderBuffers();
    if (!buffers) return;

    if (!this.colliderDebugMesh) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(buffers.vertices, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(buffers.colors, 4));
      const mat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        depthTest: true,
      });
      this.colliderDebugMesh = new THREE.LineSegments(geo, mat);
      this.colliderDebugMesh.name = 'rapier-collider-debug-wireframe';
      this.colliderDebugMesh.frustumCulled = false;
      this.colliderDebugMesh.renderOrder = 30;
      this.worldScene.add(this.colliderDebugMesh);
    } else {
      if (this.colliderDebugMesh.parent !== this.worldScene) {
        this.worldScene.add(this.colliderDebugMesh);
      }
      this.colliderDebugMesh.geometry.setAttribute(
        'position',
        new THREE.BufferAttribute(buffers.vertices, 3)
      );
      this.colliderDebugMesh.geometry.setAttribute(
        'color',
        new THREE.BufferAttribute(buffers.colors, 4)
      );
    }
  }

  private applyRendererShadowConfig(profile: QualityProfileSpec): void {
    const enabled = profile.shadowMode !== 'blob-only';
    const nextType =
      profile.shadowType === 'pcf-soft'
        ? THREE.PCFSoftShadowMap
        : profile.shadowType === 'pcf'
          ? THREE.PCFShadowMap
          : THREE.BasicShadowMap;
    const changed =
      this.renderer.shadowMap.enabled !== enabled || this.renderer.shadowMap.type !== nextType;
    this.renderer.shadowMap.enabled = enabled;
    this.renderer.shadowMap.type = nextType;
    if (changed) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private applyDynamicDpr(nextDpr: number): void {
    this.renderer.setPixelRatio(nextDpr);
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.renderPipeline.setSize(width, height);
  }

  public getVisualQuality(): VisualQualityTier {
    return this.qualityProfile.tier;
  }

  public getQualityProfile(): QualityProfileSpec {
    return this.qualityProfile;
  }

  public getCurrentDpr(): number {
    return this.dprGuard.getCurrentDpr();
  }

  public getActiveSpotLightCount(): number {
    if (!this.worldScene) return 0;
    let count = 0;
    this.worldScene.traverse((obj) => {
      if (obj instanceof THREE.SpotLight && obj.visible && obj.intensity > 0.001) {
        count += 1;
      }
    });
    return count;
  }

  public setVisualQuality(tier: VisualQualityTierInput, persist = true): void {
    const normalized = normalizeVisualQualityTier(tier);
    if (!normalized) return;
    if (normalized === this.qualityProfile.tier) return;

    const nextProfile = getQualityProfileSpec(normalized);
    this.qualityProfile = nextProfile;
    if (persist) {
      saveQualityTier(normalized);
    }

    syncPerfDomAttributes(nextProfile);
    this.applyRendererShadowConfig(nextProfile);
    this.renderPipeline.setQualityTier(normalized);
    this.styleUnifier.applyQualityProfile(nextProfile);
    this.lighting.applyQualityProfile(nextProfile);

    if (this.camera.far !== nextProfile.cameraFar) {
      this.camera.far = nextProfile.cameraFar;
      this.camera.updateProjectionMatrix();
    }

    const targetDpr = this.dprGuard.resetForProfile(nextProfile);
    this.applyDynamicDpr(targetDpr);
    this.styleUnifier.syncCameraProjection();

    if (this.worldScene) {
      applyWorldQualityPolicy(this.worldScene, nextProfile, this.maxAnisotropy);
      // Force material shader refresh when shadowMap type/enable toggles
      this.worldScene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m) m.needsUpdate = true;
        }
      });
    }

    for (const listener of this.worldQualityListeners) {
      try {
        listener(nextProfile);
      } catch (err) {
        console.warn('[GuanglvEngine] Quality listener error:', err);
      }
    }
    this.callbacks.onQualityChanged?.(nextProfile);
  }

  /**
   * Synchronously updates shadows for the current camera pose/projection and renders
   * the active world through the active render path (Composer or Direct MSAA).
   */
  public renderActiveWorld(dt = 0.016): void {
    if (this.disposed || !this.worldScene) return;
    this.camera.updateMatrixWorld(true);
    this.styleUnifier.syncCameraProjection();
    const focusPos = this.getActiveFocusPosition();
    this.syncWorldLighting(dt, focusPos);
    this.styleUnifier.updateFrame(dt, focusPos);
    this.renderPipeline.render(this.worldScene, this.camera, dt);
  }

  /**
   * Synchronously render the active scene and capture a guaranteed non-blank PNG Data URL
   * for Postcard Photo Mode (without preserveDrawingBuffer overhead).
   */
  public captureFrameDataUrl(): string | null {
    if (this.disposed) return null;
    if (this.transitions.isInTunnel()) {
      this.renderTunnelScene();
    } else if (this.worldScene) {
      this.renderActiveWorld(0);
    } else {
      return null;
    }
    try {
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  /**
   * Context-aware [F] interaction:
   * 1. If driving -> exit current vehicle;
   * 2. If on foot near an externalized landmark (e.g. Guanglv Exhibition Pillar) -> trigger it;
   * 3. If on foot near a vehicle -> board it.
   */
  public toggleVehicleInteract(): boolean {
    if (this.transitions.isBusy() || !this.worldScene || !this.worldPhysics) return false;

    if (this.controlMode === 'driving' && this.activeVehicle) {
      this.exitCurrentVehicle();
      return true;
    }

    if (this.controlMode === 'on-foot') {
      const playerPos = this.player.getPosition();
      const nearestInteractable = this.findNearestInteractable(playerPos);
      if (nearestInteractable) {
        const target = this.activeInteractables.find((i) => i.id === nearestInteractable.id);
        if (target) {
          this.input.exitPointerLock();
          this.callbacks.onInteractableTriggered?.(target);
          return true;
        }
      }

      const nearest = this.findNearestVehicle(playerPos, 4.6);
      if (nearest) {
        const target = this.worldVehicles.find((v) => v.id === nearest.vehicleId);
        if (target) {
          this.enterVehicle(target);
          return true;
        }
      }
    }

    return false;
  }

  public enterVehicle(target: VehicleActor): void {
    if (!this.worldScene || !this.worldPhysics) return;

    const pos = target.getPosition();
    const yaw = target.getYaw();

    // Detach character from on-foot capsule physics
    this.player.detachFromPhysics();
    this.worldScene.remove(this.player.root);

    if (target.spec.openRider) {
      // Visually seat the avatar on open vehicles like Nanning E-Scooter!
      this.player.root.position.set(0, 0, 0);
      this.player.root.rotation.set(0, 0, 0);
      target.riderMount.add(this.player.root);
      this.player.setSeatedOnVehicle(true, target.getHandlebarGripAnchors());
    } else {
      this.player.setSeatedOnVehicle(false);
      this.player.root.visible = false;
    }

    // Activate dynamic driving physics on chosen vehicle
    target.setEffectsLayer(this.vehicleEffects);
    target.attachToPhysics(this.worldPhysics, pos, yaw);
    target.snapCameraNextFrame();

    this.activeVehicle = target;
    this.controlMode = 'driving';
    this.vehicleTweakpane.syncActiveVehicle(target.kind);
    this.input.alignCameraTo(yaw);
    this.audio.playVehicleDoor(target.kind, true);
    this.syncWorldLighting(0, pos);
  }

  public exitCurrentVehicle(): void {
    if (!this.worldScene || !this.worldPhysics || !this.activeVehicle) return;

    const veh = this.activeVehicle;
    this.audio.playVehicleDoor(veh.kind, false);
    const exitPos = veh.getExitPosition();
    const vehPos = veh.getPosition();
    const vehYaw = veh.getYaw();

    // Unseat character if riding open vehicle
    if (this.player.root.parent === veh.riderMount) {
      veh.riderMount.remove(this.player.root);
    }
    this.player.setSeatedOnVehicle(false);

    // Park the vehicle right where you stopped it!
    veh.parkInWorld(this.worldPhysics, vehPos, vehYaw);
    this.parkingSpot = {position: exitPos, yaw: vehYaw};

    // Restore on-foot character beside the driver's door
    this.worldScene.add(this.player.root);
    this.player.attachToPhysics(this.worldPhysics, exitPos, vehYaw);
    this.player.snapCameraNextFrame();

    this.activeVehicle = null;
    this.controlMode = 'on-foot';
    this.input.alignCameraTo(vehYaw);
    this.syncWorldLighting(0, exitPos);
  }

  /**
   * Enter the highway tunnel transition to another registered playable world.
   */
  public travelTo(targetWorldId: string): boolean {
    if (!this.currentWorld || this.transitions.isBusy()) return false;
    if (this.currentWorld.meta.id === targetWorldId) return false;

    const entry = this.findPlayableEntry(targetWorldId);
    if (!entry || !entry.load) return false;

    if(this.worldActivityOverride?.active && this.player.root.userData.raftingPose) {
      this.sendWorldCommand('rafting-exit',{landing:'launch'});
    }
    const fromWorldId = this.currentWorld.meta.id;

    // Keep whichever vehicle the player is driving, OR dispatch the Guanglv Express SUV if traveling from on-foot!
    let carrier = this.activeVehicle;
    if (!carrier) {
      carrier = this.defaultVehicle;
      this.player.detachFromPhysics();
      this.worldScene?.remove(this.player.root);
      this.player.root.visible = false;
    } else {
      // Remove carrier from current world vehicle list so disposeActiveWorld won't destroy it!
      this.worldVehicles = this.worldVehicles.filter((v) => v !== carrier);
      this.worldScene?.remove(carrier.root);
      carrier.detachFromPhysics();
    }

    this.tunnelVehicle = carrier;
    this.activeVehicle = carrier;
    this.controlMode = 'tunnel';
    carrier.setHeadlights(true, 26);

    this.input.setAutopilotOverride({
      throttle: 1,
      allowPlayerSteerFactor: 0.45,
      allowPlayerHorn: true,
      boost: false,
    });
    this.input.resetCameraOrbit();

    return this.transitions.start({
      type: entry.meta.defaultTransition,
      fromWorldId,
      toWorldId: entry.meta.id,
      targetMeta: entry.meta,
      minCruiseDurationMs: 2200,
      bloomFadeDurationMs: 400,
    });
  }

  public resetPlayerOrVehicle(): void {
    if (!this.currentWorld || this.transitions.isInTunnel()) return;
    const spawn = this.currentWorld.getSpawnPoint
      ? this.currentWorld.getSpawnPoint()
      : this.currentWorld.meta.spawnPoint;
    if (this.controlMode === 'driving' && this.activeVehicle) {
      this.activeVehicle.teleport(spawn.position, spawn.yaw, 0);
    } else {
      this.player.teleport(spawn.position, spawn.yaw);
    }
    this.input.alignCameraTo(spawn.yaw);
    this.input.resetCameraOrbit(spawn.yaw);
  }

  /** Legacy alias kept for App / HUD compatibility */
  public resetVehicle(): void {
    this.resetPlayerOrVehicle();
  }

  public setTouchStick(x: number, y: number): void {
    this.input.setTouchStick(x, y);
  }

  public setTouchDrivePedals(steer: number, throttle: number, brake: boolean): void {
    this.input.setTouchDrivePedals(steer, throttle, brake);
  }

  public setTouchPhotoInput(strafe: number, forward: number, vertical: number): void {
    this.input.setTouchPhotoInput(strafe, forward, vertical);
  }

  public setTouchSensitivity(scale: number): void {
    this.input.setTouchSensitivity(scale);
  }

  public setTouchAction(action: TouchActionKey, pressed: boolean): void {
    this.input.setTouchAction(action, pressed);
  }

  public triggerResize(): void {
    this.handleResize();
  }

  public honk(): void {
    this.activeVehicle?.triggerHorn();
  }

  public getCurrentWorldMeta(): WorldMeta | null {
    return this.currentWorld?.meta ?? null;
  }

  public getControlMode(): ControlMode {
    return this.controlMode;
  }

  public getWorldVehicles(): readonly VehicleActor[] {
    return this.worldVehicles;
  }

  private async executeAsyncWorldSwap(
    _fromWorldId: string,
    toWorldId: string,
    onProgress: (progress: number, statusText: string) => void
  ): Promise<void> {
    const entry = this.findPlayableEntry(toWorldId);
    if (!entry || !entry.load) {
      throw new Error(`Target world "${toWorldId}" cannot be loaded.`);
    }

    onProgress(0.18, '正在释放上一世界显存与物理实例…');
    await nextAnimationFrame();
    await this.disposeActiveWorld();

    onProgress(0.45, `正在加载 ${entry.meta.name} 场景与资产…`);
    await nextAnimationFrame();
    const nextModule = await entry.load();
    if (nextModule.preload) {
      await nextModule.preload();
    }

    onProgress(0.75, `正在装配 ${entry.meta.name} 地形与物理世界…`);
    await nextAnimationFrame();
    const nextScene = new THREE.Scene();
    const nextPhysics = await PhysicsWorld.create();
    const nextPortals: WorldPortalConfig[] = [];
    const nextInteractables: WorldInteractableConfig[] = [];
    const nextVehicles: VehicleActor[] = [];
    const nextCtx = this.createWorldContext(
      nextScene,
      nextPhysics,
      nextPortals,
      nextInteractables,
      nextVehicles
    );

    await nextModule.mount(nextCtx);
    this.registerModuleLandmarks(nextModule, nextInteractables);
    this.applyWorldEnvironmentHooks(nextModule);
    enhanceMountedWorld(nextScene, this.styleUnifier, nextModule.meta.id);
    applyWorldQualityPolicy(nextScene, this.qualityProfile, this.maxAnisotropy);
    if (nextModule.getPortals) {
      for (const p of nextModule.getPortals()) {
        if (!nextPortals.some((existing) => existing.id === p.id)) {
          nextPortals.push(p);
        }
      }
    }

    onProgress(0.95, `隧道出口准备就绪，即将驶入 ${entry.meta.name}…`);
    await nextAnimationFrame();
    // Attach constant PointLight + SpotLight pools BEFORE compile so world arrival has 0 shader recompiles!
    this.lighting.attachToScene(nextScene, this.qualityProfile);
    if (nextModule.meta.isHub || nextModule.meta.id === 'world-gulongshan') this.renderPipeline.compileWorld(nextScene, this.camera);
    else this.renderer.compile(nextScene, this.camera);

    this.stagedScene = nextScene;
    this.stagedPhysics = nextPhysics;
    this.stagedWorld = nextModule;
    this.stagedCtx = nextCtx;
    this.stagedPortals = nextPortals;
    this.stagedInteractables = nextInteractables;
    this.stagedVehicles = nextVehicles;
    onProgress(1, `即将驶出隧道抵达 ${entry.meta.name}`);
  }

  private commitStagedWorld(fromWorldId: string, _toWorldId: string): void {
    if (!this.stagedScene || !this.stagedPhysics || !this.stagedWorld || !this.stagedCtx) {
      return;
    }

    this.worldScene = this.stagedScene;
    this.worldPhysics = this.stagedPhysics;
    this.currentWorld = this.stagedWorld;
    this.currentWorldCtx = this.stagedCtx;
    this.activePortals = this.stagedPortals;
    this.activeInteractables = this.stagedInteractables;
    this.worldVehicles = this.stagedVehicles;
    this.remotePlayers.clear();
    this.remotePlayers.attachToScene(this.worldScene);
    this.vehicleEffects.attachToScene(this.worldScene);
    this.weatherFx.attachToScene(this.worldScene);
    this.lighting.attachToScene(this.worldScene, this.qualityProfile);
    this.styleUnifier.applyResolvedAtmosphere(this.environmentCycle.getAtmosphere());
    this.callbacks.onEnvironmentChange?.(this.environmentCycle.getSnapshot());
    if (this.colliderDebugEnabled) {
      this.refreshColliderDebugMesh();
    }

    this.stagedScene = null;
    this.stagedPhysics = null;
    this.stagedWorld = null;
    this.stagedCtx = null;
    this.stagedPortals = [];
    this.stagedInteractables = [];
    this.stagedVehicles = [];

    const spawn = this.currentWorld.getSpawnPoint
      ? this.currentWorld.getSpawnPoint(fromWorldId)
      : this.currentWorld.meta.spawnPoint;

    const carrier = this.tunnelVehicle ?? this.defaultVehicle;
    this.tunnelVehicle = null;

    if (this.currentWorld.meta.entryMode === 'on-foot') {
      carrier.setHeadlights(false);
      this.activeVehicle = null;
      this.controlMode = 'on-foot';
      this.worldScene.add(this.player.root);
      this.styleUnifier.registerDynamicSubtree(this.player.root);
      this.player.attachToPhysics(this.worldPhysics, spawn.position, spawn.yaw);
      this.player.snapCameraNextFrame();
    } else {
      // Ensure carrier is registered inside the arrived world so player can exit & re-enter it!
      if (!this.worldVehicles.includes(carrier)) {
        this.worldVehicles.push(carrier);
      }
      this.worldScene.add(carrier.root);
      this.styleUnifier.registerDynamicSubtree(carrier.root);
      carrier.attachToPhysics(this.worldPhysics, spawn.position, spawn.yaw);
      carrier.teleport(spawn.position, spawn.yaw, spawn.entrySpeed ?? 16);
      carrier.setHeadlights(false);
      this.activeVehicle = carrier;
      this.controlMode = 'driving';
    }

    this.syncWorldLighting(0, spawn.position);

    this.input.setAutopilotOverride(null);
    this.input.alignCameraTo(spawn.yaw);
    this.portalCooldownSec = 2.2;

    this.callbacks.onWorldChanged?.(this.currentWorld.meta);
    if (this.activeVehiclePaint !== 'default') {
      this.setVehiclePaint(this.activeVehiclePaint);
    }
  }

  private async disposeActiveWorld(): Promise<void> {
    this.parkingSpot = null;
    this.fishing.stop();
    this.worldActivityOverride = null;
    this.seatSystem.clearForWorldChange();
    this.hornListeners.clear();
    this.worldQualityListeners.clear();
    setActiveWorldSurfaceQuery(null);
    this.audio.setWorldAcousticZones([]);
    setWorldWetShoreLines([]);
    this.fallbackBeaconGroup = null;
    this.lighting.clearWorldSources();
    this.styleUnifier.clearSceneBindings();
    this.remotePlayers.attachToScene(null);
    this.vehicleEffects.attachToScene(null);
    this.weatherFx.detachFromScene();
    this.worldEnvironmentListeners.clear();
    if (this.colliderDebugMesh) {
      this.colliderDebugMesh.parent?.remove(this.colliderDebugMesh);
      this.colliderDebugMesh.geometry.dispose();
      (this.colliderDebugMesh.material as THREE.Material).dispose();
      this.colliderDebugMesh = null;
    }
    // Detach parked vehicles that are NOT the active tunnel carrier
    for (const v of this.worldVehicles) {
      if (v === this.tunnelVehicle || v === this.defaultVehicle) continue;
      v.dispose();
    }
    this.worldVehicles = [];

    if (this.player.root.parent === this.worldScene) {
      this.worldScene?.remove(this.player.root);
    }
    this.player.detachFromPhysics();

    if (this.currentWorld && this.currentWorldCtx) {
      try {
        await this.currentWorld.unmount(this.currentWorldCtx);
      } catch (err) {
        console.warn('[GuanglvEngine] World unmount warning:', err);
      }
    }
    if (this.worldScene) {
      StyleUnifier.disposeSubtree(this.worldScene);
      this.worldScene.clear();
      this.worldScene = null;
    }
    if (this.worldPhysics) {
      this.worldPhysics.dispose();
      this.worldPhysics = null;
    }
    this.currentWorld = null;
    this.currentWorldCtx = null;
    this.activePortals = [];
    this.activeInteractables = [];
  }

  private createWorldContext(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    portals: WorldPortalConfig[],
    interactables: WorldInteractableConfig[],
    vehicles: VehicleActor[]
  ): WorldRuntimeContext {
    const engine = this;
    return {
      scene,
      camera: this.camera,
      physics,
      styleUnifier: this.styleUnifier,
      assetKit: this.assetKit,
      audio: this.audio,
      player: this.player,
      get vehicle() {
        return engine.vehicle;
      },
      getParkingSpot: () => engine.parkingSpot,
      setRemoteRaftFactory: factory => { scene.userData.raftFactory = factory; },
      getActiveActorPosition: (): Vec3Tuple => {
        if (engine.worldActivityOverride?.active && engine.worldActivityOverride.actorPosition) {
          return engine.worldActivityOverride.actorPosition;
        }
        if (engine.controlMode === 'driving' && engine.activeVehicle) {
          return engine.activeVehicle.getPosition();
        }
        return engine.player.getPosition();
      },
      getInputState: () => engine.latestInputState ?? engine.input.sample(),
      getCameraState: () => engine.input.getCameraState(),
      alignCameraTo: (yaw: number,pitch?:number) => {
        engine.input.alignCameraTo(yaw,pitch);
      },
      setWorldActivity: (override) => {
        const wasActive = Boolean(engine.worldActivityOverride?.active);
        const nowActive = Boolean(override?.active);
        if (nowActive && !wasActive) {
          if (engine.seatSystem.isSeated()) {
            engine.seatSystem.standUp(true);
          }
          if (engine.controlMode === 'driving' && engine.activeVehicle) {
            engine.exitCurrentVehicle();
          }
          if (override?.detachPlayerPhysics) {
            engine.player.detachFromPhysics();
          }
          engine.player.setMovementFrozen(Boolean(override?.suppressDefaultMovement));
        } else if (!nowActive && wasActive) {
          const prevDetached = Boolean(engine.worldActivityOverride?.detachPlayerPhysics);
          engine.worldActivityOverride = null;
          if (prevDetached && engine.worldScene && engine.worldPhysics) {
            if (engine.player.root.parent !== engine.worldScene) {
              engine.player.root.parent?.remove(engine.player.root);
              engine.worldScene.add(engine.player.root);
            }
            engine.player.root.visible = true;
            engine.player.setSeatedOnVehicle(false);
            const fallbackPos = engine.currentWorld?.meta.spawnPoint.position ?? [0, 0.5, 0];
            engine.player.attachToPhysics(engine.worldPhysics, fallbackPos, 0);
          }
          engine.player.setMovementFrozen(engine.modalOpen || engine.avatarPreviewMode);
          engine.player.snapCameraNextFrame();
        }
        engine.worldActivityOverride = nowActive ? override : null;
      },
      teleportPlayerOnFoot: (pos: Vec3Tuple, yaw = 0) => {
        engine.teleportOnFoot(pos, yaw);
      },
      emitWorldEvent: (eventType: string, payload?: Record<string, unknown>) => {
        engine.callbacks.onWorldEvent?.(eventType, payload);
      },
      allWorlds: this.registry.map((r) => r.meta),
      registerPortal: (portal) => {
        if (!portals.some((p) => p.id === portal.id)) {
          portals.push(portal);
        }
      },
      registerInteractable: (interactable) => {
        if (!interactables.some((i) => i.id === interactable.id)) {
          interactables.push(interactable);
        }
      },
      registerLandmark: (landmark: LandmarkDefinition) => {
        registerLandmark(landmark);
        const item = landmarkToInteractable(landmark);
        if (!interactables.some((i) => i.id === item.id)) {
          interactables.push(item);
        }
      },
      registerSeat: (seat) => {
        this.seatSystem.registerSeat(seat);
      },
      registerBenchSeats: (
        idPrefix,
        label,
        cx,
        cz,
        seatTopY,
        facingYaw,
        benchLength,
        seatCount,
        hasBackrest
      ) => {
        this.seatSystem.registerBenchSeats(
          idPrefix,
          label,
          cx,
          cz,
          seatTopY,
          facingYaw,
          benchLength,
          seatCount,
          hasBackrest
        );
      },
      onHorn: (listener) => {
        this.hornListeners.add(listener);
        return () => {
          this.hornListeners.delete(listener);
        };
      },
      spawnVehicle: async (config: WorldVehicleSpawnConfig) => {
        const actor = new VehicleActor(this.styleUnifier, {
          id: config.id,
          kind: config.kind,
          name: config.name,
          bodyColor: config.bodyColor,
          accentColor: config.accentColor,
        });
        actor.setHornHandler((kind, freqs) => {
          this.audio.playHorn(kind, freqs);
          this.emitHornEvent(actor.getPosition());
        });
        actor.setEffectsLayer(this.vehicleEffects);
        await actor.loadModel(this.assetKit);
        scene.add(actor.root);
        actor.parkInWorld(physics, config.position, config.yaw);
        vehicles.push(actor);
        return actor;
      },
      requestTravel: (targetId) => {
        this.travelTo(targetId);
      },
      get quality() {
        return engine.qualityProfile;
      },
      onQualityChange: (listener) => {
        this.worldQualityListeners.add(listener);
        return () => {
          this.worldQualityListeners.delete(listener);
        };
      },
      getEnvironmentSnapshot: () => this.environmentCycle.getSnapshot(),
      onEnvironmentChange: (listener) => {
        this.worldEnvironmentListeners.add(listener);
        return () => {
          this.worldEnvironmentListeners.delete(listener);
        };
      },
      lighting: this.lighting,
    };
  }

  private extractExtendedAudioTelemetry(
    veh: VehicleActor,
    inputState: ReturnType<InputManager['sample']>,
    inTunnel: boolean
  ) {
    // Gracefully consumes M3 extended telemetry fields when present, zero coupling when standalone
    const raw = veh.getTelemetry(inputState, null, inTunnel) as VehicleTelemetry & {
      rpm?: number;
      idleRpm?: number;
      redlineRpm?: number;
      gearIndex?: number;
      maxGear?: number;
      isDrifting?: boolean;
      driftAngleDeg?: number;
      slipRatio?: number;
      surfaceKind?: 'asphalt' | 'granite' | 'gravel' | 'grass' | 'speedbump' | 'offroad-ramp';
      isBraking?: boolean;
      throttleLoad?: number;
      shiftKick?: number;
      suspensionCompression?: number;
    };
    return {
      rpm: raw.rpm,
      idleRpm: raw.idleRpm,
      redlineRpm: raw.redlineRpm,
      gearIndex: raw.gearIndex,
      maxGear: raw.maxGear,
      isDrifting: raw.isDrifting,
      driftAngleDeg: raw.driftAngleDeg,
      slipRatio: raw.slipRatio,
      surfaceKind: raw.surfaceKind,
      isBraking: raw.isBraking,
      throttleLoad: raw.throttleLoad,
      shiftKick: raw.shiftKick,
      suspensionCompression: raw.suspensionCompression,
    };
  }

  private findPlayableEntry(worldId: string): GuanglvWorldRegistryEntry | undefined {
    return this.registry.find((entry) => entry.meta.id === worldId && Boolean(entry.load));
  }

  private readonly loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      this.callbacks.onPerfStats?.({
        fps: this.currentFps,
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        activeWorldId: this.currentWorld?.meta.id ?? null,
        dpr: this.dprGuard.getCurrentDpr(),
        qualityTier: this.qualityProfile.tier,
        renderPath: this.qualityProfile.renderPath,
        shadowMode: this.qualityProfile.shadowMode,
        activeSpotLights: this.getActiveSpotLightCount(),
      });
    }

    // Dynamic Resolution Guard: protects 60fps under sustained iPhone thermal load
    const nextDpr = this.dprGuard.tick(dt);
    if (nextDpr !== null) {
      this.applyDynamicDpr(nextDpr);
    }

    const inputState = this.input.sample();
    this.latestInputState = inputState;
    const inTunnel = this.transitions.isInTunnel();

    if (
      inputState.cameraReset &&
      !this.resetWasDown &&
      !inTunnel &&
      !this.worldActivityOverride?.active
    ) {
      this.resetPlayerOrVehicle();
    }
    this.resetWasDown = inputState.cameraReset;

    if (
      inputState.interact &&
      !this.interactWasDown &&
      !inTunnel &&
      !this.modalOpen &&
      !this.fishing.isActive() &&
      !this.worldActivityOverride?.active
    ) {
      this.toggleVehicleInteract();
    }
    this.interactWasDown = inputState.interact;

    if (this.transitions.isBusy()) {
      this.transitions.update(dt);
    }

    let nearestPortal: NearestPortalHint | null = null;
    let nearbyVehicle: NearbyVehicleHint | null = null;
    let nearbyInteractable: NearbyInteractableHint | null = null;

    // Advance continuous 24h game clock & subtropical weather state machine
    const { snapshot: envSnapshot, atmosphere: envAtmosphere } = this.environmentCycle.update(dt);

    if (this.transitions.isInTunnel()) {
      const carrier = this.tunnelVehicle ?? this.defaultVehicle;
      carrier.updateInTunnel(dt, inputState);
      if (carrier.spec.openRider) {
        this.player.updateSeated(dt);
      }
      carrier.updateChaseCamera(this.camera, dt, this.input.getCameraState(), true, null);
      const tunnelAudioExtra = this.extractExtendedAudioTelemetry(carrier, inputState, true);
      this.audio.update(dt, {
        position: [0, 0, 0],
        inTunnel: true,
        isDriving: true,
        vehicleKind: carrier.kind,
        vehicleSpeedMs: carrier.getForwardSpeed(),
        vehicleBoost: inputState.boost,
        vehicleThrottle: inputState.throttle,
        ...tunnelAudioExtra,
        isBraking: tunnelAudioExtra.isBraking ?? (inputState.brake || inputState.handbrake),
        steerAmount: inputState.steer,
        onFootSpeedMs: 0,
        onFootGrounded: false,
        onFootSprinting: false,
      });
      this.renderTunnelScene();
    } else if (this.worldScene && this.worldPhysics && this.currentWorld && this.currentWorldCtx) {
      this.portalCooldownSec = Math.max(0, this.portalCooldownSec - dt);

      let actorPos: Vec3Tuple;

      // Apply continuous 24h solar/lunar lighting, sky, wetness & weather FX
      this.styleUnifier.applyResolvedAtmosphere(envAtmosphere);
      this.currentWorld.onEnvironmentUpdate?.(envSnapshot, dt);

      if (this.controlMode === 'driving' && this.activeVehicle) {
        const veh = this.activeVehicle;
        veh.setWeatherWetness(envAtmosphere.wetness);
        const wantLights = this.lighting.getCategoryFactor('vehicle-headlight') > 0.14;
        if (wantLights !== this.lastAutoHeadlights) {
          this.lastAutoHeadlights = wantLights;
        }
        this.worldPhysics.step(
          dt,
          (fixedDt) => veh.stepPhysicsControl(fixedDt, inputState),
          () => veh.capturePostPhysicsStep()
        );
        const alpha = this.worldPhysics.getInterpolationAlpha();
        veh.syncVisual(dt, alpha, inputState);
        if (veh.spec.openRider) {
          this.player.updateSeated(dt);
        }
        this.currentWorld.update(dt, this.currentWorldCtx);

        const drivingForwardStraight =
          inputState.throttle > 0.25 &&
          Math.abs(inputState.steer) < 0.15 &&
          veh.getForwardSpeed() > 2.0;

        this.input.updateCamera(dt, {
          isDriving: true,
          vehicleYaw: veh.getYaw(),
          drivingForwardStraight,
          vehicleSpeedMs: veh.getForwardSpeed(),
        });
        const camState = this.input.getCameraState();
        if (this.photoCamera.isActive()) {
          this.photoCamera.update(
            dt,
            this.camera,
            this.input.getPressedKeys(),
            this.worldPhysics,
            this.input.getPhotoTouchInput()
          );
        } else {
          veh.updateChaseCamera(
            this.camera,
            dt,
            camState,
            false,
            this.worldPhysics,
            inputState.boost
          );
        }
        actorPos = veh.getPosition();

        // Speed-graded vehicle collision impact audio detection (non-braking sudden velocity drop)
        const currentSpeedMs = Math.abs(veh.getForwardSpeed());
        this.collisionAudioCooldown = Math.max(0, this.collisionAudioCooldown - dt);
        const speedDrop = this.prevDrivingSpeedMs - currentSpeedMs;
        const brakingNow = inputState.brake || inputState.handbrake || inputState.throttle < -0.2;
        if (
          this.collisionAudioCooldown <= 0 &&
          speedDrop > (brakingNow ? 7.2 : 4.2) &&
          this.prevDrivingSpeedMs > 4.5
        ) {
          this.audio.playVehicleCollision(speedDrop);
          this.collisionAudioCooldown = 0.35;
        }
        this.prevDrivingSpeedMs = currentSpeedMs;

        const driveAudioExtra = this.extractExtendedAudioTelemetry(veh, inputState, false);
        this.audio.update(dt, {
          position: actorPos,
          inTunnel: false,
          isDriving: true,
          vehicleKind: veh.kind,
          vehicleSpeedMs: veh.getForwardSpeed(),
          vehicleBoost: inputState.boost,
          vehicleThrottle: inputState.throttle,
          ...driveAudioExtra,
          isBraking: driveAudioExtra.isBraking ?? brakingNow,
          steerAmount: inputState.steer,
          onFootSpeedMs: 0,
          onFootGrounded: false,
          onFootSprinting: false,
          rainIntensity: envAtmosphere.rainIntensity,
          nightFactor: envAtmosphere.nightFactor,
          windStrength: envAtmosphere.windStrength,
        });
      } else {
        this.prevDrivingSpeedMs = 0;
        const customActivity = this.worldActivityOverride?.active ? this.worldActivityOverride : null;
        this.input.updateCamera(dt, { isDriving: false });
        const camState = this.input.getCameraState();

        let motion = { horizSpeed: 0, grounded: true, sprinting: false, justJumped: false, justLanded: false };
        if (!customActivity?.suppressDefaultMovement) {
          motion = this.player.applyControls(dt, inputState, camState);
          if (motion.justJumped) this.audio.playJump();
          if (motion.justLanded) this.audio.playLand();
        }

        if (!customActivity?.detachPlayerPhysics) {
          // 主城步行时只有玩家是动态刚体。先处理输入，移动、起跳和传送都会立即唤醒它。
          const resting = this.currentWorld.meta.isHub && !customActivity && this.player.isRestingOnGround();
          if (!resting) {
            this.worldPhysics.step(
              dt,
              () => this.player.capturePrePhysicsStep(),
              () => this.player.capturePostPhysicsStep()
            );
          }
          const alpha = this.worldPhysics.getInterpolationAlpha();
          this.player.syncVisual(dt, alpha);
        }
        this.seatSystem.update(dt, this.player, true, this.isUiOrActivityBlocking());
        this.currentWorld.update(dt, this.currentWorldCtx);

        if (this.fishing.isActive()) {
          this.fishing.update(dt, this.camera);
        } else if (this.photoCamera.isActive()) {
          this.photoCamera.update(
            dt,
            this.camera,
            this.input.getPressedKeys(),
            this.worldPhysics,
            this.input.getPhotoTouchInput()
          );
        } else if (this.avatarPreviewMode) {
          this.player.updatePreviewCamera(this.camera, dt);
        } else if (!customActivity?.takeCamera) {
          this.player.updateFollowCamera(this.camera, dt, camState, this.worldPhysics);
        }
        if (this.fallbackBeaconGroup) {
          const t = performance.now() * 0.0025;
          for (const child of this.fallbackBeaconGroup.children) {
            child.rotation.y += dt * 1.8;
            const by = (child.userData.__baseY as number | undefined) ?? child.position.y;
            child.position.y = by + Math.sin(t + child.position.x * 0.1) * 0.16;
          }
        }
        actorPos =
          this.worldActivityOverride?.active && this.worldActivityOverride.actorPosition
            ? this.worldActivityOverride.actorPosition
            : this.player.getPosition();
        nearbyInteractable = customActivity ? null : this.findNearestInteractable(actorPos);
        nearbyVehicle = customActivity ? null : this.findNearestVehicle(actorPos, 4.6);

        this.audio.update(dt, {
          position: actorPos,
          inTunnel: false,
          isDriving: false,
          vehicleKind: null,
          vehicleSpeedMs: 0,
          vehicleBoost: false,
          vehicleThrottle: 0,
          onFootSpeedMs: customActivity ? 0 : motion.horizSpeed,
          onFootGrounded: customActivity ? false : motion.grounded,
          onFootSprinting: customActivity ? false : motion.sprinting,
          rainIntensity: envAtmosphere.rainIntensity,
          nightFactor: envAtmosphere.nightFactor,
          windStrength: envAtmosphere.windStrength,
        });
      }

      nearestPortal = this.findNearestPortal(actorPos);

      if (this.portalCooldownSec <= 0) {
        const hits = this.worldPhysics.queryTriggersAt(actorPos);
        for (const hit of hits) {
          if (hit.metadata?.kind === 'world-portal') {
            const portal = hit.metadata.portal as WorldPortalConfig | undefined;
            if (portal && this.travelTo(portal.targetWorldId)) {
              break;
            }
          }
        }
      }

      this.vehicleEffects.update(dt);
      this.syncWorldLighting(dt, actorPos);
      this.weatherFx.update(dt, actorPos, envAtmosphere, this.qualityProfile, false);
      this.remotePlayers.update(dt, this.camera.position);
      if (this.colliderDebugEnabled) {
        this.refreshColliderDebugMesh();
      }
      this.styleUnifier.updateFrame(dt, actorPos);
      this.renderPipeline.render(this.worldScene, this.camera, dt);
    }

    // Throttle multiplayer local pose broadcast (~12Hz)
    if (!this.transitions.isInTunnel() && this.callbacks.onLocalPoseSample) {
      this.poseSyncAccum += dt;
      if (this.poseSyncAccum >= 0.082) {
        this.poseSyncAccum = 0;
        this.callbacks.onLocalPoseSample(this.getLocalPosePacket());
      }
    }

    // Throttle HUD telemetry (~20Hz)
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.05) {
      this.telemetryAccum = 0;
      let telemetry: VehicleTelemetry;
      if (this.transitions.isInTunnel()) {
        const carrier = this.tunnelVehicle ?? this.defaultVehicle;
        telemetry = carrier.getTelemetry(inputState, nearestPortal, true);
      } else if (this.controlMode === 'driving' && this.activeVehicle) {
        telemetry = this.activeVehicle.getTelemetry(inputState, nearestPortal, false);
      } else {
        const speedKmh = Math.round(this.player.getSpeedKmh());
        const headingDeg = (((-this.input.getCameraState().yaw * 180) / Math.PI) % 360 + 360) % 360;
        telemetry = {
          mode: 'on-foot',
          activeVehicleId: null,
          activeVehicleName: null,
          activeVehicleKind: null,
          nearbyVehicle,
          nearbyInteractable,
          nearbySeat: this.seatSystem.getNearbySeatHint(),
          isSeated: this.seatSystem.isSeated(),
          seatedLabel: this.seatSystem.getActiveSeatLabel(),
          speedKmh,
          gear: 'W',
          rpmNormalized: Math.min(1, speedKmh / 42),
          headingDeg: Math.round(headingDeg),
          position: this.player.getPosition(),
          isBoosting: inputState.boost && speedKmh > 10,
          isHonking: false,
          isAutopilot: false,
          nearestPortal,
        };
      }
      this.callbacks.onTelemetry?.(telemetry);
      this.callbacks.onPortalApproach?.(nearestPortal);
    }
  };

  private findNearestInteractable(pos: Vec3Tuple): NearbyInteractableHint | null {
    let best: NearbyInteractableHint | null = null;
    for (const item of this.activeInteractables) {
      const dist = Math.hypot(item.position[0] - pos[0], item.position[2] - pos[2]);
      if (dist <= item.radiusM && (!best || dist < best.distanceM)) {
        best = {
          id: item.id,
          kind: item.kind,
          label: item.label,
          sublabel: item.sublabel,
          distanceM: Number(dist.toFixed(1)),
        };
      }
    }
    return best;
  }

  private findNearestVehicle(pos: Vec3Tuple, maxRangeM: number): NearbyVehicleHint | null {
    let best: NearbyVehicleHint | null = null;
    for (const v of this.worldVehicles) {
      const vp = v.getPosition();
      const dist = Math.hypot(vp[0] - pos[0], vp[2] - pos[2]);
      if (dist <= maxRangeM && (!best || dist < best.distanceM)) {
        best = {
          vehicleId: v.id,
          name: v.displayName,
          kind: v.kind,
          distanceM: Number(dist.toFixed(1)),
        };
      }
    }
    return best;
  }

  private findNearestPortal(pos: Vec3Tuple): NearestPortalHint | null {
    let best: NearestPortalHint | null = null;
    for (const portal of this.activePortals) {
      const dx = portal.position[0] - pos[0];
      const dz = portal.position[2] - pos[2];
      const dist = Math.hypot(dx, dz);
      if (!best || dist < best.distanceM) {
        best = {
          portalId: portal.id,
          targetWorldId: portal.targetWorldId,
          title: portal.signTitle,
          roadCode: portal.roadCode,
          distanceM: Math.round(dist),
        };
      }
    }
    return best;
  }

  public toggleVehicleTweakpane(): boolean {
    return this.vehicleTweakpane.toggle();
  }

  public setVehicleTweakpaneVisible(visible: boolean): void {
    this.vehicleTweakpane.setVisible(visible);
  }

  private readonly handleTweakpaneKeyDown = (e: KeyboardEvent): void => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement
    ) {
      return;
    }
    if (e.code === 'F6') {
      e.preventDefault();
      this.vehicleTweakpane.toggle();
      return;
    }
    if (this.isUiOrActivityBlocking()) return;

    // On-foot KeyH horn / wave cue broadcast (driving horn fires via VehicleActor hornHandler)
    if (e.code === 'KeyH' && !e.repeat && this.controlMode === 'on-foot') {
      this.emitHornEvent(this.player.getPosition());
    }

    // Unified Seat System priority chain (yields to interactables & nearby vehicles on F/E)
    if (this.controlMode === 'on-foot') {
      const pos = this.player.getPosition();
      const hasHigherPriority = Boolean(
        this.findNearestInteractable(pos) || this.findNearestVehicle(pos, 4.6)
      );
      this.seatSystem.handleKeyDown(e.code, e.repeat, hasHigherPriority);
    }
  };

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.dprGuard.getCurrentDpr());
    this.renderer.setSize(width, height);
    this.renderPipeline.setSize(width, height);
    this.styleUnifier.syncCameraProjection();
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleTweakpaneKeyDown);
    this.resizeObserver?.disconnect();
    this.input.detach();
    this.audio.dispose();

    void this.disposeActiveWorld();
    this.vehicleTweakpane.dispose();
    this.vehicleEffects.dispose();
    this.lighting.dispose();
    this.weatherFx.dispose();
    this.remotePlayers.clear();
    this.transitions.dispose();
    this.player.dispose();
    this.defaultVehicle.dispose();
    this.renderPipeline.dispose();
    this.styleUnifier.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
