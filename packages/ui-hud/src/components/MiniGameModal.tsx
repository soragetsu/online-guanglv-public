import React, { useCallback, useEffect, useState } from 'react';
import {
  getMiniGamePlugin,
  Html5SandboxHost,
  type MiniGameResult,
} from '@guanglv/mini-games';
import { useHudStore } from '../store';

export interface MiniGameSettlementOutcome {
  deltaCoins?: number;
  message?: string;
}

export interface MiniGameModalProps {
  onComplete: (
    result: MiniGameResult
  ) => Promise<MiniGameSettlementOutcome | void> | MiniGameSettlementOutcome | void;
  onClose: () => void;
}

/**
 * Unified zero-copyright-risk plugin modal container for 《网上广旅》 mini-games.
 * Supports both native React widgets (`fruit-merge`, `bagui-match3`, `drum-tower-stack`)
 * and controlled static H5 sandbox plugins (`Html5SandboxHost`).
 */
export const MiniGameModal: React.FC<MiniGameModalProps> = ({ onComplete, onClose }) => {
  const active = useHudStore((s) => s.activeMiniGame);
  const currentWorld = useHudStore((s) => s.currentWorld);
  const economy = useHudStore((s) => s.economy);
  const [liveScore, setLiveScore] = useState(0);
  const [lastRewardToast, setLastRewardToast] = useState<string | null>(null);

  useEffect(() => {
    setLiveScore(0);
    setLastRewardToast(null);
  }, [active?.gameId]);

  const handleScore = useCallback((s: number) => {
    setLiveScore(s);
  }, []);

  const handleComplete = useCallback(
    async (res: MiniGameResult) => {
      const outcome = await onComplete(res);
      const credited = outcome?.deltaCoins ?? res.rewardCoins;
      setLastRewardToast(
        outcome?.message ?? `已入账 +${credited} 广旅币 · 得分 ${res.score}`
      );
    },
    [onComplete]
  );

  if (!active) return null;
  const plugin = getMiniGamePlugin(active.gameId);
  if (!plugin || plugin.manifest.hostMode === 'world-3d') return null;

  const Widget = plugin.Component;
  const isZeroWrapperH5 =
    !Widget && plugin.manifest.hostMode === 'h5-sandbox' && Boolean(plugin.manifest.sandboxUrl);
  if (!Widget && !isZeroWrapperH5) return null;
  const prevBest = economy.miniGameScores?.[plugin.manifest.id]?.bestScore ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#092226]/58 p-2 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-teal-700/25 bg-[#fbfdf9]/98 text-[#0f2926] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-teal-900/10 bg-gradient-to-r from-[#effaf7] to-[#fffbeb] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xl text-white shadow-sm"
              style={{ backgroundColor: plugin.manifest.accentColor }}
            >
              {plugin.manifest.icon}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="truncate text-sm font-black sm:text-base">{plugin.manifest.title}</h2>
                <span className="rounded-full bg-teal-600/12 px-2 py-0.5 text-[10px] font-black text-teal-800">
                  {plugin.manifest.spdxLicense}
                </span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-800">
                  🪙 {economy.coins}
                </span>
              </div>
              <div className="truncate text-[11px] font-semibold text-[#476661]">
                📍 {plugin.manifest.landmarkName} · {plugin.manifest.rewardHint}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="退出小游戏"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-teal-900/12 bg-white text-sm font-bold text-[#0f2926] transition hover:bg-rose-50 hover:text-rose-700"
          >
            ✕
          </button>
        </div>

        {/* Settlement Banner */}
        {lastRewardToast && (
          <div className="flex items-center justify-between bg-emerald-600 px-4 py-1.5 text-xs font-black text-white">
            <span>🎉 {lastRewardToast}（已同步至广旅币账本）</span>
            <button
              type="button"
              onClick={() => setLastRewardToast(null)}
              className="cursor-pointer text-white/85 hover:text-white"
            >
              知道了
            </button>
          </div>
        )}

        {/* Active Plugin Stage */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {isZeroWrapperH5 && plugin.manifest.sandboxUrl ? (
            <Html5SandboxHost
              gameId={plugin.manifest.id}
              title={plugin.manifest.title}
              src={plugin.manifest.sandboxUrl}
              context={{
                worldId: currentWorld?.id ?? 'world-hub-port',
                interactableId: active.interactableId,
                bestScore: prevBest,
                payload: active.payload,
              }}
              onScore={handleScore}
              onComplete={handleComplete}
              onClose={onClose}
            />
          ) : Widget ? (
            <Widget
              context={{
                worldId: currentWorld?.id ?? 'world-hub-port',
                interactableId: active.interactableId,
                bestScore: prevBest,
                payload: active.payload,
              }}
              onScore={handleScore}
              onComplete={handleComplete}
              onClose={onClose}
            />
          ) : null}
        </div>

        {/* Compact Footer */}
        <div className="flex items-center justify-between border-t border-teal-900/10 bg-white/85 px-4 py-2 text-[11px] font-bold text-[#476661] sm:px-5">
          <span>当前实时分：{liveScore} · 历史最高：{Math.max(liveScore, prevBest)}</span>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-teal-800/20 px-3 py-1 text-[11px] font-extrabold text-teal-900 hover:bg-teal-50"
          >
            返回 3D 开放世界 (ESC)
          </button>
        </div>
      </div>
    </div>
  );
};
