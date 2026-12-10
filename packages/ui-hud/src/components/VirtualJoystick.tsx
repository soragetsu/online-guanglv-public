import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useHudStore } from '../store';

export interface VirtualJoystickProps {
  onStickChange: (x: number, y: number) => void;
  onDrivePedalsChange?: (steer: number, throttle: number, brake: boolean) => void;
  onActionChange: (action: 'boost' | 'handbrake' | 'horn' | 'brake', pressed: boolean) => void;
  onToggleInteract: () => void;
  onToggleSeat?: () => void;
  onReset: () => void;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function hapticPulse(enabled: boolean, ms = 8): void {
  if (!enabled || typeof navigator === 'undefined') return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    // Ignore on iOS / restricted browsers
  }
}

/**
 * AAA Mobile Dual-Hand Ergonomic Controls:
 * - On-Foot: Left-half Dynamic Floating Joystick (analog walk->jog->rim auto-sprint + drag-up Auto-Run lock)
 *   + Right Thumb-Arc Jump / Sprint / Context Interact & Seat pills (zero PC key leaks!).
 * - Driving (Default Pedals Mode): Left Slide-Across Split Steering Pads + Right Gas / Brake-Reverse Pedals
 *   + Ergonomic Drift (Handbrake) / Nitro (Boost) / Horn / Exit buttons.
 * - Driving (Optional Classic Joystick Mode): Dynamic Floating Joystick + Right Drift / Nitro / Horn / Exit.
 * - All action buttons use setPointerCapture so thumbs never lose contact when sliding near edges.
 */
