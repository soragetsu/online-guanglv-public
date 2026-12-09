import React, { useCallback, useEffect, useRef } from 'react';
import { GuanglvEngine } from '@guanglv/engine-core';
import { HudOverlay, composePostcardPng, useHudStore } from '@guanglv/ui-hud';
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
        engineRef.current?.audio.playUiConfirm();
        state.togglePhotoMode();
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
    showToast(muted ? '已静音' : '已开启环境与驾驶音效');
  }, [showToast]);

  const handleTogglePhotoMode = useCallback(() => {
    const state = useHudStore.getState();
    if (state.exhibitionOpen) return;
    engineRef.current?.audio.playUiConfirm();
    state.togglePhotoMode();
  }, []);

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
      <div ref={canvasContainerRef} className="h-full w-full" />
      <HudOverlay
        onSelectWorld={handleSelectWorld}
        onStickChange={handleStickChange}
        onActionChange={handleActionChange}
        onToggleInteract={handleToggleInteract}
        onResetVehicle={handleResetVehicle}
        onToggleMute={handleToggleMute}
        onTogglePhotoMode={handleTogglePhotoMode}
        onCapturePostcard={handleCapturePostcard}
        onCloseExhibition={handleCloseExhibition}
        onStampEarned={handleStampEarned}
      />
    </div>
  );
};
