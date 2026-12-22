import React, { useState } from 'react';
import type { MiniGameResult, MiniGameSlotId } from '@guanglv/mini-games';
import {
  getPassportTotalCount,
  QUALITY_PROFILE_SPECS,
  QUICK_EMOTES,
  VISUAL_QUALITY_TIERS,
  type AvatarConfig,
  type QuickEmoteId,
  type UnlockableFilterId,
  type VehiclePaintId,
  type VisualQualityTier,
  type WorldEnvironmentControlPatch,
} from '@guanglv/shared-protocol';
import { useHudStore, type PhotoPoseId, type TimeOfDayId } from '../store';
import { AvatarWardrobeModal } from './AvatarWardrobeModal';
import { BotanyGuideModal } from './BotanyGuideModal';
import { CarNavBar } from './CarNavBar';
import { DaylightBloomOverlay } from './DaylightBloomOverlay';
import { EnvironmentControlPanel } from './EnvironmentControlPanel';
import { ExhibitionModal } from './ExhibitionModal';
import { FishingHud } from './FishingHud';
import { MiniGameHubModal } from './MiniGameHubModal';
import { MiniGameModal, type MiniGameSettlementOutcome } from './MiniGameModal';
import { MobileMenuDrawer } from './MobileMenuDrawer';
import { PostcardOverlay } from './PostcardOverlay';
import { RaftingHud } from './RaftingHud';
import { SpeedometerHud } from './SpeedometerHud';
import { TunnelNavBanner } from './TunnelNavBanner';
import { VirtualJoystick } from './VirtualJoystick';
import { WalletPassportModal } from './WalletPassportModal';

