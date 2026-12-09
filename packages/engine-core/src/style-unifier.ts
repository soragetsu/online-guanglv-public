import * as THREE from 'three';
import { GUANGLV_PALETTE, PALETTE_SWATCH_HEX } from './palette';
import { createGradientSkyDome } from './procedural-textures';

export interface ToonMaterialOptions {
  emissive?: number;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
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
}

export type TimeOfDayPreset = 'day' | 'golden' | 'sunset';

export interface TimeOfDayConfig {
  label: string;
  zenithColor: number;
  midColor: number;
  horizonColor: number;
  sunGlowColor: number;
  cloudColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  sunPosition: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  warmGlowFactor: number;
  exposure: number;
}

export const TIME_OF_DAY_CONFIGS: Record<TimeOfDayPreset, TimeOfDayConfig> = {
  day: {
    label: '清透晴昼',
    zenithColor: 0x3590d4,
    midColor: 0x82cdf2,
    horizonColor: 0xe3f4f8,
    sunGlowColor: 0xfff6dd,
    cloudColor: 0xffffff,
    fogColor: 0xdcf0f6,
    fogNear: 180,
    fogFar: 740,
    sunPosition: [145, 220, 125],
    sunColor: 0xfff3d8,
    sunIntensity: 1.72,
    hemiSkyColor: 0xc8ebff,
    hemiGroundColor: 0x628c74,
    hemiIntensity: 1.04,
    warmGlowFactor: 0.15,
    exposure: 1.06,
  },
  golden: {
    label: '暖金午后',
    zenithColor: 0x3c7ab6,
    midColor: 0x9ec5d6,
    horizonColor: 0xfde2b4,
    sunGlowColor: 0xffce73,
    cloudColor: 0xfff1dc,
    fogColor: 0xf4dec0,
    fogNear: 165,
    fogFar: 690,
    sunPosition: [215, 118, 130],
    sunColor: 0xffd292,
    sunIntensity: 1.88,
    hemiSkyColor: 0xffe2ba,
    hemiGroundColor: 0x5c7860,
    hemiIntensity: 0.96,
    warmGlowFactor: 0.55,
    exposure: 1.09,
  },
  sunset: {
    label: '邕江日落',
    zenithColor: 0x263b72,
    midColor: 0x94628a,
    horizonColor: 0xf69862,
    sunGlowColor: 0xff7542,
    cloudColor: 0xffcbb0,
    fogColor: 0xe6a688,
    fogNear: 145,
    fogFar: 640,
    sunPosition: [-235, 52, 95],
    sunColor: 0xff8c58,
    sunIntensity: 1.76,
    hemiSkyColor: 0xd1a0c0,
    hemiGroundColor: 0x384a54,
    hemiIntensity: 0.86,
    warmGlowFactor: 1.0,
    exposure: 1.12,
  },
};

export interface WarmEmissiveBinding {
  material: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  dayColor: number;
  sunsetColor: number;
  dayIntensity: number;
  sunsetIntensity: number;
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
 * StyleUnifier:
 * Enforces the unified Guanglv Low-Poly + 3-band Cel/Toon aesthetic.
 * Pre-compiles & caches shared MeshToonMaterial instances (both solid & textured by map UUID)
 * so switching worlds causes zero shader recompilation hitches and enables static geometry batching.
 */
export class StyleUnifier {
  private readonly gradientMap: THREE.DataTexture;
  private readonly materialCache = new Map<string, THREE.MeshToonMaterial>();
  private readonly texturedMaterialCache = new Map<string, THREE.MeshToonMaterial>();
  private readonly outlineMaterial: THREE.MeshBasicMaterial;
  private readonly tmpColor = new THREE.Color();
  private readonly tmpColor2 = new THREE.Color();
  private readonly swatchColors: THREE.Color[];

  // IBL & Live Time-of-Day state
  private renderer: THREE.WebGLRenderer | null = null;
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private readonly envCache = new Map<TimeOfDayPreset, THREE.WebGLRenderTarget>();
  private activeScene: THREE.Scene | null = null;
  private activeSunLight: THREE.DirectionalLight | null = null;
  private activeHemiLight: THREE.HemisphereLight | null = null;
  private activeSkyDome: THREE.Group | null = null;
  private currentPreset: TimeOfDayPreset = 'day';
  private warmBindings: WarmEmissiveBinding[] = [];

  constructor() {
    this.gradientMap = this.createThreeBandRamp();
    this.outlineMaterial = new THREE.MeshBasicMaterial({
      color: GUANGLV_PALETTE.outlineInk,
      side: THREE.BackSide,
    });
    (this.outlineMaterial as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG] = true;
    this.swatchColors = PALETTE_SWATCH_HEX.map((hex) => new THREE.Color(hex));

    // Warm common palette materials up front so world swaps reuse them immediately.
    for (const hex of PALETTE_SWATCH_HEX) {
      this.getToonMaterial(hex);
    }
  }

