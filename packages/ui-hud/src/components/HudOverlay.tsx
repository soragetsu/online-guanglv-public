import React, { useState } from 'react';
import type { MiniGameResult, MiniGameSlotId } from '@guanglv/mini-games';
import {
  getPassportTotalCount,
  QUICK_EMOTES,
  type AvatarConfig,
  type QuickEmoteId,
  type UnlockableFilterId,
  type VehiclePaintId,
} from '@guanglv/shared-protocol';
import { useHudStore, type PhotoPoseId, type TimeOfDayId } from '../store';
import { AvatarWardrobeModal } from './AvatarWardrobeModal';
import { CarNavBar } from './CarNavBar';
import { DaylightBloomOverlay } from './DaylightBloomOverlay';
import { ExhibitionModal } from './ExhibitionModal';
import { FishingHud } from './FishingHud';
import { MiniGameHubModal } from './MiniGameHubModal';
import { MiniGameModal, type MiniGameSettlementOutcome } from './MiniGameModal';
import { PostcardOverlay } from './PostcardOverlay';
import { SpeedometerHud } from './SpeedometerHud';
import { TunnelNavBanner } from './TunnelNavBanner';
import { VirtualJoystick } from './VirtualJoystick';
import { WalletPassportModal } from './WalletPassportModal';

