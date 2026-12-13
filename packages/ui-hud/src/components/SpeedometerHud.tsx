import React from 'react';
import { getVehicleDescriptor, type VehicleSurfaceKind } from '@guanglv/shared-protocol';
import { useHudStore } from '../store';

function headingToCompass(deg: number): string {
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return dirs[Math.round(deg / 45) % 8];
}

const SURFACE_BADGE: Record<VehicleSurfaceKind, { label: string; cls: string }> = {
  asphalt: { label: '柏油', cls: 'bg-slate-800/10 text-slate-700' },
  granite: { label: '石板', cls: 'bg-amber-700/12 text-amber-900' },
  gravel: { label: '砂石', cls: 'bg-orange-600/14 text-orange-800' },
  grass: { label: '草地', cls: 'bg-emerald-600/15 text-emerald-800' },
  speedbump: { label: '减速带', cls: 'bg-amber-500/20 text-amber-900' },
  'offroad-ramp': { label: '越野坡', cls: 'bg-orange-700/18 text-orange-900' },
};

/**
 * Context-Sensitive Driving Speedometer + Real RPM Tachometer + Gear / Drift / Surface HUD.
 * Strict adherence to ≤ 12% HUD screen budget & bright Qinglv warm-white aesthetic.
 */
export const SpeedometerHud: React.FC = () => {
  const telemetry = useHudStore((s) => s.telemetry);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const isCompactViewport = useHudStore((s) => s.mobileUi.isCompactViewport);
  const isPortrait = useHudStore((s) => s.mobileUi.isPortrait);
  const drivingMode = useHudStore((s) => s.mobileUi.drivingMode);
  const autoCruiseActive = useHudStore((s) => s.mobileUi.autoCruiseActive);
  const photoMode = useHudStore((s) => s.photoMode);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  if (photoMode) return null;

  // On-foot Roaming Mode: ultra-minimal whisper-light compass pill (desktop only)
  if (telemetry.mode === 'on-foot') {
    if (touchVisible || isCompactViewport) return null;
    return (
      <div className="pointer-events-none fixed bottom-4 right-4 z-30 hidden sm:block">
        <div className="flex items-center gap-2 rounded-full border border-teal-900/12 bg-[#fbfdf9]/80 px-3 py-1.5 text-[11px] font-bold text-[#0f2926] shadow-md backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-teal-500" />
          <span>{headingToCompass(telemetry.headingDeg)}</span>
          <span className="font-mono text-[#476661]">{telemetry.headingDeg}°</span>
          <span className="text-teal-800/35">|</span>
          <span className="text-[#476661]">WASD 漫游 · 滚轮缩放</span>
        </div>
      </div>
    );
  }

  const rpmPct = Math.min(1, Math.max(0, telemetry.rpmNormalized));
  const rpm = telemetry.rpm ?? 0;
  const redlineRpm = telemetry.redlineRpm ?? 7000;
  const vehCaps = telemetry.activeVehicleKind
    ? getVehicleDescriptor(telemetry.activeVehicleKind).capabilities
    : null;
  const hasTachRedline = vehCaps ? vehCaps.hasTachometerRedline : true;
  const isRedline = rpmPct >= 0.86 && hasTachRedline;
  const isDrifting = Boolean(telemetry.isDrifting);
  const driftAngle = Math.round(telemetry.driftAngleDeg ?? 0);
  const surface = telemetry.surfaceKind ?? 'asphalt';
  const surfaceMeta = SURFACE_BADGE[surface] ?? SURFACE_BADGE.asphalt;
  const gearDisplay = inTunnel ? 'CRU' : telemetry.gear;
  const isShifting = (telemetry.shiftKick ?? 0) > 0.35;

  // Mobile AAA Sleek Top-Center Racing Telemetry Strip (cuts screen footprint by >75%!)
  if (isCompactViewport) {
    const barColor = telemetry.isBoosting
      ? 'from-amber-400 to-orange-500'
      : isRedline
        ? 'from-orange-500 to-red-500'
        : isDrifting
          ? 'from-amber-400 to-rose-500'
          : 'from-teal-400 to-emerald-500';

    return (
      <div
        className="touch-speed pointer-events-none fixed inset-x-0 z-30 flex flex-col items-center"
        style={{
          top: isPortrait ? 'calc(max(8px, var(--sat)) + 48px)' : 'max(8px, var(--sat))',
        }}
      >
        <div className="flex items-center gap-2.5 rounded-2xl border border-white/25 bg-[#091e22]/72 px-3 py-1.5 text-white shadow-[0_6px_20px_rgba(0,0,0,0.28)] backdrop-blur-md">
          {/* Speed + Gear */}
          <div className="flex items-baseline gap-1">
            <span className="font-mono text-xl font-black leading-none tracking-tight tabular-nums">
              {telemetry.speedKmh}
            </span>
            <span className="text-[9px] font-bold text-teal-200/80">km/h</span>
          </div>

          <span
            className={[
              'flex h-5 min-w-5 items-center justify-center rounded-md px-1 font-mono text-[11px] font-black transition-transform duration-100',
              telemetry.gear === 'R'
                ? 'bg-rose-500 text-white'
                : telemetry.gear === 'P'
                  ? 'bg-slate-600 text-white'
                  : telemetry.isBoosting
                    ? 'bg-amber-400 text-slate-950'
                    : isRedline
                      ? 'bg-red-500 text-white'
                      : 'bg-teal-500 text-slate-950',
              isShifting ? 'scale-115' : 'scale-100',
            ].join(' ')}
          >
            {gearDisplay}
          </span>

          {/* Linear RPM Bar + Vehicle/Surface Mini Meta */}
          <div className="flex w-24 flex-col gap-1">
            <div className="flex items-center justify-between gap-1 text-[9px] font-bold leading-none text-teal-100/85">
              <span className="max-w-[66px] truncate">
                {telemetry.activeVehicleName ?? '驾驶中'}
              </span>
              <span className="rounded bg-white/12 px-1 py-0.5 text-[8px] font-extrabold text-teal-100">
                {surfaceMeta.label}
              </span>
            </div>
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              {hasTachRedline && (
                <div className="absolute inset-y-0 right-0 w-[16%] bg-red-500/35" />
              )}
              <div
                className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-75 ${barColor}`}
                style={{ width: `${Math.round(rpmPct * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Transient Drift / Boost / Auto-Cruise Pill */}
        {(isDrifting ||
          telemetry.isBoosting ||
          (!inTunnel && (autoCruiseActive || (drivingMode === 'arcade' && telemetry.speedKmh < 2)))) && (
          <div className="mt-1 flex items-center gap-1.5 text-[10px] font-black">
            {isDrifting && (
              <span className="rounded-full bg-orange-500/90 px-2.5 py-0.5 text-white shadow">
                🔥 漂移 {driftAngle}°
              </span>
            )}
            {telemetry.isBoosting && (
              <span className="rounded-full bg-amber-400/95 px-2.5 py-0.5 text-slate-950 shadow">
                ⚡ NITRO
              </span>
            )}
            {!inTunnel && !isDrifting && !telemetry.isBoosting && autoCruiseActive && (
              <span className="rounded-full border border-emerald-300/50 bg-emerald-600/85 px-2.5 py-0.5 text-white shadow">
                ● 自动巡航
              </span>
            )}
            {!inTunnel &&
              !isDrifting &&
              !telemetry.isBoosting &&
              !autoCruiseActive &&
              drivingMode === 'arcade' &&
              telemetry.speedKmh < 2 && (
                <span className="rounded-full border border-white/20 bg-slate-950/65 px-2.5 py-0.5 text-teal-100/90 shadow">
                  P 驻车 · 点「起步」巡航
                </span>
              )}
          </div>
        )}
      </div>
    );
  }

  // Driving Mode (Desktop): Compact Qinglv Real RPM Tachometer + Speed + Gear + Drift/Boost/Surface HUD
  const positionClass = touchVisible
    ? 'right-3 top-16 sm:bottom-24 sm:right-5 sm:top-auto'
    : 'bottom-4 right-4';

  const arcLen = 138.2; // semicircle r=44
  const dashOffset = arcLen * (1 - rpmPct);
  // Redline warning arc covers final 16% of tachometer
  const redlineLen = arcLen * 0.16;

  const activeStroke = telemetry.isBoosting
    ? '#f59e0b'
    : isRedline
      ? '#ef4444'
      : isDrifting
        ? '#ea580c'
        : '#f1c779';

  return (
    <div className={`travel-speed pointer-events-none fixed z-30 ${positionClass}`}>
      <div className="w-56 rounded-3xl border border-teal-900/14 bg-[#fbfdf9]/88 px-3.5 pb-2.5 pt-2.5 text-[#0f2926] shadow-[0_12px_32px_rgba(15,41,38,0.18)] backdrop-blur-md">
        {/* Top Row: Vehicle Name + Compass */}
        <div className="flex items-center justify-between gap-1 text-[10px]">
          <span className="max-w-[136px] truncate rounded-full bg-teal-600/12 px-2 py-0.5 font-extrabold text-teal-800">
            {telemetry.activeVehicleName ?? '驾驶中'}
          </span>
          <span className="font-mono font-bold text-[#476661]">
            {headingToCompass(telemetry.headingDeg)} {telemetry.headingDeg}°
          </span>
        </div>

        {/* Handling Personality Tag + Surface Pill */}
        <div className="mt-1 flex items-center justify-between gap-1 text-[9.5px]">
          <span className="truncate font-bold text-[#476661]">
            {telemetry.handlingTag ?? '标准调校'}
          </span>
          <span className={`shrink-0 rounded-full px-1.5 py-0.5 font-extrabold ${surfaceMeta.cls}`}>
            {surfaceMeta.label}
          </span>
        </div>

        {/* Real RPM Tachometer Arc + Speed + Large Gear Badge */}
        <div className="relative mt-1.5 flex flex-col items-center">
          <svg viewBox="0 0 112 64" className="h-[74px] w-36 overflow-visible">
            {/* Background track */}
            <path
              d="M 12 54 A 44 44 0 0 1 100 54"
              fill="none"
              stroke="rgba(15, 41, 38, 0.11)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            {/* Redline segment indicator (driven by VehicleCapabilities.hasTachometerRedline) */}
            {hasTachRedline && (
              <path
                d="M 12 54 A 44 44 0 0 1 100 54"
                fill="none"
                stroke="rgba(239, 68, 68, 0.28)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${redlineLen} ${arcLen}`}
                strokeDashoffset={-(arcLen - redlineLen)}
              />
            )}
            {/* Active RPM needle fill */}
            <path
              d="M 12 54 A 44 44 0 0 1 100 54"
              fill="none"
              stroke={activeStroke}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={arcLen}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 60ms linear, stroke 120ms ease' }}
            />
          </svg>

          {/* Center Readout: Speed + Gear Badge + Live RPM */}
          <div className="absolute bottom-0 flex flex-col items-center">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-[26px] font-black leading-none tracking-tight text-[#0f2926]">
                {telemetry.speedKmh}
              </span>
              <span
                className={[
                  'flex h-6 min-w-6 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-black shadow-xs transition-transform duration-100',
                  telemetry.gear === 'R'
                    ? 'bg-rose-600 text-white'
                    : telemetry.gear === 'P'
                      ? 'bg-slate-600 text-white'
                      : telemetry.isBoosting
                        ? 'bg-amber-500 text-white'
                        : isRedline
                          ? 'bg-red-500 text-white'
                          : 'bg-teal-700 text-white',
                  isShifting ? 'scale-115' : 'scale-100',
                ].join(' ')}
              >
                {gearDisplay}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px] font-bold text-[#476661]">
              <span>km/h</span>
              <span className="text-teal-900/25">·</span>
              <span className={isRedline ? 'text-red-600' : ''}>
                {!hasTachRedline
                  ? `EV ${Math.round(rpmPct * 100)}%`
                  : `${rpm} / ${redlineRpm} RPM`}
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Status Pills (Drift / Boost / Brake) */}
        {(isDrifting || telemetry.isBoosting || telemetry.isBraking) && (
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1 text-[9.5px] font-black">
            {isDrifting && (
              <span className="rounded-full bg-orange-500/18 px-2 py-0.5 text-orange-800">
                🔥 漂移 {driftAngle}°
              </span>
            )}
            {telemetry.isBoosting && (
              <span className="rounded-full bg-amber-500/22 px-2 py-0.5 text-amber-800">
                ⚡ BOOST
              </span>
            )}
            {telemetry.isBraking && !isDrifting && (
              <span className="rounded-full bg-rose-500/18 px-2 py-0.5 text-rose-700">
                🛑 制动
              </span>
            )}
          </div>
        )}

        {!touchVisible && (
          <div className="mt-1.5 flex items-center justify-center gap-1.5 whitespace-nowrap border-t border-teal-900/10 pt-1.5 text-[9.5px] font-semibold text-[#476661]">
            <span>Shift 加速</span>
            <span>·</span>
            <span>Space 漂移/刹</span>
            <span>·</span>
            <span className="font-extrabold text-amber-700">F 下车</span>
          </div>
        )}
      </div>
    </div>
  );
};
