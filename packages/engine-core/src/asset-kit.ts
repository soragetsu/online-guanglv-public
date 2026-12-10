import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PerfAssetRole } from '@guanglv/shared-protocol';
import type { StyleUnifier } from './style-unifier';

export interface AssetInstantiateOptions {
  /** Normalize the model's bounding box height to target meters (1 unit = 1 meter). */
  targetHeightMeters?: number;
  /** Normalize the model's longest horizontal dimension (max of X, Z) to target meters. */
  targetLengthMeters?: number;
  /** Uniform scale multiplier (applied if targetHeightMeters/targetLengthMeters not set). */
  scale?: number;
  /** Align bottom of bounding box cleanly to y = 0. Defaults to true. */
  groundToZero?: boolean;
  /** Center horizontally on X and Z. Defaults to true. */
  centerXZ?: boolean;
  /** Optional Y-axis rotation applied inside the wrapper (radians). */
  yawOffset?: number;
  /** Convert materials to cel-shaded toon via StyleUnifier. Defaults to true. */
  unifyToon?: boolean;
  /** Palette blend strength (0 keeps crisp Kenney colormap colors). Defaults to 0. */
  paletteBlend?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Semantic performance role used by engine-core to auto-apply shadow/LOD policies per quality tier. */
  perfRole?: PerfAssetRole;
}

export interface InstantiatedAsset {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
}

/**
 * AssetKit:
 * Centralized CC0 .glb loader with in-memory template caching, SkeletonUtils cloning
 * for rigged characters, bounding-box metric calibration, and StyleUnifier integration.
 */
export class AssetKit {
  private readonly loader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<GLTF | null>>();

  public loadRaw(url: string): Promise<GLTF | null> {
    const existing = this.cache.get(url);
    if (existing) return existing;

    const promise = new Promise<GLTF | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          // Mark template geometries/textures as shared so world-swap disposeSubtree never corrupts cache
          gltf.scene.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              if (obj.geometry) {
                obj.geometry.userData.__guanglvSharedGeo = true;
              }
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m && 'map' in m && m.map instanceof THREE.Texture) {
                  m.map.userData.__guanglvSharedTex = true;
                }
              }
            }
          });
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn(`[AssetKit] Failed to load "${url}":`, err);
          resolve(null);
        }
      );
    });

    this.cache.set(url, promise);
    return promise;
  }

  public async preloadMany(urls: readonly string[]): Promise<void> {
    await Promise.all(urls.map((u) => this.loadRaw(u)));
  }

  public async instantiate(
    url: string,
    styleUnifier: StyleUnifier,
    options: AssetInstantiateOptions = {}
  ): Promise<InstantiatedAsset | null> {
    const gltf = await this.loadRaw(url);
    if (!gltf) return null;

    const {
      targetHeightMeters,
      targetLengthMeters,
      scale,
      groundToZero = true,
      centerXZ = true,
      yawOffset = 0,
      unifyToon = true,
      paletteBlend = 0,
      castShadow = true,
      receiveShadow = true,
      perfRole,
    } = options;

    const cloned = SkeletonUtils.clone(gltf.scene);
    cloned.updateMatrixWorld(true);

    if (unifyToon) {
      styleUnifier.unify(cloned, {
        paletteBlend,
        addOutline: false,
        castShadow,
        receiveShadow,
      });
    } else {
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = castShadow;
          obj.receiveShadow = receiveShadow;
        }
      });
    }

    const wrapper = new THREE.Group();
    if (perfRole) {
      wrapper.userData.perfRole = perfRole;
    }
    const pivot = new THREE.Group();
    pivot.add(cloned);
    if (yawOffset !== 0) {
      pivot.rotation.y = yawOffset;
    }
    wrapper.add(pivot);
    wrapper.updateMatrixWorld(true);

    // Measure and calibrate to metric world scale (1 unit = 1 meter)
    const rawBox = new THREE.Box3().setFromObject(wrapper);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    let factor = scale ?? 1;
    if (targetHeightMeters && rawSize.y > 0.001) {
      factor = targetHeightMeters / rawSize.y;
    } else if (targetLengthMeters) {
      const horizMax = Math.max(rawSize.x, rawSize.z);
      if (horizMax > 0.001) {
        factor = targetLengthMeters / horizMax;
      }
    }
    pivot.scale.multiplyScalar(factor);
    wrapper.updateMatrixWorld(true);

    const calBox = new THREE.Box3().setFromObject(wrapper);
    const calCenter = new THREE.Vector3();
    const calSize = new THREE.Vector3();
    calBox.getCenter(calCenter);
    calBox.getSize(calSize);

    if (centerXZ) {
      pivot.position.x -= calCenter.x;
      pivot.position.z -= calCenter.z;
    }
    if (groundToZero) {
      pivot.position.y -= calBox.min.y;
    }
    wrapper.updateMatrixWorld(true);

    return {
      root: wrapper,
      animations: gltf.animations ?? [],
      size: calSize,
    };
  }
}

