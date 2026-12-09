import * as THREE from 'three';
import type { PlayerAvatarActor } from '@guanglv/engine-core';

export interface SeatSpot {
  id: string;
  label: string;
  /** World X/Z center of the seat cushion */
  x: number;
  z: number;
  /** World Y height of the top surface of the seat cushion */
  seatTopY: number;
  /** World yaw the seated character faces (Three.js convention: 0 faces -Z, PI faces +Z, PI/2 faces -X, -PI/2 faces +X) */
  facingYaw: number;
  /** Safe standing exit distance forward along facing direction (meters) */
  exitOffsetM?: number;
  /** True for benches with backrests (nudges torso slightly forward off backrest); false for backless stools/logs */
  hasBackrest?: boolean;
}

export interface SeatSystemTelemetry {
  totalSeats: number;
  isSeated: boolean;
  activeSeatId: string | null;
  activeSeatLabel: string | null;
  sitActionsCount: number;
}

export interface CitySeatController {
  registerSeat: (seat: SeatSpot) => void;
  /** Convenience helper registering evenly spaced spots along a bench centered at (cx, cz) */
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
 * Full-City Interactive Sitting System:
 * - Lets players genuinely sit on EVERY bench, pergola lounge, camping picnic bench,
 *   campfire log seat, bus shelter bench, basketball bleacher, café stool & Qilou noodle stool!
 * - Uses PlayerAvatarActor's built-in seated animation (`drive`/`sit`), freezes physics cleanly,
 *   grounds hips accurately onto the seat cushion, supports 360° free-look & photo mode while seated,
 *   and smoothly stands up forward on WASD / Space / F / E without clipping into tables or backrests.
 */
export function createCitySeatSystem(): CitySeatController {
  const seats: SeatSpot[] = [];
  let activeSeat: SeatSpot | null = null;
  let nearestSeat: SeatSpot | null = null;
  let sitActionsCount = 0;
  let lastToggleMs = 0;
  let currentPlayer: PlayerAvatarActor | null = null;
  let isCurrentlyOnFoot = true;

  // Lightweight self-contained prompt pill (auto-cleaned on unmount — zero ui-hud edits needed!)
  let promptEl: HTMLButtonElement | null = null;
  if (typeof document !== 'undefined') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'guanglv-seat-prompt';
    btn.style.cssText = [
      'position:fixed',
      'left:50%',
      'bottom:92px',
      'transform:translateX(-50%)',
      'z-index:45',
      'display:none',
      'align-items:center',
      'gap:8px',
      'padding:8px 18px',
      'border-radius:999px',
      'border:1px solid rgba(45,212,191,0.55)',
      'background:rgba(15,35,42,0.86)',
      'backdrop-filter:blur(10px)',
      'color:#f8fafc',
      'font:700 14px "Microsoft YaHei","PingFang SC",sans-serif',
      'box-shadow:0 8px 24px rgba(0,0,0,0.28)',
      'cursor:pointer',
      'pointer-events:auto',
    ].join(';');
    btn.addEventListener('click', () => {
      if (activeSeat) standUp();
      else sitAtNearest();
    });
    document.body.appendChild(btn);
    promptEl = btn;
  }

  const updatePromptDom = () => {
    if (!promptEl) return;
    const fOccupied = hasHigherPriorityEngineAction();
    // Lift seat pill cleanly above the engine's bottom-center [F] interactable bar when both are visible (ZERO overlap!)
    promptEl.style.bottom = fOccupied ? '148px' : '92px';

    if (activeSeat) {
      promptEl.style.display = 'inline-flex';
      promptEl.innerHTML = `<span style="background:#14b8a6;color:#042f2e;padding:2px 8px;border-radius:999px;font-weight:900">休憩中</span><span>${activeSeat.label} · 按 WASD / 空格 / C / F 起身</span>`;
      return;
    }
    if (nearestSeat && isCurrentlyOnFoot) {
      const keyLabel = fOccupied ? 'C' : 'F / C';
      promptEl.style.display = 'inline-flex';
      promptEl.innerHTML = `<span style="background:#f59e0b;color:#1c1917;padding:2px 8px;border-radius:999px;font-weight:900">${keyLabel}</span><span>坐下休息 · ${nearestSeat.label}</span>`;
      return;
    }
    promptEl.style.display = 'none';
  };

  const computeSeatedPose = (seat: SeatSpot): [number, number, number] => {
    // Only nudge forward on backrest benches; keep backless stools/picnic benches/logs centered so player never clips tables!
    const nudge = seat.hasBackrest !== false ? 0.13 : 0;
    const fwdX = -Math.sin(seat.facingYaw);
    const fwdZ = -Math.cos(seat.facingYaw);
    const seatedRootY = Math.max(0.08, seat.seatTopY - 0.28);
    return [seat.x + fwdX * nudge, seatedRootY, seat.z + fwdZ * nudge];
  };

  const sitOn = (seat: SeatSpot, player: PlayerAvatarActor) => {
    activeSeat = seat;
    sitActionsCount++;
    lastToggleMs = performance.now();

    const [sx, sy, sz] = computeSeatedPose(seat);
    player.teleport([sx, sy, sz], seat.facingYaw);
    player.setMovementFrozen(true);
    player.setSeatedOnVehicle(true);
    player.root.position.set(sx, sy, sz);
    player.root.rotation.set(0, seat.facingYaw, 0);
    updatePromptDom();
  };

  const sitAtNearest = (): boolean => {
    if (!currentPlayer || !isCurrentlyOnFoot || activeSeat || !nearestSeat) return false;
    sitOn(nearestSeat, currentPlayer);
    return true;
  };

