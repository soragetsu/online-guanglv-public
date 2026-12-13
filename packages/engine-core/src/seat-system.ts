import type { NearbySeatHint } from '@guanglv/shared-protocol';
import type { PlayerAvatarActor } from './player-avatar';

export interface EngineSeatSpot {
  id: string;
  label: string;
  /** World X/Z center of the seat cushion */
  x: number;
  z: number;
  /** World Y height of the top surface of the seat cushion */
  seatTopY: number;
  /** 座椅所在平台的世界高程。未标注的旧座椅沿用地表高度规则。 */
  platformY?: number;
  /** World yaw the seated character faces (Three.js convention: 0 faces -Z, PI faces +Z) */
  facingYaw: number;
  /** Safe standing exit distance forward along facing direction (meters) */
  exitOffsetM?: number;
  /** True for benches with backrests; false for backless stools/logs */
  hasBackrest?: boolean;
}

export interface EngineSeatTelemetry {
  totalSeats: number;
  isSeated: boolean;
  activeSeatId: string | null;
  activeSeatLabel: string | null;
  nearbySeat: NearbySeatHint | null;
  sitActionsCount: number;
}

/**
 * World-Agnostic Engine Seat System:
 * - Zero raw DOM injection (prompts are emitted cleanly through `VehicleTelemetry` to `ui-hud`)
 * - Zero `window.__guanglvEngine` private reflection hacks
 * - Automatically yields to modals, 3D fishing, photo mode, vehicle driving, and teleports
 */
export class EngineSeatSystem {
  private readonly seats: EngineSeatSpot[] = [];
  private activeSeat: EngineSeatSpot | null = null;
  private nearestSeat: EngineSeatSpot | null = null;
  private nearestDist = Infinity;
  private sitActionsCount = 0;
  private lastToggleMs = 0;
  private currentPlayer: PlayerAvatarActor | null = null;
  private isCurrentlyOnFoot = true;
  private isBlocked = false;

  public registerSeat(seat: EngineSeatSpot): void {
    this.seats.push(seat);
  }

  public registerBenchSeats(
    idPrefix: string,
    label: string,
    cx: number,
    cz: number,
    seatTopY: number,
    facingYaw: number,
    benchLength: number,
    seatCount = 2,
    hasBackrest = true
  ): void {
    const rightX = Math.cos(facingYaw);
    const rightZ = -Math.sin(facingYaw);
    if (seatCount <= 1) {
      this.seats.push({ id: `${idPrefix}-0`, label, x: cx, z: cz, seatTopY, facingYaw, hasBackrest });
      return;
    }
    const span = Math.max(0.7, benchLength * 0.56);
    for (let i = 0; i < seatCount; i++) {
      const t = i / (seatCount - 1) - 0.5;
      this.seats.push({
        id: `${idPrefix}-${i}`,
        label,
        x: cx + rightX * t * span,
        z: cz + rightZ * t * span,
        seatTopY,
        facingYaw,
        hasBackrest,
      });
    }
  }

  public isSeated(): boolean {
    return this.activeSeat !== null;
  }

  public getNearbySeatHint(): NearbySeatHint | null {
    if (this.activeSeat || !this.nearestSeat || !this.isCurrentlyOnFoot || this.isBlocked) {
      return null;
    }
    return {
      seatId: this.nearestSeat.id,
      label: this.nearestSeat.label,
      distanceM: Number(this.nearestDist.toFixed(1)),
    };
  }

  public getActiveSeatLabel(): string | null {
    return this.activeSeat?.label ?? null;
  }

  private computeSeatedPose(seat: EngineSeatSpot): [number, number, number] {
    const nudge = seat.hasBackrest !== false ? 0.14 : 0.02;
    const fwdX = -Math.sin(seat.facingYaw);
    const fwdZ = -Math.cos(seat.facingYaw);
    // Quaternius seated thighs rest at y ≈ +0.42m above root.y; align flush onto seatTopY
    const seatedRootY = Math.max((seat.platformY ?? 0) + 0.02, seat.seatTopY - 0.42);
    return [seat.x + fwdX * nudge, seatedRootY, seat.z + fwdZ * nudge];
  }

  public sitAtNearest(): boolean {
    if (!this.currentPlayer || !this.isCurrentlyOnFoot || this.isBlocked || this.activeSeat || !this.nearestSeat) {
      return false;
    }
    const seat = this.nearestSeat;
    this.activeSeat = seat;
    this.sitActionsCount += 1;
    this.lastToggleMs = performance.now();

    const [sx, sy, sz] = this.computeSeatedPose(seat);
    this.currentPlayer.teleport([sx, sy, sz], seat.facingYaw);
    this.currentPlayer.setMovementFrozen(true);
    this.currentPlayer.setSeatedOnBench(true);
    this.currentPlayer.root.position.set(sx, sy, sz);
    this.currentPlayer.root.rotation.set(0, seat.facingYaw, 0);
    return true;
  }

