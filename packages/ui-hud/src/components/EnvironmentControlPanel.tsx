import React from 'react';
import {
  TIME_PHASE_ORDER,
  TIME_PHASE_SPECS,
  WEATHER_KIND_ORDER,
  WEATHER_KIND_SPECS,
  type WorldEnvironmentControlPatch,
  type WorldEnvironmentSnapshot,
} from '@guanglv/shared-protocol';

export interface EnvironmentControlPanelProps {
  environment: WorldEnvironmentSnapshot;
  onUpdateEnvironment?: (patch: WorldEnvironmentControlPatch) => void;
  compact?: boolean;
  onClose?: () => void;
}

export const EnvironmentControlPanel: React.FC<EnvironmentControlPanelProps> = ({
  environment,
  onUpdateEnvironment,
  compact = false,
  onClose,
}) => {
  const isOverridden = environment.authority === 'local-override';
  const authorityBadge =
    environment.authority === 'server'
      ? '🌐 全局同步'
      : environment.authority === 'local-override'
        ? '🎛️ 本地预览'
        : '⏱️ 自动演进';

  return (
    <div
      className={[
        'pointer-events-auto flex flex-col gap-2.5 text-[#0f2926]',
        compact
          ? 'rounded-2xl border border-teal-900/10 bg-white/75 p-2.5'
          : 'w-[308px] rounded-2xl border border-teal-900/15 bg-[#f7fbf9]/96 p-3.5 shadow-[0_14px_38px_rgba(15,41,38,0.22)] backdrop-blur-md',
      ].join(' ')}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-base leading-none">{environment.weatherIcon}</span>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5 text-xs font-black tracking-wide">
              <span className="font-mono text-sm text-teal-900">{environment.timeFormatted}</span>
              <span className="text-amber-700">{environment.phaseLabel}</span>
              <span className="text-[#476661]">· {environment.weatherLabel}</span>
            </div>
            <div className="text-[10px] font-semibold text-[#56746f]">
              {authorityBadge}
              {environment.wetness > 0.15
                ? ` · 路面湿润 ${Math.round(environment.wetness * 100)}%`
                : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {isOverridden && (
            <button
              type="button"
              onClick={() => onUpdateEnvironment?.({ syncToServer: true })}
              className="cursor-pointer rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-extrabold text-white transition hover:bg-teal-700"
              title="恢复跟随服务器全局时间与天气"
            >
              恢复同步
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-teal-900/8 text-[11px] font-bold text-teal-900 hover:bg-teal-900/15"
              aria-label="关闭时间天气面板"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 24h Smooth Time Scrubber */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[10px] font-bold text-[#476661]">
          <span>昼夜时刻（24 小时连续天色）</span>
          <span className="font-mono text-teal-800">{environment.timeFormatted}</span>
        </div>
        <input
          type="range"
          min={0}
          max={23.95}
          step={0.05}
          value={environment.timeHours}
          onChange={(e) =>
            onUpdateEnvironment?.({
              timeHours: Number(e.target.value),
              timeMode: 'paused',
            })
          }
          className="h-1.5 w-full cursor-pointer accent-amber-500"
          aria-label="调节游戏时间"
        />

        {/* 6 Time Phase Quick Chips */}
        <div className="grid grid-cols-3 gap-1">
          {TIME_PHASE_ORDER.map((pid) => {
            const spec = TIME_PHASE_SPECS[pid];
            const active = environment.phaseId === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() =>
                  onUpdateEnvironment?.({
                    phaseId: pid,
                    timeMode: environment.timeMode === 'paused' ? 'paused' : 'auto',
                  })
                }
                className={[
                  'flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1 text-[11px] font-extrabold transition active:scale-95',
                  active
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-teal-900/6 text-teal-950 hover:bg-teal-900/12',
                ].join(' ')}
              >
                <span>{spec.icon}</span>
                <span>{spec.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Time Flow Speed Controls */}
        <div className="grid grid-cols-4 gap-1 pt-0.5">
          {[
            {
              id: 'server',
              label: '自动 1×',
              active:
                (environment.timeMode === 'server' ||
                  (environment.timeMode === 'auto' && environment.timeScale <= 1.2)),
              patch: { timeMode: 'server' as const, timeScale: 1 },
            },
            {
              id: 'fast',
              label: '快进 3×',
              active: environment.timeMode === 'auto' && environment.timeScale >= 2.5,
              patch: { timeMode: 'auto' as const, timeScale: 3 },
            },
            {
              id: 'paused',
              label: '暂停',
              active: environment.timeMode === 'paused',
              patch: { timeMode: 'paused' as const },
            },
            {
              id: 'realtime',
              label: '现实',
              active: environment.timeMode === 'realtime',
              patch: { timeMode: 'realtime' as const },
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onUpdateEnvironment?.(item.patch)}
              className={[
                'cursor-pointer rounded-lg py-1 text-[10px] font-extrabold transition',
                item.active
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-teal-900/6 text-[#35544f] hover:bg-teal-900/12',
              ].join(' ')}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Weather Controls */}
      <div className="flex flex-col gap-1.5 border-t border-teal-900/10 pt-2">
        <div className="flex items-center justify-between text-[10px] font-bold text-[#476661]">
          <span>南宁亚热带气象</span>
          <button
            type="button"
            onClick={() =>
              onUpdateEnvironment?.({
                weatherMode: environment.weatherMode === 'manual' ? 'server' : 'manual',
              })
            }
            className={[
              'cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-extrabold transition',
              environment.weatherMode !== 'manual'
                ? 'bg-emerald-600/15 text-emerald-800'
                : 'bg-slate-200 text-slate-600',
            ].join(' ')}
          >
            {environment.weatherMode !== 'manual' ? '自动演变 ON' : '已手动锁定'}
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1">
          {WEATHER_KIND_ORDER.map((wk) => {
            const spec = WEATHER_KIND_SPECS[wk];
            const active = environment.targetWeather === wk;
            return (
              <button
                key={wk}
                type="button"
                onClick={() =>
                  onUpdateEnvironment?.({
                    weather: wk,
                    weatherMode: 'manual',
                  })
                }
                className={[
                  'flex cursor-pointer flex-col items-center justify-center rounded-xl py-1.5 text-[10px] font-extrabold transition active:scale-95',
                  active
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'bg-teal-900/6 text-teal-950 hover:bg-teal-900/12',
                ].join(' ')}
              >
                <span className="text-sm leading-none">{spec.icon}</span>
                <span className="mt-0.5">{spec.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
