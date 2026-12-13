import * as THREE from 'three';
import {
  QUALITY_PROFILE_SPECS,
  type LegacyTimeOfDayPreset,
  type LightSourceCategory,
  type QualityProfileSpec,
} from '@guanglv/shared-protocol';
import { GUANGLV_PALETTE, PALETTE_SWATCH_HEX } from './palette';
import { createGradientSkyDome } from './procedural-textures';
import type { CsmShadowManager } from './visual/csm-shadows';
import type { ResolvedAtmosphereState } from './visual/environment-cycle';
import type { LightSourceManager } from './visual/light-source-manager';
import { ShadowController } from './visual/shadow-controller';
import {
  disposeSharedPbrTextureSets,
  loadHdriEnvironmentMap,
  setDefaultPbrAnisotropy,
} from './visual/pbr-texture-sets';
import { GLOBAL_VISUAL_UNIFORMS, hasAnyMaterialShaderHook } from './visual/shader-hooks';
import {
  inferStylizedPbrProps,
  patchStylizedPbrMaterial,
  type StylizedPbrPatchOptions,
} from './visual/stylized-pbr';

export interface ToonMaterialOptions {
  emissive?: number;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  roughness?: number;
  metalness?: number;
  envMapIntensity?: number;
  hueShiftStrength?: number;
  macroVariation?: StylizedPbrPatchOptions['macroVariation'];
  windSway?: StylizedPbrPatchOptions['windSway'];
}

export interface UnifyOptions {
  /** Normalize bounding-box height to target meters (1 unit = 1 meter). */
  targetHeightMeters?: number;
  /** Snap original material colors toward the Guanglv Qinglv palette (0..1 strength). */
  paletteBlend?: number;
  /** Add inverted-hull cel outline to meshes. */
  addOutline?: boolean;
  outlineThickness?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Optional PBR styling preset for GLB models (vehicles get clearcoat paint & reflective glass). */
  pbrPreset?: 'default' | 'vehicle' | 'building' | 'character' | 'foliage';
}

export type TimeOfDayPreset = LegacyTimeOfDayPreset;
type EnvironmentPresetKey = TimeOfDayPreset | 'night';

export interface TimeOfDayConfig {
  label: string;
  zenithColor: number;
  midColor: number;
  horizonColor: number;
  sunGlowColor: number;
  cloudColor: number;
  cloudShadowColor: number;
  fogColor: number;
  fogHorizonColor: number;
  fogNear: number;
  fogFar: number;
  fogHeightFalloff: number;
  fogHeightDensity: number;
  sunPosition: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  shadowTint: number;
  warmLift: number;
  envIntensity: number;
  warmGlowFactor: number;
  exposure: number;
  bloomIntensity: number;
}

export const TIME_OF_DAY_CONFIGS: Record<TimeOfDayPreset, TimeOfDayConfig> = {
  day: {
    label: '清透晴昼',
    zenithColor: 0x175eb0,
    midColor: 0x56ace0,
    horizonColor: 0xd9eef5,
    sunGlowColor: 0xfff3d4,
    cloudColor: 0xffffff,
    cloudShadowColor: 0x7ea5c4,
    fogColor: 0xbcdde9,
    fogHorizonColor: 0xd9eef5,
    fogNear: 155,
    fogFar: 760,
    fogHeightFalloff: 0.034,
    fogHeightDensity: 0.22,
    sunPosition: [148, 195, 128],
    sunColor: 0xfff0cc,
    sunIntensity: 2.55,
    hemiSkyColor: 0xa2d6ff,
    hemiGroundColor: 0x2f5242,
    hemiIntensity: 0.56,
    shadowTint: 0x245280,
    warmLift: 0xfff0c8,
    envIntensity: 0.76,
    warmGlowFactor: 0.14,
    exposure: 0.98,
    bloomIntensity: 0.36,
  },
  golden: {
    label: '暖金午后',
    zenithColor: 0x1c4b85,
    midColor: 0x76a0ba,
    horizonColor: 0xf8c882,
    sunGlowColor: 0xffb84d,
    cloudColor: 0xffebd0,
    cloudShadowColor: 0x627794,
    fogColor: 0xd1b696,
    fogHorizonColor: 0xf2c68e,
    fogNear: 138,
    fogFar: 700,
    fogHeightFalloff: 0.03,
    fogHeightDensity: 0.28,
    sunPosition: [215, 92, 125],
    sunColor: 0xffb85e,
    sunIntensity: 2.75,
    hemiSkyColor: 0xffcf94,
    hemiGroundColor: 0x2c423c,
    hemiIntensity: 0.46,
    shadowTint: 0x213f6b,
    warmLift: 0xffcf82,
    envIntensity: 0.72,
    warmGlowFactor: 0.62,
    exposure: 0.98,
    bloomIntensity: 0.46,
  },
  sunset: {
    label: '邕江日落',
    zenithColor: 0x101d47,
    midColor: 0x663163,
    horizonColor: 0xee7438,
    sunGlowColor: 0xff6626,
    cloudColor: 0xffb280,
    cloudShadowColor: 0x33294d,
    fogColor: 0x8c5256,
    fogHorizonColor: 0xe07644,
    fogNear: 125,
    fogFar: 640,
    fogHeightFalloff: 0.028,
    fogHeightDensity: 0.32,
    sunPosition: [-235, 36, 92],
    sunColor: 0xff7230,
    sunIntensity: 2.65,
    hemiSkyColor: 0xa06d96,
    hemiGroundColor: 0x162433,
    hemiIntensity: 0.38,
    shadowTint: 0x1a2e58,
    warmLift: 0xff944d,
    envIntensity: 0.62,
    warmGlowFactor: 1.0,
    exposure: 1.0,
    bloomIntensity: 0.58,
  },
};

