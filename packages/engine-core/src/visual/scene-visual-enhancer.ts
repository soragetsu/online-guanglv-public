import * as THREE from 'three';
import type { StyleUnifier } from '../style-unifier';
import { getPbrTextureSet, type PbrSurfaceKind } from './pbr-texture-sets';
import { GLOBAL_VISUAL_UNIFORMS, hasAnyMaterialShaderHook } from './shader-hooks';
import { patchStylizedPbrMaterial } from './stylized-pbr';

/**
 * Explicit opt-in/opt-out material enhancement contract attached to `mesh.userData.visualRole`.
 * Eliminates fragile geometry/color/coordinate heuristics when adding new worlds or props.
 */
export type VisualMeshRole =
  | 'skip-enhancer'
  | 'pbr-wood-boardwalk'
  | 'water-shader'
  | 'legacy-lantern-replace';

const HERO_YONGJIANG_WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSunsetFactor;
  uniform float uRiverCenterX;
  #ifdef GLV_RIVER_CLIMATE
    uniform vec3 uClimate;
  #endif
  uniform float uRiverHalfW;
  uniform vec3 uGlvSunDir;
  uniform vec3 uGlvFogColor;
  uniform vec3 uGlvFogHorizon;
  uniform vec3 uGlvFogSun;
  uniform float uGlvFogStart;
  uniform float uGlvFogFar;
  uniform float uGlvShaderLod;

  varying vec3 vWorldPos;
  varying vec3 vNormalDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float waveHeight(vec2 p, float t) {
    float h = vnoise(p * vec2(0.28, 0.16) + vec2(0.0, -t * 0.42)) * 0.58;
    h += vnoise(p * vec2(0.68, 0.48) + vec2(t * 0.28, t * 0.31)) * 0.42;
    if (uGlvShaderLod < 0.5) {
      h = h * 0.82 + vnoise(p * vec2(1.45, 1.12) + vec2(-t * 0.55, t * 0.48)) * 0.18;
    }
    return h;
  }

  void main() {
    vec3 viewVec = cameraPosition - vWorldPos;
    float viewDist = length(viewVec);
    vec3 V = viewVec / max(viewDist, 0.0001);

    float normalAmp = mix(0.42, 0.22, smoothstep(25.0, 220.0, viewDist));
    float hC;
    vec3 waveN;
    if (uGlvShaderLod > 0.5) {
      // Mobile-60 fast path: 3 noise taps instead of 9, crisp Fresnel & sunset sparkle preserved!
      hC = vnoise(vWorldPos.xz * vec2(0.32, 0.20) + vec2(0.0, -uTime * 0.44));
      float h2 = vnoise(vWorldPos.xz * vec2(0.76, 0.54) + vec2(uTime * 0.30, uTime * 0.32));
      float dX = (hC - h2) * 1.15;
      float dZ = (h2 - 0.5) * 0.95;
      waveN = normalize(vec3(dX * normalAmp, 1.0, dZ * normalAmp));
      hC = hC * 0.62 + h2 * 0.38;
    } else {
      float eps = 0.22;
      hC = waveHeight(vWorldPos.xz, uTime);
      float hX = waveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime);
      float hZ = waveHeight(vWorldPos.xz + vec2(0.0, eps), uTime);
      waveN = normalize(vec3((hC - hX) * normalAmp / eps, 1.0, (hC - hZ) * normalAmp / eps));
    }
    vec3 N = normalize(mix(vNormalDir, waveN, 0.82));

    // Distance from embankment -> translucent turquoise shallows to deep emerald river channel
    float distFromCenter = abs(vWorldPos.x - uRiverCenterX);
    float bankDist = clamp(uRiverHalfW - distFromCenter, 0.0, uRiverHalfW);
    float depthT = smoothstep(0.0, 14.0, bankDist);

    vec3 dayShallow = vec3(0.11, 0.50, 0.52);
    vec3 dayDeep    = vec3(0.02, 0.19, 0.30);
    vec3 sunShallow = vec3(0.10, 0.22, 0.30);
    vec3 sunDeep    = vec3(0.02, 0.07, 0.17);

    vec3 shallowCol = mix(dayShallow, sunShallow, uSunsetFactor);
    vec3 deepCol    = mix(dayDeep, sunDeep, uSunsetFactor);
    vec3 waterCol   = mix(shallowCol, deepCol, depthT);

    // Subtle jade depth modulation
    waterCol *= 0.86 + hC * 0.26;

    // Physically inspired Schlick Fresnel sky & sunset reflection
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 4.2);
    vec3 R = reflect(-V, N);
    float rH = clamp(R.y, 0.0, 1.0);

    vec3 reflZenith = mix(vec3(0.14, 0.44, 0.76), vec3(0.14, 0.12, 0.34), uSunsetFactor);
    vec3 reflHorizon = mix(vec3(0.68, 0.86, 0.94), vec3(0.95, 0.44, 0.20), uSunsetFactor);
    vec3 skyRefl = mix(reflHorizon, reflZenith, smoothstep(0.0, 0.45, rH));

    // Warm golden reflection column along the sun azimuth
    vec3 sunDir = normalize(uGlvSunDir);
    float sunReflAlign = max(dot(normalize(R), sunDir), 0.0);
    vec3 sunTint = mix(vec3(1.0, 0.96, 0.86), vec3(1.65, 0.78, 0.26), uSunsetFactor);
    skyRefl += sunTint * pow(sunReflAlign, 10.0) * (0.35 + 1.15 * uSunsetFactor);

    waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.74 + 0.04, 0.0, 0.82));

    // Dual-lobe GGX-style Sun Path Specular Sparkles (HDR > 1.0 drives Selective Bloom!)
    vec3 H = normalize(sunDir + V);
    float NdotH = max(dot(N, H), 0.0);
    float broadGlint = pow(NdotH, 38.0) * (0.48 + 1.15 * uSunsetFactor);
    float sharpSparkle = pow(NdotH, 240.0) * (1.9 + 3.8 * uSunsetFactor);
    vec3 sparkleCol = mix(vec3(1.0, 0.98, 0.90), vec3(1.70, 0.92, 0.40), uSunsetFactor);
    waterCol += sparkleCol * (broadGlint + sharpSparkle);

    // Subtle organic shoreline foam along stone embankments
    float foamJitter = (hC - 0.5) * 1.4;
    float foam = 1.0 - smoothstep(0.12, 1.85 + foamJitter, bankDist);
    vec3 foamCol = mix(vec3(0.90, 0.97, 0.98), vec3(0.98, 0.78, 0.62), uSunsetFactor * 0.65);
    waterCol = mix(waterCol, foamCol, foam * 0.52);

    #ifdef GLV_RIVER_CLIMATE
      // 在雾合成前压低阴雨天反射，保留桥灯沿波峰破碎的倒影。
      float night = uClimate.x;
      waterCol = mix(waterCol, vec3(.23,.35,.41), .32 * uClimate.z);
      waterCol = mix(waterCol, vec3(.013,.039,.083) + waterCol * vec3(.06,.13,.22), night);
      float bridge = min(abs(vWorldPos.z + 148.), min(abs(vWorldPos.z - 66.), abs(vWorldPos.z - 265.)));
      float lamp = pow(max(0., cos((vWorldPos.x + hC * 2.4) * .78)), 6.);
      float crest = smoothstep(.38, .68, hC);
      waterCol += vec3(1.,.54,.18) * night * exp(-bridge * .09) * lamp * (.06 + crest * .68);
      waterCol += vec3(.08,.13,.17) * uClimate.y * crest * (.95 - night * .55);
    #endif

    // World-space Aerial Perspective Fog matching Stylized PBR terrain
    float fogT = smoothstep(uGlvFogStart, uGlvFogFar, viewDist);
    vec3 viewDir = -V;
    float sunAlign = max(dot(viewDir, sunDir), 0.0);
    vec3 fogCol = mix(uGlvFogColor, uGlvFogHorizon, 0.55);
    fogCol = mix(fogCol, uGlvFogSun, pow(sunAlign, 6.0) * (0.28 + 0.45 * uSunsetFactor));
    waterCol = mix(waterCol, fogCol, clamp(fogT, 0.0, 0.90));

    gl_FragColor = vec4(waterCol, 1.0);
  }
