import React from 'react';
import { useHudStore } from '../store';

export interface CarNavBarProps {
  onSelectWorld: (worldId: string) => void;
}

/**
 * Light Frosted Qinglv World Switcher Pill Bar (文旅级轻量跨世界导航条).
 * Warm-white translucent aesthetic replacing heavy dark programmer cards.
 */
export const CarNavBar: React.FC<CarNavBarProps> = ({ onSelectWorld }) => {
  const worlds = useHudStore((s) => s.worlds);
  const currentWorld = useHudStore((s) => s.currentWorld);
  const transition = useHudStore((s) => s.transition);
  const photoMode = useHudStore((s) => s.photoMode);
  const isCompactViewport = useHudStore((s) => s.mobileUi.isCompactViewport);

  // On mobile/compact viewports, world switching lives cleanly inside the side tool drawer
  // so the entire bottom edge stays 100% dedicated to ergonomic thumb controls.
  if (worlds.length === 0 || photoMode || isCompactViewport) return null;
  if (transition.active && transition.phase !== 'bloom-fade') return null;

  return (
    <div className="travel-worlds pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-3 sm:bottom-4">
      <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-teal-900/12 bg-[#fbfdf9]/82 px-2 py-1 text-[#0f2926] shadow-[0_8px_28px_rgba(15,41,38,0.14)] backdrop-blur-md">
        <div className="hidden items-center gap-1.5 border-r border-teal-900/10 pl-2 pr-2.5 sm:flex">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span className="whitespace-nowrap text-[11px] font-extrabold tracking-wide text-teal-800">
            八桂直达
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
                  ? `${world.name}（即将开放，生态预留）`
                  : isCurrent
                    ? `当前所在：${world.name}`
                    : `驶入 ${world.roadCode} 隧道直达 ${world.name}`
              }
              className={[
                'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-left transition-all',
                isCurrent
                  ? 'bg-teal-600 text-white shadow-xs'
                  : world.isPlaceholder
                    ? 'cursor-not-allowed text-[#647f7a]/70'
                    : 'cursor-pointer text-[#0f2926] hover:bg-teal-600/12 active:scale-95',
              ].join(' ')}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: isCurrent ? '#fef08a' : world.themeColor }}
              />
              <span className="whitespace-nowrap text-xs font-bold leading-none">
                {world.shortName}
              </span>
              {!isCurrent && !world.isPlaceholder && (
                <span className="hidden whitespace-nowrap text-[10px] font-semibold text-teal-700 md:inline">
                  出发
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
