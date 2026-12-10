import React, { useEffect } from 'react';
import { BAGUI_FISH_CATALOG } from '@guanglv/mini-games';
import { useHudStore, type FishingHudState } from '../store';

export interface FishingHudProps {
  onStartCharge: () => void;
  onReleaseCast: () => void;
  onStrike: () => void;
  onSetReelHeld: (held: boolean) => void;
  onContinueFishing: () => void;
  onOpenDex: () => void;
  onExitFishing: () => void;
}

const RARITY_STYLES: Record<string, string> = {
  common: 'bg-slate-600 text-white',
  uncommon: 'bg-teal-600 text-white',
  rare: 'bg-sky-600 text-white',
  legendary: 'bg-purple-600 text-white',
  treasure: 'bg-gradient-to-r from-rose-500 to-amber-500 text-white',
};

/**
 * Live 3D Yongjiang River Fishing HUD overlay:
 * - Leaves the center 3D Yongjiang river & bobber 100% unobstructed
 * - Stardew/Fisch-style vertical tension reel gauge on the right during `reeling`
 * - Full keyboard (Space), mouse, and touch-screen support
 */
export const FishingHud: React.FC<FishingHudProps> = ({
  onStartCharge,
  onReleaseCast,
  onStrike,
  onSetReelHeld,
  onContinueFishing,
  onOpenDex,
  onExitFishing,
}) => {
  const fishing: FishingHudState = useHudStore((s) => s.fishing);
  const lastCatch = useHudStore((s) => s.lastFishCatchBanner);
  const economy = useHudStore((s) => s.economy);
  const isCompactMobile = useHudStore((s) => s.mobileUi.isCompactViewport);

  useEffect(() => {
    if (!fishing.active) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        // Yield ESC to MiniGameHubModal when fishing dex overlay is open (prevents double-closing!)
        if (useHudStore.getState().miniGameHubOpen) return;
        e.preventDefault();
        onExitFishing();
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (fishing.phase === 'ready' || fishing.phase === 'caught' || fishing.phase === 'escaped') {
          onStartCharge();
        } else if (fishing.phase === 'biting') {
          onStrike();
        } else if (fishing.phase === 'reeling') {
          onSetReelHeld(true);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (fishing.phase === 'charging') {
          onReleaseCast();
        } else if (fishing.phase === 'reeling') {
          onSetReelHeld(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    fishing.active,
    fishing.phase,
    onExitFishing,
    onReleaseCast,
    onSetReelHeld,
    onStartCharge,
    onStrike,
  ]);

  if (!fishing.active) return null;

  const dexCount = Object.keys(economy.fishingDex ?? {}).length;
  const totalSpecies = BAGUI_FISH_CATALOG.length;

  const handlePrimaryPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    if (fishing.phase === 'ready' || fishing.phase === 'caught' || fishing.phase === 'escaped') {
      onStartCharge();
    } else if (fishing.phase === 'biting') {
      onStrike();
    } else if (fishing.phase === 'reeling') {
      onSetReelHeld(true);
    } else if (fishing.phase === 'waiting') {
      onStrike();
    }
  };

  const handlePrimaryPointerUp = (e: React.PointerEvent) => {
    e.preventDefault();
    if (fishing.phase === 'charging') {
      onReleaseCast();
    } else if (fishing.phase === 'reeling') {
      onSetReelHeld(false);
    }
  };

  let primaryLabel = isCompactMobile ? '按住蓄力抛竿' : '按住蓄力抛竿（空格 / 长按）';
  let primaryStyle = 'from-teal-600 to-emerald-600';
  if (fishing.phase === 'charging') {
    primaryLabel = `蓄力中 ${Math.round(fishing.chargePower * 100)}% · 松手抛竿！`;
    primaryStyle = 'from-amber-500 to-orange-500';
  } else if (fishing.phase === 'casting') {
    primaryLabel = `抛竿飞行中 (${fishing.castDistanceM}m)…`;
    primaryStyle = 'from-slate-500 to-slate-600';
  } else if (fishing.phase === 'waiting') {
    primaryLabel = '静候鱼咬钩…（点击可收竿重抛）';
    primaryStyle = 'from-cyan-700 to-teal-700';
  } else if (fishing.phase === 'biting') {
    primaryLabel = '⚡ 黑漂咬钩！立即提竿刺鱼！';
    primaryStyle = 'from-rose-600 to-amber-500 animate-pulse';
  } else if (fishing.phase === 'reeling') {
    primaryLabel = '🎣 按住拉升绿区收线！';
    primaryStyle = 'from-emerald-600 to-teal-600';
  } else if (fishing.phase === 'caught') {
    primaryLabel = '再来一竿（按住蓄力）';
    primaryStyle = 'from-teal-600 to-emerald-600';
  } else if (fishing.phase === 'escaped') {
    primaryLabel = '鱼儿跑了 · 再抛一竿';
    primaryStyle = 'from-amber-600 to-orange-600';
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-40">
      {/* Top Status Banner */}
      <div
        className="pointer-events-auto absolute inset-x-0 top-0 flex flex-wrap items-center justify-center gap-1.5 px-3"
        style={{
          paddingTop: 'max(10px, var(--sat))',
          paddingLeft: 'max(12px, var(--sal))',
          paddingRight: 'max(12px, var(--sar))',
        }}
      >
        <div className="flex items-center gap-2 rounded-full border border-teal-800/20 bg-[#fbfdf9]/90 px-3 py-1 text-[11px] font-extrabold text-[#0f2926] shadow-lg backdrop-blur-md sm:px-4 sm:py-1.5 sm:text-xs">
          <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-black text-white">
            🎣 {isCompactMobile ? '邕江垂钓' : '3D 邕江实景垂钓'}
          </span>
          {!isCompactMobile && <span>{fishing.pierLabel}</span>}
          <span className="text-teal-900/25">|</span>
          <span className="text-teal-800">
            图鉴 {dexCount}/{totalSpecies}
          </span>
          <span className="text-teal-900/25">|</span>
          <span className="text-amber-700">{fishing.sessionCatches} 尾</span>
        </div>

        <button
          type="button"
          onClick={onOpenDex}
          className="cursor-pointer rounded-full border border-amber-500/40 bg-[#fffdf5]/92 px-3 py-1 text-[11px] font-black text-amber-900 shadow-md backdrop-blur-md transition hover:bg-amber-50 sm:px-3.5 sm:py-1.5 sm:text-xs"
        >
          📖 {isCompactMobile ? '图鉴' : '八桂渔获图鉴'}
        </button>

        <button
          type="button"
          onClick={onExitFishing}
          className="cursor-pointer rounded-full border border-teal-900/20 bg-white/92 px-3 py-1 text-[11px] font-black text-[#0f2926] shadow-md backdrop-blur-md transition hover:bg-rose-50 hover:text-rose-700 sm:px-3.5 sm:py-1.5 sm:text-xs"
        >
          {isCompactMobile ? '✕ 收竿' : '✕ 结束垂钓 (ESC)'}
        </button>
      </div>

      {/* Bite Alert Pulse */}
      {fishing.phase === 'biting' && (
        <div className="absolute inset-x-0 top-32 flex justify-center">
          <div className="rounded-2xl border-2 border-amber-300 bg-rose-600/92 px-5 py-2.5 text-center text-white shadow-2xl">
            <div className="text-base font-black">⚡ 猛然黑漂！鱼咬钩了！</div>
            <div className="mt-1 h-1.5 w-44 overflow-hidden rounded-full bg-black/30">
              <div
                className="h-full bg-amber-300 transition-[width] duration-75"
                style={{ width: `${Math.round(fishing.biteTimeLeft * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Right-Side Stardew/Fisch Style Tension Reel Bar */}
      {fishing.phase === 'reeling' && (
        <div
          className="pointer-events-auto absolute top-1/2 flex -translate-y-1/2 items-center gap-2.5 rounded-3xl border border-teal-800/25 bg-[#092226]/80 p-3 text-white shadow-2xl backdrop-blur-md sm:gap-3 sm:p-3.5"
          style={{ right: 'max(14px, var(--sar))' }}
        >
          {/* Capture Progress Column */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-[10px] font-black text-emerald-300">进度</span>
            <div className="relative h-40 w-3.5 overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/15 sm:h-60">
              <div
                className="absolute inset-x-0 bottom-0 rounded-full bg-gradient-to-t from-amber-400 via-emerald-400 to-teal-300"
                style={{ height: `${Math.round(fishing.captureProgress * 100)}%` }}
              />
            </div>
            <span className="font-mono text-[10px] font-black">
              {Math.round(fishing.captureProgress * 100)}%
            </span>
          </div>

          {/* Tension Zone + Fish Marker */}
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-[10px] font-black text-amber-300">
              {fishing.isBarOverlapping ? '稳住！' : '跟上鱼！'}
            </span>
            <div
              onPointerDown={(e) => {
                e.preventDefault();
                onSetReelHeld(true);
              }}
              onPointerUp={() => onSetReelHeld(false)}
              onPointerLeave={() => onSetReelHeld(false)}
              style={{ touchAction: 'none' }}
              className="relative h-40 w-12 cursor-pointer overflow-hidden rounded-2xl border-2 border-cyan-300/40 bg-gradient-to-b from-cyan-950/90 via-teal-950/90 to-slate-950/95 sm:h-60"
            >
              {/* Player Green Catch Bar */}
              <div
                className={[
                  'absolute inset-x-1 rounded-xl border-2 transition-colors',
                  fishing.isBarOverlapping
                    ? 'border-emerald-200 bg-emerald-400/65 shadow-[0_0_14px_rgba(52,211,153,0.7)]'
                    : 'border-amber-300/70 bg-amber-400/35',
                ].join(' ')}
                style={{
                  bottom: `${fishing.barPos * 100}%`,
                  height: `${fishing.barSize * 100}%`,
                }}
              />

              {/* Moving Fish Icon */}
              <div
                className="pointer-events-none absolute inset-x-0 flex -translate-y-1/2 items-center justify-center text-xl drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]"
                style={{ bottom: `${fishing.fishPos * 100}%` }}
              >
                {fishing.hooked?.icon ?? '🐟'}
              </div>
            </div>
            <span className="text-[10px] font-bold text-cyan-200">长按抬升</span>
          </div>
        </div>
      )}

      {/* Caught Celebration Card */}
      {fishing.phase === 'caught' && lastCatch && (
        <div className="pointer-events-auto absolute left-1/2 top-28 w-[min(92vw,370px)] -translate-x-1/2 rounded-3xl border-2 border-amber-400/70 bg-[#fbfdf9]/96 p-4 text-[#0f2926] shadow-2xl backdrop-blur-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-2xl shadow-inner">
                {lastCatch.icon}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-base font-black">{lastCatch.speciesName}</span>
                  <span
                    className={[
                      'rounded-full px-2 py-0.5 text-[10px] font-black',
                      RARITY_STYLES[lastCatch.rarity] ?? 'bg-teal-600 text-white',
                    ].join(' ')}
                  >
                    {lastCatch.rarityLabel}
                  </span>
                </div>
                <div className="mt-0.5 text-xs font-bold text-[#476661]">
                  {lastCatch.weightKg} kg · {lastCatch.lengthCm} cm
                  {lastCatch.isNewSpecies && (
                    <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-white">
                      NEW 图鉴
                    </span>
                  )}
                  {!lastCatch.isNewSpecies && lastCatch.isNewRecord && (
                    <span className="ml-1.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                      破纪录
                    </span>
                  )}
                </div>
              </div>
            </div>
            <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-black text-amber-800">
              🪙 +{lastCatch.deltaCoins}
            </span>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-[#476661]">{lastCatch.description}</p>

          {lastCatch.bonusVoucherCode && (
            <div className="mt-2 rounded-xl border border-emerald-500/35 bg-emerald-50 px-3 py-1.5 text-[11px] font-black text-emerald-900">
              🎉 彩蛋赠礼：已自动签发广旅模拟礼遇券（核销码 {lastCatch.bonusVoucherCode}），可在钱包扫码核销！
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={onContinueFishing}
              className="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 py-2 text-xs font-black text-white shadow-sm"
            >
              收进鱼篓 · 继续垂钓
            </button>
            <button
              type="button"
              onClick={onOpenDex}
              className="cursor-pointer rounded-xl border border-teal-800/20 bg-white px-3 py-2 text-xs font-extrabold text-teal-900 hover:bg-teal-50"
            >
              查看图鉴
            </button>
          </div>
        </div>
      )}

      {/* Bottom Interactive Cast / Strike / Reel Bar */}
      <div
        className="pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col items-center gap-1.5 px-4"
        style={{ paddingBottom: 'max(14px, var(--sab))' }}
      >
        {/* Charge Power Gauge */}
        {fishing.phase === 'charging' && (
          <div className="w-64 overflow-hidden rounded-full border border-white/60 bg-[#092226]/70 p-1 shadow-lg">
            <div
              className="h-2.5 rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-[width] duration-50"
              style={{ width: `${Math.round(fishing.chargePower * 100)}%` }}
            />
          </div>
        )}

        <div className="rounded-full bg-[#092226]/72 px-4 py-1 text-[11px] font-bold text-white shadow backdrop-blur-md">
          {fishing.statusHint}
        </div>

        <button
          type="button"
          onPointerDown={handlePrimaryPointerDown}
          onPointerUp={handlePrimaryPointerUp}
          onPointerCancel={handlePrimaryPointerUp}
          style={{ touchAction: 'none' }}
          className={[
            'cursor-pointer rounded-full bg-gradient-to-r px-7 py-3 text-sm font-black text-white shadow-2xl transition active:scale-95 select-none',
            primaryStyle,
          ].join(' ')}
        >
          {primaryLabel}
        </button>
      </div>
    </div>
  );
};
