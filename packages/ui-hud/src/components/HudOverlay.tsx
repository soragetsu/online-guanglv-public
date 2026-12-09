import React from 'react';
import { useHudStore, type PhotoPoseId, type TimeOfDayId } from '../store';
import { CarNavBar } from './CarNavBar';
import { DaylightBloomOverlay } from './DaylightBloomOverlay';
import { ExhibitionModal } from './ExhibitionModal';
import { PostcardOverlay } from './PostcardOverlay';
import { SpeedometerHud } from './SpeedometerHud';
import { TunnelNavBanner } from './TunnelNavBanner';
import { VirtualJoystick } from './VirtualJoystick';

export interface HudOverlayProps {
  onSelectWorld: (worldId: string) => void;
  onStickChange: (x: number, y: number) => void;
  onActionChange: (action: 'boost' | 'handbrake' | 'horn', pressed: boolean) => void;
  onToggleInteract: () => void;
  onResetVehicle: () => void;
  onToggleMute: () => void;
  onToggleBgmMute?: () => void;
  onNextBgmTrack?: () => void;
  onTogglePhotoMode: () => void;
  onCapturePostcard: () => void;
  onChangePhotoPose: (pose: PhotoPoseId) => void;
  onChangePhotoFov: (fov: number) => void;
  onChangeTimeOfDay?: (preset: TimeOfDayId) => void;
  onCloseExhibition: () => void;
  onStampEarned: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  onSelectWorld,
  onStickChange,
  onActionChange,
  onToggleInteract,
  onResetVehicle,
  onToggleMute,
  onToggleBgmMute,
  onNextBgmTrack,
  onTogglePhotoMode,
  onCapturePostcard,
  onChangePhotoPose,
  onChangePhotoFov,
  onChangeTimeOfDay,
  onCloseExhibition,
  onStampEarned,
}) => {
  const currentWorld = useHudStore((s) => s.currentWorld);
  const telemetry = useHudStore((s) => s.telemetry);
  const nearestPortal = telemetry.nearestPortal;
  const nearbyVehicle = telemetry.nearbyVehicle;
  const nearbyInteractable = telemetry.nearbyInteractable;
  const perfStats = useHudStore((s) => s.perfStats);
  const debugVisible = useHudStore((s) => s.debugVisible);
  const pointerLocked = useHudStore((s) => s.pointerLocked);
  const photoMode = useHudStore((s) => s.photoMode);
  const exhibitionOpen = useHudStore((s) => s.exhibitionOpen);
  const hqStamped = useHudStore((s) => s.hqStamped);
  const stampedCount = useHudStore((s) => s.stampedLandmarks.length);
  const audioMuted = useHudStore((s) => s.audioMuted);
  const bgmMuted = useHudStore((s) => s.bgmMuted);
  const bgmTrackName = useHudStore((s) => s.bgmTrackName);
  const timeOfDay = useHudStore((s) => s.timeOfDay);
  const toastMessage = useHudStore((s) => s.toastMessage);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const toggleTouchControls = useHudStore((s) => s.toggleTouchControls);
  const isReady = useHudStore((s) => s.isReady);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const isDriving = telemetry.mode === 'driving';

  return (
    <>
      {/* Regular Minimalist Cultural-Tourism HUD (hidden in Photo Postcard Mode!) */}
      {!photoMode && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3 sm:p-4">
          {/* Top-Left: Compact Official Guanglv Brand Capsule */}
          <div className="flex flex-col gap-1.5">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-teal-900/12 bg-[#fbfdf9]/84 py-1.5 pl-2 pr-3.5 text-[#0f2926] shadow-[0_8px_24px_rgba(15,41,38,0.12)] backdrop-blur-md">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-teal-700/15 bg-white p-1 shadow-xs">
                <img
                  src="/assets/logos/guanglv-group.png"
                  alt="广旅集团"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black tracking-wide text-[#0f2926]">
                    网上广旅
                  </span>
                  {(hqStamped || stampedCount > 0) && (
                    <span className="rounded-full bg-emerald-600/15 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-800">
                      护照 {stampedCount}/6
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-semibold text-[#476661]">
                  {currentWorld ? currentWorld.name : '正在进入…'}
                </div>
              </div>
            </div>

            {/* Nearest Expressway Gantry Cue (only when approaching < 260m) */}
            {!inTunnel && nearestPortal && nearestPortal.distanceM <= 260 && (
              <div className="flex w-fit items-center gap-1.5 rounded-full border border-emerald-700/20 bg-[#f0fdf7]/88 px-3 py-1 text-[11px] text-emerald-950 shadow-sm backdrop-blur-md">
                <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                  {nearestPortal.roadCode}
                </span>
                <span className="font-bold">
                  {nearestPortal.distanceM}m · {nearestPortal.title}
                </span>
              </div>
            )}
          </div>

          {/* Top-Center: Lightweight Pointer-Lock Status Pill */}
          {pointerLocked && !exhibitionOpen && (
            <div className="hidden rounded-full border border-teal-800/15 bg-[#fbfdf9]/82 px-3.5 py-1.5 text-[11px] font-bold text-[#0f2926] shadow-md backdrop-blur-md md:flex md:items-center md:gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
              <span>沉浸视角已锁定 · 按 ESC 或按住 Alt 呼出鼠标</span>
            </div>
          )}

          {/* Top-Right: Minimalist Action Icons + Hidden-by-Default F3 Debug Telemetry */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5 rounded-full border border-teal-900/12 bg-[#fbfdf9]/86 p-1 text-[#0f2926] shadow-[0_8px_24px_rgba(15,41,38,0.12)] backdrop-blur-md">
              <button
                type="button"
                onClick={onToggleMute}
                title={audioMuted ? '开启环境与驾驶音效' : '一键静音'}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-teal-800 transition hover:bg-teal-600/12"
                aria-label={audioMuted ? '取消静音' : '静音'}
              >
                {audioMuted ? (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleBgmMute}
                title={bgmMuted ? `开启背景音乐（${bgmTrackName}）` : `暂停背景音乐（${bgmTrackName}）`}
                className={[
                  'flex h-8 cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-bold transition',
                  bgmMuted
                    ? 'text-slate-400 hover:bg-teal-600/10'
                    : 'text-teal-800 hover:bg-teal-600/12',
                ].join(' ')}
              >
                <span>{bgmMuted ? '🎵×' : '🎵'}</span>
                <span className="hidden lg:inline">{bgmTrackName}</span>
              </button>

              <button
                type="button"
                onClick={onNextBgmTrack}
                title="切换背景音乐曲目"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[11px] font-bold text-teal-800 transition hover:bg-teal-600/12"
                aria-label="切换 BGM 曲目"
              >
                ⏭
              </button>

              <button
                type="button"
                onClick={() => {
                  const order: TimeOfDayId[] = ['day', 'golden', 'sunset'];
                  const next = order[(order.indexOf(timeOfDay) + 1) % order.length];
                  onChangeTimeOfDay?.(next);
                }}
                title="切换南宁光影时段（晴昼 / 暖金 / 邕江日落）"
                className="flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-500/15"
              >
                <span>{timeOfDay === 'day' ? '☀️' : timeOfDay === 'golden' ? '🌤️' : '🌇'}</span>
                <span className="hidden sm:inline">
                  {timeOfDay === 'day' ? '晴昼' : timeOfDay === 'golden' ? '暖金' : '日落'}
                </span>
              </button>

              <button
                type="button"
                onClick={onTogglePhotoMode}
                title="拍照明信片模式 (P)"
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-bold text-teal-900 transition hover:bg-teal-600/12"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-teal-700" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span className="hidden sm:inline">明信片</span>
              </button>

              <button
                type="button"
                onClick={onResetVehicle}
                title="返回广旅总部广场 (R)"
                className="flex h-8 cursor-pointer items-center rounded-full px-2.5 text-xs font-bold text-[#0f2926] transition hover:bg-teal-600/12"
              >
                广场
              </button>

              <button
                type="button"
                onClick={toggleTouchControls}
                title="切换触控摇杆"
                className={[
                  'flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition sm:hidden',
                  touchVisible ? 'bg-teal-600 text-white' : 'text-teal-800 hover:bg-teal-600/12',
                ].join(' ')}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            </div>

            {/* Technical Performance Telemetry — HIDDEN BY DEFAULT, toggled by F3 or ?debug=1 */}
            {debugVisible && (
              <div className="flex items-center gap-2 rounded-full border border-teal-900/15 bg-[#fbfdf9]/90 px-3 py-1 font-mono text-[11px] font-semibold text-[#0f2926] shadow-sm backdrop-blur-md">
                <span className="text-emerald-700">{perfStats.fps} FPS</span>
                <span className="text-teal-900/25">|</span>
                <span>DC {perfStats.drawCalls}</span>
                <span className="text-teal-900/25">|</span>
                <span>{(perfStats.triangles / 1000).toFixed(1)}k tris</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Context Interaction Floating Pill ([F] Exhibition Hall OR [F] Vehicle) */}
      {!photoMode && !inTunnel && !exhibitionOpen && isReady && (nearbyInteractable || nearbyVehicle) && !isDriving && (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-3">
          {nearbyInteractable ? (
            <button
              type="button"
              onClick={onToggleInteract}
              className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-full border border-amber-500/45 bg-[#fbfdf9]/92 px-4 py-2 text-xs font-extrabold text-[#0f2926] shadow-[0_10px_28px_rgba(15,41,38,0.18)] backdrop-blur-md transition hover:scale-105 active:scale-95 sm:text-sm"
            >
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-1.5 font-mono text-xs font-black text-white">
                F
              </span>
              <span>{nearbyInteractable.label}</span>
            </button>
          ) : nearbyVehicle ? (
            <button
              type="button"
              onClick={onToggleInteract}
              className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-full border border-teal-600/35 bg-[#fbfdf9]/92 px-4 py-2 text-xs font-extrabold text-[#0f2926] shadow-[0_10px_28px_rgba(15,41,38,0.18)] backdrop-blur-md transition hover:scale-105 active:scale-95 sm:text-sm"
            >
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-teal-600 px-1.5 font-mono text-xs font-black text-white">
                F
              </span>
              <span>驾驶 · {nearbyVehicle.name}</span>
              <span className="text-[11px] font-semibold text-teal-700">
                {nearbyVehicle.distanceM}m
              </span>
            </button>
          ) : null}
        </div>
      )}

      {/* Lightweight Toast Notification */}
      {toastMessage && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4">
          <div className="rounded-full border border-teal-600/25 bg-[#fbfdf9]/95 px-4 py-2 text-xs font-extrabold text-teal-900 shadow-lg backdrop-blur-md">
            {toastMessage}
          </div>
        </div>
      )}

      {/* Bright Cultural-Tourism Boot Screen */}
      {!isReady && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#e0f5f9] via-[#f4faf8] to-[#eef5ee] text-[#0f2926]">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-teal-700/15 bg-white p-2.5 shadow-lg">
            <img
              src="/assets/logos/guanglv-group.png"
              alt="广旅集团"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="mt-4 h-7 w-7 animate-spin rounded-full border-3 border-teal-600 border-t-transparent" />
          <div className="mt-3 text-base font-black tracking-wide">
            正在进入《网上广旅》广旅总部活力城…
          </div>
          <div className="mt-1 text-xs text-[#476661]">
            加载青绿山水街区、实景地标与多载具漫游系统
          </div>
        </div>
      )}

      {/* Driving Speedometer Arc / Minimal Roaming Compass */}
      <SpeedometerHud />

      {/* Mobile Virtual Joystick (hidden in Photo Mode or Exhibition Modal) */}
      {!photoMode && !exhibitionOpen && (
        <VirtualJoystick
          onStickChange={onStickChange}
          onActionChange={onActionChange}
          onToggleInteract={onToggleInteract}
          onReset={onResetVehicle}
        />
      )}

      {/* World Switcher Bar */}
      <CarNavBar onSelectWorld={onSelectWorld} />

      {/* Guanglv Digital Exhibition Hall Modal */}
      <ExhibitionModal onClose={onCloseExhibition} onStampEarned={onStampEarned} />

      {/* Photo Postcard Mode Viewfinder */}
      <PostcardOverlay
        onCapturePostcard={onCapturePostcard}
        onExitPhotoMode={onTogglePhotoMode}
        onChangePose={onChangePhotoPose}
        onChangeFov={onChangePhotoFov}
        onChangeTimeOfDay={onChangeTimeOfDay}
      />

      {/* Diegetic Highway Tunnel Navigation Banner */}
      <TunnelNavBanner />

      {/* 0.4s Natural Daylight Overexposure Bloom Flash */}
      <DaylightBloomOverlay />
    </>
  );
};
