import React from 'react';
import {
  QUALITY_PROFILE_SPECS,
  QUICK_EMOTES,
  type QuickEmoteId,
  type VisualQualityTier,
} from '@guanglv/shared-protocol';
import {
  useHudStore,
  type MobileDrivingControlMode,
  type TimeOfDayId,
} from '../store';

export interface MobileMenuDrawerProps {
  onSelectWorld: (worldId: string) => void;
  onOpenWardrobe: () => void;
  onOpenWallet: () => void;
  onOpenMiniGameHub?: (tab?: 'games' | 'dex' | 'garage') => void;
  onTogglePhotoMode: () => void;
  onResetVehicle: () => void;
  onToggleMute: () => void;
  onToggleBgmMute?: () => void;
  onNextBgmTrack?: () => void;
  onChangeTimeOfDay?: (preset: TimeOfDayId) => void;
  onChangeQualityTier?: (tier: VisualQualityTier) => void;
  onToggleTiltShift?: () => void;
  onTriggerEmote: (emoteId: QuickEmoteId) => void;
  onToggleFullscreen?: () => void;
  onChangeCameraSensitivity?: (scale: number) => void;
}

const MOBILE_QUALITY_ORDER: readonly VisualQualityTier[] = [
  'mobile-60',
  'balanced',
  'ultra',
  'battery',
];

const TIME_PRESETS: Array<{ id: TimeOfDayId; icon: string; label: string }> = [
  { id: 'day', icon: '☀️', label: '晴昼' },
  { id: 'golden', icon: '🌤️', label: '暖金' },
  { id: 'sunset', icon: '🌇', label: '日落' },
];

/**
 * AAA Mobile Slide-Over Utility Drawer + iOS Safari Fullscreen PWA Guide Modal.
 * Keeps all secondary controls cleanly off the primary 3D viewport.
 */
