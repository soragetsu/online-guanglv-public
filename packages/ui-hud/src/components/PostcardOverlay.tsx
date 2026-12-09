import React, { useEffect } from 'react';
import { useHudStore } from '../store';

export interface PostcardOverlayProps {
  onCapturePostcard: () => void;
  onExitPhotoMode: () => void;
}

/**
 * Cultural-Tourism Photo Postcard Mode (拍照明信片模式):
 * - Hides ALL regular HUD so player gets a pure unobstructed viewfinder;
 * - Allows free 360° mouse orbit + scroll zoom to frame Guanglv landmarks;
 * - Captures & downloads an HD PNG postcard stamped with the real official Guanglv Logo,
 *   live world coordinates, timestamp & "我在网上广旅打卡" souvenir border.
 */
export const PostcardOverlay: React.FC<PostcardOverlayProps> = ({
  onCapturePostcard,
  onExitPhotoMode,
}) => {
  const photoMode = useHudStore((s) => s.photoMode);
  const lastPostcardUrl = useHudStore((s) => s.lastPostcardUrl);

  useEffect(() => {
    if (!photoMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        onCapturePostcard();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        onExitPhotoMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photoMode, onCapturePostcard, onExitPhotoMode]);

  if (!photoMode) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-40">
      {/* Subtle Minimalist Viewfinder Corner Brackets */}
      <div className="absolute left-6 top-6 h-8 w-8 rounded-tl-lg border-l-2 border-t-2 border-white/80 drop-shadow" />
      <div className="absolute right-6 top-6 h-8 w-8 rounded-tr-lg border-r-2 border-t-2 border-white/80 drop-shadow" />
      <div className="absolute bottom-6 left-6 h-8 w-8 rounded-bl-lg border-b-2 border-l-2 border-white/80 drop-shadow" />
      <div className="absolute bottom-6 right-6 h-8 w-8 rounded-br-lg border-b-2 border-r-2 border-white/80 drop-shadow" />

      {/* Top Subtle Framing Hint */}
      <div className="absolute inset-x-0 top-5 flex justify-center px-3">
        <div className="rounded-full border border-teal-800/15 bg-[#fbfdf9]/82 px-4 py-1.5 text-xs font-bold text-[#0f2926] shadow-md backdrop-blur-md">
          明信片取景模式 · 移动鼠标自由构图 · 滚轮调焦
        </div>
      </div>

      {/* Bottom Shutter Bar */}
      <div className="pointer-events-auto absolute inset-x-0 bottom-6 flex items-center justify-center gap-3 px-4">
        <button
          type="button"
          onClick={onCapturePostcard}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-teal-600 to-emerald-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-xl transition hover:scale-105 hover:brightness-105 active:scale-95"
        >
          <span>📷</span>
          <span>拍摄并下载广旅明信片</span>
          <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">Space</span>
        </button>

        <button
          type="button"
          onClick={onExitPhotoMode}
          className="cursor-pointer rounded-full border border-teal-800/15 bg-[#fbfdf9]/88 px-4 py-2.5 text-xs font-bold text-[#0f2926] shadow-lg backdrop-blur-md transition hover:bg-white"
        >
          退出拍照 (P)
        </button>
      </div>

      {/* Mini Preview Card after capture */}
      {lastPostcardUrl && (
        <div className="pointer-events-auto absolute bottom-20 left-6 hidden w-56 overflow-hidden rounded-2xl border-2 border-white bg-white shadow-2xl sm:block">
          <img src={lastPostcardUrl} alt="最新明信片" className="w-full object-cover" />
          <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold text-[#0f2926]">
            <span>已生成高清明信片</span>
            <a
              href={lastPostcardUrl}
              download={`guanglv-postcard-${Date.now()}.png`}
              className="text-teal-700 underline hover:text-teal-900"
            >
              重新下载
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
