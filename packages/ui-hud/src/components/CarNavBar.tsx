import React from 'react';
import { useHudStore } from '../store';

export interface CarNavBarProps {
  onSelectWorld: (worldId: string) => void;
}

/**
 * In-Car World Switcher Bar (车载导航切世界条).
 * Automatically reflects entries registered in worlds/registry.ts.
 */
export const CarNavBar: React.FC<CarNavBarProps> = ({ onSelectWorld }) => {
  const worlds = useHudStore((s) => s.worlds);
  const currentWorld = useHudStore((s) => s.currentWorld);
  const transition = useHudStore((s) => s.transition);

  if (worlds.length === 0) return null;

  // Hide switcher during tunnel cruise so TunnelNavBanner owns bottom center cleanly
  if (transition.active && transition.phase !== 'bloom-fade') return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-3 sm:bottom-5">
      <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/20 bg-slate-950/75 p-1.5 text-white shadow-xl backdrop-blur-md">
        <div className="hidden items-center gap-1.5 border-r border-white/15 pl-2 pr-2.5 sm:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="whitespace-nowrap text-xs font-bold tracking-wide text-teal-200">
            车载导航
          </span>
        </div>

        {worlds.map((world) => {
          const isCurrent = currentWorld?.id === world.id;
          const isDisabled = Boolean(world.isPlaceholder) || isCurrent || transition.active;

          return (
            <button
              key={world.id}
              type="button"
              disabled={isDisabled}
              onClick={() => onSelectWorld(world.id)}
              title={
                world.isPlaceholder
                  ? `${world.name}（即将开放，预留产业世界插槽）`
                  : isCurrent
                    ? `当前所在：${world.name}`
                    : `通过 ${world.roadCode} 隧道直达 ${world.name}`
              }
              className={[
                'group flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-left transition-all',
                isCurrent
                  ? 'border border-emerald-400/60 bg-emerald-500/25 text-white shadow-inner'
                  : world.isPlaceholder
                    ? 'cursor-not-allowed border border-white/5 bg-white/5 text-slate-400 opacity-70'
                    : 'cursor-pointer border border-white/10 bg-white/10 text-slate-100 hover:border-teal-300/60 hover:bg-teal-500/30 active:scale-95',
              ].join(' ')}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: world.themeColor }}
              />
              <div className="flex flex-col">
                <span className="whitespace-nowrap text-xs font-bold leading-tight">
                  {world.shortName}
                </span>
                <span className="whitespace-nowrap text-[10px] leading-tight text-slate-300">
                  {isCurrent
                    ? '当前位置'
                    : world.isPlaceholder
                      ? '生态预留'
                      : `${world.roadCode} · 发车`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
