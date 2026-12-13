import { StudioPanel } from './StudioPanel';
import React, { useEffect, useRef, useState } from 'react';
import {
  getCosmeticById,
  PHOTO_FILTER_CATALOG,
  TIME_PHASE_ORDER,
  TIME_PHASE_SPECS,
  WEATHER_KIND_ORDER,
  WEATHER_KIND_SPECS,
  type WorldEnvironmentControlPatch,
} from '@guanglv/shared-protocol';
import {
  useHudStore,
  type PhotoFilterId,
  type PhotoPoseId,
  type TimeOfDayId,
} from '../store';

export interface PostcardOverlayProps {
  onHide?: () => void;
  onCapturePostcard: () => void;
  onExitPhotoMode: () => void;
  onChangePose: (pose: PhotoPoseId) => void;
  onChangeFov: (fov: number) => void;
  onChangeTimeOfDay?: (preset: TimeOfDayId) => void;
  onUpdateEnvironment?: (patch: WorldEnvironmentControlPatch) => void;
  onPurchaseCosmetic?: (itemId: string) => Promise<boolean>;
  onPhotoTouchChange?: (strafe: number, forward: number, vertical: number) => void;
}

const POSE_OPTIONS: Array<{ id: PhotoPoseId; label: string }> = [
  { id: 'stand', label: '站立' },
  { id: 'wave', label: '挥手' },
  { id: 'cheer', label: '开心打卡' },
];

const FILTER_OPTIONS: Array<{ id: PhotoFilterId; label: string; cosmeticId?: string; price?: number }> =
  PHOTO_FILTER_CATALOG.map((f) => {
    const cosmetic = f.unlockItemId ? getCosmeticById(f.unlockItemId) : undefined;
    return {
      id: f.id,
      label: f.label,
      cosmeticId: cosmetic?.id,
      price: cosmetic?.priceCoins,
    };
  });

/**
 * Cultural-Tourism Free-Camera Photo Postcard Studio (Ghost of Tsushima / Genshin style):
 * - Desktop: WASD + E/Space + Q/C + drag look + wheel FOV
 * - Mobile: Left touch fly joystick + Right Ascend/Descend buttons + 1-finger drag look + 2-finger pinch FOV!
 */
