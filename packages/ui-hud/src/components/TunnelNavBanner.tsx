import React from 'react';
import { useHudStore } from '../store';

/**
 * Diegetic In-Car Navigation Broadcast Banner (车载中控导航播报条)
 * Shown while cruising through the infinite highway tunnel.
 */
export const TunnelNavBanner: React.FC = () => {
  const transition = useHudStore((s) => s.transition);

  const visible =
    transition.active &&
    transition.phase !== 'bloom-fade' &&
    Boolean(transition.targetMeta);

  if (!visible || !transition.targetMeta) return null;

  const meta = transition.targetMeta;
  const pct = Math.round(Math.min(100, Math.max(4, transition.progress * 100)));

  return (
    <div className="travel-tunnel pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-4">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-teal-300/35 bg-slate-950/85 text-white shadow-2xl backdrop-blur-xl">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
          {/* Scenic Aerial Preview Thumbnail (supports real photo URL or Qinglv stylized card) */}
          <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl border border-white/15 sm:w-40">
            {meta.aerialPreviewUrl ? (
              <img
                src={meta.aerialPreviewUrl}
                alt={meta.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full flex-col justify-between p-2.5"
                style={{
                  background: `linear-gradient(135deg, ${meta.themeColor} 0%, #0f172a 100%)`,
                }}
              >
                <span className="inline-flex w-fit rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black tracking-wide text-slate-950">
                  {meta.roadCode}
                </span>
                <div>
                  <div className="text-xs font-bold text-white/90">{meta.shortName}</div>
                  <div className="text-[10px] text-teal-100/80">广旅实景航拍预览位</div>
                </div>
              </div>
            )}
            <div className="absolute right-1.5 top-1.5 rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              自动巡航中
            </div>
          </div>

          {/* Navigation Telemetry & Destination Intro */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-emerald-600 px-2 py-0.5 text-xs font-bold tracking-wide text-white">
                  {meta.roadCode}
                </span>
                <h2 className="truncate text-base font-extrabold tracking-tight text-white sm:text-lg">
                  前方驶入 · {meta.name}
                </h2>
              </div>
              <div className="flex items-baseline gap-1 font-mono text-amber-300">
                <span className="text-xs text-slate-300">距出口</span>
                <span className="text-xl font-black">{transition.distanceRemainingM}</span>
                <span className="text-xs">m</span>
              </div>
            </div>

            <p className="mt-1 line-clamp-2 text-xs text-slate-300">{meta.description}</p>

            {/* Highlights tags */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {meta.highlights.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-teal-400/25 bg-teal-500/15 px-2 py-0.5 text-[11px] font-medium text-teal-200"
                >
                  {tag}
                </span>
              ))}
            </div>

            {/* Smooth tunnel progress bar */}
            <div className="mt-2.5 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-400 via-emerald-400 to-amber-300 transition-all duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-[11px] font-medium text-teal-200">{pct}%</span>
            </div>

            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
              <span className="truncate">{transition.statusText}</span>
              <span className="hidden shrink-0 text-amber-200/80 sm:inline">
                A/D 可微调车道 · H 鸣笛
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