export const MobileMenuDrawer: React.FC<MobileMenuDrawerProps> = ({
  onSelectWorld,
  onOpenWardrobe,
  onOpenWallet,
  onOpenMiniGameHub,
  onTogglePhotoMode,
  onResetVehicle,
  onToggleMute,
  onToggleBgmMute,
  onNextBgmTrack,
  onChangeTimeOfDay,
  onChangeQualityTier,
  onToggleTiltShift,
  onTriggerEmote,
  onToggleFullscreen,
  onChangeCameraSensitivity,
}) => {
  const mobileUi = useHudStore((s) => s.mobileUi);
  const setMenuOpen = useHudStore((s) => s.setMobileMenuDrawerOpen);
  const setDrivingMode = useHudStore((s) => s.setMobileDrivingMode);
  const setSensitivity = useHudStore((s) => s.setMobileCameraSensitivity);
  const setHapticsEnabled = useHudStore((s) => s.setMobileHapticsEnabled);
  const dismissIosPwaHint = useHudStore((s) => s.dismissIosPwaHint);
  const setIosPwaModalOpen = useHudStore((s) => s.setIosPwaModalOpen);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const toggleTouchControls = useHudStore((s) => s.toggleTouchControls);
  const qualityTier = useHudStore((s) => s.qualityTier);
  const perfOverlayVisible = useHudStore((s) => s.perfOverlayVisible);
  const togglePerfOverlayVisible = useHudStore((s) => s.togglePerfOverlayVisible);

  const worlds = useHudStore((s) => s.worlds);
  const currentWorld = useHudStore((s) => s.currentWorld);
  const transitionActive = useHudStore((s) => s.transition.active);
  const profile = useHudStore((s) => s.profile);
  const networkStatus = useHudStore((s) => s.networkStatus);
  const onlineCount = useHudStore((s) => s.onlineCount);
  const audioMuted = useHudStore((s) => s.audioMuted);
  const bgmMuted = useHudStore((s) => s.bgmMuted);
  const bgmTrackName = useHudStore((s) => s.bgmTrackName);
  const timeOfDay = useHudStore((s) => s.timeOfDay);
  const tiltShiftEnabled = useHudStore((s) => s.tiltShiftEnabled);

  const closeAndRun = (fn?: () => void) => {
    setMenuOpen(false);
    fn?.();
  };

  const handleDrivingModeChange = (mode: MobileDrivingControlMode) => {
    setDrivingMode(mode);
  };

  return (
    <>
      {/* Slide-Over Utility Drawer */}
      {mobileUi.menuDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[2px]"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              setMenuOpen(false);
            }
          }}
        >
          <aside
            className="flex h-full w-[min(86vw,328px)] flex-col overflow-hidden border-l border-teal-900/15 bg-[#fbfdf9]/95 text-[#0f2926] shadow-2xl backdrop-blur-xl"
            style={{
              paddingTop: 'max(10px, var(--sat))',
              paddingBottom: 'max(10px, var(--sab))',
              paddingRight: 'max(12px, var(--sar))',
              paddingLeft: '14px',
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-teal-900/10 pb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src="/assets/logos/guanglv-group.png"
                  alt="广旅集团"
                  className="h-7 w-7 shrink-0 rounded-full border border-teal-700/15 bg-white p-0.5 object-contain"
                />
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-xs font-black text-[#0f2926]">
                    {profile.nickname}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-bold text-[#476661]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        networkStatus === 'online' ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    <span>
                      {networkStatus === 'online' ? `${onlineCount}人在线` : '离线漫游'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-teal-900/8 text-sm font-black text-teal-900 active:scale-95"
                aria-label="关闭菜单"
              >
                ✕
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="no-scrollbar flex-1 space-y-3.5 overflow-y-auto py-3 pr-0.5">
              {/* 1. Primary Quick Actions */}
              <section>
                <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-[#476661]">
                  快捷功能
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => closeAndRun(() => onOpenMiniGameHub?.('games'))}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-amber-500/25 bg-amber-500/10 py-2 text-[11px] font-extrabold text-amber-950 active:scale-95"
                  >
                    <span className="text-base leading-none">🎣</span>
                    <span>游乐/图鉴</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeAndRun(onOpenWardrobe)}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-teal-800/12 bg-white py-2 text-[11px] font-extrabold text-teal-950 active:scale-95"
                  >
                    <span className="text-base leading-none">👕</span>
                    <span>八桂换装</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeAndRun(onTogglePhotoMode)}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-teal-800/12 bg-white py-2 text-[11px] font-extrabold text-teal-950 active:scale-95"
                  >
                    <span className="text-base leading-none">📷</span>
                    <span>拍明信片</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeAndRun(onOpenWallet)}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-teal-800/12 bg-white py-2 text-[11px] font-extrabold text-teal-950 active:scale-95"
                  >
                    <span className="text-base leading-none">🎟️</span>
                    <span>钱包/护照</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeAndRun(onToggleFullscreen)}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-teal-600/25 bg-teal-600/10 py-2 text-[11px] font-extrabold text-teal-950 active:scale-95"
                  >
                    <span className="text-base leading-none">
                      {mobileUi.isFullscreen ? '🗗' : '⛶'}
                    </span>
                    <span>{mobileUi.isFullscreen ? '退出全屏' : '横屏全屏'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeAndRun(onResetVehicle)}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-rose-500/20 bg-rose-500/8 py-2 text-[11px] font-extrabold text-rose-900 active:scale-95"
                  >
                    <span className="text-base leading-none">🏛️</span>
                    <span>回总部广场</span>
                  </button>
                </div>
              </section>

              {/* 2. Quick Multiplayer Emotes */}
              <section>
                <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-[#476661]">
                  联机互动表情
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_EMOTES.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => closeAndRun(() => onTriggerEmote(em.id))}
                      className="rounded-full border border-teal-800/15 bg-white px-2.5 py-1 text-[11px] font-extrabold text-teal-900 active:scale-95"
                    >
                      {em.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* 3. World Switcher (Moved here from bottom CarNavBar!) */}
              {worlds.length > 0 && (
                <section>
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-[#476661]">
                    <span>八桂直达 · 世界切换</span>
                    <span className="font-semibold text-teal-700">
                      {currentWorld?.shortName}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {worlds.map((world) => {
                      const isCurrent = currentWorld?.id === world.id;
                      const isDisabled = Boolean(world.isPlaceholder) || isCurrent || transitionActive;
                      return (
                        <button
                          key={world.id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => closeAndRun(() => onSelectWorld(world.id))}
                          className={[
                            'flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11px] font-extrabold transition',
                            isCurrent
                              ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                              : world.isPlaceholder
                                ? 'border-slate-200 bg-slate-100/70 text-slate-400'
                                : 'border-teal-900/12 bg-white text-[#0f2926] active:scale-95',
                          ].join(' ')}
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: isCurrent ? '#fef08a' : world.themeColor }}
                          />
                          <span className="truncate">{world.shortName}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4. Visual Atmosphere, Quality Tier & Audio */}
              <section className="space-y-2 rounded-2xl border border-teal-900/10 bg-white/80 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#476661]">
                    画质档位 & 光影音效
                  </span>
                  <span className="rounded-full bg-teal-600/12 px-2 py-0.5 text-[9.5px] font-extrabold text-teal-800">
                    {QUALITY_PROFILE_SPECS[qualityTier].label}
                  </span>
                </div>

                {/* Unified 4-Tier Quality Selector (Mobile-60 default for iPhone 12+) */}
                <div className="grid grid-cols-2 gap-1.5">
                  {MOBILE_QUALITY_ORDER.map((tierId) => {
                    const spec = QUALITY_PROFILE_SPECS[tierId];
                    const active = qualityTier === tierId;
                    return (
                      <button
                        key={tierId}
                        type="button"
                        onClick={() => onChangeQualityTier?.(tierId)}
                        className={[
                          'flex items-center justify-between rounded-xl border px-2 py-1.5 text-[11px] font-extrabold transition active:scale-95',
                          active
                            ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                            : 'border-teal-900/10 bg-teal-900/5 text-teal-950',
                        ].join(' ')}
                      >
                        <span>{spec.shortLabel}</span>
                        {tierId === 'mobile-60' && (
                          <span
                            className={`rounded-full px-1.5 py-0.2 text-[8.5px] font-black ${
                              active
                                ? 'bg-amber-300 text-slate-950'
                                : 'bg-teal-600/15 text-teal-800'
                            }`}
                          >
                            推荐
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <div className="text-[10px] leading-snug text-[#476661]">
                  {QUALITY_PROFILE_SPECS[qualityTier].description}
                </div>

                <div className="flex items-center gap-1">
                  {TIME_PRESETS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeTimeOfDay?.(t.id)}
                      className={[
                        'flex-1 rounded-xl py-1.5 text-[11px] font-extrabold transition',
                        timeOfDay === t.id
                          ? 'bg-amber-500 text-white shadow-xs'
                          : 'bg-teal-900/5 text-teal-900',
                      ].join(' ')}
                    >
                      {t.icon} {t.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={[
                      'rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold',
                      audioMuted
                        ? 'bg-slate-200 text-slate-600'
                        : 'bg-teal-600/15 text-teal-900',
                    ].join(' ')}
                  >
                    {audioMuted ? '🔇 已静音' : '🔊 音效开启'}
                  </button>
                  <button
                    type="button"
                    onClick={togglePerfOverlayVisible}
                    className={[
                      'rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold',
                      perfOverlayVisible
                        ? 'bg-teal-700 text-white'
                        : 'bg-teal-900/5 text-teal-900',
                    ].join(' ')}
                  >
                    📊 性能浮标 {perfOverlayVisible ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleTiltShift}
                    disabled={QUALITY_PROFILE_SPECS[qualityTier].renderPath === 'direct-msaa'}
                    className={[
                      'flex-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold',
                      QUALITY_PROFILE_SPECS[qualityTier].renderPath === 'direct-msaa'
                        ? 'bg-slate-100 text-slate-400'
                        : tiltShiftEnabled
                          ? 'bg-teal-700 text-white'
                          : 'bg-teal-900/5 text-teal-900',
                    ].join(' ')}
                  >
                    🎞️ 移轴景深{' '}
                    {QUALITY_PROFILE_SPECS[qualityTier].renderPath === 'direct-msaa'
                      ? '（均衡/影院可用）'
                      : tiltShiftEnabled
                        ? 'ON'
                        : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1.5 rounded-xl bg-teal-900/5 px-2.5 py-1.5">
                  <button
                    type="button"
                    onClick={onToggleBgmMute}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px] font-bold text-teal-950"
                  >
                    <span>{bgmMuted ? '🎵×' : '🎵'}</span>
                    <span className="truncate">{bgmMuted ? 'BGM 已暂停' : bgmTrackName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onNextBgmTrack}
                    className="shrink-0 rounded-lg bg-white px-2 py-0.5 text-[11px] font-black text-teal-800 shadow-2xs active:scale-95"
                  >
                    切歌 ⏭
                  </button>
                </div>
              </section>

              {/* 5. AAA Mobile Control Preferences */}
              <section className="space-y-2.5 rounded-2xl border border-teal-900/10 bg-white/80 p-2.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-[#476661]">
                  手游操控偏好
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-[#476661]">
                    <span>驾驶操控方式</span>
                    <span className="font-semibold text-teal-700">
                      {mobileUi.drivingMode === 'arcade'
                        ? '自动巡航 · 仅2大键'
                        : mobileUi.drivingMode === 'pedals'
                          ? '手动油门 · 刹漂合一'
                          : '左手摇杆 · 右手2键'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDrivingModeChange('arcade')}
                      className={[
                        'relative rounded-xl py-1.5 text-[11px] font-extrabold transition',
                        mobileUi.drivingMode === 'arcade'
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-teal-900/5 text-teal-900',
                      ].join(' ')}
                    >
                      极简双键
                      <span
                        className={`ml-0.5 rounded px-1 py-0.2 text-[8px] font-black ${
                          mobileUi.drivingMode === 'arcade'
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-teal-600/15 text-teal-800'
                        }`}
                      >
                        荐
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDrivingModeChange('pedals')}
                      className={[
                        'rounded-xl py-1.5 text-[11px] font-extrabold transition',
                        mobileUi.drivingMode === 'pedals'
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-teal-900/5 text-teal-900',
                      ].join(' ')}
                    >
                      三键踏板
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDrivingModeChange('joystick')}
                      className={[
                        'rounded-xl py-1.5 text-[11px] font-extrabold transition',
                        mobileUi.drivingMode === 'joystick'
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-teal-900/5 text-teal-900',
                      ].join(' ')}
                    >
                      经典摇杆
                    </button>
                  </div>
                  <div className="mt-1 text-[9.5px] leading-snug text-[#476661]">
                    {mobileUi.drivingMode === 'arcade'
                      ? '点「起步」自动巡航，按住喷氮气；弯道按「漂移/刹」丝滑横滑，直行长按刹停/倒车。'
                      : mobileUi.drivingMode === 'pedals'
                        ? '保留手动油门（上滑可锁巡航），单按氮气自动满油，弯道按刹漂合一不断速。'
                        : '左手 360° 摇杆控前进/倒车/转向（上滑锁巡航），右手仅漂移与氮气双大键。'}
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-[#476661]">
                    <span>视角滑动灵敏度</span>
                    <span className="font-mono text-teal-800">
                      {mobileUi.cameraSensitivity.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.1}
                    value={mobileUi.cameraSensitivity}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSensitivity(val);
                      onChangeCameraSensitivity?.(val);
                    }}
                    className="h-1.5 w-full cursor-pointer accent-teal-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHapticsEnabled(!mobileUi.hapticsEnabled)}
                    className={[
                      'rounded-xl px-2 py-1.5 text-[11px] font-extrabold',
                      mobileUi.hapticsEnabled
                        ? 'bg-emerald-600/15 text-emerald-900'
                        : 'bg-slate-200/80 text-slate-600',
                    ].join(' ')}
                  >
                    📳 震动 {mobileUi.hapticsEnabled ? '开' : '关'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleTouchControls}
                    className={[
                      'rounded-xl px-2 py-1.5 text-[11px] font-extrabold',
                      touchVisible
                        ? 'bg-teal-600/15 text-teal-900'
                        : 'bg-slate-200/80 text-slate-600',
                    ].join(' ')}
                  >
                    🕹️ 虚拟按键 {touchVisible ? '显' : '隐'}
                  </button>
                </div>
              </section>
            </div>
          </aside>
        </div>
      )}

      {/* iOS Safari Add-to-Home-Screen Fullscreen Guide Modal */}
      {mobileUi.iosPwaModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) {
              setIosPwaModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-sm rounded-3xl border border-teal-800/20 bg-[#fbfdf9] p-5 text-[#0f2926] shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600/15 text-base">
                  ⛶
                </span>
                <div className="text-sm font-black">iPhone 解锁 100% 无地址栏真全屏</div>
              </div>
              <button
                type="button"
                onClick={() => setIosPwaModalOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-black text-slate-600"
              >
                ✕
              </button>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#476661]">
              iOS Safari 限制普通网页隐藏底部地址栏，只需 5 秒添加到主屏幕，从桌面图标打开即可享受原生级横屏全屏手游体验：
            </p>

            <ol className="mt-3 space-y-2 rounded-2xl bg-teal-900/5 p-3 text-xs font-bold text-[#0f2926]">
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[10px] font-black text-white">
                  1
                </span>
                <span>点击 Safari 底部工具栏的「分享 ⬆️」图标</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[10px] font-black text-white">
                  2
                </span>
                <span>向下滑动选择「添加到主屏幕」，点右上角「添加」</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[10px] font-black text-white">
                  3
                </span>
                <span>从桌面点击「网上广旅」图标启动并横握手机即可！</span>
              </li>
            </ol>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={dismissIosPwaHint}
                className="flex-1 rounded-xl border border-teal-900/15 bg-white py-2 text-xs font-bold text-[#476661]"
              >
                不再提醒
              </button>
              <button
                type="button"
                onClick={() => setIosPwaModalOpen(false)}
                className="flex-1 rounded-xl bg-teal-600 py-2 text-xs font-black text-white shadow-sm"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
