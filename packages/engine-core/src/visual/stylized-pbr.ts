import * as THREE from 'three';
import { attachMaterialShaderHook, GLOBAL_VISUAL_UNIFORMS } from './shader-hooks';

export interface StylizedPbrPatchOptions {
  /** Subtle cool-shadow / warm-sunlight hue shift strength (0..1). Default 0.32 */
  hueShiftStrength?: number;
  /** World-space atmospheric height fog & aerial perspective. Default true */
  heightFog?: boolean;
  /** Anti-tiling world-space Macro-Variation noise breakup for large terrain/plaza/asphalt. */
  macroVariation?: 'none' | 'grass' | 'asphalt' | 'granite' | 'sidewalk' | 'wood' | 'plaster';
  /** Micro-breeze vertex sway for palms, banyan canopies, and foliage. */
  windSway?: {
    amplitude: number;
    frequency?: number;
    baseHeight?: number;
  };
}

const NOISE_GLSL = /* glsl */ `
float glvHash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float glvVNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(glvHash21(i), glvHash21(i + vec2(1.0, 0.0)), u.x),
    mix(glvHash21(i + vec2(0.0, 1.0)), glvHash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
`;

/**
 * Patches any MeshStandardMaterial / MeshPhysicalMaterial with:
 * 1. Guanglv Qinglv Stylized Hue-Shifted PBR (cool teal-blue ambient shadow shift + warm sun lift + soft rim)
 * 2. Custom World-Space Height Fog & Aerial Perspective (near warm -> far cool karst depth)
 * 3. Optional Macro-Variation Anti-Tiling Shader (world-space dual-octave breakup + Yongjiang shoreline wetness)
 * 4. Optional Subtropical Wind Sway Vertex Shader (for palms, banyan crowns, bougainvillea)
 */
