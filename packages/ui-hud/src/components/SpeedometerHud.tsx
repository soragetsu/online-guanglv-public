import React from 'react';
import { useHudStore } from '../store';

function headingToCompass(deg: number): string {
  const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  return dirs[Math.round(deg / 45) % 8];
}

export const SpeedometerHud: React.FC = () => {
  const telemetry = useHudStore((s) => s.telemetry);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const isOnFoot = telemetry.mode === 'on-foot';
  const positionClass = touchVisible
    ? 'right-3 top-16 sm:bottom-24 sm:right-5 sm:top-auto'
    : 'bottom-20 right-4 sm:bottom-5 sm:right-5';

  const rpmPct = Math.round(telemetry.rpmNormalized * 100);

  return (
    <div className={`pointer-events-none fixed z-30 ${positionClass}`}>
      <div className="w-52 rounded-2xl border border-white/20 bg-slate-950/75 p-3 text-white shadow-xl backdrop-blur-md">
        {/* Mode / Vehicle Header */}
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span
            className={[
              'rounded-md px-1.5 py-0.5 font-extrabold',
              isOnFoot
                ? 'bg-sky-500/25 text-sky-200'
                : 'bg-teal-500/25 text-teal-200',
            ].join(' ')}
          >
            {isOnFoot ? '步行漫游' : telemetry.activeVehicleName ?? '驾驶中'}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {headingToCompass(telemetry.headingDeg)} {telemetry.headingDeg}°
          </span>
        </div>

        <div className="flex items-end justify-between">
          <div>
            <div className="flex items-baseline gap-1 font-mono">
              <span className="text-3xl font-black leading-none tracking-tight text-white">
                {telemetry.speedKmh}
              </span>
              <span className="text-[11px] font-semibold text-slate-300">km/h</span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            <span
              className={[
                'flex h-7 w-7 items-center justify-center rounded-lg font-mono text-sm font-black',
                isOnFoot
                  ? 'bg-sky-400 text-slate-950'
                  : telemetry.gear === 'R'
                    ? 'bg-rose-500 text-white'
                    : telemetry.isAutopilot
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-teal-500 text-slate-950',
              ].join(' ')}
            >
              {isOnFoot ? '步' : telemetry.gear}
            </span>
            {telemetry.isBoosting && (
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                {isOnFoot ? 'SPRINT' : 'BOOST'}
              </span>
            )}
            {inTunnel && (
              <span className="rounded bg-emerald-500/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                巡航
              </span>
            )}
          </div>
        </div>

        {/* Speed / Stamina Bar */}
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={[
              'h-full rounded-full transition-all duration-75',
              telemetry.isBoosting
                ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                : isOnFoot
                  ? 'bg-gradient-to-r from-sky-400 to-teal-300'
                  : 'bg-gradient-to-r from-teal-400 to-emerald-400',
            ].join(' ')}
            style={{ width: `${rpmPct}%` }}
          />
        </div>

        {/* Desktop context-sensitive key hints */}
        {!touchVisible && (
          <div className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-slate-400">
            {isOnFoot ? (
              <>
                <span>WASD 移动</span>
                <span>Shift 疾跑</span>
                <span>Space 跳跃</span>
                <span className="text-amber-300">F 上车</span>
                <span>拖拽转视角</span>
              </>
            ) : (
              <>
                <span>WASD 驾驶</span>
                <span>Shift 加速</span>
                <span>Space 刹车</span>
                <span>H 鸣笛</span>
                <span className="text-amber-300">F 下车</span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