export const PostcardOverlay: React.FC<PostcardOverlayProps> = ({
  onHide,
  onCapturePostcard,
  onExitPhotoMode,
  onChangePose,
  onChangeFov,
  onChangeTimeOfDay,
  onUpdateEnvironment,
  onPurchaseCosmetic,
  onPhotoTouchChange,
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
  const environment = useHudStore((s) => s.environment);
  const telemetryMode = useHudStore((s) => s.telemetry.mode);
  const lastPostcardUrl = useHudStore((s) => s.lastPostcardUrl);
  const isCompactMobile = useHudStore((s) => s.mobileUi.isCompactViewport);
  const isTouchDevice = useHudStore((s) => s.mobileUi.isTouchDevice);

  const flyBaseRef = useRef<HTMLDivElement | null>(null);
  const flyPointerId = useRef<number | null>(null);
  const flyState = useRef<{ strafe: number; forward: number; vertical: number }>({
    strafe: 0,
    forward: 0,
    vertical: 0,
  });
  const [flyKnob, setFlyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [vertPressed, setVertPressed] = useState<number>(0);

  const emitFly = () => {
    const s = flyState.current;
    onPhotoTouchChange?.(s.strafe, s.forward, s.vertical);
  };

  useEffect(() => {
    if (!photoMode) {
      flyState.current = { strafe: 0, forward: 0, vertical: 0 };
      setFlyKnob({ x: 0, y: 0 });
      setVertPressed(0);
      onPhotoTouchChange?.(0, 0, 0);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' && !e.repeat && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        onCapturePostcard();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        onExitPhotoMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [photoMode, onCapturePostcard, onExitPhotoMode, onPhotoTouchChange]);

  if (!photoMode) return null;

  if (!isCompactMobile) return <StudioPanel onHide={onHide} onCapturePostcard={onCapturePostcard}
    onExitPhotoMode={onExitPhotoMode} onChangePose={onChangePose} onChangeFov={onChangeFov}
    onPurchaseCosmetic={onPurchaseCosmetic} />;

  const showTouchFlyControls = isCompactMobile || isTouchDevice;
  const flyMaxR = 30;

  const updateFlyStick = (clientX: number, clientY: number) => {
    const el = flyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > flyMaxR) {
      dx = (dx / dist) * flyMaxR;
      dy = (dy / dist) * flyMaxR;
    }
    setFlyKnob({ x: dx, y: dy });
    flyState.current.strafe = dx / flyMaxR;
    flyState.current.forward = -dy / flyMaxR;
    emitFly();
  };

  const setVertical = (v: number) => {
    flyState.current.vertical = v;
    setVertPressed(v);
    emitFly();
  };

  return (
    <div className="touch-camera pointer-events-none fixed inset-0 z-40">
      {/* Rule-of-Thirds Composition Grid */}
      {photoGridVisible && (
        <div className="pointer-events-none fixed inset-0">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/28 shadow-[0_0_2px_rgba(0,0,0,0.3)]" />
        </div>
      )}

      {/* Minimalist Viewfinder Corner Brackets */}
      {!isCompactMobile && (
        <>
          <div className="absolute left-6 top-6 h-8 w-8 rounded-tl-lg border-l-2 border-t-2 border-white/85 drop-shadow" />
          <div className="absolute right-6 top-6 h-8 w-8 rounded-tr-lg border-r-2 border-t-2 border-white/85 drop-shadow" />
          <div className="absolute bottom-6 left-6 h-8 w-8 rounded-bl-lg border-b-2 border-l-2 border-white/85 drop-shadow" />
          <div className="absolute bottom-6 right-6 h-8 w-8 rounded-br-lg border-b-2 border-r-2 border-white/85 drop-shadow" />
        </>
      )}

      {/* Top Framing Hint & Live Lens FOV */}
      <div
        className="absolute inset-x-0 top-0 flex justify-center px-3"
        style={{ paddingTop: 'max(10px, var(--sat))' }}
      >
        <div className="flex items-center gap-2 rounded-full border border-teal-800/15 bg-[#fbfdf9]/86 px-3.5 py-1 text-[11px] font-bold text-[#0f2926] shadow-md backdrop-blur-md sm:px-4 sm:py-1.5 sm:text-xs">
          <span>自由摄影</span>
          <span className="text-teal-900/25">|</span>
          {showTouchFlyControls ? (
            <span className="text-[#476661]">单指转向 · 双指变焦 · 左摇杆飞行</span>
          ) : (
            <span className="hidden sm:inline">WASD 飞行 · E/Space 升 · Q/C 降 · 拖拽旋转 · 滚轮调焦</span>
          )}
          <span className="rounded-full bg-teal-600/12 px-2 py-0.5 font-mono text-[10px] font-extrabold text-teal-800">
            FOV {photoFov}°
          </span>
        </div>
      </div>

      {/* Mobile Touch Free-Fly Controls (Left mini joystick + Right Ascend/Descend) */}
      {showTouchFlyControls && (
        <>
          <div
            ref={flyBaseRef}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              flyPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateFlyStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (flyPointerId.current !== e.pointerId) return;
              e.preventDefault();
              updateFlyStick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (flyPointerId.current !== e.pointerId) return;
              flyPointerId.current = null;
              setFlyKnob({ x: 0, y: 0 });
              flyState.current.strafe = 0;
              flyState.current.forward = 0;
              emitFly();
            }}
            onPointerCancel={() => {
              flyPointerId.current = null;
              setFlyKnob({ x: 0, y: 0 });
              flyState.current.strafe = 0;
              flyState.current.forward = 0;
              emitFly();
            }}
            className="pointer-events-auto fixed z-40 flex h-20 w-20 touch-none items-center justify-center rounded-full border border-white/40 bg-slate-950/38 shadow-lg backdrop-blur-sm"
            style={{
              left: 'max(14px, var(--sal))',
              bottom: 'calc(max(10px, var(--sab)) + 106px)',
            }}
          >
            <div
              className="pointer-events-none flex h-9 w-9 items-center justify-center rounded-full border border-teal-200/80 bg-teal-500/80 text-[9px] font-black text-white shadow"
              style={{ transform: `translate3d(${flyKnob.x}px, ${flyKnob.y}px, 0)` }}
            >
              飞行
            </div>
          </div>

          <div
            className="pointer-events-auto fixed z-40 flex flex-col gap-2"
            style={{
              right: 'max(14px, var(--sar))',
              bottom: 'calc(max(10px, var(--sab)) + 106px)',
            }}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setVertical(1);
              }}
              onPointerUp={() => setVertical(0)}
              onPointerCancel={() => setVertical(0)}
              className={[
                'flex h-11 w-11 touch-none items-center justify-center rounded-full border text-xs font-black shadow-md backdrop-blur-sm transition',
                vertPressed > 0
                  ? 'scale-95 border-teal-200 bg-teal-500 text-white'
                  : 'border-white/35 bg-slate-950/42 text-white',
              ].join(' ')}
            >
              ▲
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setVertical(-1);
              }}
              onPointerUp={() => setVertical(0)}
              onPointerCancel={() => setVertical(0)}
              className={[
                'flex h-11 w-11 touch-none items-center justify-center rounded-full border text-xs font-black shadow-md backdrop-blur-sm transition',
                vertPressed < 0
                  ? 'scale-95 border-teal-200 bg-teal-500 text-white'
                  : 'border-white/35 bg-slate-950/42 text-white',
              ].join(' ')}
            >
              ▼
            </button>
          </div>
        </>
      )}

      {/* Bottom Studio Control Panel */}
      <div
        className="pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-3"
        style={{
          paddingBottom: 'max(10px, var(--sab))',
          paddingLeft: 'max(12px, var(--sal))',
          paddingRight: 'max(12px, var(--sar))',
        }}
      >
        {/* Studio Options Strip (always single sleek horizontally-scrollable row on mobile/tablet!) */}
        <div
          className={[
            'no-scrollbar flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto whitespace-nowrap rounded-2xl border border-teal-900/15 bg-[#fbfdf9]/88 px-3 py-1.5 text-[11px] font-bold text-[#0f2926] shadow-xl backdrop-blur-md',
            isCompactMobile ? '' : 'lg:flex-wrap lg:justify-center lg:py-2',
          ].join(' ')}
        >
          {telemetryMode === 'on-foot' && (
            <div className="flex shrink-0 items-center gap-1 border-r border-teal-900/12 pr-2">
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

          <div className="flex shrink-0 items-center gap-1 border-r border-teal-900/12 pr-2">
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

          {onUpdateEnvironment && <>
          <div className="flex shrink-0 items-center gap-1 border-r border-teal-900/12 pr-2">
            <span className="mr-0.5 text-[10px] text-[#476661]">天色</span>
            {TIME_PHASE_ORDER.map((pid) => {
              const spec = TIME_PHASE_SPECS[pid];
              const active = environment.phaseId === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => {
                    onUpdateEnvironment({ phaseId: pid, timeMode: 'paused' });
                  }}
                  className={[
                    'cursor-pointer rounded-full px-2 py-1 transition',
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'hover:bg-teal-600/12 text-[#0f2926]',
                  ].join(' ')}
                >
                  {spec.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1 border-r border-teal-900/12 pr-2">
            <span className="mr-0.5 text-[10px] text-[#476661]">天气</span>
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
                    'cursor-pointer rounded-full px-2 py-1 transition',
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'hover:bg-teal-600/12 text-[#0f2926]',
                  ].join(' ')}
                >
                  {spec.icon} {spec.shortLabel}
                </button>
              );
            })}
          </div>

          </>}
          <div className="flex shrink-0 items-center gap-2">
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
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onCapturePostcard}
            className="flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-teal-600 to-emerald-600 px-5 py-2 text-xs font-extrabold text-white shadow-xl transition hover:scale-105 active:scale-95 sm:px-6 sm:py-2.5 sm:text-sm"
          >
            <span>📷</span>
            <span>{isCompactMobile ? '拍摄明信片' : '拍摄并下载广旅明信片'}</span>
            {!isCompactMobile && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">Enter</span>
            )}
          </button>

          <button
            type="button"
            onClick={onExitPhotoMode}
            className="cursor-pointer rounded-full border border-teal-800/15 bg-[#fbfdf9]/90 px-4 py-2 text-xs font-bold text-[#0f2926] shadow-lg backdrop-blur-md transition hover:bg-white sm:py-2.5"
          >
            {isCompactMobile ? '退出' : '退出拍照 (P)'}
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