export const CC0_ASSETS = {
  characters: {
    maleA: '/assets/models/characters/base/male-base.glb',
    femaleA: '/assets/models/characters/base/female-base.glb',
    legacyMaleA: '/assets/models/characters/character-male-a.glb',
    legacyFemaleA: '/assets/models/characters/character-female-a.glb',
  },
  characterParts: {
    male: {
      hair: {
        casual: '/assets/models/characters/parts/hair/male-hair-casual.glb',
        urban: '/assets/models/characters/parts/hair/male-hair-hoodie.glb',
        explorer: '/assets/models/characters/parts/hair/male-hair-adventurer.glb',
        resort: '/assets/models/characters/parts/hair/male-hair-beach.glb',
        trendy: '/assets/models/characters/parts/hair/male-hair-punk.glb',
      },
      tops: {
        casual: '/assets/models/characters/parts/tops/male-top-casual.glb',
        sport: '/assets/models/characters/parts/tops/male-top-hoodie.glb',
        explorer: '/assets/models/characters/parts/tops/male-top-adventurer.glb',
        resort: '/assets/models/characters/parts/tops/male-top-beach.glb',
        formal: '/assets/models/characters/parts/tops/male-top-business.glb',
      },
      bottoms: {
        casual: '/assets/models/characters/parts/bottoms/male-bottom-casual.glb',
        resort: '/assets/models/characters/parts/bottoms/male-bottom-beach.glb',
        explorer: '/assets/models/characters/parts/bottoms/male-bottom-adventurer.glb',
        formal: '/assets/models/characters/parts/bottoms/male-bottom-business.glb',
      },
      shoes: {
        casual: '/assets/models/characters/parts/shoes/male-shoes-casual.glb',
        explorer: '/assets/models/characters/parts/shoes/male-shoes-adventurer.glb',
        resort: '/assets/models/characters/parts/shoes/male-shoes-beach.glb',
        formal: '/assets/models/characters/parts/shoes/male-shoes-business.glb',
      },
    },
    female: {
      hair: {
        casual: '/assets/models/characters/parts/hair/female-hair-casual.glb',
        urban: '/assets/models/characters/parts/hair/female-hair-formal.glb',
        explorer: '/assets/models/characters/parts/hair/female-hair-adventurer.glb',
        resort: '/assets/models/characters/parts/hair/female-hair-formal.glb',
        trendy: '/assets/models/characters/parts/hair/female-hair-punk.glb',
      },
      tops: {
        casual: '/assets/models/characters/parts/tops/female-top-casual.glb',
        sport: '/assets/models/characters/parts/tops/female-top-punk.glb',
        explorer: '/assets/models/characters/parts/tops/female-top-adventurer.glb',
        resort: '/assets/models/characters/parts/tops/female-top-formal.glb',
        formal: '/assets/models/characters/parts/tops/female-top-formal.glb',
      },
      bottoms: {
        casual: '/assets/models/characters/parts/bottoms/female-bottom-casual.glb',
        resort: '/assets/models/characters/parts/bottoms/female-bottom-formal.glb',
        explorer: '/assets/models/characters/parts/bottoms/female-bottom-adventurer.glb',
        formal: '/assets/models/characters/parts/bottoms/female-bottom-punk.glb',
      },
      shoes: {
        casual: '/assets/models/characters/parts/shoes/female-shoes-casual.glb',
        explorer: '/assets/models/characters/parts/shoes/female-shoes-adventurer.glb',
        resort: '/assets/models/characters/parts/shoes/female-shoes-formal.glb',
        formal: '/assets/models/characters/parts/shoes/female-shoes-punk.glb',
      },
    },
  },
  characterAccessories: {
    packTravel: '/assets/models/characters/accessories/pack-travel.glb',
    glassesCool: '/assets/models/characters/accessories/glasses-cool.glb',
  },
  npcPresets: {
    maleCasual: '/assets/models/characters/presets/npc-male-casual.glb',
    maleHoodie: '/assets/models/characters/presets/npc-male-hoodie.glb',
    maleAdventurer: '/assets/models/characters/presets/npc-male-adventurer.glb',
    maleFarmer: '/assets/models/characters/presets/npc-male-farmer.glb',
    maleBusiness: '/assets/models/characters/presets/npc-male-business.glb',
    maleWorker: '/assets/models/characters/presets/npc-male-worker.glb',
    femaleCasual: '/assets/models/characters/presets/npc-female-casual.glb',
    femaleFormal: '/assets/models/characters/presets/npc-female-formal.glb',
    femaleAdventurer: '/assets/models/characters/presets/npc-female-adventurer.glb',
    femalePunk: '/assets/models/characters/presets/npc-female-punk.glb',
  },
  cars: {
    suvLuxury: '/assets/models/cars/suv-luxury.glb',
    sedanSports: '/assets/models/cars/sedan-sports.glb',
    hatchbackSports: '/assets/models/cars/hatchback-sports.glb',
    taxi: '/assets/models/cars/taxi.glb',
    delivery: '/assets/models/cars/delivery.glb',
    race: '/assets/models/cars/race.glb',
  },
  buildings: {
    a: '/assets/models/buildings/building-a.glb',
    b: '/assets/models/buildings/building-b.glb',
    c: '/assets/models/buildings/building-c.glb',
    d: '/assets/models/buildings/building-d.glb',
    e: '/assets/models/buildings/building-e.glb',
    f: '/assets/models/buildings/building-f.glb',
    g: '/assets/models/buildings/building-g.glb',
    h: '/assets/models/buildings/building-h.glb',
    skyscraperA: '/assets/models/buildings/building-skyscraper-a.glb',
    skyscraperB: '/assets/models/buildings/building-skyscraper-b.glb',
    skyscraperC: '/assets/models/buildings/building-skyscraper-c.glb',
    skyscraperD: '/assets/models/buildings/building-skyscraper-d.glb',
  },
  props: {
    parasolA: '/assets/models/buildings/detail-parasol-a.glb',
    parasolB: '/assets/models/buildings/detail-parasol-b.glb',
    lightCurved: '/assets/models/roads/light-curved.glb',
    lightCurvedDouble: '/assets/models/roads/light-curved-double.glb',
    treeLarge: '/assets/models/suburban/tree-large.glb',
    planter: '/assets/models/suburban/planter.glb',
    bushLarge: '/assets/models/nature/plant_bushLarge.glb',
    flowerYellow: '/assets/models/nature/flower_yellowA.glb',
    flowerRed: '/assets/models/nature/flower_redA.glb',
  },
  media: {
    guanglvHqAerialImg: '/assets/media/guanglv-hq-aerial.jpg',
    guanglvHqAerialClip: '/assets/media/guanglv-hq-aerial-clip.mp4',
  },
  logos: {
    guanglvGroup: '/assets/logos/guanglv-group.png',
    guanglvGroupWhite: '/assets/logos/guanglv-group-white.png',
    baishawanColor: '/assets/logos/baishawan-color.png',
    baishawanWhite: '/assets/logos/baishawan-white.png',
    nanningHotelXiaodulai: '/assets/logos/nanning-hotel-xiaodulai.png',
    chengyangBazhai: '/assets/logos/chengyang-bazhai.png',
    guanglvChengyangCobrand: '/assets/logos/guanglv-chengyang-cobrand.png',
    gulongshanTonglingBadge: '/assets/logos/gulongshan-tongling-badge.png',
    gulongshanTonglingMark: '/assets/logos/gulongshan-tongling-mark.png',
    tonglingGulongBanner: '/assets/logos/tongling-gulong-banner.png',
    tonglingCobrand: '/assets/logos/tongling-cobrand.png',
    maoershan: '/assets/logos/maoershan.png',
    danlushanCalligraphy: '/assets/logos/danlushan-calligraphy.png',
    danlushanEmblem: '/assets/logos/danlushan-emblem.png',
  },
} as const;
