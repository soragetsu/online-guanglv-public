import type React from 'react';

export type MiniGameSlotId =
  | 'yongjiang-fishing'
  | 'fruit-merge'
  | 'bagui-match3'
  | 'drum-tower-stack'
  | 'bagui-2048';

export type MiniGameHostMode = 'modal' | 'world-3d' | 'h5-sandbox';

export interface MiniGameResult {
  gameId: MiniGameSlotId;
  score: number;
  rewardCoins: number;
  summary: string;
  achievementIds?: string[];
  meta?: Record<string, unknown>;
}

export interface MiniGameLaunchContext {
  worldId: string;
  interactableId?: string;
  pierId?: string;
  bestScore?: number;
  payload?: Record<string, unknown>;
}

export interface MiniGameWidgetProps {
  context: MiniGameLaunchContext;
  onScore: (score: number) => void;
  onComplete: (result: MiniGameResult) => void;
  onClose: () => void;
}

export interface MiniGameManifest {
  id: MiniGameSlotId;
  title: string;
  subtitle: string;
  landmarkName: string;
  landmarkCoords: [number, number, number];
  landmarkYaw: number;
  interactableIds: string[];
  hostMode: MiniGameHostMode;
  icon: string;
  accentColor: string;
  rewardHint: string;
  spdxLicense: 'MIT' | 'Apache-2.0' | 'ISC' | 'CC0-1.0';
  sandboxUrl?: string;
}

/**
 * Standard zero-copyright-risk native React plugin contract for 《网上广旅》 mini-games.
 * Entering any widget automatically releases pointer lock, pauses 3D actor displacement,
 * and ducks BGM; closing restores controls seamlessly.
 */
export interface IMiniGameWidget {
  readonly manifest: MiniGameManifest;
  readonly Component: React.FC<MiniGameWidgetProps>;
}
