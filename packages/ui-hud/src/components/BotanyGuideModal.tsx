import React from 'react';
import { useHudStore } from '../store';

export interface BotanyGuideModalProps {
  onClose: () => void;
}

export const BotanyGuideModal: React.FC<BotanyGuideModalProps> = ({ onClose }) => {
  const guide = useHudStore((s) => s.activeBotanyGuide);
  const unlockedIds = useHudStore((s) => s.unlockedBotanyIds);

  if (!guide) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-emerald-400/40 bg-[#f8fdf9] text-[#0f2926] shadow-2xl">
        <div
          className="px-6 py-4 text-white"
          style={{
            background: `linear-gradient(135deg, ${guide.accentColor}, #065f46)`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold">
              🌿 通灵大峡谷 · 四维植物研学 ({unlockedIds.length}/4)
            </span>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-black/20 px-2.5 py-1 text-xs font-bold hover:bg-black/35"
            >
              ✕ 关闭
            </button>
          </div>
          <h3 className="mt-2 text-xl font-black">{guide.title}</h3>
          <p className="text-xs text-emerald-50/90 italic">
            {guide.latinName} · {guide.eraTag}
          </p>
        </div>

        <div className="p-6">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900">
            🛡️ {guide.protectionLevel}
          </div>

          <p className="mt-3 text-sm leading-relaxed text-slate-700">{guide.summary}</p>

          <ul className="mt-4 space-y-2">
            {guide.highlights.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 rounded-xl bg-emerald-50/90 px-3 py-2 text-xs font-medium text-emerald-950"
              >
                <span className="mt-0.5 text-emerald-600">✦</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl bg-emerald-700 px-5 py-2.5 text-xs font-black text-white shadow hover:bg-emerald-600 active:scale-95"
            >
              继续探索通灵大峡谷
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
