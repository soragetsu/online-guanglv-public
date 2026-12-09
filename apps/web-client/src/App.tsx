import React, { useCallback, useEffect, useRef } from 'react';
import { GuanglvEngine } from '@guanglv/engine-core';
import {
  HudOverlay,
  PHOTO_FILTER_CSS,
  composePostcardPng,
  useHudStore,
  type PhotoPoseId,
  type TimeOfDayId,
} from '@guanglv/ui-hud';
import {
  DEFAULT_WORLD_ID,
  WORLD_REGISTRY,
  getAllWorldMetas,
  getWorldEntry,
} from '@worlds/registry';

declare global {
  interface Window {
    __guanglvEngine?: GuanglvEngine;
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

export const App: React.FC = () => {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GuanglvEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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

  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const store = useHudStore.getState();
    store.setWorlds(getAllWorldMetas());
    store.setReady(false);

    const engine = new GuanglvEngine({
      container,
      registry: WORLD_REGISTRY,
      callbacks: {
        onWorldChanged: (meta) => {
          useHudStore.getState().setCurrentWorld(meta);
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
        onInteractableTriggered: (interactable) => {
          if (interactable.kind === 'exhibition-pillar') {
            engine.audio.playUiConfirm();
            engine.setModalOpen(true);
            useHudStore.getState().setExhibitionOpen(true);
          } else if (interactable.kind === 'landmark') {
            const store = useHudStore.getState();
            const isNew = store.addPassportStamp(interactable.id);
            const total = useHudStore.getState().stampedLandmarks.length;
            if (isNew) {
              engine.audio.playStampCeremony();
              showToast(`已点亮「${interactable.sublabel ?? interactable.label}」护照印章（${total}/6）· 积分 +100！`);
            } else {
              engine.audio.playUiConfirm();
              showToast(`「${interactable.sublabel ?? interactable.label}」已打卡（当前探索进度 ${total}/6）`);
            }
          }
        },
      },
    });

    engineRef.current = engine;
    window.__guanglvEngine = engine;

    let cancelled = false;
    const initialWorldId = resolveInitialWorldId();
    void engine
      .start(initialWorldId)
      .then(() => {
        if (!cancelled) {
          useHudStore.getState().setReady(true);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('[App] Failed to start GuanglvEngine:', err);
        }
      });

    return () => {
      cancelled = true;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      engine.dispose();
      if (window.__guanglvEngine === engine) {
        delete window.__guanglvEngine;
      }
      engineRef.current = null;
    };
  }, []);

  // Sync PhotoMode entry/exit with engine Free-Fly PhotoCameraController & actor freeze
  const photoMode = useHudStore((s) => s.photoMode);
  const photoFilter = useHudStore((s) => s.photoFilter);

  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (photoMode) {
      eng.enterPhotoMode();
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

  // Global keyboard shortcuts: F3 (debug telemetry), P (photo postcard mode), Escape (close modal)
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
      if (e.code === 'KeyP') {
        const state = useHudStore.getState();
        if (state.exhibitionOpen || state.transition.active) return;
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
        if (state.exhibitionOpen) {
          state.setExhibitionOpen(false);
          engineRef.current?.setModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectWorld = useCallback((worldId: string) => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.travelTo(worldId);
  }, []);

  const handleStickChange = useCallback((x: number, y: number) => {
    engineRef.current?.setTouchStick(x, y);
  }, []);

  const handleActionChange = useCallback(
    (action: 'boost' | 'handbrake' | 'horn', pressed: boolean) => {
      engineRef.current?.setTouchAction(action, pressed);
    },
    []
  );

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

  const handleTogglePhotoMode = useCallback(() => {
    const state = useHudStore.getState();
    if (state.exhibitionOpen || state.transition.active) return;
    const nextPhoto = !state.photoMode;
    if (nextPhoto) engineRef.current?.enterPhotoMode();
    else engineRef.current?.exitPhotoMode();
    engineRef.current?.audio.playUiConfirm();
    state.setPhotoMode(nextPhoto);
  }, []);

  const handleChangePhotoPose = useCallback((pose: PhotoPoseId) => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.setPhotoPose(pose);
  }, []);

  const handleChangePhotoFov = useCallback((fov: number) => {
    useHudStore.getState().setPhotoFov(fov);
    engineRef.current?.setPhotoFov(fov);
  }, []);

  const handleChangeTimeOfDay = useCallback((preset: TimeOfDayId) => {
    engineRef.current?.audio.playUiConfirm();
    engineRef.current?.setTimeOfDay(preset);
    useHudStore.getState().setTimeOfDay(preset);
    const label = preset === 'day' ? '清透晴昼' : preset === 'golden' ? '暖金午后' : '邕江日落';
    showToast(`已切换光影时段：${label}`);
  }, [showToast]);

  const handleCloseExhibition = useCallback(() => {
    useHudStore.getState().setExhibitionOpen(false);
    engineRef.current?.setModalOpen(false);
  }, []);

  const handleStampEarned = useCallback(() => {
    engineRef.current?.audio.playStampCeremony();
    showToast('广旅探索护照首枚印章已点亮 · 广旅积分 +100！');
  }, [showToast]);

  const handleCapturePostcard = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.audio.playCameraShutter();
    const rawFrame = eng.captureFrameDataUrl();
    if (!rawFrame) return;

    const state = useHudStore.getState();
    const worldName = state.currentWorld?.name ?? '广旅总部活力城';
    const position = state.telemetry.position;

    void composePostcardPng({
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
      showToast('高清广旅打卡明信片已生成并下载！');
    });
  }, [showToast]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#dff2f7]">
      <div
        ref={canvasContainerRef}
        className="h-full w-full transition-[filter] duration-200"
        style={{ filter: photoMode ? PHOTO_FILTER_CSS[photoFilter] : 'none' }}
      />
      <HudOverlay
        onSelectWorld={handleSelectWorld}
        onStickChange={handleStickChange}
        onActionChange={handleActionChange}
        onToggleInteract={handleToggleInteract}
        onResetVehicle={handleResetVehicle}
        onToggleMute={handleToggleMute}
        onToggleBgmMute={handleToggleBgmMute}
        onNextBgmTrack={handleNextBgmTrack}
        onTogglePhotoMode={handleTogglePhotoMode}
        onCapturePostcard={handleCapturePostcard}
        onChangePhotoPose={handleChangePhotoPose}
        onChangePhotoFov={handleChangePhotoFov}
        onChangeTimeOfDay={handleChangeTimeOfDay}
        onCloseExhibition={handleCloseExhibition}
        onStampEarned={handleStampEarned}
      />
    </div>
  );
};
