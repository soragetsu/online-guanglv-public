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
  private readonly swatchColors: THREE.Color[];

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

  /**
   * Apply Guanglv crisp daylight lighting & atmospheric distance fog to a world scene.
   */
  public applyAtmosphere(scene: THREE.Scene, options: AtmosphereOptions = {}): void {
    const skyColor = options.skyColor ?? GUANGLV_PALETTE.skyHorizon;
    const fogColor = options.fogColor ?? GUANGLV_PALETTE.fogDay;
    const fogNear = options.fogNear ?? 110;
    const fogFar = options.fogFar ?? 460;

    scene.background = new THREE.Color(skyColor);
    scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);

    if (options.useSkyDome !== false) {
      scene.add(createGradientSkyDome());
    }

    // Warm sunlit key vs cool sky-blue hemisphere fill for vibrant subtropical depth
    const hemi = new THREE.HemisphereLight(
      0xc7e8ff,
      0x6b8e78,
      options.hemiIntensity ?? 1.02
    );
    hemi.position.set(0, 140, 0);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(
      0xfff1d6,
      options.sunIntensity ?? 1.65
    );
    const [sx, sy, sz] = options.sunPosition ?? [125, 195, 105];
    sun.position.set(sx, sy, sz);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = Math.max(460, (options.shadowBounds ?? 160) * 3.2);
    const shadowBounds = options.shadowBounds ?? 160;
    sun.shadow.camera.left = -shadowBounds;
    sun.shadow.camera.right = shadowBounds;
    sun.shadow.camera.top = shadowBounds;
    sun.shadow.camera.bottom = -shadowBounds;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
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

      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat || disposedMats.has(mat)) continue;
        if ((mat as unknown as Record<string, boolean>)[SHARED_MATERIAL_TAG]) continue;
        if ('map' in mat && mat.map instanceof THREE.Texture) {
          mat.map.dispose();
        }
        mat.dispose();
        disposedMats.add(mat);
      }
    });
  }

  public dispose(): void {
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
