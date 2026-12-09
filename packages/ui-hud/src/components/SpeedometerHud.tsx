import React from 'react';
import { useHudStore } from '../store';

function headingToCompass(deg: number): string {
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return dirs[Math.round(deg / 45) % 8];
}

/**
 * Context-Sensitive Driving Speedometer Arc (仅载具驾驶态完整展开，步行漫游态保持极简零遮挡!).
 * Strict adherence to ≤ 12% HUD screen budget & bright Qinglv warm-white aesthetic.
 */
export const SpeedometerHud: React.FC = () => {
  const telemetry = useHudStore((s) => s.telemetry);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const photoMode = useHudStore((s) => s.photoMode);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  if (photoMode) return null;

  // On-foot Roaming Mode: ultra-minimal whisper-light compass pill (keeps scenery 100% open!)
  if (telemetry.mode === 'on-foot') {
    if (touchVisible) return null;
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

  // Driving Mode: Sleek Compact Qinglv Speed Arc Gauge
  const positionClass = touchVisible
    ? 'right-3 top-16 sm:bottom-24 sm:right-5 sm:top-auto'
    : 'bottom-4 right-4';

  const pct = Math.min(1, Math.max(0, telemetry.rpmNormalized));
  const arcLen = 125.6; // semicircle r=40
  const dashOffset = arcLen * (1 - pct);

  return (
    <div className={`pointer-events-none fixed z-30 ${positionClass}`}>
      <div className="w-48 rounded-3xl border border-teal-900/14 bg-[#fbfdf9]/86 px-3.5 pb-2.5 pt-2 text-[#0f2926] shadow-[0_10px_30px_rgba(15,41,38,0.16)] backdrop-blur-md">
        {/* Vehicle Name + Compass */}
        <div className="flex items-center justify-between text-[10px]">
          <span className="max-w-[104px] truncate rounded-full bg-teal-600/12 px-2 py-0.5 font-extrabold text-teal-800">
            {telemetry.activeVehicleName ?? '驾驶中'}
          </span>
          <span className="font-mono font-bold text-[#476661]">
            {headingToCompass(telemetry.headingDeg)}
          </span>
        </div>

        {/* Clean SVG Speed Arc */}
        <div className="relative mt-1 flex flex-col items-center">
          <svg viewBox="0 0 100 58" className="h-16 w-28 overflow-visible">
            <path
              d="M 10 50 A 40 40 0 0 1 90 50"
              fill="none"
              stroke="rgba(15, 41, 38, 0.12)"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d="M 10 50 A 40 40 0 0 1 90 50"
              fill="none"
              stroke={telemetry.isBoosting ? '#f59e0b' : '#0d9488'}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={arcLen}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 80ms linear' }}
            />
          </svg>
          <div className="absolute bottom-0.5 flex flex-col items-center">
            <span className="font-mono text-2xl font-black leading-none text-[#0f2926]">
              {telemetry.speedKmh}
            </span>
            <span className="text-[9px] font-bold tracking-wider text-[#476661]">
              km/h · {inTunnel ? '巡航' : telemetry.gear}
            </span>
          </div>
        </div>

        {!touchVisible && (
          <div className="mt-1.5 flex items-center justify-center gap-1.5 whitespace-nowrap border-t border-teal-900/10 pt-1.5 text-[10px] font-semibold text-[#476661]">
            <span>Shift 加速</span>
            <span>·</span>
            <span>H 鸣笛</span>
            <span>·</span>
            <span className="font-extrabold text-amber-700">F 下车</span>
          </div>
        )}
      </div>
    </div>
  );
};
