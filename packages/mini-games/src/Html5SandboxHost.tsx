import React, { useEffect, useRef, useState } from 'react';
import type { MiniGameSlotId, MiniGameWidgetProps } from './types';

export interface Html5SandboxMessage {
  type: 'guanglv-minigame:score' | 'guanglv-minigame:complete' | 'guanglv-minigame:close';
  score?: number;
  rewardCoins?: number;
  summary?: string;
}

export interface Html5SandboxHostProps extends MiniGameWidgetProps {
  gameId: MiniGameSlotId;
  title: string;
  src: string;
}

/**
 * Controlled single-file H5 mini-game extension shell.
 * - Strict `event.origin` AND `event.source === iframe.contentWindow` verification
 * - Stable event listener using `liveScoreRef` (no re-subscription per score tick)
 * - Anti-spam submission lock & zero-score guard (prevents 0-score coin farming!)
 */
export const Html5SandboxHost: React.FC<Html5SandboxHostProps> = ({
  gameId,
  title,
  src,
  onScore,
  onComplete,
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const liveScoreRef = useRef(0);
  const submittedRef = useRef(false);
  const [liveScore, setLiveScore] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    submittedRef.current = false;
    liveScoreRef.current = 0;
    setLiveScore(0);
    setSubmitted(false);
  }, [gameId, src]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin) return;
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      if (!event.data || typeof event.data !== 'object') return;
      const msg = event.data as Partial<Html5SandboxMessage>;
      if (msg.type === 'guanglv-minigame:score' && typeof msg.score === 'number') {
        const s = Math.max(0, Math.round(msg.score));
        liveScoreRef.current = s;
        setLiveScore(s);
        onScore(s);
      } else if (msg.type === 'guanglv-minigame:complete') {
        if (submittedRef.current) return;
        const s = Math.max(0, Math.round(msg.score ?? liveScoreRef.current));
        if (s <= 0) return;
        submittedRef.current = true;
        setSubmitted(true);
        const coins = Math.max(
          5,
          Math.min(120, Math.round(msg.rewardCoins ?? Math.max(10, Math.floor(s / 45))))
        );
        onComplete({
          gameId,
          score: s,
          rewardCoins: coins,
          summary: msg.summary ?? `《${title}》H5 沙箱得分 ${s}`,
        });
      } else if (msg.type === 'guanglv-minigame:close') {
        onClose();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [gameId, onClose, onComplete, onScore, title]);

  const handleManualSubmit = () => {
    if (submittedRef.current || liveScoreRef.current <= 0) return;
    submittedRef.current = true;
    setSubmitted(true);
    const s = liveScoreRef.current;
    const coins = Math.max(10, Math.min(120, Math.floor(s / 40) + 10));
    onComplete({
      gameId,
      score: s,
      rewardCoins: coins,
      summary: `《${title}》主动结算得分 ${s}`,
    });
  };

  return (
    <div className="flex h-full w-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-800/15 bg-teal-50/70 px-3.5 py-2 text-xs font-bold text-teal-950">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-teal-700 px-2 py-0.5 text-[10px] font-black text-white">
            Html5SandboxHost · postMessage 协议
          </span>
          <span>当前实时分：{liveScore}</span>
        </div>
        <button
          type="button"
          disabled={submitted || liveScore <= 0}
          onClick={handleManualSubmit}
          className="cursor-pointer rounded-full bg-amber-500 px-3 py-1 text-[11px] font-black text-white shadow-xs transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {submitted ? '已结算入账 ✓' : liveScore <= 0 ? '游玩得分后可领币' : '结算领币'}
        </button>
      </div>

      <div className="relative min-h-[420px] flex-1 overflow-hidden rounded-2xl border border-teal-900/15 bg-[#f7fbf9]">
        {!loaded && (
          <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-teal-800">
            正在加载受控静态 H5 沙箱…
          </div>
        )}
        <iframe
          ref={iframeRef}
          title={title}
          src={src}
          sandbox="allow-scripts allow-same-origin"
          onLoad={() => setLoaded(true)}
          className="h-full min-h-[420px] w-full border-0"
        />
      </div>
    </div>
  );
};
