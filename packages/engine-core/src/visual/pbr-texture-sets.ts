import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { TimeOfDayPreset } from '../style-unifier';

export type PbrSurfaceKind =
  | 'asphalt'
  | 'granite_plaza'
  | 'sidewalk_tile'
  | 'grass_meadow'
  | 'plaster_qilou'
  | 'wood_planks';

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  armMap: THREE.Texture;
}

const TEXTURE_PATHS: Record<PbrSurfaceKind, { diff: string; nor: string; arm: string }> = {
  asphalt: {
    diff: '/assets/textures/asphalt/diff.jpg',
    nor: '/assets/textures/asphalt/nor_gl.jpg',
    arm: '/assets/textures/asphalt/arm.jpg',
  },
  granite_plaza: {
    diff: '/assets/textures/granite_plaza/diff.jpg',
    nor: '/assets/textures/granite_plaza/nor_gl.jpg',
    arm: '/assets/textures/granite_plaza/arm.jpg',
  },
  sidewalk_tile: {
    diff: '/assets/textures/sidewalk_tile/diff.jpg',
    nor: '/assets/textures/sidewalk_tile/nor_gl.jpg',
    arm: '/assets/textures/sidewalk_tile/arm.jpg',
  },
  grass_meadow: {
    diff: '/assets/textures/grass_meadow/diff.jpg',
    nor: '/assets/textures/grass_meadow/nor_gl.jpg',
    arm: '/assets/textures/grass_meadow/arm.jpg',
  },
  plaster_qilou: {
    diff: '/assets/textures/plaster_qilou/diff.jpg',
    nor: '/assets/textures/plaster_qilou/nor_gl.jpg',
    arm: '/assets/textures/plaster_qilou/arm.jpg',
  },
  wood_planks: {
    diff: '/assets/textures/wood_planks/diff.jpg',
    nor: '/assets/textures/wood_planks/nor_gl.jpg',
    arm: '/assets/textures/wood_planks/arm.jpg',
  },
};

const HDRI_PATHS: Record<TimeOfDayPreset, string> = {
  day: '/assets/hdri/day.hdr',
  golden: '/assets/hdri/golden.hdr',
  sunset: '/assets/hdri/sunset.hdr',
};

const loader = new THREE.TextureLoader();
const rgbeLoader = new RGBELoader();
const baseSetCache = new Map<PbrSurfaceKind, PbrTextureSet>();
const repeatSetCache = new Map<string, PbrTextureSet>();
let defaultPbrAnisotropy = 8;

export function setDefaultPbrAnisotropy(anisotropy: number): void {
  const next = Math.max(1, Math.min(8, Math.round(anisotropy)));
  if (defaultPbrAnisotropy === next) return;
  defaultPbrAnisotropy = next;
  const apply = (set: PbrTextureSet) => {
    set.map.anisotropy = next;
    set.normalMap.anisotropy = next;
    set.armMap.anisotropy = next;
    set.map.needsUpdate = true;
    set.normalMap.needsUpdate = true;
    set.armMap.needsUpdate = true;
  };
  for (const set of baseSetCache.values()) apply(set);
  for (const set of repeatSetCache.values()) apply(set);
}

function configurePbrTex(
  tex: THREE.Texture,
  isSrgb: boolean,
  repeatX: number,
  repeatY: number
): THREE.Texture {
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = defaultPbrAnisotropy;
  tex.userData.__guanglvSharedTex = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads & caches a genuine CC0-1.0 Poly Haven 1K PBR Texture Set (Albedo + OpenGL Normal + ARM).
 * Cloned instances share the underlying GPU image while allowing per-surface UV repeat tiling.
 */
export function getPbrTextureSet(
  kind: PbrSurfaceKind,
  repeatX = 1,
  repeatY = 1
): PbrTextureSet {
  let base = baseSetCache.get(kind);
  if (!base) {
    const paths = TEXTURE_PATHS[kind];
    base = {
      map: configurePbrTex(loader.load(paths.diff), true, 1, 1),
      normalMap: configurePbrTex(loader.load(paths.nor), false, 1, 1),
      armMap: configurePbrTex(loader.load(paths.arm), false, 1, 1),
    };
    baseSetCache.set(kind, base);
  }

  if (repeatX === 1 && repeatY === 1) {
    return base;
  }

  const cacheKey = `${kind}|${repeatX.toFixed(2)}|${repeatY.toFixed(2)}`;
  const cached = repeatSetCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const cloneRepeat = (src: THREE.Texture, isSrgb: boolean): THREE.Texture => {
    const c = src.clone();
    c.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.repeat.set(repeatX, repeatY);
    c.anisotropy = defaultPbrAnisotropy;
    c.userData.__guanglvSharedTex = true;
    c.needsUpdate = true;
    return c;
  };

  const set: PbrTextureSet = {
    map: cloneRepeat(base.map, true),
    normalMap: cloneRepeat(base.normalMap, false),
    armMap: cloneRepeat(base.armMap, false),
  };
  repeatSetCache.set(cacheKey, set);
  return set;
}

/**
 * Asynchronously loads a genuine CC0-1.0 Poly Haven 1K .hdr sky map and converts it via PMREM
 * into a physically accurate equirectangular IBL texture for reflections & indirect diffuse.
 */
export function loadHdriEnvironmentMap(
  preset: TimeOfDayPreset,
  pmrem: THREE.PMREMGenerator
): Promise<THREE.WebGLRenderTarget | null> {
  const url = HDRI_PATHS[preset];
  return new Promise((resolve) => {
    rgbeLoader.load(
      url,
      (hdrTex) => {
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        const rt = pmrem.fromEquirectangular(hdrTex);
        hdrTex.dispose();
        resolve(rt);
      },
      undefined,
      (err) => {
        console.warn(`[PbrAssets] HDRI "${url}" fallback to procedural PMREM:`, err);
        resolve(null);
      }
    );
  });
}

export function disposeSharedPbrTextureSets(): void {
  for (const set of repeatSetCache.values()) {
    set.map.dispose();
    set.normalMap.dispose();
    set.armMap.dispose();
  }
  repeatSetCache.clear();
  for (const set of baseSetCache.values()) {
    set.map.dispose();
    set.normalMap.dispose();
    set.armMap.dispose();
  }
  baseSetCache.clear();
}