export interface WarmEmissiveBinding {
  material: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  dayColor: number;
  sunsetColor: number;
  dayIntensity: number;
  sunsetIntensity: number;
  /** Optional semantic light category when forwarded to LightSourceManager. */
  category?: LightSourceCategory;
  /** Optional phase offset [0..1] for staggered activation or breathing. */
  phaseOffset?: number;
}

export interface AtmosphereOptions {
  skyColor?: number;
  fogColor?: number;
  fogNear?: number;
  fogFar?: number;
  sunPosition?: [number, number, number];
  sunIntensity?: number;
  hemiIntensity?: number;
  shadowBounds?: number;
  useSkyDome?: boolean;
  preset?: TimeOfDayPreset;
}

const SHARED_MATERIAL_TAG = '__guanglvSharedMat';

/**
 * StyleUnifier v0.6 (Stylized PBR + CC0 HDRI IBL + CSM Cascaded Shadows + Height Fog):
 * - Replaces flat MeshToonMaterial with hue-shifted Stylized PBR MeshStandardMaterial /
 *   MeshPhysicalMaterial (clearcoat vehicles, crisp glass/metal/plaster/stone separation)
 * - Drives Poly Haven CC0 1K HDRI IBL per Time-of-Day preset (with instant procedural sky PMREM fallback)
 * - Drives 3-cascade CSM shadows (<= 2.5 cm/px near-field accuracy) synced with sun direction
 */
export class StyleUnifier {
  private readonly gradientMap: THREE.DataTexture;
  private readonly materialCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly texturedMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly outlineMaterial: THREE.MeshBasicMaterial;
  private readonly tmpColor = new THREE.Color();
  private readonly tmpColor2 = new THREE.Color();
  private readonly swatchColors: THREE.Color[];

  // IBL, CSM & Live Time-of-Day state
  private renderer: THREE.WebGLRenderer | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private readonly envCache = new Map<EnvironmentPresetKey, THREE.WebGLRenderTarget>();
  private readonly hdriLoading = new Set<TimeOfDayPreset>();
  private readonly hdriLoaded = new Set<TimeOfDayPreset>();
  private activeEnvPreset: EnvironmentPresetKey = 'day';
  private activeScene: THREE.Scene | null = null;
  private activeShadow: ShadowController | null = null;
  private activeHemiLight: THREE.HemisphereLight | null = null;
  private activeSkyDome: THREE.Group | null = null;
  private currentPreset: TimeOfDayPreset = 'day';
  private currentWarmGlowFactor = 0.14;
  private lastResolvedAtmosphere: ResolvedAtmosphereState | null = null;
  private warmBindings: WarmEmissiveBinding[] = [];
  private lightSourceManager: LightSourceManager | null = null;
  private onExposureChange: ((exposure: number, bloomIntensity: number) => void) | null = null;
  private qualityProfile: QualityProfileSpec = QUALITY_PROFILE_SPECS.ultra;
  private lastAtmosphereOptions: AtmosphereOptions = {};

  constructor() {
    this.gradientMap = this.createThreeBandRamp();
    this.outlineMaterial = new THREE.MeshBasicMaterial({
      color: GUANGLV_PALETTE.outlineInk,
      side: THREE.BackSide,
    });
    (this.outlineMaterial as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG] = true;
    this.swatchColors = PALETTE_SWATCH_HEX.map((hex) => new THREE.Color(hex));

    // Warm common palette PBR materials up front so world swaps reuse them immediately.
    for (const hex of PALETTE_SWATCH_HEX) {
      this.getToonMaterial(hex);
    }
  }