  /**
   * Stands the player up from the active seat.
   * When `skipTeleport` is true (e.g. engine is about to teleport player to a pier or another landmark),
   * releases seat lock cleanly without overriding the destination teleport!
   */
  public standUp(skipTeleport = false): void {
    if (!this.activeSeat || !this.currentPlayer) return;
    const seat = this.activeSeat;
    this.activeSeat = null;
    this.lastToggleMs = performance.now();

    this.currentPlayer.setSeatedOnBench(false);
    this.currentPlayer.setMovementFrozen(false);

    if (!skipTeleport) {
      const exitDist = seat.exitOffsetM ?? 0.78;
      const fwdX = -Math.sin(seat.facingYaw);
      const fwdZ = -Math.cos(seat.facingYaw);
      const standX = seat.x + fwdX * exitDist;
      const standZ = seat.z + fwdZ * exitDist;
      const groundY = Math.max((seat.platformY ?? 0) + 0.18, seat.seatTopY - 0.48);
      this.currentPlayer.teleport([standX, groundY, standZ], seat.facingYaw);
    }
  }

  public toggleSeat(): boolean {
    if (this.activeSeat) {
      this.standUp(false);
      return false;
    }
    return this.sitAtNearest();
  }

  public handleKeyDown(code: string, repeat: boolean, hasHigherPriorityAction: boolean): boolean {
    if (this.isBlocked) return false;
    const now = performance.now();

    if (this.activeSeat) {
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'KeyC' ||
        code === 'KeyF' ||
        code === 'KeyE'
      ) {
        if (now - this.lastToggleMs > 260) {
          this.standUp(false);
          return true;
        }
      }
      return false;
    }

    if (repeat || !this.nearestSeat || !this.isCurrentlyOnFoot) return false;

    if (code === 'KeyC') {
      if (now - this.lastToggleMs > 260) {
        return this.sitAtNearest();
      }
      return false;
    }

    if ((code === 'KeyF' || code === 'KeyE') && !hasHigherPriorityAction) {
      if (now - this.lastToggleMs > 260) {
        return this.sitAtNearest();
      }
    }
    return false;
  }

  public update(dt: number, player: PlayerAvatarActor, isOnFoot: boolean, blocked: boolean): void {
    this.currentPlayer = player;
    this.isCurrentlyOnFoot = isOnFoot;
    this.isBlocked = blocked;

    if (!isOnFoot) {
      if (this.activeSeat) {
        this.activeSeat = null;
        player.setSeatedOnBench(false);
      }
      this.nearestSeat = null;
      this.nearestDist = Infinity;
      return;
    }

    if (this.activeSeat) {
      if (blocked) {
        this.standUp(true);
        return;
      }
      const [sx, sy, sz] = this.computeSeatedPose(this.activeSeat);
      player.root.position.set(sx, sy, sz);
      player.root.rotation.set(0, this.activeSeat.facingYaw, 0);
      player.updateSeated(dt);
      return;
    }

    if (blocked) {
      this.nearestSeat = null;
      this.nearestDist = Infinity;
      return;
    }

    const pos = player.getPosition();
    let best: EngineSeatSpot | null = null;
    let bestDist = 2.55;
    for (const s of this.seats) {
      if (s.platformY !== undefined && Math.abs(s.platformY - pos[1]) > 1.2) continue;
      const d = Math.hypot(s.x - pos[0], s.z - pos[2]);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    this.nearestSeat = best;
    this.nearestDist = bestDist;
  }

  public getTelemetry(): EngineSeatTelemetry {
    return {
      totalSeats: this.seats.length,
      isSeated: this.activeSeat !== null,
      activeSeatId: this.activeSeat?.id ?? null,
      activeSeatLabel: this.activeSeat?.label ?? null,
      nearbySeat: this.getNearbySeatHint(),
      sitActionsCount: this.sitActionsCount,
    };
  }

  public clearForWorldChange(): void {
    if (this.activeSeat && this.currentPlayer) {
      this.currentPlayer.setSeatedOnBench(false);
      this.currentPlayer.setMovementFrozen(false);
    }
    this.activeSeat = null;
    this.nearestSeat = null;
    this.nearestDist = Infinity;
    this.seats.length = 0;
  }
}