export interface HudOverlayProps {
  onSelectWorld: (worldId: string) => void;
  onStickChange: (x: number, y: number) => void;
  onActionChange: (action: 'boost' | 'handbrake' | 'horn', pressed: boolean) => void;
  onToggleInteract: () => void;
  onToggleSeat?: () => void;
  onResetVehicle: () => void;
  onToggleMute: () => void;
  onToggleBgmMute?: () => void;
  onNextBgmTrack?: () => void;
  onTogglePhotoMode: () => void;
  onCapturePostcard: () => void;
  onChangePhotoPose: (pose: PhotoPoseId) => void;
  onChangePhotoFov: (fov: number) => void;
  onChangeTimeOfDay?: (preset: TimeOfDayId) => void;
  onToggleTiltShift?: () => void;
  onCloseExhibition: () => void;
  onStampEarned: () => void;
  // Unified Identity, Wardrobe, Economy & Multiplayer handlers
  onOpenWardrobe: () => void;
  onCloseWardrobe: () => void;
  onPreviewAvatar: (avatar: AvatarConfig, nickname: string) => void;
  onSaveProfile: (avatar: AvatarConfig, nickname: string, completeOnboarding?: boolean) => Promise<void>;
  onSkipOnboarding: () => Promise<void>;
  onPurchaseCosmetic: (itemId: string) => Promise<boolean>;
  onOpenWallet: () => void;
  onCloseWallet: () => void;
  onRedeemVoucher: (templateId: string) => Promise<void>;
  onTriggerEmote: (emoteId: QuickEmoteId) => void;
  // M5 Mini-Games, 3D Yongjiang Fishing & Garage handlers
  onOpenMiniGameHub?: (tab?: 'games' | 'dex' | 'garage') => void;
  onCloseMiniGameHub?: () => void;
  onLaunchMiniGame?: (gameId: MiniGameSlotId) => void;
  onCompleteMiniGame?: (
    result: MiniGameResult
  ) => Promise<MiniGameSettlementOutcome | void> | MiniGameSettlementOutcome | void;
  onCloseMiniGame?: () => void;
  onTeleportToLandmark?: (
    coords: [number, number, number],
    yaw: number,
    label: string,
    worldId?: string
  ) => void;
  onSelectVehiclePaint?: (paintId: VehiclePaintId) => Promise<void>;
  onEquipPhotoFilter?: (filterId: UnlockableFilterId) => void;
  onFishingStartCharge?: () => void;
  onFishingReleaseCast?: () => void;
  onFishingStrike?: () => void;
  onFishingSetReelHeld?: (held: boolean) => void;
  onFishingContinue?: () => void;
  onFishingExit?: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  onSelectWorld,
  onStickChange,
  onActionChange,
  onToggleInteract,
  onToggleSeat,
  onResetVehicle,
  onToggleMute,
  onToggleBgmMute,
  onNextBgmTrack,
  onTogglePhotoMode,
  onCapturePostcard,
  onChangePhotoPose,
  onChangePhotoFov,
  onChangeTimeOfDay,
  onToggleTiltShift,
  onCloseExhibition,
  onStampEarned,
  onOpenWardrobe,
  onCloseWardrobe,
  onPreviewAvatar,
  onSaveProfile,
  onSkipOnboarding,
  onPurchaseCosmetic,
  onOpenWallet,
  onCloseWallet,
  onRedeemVoucher,
  onTriggerEmote,
  onOpenMiniGameHub,
  onCloseMiniGameHub,
  onLaunchMiniGame,
  onCompleteMiniGame,
  onCloseMiniGame,
  onTeleportToLandmark,
  onSelectVehiclePaint,
  onEquipPhotoFilter,
  onFishingStartCharge,
  onFishingReleaseCast,
  onFishingStrike,
  onFishingSetReelHeld,
  onFishingContinue,
  onFishingExit,
}) => {
  const currentWorld = useHudStore((s) => s.currentWorld);
  const telemetry = useHudStore((s) => s.telemetry);
  const nearestPortal = telemetry.nearestPortal;
  const nearbyVehicle = telemetry.nearbyVehicle;
  const nearbyInteractable = telemetry.nearbyInteractable;
  const perfStats = useHudStore((s) => s.perfStats);
  const debugVisible = useHudStore((s) => s.debugVisible);
  const colliderDebugVisible = useHudStore((s) => s.colliderDebugVisible);
  const pointerLocked = useHudStore((s) => s.pointerLocked);
  const photoMode = useHudStore((s) => s.photoMode);
  const exhibitionOpen = useHudStore((s) => s.exhibitionOpen);
  const activeMiniGame = useHudStore((s) => s.activeMiniGame);
  const miniGameHubOpen = useHudStore((s) => s.miniGameHubOpen);
  const fishingActive = useHudStore((s) => s.fishing.active);
  const onboardingOpen = useHudStore((s) => s.onboardingOpen);
  const wardrobeOpen = useHudStore((s) => s.wardrobeOpen);
  const walletOpen = useHudStore((s) => s.walletOpen);
  const profile = useHudStore((s) => s.profile);
  const economy = useHudStore((s) => s.economy);
  const networkStatus = useHudStore((s) => s.networkStatus);
  const onlineCount = useHudStore((s) => s.onlineCount);
  const coinPopups = useHudStore((s) => s.coinPopups);
  const stampedCount = useHudStore((s) => s.stampedLandmarks.length);
  const audioMuted = useHudStore((s) => s.audioMuted);
  const bgmMuted = useHudStore((s) => s.bgmMuted);
  const bgmTrackName = useHudStore((s) => s.bgmTrackName);
  const timeOfDay = useHudStore((s) => s.timeOfDay);
  const tiltShiftEnabled = useHudStore((s) => s.tiltShiftEnabled);
  const toastMessage = useHudStore((s) => s.toastMessage);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const toggleTouchControls = useHudStore((s) => s.toggleTouchControls);
  const isReady = useHudStore((s) => s.isReady);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);

  const isDriving = telemetry.mode === 'driving';
  const anyModalOpen =
    exhibitionOpen ||
    onboardingOpen ||
    wardrobeOpen ||
    walletOpen ||
    Boolean(activeMiniGame) ||
    miniGameHubOpen ||
    fishingActive;

  return (
    <>
      {/* Regular Minimalist Cultural-Tourism HUD (hidden in Photo Mode, Onboarding, or 3D Fishing!) */}
      {!photoMode && !onboardingOpen && !fishingActive && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3 sm:p-4">
          {/* Top-Left: Official Brand Capsule + Live Online Pill + Clickable Coins/Passport */}
          <div className="flex flex-col gap-1.5">
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-teal-900/12 bg-[#fbfdf9]/86 py-1.5 pl-2 pr-3.5 text-[#0f2926] shadow-[0_8px_24px_rgba(15,41,38,0.12)] backdrop-blur-md">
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
                  <span
                    className={[
                      'flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold',
                      networkStatus === 'online'
                        ? 'bg-emerald-600/15 text-emerald-800'
                        : 'bg-slate-200/80 text-slate-600',
                    ].join(' ')}
                    title={
                      networkStatus === 'online'
                        ? `已连接广旅联机大厅，当前 ${onlineCount} 人在线`
                        : '当前为本地离线存档模式'
                    }
                  >
                    <span
                      className={[
                        'h-1.5 w-1.5 rounded-full',
                        networkStatus === 'online' ? 'bg-emerald-500' : 'bg-slate-400',
                      ].join(' ')}
                    />
                    {networkStatus === 'online' ? `${onlineCount}人在线` : '离线漫游'}
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-[#476661]">
                  {currentWorld ? currentWorld.name : '正在进入…'} · {profile.nickname}
                </div>
              </div>
            </div>

            {/* Compact Progression Pill: Guanglv Coins + Explorer Passport (Click -> Wallet Modal) */}
            <div className="pointer-events-auto flex w-fit items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenWallet}
                title="查看广旅币钱包、探索护照与文旅礼遇券"
                className="flex cursor-pointer items-center gap-2 rounded-full border border-amber-500/30 bg-[#fffdf5]/90 px-3 py-1 text-[11px] font-black text-[#0f2926] shadow-sm backdrop-blur-md transition hover:scale-[1.02] hover:border-amber-500/60"
              >
                <span className="text-amber-700">🪙 {economy.coins}</span>
                <span className="text-teal-900/20">|</span>
                <span className="text-teal-800">
                  护照 {stampedCount}/{Math.max(getPassportTotalCount(), stampedCount)}
                </span>
                {economy.vouchers.length > 0 && (
                  <>
                    <span className="text-teal-900/20">|</span>
                    <span className="text-emerald-700">🎟️ {economy.vouchers.length}</span>
                  </>
                )}
              </button>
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
          {pointerLocked && !anyModalOpen && (
            <div className="hidden rounded-full border border-teal-800/15 bg-[#fbfdf9]/82 px-3.5 py-1.5 text-[11px] font-bold text-[#0f2926] shadow-md backdrop-blur-md md:flex md:items-center md:gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
              <span>沉浸视角已锁定 · 按 ESC 或按住 Alt 呼出鼠标</span>
            </div>
          )}

          {/* Top-Right: Minimalist Action Icons + Quick Emotes + F3/F4 Debug Telemetry */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1 rounded-full border border-teal-900/12 bg-[#fbfdf9]/86 p-1 text-[#0f2926] shadow-[0_8px_24px_rgba(15,41,38,0.12)] backdrop-blur-md">
              <button
                type="button"
                onClick={() => onOpenMiniGameHub?.('games')}
                title="广旅地标小游戏、邕江渔获图鉴与限定车库"
                className="flex h-8 cursor-pointer items-center gap-1 rounded-full bg-amber-500/15 px-2.5 text-xs font-black text-amber-900 transition hover:bg-amber-500/25"
              >
                <span>🎣</span>
                <span className="hidden sm:inline">游乐/图鉴</span>
              </button>

              <button
                type="button"
                onClick={onOpenWardrobe}
                title="更换昵称、性别与八桂穿搭"
                className="flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-bold text-teal-900 transition hover:bg-teal-600/12"
              >
                <span>👕</span>
                <span className="hidden sm:inline">换装</span>
              </button>

              <button
                type="button"
                onClick={() => setEmoteMenuOpen((v) => !v)}
                title="联机快捷互动表情"
                className={[
                  'flex h-8 cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-bold transition',
                  emoteMenuOpen
                    ? 'bg-teal-600 text-white'
                    : 'text-teal-900 hover:bg-teal-600/12',
                ].join(' ')}
              >
                <span>👋</span>
                <span className="hidden md:inline">互动</span>
              </button>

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
                className="flex h-8 cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-bold text-amber-800 transition hover:bg-amber-500/15"
              >
                <span>{timeOfDay === 'day' ? '☀️' : timeOfDay === 'golden' ? '🌤️' : '🌇'}</span>
                <span className="hidden sm:inline">
                  {timeOfDay === 'day' ? '晴昼' : timeOfDay === 'golden' ? '暖金' : '日落'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleTiltShift}
                title="开关微缩移轴景深（Tilt-Shift 沙盘效果）"
                className={[
                  'flex h-8 cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-bold transition',
                  tiltShiftEnabled
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-teal-900 hover:bg-teal-600/12',
                ].join(' ')}
              >
                <span>🎞️</span>
                <span className="hidden sm:inline">移轴</span>
              </button>

              <button
                type="button"
                onClick={onTogglePhotoMode}
                title="拍照明信片模式 (P)"
                className="flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-bold text-teal-900 transition hover:bg-teal-600/12"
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

            {/* Quick Multiplayer Emote Bar */}
            {emoteMenuOpen && (
              <div className="flex items-center gap-1 rounded-full border border-teal-900/12 bg-[#fbfdf9]/94 p-1 shadow-lg backdrop-blur-md">
                {QUICK_EMOTES.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => {
                      onTriggerEmote(em.id);
                      setEmoteMenuOpen(false);
                    }}
                    className="cursor-pointer rounded-full px-2.5 py-1 text-xs font-extrabold text-teal-900 transition hover:bg-teal-600/15"
                  >
                    {em.label}
                  </button>
                ))}
              </div>
            )}

            {/* Technical Performance Telemetry — HIDDEN BY DEFAULT, toggled by F3/F4 */}
            {(debugVisible || colliderDebugVisible) && (
              <div className="flex items-center gap-2 rounded-full border border-teal-900/15 bg-[#fbfdf9]/90 px-3 py-1 font-mono text-[11px] font-semibold text-[#0f2926] shadow-sm backdrop-blur-md">
                <span className="text-emerald-700">{perfStats.fps} FPS</span>
                <span className="text-teal-900/25">|</span>
                <span>DC {perfStats.drawCalls}</span>
                <span className="text-teal-900/25">|</span>
                <span>{(perfStats.triangles / 1000).toFixed(1)}k tris</span>
                {colliderDebugVisible && (
                  <>
                    <span className="text-teal-900/25">|</span>
                    <span className="text-emerald-600">F4 碰撞线框 ON</span>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Juicy Floating Coin Gain Popups */}
      {coinPopups.length > 0 && (
        <div className="pointer-events-none fixed left-4 top-28 z-50 flex flex-col gap-1.5">
          {coinPopups.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-gradient-to-r from-amber-50 to-emerald-50 px-3.5 py-1.5 text-xs font-black text-amber-800 shadow-lg"
            >
              <span>🪙</span>
              <span>{p.delta >= 0 ? `+${p.delta}` : p.delta} 广旅币</span>
              <span className="font-bold text-teal-900">· {p.label}</span>
            </div>
          ))}
        </div>
      )}

      {/* Unified Interactive Seat Pill (auto-stacked cleanly above [F] bar when both visible — ZERO raw DOM!) */}
      {!photoMode &&
        !inTunnel &&
        !anyModalOpen &&
        !fishingActive &&
        isReady &&
        !isDriving &&
        (telemetry.isSeated || telemetry.nearbySeat) && (
          <div
            className={[
              'pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3',
              nearbyInteractable || nearbyVehicle ? 'bottom-34' : 'bottom-20',
            ].join(' ')}
          >
            <button
              type="button"
              id="guanglv-seat-prompt"
              onClick={onToggleSeat}
              className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full border border-teal-400/55 bg-[#0f232a]/88 px-4 py-2 text-xs font-extrabold text-slate-50 shadow-[0_8px_24px_rgba(0,0,0,0.28)] backdrop-blur-md transition hover:scale-105 active:scale-95 sm:text-sm"
            >
              {telemetry.isSeated ? (
                <>
                  <span className="rounded-full bg-teal-500 px-2 py-0.5 text-[11px] font-black text-teal-950">
                    休憩中
                  </span>
                  <span>
                    {telemetry.seatedLabel ?? '休憩长椅'} · 按 WASD / 空格 / C / F 起身
                  </span>
                </>
              ) : (
                <>
                  <span className="rounded-full bg-amber-500 px-2 py-0.5 font-mono text-[11px] font-black text-stone-950">
                    {nearbyInteractable || nearbyVehicle ? 'C' : 'F / C'}
                  </span>
                  <span>坐下休息 · {telemetry.nearbySeat?.label}</span>
                </>
              )}
            </button>
          </div>
        )}

      {/* Context Interaction Floating Pill ([F] Interactable OR [F] Vehicle) */}
      {!photoMode && !inTunnel && !anyModalOpen && isReady && (nearbyInteractable || nearbyVehicle) && !isDriving && (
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
            加载青绿山水街区、多端联机与广旅文旅账本
          </div>
        </div>
      )}

      {/* Driving Speedometer Arc / Minimal Roaming Compass */}
      {!onboardingOpen && !fishingActive && !activeMiniGame && <SpeedometerHud />}

      {/* Mobile Virtual Joystick */}
      {!photoMode && !anyModalOpen && (
        <VirtualJoystick
          onStickChange={onStickChange}
          onActionChange={onActionChange}
          onToggleInteract={onToggleInteract}
          onReset={onResetVehicle}
        />
      )}

      {/* World Switcher Bar */}
      {!onboardingOpen && !wardrobeOpen && !fishingActive && !activeMiniGame && (
        <CarNavBar onSelectWorld={onSelectWorld} />
      )}

      {/* Guanglv Digital Exhibition Hall Modal */}
      <ExhibitionModal onClose={onCloseExhibition} onStampEarned={onStampEarned} />

      {/* First-Time Onboarding & Anytime Live 3D Avatar Wardrobe */}
      <AvatarWardrobeModal
        onPreviewChange={onPreviewAvatar}
        onSaveProfile={onSaveProfile}
        onSkipOnboarding={onSkipOnboarding}
        onPurchaseCosmetic={onPurchaseCosmetic}
        onClose={onCloseWardrobe}
      />

      {/* Unified Coins Wallet, Passport & Voucher Redemption Modal */}
      <WalletPassportModal
        onRedeemVoucher={onRedeemVoucher}
        onOpenWardrobe={onOpenWardrobe}
        onClose={onCloseWallet}
      />

      {/* Photo Postcard Mode Viewfinder */}
      <PostcardOverlay
        onCapturePostcard={onCapturePostcard}
        onExitPhotoMode={onTogglePhotoMode}
        onChangePose={onChangePhotoPose}
        onChangeFov={onChangePhotoFov}
        onChangeTimeOfDay={onChangeTimeOfDay}
        onPurchaseCosmetic={onPurchaseCosmetic}
      />

      {/* M5 Unified Mini-Game Plugin Modal (Fruit Merge / Bagui Match-3 / Drum Tower Stack / H5 Sandbox) */}
      <MiniGameModal
        onComplete={(res) => onCompleteMiniGame?.(res)}
        onClose={() => onCloseMiniGame?.()}
      />

      {/* M5 Real-Scene 3D Yongjiang Fishing HUD */}
      <FishingHud
        onStartCharge={() => onFishingStartCharge?.()}
        onReleaseCast={() => onFishingReleaseCast?.()}
        onStrike={() => onFishingStrike?.()}
        onSetReelHeld={(held) => onFishingSetReelHeld?.(held)}
        onContinueFishing={() => onFishingContinue?.()}
        onOpenDex={() => onOpenMiniGameHub?.('dex')}
        onExitFishing={() => onFishingExit?.()}
      />

      {/* M5 Mini-Game Arcade, Fishing Dex & Limited Vehicle Paint / Filter Garage */}
      <MiniGameHubModal
        onLaunchGame={(id) => onLaunchMiniGame?.(id)}
        onTeleportToLandmark={(coords, yaw, label) => onTeleportToLandmark?.(coords, yaw, label)}
        onPurchaseCosmetic={onPurchaseCosmetic}
        onSelectVehiclePaint={async (paintId) => {
          await onSelectVehiclePaint?.(paintId);
        }}
        onEquipPhotoFilter={(f) => onEquipPhotoFilter?.(f)}
        onOpenWallet={onOpenWallet}
        onClose={() => onCloseMiniGameHub?.()}
      />

      {/* Diegetic Highway Tunnel Navigation Banner */}
      <TunnelNavBanner />

      {/* 0.4s Natural Daylight Overexposure Bloom Flash */}
      <DaylightBloomOverlay />
    </>
  );
};
