import React, { useRef, useState } from 'react';
import { useHudStore } from '../store';

export interface VirtualJoystickProps {
  onStickChange: (x: number, y: number) => void;
  onActionChange: (action: 'boost' | 'handbrake' | 'horn', pressed: boolean) => void;
  onToggleInteract: () => void;
  onReset: () => void;
}

/**
 * Dual-hand Mobile / Touch Overlay (adapts automatically between On-Foot & Driving modes).
 */
export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({
  onStickChange,
  onActionChange,
  onToggleInteract,
  onReset,
}) => {
  const visible = useHudStore((s) => s.touchControlsVisible);
  const telemetry = useHudStore((s) => s.telemetry);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const isOnFoot = telemetry.mode === 'on-foot';
  const canInteract =
    !inTunnel &&
    (telemetry.mode === 'driving' ||
      Boolean(telemetry.nearbyVehicle) ||
      Boolean(telemetry.nearbyInteractable));

  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  if (!visible) return null;

  const maxRadius = 42;

  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }

    setKnobOffset({ x: dx, y: dy });
    onStickChange(dx / maxRadius, -dy / maxRadius);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onStickChange(0, 0);
  };

  const bindButton = (action: 'boost' | 'handbrake' | 'horn') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onActionChange(action, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onActionChange(action, false);
    },
    onPointerCancel: () => onActionChange(action, false),
    onPointerLeave: () => onActionChange(action, false),
  });

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex items-end justify-between px-4 sm:px-6">
      {/* Left-hand Virtual Joystick */}
      <div
        ref={baseRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="pointer-events-auto relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-2 border-white/30 bg-slate-950/50 shadow-xl backdrop-blur-md"
      >
        <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-white/20" />
        <div
          className="pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border border-teal-200/70 bg-teal-500/80 text-[10px] font-bold text-white shadow-lg"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        >
          {inTunnel ? '微调' : isOnFoot ? '行走' : '驾驶'}
        </div>
      </div>

      {/* Right-hand Action Buttons */}
      <div className="pointer-events-auto flex select-none items-end gap-2">
        {canInteract && (
          <button
            type="button"
            onClick={onToggleInteract}
            className="flex h-13 w-13 touch-none items-center justify-center rounded-full border-2 border-amber-200 bg-amber-400 text-xs font-black text-slate-950 shadow-lg active:scale-95"
          >
            {isOnFoot ? (telemetry.nearbyInteractable ? '打卡' : '上车') : '下车'}
          </button>
        )}

        {!isOnFoot && (
          <button
            type="button"
            {...bindButton('horn')}
            className="flex h-12 w-12 touch-none items-center justify-center rounded-full border border-amber-300/50 bg-amber-500/75 text-xs font-extrabold text-slate-950 shadow-lg backdrop-blur-sm active:scale-95"
          >
            鸣笛
          </button>
        )}

        {!inTunnel && (
          <>
            <button
              type="button"
              {...bindButton('handbrake')}
              className="flex h-14 w-14 touch-none items-center justify-center rounded-full border border-sky-300/50 bg-sky-600/80 text-xs font-extrabold text-white shadow-lg backdrop-blur-sm active:scale-95"
            >
              {isOnFoot ? '跳跃' : '刹车'}
            </button>

            <button
              type="button"
              {...bindButton('boost')}
              className="flex h-16 w-16 touch-none items-center justify-center rounded-full border-2 border-emerald-200/70 bg-emerald-500/85 text-xs font-black text-white shadow-lg backdrop-blur-sm active:scale-95"
            >
              {isOnFoot ? '疾跑' : '加速'}
            </button>

            <button
              type="button"
              onClick={onReset}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-slate-900/70 text-[11px] font-bold text-white backdrop-blur-sm active:scale-95"
            >
              复位
            </button>
          </>
        )}
      </div>
    </div>
  );
};
