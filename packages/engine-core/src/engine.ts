import * as THREE from 'three';
import type {
  EnginePerformanceStats,
  IWorldModule,
  NearestPortalHint,
  TransitionState,
  VehicleTelemetry,
  WorldMeta,
  WorldPortalConfig,
} from '@guanglv/shared-protocol';
import { InputManager, type TouchActionKey } from './input-manager';
import { PhysicsWorld } from './physics';
import { StyleUnifier } from './style-unifier';
import {
  IDLE_TRANSITION_STATE,
  TransitionManager,
} from './transition/transition-manager';
import { VehicleActor } from './vehicle';
import type {
  GuanglvWorldRegistryEntry,
  WorldRuntimeContext,
} from './world-context';

export interface EngineCallbacks {
  onWorldChanged?: (meta: WorldMeta) => void;
  onTransitionChange?: (state: TransitionState) => void;
  onTelemetry?: (telemetry: VehicleTelemetry) => void;
  onPerfStats?: (stats: EnginePerformanceStats) => void;
  onPortalApproach?: (portal: NearestPortalHint | null) => void;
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
 * GuanglvEngine:
 * Thin, modular Web 3D open-world runtime combining Three.js, StyleUnifier,
 * Rapier3D per-world isolated physics, PC+Mobile InputManager, VehicleActor,
 * and the Diegetic Highway Tunnel TransitionManager.
 */
export class GuanglvEngine {
  private readonly container: HTMLElement;
  private readonly registry: readonly GuanglvWorldRegistryEntry[];
  private readonly callbacks: EngineCallbacks;

  public readonly renderer: THREE.WebGLRenderer;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly styleUnifier: StyleUnifier;
  public readonly input: InputManager;
  public readonly vehicle: VehicleActor;
  public readonly transitions: TransitionManager;

  private worldScene: THREE.Scene | null = null;
  private worldPhysics: PhysicsWorld | null = null;
  private currentWorld: IWorldModule<WorldRuntimeContext> | null = null;
  private currentWorldCtx: WorldRuntimeContext | null = null;
  private activePortals: WorldPortalConfig[] = [];