export interface HudOverlayProps {
  cityGuide?: React.ReactNode;
  onSelectWorld: (worldId: string) => void;
  onStickChange: (x: number, y: number) => void;
  onDrivePedalsChange?: (steer: number, throttle: number, brake: boolean) => void;
  onPhotoTouchChange?: (strafe: number, forward: number, vertical: number) => void;
  onActionChange: (action: 'boost' | 'handbrake' | 'horn' | 'brake', pressed: boolean) => void;
  onToggleInteract: () => void;
  onToggleSeat?: () => void;
  onResetVehicle: () => void;
  onToggleFullscreen?: () => void;
  onChangeCameraSensitivity?: (scale: number) => void;
  onToggleMute: () => void;
  onToggleBgmMute?: () => void;
  onNextBgmTrack?: () => void;
  onTogglePhotoMode: () => void;
  onCapturePostcard: () => void;
  onChangePhotoPose: (pose: PhotoPoseId) => void;
  onChangePhotoFov: (fov: number) => void;
  onChangeTimeOfDay?: (preset: TimeOfDayId) => void;
  onUpdateEnvironment?: (patch: WorldEnvironmentControlPatch) => void;
  onChangeQualityTier?: (tier: VisualQualityTier) => void;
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
  // Gulongshan Rafting & Tongling Botany Study handlers
  onRaftingSetMode?: (mode: 'fun' | 'relaxed') => void;
  onRaftingRestart?: () => void;
  onRaftingExit?: (landing: 'launch' | 'finish') => void;
  onCloseBotanyGuide?: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  cityGuide,
  onSelectWorld,
  onStickChange,
  onDrivePedalsChange,
  onPhotoTouchChange,
  onActionChange,
  onToggleInteract,
  onToggleSeat,
  onResetVehicle,
  onToggleFullscreen,
  onChangeCameraSensitivity,
  onToggleMute,
  onToggleBgmMute,
  onNextBgmTrack,
  onTogglePhotoMode,
  onCapturePostcard,
  onChangePhotoPose,
  onChangePhotoFov,
  onChangeTimeOfDay,
  onUpdateEnvironment,
  onChangeQualityTier,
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
  onRaftingSetMode,
  onRaftingRestart,
  onRaftingExit,
  onCloseBotanyGuide,
}) => {
  const currentWorld = useHudStore((s) => s.currentWorld);
  const telemetryMode = useHudStore((s) => s.telemetry.mode);
  const nearestPortalId = useHudStore((s) => s.telemetry.nearestPortal?.portalId ?? null);
  const nearestPortalDist = useHudStore((s) => s.telemetry.nearestPortal?.distanceM ?? 9999);
  const nearestPortalCode = useHudStore((s) => s.telemetry.nearestPortal?.roadCode ?? '');
  const nearestPortalTitle = useHudStore((s) => s.telemetry.nearestPortal?.title ?? '');
  const nearbyVehicleId = useHudStore((s) => s.telemetry.nearbyVehicle?.vehicleId ?? null);
  const nearbyVehicleName = useHudStore((s) => s.telemetry.nearbyVehicle?.name ?? '');
  const nearbyVehicleDist = useHudStore((s) => s.telemetry.nearbyVehicle?.distanceM ?? 0);
  const nearbyInteractableId = useHudStore((s) => s.telemetry.nearbyInteractable?.id ?? null);
  const nearbyInteractableLabel = useHudStore((s) => s.telemetry.nearbyInteractable?.label ?? '');
  const isSeated = useHudStore((s) => Boolean(s.telemetry.isSeated));
  const seatedLabel = useHudStore((s) => s.telemetry.seatedLabel ?? null);
  const nearbySeatLabel = useHudStore((s) => s.telemetry.nearbySeat?.label ?? null);
  const qualityTier = useHudStore((s) => s.qualityTier);
  // 关闭统计面板时不让每半秒的采样触发整个界面更新。
  const perfStats = useHudStore(s =>
    s.debugVisible || s.colliderDebugVisible || s.perfOverlayVisible ? s.perfStats : null);
  const debugVisible = useHudStore((s) => s.debugVisible);
  const perfOverlayVisible = useHudStore((s) => s.perfOverlayVisible);
  const colliderDebugVisible = useHudStore((s) => s.colliderDebugVisible);
  const pointerLocked = useHudStore((s) => s.pointerLocked);
  const photoMode = useHudStore((s) => s.photoMode);
  const exhibitionOpen = useHudStore((s) => s.exhibitionOpen);
  const activeMiniGame = useHudStore((s) => s.activeMiniGame);
  const miniGameHubOpen = useHudStore((s) => s.miniGameHubOpen);
  const fishingActive = useHudStore((s) => s.fishing.active);
  const raftingActive = useHudStore((s) => s.rafting.active);
  const botanyOpen = useHudStore((s) => Boolean(s.activeBotanyGuide));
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
  const environment = useHudStore((s) => s.environment);
  const tiltShiftEnabled = useHudStore((s) => s.tiltShiftEnabled);
  const [envPanelOpen, setEnvPanelOpen] = useState(false);
  const toastMessage = useHudStore((s) => s.toastMessage);
  const touchVisible = useHudStore((s) => s.touchControlsVisible);
  const toggleTouchControls = useHudStore((s) => s.toggleTouchControls);
  const mobileUi = useHudStore((s) => s.mobileUi);
  const setMobileMenuDrawerOpen = useHudStore((s) => s.setMobileMenuDrawerOpen);
  const dismissLandscapeHint = useHudStore((s) => s.dismissLandscapeHint);
  const dismissIosPwaHint = useHudStore((s) => s.dismissIosPwaHint);
  const setIosPwaModalOpen = useHudStore((s) => s.setIosPwaModalOpen);
  const isReady = useHudStore((s) => s.isReady);
  const inTunnel = useHudStore(
    (s) => s.transition.active && s.transition.phase !== 'bloom-fade'
  );

  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);

  const isCompactMobile = mobileUi.isCompactViewport;
  const isDriving = telemetryMode === 'driving';
  // 白沙湾步行时第二行有返程导航，竖屏提示需避开它。
  const portraitBay = isCompactMobile && mobileUi.isPortrait && currentWorld?.id === 'world-baishawan';
  const walkingHintOffset = portraitBay ? 82 : 48;
  const anyModalOpen =
    exhibitionOpen ||
    onboardingOpen ||
    wardrobeOpen ||
    walletOpen ||
    Boolean(activeMiniGame) ||
    miniGameHubOpen ||
    fishingActive ||
    raftingActive ||
    botanyOpen ||
    mobileUi.menuDrawerOpen ||
    mobileUi.iosPwaModalOpen;

  const mobileCity = isCompactMobile && currentWorld?.isHub && isReady && !isDriving;
  const city = Boolean(cityGuide && currentWorld?.isHub && isReady && !isCompactMobile && !isDriving);
  const [tools, setTools] = useState(false);
  const [viewfinder, setViewfinder] = useState(true);
  const simple = !!cityGuide && !isCompactMobile && isReady && !debugVisible && !colliderDebugVisible;
  const [large,setLarge] = useState(false);
  const [minimal,setMinimal] = useState(false);
  React.useEffect(()=>{
    if(!tools)return;
    const close=(e:KeyboardEvent)=>{if(e.code==='Escape'){setTools(false);setEnvPanelOpen(false)}};
    window.addEventListener('keydown',close);
    return ()=>window.removeEventListener('keydown',close);
  },[tools]);
  const clean = !isCompactMobile && photoMode && !viewfinder;
  React.useEffect(() => {
    if (!city || anyModalOpen || photoMode) setTools(false);
    if (isCompactMobile || !photoMode) return;
    const toggle = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat) setViewfinder(v => !v);
    };
    window.addEventListener('keydown', toggle);
    return () => {
      window.removeEventListener('keydown', toggle);
      setViewfinder(true);
    };
  }, [city, anyModalOpen, photoMode, isCompactMobile]);
  const handleFullscreenClick = () => {
    if (mobileUi.isIosSafariPromptable && !mobileUi.fullscreenSupported) {
      setIosPwaModalOpen(true);
      return;
    }
    onToggleFullscreen?.();
  };

  return (
    <>
      {mobileCity && <div className="handheld" hidden={photoMode || anyModalOpen}>{cityGuide}</div>}
      {!photoMode && !onboardingOpen && !fishingActive && !raftingActive && isCompactMobile && (
        <div
          className={`touch-bar pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 ${mobileCity ? "touch-city" : ""}`}
          style={{
            paddingTop: 'max(8px, var(--sat))',
            paddingLeft: 'max(10px, var(--sal))',
            paddingRight: 'max(10px, var(--sar))',
          }}
        >
          {mobileCity ? <div /> : (
          <div className="flex min-w-0 flex-col gap-1">
            <button
              type="button"
              onClick={onOpenWallet}
              className="touch-wallet pointer-events-auto flex max-w-[230px] items-center gap-1.5 rounded-full border border-teal-900/15 bg-[#fbfdf9]/84 py-1 pl-1.5 pr-2.5 text-[#0f2926] shadow-[0_6px_18px_rgba(15,41,38,0.14)] backdrop-blur-md active:scale-95"
            >
              <div className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-teal-700/15 bg-white p-0.5">
                <img
                  src="/assets/logos/guanglv-group.png"
                  alt="广旅"
                  className="h-full w-full object-contain"
                />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-white ${
                    networkStatus === 'online' ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
              </div>
              <span className="truncate text-[11px] font-black text-inherit">
                {currentWorld ? currentWorld.shortName : '广旅'}
              </span>
              <span className="text-teal-900/20">|</span>
              <span className="shrink-0 text-[11px] font-black text-amber-700">
                🪙{economy.coins}
              </span>
              <span className="hidden shrink-0 text-[10px] font-extrabold text-teal-800 xs:inline">
                · {stampedCount}/{Math.max(getPassportTotalCount(), stampedCount)}
              </span>
            </button>

            {/* Nearest Expressway Gantry Cue (compact single-line) */}
            {!inTunnel && nearestPortalId && nearestPortalDist <= 260 && (
              <div className="flex w-fit max-w-[220px] items-center gap-1 rounded-full border border-emerald-700/20 bg-[#f0fdf7]/88 px-2.5 py-0.5 text-[10px] text-emerald-950 shadow-xs backdrop-blur-md">
                <span className="shrink-0 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[8.5px] font-black text-white">
                  {nearestPortalCode}
                </span>
                <span className="truncate font-bold">
                  {nearestPortalDist}m · {nearestPortalTitle}
                </span>
              </div>
            )}
          </div>

          )}
          <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
            {!mobileCity && <button
              type="button"
              onClick={() => onOpenMiniGameHub?.('games')}
              aria-label="游乐与图鉴"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-amber-500/35 bg-[#fffdf5]/88 text-base shadow-[0_6px_16px_rgba(15,41,38,0.14)] backdrop-blur-md active:scale-92"
            >
              🎣
            </button>}

            {(mobileUi.fullscreenSupported || mobileUi.isIosSafariPromptable) && (
              <button
                type="button"
                onClick={handleFullscreenClick}
                aria-label={mobileUi.isFullscreen ? '退出全屏' : '进入全屏'}
                className={[
                  'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border shadow-[0_6px_16px_rgba(15,41,38,0.14)] backdrop-blur-md active:scale-92',
                  mobileUi.isFullscreen
                    ? 'border-teal-500/40 bg-teal-600/90 text-white'
                    : 'border-teal-900/15 bg-[#fbfdf9]/88 text-teal-900',
                ].join(' ')}
              >
                {mobileUi.isFullscreen ? (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                  </svg>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuDrawerOpen(true)}
              aria-label="展开工具菜单"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-teal-900/15 bg-[#fbfdf9]/88 text-teal-950 shadow-[0_6px_16px_rgba(15,41,38,0.14)] backdrop-blur-md active:scale-92"
            >
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Lightweight Dismissible Portrait -> Landscape Hint Pill (non-blocking!) */}
      {isCompactMobile &&
        mobileUi.isPortrait &&
        !currentWorld?.isHub && !mobileUi.landscapeHintDismissed &&
        !photoMode &&
        !anyModalOpen &&
        isReady && (
          <div
            className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3"
            style={{
              top: `calc(max(8px, var(--sat)) + ${isDriving ? 104 : walkingHintOffset}px)`,
            }}
          >
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-teal-500/35 bg-[#091e22]/78 px-3 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur-md">
              <span>📱 横屏游玩视野更广</span>
              {mobileUi.fullscreenSupported && (
                <button
                  type="button"
                  onClick={handleFullscreenClick}
                  className="rounded-full bg-teal-500 px-2 py-0.5 text-[10px] font-black text-slate-950 active:scale-95"
                >
                  一键全屏
                </button>
              )}
              <button
                type="button"
                onClick={dismissLandscapeHint}
                aria-label="关闭横屏提示"
                className="ml-0.5 text-white/70 hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>
        )}

      {/* One-time Lightweight iOS Safari Add-to-Home-Screen Fullscreen Banner */}
      {isCompactMobile &&
        mobileUi.isIosSafariPromptable &&
        !currentWorld?.isHub && !mobileUi.iosPwaHintDismissed &&
        !mobileUi.isPortrait &&
        !photoMode &&
        !anyModalOpen &&
        isReady && (
          <div
            className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3"
            style={{ top: 'calc(max(8px, var(--sat)) + 46px)' }}
          >
            <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-amber-400/40 bg-[#091e22]/80 px-3 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur-md">
              <span>添加到主屏幕可解锁 100% 无地址栏真全屏</span>
              <button
                type="button"
                onClick={() => setIosPwaModalOpen(true)}
                className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950"
              >
                查看步骤
              </button>
              <button
                type="button"
                onClick={dismissIosPwaHint}
                className="text-white/70"
                aria-label="忽略提示"
              >
                ✕
              </button>
            </div>
          </div>
        )}

      {simple && !anyModalOpen && !inTunnel && (
        <div className={'travel-ui'+(large?' large':'')+(minimal?' minimal':'')}>
          {city && <div hidden={photoMode || tools}>{cityGuide}</div>}
          {!photoMode && <>
            <button className="bg-tools" aria-expanded={tools} onClick={()=>{setTools(!tools);setEnvPanelOpen(false)}}>
              <svg viewBox="0 0 24 24" width="28" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 5H22M2 12H22M2 19H22"/></svg>
              {tools?'收起':'菜单'}
            </button>
            {!city && <div className="travel-quick"><button onClick={onTogglePhotoMode}>摄影</button><button onClick={onOpenWallet}>游章</button></div>}
            {tools && <aside className="travel-menu">
              <h2><i className="sun-medal"/>八桂行旅</h2>
              <p>{profile.nickname}　·　{economy.coins} 广旅币　·　{networkStatus==='online'?onlineCount+' 人在线':'本机漫游'}</p>
              <section>
                <button onClick={onOpenWardrobe}>个人中心 · 换装</button>
                <button onClick={onOpenWallet}>旅行护照　{stampedCount}</button>
                <button onClick={()=>onOpenMiniGameHub?.('games')}>游乐与图鉴</button>
                <button onClick={onTogglePhotoMode}>行旅摄影　P</button>
                <button onClick={handleFullscreenClick}>切换全屏</button>
                <button onClick={()=>setEmoteMenuOpen(!emoteMenuOpen)}>联机互动</button>
                {emoteMenuOpen && QUICK_EMOTES.map(em=><button key={em.id} onClick={()=>{onTriggerEmote(em.id);setTools(false)}}>{em.label}</button>)}
                <button onClick={onToggleMute}>音效　{audioMuted?'关':'开'}</button>
                <button onClick={onToggleBgmMute}>音乐　{bgmMuted?'关':'开'}</button>
                <button onClick={onNextBgmTrack} title={bgmTrackName}>下一曲</button>
                <button onClick={()=>onChangeQualityTier?.(VISUAL_QUALITY_TIERS[(VISUAL_QUALITY_TIERS.indexOf(qualityTier)+1)%VISUAL_QUALITY_TIERS.length])}>画质　{QUALITY_PROFILE_SPECS[qualityTier].shortLabel}</button>
                <button onClick={onToggleTiltShift}>移轴　{tiltShiftEnabled?'开':'关'}</button>
                <button onClick={()=>setLarge(!large)}>大字　{large?'开':'关'}</button>
                <button onClick={()=>setMinimal(!minimal)}>精简　{minimal?'开':'关'}</button>
                <button title={'当前时间天气：'+environment.timeFormatted} disabled={!onUpdateEnvironment} onClick={()=>setEnvPanelOpen(!envPanelOpen)}>{environment.timeFormatted}　{environment.weatherLabel}</button>
              </section>
              {onUpdateEnvironment && envPanelOpen && <EnvironmentControlPanel environment={environment} onUpdateEnvironment={onUpdateEnvironment} onClose={()=>setEnvPanelOpen(false)}/>}
            </aside>}
          </>}
        </div>
      )}
      {/* Desktop Minimalist Cultural-Tourism HUD (hidden on compact mobile, Photo Mode, Onboarding, Fishing, or Rafting!) */}
      {!photoMode && !onboardingOpen && !fishingActive && !raftingActive && !isCompactMobile && !simple && (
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
            {!inTunnel && nearestPortalId && nearestPortalDist <= 260 && (
              <div className="flex w-fit items-center gap-1.5 rounded-full border border-emerald-700/20 bg-[#f0fdf7]/88 px-3 py-1 text-[11px] text-emerald-950 shadow-sm backdrop-blur-md">
                <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                  {nearestPortalCode}
                </span>
                <span className="font-bold">
                  {nearestPortalDist}m · {nearestPortalTitle}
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

              <div className="relative">
                <button
                  type="button"
                  disabled={!onUpdateEnvironment}
                  onClick={() => setEnvPanelOpen((v) => !v)}
                  title={`当前时间天气：${environment.timeFormatted} ${environment.phaseLabel} · ${environment.weatherLabel}`}
                  className={[
                    'flex h-8 cursor-pointer disabled:cursor-default items-center gap-1 rounded-full px-2.5 text-xs font-bold transition',
                    envPanelOpen
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-amber-900 hover:bg-amber-500/15',
                  ].join(' ')}
                >
                  <span>{environment.weatherIcon}</span>
                  <span className="font-mono text-[11px]">{environment.timeFormatted}</span>
                  <span className="hidden sm:inline">{environment.weatherLabel}</span>
                </button>

                {onUpdateEnvironment && envPanelOpen && (
                  <div className="absolute top-10 right-0 z-50">
                    <EnvironmentControlPanel
                      environment={environment}
                      onUpdateEnvironment={onUpdateEnvironment}
                      onClose={() => setEnvPanelOpen(false)}
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const idx = VISUAL_QUALITY_TIERS.indexOf(qualityTier);
                  const next = VISUAL_QUALITY_TIERS[(idx + 1) % VISUAL_QUALITY_TIERS.length];
                  onChangeQualityTier?.(next);
                }}
                title={`当前画质：${QUALITY_PROFILE_SPECS[qualityTier].label}（点击切换档位）`}
                className="flex h-8 cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-bold text-teal-900 transition hover:bg-teal-600/12"
              >
                <span>⚡</span>
                <span className="hidden lg:inline">
                  {QUALITY_PROFILE_SPECS[qualityTier].shortLabel}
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
            {perfStats && (debugVisible || colliderDebugVisible) && (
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
      {!clean && coinPopups.length > 0 && (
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

      {/* Unified Interactive Seat Pill (Desktop only; on mobile integrated into right thumb arc!) */}
      {!isCompactMobile &&
        !photoMode &&
        !inTunnel &&
        !anyModalOpen &&
        !fishingActive &&
        isReady &&
        !isDriving &&
        (isSeated || nearbySeatLabel) && (
          <div
            className={[
              'pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3',
              nearbyInteractableId || nearbyVehicleId ? 'bottom-34' : 'bottom-20',
            ].join(' ')}
          >
            <button
              type="button"
              id="guanglv-seat-prompt"
              onClick={onToggleSeat}
              className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full border border-teal-400/55 bg-[#0f232a]/88 px-4 py-2 text-xs font-extrabold text-slate-50 shadow-[0_8px_24px_rgba(0,0,0,0.28)] backdrop-blur-md transition hover:scale-105 active:scale-95 sm:text-sm"
            >
              {isSeated ? (
                <>
                  <span className="rounded-full bg-teal-500 px-2 py-0.5 text-[11px] font-black text-teal-950">
                    休憩中
                  </span>
                  <span>
                    {seatedLabel ?? '休憩长椅'} · 按 WASD / 空格 / C / F 起身
                  </span>
                </>
              ) : (
                <>
                  <span className="rounded-full bg-amber-500 px-2 py-0.5 font-mono text-[11px] font-black text-stone-950">
                    {nearbyInteractableId || nearbyVehicleId ? 'C' : 'F / C'}
                  </span>
                  <span>坐下休息 · {nearbySeatLabel}</span>
                </>
              )}
            </button>
          </div>
        )}

      {/* Context Interaction Floating Pill (Desktop only; on mobile integrated into right thumb arc!) */}
      {!isCompactMobile &&
        !photoMode &&
        !inTunnel &&
        !anyModalOpen &&
        isReady &&
        (nearbyInteractableId || nearbyVehicleId) &&
        !isDriving && (
        <div className="travel-interact pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center px-3">
          {nearbyInteractableId ? (
            <button
              type="button"
              onClick={onToggleInteract}
              className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-full border border-amber-500/45 bg-[#fbfdf9]/92 px-4 py-2 text-xs font-extrabold text-[#0f2926] shadow-[0_10px_28px_rgba(15,41,38,0.18)] backdrop-blur-md transition hover:scale-105 active:scale-95 sm:text-sm"
            >
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-1.5 font-mono text-xs font-black text-white">
                F
              </span>
              <span>{nearbyInteractableLabel}</span>
            </button>
          ) : nearbyVehicleId ? (
            <button
              type="button"
              onClick={onToggleInteract}
              className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-full border border-teal-600/35 bg-[#fbfdf9]/92 px-4 py-2 text-xs font-extrabold text-[#0f2926] shadow-[0_10px_28px_rgba(15,41,38,0.18)] backdrop-blur-md transition hover:scale-105 active:scale-95 sm:text-sm"
            >
              <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-teal-600 px-1.5 font-mono text-xs font-black text-white">
                F
              </span>
              <span>驾驶 · {nearbyVehicleName}</span>
              <span className="text-[11px] font-semibold text-teal-700">
                {nearbyVehicleDist}m
              </span>
            </button>
          ) : null}
        </div>
      )}

      {/* Lightweight Toast Notification */}
      {!clean && toastMessage && (
        <div
          className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4"
          style={portraitBay ? { top: 'calc(max(8px, var(--sat)) + 146px)' } : undefined}
        >
          <div className="rounded-full border border-teal-600/25 bg-[#fbfdf9]/95 px-4 py-2 text-xs font-extrabold text-teal-900 shadow-lg backdrop-blur-md">
            {toastMessage}
          </div>
        </div>
      )}

      {/* Bright Cultural-Tourism Boot Screen */}
      {!isReady && (
        <div className="travel-boot fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#e0f5f9] via-[#f4faf8] to-[#eef5ee] text-[#0f2926]">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-teal-700/15 bg-white p-2.5 shadow-lg">
            <img
              src="/assets/logos/guanglv-group.png"
              alt="广旅集团"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="mt-4 h-7 w-7 animate-spin rounded-full border-3 border-teal-600 border-t-transparent" />
          <div className="mt-3 text-base font-black tracking-wide">
            八桂行旅
          </div>
          <div className="mt-1 text-xs text-[#476661]">
            正在进入网上广旅…
          </div>
        </div>
      )}

      {/* Driving Speedometer Arc / Minimal Roaming Compass */}
      {(!simple || isDriving) && !clean && !onboardingOpen && !fishingActive && !activeMiniGame && <SpeedometerHud />}

      {/* Mobile AAA Virtual Controls (Dynamic Floating Joystick + Ergonomic Thumb Arc + Driving Pedals) */}
      {!photoMode && !anyModalOpen && (
        <VirtualJoystick
          onStickChange={onStickChange}
          onDrivePedalsChange={onDrivePedalsChange}
          onActionChange={onActionChange}
          onToggleInteract={onToggleInteract}
          onToggleSeat={onToggleSeat}
          onReset={onResetVehicle}
        />
      )}

      {/* Optional Lightweight Live Performance Pill (Mobile Drawer toggle / ?perf=1, default OFF) */}
      {perfStats && !clean && perfOverlayVisible && !onboardingOpen && (
        <div
          id="guanglv-perf-pill"
          className="pointer-events-none fixed left-1/2 z-40 -translate-x-1/2"
          style={{
            top: isCompactMobile ? 'max(8px, var(--sat))' : '12px',
          }}
        >
          <div className="flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/78 px-2.5 py-1 font-mono text-[10px] font-bold text-white shadow-md">
            <span
              className={
                perfStats.fps >= 55
                  ? 'text-emerald-300'
                  : perfStats.fps >= 40
                    ? 'text-amber-300'
                    : 'text-rose-300'
              }
            >
              {perfStats.fps} FPS
            </span>
            <span className="text-white/30">·</span>
            <span className="text-sky-200">{(perfStats.dpr ?? 1).toFixed(2)}×</span>
            <span className="text-white/30">·</span>
            <span>{perfStats.drawCalls} DC</span>
            <span className="text-white/30">·</span>
            <span>{Math.round(perfStats.triangles / 1000)}k▲</span>
            <span className="hidden text-white/30 sm:inline">·</span>
            <span className="hidden text-teal-300 sm:inline">
              {QUALITY_PROFILE_SPECS[qualityTier].shortLabel}
            </span>
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Utility Drawer & iOS PWA Fullscreen Guide */}
      <MobileMenuDrawer
        onSelectWorld={onSelectWorld}
        onOpenWardrobe={onOpenWardrobe}
        onOpenWallet={onOpenWallet}
        onOpenMiniGameHub={onOpenMiniGameHub}
        onTogglePhotoMode={onTogglePhotoMode}
        onResetVehicle={onResetVehicle}
        onToggleMute={onToggleMute}
        onToggleBgmMute={onToggleBgmMute}
        onNextBgmTrack={onNextBgmTrack}
        onChangeTimeOfDay={onChangeTimeOfDay}
        onUpdateEnvironment={onUpdateEnvironment}
        onChangeQualityTier={onChangeQualityTier}
        onToggleTiltShift={onToggleTiltShift}
        onTriggerEmote={onTriggerEmote}
        onToggleFullscreen={handleFullscreenClick}
        onChangeCameraSensitivity={onChangeCameraSensitivity}
      />

      {/* World Switcher Bar */}
      {(!simple || tools || !currentWorld?.isHub) && !clean && !onboardingOpen && !wardrobeOpen && !fishingActive && !raftingActive && !activeMiniGame && (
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
      <div hidden={clean}>
      <PostcardOverlay
        onHide={() => setViewfinder(false)}
        onCapturePostcard={onCapturePostcard}
        onExitPhotoMode={onTogglePhotoMode}
        onChangePose={onChangePhotoPose}
        onChangeFov={onChangePhotoFov}
        onChangeTimeOfDay={onChangeTimeOfDay}
        onUpdateEnvironment={onUpdateEnvironment}
        onPurchaseCosmetic={onPurchaseCosmetic}
        onPhotoTouchChange={onPhotoTouchChange}
      />

      </div>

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

      {/* Gulongshan 3D Underground River Rafting HUD */}
      <RaftingHud
        onSetMode={(mode) => onRaftingSetMode?.(mode)}
        onRestart={() => onRaftingRestart?.()}
        onExit={(landing) => onRaftingExit?.(landing)}
        onTogglePhotoMode={onTogglePhotoMode}
      />

      {/* Tongling Grand Canyon Jurassic Botany Study Guide Modal */}
      <BotanyGuideModal onClose={() => onCloseBotanyGuide?.()} />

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
