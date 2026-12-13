import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getVehicleDescriptor } from '@guanglv/shared-protocol';
import { useHudStore } from '../store';

export interface VirtualJoystickProps {
  onStickChange: (x: number, y: number) => void;
  onDrivePedalsChange?: (steer: number, throttle: number, brake: boolean) => void;
  onActionChange: (action: 'boost' | 'handbrake' | 'horn' | 'brake', pressed: boolean) => void;
  onToggleInteract: () => void;
  onToggleSeat?: () => void;
  onReset: () => void;
}

const CRUISE_THROTTLE = 0.88;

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

function safeSetPointerCapture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture?.(pointerId);
  } catch {
    // Guard against WebView / rapid multi-touch / synthetic pointer events
  }
}

/**
 * AAA Mobile Dual-Hand Ergonomic Controls:
 * - On-Foot: Left-half Dynamic Floating Joystick (analog walk->jog->rim auto-sprint + drag-up Auto-Run lock)
 *   + Right Thumb-Arc Jump / Sprint / Context Interact & Seat pills (zero PC key leaks!).
 * - Driving Utility Dock (all 3 driving modes): Exit & Horn separated to right-edge mid-upper zone
 *   (>= 80px clear of bottom thumb-arc to prevent mis-taps).
 * - Driving Mode 1 (Default 'arcade' - 极简双键):
 *   Left Slide-Across Split Steering Pads + Right 2-Button Thumb Arc:
 *   [Drift/Brake-Reverse] + [Launch/Auto-Cruise/Nitro].
 *   Tap Launch to cruise smoothly (starts parked in P gear so open-world sightseeing never runs away);
 *   hold for Nitro; tap/hold Drift while turning to slide without losing momentum; straight hold brakes & reverses.
 * - Driving Mode 2 ('pedals' - 三键踏板):
 *   Left Steering Pads + Right 3-Button Arc: [Drift/Brake-Reverse] + [Gas (drag-up Auto-Cruise)] + [Nitro (auto full-throttle)].
 * - Driving Mode 3 ('joystick' - 经典摇杆):
 *   Left Dynamic Floating Joystick (with drag-up Auto-Cruise) + Right 2-Button Arc: [Drift/Brake-Reverse] + [Nitro].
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
  const activeVehicleKind = useHudStore((s) => s.telemetry.activeVehicleKind);
  const speedKmh = useHudStore((s) => s.telemetry.speedKmh);
  const isDrifting = useHudStore((s) => Boolean(s.telemetry.isDrifting));
  const isSeated = useHudStore((s) => Boolean(s.telemetry.isSeated));
  const nearbySeatLabel = useHudStore((s) => s.telemetry.nearbySeat?.label ?? null);
  const nearbyInteractableLabel = useHudStore((s) => s.telemetry.nearbyInteractable?.label ?? null);
  const nearbyVehicleName = useHudStore((s) => s.telemetry.nearbyVehicle?.name ?? null);
  const mobileUi = useHudStore((s) => s.mobileUi);
  const setMobileAutoCruiseActive = useHudStore((s) => s.setMobileAutoCruiseActive);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const isOnFoot = telemetryMode === 'on-foot';
  const isDriving = telemetryMode === 'driving';
  const useArcadeDriving = isDriving && !inTunnel && mobileUi.drivingMode === 'arcade';
  const usePedalDriving = isDriving && !inTunnel && mobileUi.drivingMode === 'pedals';
  const useJoystickDriving = isDriving && !inTunnel && mobileUi.drivingMode === 'joystick';
  const useSplitSteerPads = useArcadeDriving || usePedalDriving;
  const hapticsEnabled = mobileUi.hapticsEnabled;

  const vehicleDriftCapable = activeVehicleKind
    ? getVehicleDescriptor(activeVehicleKind).capabilities.driftCapable
    : false;

  // Fresh refs for pointer callbacks & timers
  const speedKmhRef = useRef(speedKmh);
  speedKmhRef.current = speedKmh;
  const isDriftingRef = useRef(isDrifting);
  isDriftingRef.current = isDrifting;
  const driftCapableRef = useRef(vehicleDriftCapable);
  driftCapableRef.current = vehicleDriftCapable;

  // Dynamic floating joystick state (On-Foot & Classic Joystick Driving)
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

  // Slide-across driving steering pad & cruise/pedal state
  const steerPadRef = useRef<HTMLDivElement | null>(null);
  const steerPointerId = useRef<number | null>(null);
  const pedalStateRef = useRef<{
    steer: number;
    gas: boolean;
    cruise: boolean;
    brake: boolean;
  }>({
    steer: 0,
    gas: false,
    cruise: false,
    brake: false,
  });
  const [steerVisual, setSteerVisual] = useState<number>(0);
  const [gasPressed, setGasPressed] = useState(false);
  const [gasCruiseArmed, setGasCruiseArmed] = useState(false);
  const gasStartYRef = useRef<number | null>(null);
  const gasPointerIdRef = useRef<number | null>(null);

  // Shared Auto-Cruise state (used in Arcade mode, Pedals drag-up lock, & Joystick drag-up lock)
  const [cruiseActive, setCruiseActive] = useState(false);
  const cruiseActiveRef = useRef(false);

  // Arcade primary button & smart drift/brake timers
  const arcadePrimaryPointerIdRef = useRef<number | null>(null);
  const arcadeBoostTimerRef = useRef<number | null>(null);
  const arcadeBoostFiredRef = useRef(false);
  const [arcadePrimaryPressed, setArcadePrimaryPressed] = useState(false);

  const driftBrakePointerIdRef = useRef<number | null>(null);
  const driftBrakeHeldRef = useRef(false);
  const driftedDuringHoldRef = useRef(false);
  const brakeCancelCruiseTimerRef = useRef<number | null>(null);

  // Pressed visual states for action buttons
  const [pressedActions, setPressedActions] = useState<Record<string, boolean>>({});

  const clearDrivingTimers = useCallback(() => {
    if (arcadeBoostTimerRef.current !== null) {
      window.clearTimeout(arcadeBoostTimerRef.current);
      arcadeBoostTimerRef.current = null;
    }
    if (brakeCancelCruiseTimerRef.current !== null) {
      window.clearTimeout(brakeCancelCruiseTimerRef.current);
      brakeCancelCruiseTimerRef.current = null;
    }
  }, []);

  const emitDrivePedals = useCallback(() => {
    const p = pedalStateRef.current;
    const throttle = p.gas ? 1 : p.cruise ? CRUISE_THROTTLE : 0;
    onDrivePedalsChange?.(p.steer, throttle, p.brake);
  }, [onDrivePedalsChange]);

  const setCruise = useCallback(
    (active: boolean) => {
      cruiseActiveRef.current = active;
      setCruiseActive(active);
      setMobileAutoCruiseActive(active);
      pedalStateRef.current.cruise = active;
      if (useSplitSteerPads) {
        emitDrivePedals();
      } else if (useJoystickDriving) {
        autoRunLockedRef.current = active;
        setAutoRunLocked(active);
        onStickChange(0, active ? CRUISE_THROTTLE : 0);
      }
    },
    [emitDrivePedals, onStickChange, setMobileAutoCruiseActive, useJoystickDriving, useSplitSteerPads]
  );

  const resetAllControls = useCallback(() => {
    clearDrivingTimers();
    stickPointerId.current = null;
    steerPointerId.current = null;
    gasPointerIdRef.current = null;
    gasStartYRef.current = null;
    arcadePrimaryPointerIdRef.current = null;
    arcadeBoostFiredRef.current = false;
    driftBrakePointerIdRef.current = null;
    driftBrakeHeldRef.current = false;
    driftedDuringHoldRef.current = false;
    autoRunLockedRef.current = false;
    cruiseActiveRef.current = false;

    setStickActive(false);
    setStickAnchor(null);
    setKnobOffset({ x: 0, y: 0 });
    setRimSprinting(false);
    setAutoRunArmed(false);
    setAutoRunLocked(false);
    setCruiseActive(false);
    setMobileAutoCruiseActive(false);

    pedalStateRef.current = { steer: 0, gas: false, cruise: false, brake: false };
    setSteerVisual(0);
    setGasPressed(false);
    setGasCruiseArmed(false);
    setArcadePrimaryPressed(false);
    setPressedActions({});

    onStickChange(0, 0);
    onDrivePedalsChange?.(0, 0, false);
    onActionChange('boost', false);
    onActionChange('handbrake', false);
    onActionChange('horn', false);
    onActionChange('brake', false);
  }, [
    clearDrivingTimers,
    onActionChange,
    onDrivePedalsChange,
    onStickChange,
    setMobileAutoCruiseActive,
  ]);

  // Reset cleanly on mode switches, vehicle changes, tunnel entry, or visibility toggle
  useEffect(() => {
    resetAllControls();
  }, [telemetryMode, activeVehicleKind, mobileUi.drivingMode, inTunnel, visible, resetAllControls]);

  useEffect(() => {
    return () => {
      clearDrivingTimers();
      setMobileAutoCruiseActive(false);
      onStickChange(0, 0);
      onDrivePedalsChange?.(0, 0, false);
      onActionChange('boost', false);
      onActionChange('handbrake', false);
      onActionChange('horn', false);
      onActionChange('brake', false);
    };
  }, [
    clearDrivingTimers,
    onActionChange,
    onDrivePedalsChange,
    onStickChange,
    setMobileAutoCruiseActive,
  ]);

  // Keep smart Drift/Brake aware of live drift entry & low-speed stop
  useEffect(() => {
    if (!driftBrakeHeldRef.current) return;
    if (isDrifting) {
      driftedDuringHoldRef.current = true;
      if (brakeCancelCruiseTimerRef.current !== null) {
        window.clearTimeout(brakeCancelCruiseTimerRef.current);
        brakeCancelCruiseTimerRef.current = null;
      }
      return;
    }
    // If the player kept holding Drift/Brake down to near-stop, release cruise so car parks cleanly (or reverses)
    if (cruiseActiveRef.current && speedKmh < 10) {
      setCruise(false);
    }
  }, [isDrifting, speedKmh, setCruise]);

  if (!visible) return null;

  const maxRadius = mobileUi.isPortrait ? 44 : 46;
  const autoRunLockOffsetY = -(maxRadius + 38);

  // -------------------------------------------------------------------------
  // Left-Half Dynamic Floating Joystick Handlers (On-Foot & Classic Joystick Driving)
  // -------------------------------------------------------------------------
  const canDragLockStick = (isOnFoot || useJoystickDriving) && !inTunnel;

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
    if (dist > followThreshold && !(canDragLockStick && dy < -maxRadius * 1.15 && Math.abs(dx) < 34)) {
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

    // Check drag-up Auto-Run (On-Foot) / Auto-Cruise (Joystick Driving) lock zone
    const armed =
      canDragLockStick && dy <= autoRunLockOffsetY + 14 && Math.abs(dx) <= 34;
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

    // Cancel existing auto-run / auto-cruise lock on fresh left-zone touch
    if (autoRunLockedRef.current) {
      autoRunLockedRef.current = false;
      setAutoRunLocked(false);
      if (useJoystickDriving) {
        cruiseActiveRef.current = false;
        setCruiseActive(false);
        setMobileAutoCruiseActive(false);
      }
    }

    const ox = clamp(e.clientX, rect.left + maxRadius + 10, rect.right - maxRadius - 10);
    const oy = clamp(e.clientY, rect.top + maxRadius + 10, rect.bottom - maxRadius - 10);

    stickPointerId.current = e.pointerId;
    stickOrigin.current = { x: ox, y: oy };
    safeSetPointerCapture(e.currentTarget, e.pointerId);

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

    if (autoRunArmed && canDragLockStick) {
      autoRunLockedRef.current = true;
      setAutoRunLocked(true);
      setAutoRunArmed(false);
      setStickActive(false);
      setStickAnchor(null);
      setKnobOffset({ x: 0, y: 0 });
      if (isOnFoot) {
        setRimSprinting(true);
        onStickChange(0, 0.96);
      } else if (useJoystickDriving) {
        cruiseActiveRef.current = true;
        setCruiseActive(true);
        setMobileAutoCruiseActive(true);
        onStickChange(0, CRUISE_THROTTLE);
      }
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
    if (useJoystickDriving) {
      cruiseActiveRef.current = false;
      setCruiseActive(false);
      setMobileAutoCruiseActive(false);
    }
    onStickChange(0, 0);
  };

  // -------------------------------------------------------------------------
  // Left-Hand Slide-Across Split Steering Pad (Arcade & Pedals Driving)
  // -------------------------------------------------------------------------
  const updateSteerFromClientX = (clientX: number) => {
    const el = steerPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rel = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1; // -1..+1
    let steerVal = 0;
    if (rel < -0.06) {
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
    safeSetPointerCapture(e.currentTarget, e.pointerId);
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
      safeSetPointerCapture(e.currentTarget, e.pointerId);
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

  // -------------------------------------------------------------------------
  // Smart Drift / Brake-Reverse Button (All 3 Driving Modes)
  // - High speed + steering on drift-capable car -> Drift (keeps Auto-Cruise alive!)
  // - Straight / low speed / non-drift car -> Smooth Brake (disengages Auto-Cruise -> parks in P -> hold for R!)
  // -------------------------------------------------------------------------
  const releaseSmartDriftBrake = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (driftBrakePointerIdRef.current !== null && driftBrakePointerIdRef.current !== e.pointerId) {
      return;
    }
    driftBrakePointerIdRef.current = null;
    driftBrakeHeldRef.current = false;
    driftedDuringHoldRef.current = false;
    if (brakeCancelCruiseTimerRef.current !== null) {
      window.clearTimeout(brakeCancelCruiseTimerRef.current);
      brakeCancelCruiseTimerRef.current = null;
    }
    setPressedActions((prev) => ({ ...prev, handbrake: false }));
    onActionChange('handbrake', false);
  };

  const bindSmartDriftBrake = () => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      driftBrakePointerIdRef.current = e.pointerId;
      driftBrakeHeldRef.current = true;
      driftedDuringHoldRef.current = isDriftingRef.current;
      safeSetPointerCapture(e.currentTarget, e.pointerId);

      setPressedActions((prev) => ({ ...prev, handbrake: true }));
      hapticPulse(hapticsEnabled, 10);
      onActionChange('handbrake', true);

      if (brakeCancelCruiseTimerRef.current !== null) {
        window.clearTimeout(brakeCancelCruiseTimerRef.current);
        brakeCancelCruiseTimerRef.current = null;
      }

      // Decide whether to cancel Auto-Cruise immediately (straight/slow/non-drift) or give 280ms drift grace
      if (cruiseActiveRef.current) {
        const fastEnoughToDrift = driftCapableRef.current && speedKmhRef.current >= 18;
        if (!fastEnoughToDrift) {
          setCruise(false);
        } else {
          brakeCancelCruiseTimerRef.current = window.setTimeout(() => {
            brakeCancelCruiseTimerRef.current = null;
            const steeringNow = Math.abs(pedalStateRef.current.steer) > 0.12;
            if (
              driftBrakeHeldRef.current &&
              !driftedDuringHoldRef.current &&
              !isDriftingRef.current &&
              !steeringNow
            ) {
              setCruise(false);
            }
          }, 280);
        }
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      releaseSmartDriftBrake(e);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      releaseSmartDriftBrake(e);
    },
  });

  // -------------------------------------------------------------------------
  // Arcade Primary Button: Launch (Tap -> Auto-Cruise, Hold -> Nitro) / Nitro (when cruising)
  // -------------------------------------------------------------------------
  const releaseArcadePrimary = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (
      arcadePrimaryPointerIdRef.current !== null &&
      arcadePrimaryPointerIdRef.current !== e.pointerId
    ) {
      return;
    }
    arcadePrimaryPointerIdRef.current = null;
    if (arcadeBoostTimerRef.current !== null) {
      window.clearTimeout(arcadeBoostTimerRef.current);
      arcadeBoostTimerRef.current = null;
    }
    setArcadePrimaryPressed(false);
    if (arcadeBoostFiredRef.current) {
      arcadeBoostFiredRef.current = false;
      setPressedActions((prev) => ({ ...prev, boost: false }));
      onActionChange('boost', false);
    }
  };

  const bindArcadePrimary = () => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      arcadePrimaryPointerIdRef.current = e.pointerId;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      setArcadePrimaryPressed(true);
      hapticPulse(hapticsEnabled, 10);

      if (arcadeBoostTimerRef.current !== null) {
        window.clearTimeout(arcadeBoostTimerRef.current);
        arcadeBoostTimerRef.current = null;
      }

      if (cruiseActiveRef.current) {
        // Already cruising -> instant 0ms Nitro boost!
        arcadeBoostFiredRef.current = true;
        setPressedActions((prev) => ({ ...prev, boost: true }));
        onActionChange('boost', true);
      } else {
        // Parked -> start smooth Auto-Cruise immediately; if player keeps holding >240ms, fire Nitro launch!
        setCruise(true);
        arcadeBoostFiredRef.current = false;
        arcadeBoostTimerRef.current = window.setTimeout(() => {
          arcadeBoostTimerRef.current = null;
          if (arcadePrimaryPointerIdRef.current !== null) {
            arcadeBoostFiredRef.current = true;
            setPressedActions((prev) => ({ ...prev, boost: true }));
            hapticPulse(hapticsEnabled, 12);
            onActionChange('boost', true);
          }
        }, 240);
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      releaseArcadePrimary(e);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      releaseArcadePrimary(e);
    },
  });

  // -------------------------------------------------------------------------
  // Pedals Mode Gas Button (with drag-up Auto-Cruise lock!)
  // -------------------------------------------------------------------------
  const releaseGasPedal = (e: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    if (gasPointerIdRef.current !== null && gasPointerIdRef.current !== e.pointerId) return;
    gasPointerIdRef.current = null;
    gasStartYRef.current = null;
    pedalStateRef.current.gas = false;
    setGasPressed(false);
    if (!cancelled && gasCruiseArmed) {
      setGasCruiseArmed(false);
      hapticPulse(hapticsEnabled, 14);
      setCruise(true);
      return;
    }
    setGasCruiseArmed(false);
    emitDrivePedals();
  };

  const bindGasPedal = () => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      gasPointerIdRef.current = e.pointerId;
      gasStartYRef.current = e.clientY;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      hapticPulse(hapticsEnabled, 7);
      // Fresh press on gas cancels existing cruise lock so lifting stops unless dragged up again
      if (cruiseActiveRef.current) {
        cruiseActiveRef.current = false;
        setCruiseActive(false);
        setMobileAutoCruiseActive(false);
        pedalStateRef.current.cruise = false;
      }
      pedalStateRef.current.gas = true;
      setGasPressed(true);
      setGasCruiseArmed(false);
      emitDrivePedals();
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (gasPointerIdRef.current !== e.pointerId || gasStartYRef.current === null) return;
      const dy = gasStartYRef.current - e.clientY;
      const armed = dy >= 42;
      if (armed !== gasCruiseArmed) {
        setGasCruiseArmed(armed);
        if (armed) hapticPulse(hapticsEnabled, 10);
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      releaseGasPedal(e, false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      releaseGasPedal(e, true);
    },
  });

  // Direction indicator angle for floating joystick glow arc
  const knobMag = Math.hypot(knobOffset.x, knobOffset.y);
  const dirAngleDeg =
    knobMag > 6 ? (Math.atan2(knobOffset.y, knobOffset.x) * 180) / Math.PI + 90 : null;

  // Context action label (On-Foot)
  const showSeatPill = isOnFoot && !inTunnel && (isSeated || Boolean(nearbySeatLabel));
  const showContextInteract =
    isOnFoot && !inTunnel && (Boolean(nearbyInteractableLabel) || Boolean(nearbyVehicleName));

  // Adaptive Drift/Brake visual label based on vehicle capabilities & live speed
  const showDriftHighlight = vehicleDriftCapable && (speedKmh >= 16 || isDrifting);
  const showReverseHint = !showDriftHighlight && speedKmh < 2;

  // 旧安卓版浏览器会丢弃含 max() 的整条定位规则。
  const safeArea = typeof CSS !== 'undefined' && CSS.supports('bottom', 'max(1px, 2px)');
  const bottomSafe = safeArea ? 'max(14px, var(--sab))' : '14px';
  const leftSafe = safeArea ? 'max(14px, var(--sal))' : '14px';
  const rightSafe = safeArea ? 'max(14px, var(--sar))' : '14px';
  const utilityTopSafe = mobileUi.isPortrait
    ? safeArea ? 'calc(max(8px, var(--sat)) + 156px)' : '164px'
    : mobileUi.isCompactViewport
      ? safeArea ? 'calc(max(8px, var(--sat)) + 52px)' : '60px'
      : safeArea ? 'calc(max(16px, var(--sat)) + 58px)' : '74px';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none" data-thumb-layout={inTunnel ? undefined : "travel"}>
      {/* =================================================================== */}
      {/* LEFT HAND: Slide-Across Steering Pads (Arcade/Pedals) OR Floating Joystick */}
      {/* =================================================================== */}
      {useSplitSteerPads ? (
        <div
          ref={steerPadRef}
          data-testid="mobile-drive-steer-pad"
          onPointerDown={handleSteerDown}
          onPointerMove={handleSteerMove}
          onPointerUp={handleSteerUp}
          onPointerCancel={handleSteerUp}
          className="thumb-steer pointer-events-auto fixed flex touch-none items-center gap-2.5 rounded-3xl p-1"
          style={{
            left: `var(--steer-left, ${leftSafe})`,
            bottom: `var(--thumb-y, ${bottomSafe})`,
          }}
        >
          {/* Left Turn Pad */}
          <div
            className={[
              'flex h-17 w-19 items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75 sm:h-18 sm:w-22',
              steerVisual < -0.1
                ? 'scale-95 border-teal-200 bg-teal-500/82 text-white shadow-[0_0_22px_rgba(20,184,166,0.58)]'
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
              'flex h-17 w-19 items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75 sm:h-18 sm:w-22',
              steerVisual > 0.1
                ? 'scale-95 border-teal-200 bg-teal-500/82 text-white shadow-[0_0_22px_rgba(20,184,166,0.58)]'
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
          {/* Floating Joystick Ring */}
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
                    left: `var(--stick-left, ${safeArea ? 'max(18px, var(--sal))' : '18px'})`,
                    bottom: `var(--stick-bottom, ${safeArea ? 'max(16px, var(--sab))' : '16px'})`,
                  }
            }
          >
            <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-white/22" />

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

            {/* Drag-Up Auto-Run (On-Foot) / Auto-Cruise (Joystick Driving) Lock Target */}
            {stickActive && canDragLockStick && knobOffset.y < -18 && (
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
                <span>
                  {isOnFoot
                    ? autoRunArmed
                      ? '松手锁定奔跑'
                      : '上滑锁定'
                    : autoRunArmed
                      ? '松手锁定巡航'
                      : '上滑巡航'}
                </span>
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

          {/* Active Auto-Run Cancel Pill (On-Foot) */}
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
                left: `var(--stick-left, ${safeArea ? 'max(18px, var(--sal))' : '18px'})`,
                bottom: `var(--run-bottom, ${safeArea ? 'calc(max(16px, var(--sab)) + 124px)' : '140px'})`,
              }}
            >
              <span>🔒 自动奔跑中</span>
              <span className="rounded-full bg-black/20 px-1.5 py-0.5 text-[9px]">轻触取消</span>
            </button>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* DRIVING RIGHT-EDGE UTILITY DOCK (Separated far above thumb-arc!)    */}
      {/* =================================================================== */}
      {isDriving && !inTunnel && (
        <div
          className="pointer-events-auto fixed flex flex-col items-end gap-1.5"
          style={{
            right: rightSafe,
            top: utilityTopSafe,
          }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              {...bindCapturedAction('horn', 6)}
              className={[
                'flex h-8.5 w-8.5 touch-none items-center justify-center rounded-full border text-sm backdrop-blur-md transition-transform duration-75',
                pressedActions.horn
                  ? 'scale-92 border-amber-200 bg-amber-400 text-slate-950 shadow-[0_0_14px_rgba(251,191,36,0.65)]'
                  : 'border-white/30 bg-slate-950/42 text-white shadow',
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
              className="flex h-8.5 touch-none items-center gap-1 rounded-full border border-white/35 bg-slate-950/48 px-2.5 text-[11px] font-black text-white shadow backdrop-blur-md active:scale-95"
            >
              <span>🚪</span>
              <span>下车</span>
            </button>
          </div>

          {cruiseActive && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                hapticPulse(hapticsEnabled, 7);
                setCruise(false);
              }}
              className="flex h-7 touch-none items-center gap-1 rounded-full border border-emerald-300/60 bg-emerald-600/82 px-2.5 text-[10px] font-black text-white shadow backdrop-blur-md active:scale-95"
            >
              <span>⏸</span>
              <span>停巡航</span>
            </button>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* ON-FOOT RIGHT THUMB ARC                                             */}
      {/* =================================================================== */}
      {isOnFoot && !inTunnel && (
        <div
          className="thumb-walk pointer-events-none fixed flex flex-col items-end gap-2.5"
          style={{
            right: `var(--action-right, ${rightSafe})`,
            bottom: `var(--row-bottom, ${bottomSafe})`,
          }}
        >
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
                    {isSeated ? '起身' : `坐下 · ${nearbySeatLabel ?? '长椅'}`}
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
          <div className="thumb-row pointer-events-auto flex items-end gap-3">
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
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 19V5" />
                <path d="M5 12l7-7 7 7" />
              </svg>
              <span className="text-[10px] leading-none">跳跃</span>
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DRIVING MODE 1 (DEFAULT): ARCADE 2-BUTTON THUMB ARC                 */}
      {/* Right hand has ONLY 2 generous buttons: [Drift/Brake] + [Launch/Nitro] */}
      {/* =================================================================== */}
      {useArcadeDriving && (
        <div
          className="thumb-pair pointer-events-auto fixed flex items-end gap-3"
          style={{
            right: `var(--action-right, ${rightSafe})`,
            bottom: `var(--thumb-y, ${bottomSafe})`,
          }}
        >
          {/* Left-Lower Thumb Arc: Smart Drift / Brake / Reverse */}
          <button
            type="button"
            data-testid="mobile-drive-drift-brake"
            {...bindSmartDriftBrake()}
            className={[
              'flex h-17 w-17 touch-none flex-col items-center justify-center rounded-full border-2 backdrop-blur-md transition-transform duration-75 sm:h-18 sm:w-18',
              pressedActions.handbrake
                ? showDriftHighlight
                  ? 'scale-92 border-orange-100 bg-orange-500/95 text-white shadow-[0_0_24px_rgba(249,115,22,0.8)]'
                  : 'scale-92 border-rose-100 bg-rose-500/92 text-white shadow-[0_0_22px_rgba(244,63,94,0.75)]'
                : showDriftHighlight
                  ? 'border-orange-300/70 bg-orange-600/48 text-white shadow-xl'
                  : 'border-rose-300/55 bg-slate-950/46 text-white shadow-xl',
            ].join(' ')}
          >
            <span className="text-base leading-none">{showDriftHighlight ? '🔥' : '🛑'}</span>
            <span className="mt-0.5 text-[11px] font-black leading-none">
              {showDriftHighlight ? '漂移/刹' : '刹 / 倒'}
            </span>
            <span className="mt-0.5 text-[8.5px] font-bold leading-none text-white/80">
              {showDriftHighlight ? 'DRIFT' : showReverseHint ? '长按倒车' : 'BRAKE'}
            </span>
          </button>

          {/* Right-Upper Primary Thumb Spot: Launch (Tap Cruise / Hold Nitro) -> Nitro */}
          <button
            type="button"
            data-testid="mobile-drive-primary-nitro"
            {...bindArcadePrimary()}
            className={[
              'mb-1.5 flex h-20 w-20 touch-none flex-col items-center justify-center rounded-full border-2 backdrop-blur-md transition-transform duration-75 sm:h-21 sm:w-21',
              pressedActions.boost
                ? 'scale-92 border-amber-100 bg-amber-400/96 text-slate-950 shadow-[0_0_28px_rgba(251,191,36,0.88)]'
                : arcadePrimaryPressed
                  ? 'scale-94 border-emerald-100 bg-emerald-500/94 text-white shadow-[0_0_24px_rgba(16,185,129,0.78)]'
                  : cruiseActive
                    ? 'border-amber-300/80 bg-gradient-to-br from-amber-500/72 to-orange-500/68 text-white shadow-2xl'
                    : 'border-emerald-200/85 bg-gradient-to-br from-emerald-500/80 to-teal-600/80 text-white shadow-2xl',
            ].join(' ')}
          >
            <span className="text-xl leading-none">{cruiseActive ? '⚡' : '▶'}</span>
            <span className="mt-0.5 text-xs font-black leading-none">
              {cruiseActive ? '氮气' : '起步'}
            </span>
            <span
              className={`mt-0.5 text-[8.5px] font-extrabold leading-none ${
                pressedActions.boost ? 'text-slate-900/80' : 'text-white/85'
              }`}
            >
              {cruiseActive ? 'NITRO' : '点巡航/按氮气'}
            </span>
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* DRIVING MODE 2: STREAMLINED 3-BUTTON PEDALS                         */}
      {/* [Drift/Brake-Reverse] + [Gas (drag-up cruise)] + [Nitro (auto gas)] */}
      {/* =================================================================== */}
      {usePedalDriving && (
        <div
          className="thumb-pedals pointer-events-none fixed flex flex-col items-end gap-2.5"
          style={{
            right: `var(--action-right, ${rightSafe})`,
            bottom: `var(--row-bottom, ${bottomSafe})`,
          }}
        >
          {/* Upper Arc: Standalone Auto-Throttle Nitro */}
          <div className="pointer-events-auto pr-1">
            <button
              type="button"
              data-testid="mobile-drive-primary-nitro"
              {...bindCapturedAction('boost', 10)}
              className={[
                'flex h-14 w-14 touch-none flex-col items-center justify-center rounded-full border-2 text-[10px] font-black backdrop-blur-md transition-transform duration-75',
                pressedActions.boost
                  ? 'scale-92 border-amber-100 bg-amber-400/95 text-slate-950 shadow-[0_0_22px_rgba(251,191,36,0.78)]'
                  : 'border-amber-300/70 bg-amber-500/52 text-white shadow-lg',
              ].join(' ')}
            >
              <span className="text-base leading-none">⚡</span>
              <span className="mt-0.5 leading-none">氮气</span>
            </button>
          </div>

          {/* Bottom Pedals Row: Smart Drift/Brake-Reverse + Tall Gas Pedal */}
          <div className="thumb-row pointer-events-auto relative flex items-end gap-2.5">
            <button
              type="button"
              data-testid="mobile-drive-drift-brake"
              {...bindSmartDriftBrake()}
              className={[
                'flex h-16 w-16 touch-none flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75',
                pressedActions.handbrake
                  ? showDriftHighlight
                    ? 'scale-94 border-orange-200 bg-orange-500/92 text-white shadow-[0_0_20px_rgba(249,115,22,0.72)]'
                    : 'scale-94 border-rose-200 bg-rose-500/90 text-white shadow-[0_0_20px_rgba(244,63,94,0.68)]'
                  : showDriftHighlight
                    ? 'border-orange-300/65 bg-orange-600/44 text-white shadow-lg'
                    : 'border-rose-300/55 bg-slate-950/46 text-white shadow-lg',
              ].join(' ')}
            >
              <span className="text-sm leading-none">{showDriftHighlight ? '🔥' : '🛑'}</span>
              <span className="mt-0.5 text-[11px] font-black leading-none">
                {showDriftHighlight ? '漂移/刹' : '刹 / 倒'}
              </span>
            </button>

            <div className="relative">
              {gasPressed && (
                <div
                  className={[
                    'pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-2 py-0.5 text-[9.5px] font-black transition-all',
                    gasCruiseArmed
                      ? 'scale-105 border-emerald-200 bg-emerald-500 text-white shadow-[0_0_14px_rgba(16,185,129,0.75)]'
                      : 'border-white/30 bg-slate-950/65 text-white/85',
                  ].join(' ')}
                >
                  {gasCruiseArmed ? '🔒 松手锁巡航' : '↑ 上滑巡航'}
                </div>
              )}

              <button
                type="button"
                data-testid="mobile-drive-gas"
                {...bindGasPedal()}
                className={[
                  'flex h-20 w-16 touch-none flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-md transition-transform duration-75',
                  gasPressed || cruiseActive
                    ? 'scale-94 border-emerald-200 bg-emerald-500/92 text-white shadow-[0_0_24px_rgba(16,185,129,0.72)]'
                    : 'border-emerald-300/60 bg-emerald-600/55 text-white shadow-xl',
                ].join(' ')}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 19V5" />
                  <path d="M5 12l7-7 7 7" />
                </svg>
                <span className="mt-0.5 text-xs font-black leading-none">
                  {cruiseActive ? '巡航中' : '油门'}
                </span>
                <span className="mt-0.5 font-mono text-[8.5px] font-bold text-emerald-100/90">
                  GAS
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DRIVING MODE 3: CLASSIC JOYSTICK RIGHT HAND (ONLY 2 LARGE BUTTONS)  */}
      {/* =================================================================== */}
      {useJoystickDriving && (
        <div
          className="thumb-pair pointer-events-auto fixed flex items-end gap-3"
          style={{
            right: `var(--action-right, ${rightSafe})`,
            bottom: `var(--thumb-y, ${bottomSafe})`,
          }}
        >
          <button
            type="button"
            data-testid="mobile-drive-drift-brake"
            {...bindSmartDriftBrake()}
            className={[
              'flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-2 text-[10px] font-black backdrop-blur-md transition-transform duration-75',
              pressedActions.handbrake
                ? 'scale-92 border-orange-200 bg-orange-500/92 text-white shadow-[0_0_20px_rgba(249,115,22,0.72)]'
                : showDriftHighlight
                  ? 'border-orange-300/65 bg-orange-600/48 text-white shadow-lg'
                  : 'border-rose-300/55 bg-slate-950/46 text-white shadow-lg',
            ].join(' ')}
          >
            <span className="text-base leading-none">{showDriftHighlight ? '🔥' : '🛑'}</span>
            <span className="mt-0.5 leading-none">
              {showDriftHighlight ? '漂移/刹' : '刹 / 倒'}
            </span>
          </button>

          <button
            type="button"
            data-testid="mobile-drive-primary-nitro"
            {...bindCapturedAction('boost', 10)}
            className={[
              'mb-1.5 flex h-19 w-19 touch-none flex-col items-center justify-center rounded-full border-2 text-xs font-black backdrop-blur-md transition-transform duration-75',
              pressedActions.boost
                ? 'scale-92 border-amber-100 bg-amber-400/95 text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.8)]'
                : 'border-amber-300/75 bg-amber-500/58 text-white shadow-xl',
            ].join(' ')}
          >
            <span className="text-lg leading-none">⚡</span>
            <span className="mt-0.5 leading-none">氮气</span>
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TUNNEL CRUISE RIGHT HAND: Horn only                                 */}
      {/* =================================================================== */}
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