export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onStickChange,
  onDrivePedalsChange,
  onActionChange,
  onToggleInteract,
  onToggleSeat,
}) => {
  const visible = useHudStore((s) => s.touchControlsVisible);
  const telemetryMode = useHudStore((s) => s.telemetry.mode);
  const isSeated = useHudStore((s) => Boolean(s.telemetry.isSeated));
  const nearbySeatLabel = useHudStore((s) => s.telemetry.nearbySeat?.label ?? null);
  const nearbyInteractableLabel = useHudStore((s) => s.telemetry.nearbyInteractable?.label ?? null);
  const nearbyVehicleName = useHudStore((s) => s.telemetry.nearbyVehicle?.name ?? null);
  const mobileUi = useHudStore((s) => s.mobileUi);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const isOnFoot = telemetryMode === 'on-foot';
  const isDriving = telemetryMode === 'driving';
  const usePedalDriving = isDriving && !inTunnel && mobileUi.drivingMode === 'pedals';
  const hapticsEnabled = mobileUi.hapticsEnabled;

  // Dynamic floating joystick state
  const stickZoneRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const stickOrigin = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [stickAnchor, setStickAnchor] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rimSprinting, setRimSprinting] = useState(false);
  const [autoRunArmed, setAutoRunArmed] = useState(false);
  const [autoRunLocked, setAutoRunLocked] = useState(false);
  const autoRunLockedRef = useRef(false);

  // Slide-across driving steering pad state
  const steerPadRef = useRef<HTMLDivElement | null>(null);
  const steerPointerId = useRef<number | null>(null);
  const pedalStateRef = useRef<{ steer: number; gas: boolean; reverse: boolean }>({
    steer: 0,
    gas: false,
    reverse: false,
  });
  const [steerVisual, setSteerVisual] = useState<number>(0);
  const [gasPressed, setGasPressed] = useState(false);
  const [reversePressed, setReversePressed] = useState(false);

  // Pressed visual states for right-hand buttons
  const [pressedActions, setPressedActions] = useState<Record<string, boolean>>({});

  const emitDrivePedals = useCallback(() => {
    const p = pedalStateRef.current;
    // Both pedals held simultaneously = emergency foot brake; otherwise Gas=+1, Reverse=-1 (auto-brakes while moving forward, then smoothly reverses!)
    const bothHeld = p.gas && p.reverse;
    const throttle = bothHeld ? 0 : p.gas ? 1 : p.reverse ? -1 : 0;
    const brake = bothHeld;
    onDrivePedalsChange?.(p.steer, throttle, brake);
  }, [onDrivePedalsChange]);

  const resetAllControls = useCallback(() => {
    stickPointerId.current = null;
    steerPointerId.current = null;
    autoRunLockedRef.current = false;
    setStickActive(false);
    setStickAnchor(null);
    setKnobOffset({ x: 0, y: 0 });
    setRimSprinting(false);
    setAutoRunArmed(false);
    setAutoRunLocked(false);
    pedalStateRef.current = { steer: 0, gas: false, reverse: false };
    setSteerVisual(0);
    setGasPressed(false);
    setReversePressed(false);
    setPressedActions({});
    onStickChange(0, 0);
    onDrivePedalsChange?.(0, 0, false);
    onActionChange('boost', false);
    onActionChange('handbrake', false);
    onActionChange('horn', false);
    onActionChange('brake', false);
  }, [onActionChange, onDrivePedalsChange, onStickChange]);

  // Reset cleanly on mode switches, tunnel entry, or visibility toggle
  useEffect(() => {
    resetAllControls();
  }, [telemetryMode, mobileUi.drivingMode, inTunnel, visible, resetAllControls]);

  useEffect(() => {
    return () => {
      onStickChange(0, 0);
      onDrivePedalsChange?.(0, 0, false);
      onActionChange('boost', false);
      onActionChange('handbrake', false);
      onActionChange('horn', false);
      onActionChange('brake', false);
    };
  }, [onActionChange, onDrivePedalsChange, onStickChange]);

  if (!visible) return null;

  const maxRadius = mobileUi.isPortrait ? 44 : 46;
  const autoRunLockOffsetY = -(maxRadius + 38);

  // -------------------------------------------------------------------------
  // Left-Half Dynamic Floating Joystick Handlers
  // -------------------------------------------------------------------------
  const updateDynamicStick = (clientX: number, clientY: number) => {
    const zone = stickZoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();

    let ox = stickOrigin.current.x;
    let oy = stickOrigin.current.y;
    let dx = clientX - ox;
    let dy = clientY - oy;
    const dist = Math.hypot(dx, dy);

    // Gentle follow-mode when thumb drags past 1.22x outer rim (keeps direction reversals snappy)
    const followThreshold = maxRadius * 1.22;
    if (dist > followThreshold && !(isOnFoot && dy < -maxRadius * 1.15 && Math.abs(dx) < 34)) {
      const pull = dist - followThreshold;
      const nx = dx / dist;
      const ny = dy / dist;
      ox = clamp(ox + nx * pull * 0.45, rect.left + maxRadius + 10, rect.right - maxRadius - 10);
      oy = clamp(oy + ny * pull * 0.45, rect.top + maxRadius + 10, rect.bottom - maxRadius - 10);
      stickOrigin.current = { x: ox, y: oy };
      setStickAnchor({ x: ox - rect.left, y: oy - rect.top });
      dx = clientX - ox;
      dy = clientY - oy;
    }

    // Check drag-up Auto-Run lock zone (On-Foot only)
    const armed =
      isOnFoot &&
      !inTunnel &&
      dy <= autoRunLockOffsetY + 14 &&
      Math.abs(dx) <= 34;
    if (armed !== autoRunArmed) {
      setAutoRunArmed(armed);
      if (armed) hapticPulse(hapticsEnabled, 10);
    }

    const clampedDist = Math.hypot(dx, dy);
    let kx = dx;
    let ky = dy;
    if (clampedDist > maxRadius) {
      kx = (dx / clampedDist) * maxRadius;
      ky = (dy / clampedDist) * maxRadius;
    }

    const normX = kx / maxRadius;
    const normY = -ky / maxRadius;
    const mag = Math.hypot(normX, normY);

    setKnobOffset({ x: kx, y: ky });
    setRimSprinting(isOnFoot && !inTunnel && mag >= 0.92);
    onStickChange(normX, normY);
  };

  const handleStickZoneDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== null) return;
    e.preventDefault();
    e.stopPropagation();

    const zone = stickZoneRef.current;
    if (!zone) return;
    const rect = zone.getBoundingClientRect();

    // Cancel existing auto-run lock on fresh left-zone touch
    if (autoRunLockedRef.current) {
      autoRunLockedRef.current = false;
      setAutoRunLocked(false);
    }

    const ox = clamp(e.clientX, rect.left + maxRadius + 10, rect.right - maxRadius - 10);
    const oy = clamp(e.clientY, rect.top + maxRadius + 10, rect.bottom - maxRadius - 10);

    stickPointerId.current = e.pointerId;
    stickOrigin.current = { x: ox, y: oy };
    e.currentTarget.setPointerCapture(e.pointerId);

    setStickActive(true);
    setStickAnchor({ x: ox - rect.left, y: oy - rect.top });
    setKnobOffset({ x: 0, y: 0 });
    setRimSprinting(false);
    setAutoRunArmed(false);
    onStickChange(0, 0);
  };

  const handleStickZoneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateDynamicStick(e.clientX, e.clientY);
  };

  const handleStickZoneUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    stickPointerId.current = null;

    if (autoRunArmed && isOnFoot && !inTunnel) {
      autoRunLockedRef.current = true;
      setAutoRunLocked(true);
      setAutoRunArmed(false);
      setStickActive(false);
      setStickAnchor(null);
      setKnobOffset({ x: 0, y: 0 });
      setRimSprinting(true);
      onStickChange(0, 0.96);
      hapticPulse(hapticsEnabled, 14);
      return;
    }

    setStickActive(false);
    setStickAnchor(null);
    setKnobOffset({ x: 0, y: 0 });
    setRimSprinting(false);
    setAutoRunArmed(false);
    onStickChange(0, 0);
  };

  const cancelAutoRun = () => {
    autoRunLockedRef.current = false;
    setAutoRunLocked(false);
    setRimSprinting(false);
    onStickChange(0, 0);
  };

  // -------------------------------------------------------------------------
  // Left-Hand Slide-Across Split Steering Pad (Driving Pedals Mode)
  // -------------------------------------------------------------------------
  const updateSteerFromClientX = (clientX: number) => {
    const el = steerPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1; // -1..+1
    let steerVal = 0;
    if (rel < -0.06) {
      // Smooth full lock once inside left half, with slight progressive ramp near center
      steerVal = -clamp((-rel - 0.06) / 0.34, 0.38, 1);
    } else if (rel > 0.06) {
      steerVal = clamp((rel - 0.06) / 0.34, 0.38, 1);
    }
    pedalStateRef.current.steer = steerVal;
    setSteerVisual(steerVal);
    emitDrivePedals();
  };

  const handleSteerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerId.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    steerPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    hapticPulse(hapticsEnabled, 6);
    updateSteerFromClientX(e.clientX);
  };

  const handleSteerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateSteerFromClientX(e.clientX);
  };

  const handleSteerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (steerPointerId.current !== e.pointerId) return;
    steerPointerId.current = null;
    pedalStateRef.current.steer = 0;
    setSteerVisual(0);
    emitDrivePedals();
  };

  // -------------------------------------------------------------------------
  // Captured Action Button Binder (Zero slip-off dropped inputs!)
  // -------------------------------------------------------------------------
  const bindCapturedAction = (action: 'boost' | 'handbrake' | 'horn' | 'brake', pulseMs = 8) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      setPressedActions((prev) => ({ ...prev, [action]: true }));
      hapticPulse(hapticsEnabled, pulseMs);
      onActionChange(action, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setPressedActions((prev) => ({ ...prev, [action]: false }));
      onActionChange(action, false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      setPressedActions((prev) => ({ ...prev, [action]: false }));
      onActionChange(action, false);
    },
  });

  const bindPedal = (kind: 'gas' | 'reverse') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      hapticPulse(hapticsEnabled, 7);
      if (kind === 'gas') {
        pedalStateRef.current.gas = true;
        setGasPressed(true);
      } else {
        pedalStateRef.current.reverse = true;
        setReversePressed(true);
      }
      emitDrivePedals();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (kind === 'gas') {
        pedalStateRef.current.gas = false;
        setGasPressed(false);
      } else {
        pedalStateRef.current.reverse = false;
        setReversePressed(false);
      }
      emitDrivePedals();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (kind === 'gas') {
        pedalStateRef.current.gas = false;
        setGasPressed(false);
      } else {
        pedalStateRef.current.reverse = false;
        setReversePressed(false);
      }
      emitDrivePedals();
    },
  });

  // Direction indicator angle for floating joystick glow arc
  const knobMag = Math.hypot(knobOffset.x, knobOffset.y);
  const dirAngleDeg =
    knobMag > 6 ? (Math.atan2(knobOffset.y, knobOffset.x) * 180) / Math.PI + 90 : null;

  // Context action label (On-Foot)
  const showSeatPill =
    isOnFoot && !inTunnel && (isSeated || Boolean(nearbySeatLabel));
  const showContextInteract =
    isOnFoot && !inTunnel && (Boolean(nearbyInteractableLabel) || Boolean(nearbyVehicleName));

  const bottomSafe = 'max(14px, var(--sab))';
  const leftSafe = 'max(14px, var(--sal))';
  const rightSafe = 'max(14px, var(--sar))';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none">
      {/* =================================================================== */}
      {/* LEFT HAND: Slide-Across Steering Pads (Pedals Driving) OR Dynamic Floating Joystick */}
      {/* =================================================================== */}
      {usePedalDriving ? (
        <div
          ref={steerPadRef}
          onPointerDown={handleSteerDown}
          onPointerMove={handleSteerMove}
          onPointerUp={handleSteerUp}
          onPointerCancel={handleSteerUp}
          className="pointer-events-auto fixed flex touch-none items-center gap-2.5 rounded-3xl p-1"
          style={{
            left: leftSafe,
            bottom: bottomSafe,
          }}
        >
          {/* Left Turn Pad */}
          <div
            className={[
              'flex h-16 w-19 items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75 sm:h-17 sm:w-21',
              steerVisual < -0.1
                ? 'scale-95 border-teal-200 bg-teal-500/80 text-white shadow-[0_0_20px_rgba(20,184,166,0.55)]'
                : 'border-white/30 bg-slate-950/38 text-white/90 shadow-lg',
            ].join(' ')}
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
              <path d="M15.5 5.5 8.5 12l7 6.5V5.5z" />
            </svg>
          </div>

          {/* Right Turn Pad */}
          <div
            className={[
              'flex h-16 w-19 items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75 sm:h-17 sm:w-21',
              steerVisual > 0.1
                ? 'scale-95 border-teal-200 bg-teal-500/80 text-white shadow-[0_0_20px_rgba(20,184,166,0.55)]'
                : 'border-white/30 bg-slate-950/38 text-white/90 shadow-lg',
            ].join(' ')}
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
              <path d="M8.5 5.5 15.5 12l-7 6.5V5.5z" />
            </svg>
          </div>
        </div>
      ) : (
        <div
          ref={stickZoneRef}
          onPointerDown={handleStickZoneDown}
          onPointerMove={handleStickZoneMove}
          onPointerUp={handleStickZoneUp}
          onPointerCancel={handleStickZoneUp}
          className="pointer-events-auto fixed bottom-0 left-0 h-[58%] w-[44%] touch-none"
          style={{
            paddingLeft: leftSafe,
            paddingBottom: bottomSafe,
          }}
        >
          {/* Floating Joystick Ring (snaps to finger touch down, rests subtly in bottom-left when idle) */}
          <div
            className={[
              'pointer-events-none absolute flex h-28 w-28 items-center justify-center rounded-full border-2 backdrop-blur-sm transition-opacity duration-150',
              stickActive
                ? rimSprinting
                  ? 'border-emerald-300/90 bg-slate-950/42 opacity-100 shadow-[0_0_22px_rgba(52,211,153,0.45)]'
                  : 'border-white/55 bg-slate-950/36 opacity-100 shadow-xl'
                : 'border-white/25 bg-slate-950/24 opacity-60',
            ].join(' ')}
            style={
              stickAnchor
                ? {
                    left: `${stickAnchor.x - 56}px`,
                    top: `${stickAnchor.y - 56}px`,
                  }
                : {
                    left: 'max(18px, var(--sal))',
                    bottom: 'max(16px, var(--sab))',
                  }
            }
          >
            {/* Inner guide ring */}
            <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-white/22" />

            {/* Direction glow indicator wedge */}
            {dirAngleDeg !== null && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ transform: `rotate(${dirAngleDeg}deg)` }}
              >
                <div
                  className={`mx-auto -mt-1 h-2.5 w-8 rounded-full blur-[1px] ${
                    rimSprinting ? 'bg-emerald-300' : 'bg-teal-300/90'
                  }`}
                />
              </div>
            )}

            {/* Drag-Up Auto-Run Lock Target (On-Foot only, appears while pushing forward) */}
            {stickActive && isOnFoot && !inTunnel && knobOffset.y < -18 && (
              <div
                className={[
                  'pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-black transition-all',
                  autoRunArmed
                    ? 'scale-110 border-emerald-200 bg-emerald-500 text-white shadow-[0_0_16px_rgba(16,185,129,0.75)]'
                    : 'border-white/35 bg-slate-950/60 text-white/85',
                ].join(' ')}
                style={{ top: `${autoRunLockOffsetY - 10}px` }}
              >
                <span>🔒</span>
                <span>{autoRunArmed ? '松手锁定奔跑' : '上滑锁定'}</span>
              </div>
            )}

            {/* Thumb Knob */}
            <div
              className={[
                'pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border-2 text-[10px] font-black shadow-lg transition-colors',
                rimSprinting
                  ? 'border-emerald-100 bg-emerald-500/92 text-white'
                  : stickActive
                    ? 'border-teal-100 bg-teal-500/88 text-white'
                    : 'border-white/45 bg-white/30 text-white',
              ].join(' ')}
              style={{
                transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              }}
            >
              {inTunnel ? '微调' : rimSprinting ? '疾跑' : isOnFoot ? '移动' : '驾驶'}
            </div>
          </div>

          {/* Active Auto-Run Cancel Pill */}
          {autoRunLocked && isOnFoot && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                cancelAutoRun();
              }}
              className="pointer-events-auto absolute flex items-center gap-1.5 rounded-full border border-emerald-300/70 bg-emerald-600/90 px-3 py-1.5 text-[11px] font-black text-white shadow-lg backdrop-blur-md active:scale-95"
              style={{
                left: 'max(18px, var(--sal))',
                bottom: 'calc(max(16px, var(--sab)) + 124px)',
              }}
            >
              <span>🔒 自动奔跑中</span>
              <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[9px]">轻触取消</span>
            </button>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* RIGHT HAND: Context Action Capsules + Ergonomic Thumb Arc / Pedals  */}
      {/* =================================================================== */}

      {/* ON-FOOT RIGHT THUMB ARC */}
      {isOnFoot && !inTunnel && (
        <div
          className="pointer-events-none fixed flex flex-col items-end gap-2.5"
          style={{
            right: rightSafe,
            bottom: bottomSafe,
          }}
        >
          {/* Context Interactive Pills (Clean, Zero PC Key Letters, Never Overlaps Controls) */}
          {(showSeatPill || showContextInteract) && (
            <div className="pointer-events-auto flex flex-col items-end gap-1.5 pb-1">
              {showSeatPill && (
                <button
                  type="button"
                  id="guanglv-seat-prompt"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    hapticPulse(hapticsEnabled, 8);
                    onToggleSeat?.();
                  }}
                  className="flex touch-none items-center gap-1.5 rounded-full border border-teal-300/60 bg-[#0d272c]/86 px-3.5 py-2 text-xs font-black text-white shadow-lg backdrop-blur-md active:scale-95"
                >
                  <span>🪑</span>
                  <span>
                    {isSeated
                      ? '起身'
                      : `坐下 · ${nearbySeatLabel ?? '长椅'}`}
                  </span>
                </button>
              )}

              {showContextInteract && nearbyInteractableLabel && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    hapticPulse(hapticsEnabled, 10);
                    onToggleInteract();
                  }}
                  className="flex touch-none items-center gap-1.5 rounded-full border-2 border-amber-200 bg-gradient-to-r from-amber-400 to-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.45)] active:scale-95"
                >
                  <span>✨</span>
                  <span className="max-w-[170px] truncate">{nearbyInteractableLabel}</span>
                </button>
              )}

              {showContextInteract && !nearbyInteractableLabel && nearbyVehicleName && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    hapticPulse(hapticsEnabled, 10);
                    onToggleInteract();
                  }}
                  className="flex touch-none items-center gap-1.5 rounded-full border-2 border-teal-200 bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 text-xs font-black text-white shadow-[0_8px_24px_rgba(13,148,136,0.45)] active:scale-95"
                >
                  <span>🚗</span>
                  <span>上车 · {nearbyVehicleName}</span>
                </button>
              )}
            </div>
          )}

          {/* Thumb-Arc Row: Secondary Sprint Button + Primary Large Jump Button */}
          <div className="pointer-events-auto flex items-end gap-3">
            <button
              type="button"
              {...bindCapturedAction('boost', 7)}
              className={[
                'mb-1 flex h-13 w-13 touch-none flex-col items-center justify-center rounded-full border-2 text-[11px] font-black backdrop-blur-md transition-transform duration-75',
                pressedActions.boost || rimSprinting
                  ? 'scale-92 border-emerald-200 bg-emerald-500/90 text-white shadow-[0_0_18px_rgba(16,185,129,0.6)]'
                  : 'border-white/35 bg-slate-950/38 text-white shadow-lg',
              ].join(' ')}
            >
              <span className="text-sm leading-none">⚡</span>
              <span className="mt-0.5 text-[10px] leading-none">疾跑</span>
            </button>

            <button
              type="button"
              {...bindCapturedAction('handbrake', 9)}
              className={[
                'flex h-17 w-17 touch-none flex-col items-center justify-center rounded-full border-2 text-xs font-black backdrop-blur-md transition-transform duration-75',
                pressedActions.handbrake
                  ? 'scale-92 border-sky-200 bg-sky-500/90 text-white shadow-[0_0_22px_rgba(14,165,233,0.65)]'
                  : 'border-white/45 bg-teal-600/72 text-white shadow-xl',
              ].join(' ')}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5" />
                <path d="M5 12l7-7 7 7" />
              </svg>
              <span className="text-[10px] leading-none">跳跃</span>
            </button>
          </div>
        </div>
      )}

      {/* DRIVING RIGHT HAND: PEDALS MODE (Default AAA Layout) */}
      {usePedalDriving && (
        <div
          className="pointer-events-none fixed flex flex-col items-end gap-2.5"
          style={{
            right: rightSafe,
            bottom: bottomSafe,
          }}
        >
          {/* Upper Utility Row: Exit Vehicle & Horn (kept safely clear of Gas/Drift!) */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              {...bindCapturedAction('horn', 6)}
              className={[
                'flex h-10 w-10 touch-none items-center justify-center rounded-full border text-sm backdrop-blur-md transition-transform duration-75',
                pressedActions.horn
                  ? 'scale-92 border-amber-200 bg-amber-400 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
                  : 'border-white/30 bg-slate-950/40 text-white shadow',
              ].join(' ')}
              aria-label="鸣笛"
            >
              📣
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                hapticPulse(hapticsEnabled, 10);
                onToggleInteract();
              }}
              className="flex h-10 touch-none items-center gap-1 rounded-full border border-white/35 bg-slate-950/48 px-3 text-[11px] font-black text-white shadow backdrop-blur-md active:scale-95"
            >
              <span>🚪</span>
              <span>下车</span>
            </button>
          </div>

          {/* Middle Action Arc: Drift (Handbrake) & Nitro (Boost) */}
          <div className="pointer-events-auto flex items-center gap-2.5 pr-0.5">
            <button
              type="button"
              {...bindCapturedAction('handbrake', 10)}
              className={[
                'flex h-13 w-13 touch-none flex-col items-center justify-center rounded-full border-2 text-[10px] font-black backdrop-blur-md transition-transform duration-75',
                pressedActions.handbrake
                  ? 'scale-92 border-orange-200 bg-orange-500/92 text-white shadow-[0_0_20px_rgba(249,115,22,0.7)]'
                  : 'border-orange-300/55 bg-orange-600/42 text-white shadow-lg',
              ].join(' ')}
            >
              <span className="text-sm leading-none">🔥</span>
              <span className="mt-0.5 leading-none">漂移</span>
            </button>

            <button
              type="button"
              {...bindCapturedAction('boost', 10)}
              className={[
                'flex h-13 w-13 touch-none flex-col items-center justify-center rounded-full border-2 text-[10px] font-black backdrop-blur-md transition-transform duration-75',
                pressedActions.boost
                  ? 'scale-92 border-amber-100 bg-amber-400/95 text-slate-950 shadow-[0_0_22px_rgba(251,191,36,0.75)]'
                  : 'border-amber-300/60 bg-amber-500/42 text-white shadow-lg',
              ].join(' ')}
            >
              <span className="text-sm leading-none">⚡</span>
              <span className="mt-0.5 leading-none">氮气</span>
            </button>
          </div>

          {/* Bottom Pedals Row: Brake/Reverse + Tall Gas Pedal */}
          <div className="pointer-events-auto flex items-end gap-2.5">
            <button
              type="button"
              {...bindPedal('reverse')}
              className={[
                'flex h-16 w-15 touch-none flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75',
                reversePressed
                  ? 'scale-94 border-rose-200 bg-rose-500/90 text-white shadow-[0_0_20px_rgba(244,63,94,0.65)]'
                  : 'border-rose-300/50 bg-slate-950/42 text-white shadow-lg',
              ].join(' ')}
            >
              <span className="text-[11px] font-black leading-none">刹 / 倒</span>
              <span className="mt-1 font-mono text-[9px] font-bold text-rose-200/90">BRAKE</span>
            </button>

            <button
              type="button"
              {...bindPedal('gas')}
              className={[
                'flex h-21 w-16 touch-none flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75',
                gasPressed
                  ? 'scale-94 border-emerald-200 bg-emerald-500/92 text-white shadow-[0_0_24px_rgba(16,185,129,0.7)]'
                  : 'border-emerald-300/60 bg-emerald-600/55 text-white shadow-xl',
              ].join(' ')}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5" />
                <path d="M5 12l7-7 7 7" />
              </svg>
              <span className="mt-0.5 text-xs font-black leading-none">油门</span>
              <span className="mt-0.5 font-mono text-[8.5px] font-bold text-emerald-100/90">GAS</span>
            </button>
          </div>
        </div>
      )}

      {/* DRIVING RIGHT HAND: CLASSIC JOYSTICK MODE (Alternative Setting) */}
      {isDriving && !inTunnel && !usePedalDriving && (
        <div
          className="pointer-events-none fixed flex flex-col items-end gap-2.5"
          style={{
            right: rightSafe,
            bottom: bottomSafe,
          }}
        >
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              {...bindCapturedAction('horn', 6)}
              className="flex h-10 w-10 touch-none items-center justify-center rounded-full border border-white/30 bg-slate-950/42 text-sm text-white shadow backdrop-blur-md active:scale-92"
              aria-label="鸣笛"
            >
              📣
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                hapticPulse(hapticsEnabled, 10);
                onToggleInteract();
              }}
              className="flex h-10 touch-none items-center gap-1 rounded-full border border-white/35 bg-slate-950/48 px-3 text-[11px] font-black text-white shadow backdrop-blur-md active:scale-95"
            >
              <span>🚪</span>
              <span>下车</span>
            </button>
          </div>

          <div className="pointer-events-auto flex items-end gap-2.5">
            <button
              type="button"
              {...bindCapturedAction('handbrake', 9)}
              className={[
                'flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 text-[10px] font-black backdrop-blur-md transition-transform duration-75',
                pressedActions.handbrake
                  ? 'scale-92 border-orange-200 bg-orange-500/92 text-white'
                  : 'border-orange-300/55 bg-orange-600/45 text-white shadow-lg',
              ].join(' ')}
            >
              <span className="text-sm leading-none">🔥</span>
              <span className="mt-0.5 leading-none">漂移/刹</span>
            </button>

            <button
              type="button"
              {...bindCapturedAction('boost', 9)}
              className={[
                'flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-2 text-[11px] font-black backdrop-blur-md transition-transform duration-75',
                pressedActions.boost
                  ? 'scale-92 border-amber-100 bg-amber-400/95 text-slate-950'
                  : 'border-amber-300/65 bg-amber-500/55 text-white shadow-xl',
              ].join(' ')}
            >
              <span className="text-sm leading-none">⚡</span>
              <span className="mt-0.5 leading-none">氮气</span>
            </button>
          </div>
        </div>
      )}

      {/* TUNNEL CRUISE RIGHT HAND: Horn only */}
      {inTunnel && (
        <div
          className="pointer-events-auto fixed"
          style={{
            right: rightSafe,
            bottom: bottomSafe,
          }}
        >
          <button
            type="button"
            {...bindCapturedAction('horn', 7)}
            className="flex h-13 w-13 touch-none flex-col items-center justify-center rounded-full border-2 border-amber-200/70 bg-amber-500/75 text-xs font-black text-slate-950 shadow-lg backdrop-blur-md active:scale-92"
          >
            <span>📣</span>
            <span className="text-[9px]">鸣笛</span>
          </button>
        </div>
      )}
    </div>
  );
};