  private createThreeBandRamp(): THREE.DataTexture {
    // 3-step cel shading ramp: shadow (128), midtone (205), bright highlight (255)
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

  public getToonMaterial(
    color: number | string,
    options: ToonMaterialOptions = {}
  ): THREE.MeshToonMaterial {
    const col = this.tmpColor.set(color);
    const hexKey = col.getHexString();
    const key = [
      hexKey,
      options.emissive ?? 0,
      options.emissiveIntensity ?? 0,
      options.side ?? THREE.FrontSide,
      options.transparent ? 1 : 0,
      options.opacity ?? 1,
    ].join('|');

    const cached = this.materialCache.get(key);
    if (cached) return cached;

    const mat = new THREE.MeshToonMaterial({
      color: col.clone(),
      gradientMap: this.gradientMap,
      emissive: options.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: options.emissiveIntensity ?? 0,
      side: options.side ?? THREE.FrontSide,
      transparent: options.transparent ?? false,
      opacity: options.opacity ?? 1,
    });
    (mat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG] = true;
    this.materialCache.set(key, mat);
    return mat;
  }

  public getOutlineMaterial(): THREE.MeshBasicMaterial {
    return this.outlineMaterial;
  }

  /**
   * Unify an external or procedural Object3D into Guanglv cel-shaded style
   * with optional 1-unit = 1-meter normalization and soft outline.
   */
  public unify(root: THREE.Object3D, options: UnifyOptions = {}): THREE.Object3D {
    const {
      targetHeightMeters,
      paletteBlend = 0.25,
      addOutline = false,
      outlineThickness = 1.035,
      castShadow = true,
      receiveShadow = true,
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

    const meshesToOutline: THREE.Mesh[] = [];

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData?.isOutline) return;

      obj.castShadow = castShadow;
      obj.receiveShadow = receiveShadow;

      const sourceMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (sourceMat && !(sourceMat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG]) {
        const baseColor =
          'color' in sourceMat && sourceMat.color instanceof THREE.Color
            ? sourceMat.color.clone()
            : new THREE.Color(GUANGLV_PALETTE.plazaIvory);

        if (paletteBlend > 0) {
          const nearest = this.findNearestSwatch(baseColor);
          baseColor.lerp(nearest, paletteBlend);
        }

        // Preserve textured materials while caching by texture UUID for optimal batching!
        const map = 'map' in sourceMat ? (sourceMat as THREE.MeshStandardMaterial).map : null;
        if (map) {
          const texKey = `${map.uuid}|${baseColor.getHexString()}`;
          let toonTexMat = this.texturedMaterialCache.get(texKey);
          if (!toonTexMat) {
            toonTexMat = new THREE.MeshToonMaterial({
              color: baseColor,
              map,
              gradientMap: this.gradientMap,
            });
            (toonTexMat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG] = true;
            this.texturedMaterialCache.set(texKey, toonTexMat);
          }
          obj.material = toonTexMat;
        } else {
          obj.material = this.getToonMaterial(baseColor.getHex());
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
    this.activeScene = null;
    this.activeSunLight = null;
    this.activeHemiLight = null;
    this.activeSkyDome = null;
  }

  public registerWarmMaterial(binding: WarmEmissiveBinding): void {
    this.warmBindings.push(binding);
    this.applyWarmBinding(binding, TIME_OF_DAY_CONFIGS[this.currentPreset].warmGlowFactor);
  }

  private applyWarmBinding(b: WarmEmissiveBinding, factor: number): void {
    this.tmpColor.setHex(b.dayColor);
    this.tmpColor2.setHex(b.sunsetColor);
    b.material.emissive.copy(this.tmpColor).lerp(this.tmpColor2, factor);
    b.material.emissiveIntensity =
      b.dayIntensity + (b.sunsetIntensity - b.dayIntensity) * factor;
  }

  private getOrBuildEnvironmentMap(preset: TimeOfDayPreset): THREE.Texture | null {
    if (!this.pmremGenerator) return null;
    const cached = this.envCache.get(preset);
    if (cached) return cached.texture;

    const cfg = TIME_OF_DAY_CONFIGS[preset];
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(40, 24, 14);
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
            vec3 groundCol = mix(uHorizon * 0.85, uGround, smoothstep(0.0, -0.5, d.y));
            gl_FragColor = vec4(groundCol, 1.0);
            return;
          }
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
          col = mix(col, uZenith, smoothstep(0.28, 0.92, h));
          // Stylized bright cloud reflection bands for realistic glass curtain-wall highlights
          float cloudBand = smoothstep(0.12, 0.35, h) * (1.0 - smoothstep(0.45, 0.72, h));
          float cloudWave = 0.5 + 0.5 * sin(d.x * 9.0 + d.z * 6.0);
          col = mix(col, vec3(1.0, 0.99, 0.97), cloudBand * cloudWave * 0.32);
          float sunAmt = max(dot(d, uSunDir), 0.0);
          col += uSunGlow * pow(sunAmt, 14.0) * 0.45;
          col += uSunGlow * pow(sunAmt, 84.0) * 0.9;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));

    const rt = this.pmremGenerator.fromScene(envScene, 0.035);
    envGeo.dispose();
    envMat.dispose();
    this.envCache.set(preset, rt);
    return rt.texture;
  }

