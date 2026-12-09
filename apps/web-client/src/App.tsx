import React, { useCallback, useEffect, useRef } from 'react';
import { GuanglvEngine } from '@guanglv/engine-core';
import { HudOverlay, useHudStore } from '@guanglv/ui-hud';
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
      engine.dispose();
      if (window.__guanglvEngine === engine) {
        delete window.__guanglvEngine;
      }
      engineRef.current = null;
    };
  }, []);

  const handleSelectWorld = useCallback((worldId: string) => {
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
    engineRef.current?.resetPlayerOrVehicle();
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950">
      <div ref={canvasContainerRef} className="h-full w-full" />
      <HudOverlay
        onSelectWorld={handleSelectWorld}
        onStickChange={handleStickChange}
        onActionChange={handleActionChange}
        onToggleInteract={handleToggleInteract}
        onResetVehicle={handleResetVehicle}
      />
    </div>
  );
};
