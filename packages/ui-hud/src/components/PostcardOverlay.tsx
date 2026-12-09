import React, { useEffect } from 'react';
import { COSMETIC_CATALOG } from '@guanglv/shared-protocol';
import {
  useHudStore,
  type PhotoFilterId,
  type PhotoPoseId,
  type TimeOfDayId,
} from '../store';

export interface PostcardOverlayProps {
  onCapturePostcard: () => void;
  onExitPhotoMode: () => void;
  onChangePose: (pose: PhotoPoseId) => void;
  onChangeFov: (fov: number) => void;
  onChangeTimeOfDay?: (preset: TimeOfDayId) => void;
  onPurchaseCosmetic?: (itemId: string) => Promise<boolean>;
}

const POSE_OPTIONS: Array<{ id: PhotoPoseId; label: string }> = [
  { id: 'stand', label: '站立' },
  { id: 'wave', label: '挥手' },
  { id: 'cheer', label: '开心打卡' },
];

const FILTER_OPTIONS: Array<{ id: PhotoFilterId; label: string; cosmeticId?: string; price?: number }> = [
  { id: 'none', label: '原色' },
  { id: 'qinglv-film', label: '青绿胶片' },
  { id: 'warm-vintage', label: '暖金复古' },
  { id: 'fresh-bright', label: '通透日系' },
  ...COSMETIC_CATALOG.filter((c) => c.category === 'photo-filter').map((c) => ({
    id: c.value as PhotoFilterId,
    label: c.name,
    cosmeticId: c.id,
    price: c.priceCoins,
  })),
];

const TIME_OPTIONS: Array<{ id: TimeOfDayId; label: string }> = [
  { id: 'day', label: '晴昼' },
  { id: 'golden', label: '暖金' },
  { id: 'sunset', label: '日落' },
];

/**
 * Cultural-Tourism Free-Camera Photo Postcard Studio (Ghost of Tsushima / Genshin style):
 * - Locks player/vehicle movement while allowing 45m free-fly camera (WASD + E/Space + Q/C + drag look + wheel FOV)
 * - 3 avatar check-in poses, 4 live photographic filters, 3 time-of-day lighting presets, rule-of-thirds grid
 * - Captures & downloads HD PNG postcard with real Guanglv Logo, coordinates, timestamp & postmark stamp
 */
