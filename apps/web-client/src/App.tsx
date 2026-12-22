declare const __WEATHER_DEBUG__: boolean;
import type { BayHud } from '@guanglv/world-baishawan';
import { CityGuide } from './CityGuide';
import { CityWalk, cityShops } from './CityWalk';
import React, { useCallback, useEffect, useRef } from 'react';
import { GuanglvEngine, type FishingHookedTarget } from '@guanglv/engine-core';
import {
  ALL_MINI_GAME_MANIFESTS,
  BAGUI_FISH_CATALOG,
  M5_SPDX_AUDIT_LIST,
  getMiniGamePlugin,
  miniGameSfx,
  resolveMiniGameFromInteractable,
  rollBaguiFishSpecies,
  type MiniGameResult,
  type MiniGameSlotId,
} from '@guanglv/mini-games';
import {
  CANYON_STAMPS,
  BAISHAWAN_ACTIVITY_STAMPS,
  QUALITY_PROFILE_SPECS,
  QUICK_EMOTES,
  VEHICLE_KINDS,
  getLandmarkById,
  getPassportTotalCount,
  type AvatarConfig,
  type QuickEmoteId,
  type UnlockableFilterId,
  type VehiclePaintId,
  type VisualQualityTier,
  type WorldEnvironmentControlPatch,
  type ActivityPresenceState,
} from '@guanglv/shared-protocol';
import {
  HudOverlay,
  PHOTO_FILTER_CSS, useStudio, grading, localPhotos, neutral,
  canyonPhoto,
  saveCanyonPhoto,
  composePostcardPng,
  useHudStore,
  type BotanyGuideCardState,
  type PhotoPoseId,
  type RaftingHudState,
  type TimeOfDayId,
} from '@guanglv/ui-hud';
import {
  DEFAULT_WORLD_ID,
  WORLD_REGISTRY,
  getAllWorldMetas,
  getWorldEntry,
} from '@worlds/registry';
import { HybridGuanglvBridge } from './services/bridge-adapter';
import { MultiplayerClient } from './services/multiplayer-client';
import {
  bindMobileViewportSync,
  toggleMobileFullscreen,
} from './services/viewport-fullscreen';

declare global {
  interface Window {
    __guanglvEngine?: GuanglvEngine;
    __guanglvBridge?: HybridGuanglvBridge;
    __guanglvM5?: {
      manifests: typeof ALL_MINI_GAME_MANIFESTS;
      fishCatalog: typeof BAGUI_FISH_CATALOG;
      spdxAudit: typeof M5_SPDX_AUDIT_LIST;
      launchMiniGame: (gameId: MiniGameSlotId) => void;
      openHub: (tab?: 'games' | 'dex' | 'garage') => void;
      closeAll: () => void;
      getStoreSnapshot: () => ReturnType<typeof useHudStore.getState>;
    };
  }
}

function resolveInitialWorldId(): string {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('world');
  if (requested) {
    const entry = getWorldEntry(requested);
    if (entry?.load) return entry.meta.id;
  }
  return DEFAULT_WORLD_ID;
}

const BayControls = React.lazy(() => import('./BayControls'));

function toBaishawanActivity(hud?: BayHud): ActivityPresenceState | null {
  if (!hud) return null;
  const sea = hud.sea;
  // 走到提示区或打开选单时尚未登艇，不占用其他玩家的席位。
  if (sea && (sea.phase === 'near' || sea.phase === 'choose')) return null;
  let kind: ActivityPresenceState['kind'];
  if (sea) {
    const sports = { boat: 'kayak', fly: 'flyboard', hunt: 'tide', swim: 'swim' } as const;
    kind = sports[sea.sport];
  } else if (hud.mode === 'pool') kind = 'floating';
  else if (hud.mode === 'salt' || hud.mode === 'art') kind = 'salt-art';
  else if (hud.mode === 'stay') kind = 'water-house';
  else return null;

  let seatId = null;
  if (kind === 'kayak') seatId = sea?.choice === 3 ? 'tandem-kayak' : 'kayak';
  if (kind === 'water-house') seatId = hud.houseId ?? null;
  return {
    worldId: 'world-baishawan',
    kind,
    phase: sea?.phase ?? (hud.poolPhase === 'leaving' ? 'leaving' : 'active'),
    paddle: sea?.paddle ?? null,
    seatId,
    updatedAt: Date.now(),
  };
}

