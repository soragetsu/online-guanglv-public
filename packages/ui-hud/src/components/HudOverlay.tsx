import React from 'react';
import { useHudStore } from '../store';
import { CarNavBar } from './CarNavBar';
import { DaylightBloomOverlay } from './DaylightBloomOverlay';
import { SpeedometerHud } from './SpeedometerHud';
import { TunnelNavBanner } from './TunnelNavBanner';
import { VirtualJoystick } from './VirtualJoystick';

export interface HudOverlayProps {
  onSelectWorld: (worldId: string) => void;
  onStickChange: (x: number, y: number) => void;
  onActionChange: (action: 'boost' | 'handbrake' | 'horn', pressed: boolean) => void;
  onToggleInteract: () => void;
  onResetVehicle: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  onSelectWorld,
  onStickChange,
  onActionChange,
  onToggleInteract,
  onResetVehicle,
}) => {
  const currentWorld = useHudStore((s) => s.currentWorld);
  const telemetry = useHudStore((s) => s.telemetry);
  const nearestPortal = telemetry.nearestPortal;
  const nearbyVehicle = telemetry.nearbyVehicle;
  const perfStats = useHudStore((s) => s.perfStats);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const toggleTouchControls = useHudStore((s) => s.toggleTouchControls);
  const isReady = useHudStore((s) => s.isReady);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const isDriving = telemetry.mode === 'driving';

  return (
    <>
      {/* Top Bar: Brand Identity + Current World + Portal Approach Beacon + Dev/Tools */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3 sm:p-4">
        {/* Top-Left: Guanglv Brand & Location */}
        <div className="flex flex-col gap-2">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-white/25 bg-slate-950/75 px-3.5 py-2 text-white shadow-lg backdrop-blur-md">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-teal-400 to-emerald-500 text-sm font-black text-white shadow">
              广旅
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-wide text-white">
                  网上广旅
                </span>
                <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  v0.2 开放城
                </span>
              </div>
              <div className="text-xs text-slate-300">
                {currentWorld ? `${currentWorld.name} · ${currentWorld.subtitle}` : '正在初始化引擎…'}
              </div>
            </div>
          </div>

          {/* Nearest Expressway Gantry Distance Cue */}
          {!inTunnel && nearestPortal && nearestPortal.distanceM <= 360 && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/80 px-3 py-1.5 text-xs text-emerald-100 shadow-md backdrop-blur-md">
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                {nearestPortal.roadCode}
              </span>
              <span className="font-bold">
                前方 {nearestPortal.distanceM}m · {nearestPortal.title}
              </span>
              {nearestPortal.distanceM <= 55 && (
                <span className="animate-pulse text-amber-300">直行冲入隧道!</span>
              )}
            </div>
          )}
        </div>

        {/* Top-Right: Telemetry Pill + Quick Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-1.5 font-mono text-[11px] text-slate-200 backdrop-blur-md md:flex">
            <span className="text-emerald-400">{perfStats.fps} FPS</span>
            <span className="text-slate-500">|</span>
            <span>DC {perfStats.drawCalls}</span>
            <span className="text-slate-500">|</span>
            <span>{(perfStats.triangles / 1000).toFixed(1)}k tris</span>
          </div>

          <button
            type="button"
            onClick={toggleTouchControls}
            className={[
              'cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-bold backdrop-blur-md transition',
              touchVisible
                ? 'border-teal-300/60 bg-teal-500/35 text-white'
                : 'border-white/20 bg-slate-950/70 text-slate-200 hover:bg-slate-800/80',
            ].join(' ')}
          >
            {touchVisible ? '隐藏摇杆' : '触控摇杆'}
          </button>

          <button
            type="button"
            onClick={onResetVehicle}
            className="cursor-pointer rounded-xl border border-white/20 bg-slate-950/70 px-2.5 py-1.5 text-xs font-bold text-slate-200 backdrop-blur-md transition hover:bg-slate-800/80"
          >
            回到广场
          </button>
        </div>
      </div>

      {/* GTA-Style Context Interaction Prompt (Board nearby vehicle OR Exit current vehicle) */}
      {!inTunnel && isReady && (nearbyVehicle || isDriving) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-3 sm:bottom-24">
          {nearbyVehicle && !isDriving ? (
            <button
              type="button"
              onClick={onToggleInteract}
              className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-2xl border-2 border-amber-300/80 bg-slate-950/85 px-4 py-2 text-sm font-extrabold text-white shadow-2xl backdrop-blur-md transition hover:scale-105 hover:bg-slate-900 active:scale-95"
            >
              <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-amber-400 px-1.5 font-mono text-xs font-black text-slate-950">
                F
              </span>
              <span>驾驶 · {nearbyVehicle.name}</span>
              <span className="text-xs font-semibold text-amber-200/90">
                {nearbyVehicle.distanceM}m
              </span>
            </button>
          ) : isDriving ? (
            <button
              type="button"
              onClick={onToggleInteract}
              className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-xl border border-white/25 bg-slate-950/70 px-3 py-1.5 text-xs font-bold text-slate-200 shadow-lg backdrop-blur-md transition hover:bg-slate-800/90"
            >
              <span className="flex h-5 min-w-5 items-center justify-center rounded bg-white/20 px-1 font-mono text-[11px] font-black text-white">
                F
              </span>
              <span>下车步行 · 当前驾驶：{telemetry.activeVehicleName}</span>
            </button>
          ) : null}
        </div>
      )}

      {/* Initial WASM / World Boot Banner */}
      {!isReady && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/90 text-white backdrop-blur-sm">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-teal-400 border-t-transparent" />
          <div className="mt-4 text-lg font-extrabold tracking-wide">
            正在进入《网上广旅》广旅总部活力城…
          </div>
          <div className="mt-1 text-xs text-slate-400">
            加载 CC0 3D 城市场景、卡通人物与自由载具系统
          </div>
        </div>
      )}

      {/* Speedometer / On-Foot Exploration HUD */}
      <SpeedometerHud />

      {/* Virtual Joystick & Touch Buttons */}
      <VirtualJoystick
        onStickChange={onStickChange}
        onActionChange={onActionChange}
        onToggleInteract={onToggleInteract}
        onReset={onResetVehicle}
      />

      {/* World Switcher Bar */}
      <CarNavBar onSelectWorld={onSelectWorld} />

      {/* Diegetic Highway Tunnel Navigation Banner */}
      <TunnelNavBanner />

      {/* 0.4s Natural Daylight Overexposure Bloom Flash */}
      <DaylightBloomOverlay />
    </>
  );
};
