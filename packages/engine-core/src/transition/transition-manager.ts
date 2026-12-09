import type {
  ITransitionDriver,
  TransitionConfig,
  TransitionState,
  TransitionType,
} from '@guanglv/shared-protocol';
import {
  HighwayTunnelDriver,
  type TunnelDriverContext,
} from './highway-tunnel-driver';

export const IDLE_TRANSITION_STATE: TransitionState = {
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

export interface TransitionCallbacks {
  getDriverContext(): TunnelDriverContext;
  /** Runs asynchronously in background while player cruises through the tunnel. */
  executeWorldSwap(
    fromWorldId: string,
    toWorldId: string,
    onProgress: (progress: number, statusText: string) => void
  ): Promise<void>;
  /** Called at peak white daylight flash to cut from tunnel scene to mounted target world. */
  onCommitTargetWorld(fromWorldId: string, toWorldId: string): void;
  /** Called whenever transition UI state changes (for car nav bar & bloom overlay). */
  onStateChange(state: TransitionState): void;
}

/**
 * Coordinates the diegetic tunnel transition lifecycle:
 * entering -> cruising (async unmount + preload + mount) -> exiting (light aperture) -> bloom-fade (0.4s) -> idle.
 */
export class TransitionManager {
  private readonly drivers = new Map<TransitionType, ITransitionDriver<TunnelDriverContext>>();
  public readonly highwayTunnelDriver: HighwayTunnelDriver;

  private state: TransitionState = { ...IDLE_TRANSITION_STATE };
  private activeDriver: ITransitionDriver<TunnelDriverContext> | null = null;
  private activeConfig: TransitionConfig | null = null;
  private elapsedMs = 0;
  private bloomElapsedMs = 0;
  private loadProgress = 0;
  private backgroundSwapDone = false;
  private swapError: string | null = null;

  constructor(private readonly callbacks: TransitionCallbacks) {
    this.highwayTunnelDriver = new HighwayTunnelDriver();
    this.registerDriver(this.highwayTunnelDriver);
  }

  public registerDriver(driver: ITransitionDriver<TunnelDriverContext>): void {
    this.drivers.set(driver.type, driver);
  }

  public getState(): TransitionState {
    return this.state;
  }

  public isInTunnel(): boolean {
    return (
      this.state.active &&
      (this.state.phase === 'entering' ||
        this.state.phase === 'cruising' ||
        this.state.phase === 'loading' ||
        this.state.phase === 'exiting')
    );
  }

  public isBusy(): boolean {
    return this.state.active;
  }

  public start(config: TransitionConfig): boolean {
    if (this.state.active) return false;

    const driver = this.drivers.get(config.type) ?? this.highwayTunnelDriver;
    this.activeDriver = driver;
    this.activeConfig = {
      ...config,
      minCruiseDurationMs: config.minCruiseDurationMs ?? 2100,
      bloomFadeDurationMs: config.bloomFadeDurationMs ?? 400,
    };
    this.elapsedMs = 0;
    this.bloomElapsedMs = 0;
    this.loadProgress = 0.05;
    this.backgroundSwapDone = false;
    this.swapError = null;

    driver.enter(this.activeConfig, this.callbacks.getDriverContext());

    this.emitState({
      active: true,
      phase: 'cruising',
      type: driver.type,
      fromWorldId: config.fromWorldId,
      toWorldId: config.toWorldId,
      targetMeta: config.targetMeta,
      progress: 0.08,
      distanceRemainingM: 480,
      bloomOpacity: 0,
      statusText: `已驶入 ${config.targetMeta.roadCode} 隧道，正在前往 ${config.targetMeta.name}…`,
    });

    // Launch asynchronous background swap while the tunnel renders smoothly at 60FPS
    void this.runBackgroundSwap(config.fromWorldId, config.toWorldId);
    return true;
  }

  private async runBackgroundSwap(fromWorldId: string, toWorldId: string): Promise<void> {
    try {
      await this.callbacks.executeWorldSwap(fromWorldId, toWorldId, (progress, statusText) => {
        this.loadProgress = Math.max(this.loadProgress, Math.min(1, progress));
        if (this.state.active && this.state.phase !== 'bloom-fade') {
          this.emitState({
            ...this.state,
            phase: progress < 1 ? 'loading' : this.state.phase,
            progress: this.loadProgress,
            statusText,
          });
        }
      });
      this.loadProgress = 1;
      this.backgroundSwapDone = true;
    } catch (err) {
      this.swapError = err instanceof Error ? err.message : String(err);
      this.backgroundSwapDone = true;
      console.error('[TransitionManager] World swap error:', err);
    }
  }

  public update(dt: number): void {
    if (!this.state.active || !this.activeConfig || !this.activeDriver) return;

    const dtMs = Math.min(dt, 0.05) * 1000;

    if (this.state.phase === 'bloom-fade') {
      this.bloomElapsedMs += dtMs;
      const fadeDuration = this.activeConfig.bloomFadeDurationMs ?? 400;
      const t = Math.min(1, this.bloomElapsedMs / fadeDuration);
      // Smooth ease-out sunlight overexposure recovery
      const bloomOpacity = Math.pow(1 - t, 1.8);

      if (t >= 1) {
        this.activeDriver = null;
        this.activeConfig = null;
        this.emitState({ ...IDLE_TRANSITION_STATE });
      } else {
        this.emitState({
          ...this.state,
          bloomOpacity,
          distanceRemainingM: 0,
        });
      }
      return;
    }

    this.elapsedMs += dtMs;
    const minCruise = this.activeConfig.minCruiseDurationMs ?? 2100;
    const readyToExit = this.backgroundSwapDone && this.elapsedMs >= minCruise;

    const step = this.activeDriver.update(
      dt,
      this.elapsedMs,
      this.loadProgress,
      readyToExit,
      this.callbacks.getDriverContext()
    );

    // Ramp daylight overexposure up in the final 42 meters before bursting out of the tunnel
    let preExitBloom = 0;
    if (readyToExit && step.distanceRemainingM < 45) {
      preExitBloom = Math.pow(1 - Math.max(0, step.distanceRemainingM) / 45, 2.0);
    }

    if (step.exitCompleted) {
      const fromId = this.activeConfig.fromWorldId;
      const toId = this.activeConfig.toWorldId;
      this.activeDriver.exit(this.callbacks.getDriverContext());
      this.callbacks.onCommitTargetWorld(fromId, toId);

      this.bloomElapsedMs = 0;
      this.emitState({
        ...this.state,
        phase: 'bloom-fade',
        progress: 1,
        distanceRemainingM: 0,
        bloomOpacity: 1,
        statusText: this.swapError
          ? `切图异常：${this.swapError}`
          : `欢迎抵达 ${this.activeConfig.targetMeta.name}`,
      });
      return;
    }

    this.emitState({
      ...this.state,
      phase: readyToExit ? 'exiting' : this.state.phase,
      progress: readyToExit
        ? Math.min(0.99, 0.85 + (1 - Math.min(1, step.distanceRemainingM / 115)) * 0.14)
        : Math.min(0.85, this.loadProgress * 0.65 + (this.elapsedMs / minCruise) * 0.2),
      distanceRemainingM: step.distanceRemainingM,
      bloomOpacity: preExitBloom,
      statusText: readyToExit
        ? `前方 ${step.distanceRemainingM}m 驶出隧道，即将抵达 ${this.activeConfig.targetMeta.name}`
        : this.state.statusText,
    });
  }

  private emitState(next: TransitionState): void {
    this.state = next;
    this.callbacks.onStateChange(next);
  }

  public dispose(): void {
    for (const driver of this.drivers.values()) {
      driver.dispose();
    }
    this.drivers.clear();
  }
}
