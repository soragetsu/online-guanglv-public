import React from 'react';
import { useHudStore } from '../store';

export interface RaftingHudProps {
  onSetMode: (mode: 'fun' | 'relaxed') => void;
  onRestart: () => void;
  onExit: (landing: 'launch' | 'finish') => void;
  onTogglePhotoMode: () => void;
}

export const RaftingHud: React.FC<RaftingHudProps> = ({
  onSetMode,
  onRestart,
  onExit,
  onTogglePhotoMode,
}) => {
  const rafting = useHudStore((s) => s.rafting);
  const photoMode = useHudStore((s) => s.photoMode);

  if (!rafting.active || photoMode) return null;

  return (
    <>
      {/* Top-Center Live Rafting Telemetry & Act Banner */}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-40 flex flex-col items-center gap-2 px-3">
        <div className="pointer-events-auto flex w-full max-w-[680px] flex-col gap-2 rounded-2xl border border-cyan-400/35 bg-[#06202b]/82 px-4 py-3 text-white shadow-[0_14px_38px_rgba(3,20,32,0.45)] backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 text-base shadow">
                🚣
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black tracking-wide text-cyan-100">
                    {rafting.actTitle}
                  </span>
                  {rafting.inStarlightCave && (
                    <span className="rounded-full bg-fuchsia-500/30 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200 ring-1 ring-fuchsia-300/40">
                      ✨ 永夜星河溶洞
                    </span>
                  )}
                  {rafting.inCave && !rafting.inStarlightCave && (
                    <span className="rounded-full bg-amber-400/25 px-2 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-amber-300/40">
                      🔦 头灯已亮
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-cyan-200/80">{rafting.actSubtitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSetMode(rafting.mode === 'fun' ? 'relaxed' : 'fun')}
                className={`rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition active:scale-95 ${
                  rafting.mode === 'fun'
                    ? 'bg-cyan-500/90 text-slate-950 hover:bg-cyan-400'
                    : 'bg-emerald-500/90 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {rafting.mode === 'fun' ? '⚡ 趣味畅漂' : '🌿 松弛观光'}
              </button>
              <button
                type="button"
                onClick={onTogglePhotoMode}
                className="rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20 active:scale-95"
              >
                📷 拍照
              </button>
              <button
                type="button"
                onClick={() => onExit(rafting.finished ? 'finish' : 'launch')}
                className="rounded-xl border border-rose-300/35 bg-rose-500/25 px-2.5 py-1.5 text-xs font-bold text-rose-100 hover:bg-rose-500/40 active:scale-95"
              >
                上岸
              </button>
            </div>
          </div>

          {/* River Progress Bar + Stats */}
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-fuchsia-400 transition-all duration-150"
                style={{ width: `${rafting.progressPct}%` }}
              />
            </div>
            <div className="flex shrink-0 items-center gap-3 text-xs font-bold">
              <span className="text-cyan-200">{rafting.speedKmh} km/h</span>
              <span className="text-amber-300">
                🏅 {rafting.badgesCollected}/{rafting.badgesTotal}
              </span>
              <span className="text-white/80">{rafting.progressPct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Controls Hint Bar (hidden when finish modal is shown) */}
      {!rafting.finished && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center px-3">
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-cyan-300/25 bg-[#061c26]/78 px-4 py-2 text-xs font-semibold text-cyan-50 shadow-lg backdrop-blur-md">
            {rafting.mode === 'fun' ? (
              <>
                <span className="rounded bg-white/15 px-1.5 py-0.5 font-black text-cyan-200">A / D</span>
                <span>左右划桨控向</span>
                <span className="text-white/30">·</span>
                <span className="rounded bg-white/15 px-1.5 py-0.5 font-black text-cyan-200">W / S</span>
                <span>加速 / 减速</span>
                <span className="text-white/30">·</span>
                <span className="rounded bg-white/15 px-1.5 py-0.5 font-black text-amber-300">Space</span>
                <span>
                  激流冲刺{' '}
                  <strong className={rafting.boostReadyPct >= 100 ? 'text-emerald-300' : 'text-amber-200'}>
                    {rafting.boostReadyPct >= 100 ? '就绪!' : `${rafting.boostReadyPct}%`}
                  </strong>
                </span>
              </>
            ) : (
              <>
                <span className="text-emerald-300 font-bold">🌿 松弛观光巡航中</span>
                <span className="text-white/35">·</span>
                <span>水流自动护航避障，自由拖拽视角或点击右上角「拍照」定格永夜星河与彩虹瀑布</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Finish Celebration Card at 128m Rainbow Waterfall Plunge Pool */}
      {rafting.finished && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[3px]">
          <div className="w-full max-w-md rounded-3xl border border-cyan-300/40 bg-gradient-to-b from-[#072634]/95 to-[#0b1f2a]/95 p-6 text-white shadow-2xl">
            <div className="text-center">
              <div className="text-3xl tracking-widest">
                {'⭐'.repeat(rafting.starsEarned ?? 2)}
                {'☆'.repeat(3 - (rafting.starsEarned ?? 2))}
              </div>
              <h2 className="mt-2 text-2xl font-black text-cyan-100">古龙山暗河漂流 · 抵达彩虹大瀑布！</h2>
              <p className="mt-1 text-xs text-cyan-200/80">
                穿越三峡两洞与现实版永夜星河，圆满抵达 128 米古龙大瀑布翡翠潭
              </p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-white/10 p-3">
                <div className="text-[11px] text-cyan-200/75">漂流用时</div>
                <div className="mt-0.5 text-lg font-black">{rafting.elapsedSec}s</div>
              </div>
              <div className="rounded-2xl bg-white/10 p-3">
                <div className="text-[11px] text-cyan-200/75">漂流徽章</div>
                <div className="mt-0.5 text-lg font-black text-amber-300">
                  {rafting.badgesCollected}/{rafting.badgesTotal}
                </div>
              </div>
              <div className="rounded-2xl bg-white/10 p-3">
                <div className="text-[11px] text-cyan-200/75">广旅币奖励</div>
                <div className="mt-0.5 text-lg font-black text-emerald-300">
                  +{rafting.rewardCoins ?? 120}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onExit('finish')}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 py-3 text-sm font-black text-slate-950 shadow-lg hover:brightness-105 active:scale-[0.98]"
              >
                🌊 上岸游览彩虹瀑布潭（可乘接驳车回广场）
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onRestart}
                  className="rounded-2xl border border-cyan-300/35 bg-cyan-500/20 py-2.5 text-xs font-extrabold text-cyan-100 hover:bg-cyan-500/35 active:scale-[0.98]"
                >
                  🔄 再漂一趟
                </button>
                <button
                  type="button"
                  onClick={() => onExit('launch')}
                  className="rounded-2xl border border-white/20 bg-white/10 py-2.5 text-xs font-extrabold text-white hover:bg-white/20 active:scale-[0.98]"
                >
                  🚐 返回起漂码头
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
