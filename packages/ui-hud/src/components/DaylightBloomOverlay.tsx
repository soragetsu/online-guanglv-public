import React from 'react';
import { useHudStore } from '../store';

/**
 * Natural 0.4s sunlight overexposure flash (日光过曝 Bloom Fade)
 * when bursting out of the highway tunnel into the destination world.
 */
export const DaylightBloomOverlay: React.FC = () => {
  const bloomOpacity = useHudStore((s) => s.transition.bloomOpacity);

  if (bloomOpacity <= 0.005) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 transition-none"
      style={{
        opacity: Math.min(1, Math.max(0, bloomOpacity)),
        background:
          'radial-gradient(circle at 50% 45%, #ffffff 0%, #fffdf4 45%, #e6f8ff 100%)',
      }}
    />
  );
};