  // Staged target world built asynchronously during tunnel cruise
  private stagedScene: THREE.Scene | null = null;
  private stagedPhysics: PhysicsWorld | null = null;
  private stagedWorld: IWorldModule<WorldRuntimeContext> | null = null;
  private stagedCtx: WorldRuntimeContext | null = null;
  private stagedPortals: WorldPortalConfig[] = [];

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private portalCooldownSec = 0;
  private telemetryAccum = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private resetWasDown = false;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(options: GuanglvEngineOptions) {
    this.container = options.container;
    this.registry = options.registry;
    this.callbacks = options.callbacks ?? {};

    // Adaptive DPR: sharp on desktop, battery & FPS friendly on mobile WeChat browsers
    const isMobile =
      typeof window !== 'undefined' &&
      (window.innerWidth < 820 || 'ontouchstart' in window);
    const maxDpr = isMobile ? 1.5 : 2.0;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(
      Math.max(1, this.container.clientWidth),
      Math.max(1, this.container.clientHeight)
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(
      58,
      Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight),
      0.2,
      750
    );

    this.styleUnifier = new StyleUnifier();
    this.input = new InputManager();
    this.input.attach(this.renderer.domElement);
    this.vehicle = new VehicleActor(this.styleUnifier);

    this.transitions = new TransitionManager({
      getDriverContext: () => ({ vehicleRoot: this.vehicle.root }),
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
    await PhysicsWorld.ensureInitialized();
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
    const ctx = this.createWorldContext(scene, physics, portals);

    await mod.mount(ctx);
    if (this.disposed) {
      await mod.unmount(ctx);
      StyleUnifier.disposeSubtree(scene);
      physics.dispose();
      return;
    }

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

    const spawn = mod.getSpawnPoint ? mod.getSpawnPoint() : mod.meta.spawnPoint;
    this.worldScene.add(this.vehicle.root);
    this.vehicle.attachToPhysics(this.worldPhysics, spawn.position, spawn.yaw);
    this.vehicle.setHeadlights(false);

    this.callbacks.onWorldChanged?.(mod.meta);
    this.callbacks.onTransitionChange?.({ ...IDLE_TRANSITION_STATE });

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  /**
   * Enter the highway tunnel transition to another registered playable world.
   */
  public travelTo(targetWorldId: string): boolean {
    if (!this.currentWorld || this.transitions.isBusy()) return false;
    if (this.currentWorld.meta.id === targetWorldId) return false;

    const entry = this.findPlayableEntry(targetWorldId);
    if (!entry || !entry.load) return false;

    const fromWorldId = this.currentWorld.meta.id;

    // Detach vehicle from current world scene & physics before entering tunnel
    this.worldScene?.remove(this.vehicle.root);
    this.vehicle.detachFromPhysics();
    this.vehicle.setHeadlights(true, 26);

    // Engage tunnel autopilot with gentle player steering & horn enabled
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

  public resetVehicle(): void {
    if (!this.currentWorld || this.transitions.isInTunnel()) return;
    const spawn = this.currentWorld.getSpawnPoint
      ? this.currentWorld.getSpawnPoint()
      : this.currentWorld.meta.spawnPoint;
    this.vehicle.teleport(spawn.position, spawn.yaw, 0);
    this.input.resetCameraOrbit();
  }

  public setTouchStick(x: number, y: number): void {
    this.input.setTouchStick(x, y);
  }

  public setTouchAction(action: TouchActionKey, pressed: boolean): void {
    this.input.setTouchAction(action, pressed);
  }

  public honk(): void {
    this.vehicle.triggerHorn();
  }

  public getCurrentWorldMeta(): WorldMeta | null {
    return this.currentWorld?.meta ?? null;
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

    // Step 1: Completely unmount old world & free GPU/Rapier memory
    onProgress(0.18, '正在释放上一世界显存与物理实例…');
    await nextAnimationFrame();
    await this.disposeActiveWorld();

    // Step 2: Dynamically load next world bundle & preload assets
    onProgress(0.45, `正在加载 ${entry.meta.name} 场景资产…`);
    await nextAnimationFrame();
    const nextModule = await entry.load();
    if (nextModule.preload) {
      await nextModule.preload();
    }

    // Step 3: Create brand-new isolated Rapier physics world & mount scene
    onProgress(0.75, `正在装配 ${entry.meta.name} 地形与物理世界…`);
    await nextAnimationFrame();
    const nextScene = new THREE.Scene();
    const nextPhysics = await PhysicsWorld.create();
    const nextPortals: WorldPortalConfig[] = [];
    const nextCtx = this.createWorldContext(nextScene, nextPhysics, nextPortals);

    await nextModule.mount(nextCtx);
    if (nextModule.getPortals) {
      for (const p of nextModule.getPortals()) {
        if (!nextPortals.some((existing) => existing.id === p.id)) {
          nextPortals.push(p);
        }
      }
    }

    // Pre-compile shaders for the newly mounted scene off-screen to avoid first-frame stutter
    onProgress(0.95, `隧道出口准备就绪，即将驶入 ${entry.meta.name}…`);
    await nextAnimationFrame();
    this.renderer.compile(nextScene, this.camera);

    this.stagedScene = nextScene;
    this.stagedPhysics = nextPhysics;
    this.stagedWorld = nextModule;
    this.stagedCtx = nextCtx;
    this.stagedPortals = nextPortals;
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

    this.stagedScene = null;
    this.stagedPhysics = null;
    this.stagedWorld = null;
    this.stagedCtx = null;
    this.stagedPortals = [];

    // Restore vehicle into the newly arrived world's welcome boulevard with momentum!
    const spawn = this.currentWorld.getSpawnPoint
      ? this.currentWorld.getSpawnPoint(fromWorldId)
      : this.currentWorld.meta.spawnPoint;

    this.worldScene.add(this.vehicle.root);
    this.vehicle.attachToPhysics(this.worldPhysics, spawn.position, spawn.yaw);
    this.vehicle.teleport(spawn.position, spawn.yaw, spawn.entrySpeed ?? 15);
    this.vehicle.setHeadlights(false);

    // Return full driving control to the player & set portal re-trigger grace period
    this.input.setAutopilotOverride(null);
    this.portalCooldownSec = 2.0;

    this.callbacks.onWorldChanged?.(this.currentWorld.meta);
  }

  private async disposeActiveWorld(): Promise<void> {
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
  }

  private createWorldContext(
    scene: THREE.Scene,
    physics: PhysicsWorld,
    portals: WorldPortalConfig[]
  ): WorldRuntimeContext {
    return {
      scene,
      physics,
      styleUnifier: this.styleUnifier,
      vehicle: this.vehicle,
      allWorlds: this.registry.map((r) => r.meta),
      registerPortal: (portal) => {
        if (!portals.some((p) => p.id === portal.id)) {
          portals.push(portal);
        }
      },
      requestTravel: (targetId) => {
        this.travelTo(targetId);
      },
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

    // Update FPS tracker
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
      });
    }

    const inputState = this.input.sample();
    const inTunnel = this.transitions.isInTunnel();

    if (inputState.cameraReset && !this.resetWasDown && !inTunnel) {
      this.resetVehicle();
    }
    this.resetWasDown = inputState.cameraReset;

    if (this.transitions.isBusy()) {
      this.transitions.update(dt);
    }

    let nearestPortal: NearestPortalHint | null = null;

    if (this.transitions.isInTunnel()) {
      // Smooth kinematic cruise inside the lightweight infinite tunnel micro-scene
      this.vehicle.updateInTunnel(dt, inputState);
      this.vehicle.updateChaseCamera(this.camera, dt, { yaw: 0, pitch: 0 }, true);
      this.renderer.render(this.transitions.highwayTunnelDriver.scene, this.camera);
    } else if (this.worldScene && this.worldPhysics && this.currentWorld && this.currentWorldCtx) {
      this.portalCooldownSec = Math.max(0, this.portalCooldownSec - dt);

      this.vehicle.updateInWorld(dt, inputState);
      this.worldPhysics.step(dt);
      this.currentWorld.update(dt, this.currentWorldCtx);

      // Orbit camera decay & chase update
      this.input.decayCameraOrbit(dt, Math.abs(inputState.throttle) > 0.1);
      const orbit = this.input.getCameraOrbitOffset();
      this.vehicle.updateChaseCamera(this.camera, dt, orbit, false);

      // Compute nearest portal hint & check trigger volume
      const pos = this.vehicle.getPosition();
      nearestPortal = this.findNearestPortal(pos);

      if (this.portalCooldownSec <= 0) {
        const hits = this.worldPhysics.queryTriggersAt(pos);
        for (const hit of hits) {
          if (hit.metadata?.kind === 'world-portal') {
            const portal = hit.metadata.portal as WorldPortalConfig | undefined;
            if (portal && this.travelTo(portal.targetWorldId)) {
              break;
            }
          }
        }
      }

      this.renderer.render(this.worldScene, this.camera);
    }

    // Throttle telemetry emissions (~20Hz) so React HUD stays silky smooth
    this.telemetryAccum += dt;
    if (this.telemetryAccum >= 0.05) {
      this.telemetryAccum = 0;
      const telemetry = this.vehicle.getTelemetry(inputState, nearestPortal);
      this.callbacks.onTelemetry?.(telemetry);
      this.callbacks.onPortalApproach?.(nearestPortal);
    }
  };

  private findNearestPortal(pos: [number, number, number]): NearestPortalHint | null {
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

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.input.detach();

    void this.disposeActiveWorld();
    this.transitions.dispose();
    this.vehicle.dispose();
    this.styleUnifier.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