export function patchStylizedPbrMaterial(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  options: StylizedPbrPatchOptions = {}
): void {
  const {
    hueShiftStrength = 0.30,
    heightFog = true,
    macroVariation = 'none',
    windSway,
  } = options;

  const hookId = [
    'stypbr',
    heightFog ? 'hf' : 'nf',
    `mv_${macroVariation}`,
    windSway ? 'wind' : 'nowind',
  ].join('_');

  attachMaterialShaderHook(material, hookId, (shader) => {
    // Bind shared live uniforms
    shader.uniforms.uGlvTime = GLOBAL_VISUAL_UNIFORMS.uTime;
    shader.uniforms.uGlvFogColor = GLOBAL_VISUAL_UNIFORMS.uFogColor;
    shader.uniforms.uGlvFogHorizon = GLOBAL_VISUAL_UNIFORMS.uFogHorizonColor;
    shader.uniforms.uGlvFogSun = GLOBAL_VISUAL_UNIFORMS.uFogSunColor;
    shader.uniforms.uGlvFogStart = GLOBAL_VISUAL_UNIFORMS.uFogStart;
    shader.uniforms.uGlvFogFar = GLOBAL_VISUAL_UNIFORMS.uFogFar;
    shader.uniforms.uGlvFogHeightFalloff = GLOBAL_VISUAL_UNIFORMS.uFogHeightFalloff;
    shader.uniforms.uGlvFogBaseHeight = GLOBAL_VISUAL_UNIFORMS.uFogBaseHeight;
    shader.uniforms.uGlvFogHeightDensity = GLOBAL_VISUAL_UNIFORMS.uFogHeightDensity;
    shader.uniforms.uGlvSunDir = GLOBAL_VISUAL_UNIFORMS.uSunDir;
    shader.uniforms.uGlvShadowTint = GLOBAL_VISUAL_UNIFORMS.uShadowTint;
    shader.uniforms.uGlvWarmLift = GLOBAL_VISUAL_UNIFORMS.uWarmLift;
    shader.uniforms.uGlvSunsetFactor = GLOBAL_VISUAL_UNIFORMS.uSunsetFactor;
    shader.uniforms.uGlvWindStrength = GLOBAL_VISUAL_UNIFORMS.uWindStrength;
    shader.uniforms.uGlvWetness = GLOBAL_VISUAL_UNIFORMS.uWetness;
    shader.uniforms.uGlvWetShoreGrassX = GLOBAL_VISUAL_UNIFORMS.uWetShoreGrassX;
    shader.uniforms.uGlvWetShoreWoodX = GLOBAL_VISUAL_UNIFORMS.uWetShoreWoodX;
    shader.uniforms.uGlvShaderLod = GLOBAL_VISUAL_UNIFORMS.uShaderLod;
    shader.uniforms.uGlvDirectColorBoost = GLOBAL_VISUAL_UNIFORMS.uDirectColorBoost;
    shader.uniforms.uGlvHueShift = { value: hueShiftStrength };

    // --- VERTEX SHADER ---
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      /* glsl */ `
      #include <common>
      varying vec3 vGlvWorldPos;
      varying vec3 vGlvWorldNormal;
      ${windSway ? 'uniform float uGlvTime;\nuniform float uGlvWindStrength;' : ''}
      `
    );

    if (windSway) {
      const amp = windSway.amplitude.toFixed(4);
      const freq = (windSway.frequency ?? 1.65).toFixed(4);
      const baseH = (windSway.baseHeight ?? 0.5).toFixed(4);
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        {
          vec4 glvPreW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            glvPreW = instanceMatrix * glvPreW;
          #endif
          glvPreW = modelMatrix * glvPreW;
          float swayMask = clamp((transformed.y - ${baseH}) * 0.35, 0.0, 1.35);
          float phase = glvPreW.x * 0.17 + glvPreW.z * 0.13 + uGlvTime * ${freq};
          float gust = sin(phase) + 0.45 * cos(phase * 1.9 + 1.1);
          transformed.x += gust * ${amp} * swayMask * uGlvWindStrength;
          transformed.z += cos(phase * 0.85) * ${amp} * 0.65 * swayMask * uGlvWindStrength;
        }
        `
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `
      #include <project_vertex>
      {
        vec4 glvWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          glvWp = instanceMatrix * glvWp;
        #endif
        glvWp = modelMatrix * glvWp;
        vGlvWorldPos = glvWp.xyz;

        mat3 glvNormMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          glvNormMat = glvNormMat * mat3(instanceMatrix);
        #endif
        vGlvWorldNormal = normalize(glvNormMat * objectNormal);
      }
      `
    );

    // --- FRAGMENT SHADER ---
    const needsNoise = macroVariation !== 'none';
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      /* glsl */ `
      #include <common>
      varying vec3 vGlvWorldPos;
      varying vec3 vGlvWorldNormal;
      uniform vec3 uGlvFogColor;
      uniform vec3 uGlvFogHorizon;
      uniform vec3 uGlvFogSun;
      uniform float uGlvFogStart;
      uniform float uGlvFogFar;
      uniform float uGlvFogHeightFalloff;
      uniform float uGlvFogBaseHeight;
      uniform float uGlvFogHeightDensity;
      uniform vec3 uGlvSunDir;
      uniform vec3 uGlvShadowTint;
      uniform vec3 uGlvWarmLift;
      uniform float uGlvSunsetFactor;
      uniform float uGlvWetness;
      uniform float uGlvHueShift;
      uniform vec2 uGlvWetShoreGrassX;
      uniform float uGlvWetShoreWoodX;
      uniform float uGlvShaderLod;
      uniform float uGlvDirectColorBoost;
      ${needsNoise ? NOISE_GLSL : ''}
      `
    );

    // Macro-Variation Anti-Tiling + Shoreline Wetness
    if (macroVariation !== 'none') {
      let macroColorCode = '';
      let macroRoughCode = '';

      if (macroVariation === 'grass') {
        macroColorCode = /* glsl */ `
          // Adaptive lawn mottling: 1-octave on mobile-60, 3-octave on desktop (kills checkerboard!)
          float mv1 = glvVNoise(vGlvWorldPos.xz * 0.028);
          float macro = mv1;
          if (uGlvShaderLod < 0.5) {
            float mv2 = glvVNoise(vGlvWorldPos.xz * 0.095 + vec2(17.3, -9.1));
            float mv3 = glvVNoise(vGlvWorldPos.xz * 0.31 + vec2(-5.4, 21.7));
            macro = mv1 * 0.52 + mv2 * 0.33 + mv3 * 0.15;
          }
          vec3 lushWarm = vec3(0.42, 0.64, 0.25);
          vec3 lushDeep = vec3(0.18, 0.42, 0.22);
          vec3 meadowTint = mix(lushDeep, lushWarm, smoothstep(0.22, 0.78, macro));
          diffuseColor.rgb = mix(diffuseColor.rgb * 1.05, diffuseColor.rgb * meadowTint * 1.95, 0.58);
          float bankDist = min(abs(vGlvWorldPos.x - uGlvWetShoreGrassX.x), abs(vGlvWorldPos.x - uGlvWetShoreGrassX.y));
          float wetBank = 1.0 - smoothstep(0.0, 9.5, bankDist);
          diffuseColor.rgb *= mix(1.0, 0.74, wetBank);
        `;
        macroRoughCode = /* glsl */ `
          if (uGlvShaderLod < 0.5) {
            float mvR = glvVNoise(vGlvWorldPos.xz * 0.065);
            roughnessFactor = clamp(roughnessFactor * (0.86 + mvR * 0.28), 0.58, 0.96);
          }
          float bankDistR = min(abs(vGlvWorldPos.x - uGlvWetShoreGrassX.x), abs(vGlvWorldPos.x - uGlvWetShoreGrassX.y));
          float wetBankR = 1.0 - smoothstep(0.0, 8.0, bankDistR);
          roughnessFactor = mix(roughnessFactor, 0.34, wetBankR * 0.65);
        `;
      } else if (macroVariation === 'asphalt') {
        macroColorCode = /* glsl */ `
          float mv1 = glvVNoise(vGlvWorldPos.xz * 0.045);
          float mv2 = uGlvShaderLod < 0.5 ? glvVNoise(vGlvWorldPos.xz * 0.18 + vec2(4.2, 8.7)) : 0.5;
          diffuseColor.rgb = diffuseColor.rgb * (0.86 + mv1 * 0.22 + mv2 * 0.09) + vec3(0.035, 0.04, 0.048);
        `;
        macroRoughCode = /* glsl */ `
          if (uGlvShaderLod < 0.5) {
            float mvR = glvVNoise(vGlvWorldPos.xz * 0.055 + vec2(11.1, 3.3));
            float tireTrack = 0.5 + 0.5 * sin(vGlvWorldPos.x * 0.9) * sin(vGlvWorldPos.z * 0.9);
            roughnessFactor = clamp(roughnessFactor * (0.72 + mvR * 0.34) - tireTrack * 0.08, 0.38, 0.88);
          }
        `;
      } else if (macroVariation === 'granite' || macroVariation === 'sidewalk') {
        const scale = macroVariation === 'granite' ? '0.038' : '0.062';
        macroColorCode = /* glsl */ `
          float mv1 = glvVNoise(vGlvWorldPos.xz * ${scale});
          float macro = uGlvShaderLod < 0.5
            ? mv1 * 0.68 + glvVNoise(vGlvWorldPos.xz * 0.22 + vec2(9.1, -6.3)) * 0.32
            : mv1;
          vec3 warmStone = vec3(1.04, 1.01, 0.95);
          vec3 coolStone = vec3(0.91, 0.93, 0.95);
          diffuseColor.rgb *= mix(coolStone, warmStone, macro) * (0.91 + macro * 0.15);
        `;
        macroRoughCode = /* glsl */ `
          if (uGlvShaderLod < 0.5) {
            float mvR = glvVNoise(vGlvWorldPos.xz * 0.09);
            roughnessFactor = clamp(roughnessFactor * (0.74 + mvR * 0.32), 0.34, 0.86);
          }
        `;
      } else if (macroVariation === 'wood') {
        macroColorCode = /* glsl */ `
          float mv1 = glvVNoise(vGlvWorldPos.xz * 0.12);
          float mv2 = glvVNoise(vGlvWorldPos.xz * 0.42 + vec2(2.3, 14.5));
          // Crisp world-space timber boardwalk plank seams & warm woodgrain variation
          float plankIdx = floor(vGlvWorldPos.z * 2.2);
          float plankSeam = smoothstep(0.03, 0.10, fract(vGlvWorldPos.z * 2.2)) * smoothstep(0.03, 0.10, 1.0 - fract(vGlvWorldPos.z * 2.2));
          float plankTone = 0.84 + 0.28 * glvHash21(vec2(plankIdx, floor(vGlvWorldPos.x * 0.25)));
          float woodGrain = 0.93 + 0.14 * glvVNoise(vec2(vGlvWorldPos.x * 3.8, vGlvWorldPos.z * 0.6));
          float horizMask = smoothstep(0.6, 0.9, abs(vGlvWorldNormal.y));
          diffuseColor.rgb *= mix(0.88 + mv1 * 0.18, plankTone * woodGrain * mix(0.68, 1.0, plankSeam), horizMask);
          // World-declared shoreline moisture darkening near boardwalk waterfront (disabled when >= 1e5)
          float edgeWet = 1.0 - smoothstep(0.0, 6.5, abs(vGlvWorldPos.x - uGlvWetShoreWoodX));
          diffuseColor.rgb *= mix(1.0, 0.78, edgeWet * horizMask);
        `;
        macroRoughCode = /* glsl */ `
          float mvR = glvVNoise(vGlvWorldPos.xz * 0.16);
          float edgeWetR = 1.0 - smoothstep(0.0, 6.5, abs(vGlvWorldPos.x - uGlvWetShoreWoodX));
          float horizMaskR = smoothstep(0.6, 0.9, abs(vGlvWorldNormal.y));
          roughnessFactor = mix(clamp(roughnessFactor * (0.76 + mvR * 0.28), 0.36, 0.86), 0.22, edgeWetR * horizMaskR * 0.72);
        `;
      } else if (macroVariation === 'plaster') {
        macroColorCode = /* glsl */ `
          float mv1 = glvVNoise(vGlvWorldPos.zy * 0.18 + vGlvWorldPos.xy * 0.12);
          float dampBase = 1.0 - smoothstep(0.0, 2.2, vGlvWorldPos.y);
          diffuseColor.rgb *= (0.91 + mv1 * 0.14) * mix(1.0, 0.86, dampBase);
        `;
        macroRoughCode = /* glsl */ `
          roughnessFactor = clamp(roughnessFactor * 0.95, 0.65, 0.95);
        `;
      }

      if (macroColorCode) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          /* glsl */ `
          #include <map_fragment>
          {
            ${macroColorCode}
            if (uGlvWetness > 0.01) {
              float glvHorizWet = smoothstep(0.55, 0.92, vGlvWorldNormal.y);
              float glvWetMask = uGlvWetness * glvHorizWet;
              diffuseColor.rgb *= mix(1.0, 0.72, glvWetMask);
            }
          }
          `
        );
      }
      if (macroRoughCode) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
          #include <roughnessmap_fragment>
          {
            ${macroRoughCode}
            if (uGlvWetness > 0.01) {
              float glvHorizWetR = smoothstep(0.55, 0.92, vGlvWorldNormal.y);
              float glvPuddleBand = uGlvShaderLod < 0.5
                ? smoothstep(0.32, 0.74, glvVNoise(vGlvWorldPos.xz * 0.085))
                : 0.65;
              float glvWetR = uGlvWetness * glvHorizWetR * (0.55 + 0.45 * glvPuddleBand);
              roughnessFactor = mix(roughnessFactor, 0.14, clamp(glvWetR * 0.88, 0.0, 0.9));
            }
          }
          `
        );
      }
    } else {
      // Non-macro horizontal roofs/curbs/vehicles also pick up subtle rain sheen when soaked
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        if (uGlvWetness > 0.01) {
          float glvTopWet = smoothstep(0.58, 0.94, vGlvWorldNormal.y) * uGlvWetness;
          roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.24), glvTopWet * 0.62);
        }
        `
      );
    }

    // Stylized Hue Shifting (cool blue-teal shadows + warm sunlit golden lift)
    if (hueShiftStrength > 0.001) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        /* glsl */ `
        #include <lights_fragment_end>
        {
          vec3 glvWN = normalize(vGlvWorldNormal);
          float sunDot = dot(glvWN, normalize(uGlvSunDir));
          // Cool shadow hue shift in indirect/shadowed areas
          float shadowMask = smoothstep(0.25, -0.35, sunDot);
          reflectedLight.indirectDiffuse = mix(
            reflectedLight.indirectDiffuse,
            reflectedLight.indirectDiffuse * mix(vec3(1.0), uGlvShadowTint * 1.48, uGlvHueShift),
            shadowMask * 0.62
          );
          // Warm golden sunlit lift on sun-facing slopes
          float sunLift = smoothstep(0.15, 0.88, sunDot);
          reflectedLight.directDiffuse *= mix(vec3(1.0), uGlvWarmLift, sunLift * uGlvHueShift * 0.45);
          // Match Qinglv vivid saturation when bypassing composer HueSaturationEffect on mobile-60
          if (uGlvDirectColorBoost > 0.001) {
            vec3 litCol = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
            float luma = dot(litCol, vec3(0.2126, 0.7152, 0.0722));
            reflectedLight.directDiffuse = mix(vec3(luma), reflectedLight.directDiffuse, 1.0 + uGlvDirectColorBoost);
            reflectedLight.indirectDiffuse = mix(vec3(luma), reflectedLight.indirectDiffuse, 1.0 + uGlvDirectColorBoost * 0.75);
          }
        }
        `
      );
    }

    // Custom World-Space Height Fog + Aerial Perspective (replaces flat linear fog!)
    if (heightFog) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        /* glsl */ `
        #ifdef USE_FOG
        {
          vec3 viewVec = vGlvWorldPos - cameraPosition;
          float dist = length(viewVec);
          vec3 viewDir = viewVec / max(dist, 0.0001);

          // Distance aerial perspective ramp
          float distT = smoothstep(uGlvFogStart, uGlvFogFar, dist);
          distT = pow(distT, 1.12);

          // Exponential ground-hugging valley mist (stronger near river & karst foothills)
          float hAboveBase = max(0.0, vGlvWorldPos.y - uGlvFogBaseHeight);
          float heightFactor = exp(-hAboveBase * uGlvFogHeightFalloff);
          float valleyMist = (1.0 - exp(-max(0.0, dist - uGlvFogStart * 0.55) * 0.0022)) * heightFactor * uGlvFogHeightDensity;

          float finalFog = clamp(max(distT, valleyMist), 0.0, 0.92);

          // Mie forward sun scattering in horizon haze for vivid golden/sunset depth
          float sunAlign = max(dot(viewDir, normalize(uGlvSunDir)), 0.0);
          vec3 aerialColor = mix(uGlvFogColor, uGlvFogHorizon, clamp(heightFactor * 0.65, 0.0, 1.0));
          aerialColor = mix(aerialColor, uGlvFogSun, pow(sunAlign, 6.0) * (0.28 + 0.45 * uGlvSunsetFactor));

          gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialColor, finalFog);
        }
        #endif
        `
      );
    }
  });
}

/**
 * Classifies a hex color into realistic architectural/stylized PBR roughness & metalness defaults
 * so replacing MeshToonMaterial with stylized PBR immediately differentiates matte plaster,
 * polished metal, dark asphalt, glossy ceramics, and organic foliage!
 */
export function inferStylizedPbrProps(hex: number): {
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  clearcoat?: number;
} {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);

  // Dark cool-slate steel / dark architectural metal (e.g. 0x1b2836, 0x223040)
  if (hsl.l < 0.24 && hsl.s < 0.35) {
    return { roughness: 0.42, metalness: 0.48, envMapIntensity: 1.15 };
  }
  // Vivid gold / brass accents (brandGold 0xf59e0b, yellow trim)
  if (hsl.h > 0.08 && hsl.h < 0.16 && hsl.s > 0.65 && hsl.l > 0.42) {
    return { roughness: 0.30, metalness: 0.62, envMapIntensity: 1.35 };
  }
  // Qinglv glazed roof tiles / deep teal (e.g. 0x284e57, 0x0d9488)
  if (hsl.h > 0.44 && hsl.h < 0.56 && hsl.s > 0.25 && hsl.l < 0.46) {
    return { roughness: 0.36, metalness: 0.12, envMapIntensity: 1.15 };
  }
  // Foliage / Karst greens
  if (hsl.h >= 0.24 && hsl.h <= 0.48 && hsl.s > 0.22) {
    return { roughness: 0.78, metalness: 0.02, envMapIntensity: 0.75 };
  }
  // Warm wood / brown timber (0x7c4a26, 0x7c5439, 0x9a6439)
  if (hsl.h >= 0.04 && hsl.h <= 0.12 && hsl.l < 0.45) {
    return { roughness: 0.72, metalness: 0.04, envMapIntensity: 0.78 };
  }
  // Warm cream / ochre plaster / ivory stone / concrete curb
  if (hsl.l > 0.72 && hsl.s < 0.45) {
    return { roughness: 0.76, metalness: 0.03, envMapIntensity: 0.82 };
  }
  // Vivid magenta bougainvillea / red awnings
  if (hsl.h > 0.85 || hsl.h < 0.05) {
    return { roughness: 0.62, metalness: 0.04, envMapIntensity: 0.85 };
  }
  return { roughness: 0.64, metalness: 0.08, envMapIntensity: 0.92 };
}
