import type { TransitionType, WorldMeta } from './world';

export type TransitionPhase =
  | 'idle'
  | 'entering'
  | 'cruising'
  | 'loading'
  | 'exiting'
  | 'bloom-fade';

export interface TransitionConfig {
  type: TransitionType;
  fromWorldId: string;
  toWorldId: string;
  targetMeta: WorldMeta;
  /** Minimum cruise time in ms so the diegetic tunnel & nav bar breathe smoothly. */
  minCruiseDurationMs?: number;
  /** Daylight bloom overexposure fade duration in ms (default 400ms per ARCHITECTURE.md). */
  bloomFadeDurationMs?: number;
}

export interface TransitionState {
  active: boolean;
  phase: TransitionPhase;
  type: TransitionType;
  fromWorldId: string | null;
  toWorldId: string | null;
  targetMeta: WorldMeta | null;
  progress: number;
  distanceRemainingM: number;
  /** 0 = transparent, 1 = full white daylight overexposure */
  bloomOpacity: number;
  statusText: string;
}

export interface TransitionDriverStepResult {
  distanceRemainingM: number;
  exitCompleted: boolean;
}

export interface ITransitionDriver<TContext = unknown> {
  readonly type: TransitionType;
  enter(config: TransitionConfig, ctx: TContext): void;
  update(
    dt: number,
    elapsedMs: number,
    loadProgress: number,
    readyToExit: boolean,
    ctx: TContext
  ): TransitionDriverStepResult;
  exit(ctx: TContext): void;
  dispose(): void;
}
