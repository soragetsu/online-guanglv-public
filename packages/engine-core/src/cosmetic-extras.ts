import type * as THREE from 'three';
import type { AvatarConfig } from '@guanglv/shared-protocol';
import type { StyleUnifier } from './style-unifier';

/**
 * Legacy compatibility shim: M5 accessories (`hat-angler`, `basket-fish`, `pendant-xiuqiu`)
 * are now unified inside `avatar-appearance.ts` (`HEAD_ACCESSORY_BUILDERS` / `BACK_ACCESSORY_BUILDERS`)
 * so both local and remote multiplayer avatars render them with full CSM shadow bindings.
 */
export function applyExtraAvatarAccessories(
  _characterRoot: THREE.Object3D,
  _avatar: AvatarConfig,
  _unifier: StyleUnifier
): void {
  // Handled directly inside `applyAvatarAppearance`.
}