`;

function buildUpgradedSurfaceMaterial(
  kind: PbrSurfaceKind,
  srcMat: THREE.MeshLambertMaterial
): THREE.MeshStandardMaterial {
  const srcRepX = srcMat.map?.repeat.x ?? 1;
  const srcRepY = srcMat.map?.repeat.y ?? 1;

  // Calibrate real-world PBR tiling density for each Poly Haven 1K surface
  let repX = srcRepX;
  let repY = srcRepY;
  let colorTint = srcMat.color.clone();
  let roughness = 0.85;
  let metalness = 0.02;
  let normalScale = 0.85;
  let envMapIntensity = 0.85;
  let macroVariation: 'grass' | 'asphalt' | 'granite' | 'sidewalk' | 'wood' | 'plaster' = 'granite';

  switch (kind) {
    case 'grass_meadow':
      // Grass planes are 693x1080m and 303x1080m; repeat ~1.35x finer + Macro-Variation kills tiling!
      repX = Math.max(12, srcRepX * 1.35);
      repY = Math.max(18, srcRepY * 1.35);
      colorTint.setHex(0xcbe8b4);
      roughness = 0.92;
      normalScale = 0.95;
      envMapIntensity = 0.62;
      macroVariation = 'grass';
      break;
    case 'asphalt':
      repX = srcRepX * 0.85;
      repY = srcRepY * 0.85;
      // Rich dark charcoal urban asphalt so crosswalks, double-yellow lines & clearcoat cars pop!
      colorTint.setHex(0x6e7886);
      roughness = 0.76;
      metalness = 0.05;
      normalScale = 0.95;
      envMapIntensity = 0.95;
      macroVariation = 'asphalt';
      break;
    case 'granite_plaza':
      repX = srcRepX * 0.72;
      repY = srcRepY * 0.72;
      // Warm ceremonial ivory-sandstone Guanglv Plaza tint
      colorTint.multiply(new THREE.Color(0xfff1d8));
      roughness = 0.62;
      metalness = 0.05;
      normalScale = 0.68;
      envMapIntensity = 1.02;
      macroVariation = 'granite';
      break;
    case 'sidewalk_tile':
      repX = srcRepX * 0.82;
      repY = srcRepY * 0.82;
      colorTint.setHex(0xe8ecef);
      roughness = 0.72;
      metalness = 0.04;
      normalScale = 0.75;
      envMapIntensity = 0.9;
      macroVariation = 'sidewalk';
      break;
    case 'wood_planks':
      colorTint.setHex(0xd4a882);
      roughness = 0.74;
      metalness = 0.03;
      normalScale = 0.88;
      envMapIntensity = 0.88;
      macroVariation = 'wood';
      break;
    case 'plaster_qilou':
      roughness = 0.86;
      normalScale = 0.55;
      envMapIntensity = 0.78;
      macroVariation = 'plaster';
      break;
  }

  const pbrSet = getPbrTextureSet(kind, repX, repY);
  const mat = new THREE.MeshStandardMaterial({
    color: colorTint,
    map: pbrSet.map,
    normalMap: pbrSet.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: pbrSet.armMap,
    roughness,
    metalness,
    envMapIntensity,
  });

  patchStylizedPbrMaterial(mat, {
    hueShiftStrength: 0.28,
    heightFog: true,
    macroVariation,
  });

  return mat;
}

/**
 * Post-Mount Generic Visual Enhancement Pass (World-Agnostic Contract):
 * 1. Respects explicit `obj.userData.visualRole` ('skip-enhancer' | 'pbr-wood-boardwalk' | 'legacy-lantern-replace')
 * 2. Upgrades tagged MeshLambertMaterial grounds (grass, asphalt, granite, sidewalk) to CC0 1K PBR
 *    + Normal + Roughness + Macro-Variation Anti-Tiling Shader
 * 3. Upgrades River ShaderMaterial (with uRiverCenterX/uRiverHalfW uniforms) to Hero Sunset Fresnel Water Shader
 * 4. Ensures consistent Height Fog + CSM Cascaded Shadow binding across every mesh in the scene!
 *
 * World-specific architecture (e.g. Lingnan Qilou details, 3D plaques, decals) now mounts cleanly
 * inside its owning world module (`worlds/world-hub-port`) to prevent cross-world leakage or double geometry.
 */
export function enhanceMountedWorld(
  scene: THREE.Scene,
  styleUnifier: StyleUnifier,
  _worldId?: string
): void {
  const upgradedLambertCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const replacedMaterials = new Set<THREE.Material>();
  let woodBoardwalkMat: THREE.MeshStandardMaterial | null = null;

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;

    const visualRole = obj.userData?.visualRole as VisualMeshRole | undefined;
    if (visualRole === 'skip-enhancer') return;
    if (visualRole === 'legacy-lantern-replace') {
      obj.visible = false;
      return;
    }

    const mat = obj.material;
    if (Array.isArray(mat)) return;

    // 1. Upgrade River Water ShaderMaterial IN PLACE (preserves uTime/uSunsetFactor bindings!)
    if (
      mat instanceof THREE.ShaderMaterial &&
      mat.uniforms?.uRiverCenterX &&
      mat.uniforms?.uRiverHalfW
    ) {
      mat.uniforms.uGlvSunDir = GLOBAL_VISUAL_UNIFORMS.uSunDir;
      mat.uniforms.uGlvFogColor = GLOBAL_VISUAL_UNIFORMS.uFogColor;
      mat.uniforms.uGlvFogHorizon = GLOBAL_VISUAL_UNIFORMS.uFogHorizonColor;
      mat.uniforms.uGlvFogSun = GLOBAL_VISUAL_UNIFORMS.uFogSunColor;
      mat.uniforms.uGlvFogStart = GLOBAL_VISUAL_UNIFORMS.uFogStart;
      mat.uniforms.uGlvFogFar = GLOBAL_VISUAL_UNIFORMS.uFogFar;
      mat.uniforms.uGlvShaderLod = GLOBAL_VISUAL_UNIFORMS.uShaderLod;
      if (mat.uniforms.uClimate) mat.defines.GLV_RIVER_CLIMATE = 1;
      mat.fragmentShader = HERO_YONGJIANG_WATER_FRAG;
      mat.needsUpdate = true;
      return;
    }

    // 2. Upgrade MeshLambertMaterial ground/plaza/asphalt/sidewalk to CC0 Poly Haven 1K PBR + Macro-Variation!
    if (mat instanceof THREE.MeshLambertMaterial) {
      const surfaceKind = mat.map?.userData?.__pbrSurfaceKind as PbrSurfaceKind | undefined;
      if (surfaceKind && surfaceKind !== ('water' as string)) {
        let pbr = upgradedLambertCache.get(mat);
        if (!pbr) {
          pbr = buildUpgradedSurfaceMaterial(surfaceKind, mat);
          upgradedLambertCache.set(mat, pbr);
        }
        replacedMaterials.add(mat);
        obj.material = pbr;
        obj.receiveShadow = true;
        return;
      }
    }

    // 3. Upgrade tagged timber boardwalk / piers to crisp wood-plank PBR + optional world shoreline wetness!
    if (
      visualRole === 'pbr-wood-boardwalk' ||
      (mat instanceof THREE.MeshStandardMaterial &&
        !mat.map &&
        mat.color.getHex() === 0x7c4a26 &&
        obj.receiveShadow)
    ) {
      if (!woodBoardwalkMat) {
        woodBoardwalkMat = new THREE.MeshStandardMaterial({
          color: 0x945b32,
          roughness: 0.68,
          metalness: 0.04,
          envMapIntensity: 0.95,
        });
        patchStylizedPbrMaterial(woodBoardwalkMat, {
          hueShiftStrength: 0.26,
          heightFog: true,
          macroVariation: 'wood',
        });
      }
      replacedMaterials.add(mat);
      obj.material = woodBoardwalkMat;
      obj.receiveShadow = true;
      return;
    }

    // 4. Warm-tint batched Kenney CC0 background buildings for regional harmony
    if (obj.parent?.name === 'batched-cc0-buildings' && mat instanceof THREE.MeshStandardMaterial) {
      mat.roughness = Math.max(0.68, mat.roughness);
      mat.envMapIntensity = 0.88;
    }

    // 5. Ensure any unpatched MeshStandardMaterial / MeshPhysicalMaterial receives Height Fog
    if (
      (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) &&
      !hasAnyMaterialShaderHook(mat)
    ) {
      patchStylizedPbrMaterial(mat, { hueShiftStrength: 0.2, heightFog: true });
    }
  });

  // Dispose replaced legacy procedural materials & their non-shared CanvasTextures immediately (0 GPU leaks!)
  const stillReferenced = new Set<THREE.Material>();
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) stillReferenced.add(m);
      }
    }
  });
  for (const oldMat of replacedMaterials) {
    if (stillReferenced.has(oldMat)) continue;
    if ((oldMat as unknown as Record<string, boolean>).__guanglvSharedMat) continue;
    const std = oldMat as THREE.MeshLambertMaterial;
    if (std.map instanceof THREE.Texture && !std.map.userData?.__guanglvSharedTex) {
      std.map.dispose();
    }
    oldMat.dispose();
  }

  // 6. Bind every material in the mounted world scene to CSM Cascaded Shadows (<= 2.5 cm/px!)
  styleUnifier.bindSceneToCsm(scene);
}
