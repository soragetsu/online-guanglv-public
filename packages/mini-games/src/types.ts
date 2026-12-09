import type React from 'react';

export type KnownMiniGameSlotId =
  | 'yongjiang-fishing'
  | 'fruit-merge'
  | 'bagui-match3'
  | 'drum-tower-stack'
  | 'bagui-2048';

/**
 * Open extensible mini-game ID (retains autocomplete for built-in IDs while allowing
 * third-party / future H5 or React plugins to register arbitrary string IDs without editing types).
 */
export type MiniGameSlotId = KnownMiniGameSlotId | (string & {});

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
  /** World that owns this activity's 3D landmark (used for cross-world teleport safety). */
  worldId: string;
  /** Optional primary Landmark ID inside `LANDMARK_REGISTRY` (Single Source of Truth for teleport coords). */
  landmarkId?: string;
  landmarkName: string;
  landmarkCoords: [number, number, number];
  landmarkYaw: number;
  interactableIds: string[];
  hostMode: MiniGameHostMode;
  /** Custom primary action button text in MiniGameHubModal (replaces hardcoded fishing label). */
  launchButtonLabel?: string;
  /** Whether MiniGameHubModal shows the "Teleport to Landmark" button (defaults to true when landmarkId/interactableIds present). */
  supportsTeleport?: boolean;
  icon: string;
  accentColor: string;
  rewardHint: string;
  spdxLicense: 'MIT' | 'Apache-2.0' | 'ISC' | 'CC0-1.0';
  sandboxUrl?: string;
}

/**
 * Standard zero-copyright-risk native React / H5 plugin contract for 《网上广旅》 mini-games.
 * - For `hostMode: 'h5-sandbox'`, `Component` may be omitted when `manifest.sandboxUrl` is set!
 * - Entering any widget automatically releases pointer lock, pauses 3D actor displacement,
 *   and ducks BGM; closing restores controls seamlessly.
 */
export interface IMiniGameWidget {
  readonly manifest: MiniGameManifest;
  readonly Component?: React.FC<MiniGameWidgetProps>;
}