  private createThreeBandRamp(): THREE.DataTexture {
    const data = new Uint8Array([
      132, 132, 132, 255,
      208, 208, 208, 255,
      255, 255, 255, 255,
    ]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  public getGradientMap(): THREE.DataTexture {
    return this.gradientMap;
  }

  public setCsmQuality(cascades: number, shadowMapSize: number): void {
    // Legacy compatibility shim — prefer `applyQualityProfile(profile)`
    const mode = cascades >= 3 ? 'csm-3' : cascades === 2 ? 'csm-2' : 'follow-single';
    this.qualityProfile = {
      ...this.qualityProfile,
      shadowMode: mode,
      shadowMapSize,
    };
  }

  public getQualityProfile(): QualityProfileSpec {
    return this.qualityProfile;
  }

  /**
   * Live-switches shadow mode, shader LOD, direct color boost, and texture anisotropy.
   * Immediately rebuilds the active scene's ShadowController so switching tiers takes effect without world reload.
   */
  public applyQualityProfile(profile: QualityProfileSpec): void {
    const shadowChanged =
      this.qualityProfile.shadowMode !== profile.shadowMode ||
      this.qualityProfile.shadowMapSize !== profile.shadowMapSize ||
      this.qualityProfile.shadowDistance !== profile.shadowDistance;

    this.qualityProfile = profile;
    GLOBAL_VISUAL_UNIFORMS.uShaderLod.value = profile.shaderLod === 'mobile' ? 1.0 : 0.0;
    GLOBAL_VISUAL_UNIFORMS.uDirectColorBoost.value =
      profile.renderPath === 'direct-msaa' ? 0.14 : 0.0;
    setDefaultPbrAnisotropy(profile.anisotropy);

    if (shadowChanged && this.activeScene) {
      this.rebuildActiveShadow(this.activeScene);
      this.activeShadow?.bindScene(this.activeScene);
    }
  }

  private rebuildActiveShadow(scene: THREE.Scene): void {
    if (this.activeShadow) {
      this.activeShadow.dispose();
      this.activeShadow = null;
    }
    const cfg = TIME_OF_DAY_CONFIGS[this.currentPreset];
    const sunPos = this.lastAtmosphereOptions.sunPosition ?? cfg.sunPosition;
    const sunIntensity = this.lastAtmosphereOptions.sunIntensity ?? cfg.sunIntensity;
    const distance =
      this.qualityProfile.shadowMode === 'follow-single'
        ? this.qualityProfile.shadowDistance
        : Math.max(
            this.qualityProfile.shadowDistance,
            this.lastAtmosphereOptions.shadowBounds ?? this.qualityProfile.shadowDistance
          );

    this.activeShadow = new ShadowController({
      scene,
      camera: this.camera,
      mode: this.qualityProfile.shadowMode,
      shadowMapSize: this.qualityProfile.shadowMapSize,
      shadowDistance: distance,
      sunPosition: sunPos,
      sunColor: cfg.sunColor,
      sunIntensity,
    });
  }

  public setExposureHandler(fn: (exposure: number, bloomIntensity: number) => void): void {
    this.onExposureChange = fn;
  }

  public attachCamera(camera: THREE.PerspectiveCamera): void {
    this.camera = camera;
  }

  public getActiveCsm(): CsmShadowManager | null {
    return this.activeShadow?.getCsm() ?? null;
  }

  public getActiveShadowController(): ShadowController | null {
    return this.activeShadow;
  }

  /**
   * Upgraded Stylized PBR material cache (backward-compatible name `getToonMaterial`).
   * Automatically infers physically grounded roughness/metalness/IBL per palette hue
   * and applies Qinglv cool-shadow/warm-sun Hue Shifting + Height Fog!
   */
  public getToonMaterial(
    color: number | string,
    options: ToonMaterialOptions = {}
  ): THREE.MeshStandardMaterial {
    return this.getStylizedPbrMaterial(color, options);
  }

  public getStylizedPbrMaterial(
    color: number | string,
    options: ToonMaterialOptions = {}
  ): THREE.MeshStandardMaterial {
    const col = this.tmpColor.set(color);
    const hexNum = col.getHex();
    const inferred = inferStylizedPbrProps(hexNum);
    const roughness = options.roughness ?? inferred.roughness;
    const metalness = options.metalness ?? inferred.metalness;
    const envMapIntensity = options.envMapIntensity ?? inferred.envMapIntensity;
    const hueShiftStrength = options.hueShiftStrength ?? 0.28;
    const macroVariation = options.macroVariation ?? 'none';
    const windKey = options.windSway ? `w${options.windSway.amplitude.toFixed(2)}` : 'nw';

    const key = [
      col.getHexString(),
      options.emissive ?? 0,
      options.emissiveIntensity ?? 0,
      options.side ?? THREE.FrontSide,
      options.transparent ? 1 : 0,
      options.opacity ?? 1,
      roughness.toFixed(2),
      metalness.toFixed(2),
      macroVariation,
      windKey,
    ].join('|');

    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const mat = new THREE.MeshStandardMaterial({
      color: col.clone(),
      roughness,
      metalness,
      envMapIntensity,
      emissive:
        options.emissive !== undefined
          ? new THREE.Color(options.emissive)
          : new THREE.Color(0x000000),
      emissiveIntensity: options.emissiveIntensity ?? 0,
      side: options.side ?? THREE.FrontSide,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
    });

    patchStylizedPbrMaterial(mat, {
      hueShiftStrength,
      heightFog: true,
      macroVariation,
      windSway: options.windSway,
    });

    (mat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG] = true;
    this.materialCache.set(key, mat);
    return mat;
  }

  public getOutlineMaterial(): THREE.MeshBasicMaterial {
    return this.outlineMaterial;
  }

  /**
   * Unify an external CC0 GLB or procedural Object3D into Guanglv Stylized PBR + IBL:
   * - Preserves original GLB textures & PBR roughness/normal channels instead of stripping to Toon!
   * - Automatically detects vehicle body/glass/wheel meshes to apply glossy Clearcoat car paint,
   *   matte rubber tires, and reflective tinted windshields!
   */
  public unify(root: THREE.Object3D, options: UnifyOptions = {}): THREE.Object3D {
    const {
      targetHeightMeters,
      paletteBlend = 0.22,
      addOutline = false,
      outlineThickness = 1.035,
      castShadow = true,
      receiveShadow = true,
      pbrPreset = 'default',
    } = options;

    if (targetHeightMeters && targetHeightMeters > 0) {
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      if (size.y > 0.001) {
        const scaleFactor = targetHeightMeters / size.y;
        root.scale.multiplyScalar(scaleFactor);
      }
    }

    // Heuristic auto-detection for Kenney vehicle GLBs when caller didn't pass pbrPreset
    let inferredPreset = pbrPreset;
    if (inferredPreset === 'default') {
      let hasCarParts = false;
      root.traverse((o) => {
        const n = o.name.toLowerCase();
        if (n.includes('wheel') || n.includes('spoiler') || n.includes('bumper') || n.includes('chassis')) {
          hasCarParts = true;
        }
      });
      if (hasCarParts) inferredPreset = 'vehicle';
    }

    const meshesToOutline: THREE.Mesh[] = [];

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData?.isOutline) return;

      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;

      const sourceMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (sourceMat && !(sourceMat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG]) {
        const stdSrc = sourceMat as THREE.MeshStandardMaterial;
        const baseColor =
          'color' in sourceMat && sourceMat.color instanceof THREE.Color
            ? sourceMat.color.clone()
            : new THREE.Color(GUANGLV_PALETTE.plazaIvory);

        if (paletteBlend > 0) {
          const nearest = this.findNearestSwatch(baseColor);
          baseColor.lerp(nearest, paletteBlend * 0.65);
        }

        const meshName = obj.name.toLowerCase();
        const matName = (sourceMat.name || '').toLowerCase();
        const map = 'map' in sourceMat ? stdSrc.map : null;
        const normalMap = 'normalMap' in sourceMat ? stdSrc.normalMap : null;
        const roughnessMap = 'roughnessMap' in sourceMat ? stdSrc.roughnessMap : null;

        if (inferredPreset === 'vehicle') {
          const isTire = meshName.includes('wheel') || meshName.includes('tire') || matName.includes('tire');
          const isGlass = meshName.includes('window') || meshName.includes('glass') || matName.includes('glass');
          const usePhysical = this.qualityProfile.usePhysicalClearcoat;
          const texKey = `veh|${usePhysical ? 'p' : 's'}|${map ? map.uuid : 'solid'}|${baseColor.getHexString()}|${isTire ? 't' : isGlass ? 'g' : 'b'}`;
          let vehMat = this.texturedMaterialCache.get(texKey);
          if (!vehMat) {
            if (isTire) {
              vehMat = new THREE.MeshStandardMaterial({
                color: baseColor,
                map: map ?? undefined,
                roughness: 0.86,
                metalness: 0.05,
                envMapIntensity: 0.65,
              });
            } else if (isGlass) {
              vehMat = usePhysical
                ? new THREE.MeshPhysicalMaterial({
                    color: baseColor.clone().multiplyScalar(0.55),
                    map: map ?? undefined,
                    roughness: 0.08,
                    metalness: 0.65,
                    clearcoat: 1.0,
                    clearcoatRoughness: 0.05,
                    envMapIntensity: 1.85,
                  })
                : new THREE.MeshStandardMaterial({
                    color: baseColor.clone().multiplyScalar(0.55),
                    map: map ?? undefined,
                    roughness: 0.1,
                    metalness: 0.68,
                    envMapIntensity: 1.75,
                  });
            } else {
              // Glossy automotive clearcoat on desktop; single-lobe metallic sheen on mobile-60
              vehMat = usePhysical
                ? new THREE.MeshPhysicalMaterial({
                    color: baseColor,
                    map: map ?? undefined,
                    roughness: 0.24,
                    metalness: 0.32,
                    clearcoat: 0.88,
                    clearcoatRoughness: 0.14,
                    envMapIntensity: 1.55,
                  })
                : new THREE.MeshStandardMaterial({
                    color: baseColor,
                    map: map ?? undefined,
                    roughness: 0.22,
                    metalness: 0.34,
                    envMapIntensity: 1.48,
                  });
            }
            patchStylizedPbrMaterial(vehMat, { hueShiftStrength: 0.2, heightFog: true });
            (vehMat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG] = true;
            this.texturedMaterialCache.set(texKey, vehMat);
          }
          obj.material = vehMat;
        } else if (map) {
          const texKey = `pbr|${map.uuid}|${baseColor.getHexString()}|${inferredPreset}`;
          let pbrTexMat = this.texturedMaterialCache.get(texKey);
          if (!pbrTexMat) {
            const isMetalProp =
              meshName.includes('light') ||
              meshName.includes('lamp') ||
              meshName.includes('pole') ||
              matName.includes('metal');
            const pbrParams: THREE.MeshStandardMaterialParameters = {
              color: baseColor,
              map,
              roughness: isMetalProp
                ? 0.34
                : typeof stdSrc.roughness === 'number'
                  ? Math.min(0.86, Math.max(0.42, stdSrc.roughness))
                  : 0.66,
              metalness: isMetalProp
                ? 0.62
                : typeof stdSrc.metalness === 'number'
                  ? stdSrc.metalness
                  : 0.08,
              envMapIntensity: isMetalProp ? 1.3 : 0.95,
            };
            if (normalMap) pbrParams.normalMap = normalMap;
            if (roughnessMap) pbrParams.roughnessMap = roughnessMap;
            pbrTexMat = new THREE.MeshStandardMaterial(pbrParams);
            patchStylizedPbrMaterial(pbrTexMat, { hueShiftStrength: 0.28, heightFog: true });
            (pbrTexMat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG] = true;
            this.texturedMaterialCache.set(texKey, pbrTexMat);
          }
          obj.material = pbrTexMat;
        } else {
          obj.material = this.getStylizedPbrMaterial(baseColor.getHex());
        }
      }

      if (addOutline && !(obj instanceof THREE.SkinnedMesh)) {
        meshesToOutline.push(obj);
      }
    });