  const standUp = () => {
    if (!activeSeat || !currentPlayer) return;
    const seat = activeSeat;
    activeSeat = null;
    lastToggleMs = performance.now();

    // Exit cleanly forward along seat facing direction (Three.js yaw=0 -> -Z forward: (-sin(yaw), -cos(yaw)))
    const exitDist = seat.exitOffsetM ?? 0.78;
    const fwdX = -Math.sin(seat.facingYaw);
    const fwdZ = -Math.cos(seat.facingYaw);
    const standX = seat.x + fwdX * exitDist;
    const standZ = seat.z + fwdZ * exitDist;
    const groundY = Math.max(0.18, seat.seatTopY - 0.48);

    currentPlayer.setSeatedOnVehicle(false);
    currentPlayer.setMovementFrozen(false);
    currentPlayer.teleport([standX, groundY, standZ], seat.facingYaw);
    updatePromptDom();
  };

  const hasHigherPriorityEngineAction = (): boolean => {
    if (typeof window === 'undefined') return false;
    const eng = (
      window as unknown as {
        __guanglvEngine?: {
          controlMode?: string;
          findNearestVehicle?: (pos: [number, number, number], maxDist?: number) => unknown;
          findNearestInteractable?: (pos: [number, number, number]) => unknown;
          photoCamera?: { isActive?: () => boolean };
        };
      }
    ).__guanglvEngine;
    if (!eng || !currentPlayer) return false;
    if (eng.controlMode === 'driving') return true;
    if (eng.photoCamera?.isActive?.()) return true;
    const pos = currentPlayer.getPosition();
    if (eng.findNearestVehicle?.(pos, 4.2)) return true;
    if (eng.findNearestInteractable?.(pos)) return true;
    return false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const now = performance.now();

    if (activeSeat) {
      if (
        e.code === 'KeyW' ||
        e.code === 'KeyA' ||
        e.code === 'KeyS' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space' ||
        e.code === 'KeyC' ||
        e.code === 'KeyF' ||
        e.code === 'KeyE'
      ) {
        if (now - lastToggleMs > 260) {
          standUp();
        }
      }
      return;
    }

    if (e.code === 'KeyC' && !e.repeat) {
      if (now - lastToggleMs > 260 && nearestSeat && isCurrentlyOnFoot) {
        sitAtNearest();
      }
      return;
    }

    if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat) {
      if (now - lastToggleMs > 260 && nearestSeat && isCurrentlyOnFoot && !hasHigherPriorityEngineAction()) {
        sitAtNearest();
      }
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown);
  }

  const registerSeat = (seat: SeatSpot) => {
    seats.push(seat);
  };

  const registerBenchSeats = (
    idPrefix: string,
    label: string,
    cx: number,
    cz: number,
    seatTopY: number,
    facingYaw: number,
    benchLength: number,
    seatCount = 2,
    hasBackrest = true
  ) => {
    // Bench right vector perpendicular to facingYaw (Three.js forward is (-sin, -cos), right is (cos, -sin))
    const rightX = Math.cos(facingYaw);
    const rightZ = -Math.sin(facingYaw);
    if (seatCount <= 1) {
      seats.push({ id: `${idPrefix}-0`, label, x: cx, z: cz, seatTopY, facingYaw, hasBackrest });
      return;
    }
    const span = Math.max(0.7, benchLength * 0.56);
    for (let i = 0; i < seatCount; i++) {
      const t = i / (seatCount - 1) - 0.5;
      seats.push({
        id: `${idPrefix}-${i}`,
        label,
        x: cx + rightX * t * span,
        z: cz + rightZ * t * span,
        seatTopY,
        facingYaw,
        hasBackrest,
      });
    }
  };

  const update = (dt: number, player: PlayerAvatarActor, isOnFoot: boolean) => {
    currentPlayer = player;
    isCurrentlyOnFoot = isOnFoot;

    if (!isOnFoot) {
      if (activeSeat) {
        activeSeat = null;
        player.setSeatedOnVehicle(false);
      }
      nearestSeat = null;
      updatePromptDom();
      return;
    }

    if (activeSeat) {
      // Maintain exact seated root position & update seated animation mixer every frame
      const [sx, sy, sz] = computeSeatedPose(activeSeat);
      player.root.position.set(sx, sy, sz);
      player.root.rotation.set(0, activeSeat.facingYaw, 0);
      player.updateSeated(dt);
      updatePromptDom();
      return;
    }

    const pos = player.getPosition();
    let best: SeatSpot | null = null;
    let bestDist = 2.55;
    for (const s of seats) {
      const d = Math.hypot(s.x - pos[0], s.z - pos[2]);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    nearestSeat = best;
    updatePromptDom();
  };

  const getTelemetry = (): SeatSystemTelemetry => ({
    totalSeats: seats.length,
    isSeated: Boolean(activeSeat),
    activeSeatId: activeSeat?.id ?? null,
    activeSeatLabel: activeSeat?.label ?? null,
    sitActionsCount,
  });

  const dispose = () => {
    if (activeSeat && currentPlayer) {
      currentPlayer.setSeatedOnVehicle(false);
      currentPlayer.setMovementFrozen(false);
      activeSeat = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKeyDown);
    }
    if (promptEl) {
      promptEl.remove();
      promptEl = null;
    }
    seats.length = 0;
  };

  return {
    registerSeat,
    registerBenchSeats,
    update,
    sitAtNearest,
    standUp,
    getTelemetry,
    dispose,
  };
}