export const App: React.FC = () => {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const [visits, setVisits] = React.useState(() => new Set<string>());
  const engineRef = useRef<GuanglvEngine | null>(null);
  const bayCaption = React.useRef('');
  const bayReading = React.useRef(false);
  const [bay, setBay] = React.useState<BayHud>();
  const sendBay = useCallback((command: string, payload?: Record<string, unknown>) => {
    engineRef.current?.sendWorldCommand(command, payload);
  }, []);
  const bridgeRef = useRef<HybridGuanglvBridge | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const raftingRewardedRunRef = useRef<boolean>(false);
  const bayActivityStampRef = useRef(new Set<string>());

  const showToast = useCallback((msg: string) => {
    useHudStore.getState().setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      useHudStore.getState().setToastMessage(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const flashCoinPopup = useCallback((delta: number, label: string) => {
    const store = useHudStore.getState();
    store.pushCoinPopup(delta, label);
    const latest = useHudStore.getState().coinPopups.at(-1);
    if (latest) {
      window.setTimeout(() => {
        useHudStore.getState().dismissCoinPopup(latest.id);
      }, 2800);
    }
  }, []);

  const launchYongjiangFishing = useCallback(
    (pierId = 'north', payload?: Record<string, unknown>) => {
      const eng = engineRef.current;
      if (!eng) return;
      const currentWorldId = useHudStore.getState().currentWorld?.id ?? DEFAULT_WORLD_ID;
      const landmarkId =
        typeof payload?.landmarkId === 'string'
          ? payload.landmarkId
          : pierId === 'south'
            ? 'yongjiang-pier-south'
            : 'yongjiang-pier-north';
      const landmark = getLandmarkById(landmarkId);
      const targetWorldId = landmark?.worldId ?? 'world-hub-port';
      if (currentWorldId !== targetWorldId) {
        showToast('邕江木码头位于「广旅总部活力城」，正在为您开启返程隧道…');
        eng.setModalOpen(false);
        useHudStore.getState().setMiniGameHubOpen(false);
        eng.travelTo(targetWorldId);
        return;
      }

      const isSouth = pierId === 'south';
      const payloadStand = Array.isArray(payload?.standPos)
        ? (payload.standPos as [number, number, number])
        : null;
      const standPos: [number, number, number] =
        payloadStand ?? (isSouth ? [-156.2, 0.14, 102] : [-156.2, 0.14, 34]);
      const waterY = typeof payload?.waterY === 'number' ? payload.waterY : -0.58;
      const castDirX = typeof payload?.castDirX === 'number' ? payload.castDirX : -1;
      const castYaw = typeof payload?.castYaw === 'number' ? payload.castYaw : undefined;
      const pierLabel = isSouth ? '邕江南木码头' : '邕江北木码头';

      useHudStore.getState().setMiniGameHubOpen(false);
      useHudStore.getState().setActiveMiniGame(null);
      useHudStore.getState().setLastFishCatchBanner(null);

      eng.startFishingSession({
        pierId,
        pierLabel,
        standPos,
        waterY,
        castDirX,
        castYaw,
        rollTarget: (): FishingHookedTarget => {
          const rolled = rollBaguiFishSpecies(0.15);
          return {
            speciesId: rolled.species.id,
            speciesName: rolled.species.name,
            rarity: rolled.species.rarity,
            rarityLabel: rolled.species.rarityLabel,
            weightKg: rolled.weightKg,
            lengthCm: rolled.lengthCm,
            rewardCoins: rolled.species.rewardCoins,
            difficulty: rolled.species.difficulty,
            aiBehavior: rolled.species.aiBehavior,
            bodyColor: rolled.species.bodyColor,
            finColor: rolled.species.finColor,
            badgeColor: rolled.species.badgeColor,
            icon: rolled.species.icon,
            description: rolled.species.description,
            bonusVoucherTemplateId: rolled.species.bonusVoucherTemplateId,
          };
        },
        onEvent: (ev) => {
          if (ev.type === 'cast') miniGameSfx.playCast();
          else if (ev.type === 'splash') miniGameSfx.playSplash(false);
          else if (ev.type === 'nibble') miniGameSfx.playTone(540, 0.06, 'sine', 0.07, 460);
          else if (ev.type === 'bite') miniGameSfx.playBiteAlert();
          else if (ev.type === 'reel-tick') miniGameSfx.playReelTick();
          else if (ev.type === 'escaped') {
            miniGameSfx.playFail();
            showToast('鱼儿挣脱回邕江了，调整节奏再抛一竿吧！');
          } else if (ev.type === 'caught' && ev.target) {
            miniGameSfx.playWin();
            const target = ev.target;
            const bridge = bridgeRef.current;
            const worldId = useHudStore.getState().currentWorld?.id ?? DEFAULT_WORLD_ID;
            if (bridge) {
              void bridge
                .recordFishCatch({
                  speciesId: target.speciesId,
                  speciesName: target.speciesName,
                  rarity: target.rarity,
                  weightKg: target.weightKg,
                  lengthCm: target.lengthCm,
                  rewardCoins: target.rewardCoins,
                  worldId,
                  pierId,
                  bonusVoucherTemplateId: target.bonusVoucherTemplateId,
                })
                .then((res) => {
                  useHudStore.getState().setEconomy(res.economy);
                  useHudStore.getState().setLastFishCatchBanner({
                    speciesId: target.speciesId,
                    speciesName: target.speciesName,
                    rarity: target.rarity,
                    rarityLabel: target.rarityLabel,
                    icon: target.icon,
                    weightKg: target.weightKg,
                    lengthCm: target.lengthCm,
                    deltaCoins: res.deltaCoins,
                    isNewSpecies: res.isNewSpecies,
                    isNewRecord: res.isNewRecord,
                    description: target.description,
                    bonusVoucherCode: res.bonusVoucher?.code,
                  });
                  flashCoinPopup(res.deltaCoins, `邕江钓获·${target.speciesName}`);
                  showToast(res.message);
                });
            }
          }
        },
        onSnapshot: (snap) => {
          useHudStore.getState().setFishingState({
            active: snap.active,
            pierId: snap.pierId,
            pierLabel: snap.pierLabel,
            phase: snap.phase,
            chargePower: snap.chargePower,
            castDistanceM: snap.castDistanceM,
            biteTimeLeft: snap.biteTimeLeft,
            fishPos: snap.fishPos,
            barPos: snap.barPos,
            barSize: snap.barSize,
            captureProgress: snap.captureProgress,
            isBarOverlapping: snap.isBarOverlapping,
            hooked: snap.hooked
              ? {
                  speciesId: snap.hooked.speciesId,
                  speciesName: snap.hooked.speciesName,
                  rarity: snap.hooked.rarity,
                  rarityLabel: snap.hooked.rarityLabel,
                  icon: snap.hooked.icon,
                }
              : null,
            statusHint: snap.statusHint,
            sessionCatches: snap.sessionCatches,
          });
        },
      });
    },
    [flashCoinPopup, showToast]
  );

  const launchMiniGame = useCallback(
    (gameId: MiniGameSlotId, interactableId?: string, payload?: Record<string, unknown>) => {
      const plugin = getMiniGamePlugin(gameId);
      if (!plugin) return;
      const eng = engineRef.current;
      if (plugin.manifest.hostMode === 'world-3d') {
        const pierId = typeof payload?.pierId === 'string' ? payload.pierId : 'north';
        launchYongjiangFishing(pierId, payload);
        return;
      }
      eng?.audio.playUiConfirm();
      eng?.setModalOpen(true);
      useHudStore.getState().setMiniGameHubOpen(false);
      useHudStore.getState().setActiveMiniGame({ gameId, interactableId, payload });
    },
    [launchYongjiangFishing]
  );

  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const store = useHudStore.getState();
    store.setWorlds(getAllWorldMetas());
    store.setReady(false);

    const bridge = new HybridGuanglvBridge();
    bridgeRef.current = bridge;
    window.__guanglvBridge = bridge;

    let sessionReady = false;
    const awardVisit = async (route: keyof typeof CANYON_STAMPS) => {
      if (!sessionReady || useHudStore.getState().currentWorld?.id !== 'world-gulongshan') return;
      const stamp = CANYON_STAMPS[route];
      const res = await bridge.claimReward({
        actionKey: 'first:' + stamp.id, worldId: stamp.worldId,
        deltaCoins: stamp.rewardCoins, reason: stamp.label, stampId: stamp.id,
      });
      if (!sessionReady) return;
      useHudStore.getState().setEconomy(res.economy);
      if (res.granted) {
        engine.audio.playStampCeremony();
        flashCoinPopup(res.deltaCoins, stamp.label);
        showToast(`「${stamp.label}」已盖章，可在旅行护照查看双峡相册与模拟体验券`);
      }
    };
    const onView = () => { void awardVisit('view'); };
    window.addEventListener('tongling-view', onView);

    const awardBayActivity = (key: keyof typeof BAISHAWAN_ACTIVITY_STAMPS, memory: string, workId?: string) => {
      if (!sessionReady || useHudStore.getState().currentWorld?.id !== 'world-baishawan') return;
      const stamp = BAISHAWAN_ACTIVITY_STAMPS[key];
      if (bayActivityStampRef.current.has(stamp.id)) return;
      bayActivityStampRef.current.add(stamp.id);
      const env = useHudStore.getState().environment;
      void bridge.claimReward({
        actionKey: `baishawan:activity:${key}`,
        worldId: stamp.worldId,
        reason: stamp.label,
        deltaCoins: stamp.rewardCoins,
        stampId: stamp.id,
        details: {
          location: key === 'visit' ? '白沙湾入口' : stamp.label,
          timeOfDay: env.timeHours < 6 ? '清晨' : env.timeHours < 11 ? '上午' : env.timeHours < 14 ? '正午' : env.timeHours < 18 ? '下午' : '夜间',
          weather: env.rainIntensity > 0.02 ? '雨中' : env.cloudCoverage > 0.7 ? '多云' : '晴朗',
          workId,
          memory,
        },
      }).then((res) => {
        useHudStore.getState().setEconomy(res.economy);
        if (res.granted) showToast(`旅行护照已记录「${stamp.label}」 · 广旅币 +${res.deltaCoins}`);
      }).catch(() => { bayActivityStampRef.current.delete(stamp.id); });
    };

    const mp = new MultiplayerClient({
      onStatusChange: (status) => {
        useHudStore.getState().setNetworkStatus(status);
      },
      onWelcome: (sessionId) => {
        engineRef.current?.setLocalSessionId(sessionId);
      },
      onEnvironmentSync: (envState) => {
        engineRef.current?.applyServerEnvironment(envState);
      },
      onSnapshot: (_worldId, players, onlineTotal) => {
        useHudStore.getState().setOnlineCount(onlineTotal);
        engineRef.current?.syncRemoteSnapshot(players);
      },
      onBayOccupied: (seatId) => {
        const engine = engineRef.current;
        const activity = engine?.getLocalPosePacket().activity;
        if (!engine || !activity || activity.seatId !== seatId) return;
        if (activity.kind === 'kayak') engine.sendWorldCommand('sea', { key: 'KeyX' });
        if (activity.kind === 'water-house') engine.sendWorldCommand('bay-exit');
        showToast('这个位置已有游客使用，请换一处或稍后再试');
      },
      onPlayerJoined: (player, onlineTotal) => {
        useHudStore.getState().setOnlineCount(onlineTotal);
        engineRef.current?.upsertRemotePlayer(player);
      },
      onPlayerUpdated: (sessionId, patch) => {
        engineRef.current?.patchRemotePlayer(sessionId, patch);
      },
      onPlayerLeft: (sessionId, onlineTotal) => {
        useHudStore.getState().setOnlineCount(onlineTotal);
        engineRef.current?.removeRemotePlayer(sessionId);
      },
      onPlayerEmote: (sessionId, emote) => {
        engineRef.current?.triggerRemoteEmote(sessionId, emote);
      },
    });
    mpRef.current = mp;

    const engine = new GuanglvEngine({
      container,
      registry: WORLD_REGISTRY,
      callbacks: {
        onWorldChanged: (meta) => {
          useHudStore.getState().setCurrentWorld(meta);
          if (meta.id === 'world-baishawan') awardBayActivity('visit', '从南宁进入白沙湾');
          else engineRef.current?.setLocalActivityPresence(null);
          // 跨世界后清空上一世界的活动 HUD，避免盐海漂浮、漂流或读报状态残留。
          bayReading.current = false;
          setBay(undefined);
          const previousFishing = useHudStore.getState().fishing;
          useHudStore.getState().setFishingState({
            ...previousFishing,
            active: false,
            phase: 'inactive',
            chargePower: 0,
            biteTimeLeft: 0,
            hooked: null,
            statusHint: '',
            sessionCatches: 0,
          });
          useHudStore.getState().setRaftingState({ active: false, finished: false, progressPct: 0, inCave: false, inStarlightCave: false });
          useHudStore.getState().setActiveMiniGame(null);
          if (meta.id === 'world-gulongshan' && sessionReady) void bridge.recordCanyonVisit('arrival');
          mp.switchWorld(meta.id, engineRef.current?.getLocalPosePacket());
        },
        onTransitionChange: (state) => {
          useHudStore.getState().setTransition(state);
        },
        onTelemetry: (telemetry) => {
          useHudStore.getState().setTelemetry(telemetry);
        },
        onPerfStats: (stats) => {
          useHudStore.getState().setPerfStats(stats);
        },
        onPointerLockChange: (locked) => {
          useHudStore.getState().setPointerLocked(locked);
        },
        onLocalPoseSample: (pose) => {
          const state = useHudStore.getState();
          if (state.photoMode && state.currentWorld?.id === 'world-baishawan') {
            pose.activity = {
              worldId: 'world-baishawan', kind: 'photography', phase: 'active',
              seatId: pose.activity?.seatId, updatedAt: Date.now(),
            };
          }
          mp.sendPose(pose);
        },
        onQualityChanged: (profile) => {
          useHudStore.getState().setQualityTier(profile.tier);
        },
        onEnvironmentChange: (envSnap) => {
          useHudStore.getState().setEnvironment(envSnap);
        },
        onWorldEvent: (eventType, payload) => {
          if (eventType === 'bay-caption') {
            bayCaption.current = String(payload?.title ?? '');
            return;
          }
          if (eventType === 'bay-hud') {
            const hud = payload as BayHud | undefined;
            const activity = toBaishawanActivity(hud);
            engine.setLocalActivityPresence(activity);
            if (hud?.mode === 'stay') awardBayActivity('waterHouse', '入住水屋，记录听海与露台回忆', hud.houseId ?? 'water-house');
            if (hud?.mode === 'pool') awardBayActivity('floating', '盐海漂浮与池边读报', hud.floating);
            if (hud?.mode === 'salt' || hud?.mode === 'art') awardBayActivity('saltArt', '盐田拓纹与盐画作品', 'salt-art');
            if (hud?.sea?.sport === 'fly' && ['choose', 'play', 'result'].includes(hud.sea.phase)) awardBayActivity('flyboard', hud.sea.phase === 'result' ? '水上飞人表演已结算' : '水上飞人观演/试飞');
            if (hud?.sea?.sport === 'boat' && ['play', 'result'].includes(hud.sea.phase)) awardBayActivity('kayak', '皮划艇沿静湾航线划行');
            if (hud?.sea?.sport === 'hunt' && ['inspect', 'observe', 'result'].includes(hud.sea.phase)) awardBayActivity('tide', '潮滩调查、观察并放归');
            if (hud?.sea?.sport === 'swim' && hud.sea.phase === 'play') awardBayActivity('visit', '主滩下水，白沙湾到访已确认');
            bayReading.current = hud?.mode === 'pool' && hud.floating === 'paper' && hud.poolPhase === 'ready';
            setBay(hud);
            return;
          }
          if (eventType === 'rafting-hud' && payload) {
            const snap = payload as Partial<RaftingHudState>;
            if (snap.active && !useHudStore.getState().rafting.active) void bridge.recordCanyonVisit('board');
            useHudStore.getState().setRaftingState(snap);
            if (!snap.active || !snap.finished) {
              raftingRewardedRunRef.current = false;
            } else if (snap.finished && !raftingRewardedRunRef.current) {
              raftingRewardedRunRef.current = true;
              void awardVisit('passage');
            }
          }
        },
        onInteractableTriggered: (interactable) => {
          if (cityShops.some(([id]) => id === interactable.id)) {
            setVisits(prev => prev.has(interactable.id) ? prev : new Set(prev).add(interactable.id));
          }
          const gulongAction = interactable.payload?.gulongAction;
          const worldTravel = interactable.payload?.worldTravel;
          if (typeof worldTravel === 'string') {
            engine.audio.playUiConfirm();
            showToast(`已接入${getWorldEntry(worldTravel)?.meta.name ?? '目的地'}滨海道，正在驶入隧道…`);
            engine.travelTo(worldTravel);
            return;
          }
          if (gulongAction === 'start-rafting') {
            engine.audio.playUiConfirm();
            engine.sendWorldCommand('rafting-start', { mode: 'fun' });
            showToast('已穿上救生衣与头灯安全帽，开启古龙山暗河漂流！');
            return;
          }
          if (gulongAction === 'shuttle-to-launch') {
            engine.audio.playUiConfirm();
            engine.sendWorldCommand('shuttle-to-launch');
            showToast('广旅观光接驳车已送您返回起漂码头！');
            return;
          }
          if (gulongAction === 'shuttle-to-tongling-gate') {
            engine.audio.playUiConfirm();
            engine.sendWorldCommand('shuttle-to-tongling-gate');
            showToast('已返回通灵大峡谷门前停车场，可继续自由驾车环游！');
            return;
          }
          if (typeof gulongAction === 'string' && gulongAction.startsWith('shuttle-to-')) {
            engine.audio.playUiConfirm();
            engine.sendWorldCommand(gulongAction);
            return;
          }
          if (gulongAction === 'open-botany' && interactable.payload?.botanyGuide) {
            const guide = interactable.payload.botanyGuide as BotanyGuideCardState;
            engine.audio.playUiConfirm();
            engine.setModalOpen(true);
            useHudStore.getState().markBotanyUnlocked(guide.id);
            useHudStore.getState().setActiveBotanyGuide(guide);
            // Fall through to claim the idempotent +50 botany coin reward!
          }
          if (interactable.kind === 'exhibition-pillar') {
            engine.audio.playUiConfirm();
            engine.setModalOpen(true);
            useHudStore.getState().setExhibitionOpen(true);
            return;
          }
          if (interactable.kind === 'shop') {
            engine.audio.playUiConfirm();
            engine.setModalOpen(true);
            useHudStore.getState().setWalletOpen(true);
            return;
          }

          // M5 Mini-Game & 3D Yongjiang Fishing Landmark Binding
          if (interactable.kind === 'activity') {
            const matchedPlugin = resolveMiniGameFromInteractable(interactable);
            if (matchedPlugin) {
              launchMiniGame(matchedPlugin.manifest.id, interactable.id, interactable.payload);
              return;
            }
          }

          // Generic unified reward/landmark/activity handler across ALL worlds!
          const curWorldId = useHudStore.getState().currentWorld?.id ?? DEFAULT_WORLD_ID;
          const rewardKey = interactable.rewardKey ?? `interactable:${interactable.id}`;
          const rewardCoins = interactable.rewardCoins ?? (interactable.kind === 'landmark' ? 100 : 50);
          const stampId =
            interactable.stampId ?? (interactable.kind === 'landmark' ? interactable.id : undefined);

          void bridge
            .claimReward({
              actionKey: rewardKey,
              worldId: curWorldId,
              reason: interactable.sublabel ?? interactable.label,
              deltaCoins: rewardCoins,
              stampId,
            })
            .then((res) => {
              useHudStore.getState().setEconomy(res.economy);
              const total = res.economy.stamps.length;
              const catalogTotal = Math.max(getPassportTotalCount(), total);
              if (res.granted) {
                engine.audio.playStampCeremony();
                flashCoinPopup(res.deltaCoins, interactable.sublabel ?? interactable.label);
                showToast(
                  stampId
                    ? `已点亮「${interactable.sublabel ?? interactable.label}」（${total}/${catalogTotal}）· 广旅币 +${res.deltaCoins}！`
                    : `${res.message}！`
                );
              } else {
                engine.audio.playUiConfirm();
                showToast(
                  stampId
                    ? `「${interactable.sublabel ?? interactable.label}」已打卡（当前护照 ${total}/${catalogTotal}）`
                    : res.message
                );
              }
            });
        },
      },
    });

    engineRef.current = engine;
    useHudStore.getState().setQualityTier(engine.getVisualQuality());
    engine.setTouchSensitivity(useHudStore.getState().mobileUi.cameraSensitivity);
    if (__WEATHER_DEBUG__) {
      window.__guanglvEngine = engine;
      window.__guanglvM5 = {
        manifests: ALL_MINI_GAME_MANIFESTS,
        fishCatalog: BAGUI_FISH_CATALOG,
        spdxAudit: M5_SPDX_AUDIT_LIST,
        launchMiniGame: (gameId) => launchMiniGame(gameId),
        openHub: (tab = 'games') => {
          engine.setModalOpen(true);
          useHudStore.getState().setMiniGameHubOpen(true, tab);
        },
        closeAll: () => {
          useHudStore.getState().setActiveMiniGame(null);
          useHudStore.getState().setMiniGameHubOpen(false);
          engine.exitFishingSession();
          engine.setModalOpen(false);
        },
        getStoreSnapshot: () => useHudStore.getState(),
      };
    }

    let cancelled = false;
    const initialWorldId = resolveInitialWorldId();
    const skipOnboardingParam =
      new URLSearchParams(window.location.search).get('skipOnboarding') === '1';

    void Promise.all([engine.start(initialWorldId), bridge.bootstrapSession()])
      .then(async ([, session]) => {
        if (cancelled) return;
        const st = useHudStore.getState();
        sessionReady = true;
        if (initialWorldId === 'world-gulongshan') void bridge.recordCanyonVisit('arrival');
        st.setProfile(session.profile);
        if (canyonPhoto(session.profile.userId,'fern')) st.markBotanyUnlocked('tongling-botany-alsophila');
        st.setEconomy(session.economy);
        st.setNetworkStatus(session.mode === 'server' ? 'connecting' : 'offline-fallback');
        if (session.environment) {
          engine.applyServerEnvironment(session.environment);
        } else {
          st.setEnvironment(engine.getEnvironmentSnapshot());
        }

        // 独立天气预览只覆盖本机，玩家构建会移除这段入口。
        if (__WEATHER_DEBUG__ && initialWorldId === 'world-hub-port') {
          const weather = new URLSearchParams(window.location.search).get('previewWeather');
          if (weather === 'clear' || weather === 'light-rain' || weather === 'storm') {
            st.setEnvironment(engine.updateEnvironment({
              timeMode: 'paused', timeHours: 15, weatherMode: 'manual', weather,
            }));
          }
        }

        await engine.setAvatarAppearance(session.profile.avatar, session.profile.nickname);
        if (cancelled) return;

        st.setReady(true);

        if (initialWorldId === 'world-baishawan') awardBayActivity('visit', '抵达白沙湾入口');

        if (session.mode === 'server') {
          mp.connect(session.token, initialWorldId, engine.getLocalPosePacket());
        }

        if (!session.profile.onboarded && !skipOnboardingParam) {
          engine.setAvatarPreviewMode(true);
          useHudStore.getState().setOnboardingOpen(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[App] Failed to start GuanglvEngine:', err);
        }
      });

    return () => {
      cancelled = true;
      sessionReady = false;
      window.removeEventListener('tongling-view', onView);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      mp.dispose();
      engine.dispose();
      if (window.__guanglvEngine === engine) {
        delete window.__guanglvEngine;
      }
      if (window.__guanglvBridge === bridge) {
        delete window.__guanglvBridge;
      }
      delete window.__guanglvM5;
      engineRef.current = null;
      bridgeRef.current = null;
      mpRef.current = null;
    };
  }, [flashCoinPopup, launchMiniGame, showToast]);

  // Bind dynamic mobile viewport height (100dvh / visualViewport), orientation & fullscreen sync
  useEffect(() => {
    const unbind = bindMobileViewportSync((snap) => {
      useHudStore.getState().setMobileViewport({
        isTouchDevice: snap.isTouchDevice,
        isCompactViewport: snap.isCompactViewport,
        isPortrait: snap.isPortrait,
        isFullscreen: snap.isFullscreen,
        isStandalonePwa: snap.isStandalonePwa,
        fullscreenSupported: snap.fullscreenSupported,
        isIosSafariPromptable: snap.isIosSafariPromptable,
      });
      engineRef.current?.triggerResize();
    });
    return unbind;
  }, []);

  // Sync PhotoMode entry/exit with engine Free-Fly PhotoCameraController & actor freeze
  const photoMode = useHudStore((s) => s.photoMode);
  const studio = useStudio();
  const desktop = useHudStore(s => !s.mobileUi.isCompactViewport);
  const photoFilter = useHudStore((s) => s.photoFilter);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sendWorldCommand('bay-photo', { active: photoMode });
    window.dispatchEvent(new CustomEvent('gulong-photo-state', {detail:photoMode}));
    if (photoMode) {
      eng.enterPhotoMode();
      useHudStore.getState().setPhotoPose('stand');
      useHudStore.getState().setPhotoFov(eng.getPhotoCameraStatus().fov);
      const timer = window.setInterval(() => {
        const status = eng.getPhotoCameraStatus();
        if (status.active) {
          useHudStore.getState().setPhotoFov(status.fov);
        }
      }, 100);
      return () => window.clearInterval(timer);
    } else {
      eng.exitPhotoMode();
    }
  }, [photoMode]);

  useEffect(() => {
    const eng = engineRef.current;
    if (!photoMode || !desktop || !eng) return;
    const depth = !eng.renderPipeline.isDirectMsaaPath();
    useStudio.setState({ depth });
    const apply = (s: typeof studio) => {
      eng.photoCamera.rollDegrees = s.roll;
      if (!depth) return;
      const [x,y,z] = useHudStore.getState().telemetry.position;
      eng.renderPipeline.setPhotoDepth({
        aperture: s.aperture, focus: s.focus,
        subject: s.auto ? eng.camera.position.clone().set(x,y+1,z) : null,
      });
    };
    apply(useStudio.getState());
    const unsubscribe = useStudio.subscribe(apply);
    return () => {
      unsubscribe();
      eng.photoCamera.rollDegrees = 0;
      eng.renderPipeline.setPhotoDepth(null);
      useStudio.setState({ ...neutral, notice: '' });
    };
  }, [photoMode,desktop]);

  // Global keyboard shortcuts: F3 (perf), F4 (Rapier collider wireframe), P (photo), Escape (modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'F3') {
        e.preventDefault();
        useHudStore.getState().toggleDebugVisible();
        return;
      }
      if (e.code === 'F4') {
        e.preventDefault();
        const visible = engineRef.current?.toggleColliderDebug() ?? false;
        useHudStore.getState().setColliderDebugVisible(visible);
        showToast(visible ? '已开启 Rapier 物理碰撞线框 (F4)' : '已关闭物理碰撞线框');
        return;
      }
      if (e.code === 'KeyP') {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const state = useHudStore.getState();
        if (
          state.exhibitionOpen ||
          state.onboardingOpen ||
          state.wardrobeOpen ||
          state.walletOpen ||
          state.activeMiniGame ||
          state.miniGameHubOpen ||
          state.fishing.active ||
          state.transition.active
        ) {
          return;
        }
        e.preventDefault();
        const nextPhoto = !state.photoMode;
        if (nextPhoto) engineRef.current?.enterPhotoMode();
        else engineRef.current?.exitPhotoMode();
        engineRef.current?.audio.playUiConfirm();
        state.setPhotoMode(nextPhoto);
        return;
      }
      if (e.code === 'Escape') {
        const state = useHudStore.getState();
        if (state.activeMiniGame) {
          state.setActiveMiniGame(null);
          engineRef.current?.setModalOpen(false);
        } else if (state.miniGameHubOpen) {
          state.setMiniGameHubOpen(false);
          engineRef.current?.setModalOpen(false);
        } else if (state.exhibitionOpen) {
          state.setExhibitionOpen(false);
          engineRef.current?.setModalOpen(false);
        } else if (state.walletOpen) {
          state.setWalletOpen(false);
          engineRef.current?.setModalOpen(false);
        } else if (state.wardrobeOpen) {
          state.setWardrobeOpen(false);
          engineRef.current?.setAvatarPreviewMode(false);
          const committed = state.profile;
          void engineRef.current?.setAvatarAppearance(committed.avatar, committed.nickname);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showToast]);

  const handleSelectWorld = useCallback((worldId: string) => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.travelTo(worldId);
  }, []);

  const handleStickChange = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchStick(x, y);
  }, []);

  const handleDrivePedalsChange = useCallback((steer: number, throttle: number, brake: boolean) => {
    engineRef.current?.setTouchDrivePedals(steer, throttle, brake);
  }, []);

  const handlePhotoTouchChange = useCallback((strafe: number, forward: number, vertical: number) => {
    engineRef.current?.setTouchPhotoInput(strafe, forward, vertical);
  }, []);

  const handleActionChange = useCallback(
    (action: 'boost' | 'handbrake' | 'horn' | 'brake', pressed: boolean) => {
      engineRef.current?.setTouchAction(action, pressed);
    },
    []
  );

  const handleToggleFullscreen = useCallback(() => {
    void toggleMobileFullscreen(true).then((entered) => {
      engineRef.current?.triggerResize();
      showToast(entered ? '已进入横屏全屏手游模式' : '已退出全屏模式');
    });
  }, [showToast]);

  const handleChangeCameraSensitivity = useCallback((scale: number) => {
    engineRef.current?.setTouchSensitivity(scale);
  }, []);

  const handleToggleInteract = useCallback(() => {
    engineRef.current?.toggleVehicleInteract();
  }, []);

  const handleResetVehicle = useCallback(() => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.resetPlayerOrVehicle();
  }, []);

  const handleToggleMute = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.audio.unlock();
    const muted = eng.audio.toggleMute();
    miniGameSfx.setMuted(muted);
    useHudStore.getState().setAudioMuted(muted);
    showToast(muted ? '已静音全部声音' : '已开启环境、驾驶音效与 BGM');
  }, [showToast]);

  const handleToggleBgmMute = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.audio.unlock();
    const bgmMuted = eng.audio.toggleBgmMute();
    useHudStore.getState().setBgmMuted(bgmMuted);
    const snap = eng.audio.getBgmState();
    showToast(bgmMuted ? '已静音背景音乐' : `正在播放 BGM：${snap.trackName}`);
  }, [showToast]);

  const handleNextBgmTrack = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const track = eng.audio.nextBgmTrack();
    useHudStore.getState().setBgmTrackName(track.name);
    if (eng.audio.getBgmState().bgmMuted) {
      eng.audio.setBgmMuted(false);
      useHudStore.getState().setBgmMuted(false);
    }
    showToast(`切换文旅配乐：${track.name}`);
  }, [showToast]);

  const handleCityMap = useCallback((open: boolean) => {
    engineRef.current?.setModalOpen(open);
  }, []);

  const handleTogglePhotoMode = useCallback(() => {
    const state = useHudStore.getState();
    if (
      state.exhibitionOpen ||
      state.onboardingOpen ||
      state.wardrobeOpen ||
      state.walletOpen ||
      state.miniGameHubOpen ||
      state.activeMiniGame ||
      state.fishing.active ||
      state.transition.active
    ) {
      return;
    }
    const nextPhoto = !state.photoMode;
    if (nextPhoto) engineRef.current?.enterPhotoMode();
    else engineRef.current?.exitPhotoMode();
    engineRef.current?.audio.playUiConfirm();
    state.setPhotoMode(nextPhoto);
  }, []);

  const handleToggleSeat = useCallback(() => {
    engineRef.current?.toggleSeatAction();
  }, []);

  const handleChangePhotoPose = useCallback((pose: PhotoPoseId) => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.setPhotoPose(pose);
  }, []);

  const handleChangePhotoFov = useCallback((fov: number) => {
    useHudStore.getState().setPhotoFov(fov);
    engineRef.current?.setPhotoFov(fov);
  }, []);

  const handleChangeTimeOfDay = useCallback(
    (preset: TimeOfDayId) => {
      engineRef.current?.audio.playUiConfirm();
      engineRef.current?.setTimeOfDay(preset);
      useHudStore.getState().setTimeOfDay(preset);
      const label = preset === 'day' ? '清透晴昼' : preset === 'golden' ? '暖金午后' : '邕江日落';
      showToast(`已切换光影时段：${label}`);
    },
    [showToast]
  );

  const handleUpdateEnvironment = useCallback(
    (patch: WorldEnvironmentControlPatch) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.audio.playUiConfirm();
      const snap = eng.updateEnvironment(patch);
      useHudStore.getState().setEnvironment(snap);
      if (patch.syncToServer) {
        mpRef.current?.requestEnvironment();
        showToast('已恢复同步全局服务器时间与天气');
      } else if (patch.weather) {
        showToast(`气象切换：${snap.weatherIcon} ${snap.weatherLabel}`);
      } else if (patch.phaseId) {
        showToast(`光影切换：${snap.phaseIcon} ${snap.phaseLabel} (${snap.timeFormatted})`);
      }
    },
    [showToast]
  );

  const handleToggleTiltShift = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = !useHudStore.getState().tiltShiftEnabled;
    eng.audio.playUiConfirm();
    eng.setTiltShiftEnabled(next);
    useHudStore.getState().setTiltShiftEnabled(next);
    showToast(next ? '已开启微缩移轴景深（沙盘效果）' : '已关闭移轴景深');
  }, [showToast]);

  const handleCloseExhibition = useCallback(() => {
    useHudStore.getState().setExhibitionOpen(false);
    engineRef.current?.setModalOpen(false);
  }, []);

  const handleStampEarned = useCallback(() => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    const worldId = useHudStore.getState().currentWorld?.id ?? DEFAULT_WORLD_ID;
    void bridge
      .claimReward({
        actionKey: 'landmark:hq-exhibition-pillar',
        worldId,
        reason: '广旅总部数字展厅打卡',
        deltaCoins: 100,
        stampId: 'hq-exhibition-pillar',
      })
      .then((res) => {
        useHudStore.getState().setEconomy(res.economy);
        if (res.granted) {
          engineRef.current?.audio.playStampCeremony();
          flashCoinPopup(res.deltaCoins, '总部展厅首枚印章');
          showToast(`广旅探索护照首枚印章已点亮 · 广旅币 +${res.deltaCoins}！`);
        } else {
          showToast(res.message);
        }
      });
  }, [flashCoinPopup, showToast]);

  const handleOpenWardrobe = useCallback(() => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.setAvatarPreviewMode(true);
    useHudStore.getState().setWardrobeOpen(true);
  }, []);

  const handleCloseWardrobe = useCallback(() => {
    useHudStore.getState().setWardrobeOpen(false);
    engineRef.current?.setAvatarPreviewMode(false);
  }, []);

  const handlePreviewAvatar = useCallback((avatar: AvatarConfig, nickname: string) => {
    void engineRef.current?.setAvatarAppearance(avatar, nickname);
  }, []);

  const handleSaveProfile = useCallback(
    async (avatar: AvatarConfig, nickname: string, completeOnboarding = false) => {
      const bridge = bridgeRef.current;
      if (!bridge) return;
      const updated = await bridge.updateProfile({
        nickname,
        avatar,
        onboarded: completeOnboarding ? true : undefined,
      });
      useHudStore.getState().setProfile(updated);
      await engineRef.current?.setAvatarAppearance(updated.avatar, updated.nickname);
      mpRef.current?.syncProfile(updated.nickname, updated.avatar);
      useHudStore.getState().setOnboardingOpen(false);
      useHudStore.getState().setWardrobeOpen(false);
      engineRef.current?.setAvatarPreviewMode(false);
      engineRef.current?.audio.playStampCeremony();
      showToast(
        completeOnboarding
          ? `欢迎来到网上广旅，${updated.nickname}！已获赠 100 见面广旅币`
          : `形象已更新并同步给在线旅友：${updated.nickname}`
      );
    },
    [showToast]
  );

  const handleSkipOnboarding = useCallback(async () => {
    const bridge = bridgeRef.current;
    if (bridge) {
      const updated = await bridge.updateProfile({ onboarded: true });
      useHudStore.getState().setProfile(updated);
    }
    useHudStore.getState().setOnboardingOpen(false);
    engineRef.current?.setAvatarPreviewMode(false);
    engineRef.current?.audio.playUiConfirm();
    showToast(`已进入${useHudStore.getState().currentWorld?.name ?? '网上广旅'}，随时可在「换装」定制形象！`);
  }, [showToast]);

  const handlePurchaseCosmetic = useCallback(
    async (itemId: string): Promise<boolean> => {
      const bridge = bridgeRef.current;
      if (!bridge) return false;
      const res = await bridge.purchaseCosmetic(itemId);
      useHudStore.getState().setEconomy(res.economy);
      if (res.ok) {
        if (!res.alreadyOwned) {
          engineRef.current?.audio.playStampCeremony();
          showToast('新装扮已解锁！快点击保存同步给在线好友吧');
        }
        return true;
      }
      showToast(res.error ?? '解锁失败');
      return false;
    },
    [showToast]
  );

  const handleOpenWallet = useCallback(() => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.setModalOpen(true);
    useHudStore.getState().setWalletOpen(true);
  }, []);

  // 手机完成核销后，电脑端只更新对应券的状态，保留同时发生的游览奖励。
  const walletOpen = useHudStore(s => s.walletOpen);
  const vouchers = useHudStore(s => s.economy.vouchers);
  useEffect(() => {
    const bridge = bridgeRef.current;
    if (!walletOpen || !bridge || bridge.mode !== 'server') return;
    const pending = vouchers.filter(v => !v.redeemed && v.worldId === 'world-gulongshan');
    if (!pending.length) return;
    let closed = false;
    const refresh = async () => {
      const updates = await Promise.all(pending.map(v => bridge.verifyVoucherCode(v.code)));
      if (closed) return;
      const validated = updates.flatMap(r => r.ok && r.voucher?.redeemed ? [r.voucher] : []);
      if (!validated.length) return;
      const hud = useHudStore.getState();
      hud.setEconomy({
        ...hud.economy,
        vouchers: hud.economy.vouchers.map(v => validated.find(u => u.code === v.code) ?? v),
      });
      showToast('双峡模拟体验券已核销');
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => {
      closed = true;
      window.clearInterval(timer);
    };
  }, [walletOpen, vouchers, showToast]);

  const handleCloseWallet = useCallback(() => {
    useHudStore.getState().setWalletOpen(false);
    engineRef.current?.setModalOpen(false);
  }, []);

  const handleRedeemVoucher = useCallback(
    async (templateId: string) => {
      const bridge = bridgeRef.current;
      if (!bridge) return;
      const res = await bridge.redeemVoucher(templateId);
      useHudStore.getState().setEconomy(res.economy);
      if (res.ok && res.voucher) {
        engineRef.current?.audio.playStampCeremony();
        showToast(`礼遇券签发成功！核销码 ${res.voucher.code}`);
      } else {
        showToast(res.error ?? '兑换失败');
      }
    },
    [showToast]
  );

  const handleOpenMiniGameHub = useCallback((tab: 'games' | 'dex' | 'garage' = 'games') => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.setModalOpen(true);
    useHudStore.getState().setMiniGameHubOpen(true, tab);
  }, []);

  const handleCloseMiniGameHub = useCallback(() => {
    useHudStore.getState().setMiniGameHubOpen(false);
    engineRef.current?.setModalOpen(false);
  }, []);

  const handleCloseMiniGame = useCallback(() => {
    useHudStore.getState().setActiveMiniGame(null);
    engineRef.current?.setModalOpen(false);
  }, []);

  const handleCompleteMiniGame = useCallback(
    async (result: MiniGameResult) => {
      const bridge = bridgeRef.current;
      if (!bridge) return;
      const plugin = getMiniGamePlugin(result.gameId);
      const worldId = useHudStore.getState().currentWorld?.id ?? DEFAULT_WORLD_ID;
      const res = await bridge.recordMiniGameScore({
        gameId: result.gameId,
        gameTitle: plugin?.manifest.title ?? result.gameId,
        score: result.score,
        worldId,
        rewardCoins: result.rewardCoins,
        achievementIds: result.achievementIds,
      });
      useHudStore.getState().setEconomy(res.economy);
      if (res.deltaCoins > 0) {
        engineRef.current?.audio.playStampCeremony();
        flashCoinPopup(res.deltaCoins, plugin?.manifest.title ?? '广旅小游戏');
      }
      showToast(res.message);
      return { deltaCoins: res.deltaCoins, message: res.message };
    },
    [flashCoinPopup, showToast]
  );

  const handleTeleportToLandmark = useCallback(
    (coords: [number, number, number], yaw: number, label: string, targetWorldId?: string) => {
      const currentWorldId = useHudStore.getState().currentWorld?.id ?? DEFAULT_WORLD_ID;
      engineRef.current?.setModalOpen(false);
      if (targetWorldId && targetWorldId !== currentWorldId) {
        showToast(`「${label}」位于另一片世界，正在为您开启高速隧道前往…`);
        engineRef.current?.travelTo(targetWorldId);
        return;
      }
      engineRef.current?.teleportOnFoot(coords, yaw);
      engineRef.current?.audio.playUiConfirm();
      showToast(`已传送至「${label}」，走近按 [F] 即可开玩！`);
    },
    [showToast]
  );

  const handleSelectVehiclePaint = useCallback(
    async (paintId: VehiclePaintId) => {
      const bridge = bridgeRef.current;
      const curProfile = useHudStore.getState().profile;
      const nextAvatar: AvatarConfig = { ...curProfile.avatar, vehiclePaint: paintId };
      engineRef.current?.setVehiclePaint(paintId);
      if (bridge) {
        const updated = await bridge.updateProfile({ avatar: nextAvatar });
        useHudStore.getState().setProfile(updated);
        mpRef.current?.syncProfile(updated.nickname, updated.avatar);
      }
      engineRef.current?.audio.playStampCeremony();
      showToast(
        paintId === 'default'
          ? '已恢复全城载具原厂经典漆！'
          : `限定载具涂装已实装到全城 ${VEHICLE_KINDS.length} 款车，快去驾驶广场看看吧！`
      );
    },
    [showToast]
  );

  const handleEquipPhotoFilter = useCallback(
    (filterId: UnlockableFilterId) => {
      useHudStore.getState().setPhotoFilter(filterId);
      engineRef.current?.audio.playUiConfirm();
      showToast('已切换限定明信片滤镜，按 P 进入拍照模式即可出片！');
    },
    [showToast]
  );

  const handleFishingStartCharge = useCallback(() => {
    engineRef.current?.fishing.startCharge();
  }, []);

  const handleFishingReleaseCast = useCallback(() => {
    engineRef.current?.fishing.releaseCast();
  }, []);

  const handleFishingStrike = useCallback(() => {
    engineRef.current?.fishing.strikeOrInteract();
  }, []);

  const handleFishingSetReelHeld = useCallback((held: boolean) => {
    engineRef.current?.fishing.setReelHeld(held);
  }, []);

  const handleFishingContinue = useCallback(() => {
    useHudStore.getState().setLastFishCatchBanner(null);
    engineRef.current?.fishing.resetToReady();
  }, []);

  const handleFishingExit = useCallback(() => {
    useHudStore.getState().setLastFishCatchBanner(null);
    engineRef.current?.exitFishingSession();
    showToast('已收竿返回邕江木码头');
  }, [showToast]);

  const handleTriggerEmote = useCallback((emoteId: QuickEmoteId) => {
    const def = QUICK_EMOTES.find((e) => e.id === emoteId);
    if (!def) return;
    const nick = useHudStore.getState().profile.nickname;
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.triggerLocalEmote(def.bubbleText, def.anim, nick);
    mpRef.current?.sendEmote(def.id, def.bubbleText);
  }, []);

  const handleChangeQualityTier = useCallback(
    (tier: VisualQualityTier) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.setVisualQuality(tier, true);
      eng.audio.playUiConfirm();
      const spec = QUALITY_PROFILE_SPECS[tier];
      showToast(`已切换至「${spec.label}」· ${spec.renderPath === 'direct-msaa' ? '直出 MSAA 高帧模式' : '完整后处理模式'}`);
    },
    [showToast]
  );

  const handleCapturePostcard = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.audio.playCameraShutter();
    const rawFrame = eng.captureFrameDataUrl();
    if (!rawFrame) return;

    const state = useHudStore.getState();
    let worldName = state.currentWorld?.name ?? '广旅总部活力城';
    const worldId = state.currentWorld?.id ?? DEFAULT_WORLD_ID;
    const position = state.telemetry.position;

    // 在快门同一帧按镜头所在区域归档，识别射线由通灵场景提供。
    let album: Promise<string> | undefined;
    if (worldId === 'world-baishawan') {
      bayCaption.current = '';
      eng.sendWorldCommand('bay-shutter');
      if (bayCaption.current) worldName += ' · ' + bayCaption.current;
      const reading = bayReading.current;
      const caption = bayCaption.current;
      album = import('./bay-draft').then(m => m.rememberPortrait(state.profile.userId, rawFrame, reading, caption))
        .catch(() => '旅行照留存失败，可重新拍摄');
    }
    if (worldId === 'world-gulongshan') {
      let fern = false;
      const found = () => { fern = true; };
      window.addEventListener('tongling-fern-found',found);
      try {
        window.dispatchEvent(new Event('tongling-photo'));
      } finally {
        window.removeEventListener('tongling-fern-found',found);
      }
      const { x, z } = eng.camera.position;
      const valley = fern || (x < -110 && z < -15);
      const river = state.rafting.active || (x > -44 && z < 28);
      if (valley || river) {
        if (fern) state.markBotanyUnlocked('tongling-botany-alsophila');
        album = saveCanyonPhoto(state.profile.userId, valley ? 'valley' : 'river', rawFrame, state.photoFilter, fern)
          .then(({ paired, persisted }) => [
            fern ? '桫椤图鉴已收录' : '',
            paired ? '双峡纪念明信片已合成，请在旅行护照保存' : `已收录${valley ? '通灵' : '古龙山'}实拍，再拍一处即可合成双峡明信片`,
            persisted ? '' : '存储空间不足，仅本次会话可用',
          ].filter(Boolean).join(' · '))
          .catch(() => '相册写入失败，请保留已下载的照片');
      }
    }

    const settings = useStudio.getState();
    const pro = !state.mobileUi.isCompactViewport;
    void composePostcardPng({
      color: pro ? grading(settings,state.photoFilter) : undefined,
      frame: pro ? settings.frame : undefined,
      frameDataUrl: rawFrame,
      worldName,
      position,
      filter: state.photoFilter,
    }).then((postcardUrl) => {
      if (!postcardUrl) return;
      useHudStore.getState().setLastPostcardUrl(postcardUrl);
      const a = document.createElement('a');
      a.href = postcardUrl;
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      a.download = `online-guanglv-postcard-${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (pro || worldId === 'world-baishawan') {
        const user = state.profile.userId;
        void localPhotos(user,{user,url:postcardUrl,title:worldName,date:stamp})
          .then(()=>useStudio.setState(s=>({ revision:s.revision+1, notice:'已收入本机相册' })))
          .catch(()=>useStudio.setState({notice:'相册写入失败，请保留下载文件'}));
      }

      if (worldId === 'world-gulongshan') void bridgeRef.current?.recordCanyonVisit('photo');
      // 首张明信片只发一次奖励。
      void bridgeRef.current
        ?.claimReward({
          actionKey: worldId === 'world-baishawan' ? 'baishawan:activity:photography' : `postcard:${worldId}`,
          worldId,
          reason: `拍摄「${worldName}」首张明信片`,
          deltaCoins: 30,
          stampId: worldId === 'world-baishawan' ? BAISHAWAN_ACTIVITY_STAMPS.photography.id : undefined,
          details: worldId === 'world-baishawan' ? {
            location: worldName,
            timeOfDay: state.environment.timeHours < 6 ? '清晨' : state.environment.timeHours < 11 ? '上午' : state.environment.timeHours < 14 ? '正午' : state.environment.timeHours < 18 ? '下午' : '夜间',
            weather: state.environment.rainIntensity > 0.02 ? '雨中' : state.environment.cloudCoverage > 0.7 ? '多云' : '晴朗',
            workId: 'postcard',
            memory: '主滩摄影明信片已收入相册',
          } : undefined,
        })
        .then(async (res) => {
          useHudStore.getState().setEconomy(res.economy);
          if (res.granted) flashCoinPopup(res.deltaCoins, '首张明信片奖励');
          showToast(album ? await album : '高清广旅打卡明信片已生成并下载！');
        });
    });
  }, [flashCoinPopup, showToast]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#dff2f7]">
      <div
        ref={canvasContainerRef}
        className="h-full w-full transition-[filter] duration-200"
        style={{ filter: photoMode ? desktop ? grading(studio,photoFilter) : PHOTO_FILTER_CSS[photoFilter] : 'none' }}
      />
      {desktop && photoMode && studio.frame==='wide' && <div className="cinema" />}
      <CityWalk visits={visits} jump={handleTeleportToLandmark} />
      {bay && <div hidden={photoMode}><React.Suspense fallback={null}>
        <BayControls hud={bay} send={sendBay} photo={handleTogglePhotoMode} />
      </React.Suspense></div>}
      <div hidden={!!bay && bay.mode !== 'walk' && !photoMode}>
      <HudOverlay
        cityGuide={<CityGuide onMap={handleCityMap} onPhoto={handleTogglePhotoMode} onBook={handleOpenWallet} />}
        onSelectWorld={handleSelectWorld}
        onStickChange={handleStickChange}
        onDrivePedalsChange={handleDrivePedalsChange}
        onPhotoTouchChange={handlePhotoTouchChange}
        onActionChange={handleActionChange}
        onToggleInteract={handleToggleInteract}
        onToggleSeat={handleToggleSeat}
        onResetVehicle={handleResetVehicle}
        onToggleFullscreen={handleToggleFullscreen}
        onChangeCameraSensitivity={handleChangeCameraSensitivity}
        onToggleMute={handleToggleMute}
        onToggleBgmMute={handleToggleBgmMute}
        onNextBgmTrack={handleNextBgmTrack}
        onTogglePhotoMode={handleTogglePhotoMode}
        onCapturePostcard={handleCapturePostcard}
        onChangePhotoPose={handleChangePhotoPose}
        onChangePhotoFov={handleChangePhotoFov}
        onChangeTimeOfDay={__WEATHER_DEBUG__ ? handleChangeTimeOfDay : undefined}
        onUpdateEnvironment={__WEATHER_DEBUG__ ? handleUpdateEnvironment : undefined}
        onChangeQualityTier={handleChangeQualityTier}
        onToggleTiltShift={handleToggleTiltShift}
        onCloseExhibition={handleCloseExhibition}
        onStampEarned={handleStampEarned}
        onOpenWardrobe={handleOpenWardrobe}
        onCloseWardrobe={handleCloseWardrobe}
        onPreviewAvatar={handlePreviewAvatar}
        onSaveProfile={handleSaveProfile}
        onSkipOnboarding={handleSkipOnboarding}
        onPurchaseCosmetic={handlePurchaseCosmetic}
        onOpenWallet={handleOpenWallet}
        onCloseWallet={handleCloseWallet}
        onRedeemVoucher={handleRedeemVoucher}
        onTriggerEmote={handleTriggerEmote}
        onOpenMiniGameHub={handleOpenMiniGameHub}
        onCloseMiniGameHub={handleCloseMiniGameHub}
        onLaunchMiniGame={launchMiniGame}
        onCompleteMiniGame={handleCompleteMiniGame}
        onCloseMiniGame={handleCloseMiniGame}
        onTeleportToLandmark={handleTeleportToLandmark}
        onSelectVehiclePaint={handleSelectVehiclePaint}
        onEquipPhotoFilter={handleEquipPhotoFilter}
        onFishingStartCharge={handleFishingStartCharge}
        onFishingReleaseCast={handleFishingReleaseCast}
        onFishingStrike={handleFishingStrike}
        onFishingSetReelHeld={handleFishingSetReelHeld}
        onFishingContinue={handleFishingContinue}
        onFishingExit={handleFishingExit}
        onRaftingSetMode={(mode) => {
          engineRef.current?.sendWorldCommand('rafting-set-mode', { mode });
          showToast(
            mode === 'relaxed'
              ? '观光漂流 · 自动沿河前行，拖动画面可环顾'
              : '自己掌舵 · 左右转向，划桨加速，反桨减速'
          );
        }}
        onRaftingRestart={() => {
          raftingRewardedRunRef.current = false;
          engineRef.current?.sendWorldCommand('rafting-restart');
        }}
        onRaftingExit={(landing) => {
          engineRef.current?.sendWorldCommand('rafting-exit', { landing });
          showToast(landing === 'finish' ? '已登上彩虹瀑布观景码头！' : '已返回古劳峡起漂码头！');
        }}
        onCloseBotanyGuide={() => {
          useHudStore.getState().setActiveBotanyGuide(null);
          engineRef.current?.setModalOpen(false);
        }}
      />
      </div>
    </div>
  );
};