export const PostcardOverlay: React.FC<PostcardOverlayProps> = ({
  onCapturePostcard,
  onExitPhotoMode,
  onChangePose,
  onChangeFov,
  onChangeTimeOfDay,
  onPurchaseCosmetic,
}) => {
  const photoMode = useHudStore((s) => s.photoMode);
  const photoPose = useHudStore((s) => s.photoPose);
  const setPhotoPose = useHudStore((s) => s.setPhotoPose);
  const photoFilter = useHudStore((s) => s.photoFilter);
  const setPhotoFilter = useHudStore((s) => s.setPhotoFilter);
  const unlockedItems = useHudStore((s) => s.economy.unlockedItems);
  const photoGridVisible = useHudStore((s) => s.photoGridVisible);
  const togglePhotoGrid = useHudStore((s) => s.togglePhotoGrid);
  const photoFov = useHudStore((s) => s.photoFov);
  const timeOfDay = useHudStore((s) => s.timeOfDay);
  const setTimeOfDay = useHudStore((s) => s.setTimeOfDay);
  const telemetryMode = useHudStore((s) => s.telemetry.mode);
  const lastPostcardUrl = useHudStore((s) => s.lastPostcardUrl);

  useEffect(() => {
    if (!photoMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter') {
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
      {/* Rule-of-Thirds Composition Grid (九宫格构图辅助线) */}
      {photoGridVisible && (
        <div className="pointer-events-none fixed inset-0">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
        </div>
      )}

      {/* Minimalist Viewfinder Corner Brackets */}
      <div className="absolute left-6 top-6 h-8 w-8 rounded-tl-lg border-l-2 border-t-2 border-white/85 drop-shadow" />
      <div className="absolute right-6 top-6 h-8 w-8 rounded-tr-lg border-r-2 border-t-2 border-white/85 drop-shadow" />
      <div className="absolute bottom-6 left-6 h-8 w-8 rounded-bl-lg border-b-2 border-l-2 border-white/85 drop-shadow" />
      <div className="absolute bottom-6 right-6 h-8 w-8 rounded-br-lg border-b-2 border-r-2 border-white/85 drop-shadow" />

      {/* Top Framing Hint & Live Lens FOV */}
      <div className="absolute inset-x-0 top-5 flex justify-center px-3">
        <div className="flex items-center gap-2.5 rounded-full border border-teal-800/15 bg-[#fbfdf9]/86 px-4 py-1.5 text-xs font-bold text-[#0f2926] shadow-md backdrop-blur-md">
          <span>自由摄影模式</span>
          <span className="text-teal-900/25">|</span>
          <span className="hidden sm:inline">WASD 飞行 · E/Space 升 · Q/C 降 · 拖拽旋转 · 滚轮调焦</span>
          <span className="rounded-full bg-teal-600/12 px-2 py-0.5 font-mono text-[11px] font-extrabold text-teal-800">
            FOV {photoFov}°
          </span>
        </div>
      </div>

      {/* Bottom Studio Control Panel */}
      <div className="pointer-events-auto absolute inset-x-0 bottom-5 flex flex-col items-center gap-2.5 px-3">
        {/* Studio Options Strip: Poses, Filters, Time-of-Day, Grid & Lens Slider */}
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-teal-900/15 bg-[#fbfdf9]/88 px-3 py-2 text-[11px] font-bold text-[#0f2926] shadow-xl backdrop-blur-md">
          {telemetryMode === 'on-foot' && (
            <div className="flex items-center gap-1 border-r border-teal-900/12 pr-2">
              <span className="mr-0.5 text-[10px] text-[#476661]">姿势</span>
              {POSE_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPhotoPose(p.id);
                    onChangePose(p.id);
                  }}
                  className={[
                    'cursor-pointer rounded-full px-2.5 py-1 transition',
                    photoPose === p.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'hover:bg-teal-600/12 text-[#0f2926]',
                  ].join(' ')}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1 border-r border-teal-900/12 pr-2">
            <span className="mr-0.5 text-[10px] text-[#476661]">滤镜</span>
            {FILTER_OPTIONS.map((f) => {
              const locked = Boolean(f.cosmeticId && !unlockedItems.includes(f.cosmeticId));
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    if (locked && f.cosmeticId && onPurchaseCosmetic) {
                      void onPurchaseCosmetic(f.cosmeticId).then((ok) => {
                        if (ok) setPhotoFilter(f.id);
                      });
                      return;
                    }
                    setPhotoFilter(f.id);
                  }}
                  className={[
                    'cursor-pointer rounded-full px-2.5 py-1 transition',
                    photoFilter === f.id
                      ? 'bg-amber-500 text-white shadow-xs'
                      : locked
                        ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'hover:bg-teal-600/12 text-[#0f2926]',
                  ].join(' ')}
                >
                  {f.label}
                  {locked && f.price ? ` 🪙${f.price}` : ''}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 border-r border-teal-900/12 pr-2">
            <span className="mr-0.5 text-[10px] text-[#476661]">时段</span>
            {TIME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTimeOfDay(t.id);
                  onChangeTimeOfDay?.(t.id);
                }}
                className={[
                  'cursor-pointer rounded-full px-2 py-1 transition',
                  timeOfDay === t.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'hover:bg-teal-600/12 text-[#0f2926]',
                ].join(' ')}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[10px] text-[#476661]">
              <span>焦距</span>
              <input
                type="range"
                min={30}
                max={80}
                value={photoFov}
                onChange={(e) => onChangeFov(Number(e.target.value))}
                className="h-1.5 w-20 cursor-pointer accent-teal-600"
              />
            </label>
            <button
              type="button"
              onClick={togglePhotoGrid}
              className={[
                'cursor-pointer rounded-full px-2.5 py-1 transition',
                photoGridVisible
                  ? 'bg-teal-700/15 text-teal-900 ring-1 ring-teal-700/30'
                  : 'hover:bg-teal-600/10 text-[#476661]',
              ].join(' ')}
            >
              九宫格
            </button>
          </div>
        </div>

        {/* Shutter & Exit Row */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCapturePostcard}
            className="flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-teal-600 to-emerald-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-xl transition hover:scale-105 hover:brightness-105 active:scale-95"
          >
            <span>📷</span>
            <span>拍摄并下载广旅明信片</span>
            <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">Enter</span>
          </button>

          <button
            type="button"
            onClick={onExitPhotoMode}
            className="cursor-pointer rounded-full border border-teal-800/15 bg-[#fbfdf9]/90 px-4 py-2.5 text-xs font-bold text-[#0f2926] shadow-lg backdrop-blur-md transition hover:bg-white"
          >
            退出拍照 (P)
          </button>
        </div>
      </div>

      {/* Mini Preview Card after capture */}
      {lastPostcardUrl && (
        <div className="pointer-events-auto absolute bottom-32 left-6 hidden w-52 overflow-hidden rounded-2xl border-2 border-white bg-white shadow-2xl sm:block">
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
