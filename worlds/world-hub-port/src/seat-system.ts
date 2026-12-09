import type {
  EngineSeatSpot,
  PlayerAvatarActor,
  WorldRuntimeContext,
} from '@guanglv/engine-core';

export type SeatSpot = EngineSeatSpot;

export interface SeatSystemTelemetry {
  totalSeats: number;
  isSeated: boolean;
  activeSeatId: string | null;
  activeSeatLabel: string | null;
  sitActionsCount: number;
}

export interface CitySeatController {
  registerSeat: (seat: SeatSpot) => void;
  registerBenchSeats: (
    idPrefix: string,
    label: string,
    cx: number,
    cz: number,
    seatTopY: number,
    facingYaw: number,
    benchLength: number,
    seatCount?: number,
    hasBackrest?: boolean
  ) => void;
  update: (dt: number, player: PlayerAvatarActor, isOnFoot: boolean) => void;
  sitAtNearest: () => boolean;
  standUp: () => void;
  getTelemetry: () => SeatSystemTelemetry;
  dispose: () => void;
}

/**
 * Thin Hub Port adapter delegating all 97 city seats directly to `WorldRuntimeContext.registerSeat`
 * (powered by `EngineSeatSystem` in `@guanglv/engine-core` + unified `ui-hud` prompt pill).
 */
export function createCitySeatSystem(ctx: WorldRuntimeContext): CitySeatController {
  let registeredCount = 0;

  const getEngineSeatSystem = () => {
    if (typeof window === 'undefined') return null;
    const eng = (
      window as unknown as {
        __guanglvEngine?: {
          seatSystem?: {
            sitAtNearest: () => boolean;
            standUp: (skipTeleport?: boolean) => void;
            getTelemetry: () => SeatSystemTelemetry;
          };
        };
      }
    ).__guanglvEngine;
    return eng?.seatSystem ?? null;
  };

  return {
    registerSeat: (seat) => {
      registeredCount += 1;
      ctx.registerSeat(seat);
    },
    registerBenchSeats: (
      idPrefix,
      label,
      cx,
      cz,
      seatTopY,
      facingYaw,
      benchLength,
      seatCount = 2,
      hasBackrest = true
    ) => {
      registeredCount += Math.max(1, seatCount);
      ctx.registerBenchSeats(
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
    update: () => {
      // Driven natively inside GuanglvEngine.loop() with full modal/fishing/teleport priority handling!
    },
    sitAtNearest: () => getEngineSeatSystem()?.sitAtNearest() ?? false,
    standUp: () => {
      getEngineSeatSystem()?.standUp(false);
    },
    getTelemetry: () =>
      getEngineSeatSystem()?.getTelemetry() ?? {
        totalSeats: registeredCount,
        isSeated: false,
        activeSeatId: null,
        activeSeatLabel: null,
        sitActionsCount: 0,
      },
    dispose: () => {
      // EngineSeatSystem cleans up automatically on world swap.
    },
  };
}