  /**
   * Apply Guanglv crisp daylight lighting, PMREM IBL & atmospheric distance fog to a world scene.
   */
  public applyAtmosphere(scene: THREE.Scene, options: AtmosphereOptions = {}): void {
    const preset = options.preset ?? this.currentPreset;
    const cfg = TIME_OF_DAY_CONFIGS[preset];

    const skyColor = options.skyColor ?? cfg.horizonColor;
    const fogColor = options.fogColor ?? cfg.fogColor;
    const fogNear = options.fogNear ?? cfg.fogNear;
    const fogFar = options.fogFar ?? cfg.fogFar;

    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);
    this.activeScene = scene;

    const envTex = this.getOrBuildEnvironmentMap(preset);
    if (envTex) {
      scene.environment = envTex;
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

    // Warm sunlit key vs cool sky-blue hemisphere fill for vibrant subtropical depth
    const hemi = new THREE.HemisphereLight(
      cfg.hemiSkyColor,
      cfg.hemiGroundColor,
      options.hemiIntensity ?? cfg.hemiIntensity
    );
    hemi.position.set(0, 140, 0);
    this.activeHemiLight = hemi;
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      cfg.sunColor,
      options.sunIntensity ?? cfg.sunIntensity
    );
    const [sx, sy, sz] = options.sunPosition ?? cfg.sunPosition;
    sun.position.set(sx, sy, sz);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = Math.max(520, (options.shadowBounds ?? 260) * 3.2);
    const shadowBounds = options.shadowBounds ?? 220;
    sun.shadow.camera.left = -shadowBounds;
    sun.shadow.camera.right = shadowBounds;
    sun.shadow.camera.top = shadowBounds;
    sun.shadow.camera.bottom = -shadowBounds;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    this.activeSunLight = sun;
    scene.add(sun);

    this.applyTimeOfDay(preset);
  }

  public applyTimeOfDay(preset: TimeOfDayPreset): void {
    this.currentPreset = preset;
    const cfg = TIME_OF_DAY_CONFIGS[preset];

    if (this.activeScene) {
      this.activeScene.background = new THREE.Color(cfg.horizonColor);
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

    if (this.activeSunLight) {
      this.activeSunLight.color.setHex(cfg.sunColor);
      this.activeSunLight.intensity = cfg.sunIntensity;
      this.activeSunLight.position.set(...cfg.sunPosition);
    }

    if (this.activeSkyDome) {
      const skyMat = this.activeSkyDome.userData.skyMaterial as THREE.ShaderMaterial | undefined;
      if (skyMat?.uniforms) {
        skyMat.uniforms.uZenith.value.setHex(cfg.zenithColor);
        skyMat.uniforms.uMid.value.setHex(cfg.midColor);
        skyMat.uniforms.uHorizon.value.setHex(cfg.horizonColor);
        skyMat.uniforms.uSunGlow.value.setHex(cfg.sunGlowColor);
        skyMat.uniforms.uSunDir.value.set(...cfg.sunPosition).normalize();
      }
      const cloudMat = this.activeSkyDome.userData.cloudMaterial as
        | THREE.MeshBasicMaterial
        | undefined;
      if (cloudMat) {
        cloudMat.color.setHex(cfg.cloudColor);
      }
    }

    if (this.renderer) {
      this.renderer.toneMappingExposure = cfg.exposure;
    }

    for (const binding of this.warmBindings) {
      this.applyWarmBinding(binding, cfg.warmGlowFactor);
    }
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

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points)) {
        return;
      }

      if (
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
        if (
          'map' in mat &&
          mat.map instanceof THREE.Texture &&
          !mat.map.userData?.__guanglvSharedTex
        ) {
          mat.map.dispose();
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
    this.outlineMaterial.dispose();
    this.gradientMap.dispose();
  }
}