    for (const mesh of meshesToOutline) {
      this.attachOutline(mesh, outlineThickness);
    }

    return root;
  }

  public attachOutline(mesh: THREE.Mesh, thickness = 1.04): THREE.Mesh {
    const outline = new THREE.Mesh(mesh.geometry, this.outlineMaterial);
    outline.scale.setScalar(thickness);
    outline.userData.isOutline = true;
    outline.castShadow = false;
    outline.receiveShadow = false;
    mesh.add(outline);
    return outline;
  }

  public attachRenderer(renderer: THREE.WebGLRenderer): void {
    if (this.renderer === renderer) return;
    this.renderer = renderer;
    this.pmremGenerator?.dispose();
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();
  }

  public getTimeOfDay(): TimeOfDayPreset {
    return this.currentPreset;
  }

  public clearSceneBindings(): void {
    this.warmBindings = [];
    if (this.activeShadow) {
      this.activeShadow.dispose();
      this.activeShadow = null;
    }
    this.activeScene = null;
    this.activeHemiLight = null;
    this.activeSkyDome = null;
  }

  public attachLightSourceManager(manager: LightSourceManager | null): void {
    this.lightSourceManager = manager;
  }

  public getLightSourceManager(): LightSourceManager | null {
    return this.lightSourceManager;
  }

  public registerWarmMaterial(binding: WarmEmissiveBinding): void {
    if (this.lightSourceManager) {
      this.lightSourceManager.registerMaterialLight({
        category: binding.category ?? 'lantern-warm',
        material: binding.material,
        dayColor: binding.dayColor,
        nightColor: binding.sunsetColor,
        dayIntensity: binding.dayIntensity,
        nightIntensity: binding.sunsetIntensity,
        phaseOffset: binding.phaseOffset,
      });
      return;
    }
    this.warmBindings.push(binding);
    this.applyWarmBinding(binding, this.currentWarmGlowFactor);
  }

  private applyWarmBinding(b: WarmEmissiveBinding, factor: number): void {
    this.tmpColor.setHex(b.dayColor);
    this.tmpColor2.setHex(b.sunsetColor);
    b.material.emissive.copy(this.tmpColor).lerp(this.tmpColor2, factor);
    b.material.emissiveIntensity =
      b.dayIntensity + (b.sunsetIntensity - b.dayIntensity) * factor;
  }

  private triggerAsyncHdriLoad(preset: TimeOfDayPreset): void {
    if (!this.pmremGenerator || this.hdriLoaded.has(preset) || this.hdriLoading.has(preset)) {
      return;
    }
    this.hdriLoading.add(preset);
    const pmrem = this.pmremGenerator;
    void loadHdriEnvironmentMap(preset, pmrem).then((rt) => {
      this.hdriLoading.delete(preset);
      if (!rt || !this.pmremGenerator) {
        rt?.dispose();
        return;
      }
      const prev = this.envCache.get(preset);
      this.envCache.set(preset, rt);
      this.hdriLoaded.add(preset);
      prev?.dispose();
      if (this.activeScene && this.activeEnvPreset === preset) {
        this.activeScene.environment = rt.texture;
      }
    });
  }

  /**
   * Returns Poly Haven CC0 HDRI PMREM if already loaded; otherwise returns high-fidelity
   * procedural sky PMREM instantaneously on frame 0 and kicks off async HDRI upgrade.
   */
  private getOrBuildEnvironmentMap(preset: EnvironmentPresetKey): THREE.Texture | null {
    if (!this.pmremGenerator) return null;

    if (preset !== 'night' && !this.hdriLoaded.has(preset)) {
      this.triggerAsyncHdriLoad(preset);
    }

    const cached = this.envCache.get(preset);
    if (cached) return cached.texture;

    const cfg =
      preset === 'night'
        ? {
            zenithColor: 0x060d24,
            midColor: 0x0f1f40,
            horizonColor: 0x1b2e4d,
            sunGlowColor: 0x9cc0ff,
            hemiGroundColor: 0x0d1828,
            sunPosition: [-150, 180, 95] as [number, number, number],
          }
        : TIME_OF_DAY_CONFIGS[preset];
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(40, 28, 16);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: new THREE.Color(cfg.zenithColor) },
        uMid: { value: new THREE.Color(cfg.midColor) },
        uHorizon: { value: new THREE.Color(cfg.horizonColor) },
        uSunGlow: { value: new THREE.Color(cfg.sunGlowColor) },
        uGround: { value: new THREE.Color(cfg.hemiGroundColor) },
        uSunDir: { value: new THREE.Vector3(...cfg.sunPosition).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunGlow;
        uniform vec3 uGround;
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          if (d.y < 0.0) {
            vec3 groundCol = mix(uHorizon * 0.78, uGround * 0.85, smoothstep(0.0, -0.55, d.y));
            gl_FragColor = vec4(groundCol, 1.0);
            return;
          }
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.32, h));
          col = mix(col, uZenith, smoothstep(0.26, 0.90, h));
          float cloudBand = smoothstep(0.10, 0.34, h) * (1.0 - smoothstep(0.45, 0.72, h));
          float cloudWave = 0.5 + 0.5 * sin(d.x * 9.0 + d.z * 6.0);
          col = mix(col, vec3(1.15, 1.12, 1.08), cloudBand * cloudWave * 0.34);
          float sunAmt = max(dot(d, uSunDir), 0.0);
          col += uSunGlow * pow(sunAmt, 12.0) * 0.65;
          col += uSunGlow * pow(sunAmt, 96.0) * 2.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));

    const rt = this.pmremGenerator.fromScene(envScene, 0.03);
    envGeo.dispose();
    envMat.dispose();
    this.envCache.set(preset, rt);
    return rt.texture;
  }

  /**
   * Apply Guanglv v0.6 atmosphere: Poly Haven HDRI IBL + Rayleigh/Mie Sky Dome +
   * World-Space Height Fog + 3-Cascade CSM Shadows (<= 2.5 cm/px near-field accuracy!).
   */
  public applyAtmosphere(scene: THREE.Scene, options: AtmosphereOptions = {}): void {
    const preset = options.preset ?? this.currentPreset;
    const cfg = TIME_OF_DAY_CONFIGS[preset];
    this.lastAtmosphereOptions = { ...options };

    if (this.activeShadow) {
      this.activeShadow.dispose();
      this.activeShadow = null;
    }

    const skyColor = options.skyColor ?? cfg.horizonColor;
    const fogColor = options.fogColor ?? cfg.fogColor;
    const fogNear = options.fogNear ?? cfg.fogNear;
    const fogFar = options.fogFar ?? cfg.fogFar;

    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);
    scene.environmentIntensity = cfg.envIntensity;
    this.activeScene = scene;

    const envTex = this.getOrBuildEnvironmentMap(preset);
    if (envTex) {
      scene.environment = envTex;
    }
    // Pre-warm all 3 HDRIs only on desktop ultra; mobile loads HDRIs strictly on demand to save VRAM & bandwidth!
    if (this.qualityProfile.hdrPreloadAll) {
      this.triggerAsyncHdriLoad('day');
      this.triggerAsyncHdriLoad('golden');
      this.triggerAsyncHdriLoad('sunset');
    }

    if (options.useSkyDome !== false) {
      const dome = createGradientSkyDome({
        zenithColor: cfg.zenithColor,
        midColor: cfg.midColor,
        horizonColor: cfg.horizonColor,
        sunGlowColor: cfg.sunGlowColor,
      });
      this.activeSkyDome = dome;
      scene.add(dome);
    }

    const hemi = new THREE.HemisphereLight(
      cfg.hemiSkyColor,
      cfg.hemiGroundColor,
      options.hemiIntensity ?? cfg.hemiIntensity
    );
    hemi.position.set(0, 140, 0);
    this.activeHemiLight = hemi;
    scene.add(hemi);

    this.rebuildActiveShadow(scene);
    if (this.lastResolvedAtmosphere) {
      this.applyResolvedAtmosphere(this.lastResolvedAtmosphere);
    } else {
      this.applyTimeOfDay(preset);
    }
  }

  /**
   * Continuous per-frame atmosphere application driven by `EnvironmentCycleController`
   * (24h solar/lunar arc, stars, moon, dynamic cloud deck, wetness, wind, fog & warm city lights).
   */
  public applyResolvedAtmosphere(atmo: ResolvedAtmosphereState): void {
    this.lastResolvedAtmosphere = atmo;
    this.currentPreset = atmo.envPreset === 'night' ? 'sunset' : atmo.envPreset;
    this.currentWarmGlowFactor = atmo.warmGlowFactor;

    GLOBAL_VISUAL_UNIFORMS.uFogColor.value.setHex(atmo.fogColor);
    GLOBAL_VISUAL_UNIFORMS.uFogHorizonColor.value.setHex(atmo.fogHorizonColor);
    GLOBAL_VISUAL_UNIFORMS.uFogSunColor.value.setHex(atmo.sunGlowColor);
    GLOBAL_VISUAL_UNIFORMS.uFogStart.value = atmo.fogNear;
    GLOBAL_VISUAL_UNIFORMS.uFogFar.value = atmo.fogFar;
    GLOBAL_VISUAL_UNIFORMS.uFogHeightFalloff.value = atmo.fogHeightFalloff;
    GLOBAL_VISUAL_UNIFORMS.uFogHeightDensity.value = atmo.fogHeightDensity;
    GLOBAL_VISUAL_UNIFORMS.uSunDir.value.set(...atmo.lightPosition).normalize();
    GLOBAL_VISUAL_UNIFORMS.uShadowTint.value.setHex(atmo.shadowTint);
    GLOBAL_VISUAL_UNIFORMS.uWarmLift.value.setHex(atmo.warmLift);
    GLOBAL_VISUAL_UNIFORMS.uSunsetFactor.value = atmo.warmGlowFactor;
    GLOBAL_VISUAL_UNIFORMS.uWindStrength.value = atmo.windStrength;
    GLOBAL_VISUAL_UNIFORMS.uWetness.value = atmo.wetness;

    if (this.activeScene) {
      if (this.activeScene.background instanceof THREE.Color) {
        this.activeScene.background.setHex(atmo.horizonColor);
      } else {
        this.activeScene.background = new THREE.Color(atmo.horizonColor);
      }
      this.activeScene.environmentIntensity = atmo.envIntensity;
      if (this.activeScene.fog instanceof THREE.Fog) {
        this.activeScene.fog.color.setHex(atmo.fogColor);
        this.activeScene.fog.near = atmo.fogNear;
        this.activeScene.fog.far = atmo.fogFar;
      }
      if (this.activeEnvPreset !== atmo.envPreset || !this.activeScene.environment) {
        this.activeEnvPreset = atmo.envPreset;
        const envTex = this.getOrBuildEnvironmentMap(atmo.envPreset);
        if (envTex) {
          this.activeScene.environment = envTex;
        }
      }
    }

    if (this.activeHemiLight) {
      this.activeHemiLight.color.setHex(atmo.hemiSkyColor);
      this.activeHemiLight.groundColor.setHex(atmo.hemiGroundColor);
      this.activeHemiLight.intensity = atmo.hemiIntensity;
    }

    if (this.activeShadow) {
      this.activeShadow.setSun(atmo.lightPosition, atmo.lightColor, atmo.lightIntensity);
    }

    if (this.activeSkyDome) {
      const skyMat = this.activeSkyDome.userData.skyMaterial as THREE.ShaderMaterial | undefined;
      if (skyMat?.uniforms) {
        skyMat.uniforms.uZenith.value.setHex(atmo.zenithColor);
        skyMat.uniforms.uMid.value.setHex(atmo.midColor);
        skyMat.uniforms.uHorizon.value.setHex(atmo.horizonColor);
        skyMat.uniforms.uSunGlow.value.setHex(atmo.sunGlowColor);
        if (skyMat.uniforms.uCloudColor) {
          skyMat.uniforms.uCloudColor.value.setHex(atmo.cloudColor);
        }
        if (skyMat.uniforms.uCloudShadow) {
          skyMat.uniforms.uCloudShadow.value.setHex(atmo.cloudShadowColor);
        }
        if (skyMat.uniforms.uSunsetFactor) {
          skyMat.uniforms.uSunsetFactor.value = atmo.warmGlowFactor;
        }
        if (skyMat.uniforms.uCloudCoverage) {
          skyMat.uniforms.uCloudCoverage.value = atmo.cloudCoverage;
        }
        if (skyMat.uniforms.uStarVisibility) {
          skyMat.uniforms.uStarVisibility.value = atmo.starVisibility;
        }
        if (skyMat.uniforms.uMoonVisibility) {
          skyMat.uniforms.uMoonVisibility.value = atmo.moonVisibility;
        }
        if (skyMat.uniforms.uMoonDir) {
          skyMat.uniforms.uMoonDir.value.set(...atmo.moonDirection).normalize();
        }
        skyMat.uniforms.uSunDir.value.set(...atmo.sunDirection).normalize();
      }
    }

    if (this.renderer) {
      this.renderer.toneMappingExposure = atmo.exposure;
    }
    this.onExposureChange?.(atmo.exposure, atmo.bloomIntensity);

    for (const binding of this.warmBindings) {
      this.applyWarmBinding(binding, atmo.warmGlowFactor);
    }
  }

  public applyTimeOfDay(preset: TimeOfDayPreset): void {
    this.currentPreset = preset;
    this.activeEnvPreset = preset;
    const cfg = TIME_OF_DAY_CONFIGS[preset];
    this.currentWarmGlowFactor = cfg.warmGlowFactor;

    // Update shared global Height Fog & Hue-Shift shader uniforms
    GLOBAL_VISUAL_UNIFORMS.uFogColor.value.setHex(cfg.fogColor);
    GLOBAL_VISUAL_UNIFORMS.uFogHorizonColor.value.setHex(cfg.fogHorizonColor);
    GLOBAL_VISUAL_UNIFORMS.uFogSunColor.value.setHex(cfg.sunGlowColor);
    GLOBAL_VISUAL_UNIFORMS.uFogStart.value = cfg.fogNear;
    GLOBAL_VISUAL_UNIFORMS.uFogFar.value = cfg.fogFar;
    GLOBAL_VISUAL_UNIFORMS.uFogHeightFalloff.value = cfg.fogHeightFalloff;
    GLOBAL_VISUAL_UNIFORMS.uFogHeightDensity.value = cfg.fogHeightDensity;
    GLOBAL_VISUAL_UNIFORMS.uSunDir.value.set(...cfg.sunPosition).normalize();
    GLOBAL_VISUAL_UNIFORMS.uShadowTint.value.setHex(cfg.shadowTint);
    GLOBAL_VISUAL_UNIFORMS.uWarmLift.value.setHex(cfg.warmLift);
    GLOBAL_VISUAL_UNIFORMS.uSunsetFactor.value = cfg.warmGlowFactor;

    if (this.activeScene) {
      this.activeScene.background = new THREE.Color(cfg.horizonColor);
      this.activeScene.environmentIntensity = cfg.envIntensity;
      if (this.activeScene.fog instanceof THREE.Fog) {
        this.activeScene.fog.color.setHex(cfg.fogColor);
        this.activeScene.fog.near = cfg.fogNear;
        this.activeScene.fog.far = cfg.fogFar;
      }
      const envTex = this.getOrBuildEnvironmentMap(preset);
      if (envTex) {
        this.activeScene.environment = envTex;
      }
    }

    if (this.activeHemiLight) {
      this.activeHemiLight.color.setHex(cfg.hemiSkyColor);
      this.activeHemiLight.groundColor.setHex(cfg.hemiGroundColor);
      this.activeHemiLight.intensity = cfg.hemiIntensity;
    }

    if (this.activeShadow) {
      this.activeShadow.setSun(cfg.sunPosition, cfg.sunColor, cfg.sunIntensity);
    }

    if (this.activeSkyDome) {
      const skyMat = this.activeSkyDome.userData.skyMaterial as THREE.ShaderMaterial | undefined;
      if (skyMat?.uniforms) {
        skyMat.uniforms.uZenith.value.setHex(cfg.zenithColor);
        skyMat.uniforms.uMid.value.setHex(cfg.midColor);
        skyMat.uniforms.uHorizon.value.setHex(cfg.horizonColor);
        skyMat.uniforms.uSunGlow.value.setHex(cfg.sunGlowColor);
        if (skyMat.uniforms.uCloudColor) {
          skyMat.uniforms.uCloudColor.value.setHex(cfg.cloudColor);
        }
        if (skyMat.uniforms.uCloudShadow) {
          skyMat.uniforms.uCloudShadow.value.setHex(cfg.cloudShadowColor);
        }
        if (skyMat.uniforms.uSunsetFactor) {
          skyMat.uniforms.uSunsetFactor.value = cfg.warmGlowFactor;
        }
        skyMat.uniforms.uSunDir.value.set(...cfg.sunPosition).normalize();
      }
    }

    if (this.renderer) {
      this.renderer.toneMappingExposure = cfg.exposure;
    }
    this.onExposureChange?.(cfg.exposure, cfg.bloomIntensity);

    for (const binding of this.warmBindings) {
      this.applyWarmBinding(binding, cfg.warmGlowFactor);
    }
  }

  /**
   * Advances shared shader animation time (wind sway, sky clouds) and updates active shadows.
   */
  public updateFrame(dt: number, focusWorldPos?: [number, number, number]): void {
    GLOBAL_VISUAL_UNIFORMS.uTime.value += dt;
    if (this.activeSkyDome) {
      const skyMat = this.activeSkyDome.userData.skyMaterial as THREE.ShaderMaterial | undefined;
      if (skyMat?.uniforms?.uTime) {
        skyMat.uniforms.uTime.value = GLOBAL_VISUAL_UNIFORMS.uTime.value;
      }
    }
    this.activeShadow?.update(focusWorldPos);
  }

  public syncCameraProjection(): void {
    this.activeShadow?.updateFrustums();
  }

  public bindSceneToCsm(scene: THREE.Scene): void {
    this.activeShadow?.bindScene(scene);
  }

  /**
   * Registers any dynamically added or re-painted Object3D subtree (player avatar, remote players,
   * live vehicle liveries, M5 extra accessories, 3D fishing rod/fish) with Stylized PBR Height Fog
   * and the active ShadowController so dynamic objects never lose shadows or render dark!
   */
  public registerDynamicSubtree(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData?.visualRole === 'skip-enhancer') return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (
          (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial) &&
          !hasAnyMaterialShaderHook(m)
        ) {
          patchStylizedPbrMaterial(m, { hueShiftStrength: 0.2, heightFog: true });
        }
        if (!obj.userData?.skipCsm) {
          this.activeShadow?.bindMaterial(m);
        }
      }
    });
  }

  private findNearestSwatch(color: THREE.Color): THREE.Color {
    let best = this.swatchColors[0];
    let bestDist = Infinity;
    for (const swatch of this.swatchColors) {
      const dr = color.r - swatch.r;
      const dg = color.g - swatch.g;
      const db = color.b - swatch.b;
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = swatch;
      }
    }
    return best;
  }

  /**
   * Safely release all non-shared geometries, textures, and materials in a scene subtree.
   */
  public static disposeSubtree(root: THREE.Object3D): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTexs = new Set<THREE.Texture>();

    const disposeTex = (tex: unknown): void => {
      if (
        tex instanceof THREE.Texture &&
        !disposedTexs.has(tex) &&
        !tex.userData?.__guanglvSharedTex
      ) {
        tex.dispose();
        disposedTexs.add(tex);
      }
    };

    root.traverse((obj) => {
      if (typeof obj.userData?.__onDispose === 'function') {
        try {
          (obj.userData.__onDispose as () => void)();
        } catch {
          // Ignore best-effort extra cleanup hooks during unmount
        }
      }

      if (
        !(
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.Sprite
        )
      ) {
        return;
      }

      // 实例矩阵和实例色缓冲属于网格本身，释放几何体无法回收它们。
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
        obj.skeleton.dispose();
      }

      if (
        !(obj instanceof THREE.Sprite) &&
        obj.geometry &&
        !disposedGeos.has(obj.geometry) &&
        !obj.geometry.userData?.__guanglvSharedGeo
      ) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        if ((mat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG]) continue;
        const std = mat as THREE.MeshStandardMaterial;
        for (const tex of [
          std.map,
          std.normalMap,
          std.roughnessMap,
          std.aoMap,
          std.metalnessMap,
          std.emissiveMap,
          std.alphaMap,
          std.bumpMap,
          std.displacementMap,
          std.lightMap,
        ]) {
          disposeTex(tex);
        }
        if (mat instanceof THREE.ShaderMaterial && mat.uniforms) {
          for (const u of Object.values(mat.uniforms)) {
            disposeTex(u?.value);
          }
        }
        mat.dispose();
        disposedMats.add(mat);
      }
    });
  }

  public dispose(): void {
    this.clearSceneBindings();
    for (const rt of this.envCache.values()) {
      rt.dispose();
    }
    this.envCache.clear();
    this.hdriLoaded.clear();
    this.hdriLoading.clear();
    this.pmremGenerator?.dispose();
    this.pmremGenerator = null;
    for (const mat of this.materialCache.values()) {
      mat.dispose();
    }
    this.materialCache.clear();
    for (const mat of this.texturedMaterialCache.values()) {
      mat.dispose();
    }
    this.texturedMaterialCache.clear();
    disposeSharedPbrTextureSets();
    this.outlineMaterial.dispose();
    this.gradientMap.dispose();
  }
}
