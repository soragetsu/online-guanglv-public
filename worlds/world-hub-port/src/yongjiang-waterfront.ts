import { walkZ } from './circulation';
import * as THREE from 'three';
import {
  GUANGLV_PALETTE,
  GeometryBatcher,
  type PhysicsWorld,
  type SpatialRegistry,
  type StyleUnifier,
} from '@guanglv/engine-core';

export interface AnimatedRiverBoat {
  obj: THREE.Object3D;
  wakeMesh: THREE.Mesh;
  x: number;
  zMin: number;
  zMax: number;
  dir: number;
  speed: number;
  phase: number;
  yaw: number;
}

export interface WaterfrontBuildResult {
  waterUniforms: {
    uTime: { value: number };
    uSunsetFactor: { value: number };
    uClimate: { value: THREE.Vector3 };
  };
  boats: AnimatedRiverBoat[];
  update: (dt: number, elapsed: number, sunsetFactor: number, night: number, rain: number, cloud: number) => void;
}

/**
 * Creates a stylized Qinglv (青绿山水) GLSL water shader for the Yongjiang River:
 * - World-space dual-layer traveling ripples (zero UV stretching!)
 * - Depth color gradient from translucent shallow turquoise near banks to deep emerald center
 * - Animated soft shoreline foam along both embankments
 * - Fresnel sky reflection + warm golden sun shimmer synced with time-of-day
 */
function createYongjiangWaterMaterial(
  riverCenterX: number,
  riverHalfWidth: number
): {
  material: THREE.ShaderMaterial;
  uniforms: WaterfrontBuildResult['waterUniforms'];
} {
  const uniforms = {
    uTime: { value: 0 },
    uSunsetFactor: { value: 0.15 },
    uClimate: { value: new THREE.Vector3() },
    uRiverCenterX: { value: riverCenterX },
    uRiverHalfW: { value: riverHalfWidth },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 0.32 + wp.z * 0.14 + uTime * 1.45) * 0.045;
        float w2 = cos(wp.x * 0.21 - wp.z * 0.28 + uTime * 1.15) * 0.035;
        wp.y += w1 + w2;
        vWorldPos = wp.xyz;
        float dx = cos(wp.x * 0.32 + wp.z * 0.14 + uTime * 1.45) * 0.045 * 0.32
                 - sin(wp.x * 0.21 - wp.z * 0.28 + uTime * 1.15) * 0.035 * 0.21;
        float dz = cos(wp.x * 0.32 + wp.z * 0.14 + uTime * 1.45) * 0.045 * 0.14
                 + sin(wp.x * 0.21 - wp.z * 0.28 + uTime * 1.15) * 0.035 * 0.28;
        vNormalDir = normalize(vec3(-dx * 2.2, 1.0, -dz * 2.2));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunsetFactor;
      uniform vec3 uClimate;
      uniform float uRiverCenterX;
      uniform float uRiverHalfW;
      varying vec3 vWorldPos;
      varying vec3 vNormalDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Organic flowing river current (stretched slightly across X, drifting smoothly along Z)
        vec2 uv1 = vec2(vWorldPos.x * 0.16, vWorldPos.z * 0.08 - uTime * 0.24);
        vec2 uv2 = vec2(vWorldPos.x * 0.29 + 3.7, vWorldPos.z * 0.14 + uTime * 0.16);
        float n1 = vnoise(uv1);
        float n2 = vnoise(uv2 + vec2(n1 * 1.4, -n1 * 0.8));
        float fbm = n1 * 0.55 + n2 * 0.45;
        vec3 N = normalize(vNormalDir + vec3((n1 - 0.5) * 0.12, 0.0, (n2 - 0.5) * 0.12));

        // Bank-to-center depth factor (0 at shore -> 1 at deep river channel)
        float distFromCenter = abs(vWorldPos.x - uRiverCenterX);
        float bankDist = clamp(uRiverHalfW - distFromCenter, 0.0, uRiverHalfW);
        float depthT = smoothstep(0.0, 16.0, bankDist);

        // Rich Guangxi Qinglv emerald-jade palette (day -> sunset warm transition)
        vec3 dayShallow = vec3(0.22, 0.72, 0.70);
        vec3 dayDeep    = vec3(0.05, 0.41, 0.50);
        vec3 sunShallow = vec3(0.32, 0.54, 0.56);
        vec3 sunDeep    = vec3(0.09, 0.28, 0.41);

        vec3 shallowCol = mix(dayShallow, sunShallow, uSunsetFactor);
        vec3 deepCol    = mix(dayDeep, sunDeep, uSunsetFactor);
        vec3 waterCol   = mix(shallowCol, deepCol, depthT);

        // Subtle organic jade depth variation (no polka dots!)
        waterCol *= 0.92 + fbm * 0.16;

        // Fresnel sky & sunset sheen
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 skyDay = vec3(0.56, 0.85, 0.97);
        vec3 skySun = vec3(0.96, 0.64, 0.42);
        vec3 skyRefl = mix(skyDay, skySun, uSunsetFactor);
        waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.58 + 0.08, 0.0, 0.68));

        // Fine organic water-surface caustic/ripple ribbons
        float rippleLine = smoothstep(0.66, 0.82, vnoise(vec2(vWorldPos.x * 0.35 + n2 * 1.2, vWorldPos.z * 0.55 - uTime * 0.45)));
        vec3 glintCol = mix(vec3(0.86, 0.98, 1.0), vec3(1.0, 0.85, 0.58), uSunsetFactor);
        waterCol += glintCol * rippleLine * (0.14 + 0.12 * fresnel);

        // Soft sun specular sparkle
        vec3 sunDir = normalize(mix(vec3(0.45, 0.72, 0.42), vec3(-0.78, 0.25, 0.32), uSunsetFactor));
        vec3 H = normalize(sunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 56.0);
        waterCol += glintCol * spec * 0.42;

        // Organic meandering shoreline foam along both embankments
        float foamEdge = (n2 - 0.5) * 1.1;
        float foam = 1.0 - smoothstep(0.15, 2.1 + foamEdge, bankDist);
        waterCol = mix(waterCol, vec3(0.93, 0.99, 0.99), foam * 0.55);

        // 雨幕压低天光，晚间只保留桥灯在水波上的断续暖色倒影。
        float night = uClimate.x;
        float rain = uClimate.y;
        waterCol = mix(waterCol, vec3(0.32, 0.46, 0.51), uClimate.z * 0.34);
        waterCol *= mix(vec3(1.0), vec3(0.13, 0.21, 0.33), night);
        float bridge = min(abs(vWorldPos.z + 148.), min(abs(vWorldPos.z - 66.), abs(vWorldPos.z - 265.)));
        float lamp = pow(max(0., cos((vWorldPos.x + n2 * 1.6) * 0.78)), 6.);
        waterCol += vec3(1., .58, .23) * night * exp(-bridge * .092) * lamp * (.08 + rippleLine * .64);
        waterCol += vec3(.12,.18,.2) * rain * smoothstep(.68,.93,n2) * (.8 - night * .48);
        gl_FragColor = vec4(waterCol, 1.0);
      }
    `,
  });

  return { material, uniforms };
}

/**
 * Builds a recognizable Low-Poly Guangxi Yongjiang Double-Deck Tourist Cruise Boat
 * (pointed hull bow, Qinglv waterline stripe, lower panoramic glass cabin, upper viewing deck
 * with white railings, pilothouse, shaded canopy & stern foam wake!).
 */
function buildYongjiangCruiseBoat(
  styleUnifier: StyleUnifier,
  accentHex: number
): { root: THREE.Group; wakeMesh: THREE.Mesh } {
  const root = new THREE.Group();
  root.name = 'yongjiang-double-deck-cruise';

  const hullMat = styleUnifier.getToonMaterial(0xf5f2ea);
  const waterlineMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);
  const deckWoodMat = styleUnifier.getToonMaterial(0x9a6439);
  const accentMat = styleUnifier.getToonMaterial(accentHex);
  const cabinGlassMat = new THREE.MeshStandardMaterial({
    color: 0x164252,
    roughness: 0.14,
    metalness: 0.52,
    envMapIntensity: 1.5,
    emissive: new THREE.Color(0x1f6a7a),
    emissiveIntensity: 0.28,
  });
  const railMat = styleUnifier.getToonMaterial(0xffffff);
  const goldMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);

  const b = new GeometryBatcher();

  // 1. Main hull midbody (local -Z is forward bow!)
  b.addBox(3.8, 1.05, 8.6, hullMat, [0, 0.52, 0.4], { castShadow: true });
  b.addBox(3.92, 0.28, 8.7, waterlineMat, [0, 0.2, 0.4]);

  // Sculpted pointed bow prism (4-sided tapered cone rotated forward along -Z)
  const bowGeo = new THREE.ConeGeometry(2.65, 3.6, 4);
  bowGeo.rotateY(Math.PI / 4);
  bowGeo.rotateX(-Math.PI / 2);
  bowGeo.scale(1.0, 0.28, 1.0);
  b.add(bowGeo, hullMat, { position: [0, 0.52, -5.68] }, { cast: true, receive: true });
  bowGeo.dispose();

  const bowStripeGeo = new THREE.ConeGeometry(2.7, 3.7, 4);
  bowStripeGeo.rotateY(Math.PI / 4);
  bowStripeGeo.rotateX(-Math.PI / 2);
  bowStripeGeo.scale(1.0, 0.1, 1.0);
  b.add(bowStripeGeo, waterlineMat, { position: [0, 0.22, -5.72] });
  bowStripeGeo.dispose();

  // Warm wooden foredeck & stern deck planking
  b.addBox(3.5, 0.08, 10.6, deckWoodMat, [0, 1.08, -0.35]);

  // 2. Lower panoramic sightseeing cabin (glass band + ivory roof slab + corner mullions)
  b.addBox(3.15, 1.38, 6.2, cabinGlassMat, [0, 1.78, 0.35], { castShadow: true });
  b.addBox(3.45, 0.22, 7.0, hullMat, [0, 2.55, 0.25], { castShadow: true });
  b.addBox(3.52, 0.12, 7.1, accentMat, [0, 2.42, 0.25]);
  for (const sx of [-1.58, 1.58]) {
    for (const sz of [-2.6, -0.6, 1.4, 3.3]) {
      b.addBox(0.14, 1.4, 0.16, railMat, [sx, 1.78, sz]);
    }
  }

  // 3. Pilothouse / Captain's bridge at front of upper deck
  b.addBox(2.2, 0.95, 1.8, hullMat, [0, 3.12, -2.1], { castShadow: true });
  b.addBox(2.28, 0.45, 1.25, cabinGlassMat, [0, 3.22, -2.42]);
  b.addBox(2.35, 0.14, 2.0, accentMat, [0, 3.64, -2.1]);

  // 4. Upper open-air viewing deck railings + rear cultural canopy + golden mast
  for (const sx of [-1.62, 1.62]) {
    b.addBox(0.08, 0.08, 4.8, railMat, [sx, 3.28, 1.25]);
    for (const sz of [-1.0, 0.5, 2.0, 3.5]) {
      b.addBox(0.08, 0.65, 0.08, railMat, [sx, 2.95, sz]);
    }
  }
  b.addBox(3.32, 0.08, 0.08, railMat, [0, 3.28, 3.6]);
  // Upper shaded sightseeing awning over middle lounge
  b.addBox(2.9, 0.14, 3.4, waterlineMat, [0, 3.85, 0.95], { castShadow: true });
  for (const sx of [-1.32, 1.32]) {
    for (const sz of [-0.55, 2.45]) {
      b.addCylinder(0.06, 0.06, 1.22, 6, railMat, [sx, 3.22, sz]);
    }
  }
  // Golden mast finial + lantern accents
  b.addCylinder(0.05, 0.07, 1.2, 6, goldMat, [0, 4.3, -2.1]);
  b.addBox(0.3, 0.3, 0.3, goldMat, [0, 4.95, -2.1]);

  root.add(b.flush('yongjiang-cruise-hull'));

  // Subtle trailing V-shaped foam wake mesh behind the stern (+Z)
  const wakeGeo = new THREE.PlaneGeometry(4.4, 9.5);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeCanvas = document.createElement('canvas');
  wakeCanvas.width = 128;
  wakeCanvas.height = 256;
  const wCtx = wakeCanvas.getContext('2d');
  if (wCtx) {
    wCtx.clearRect(0, 0, 128, 256);
    const grad = wCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(238,252,255,0.62)');
    grad.addColorStop(0.55, 'rgba(220,248,255,0.28)');
    grad.addColorStop(1, 'rgba(220,248,255,0)');
    wCtx.fillStyle = grad;
    wCtx.beginPath();
    wCtx.moveTo(42, 0);
    wCtx.lineTo(86, 0);
    wCtx.lineTo(124, 256);
    wCtx.lineTo(4, 256);
    wCtx.closePath();
    wCtx.fill();
  }
  const wakeTex = new THREE.CanvasTexture(wakeCanvas);
  wakeTex.needsUpdate = true;
  const wakeMesh = new THREE.Mesh(
    wakeGeo,
    new THREE.MeshBasicMaterial({
      map: wakeTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  wakeMesh.position.set(0, 0.06, 8.9);
  root.add(wakeMesh);

  return { root, wakeMesh };
}

/**
 * Rebuilds the entire West Yongjiang Waterfront Park:
 * - True sunken river channel (water surface y = -0.58m, riverbed y = -1.6m)
 * - Custom GLSL Qinglv river water shader (1 Draw Call)
 * - Embankment stone walls cleanly broken at BOTH bridges (z=66 & z=-148)
 * - Wooden waterfront promenade split into scenic north/south decks that NEVER cross roads!
 * - Two smooth, level, drive-anything cross-river white-arch bridges with exact guardrail colliders
 * - Two double-deck Yongjiang tourist cruise boats cruising dedicated reaches (0 bridge clipping!)
 * - Scenic 6-pillar Yongjiang viewing pavilion with full pillar colliders
 */
export function buildYongjiangWaterfront(
  scene: THREE.Scene,
  urbanBatcher: GeometryBatcher,
  physics: PhysicsWorld,
  styleUnifier: StyleUnifier,
  spatial: SpatialRegistry,
  mats: {
    asphaltMat: THREE.Material;
    plazaWarmMat: THREE.Material;
    curbMat: THREE.Material;
    yellowLineMat: THREE.Material;
    woodMat: THREE.Material;
    darkMetalMat: THREE.Material;
    qilouEaveMat: THREE.Material;
    goldMat: THREE.Material;
    tealMat: THREE.Material;
  }
): WaterfrontBuildResult {
  const riverCenterX = -195;
  const riverWidth = 84;
  const riverHalfW = riverWidth * 0.5;
  const waterY = -0.58;

  // 1. Sunken dark-teal riverbed below the water plane
  const bedMat = styleUnifier.getToonMaterial(0x0b3540);
  const riverbed = new THREE.Mesh(new THREE.PlaneGeometry(riverWidth + 8, 960), bedMat);
  riverbed.rotation.x = -Math.PI / 2;
  riverbed.position.set(riverCenterX, -1.55, 40);
  scene.add(riverbed);

  // 2. Stylized Qinglv GLSL Water Surface (1 Draw Call!)
  const { material: waterShaderMat, uniforms: waterUniforms } = createYongjiangWaterMaterial(
    riverCenterX,
    riverHalfW
  );
  const riverGeo = new THREE.PlaneGeometry(riverWidth, 940, 20, 64);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMesh = new THREE.Mesh(riverGeo, waterShaderMat);
  riverMesh.position.set(riverCenterX, waterY, 40);
  scene.add(riverMesh);

  // 3. Stepped Concrete Embankments — cleanly split around ALL THREE cross-river bridges (z = -148, 66, 265)!
  //    On the East Bank (x = -152), parapet curbs also open cleanly at both wooden fishing piers (z = 34 & z = 102)
  //    so players can walk directly onto the piers for M2 check-in & M5 3D Yongjiang fishing!
  const embankmentSegments: Array<[number, number]> = [
    [-320, -161],
    [-135, 53],
    [79, 252],
    [278, 360],
  ];
  const eastCurbSegments: Array<[number, number]> = [
    [-320, -161],
    [-135, 31.4],
    [36.6, 53],
    [79, 99.4],
    [104.6, 252],
    [278, 360],
  ];
  for (const bankX of [-152, -238]) {
    for (const [z0, z1] of embankmentSegments) {
      const len = z1 - z0;
      const zMid = (z0 + z1) * 0.5;
      // Lower submerged stone revetment slope + upper coping wall flush at y = +0.28m
      urbanBatcher.addBox(6.5, 1.85, len, mats.plazaWarmMat, [bankX, -0.64, zMid], {
        castShadow: true,
      });
      spatial.registerBox(
        `riverbank-${bankX}-${z0}`,
        'riverbank',
        [bankX, 0.35, zMid],
        [6.5, 1.1, len],
        { hasCollider: true, hardBlocker: true }
      );
    }

    const curbSegs = bankX === -152 ? eastCurbSegments : embankmentSegments;
    const curbX = bankX === -152 ? -150.2 : -239.8;
    for (const [z0, z1] of curbSegs) {
      const len = z1 - z0;
      const zMid = (z0 + z1) * 0.5;
      // Safety riverside stone parapet curb (y = 0.28..0.82) keeping players/cars out of water
      urbanBatcher.addBox(0.7, 0.58, len, mats.curbMat, [curbX, 0.55, zMid], {
        castShadow: true,
      });
      physics.addStaticBox([curbX, 0.75, zMid], [0.45, 0.75, len * 0.5]);
    }
  }

  // 4. East Waterfront Wooden Promenade Decks — STOP strictly before Minzu Blvd (z ∈ [56, 76]) & North Ring!
  const promenadeSegments: Array<{ id: string; z0: number; z1: number }> = [
    { id: 'north-deck', z0: -126, z1: walkZ + 2.5 },
    { id: 'south-deck', z0: 84, z1: 238 },
  ];
  for (const seg of promenadeSegments) {
    const len = seg.z1 - seg.z0;
    const zMid = (seg.z0 + seg.z1) * 0.5;
    urbanBatcher.addBox(14.5, 0.16, len, mats.woodMat, [-141.5, 0.08, zMid]);
    spatial.registerBox(
      `promenade-${seg.id}`,
      'promenade',
      [-141.5, 0.08, zMid],
      [14.5, 0.16, len],
      { hasCollider: false, hardBlocker: false }
    );
  }

  // Two walkable wooden tourist & fishing piers jutting cleanly over the river (z = 34 & z = 102)
  // Flush with y = 0.08 deck, ringed with low timber safety guardrails + tackle boxes + mooring bollards!
  for (const pierZ of [34, 102]) {
    // Walkable timber pier deck seamlessly bridging east embankment to x = -159.2
    urbanBatcher.addBox(9.8, 0.24, 5.4, mats.woodMat, [-154.6, 0.02, pierZ], { castShadow: true });
    urbanBatcher.addBox(1.2, 0.3, 5.4, mats.tealMat, [-159.2, 0.06, pierZ]);
    // Support pilings descending into riverbed
    for (const px of [-156.2, -159.0]) {
      for (const pz of [-2.3, 2.3]) {
        urbanBatcher.addCylinder(0.16, 0.18, 2.1, 6, mats.darkMetalMat, [px, -0.95, pierZ + pz]);
      }
    }
    // Mooring bollards, tackle crate & riverside safety railings (west end + north/south edges)
    urbanBatcher.addBox(0.95, 0.55, 0.62, mats.tealMat, [-157.8, 0.42, pierZ + 1.85], { castShadow: true });
    urbanBatcher.addBox(0.98, 0.1, 0.65, mats.goldMat, [-157.8, 0.72, pierZ + 1.85]);
    for (const side of [-1, 1]) {
      const rz = pierZ + side * 2.58;
      urbanBatcher.addBox(9.2, 0.12, 0.12, mats.woodMat, [-154.9, 0.92, rz]);
      for (const px of [-151.4, -155.2, -159.0]) {
        urbanBatcher.addCylinder(0.08, 0.09, 0.95, 6, mats.woodMat, [px, 0.52, rz]);
      }
      physics.addStaticBox([-154.9, 0.65, rz], [4.6, 0.65, 0.16]);
    }
    // West fishing rail (low enough for fishing rod overhang, solid collider prevents falling into river)
    urbanBatcher.addBox(0.14, 0.12, 5.2, mats.woodMat, [-159.4, 0.88, pierZ]);
    urbanBatcher.addCylinder(0.1, 0.12, 1.35, 6, mats.goldMat, [-159.4, 0.72, pierZ - 2.4]);
    urbanBatcher.addCylinder(0.1, 0.12, 1.35, 6, mats.goldMat, [-159.4, 0.72, pierZ + 2.4]);
    physics.addStaticBox([-159.5, 0.65, pierZ], [0.22, 0.65, 2.7]);
    spatial.registerBox(`yongjiang-pier-rail-${pierZ}`, 'pavilion', [-159.5, 0.65, pierZ], [0.5, 1.3, 5.4], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 5. Two Grand White-Arch Cross-River Bridges at z = 66 & z = -148
  //    CRITICAL PHYSICS FIX:
  //    Bridge drivable asphalt sits 100% FLUSH with Minzu Blvd / North Ring (y = 0.08m visual,
  //    ground collider y = 0.00m continuous underneath — ZERO mis-rotated invisible ramps,
  //    ZERO vertical steps, 0% chance of any vehicle locking up at either end!).
  const archGeo = new THREE.TorusGeometry(37, 0.78, 8, 32, Math.PI);
  for (const bz of [66, -148, 265]) {
    const bridgeWidth = bz === 66 ? 20 : 18;
    const halfW = bridgeWidth * 0.5;

    // Flush asphalt bridge deck (x = -243..-147 -> 96m span) + concrete bridge girder apron below
    urbanBatcher.addBox(96, 0.08, bridgeWidth, mats.asphaltMat, [riverCenterX, 0.04, bz], {
      worldUvScale: 0.16,
    });
    // Structural concrete girder beneath deck (y = -0.52..0.0) visible from river/side angle!
    urbanBatcher.addBox(92, 0.52, bridgeWidth + 2.4, mats.plazaWarmMat, [riverCenterX, -0.26, bz]);

    // Four sturdy concrete bridge piers descending into the sunken river
    for (const px of [-224, -195, -166]) {
      urbanBatcher.addBox(2.4, 1.8, bridgeWidth + 1.2, mats.curbMat, [px, -1.0, bz], {
        castShadow: true,
      });
    }

    // Crisp double yellow centerlines flush on bridge deck
    for (const offset of [-0.3, 0.3]) {
      urbanBatcher.addBox(96, 0.02, 0.2, mats.yellowLineMat, [riverCenterX, 0.09, bz + offset]);
    }

    // Raised bridge side walkways + concrete guardrails + grand parabolic steel arches + vertical suspenders
    for (const side of [-1, 1]) {
      const railZ = bz + side * (halfW + 0.65);
      // Guardrail curb + solid parapet wall + matching collider (strictly OUTSIDE drivable lanes!)
      urbanBatcher.addBox(96, 1.25, 0.85, mats.curbMat, [riverCenterX, 0.62, railZ], {
        castShadow: true,
      });
      physics.addStaticBox([riverCenterX, 0.9, railZ], [48, 0.9, 0.45]);

      // 中桥保留白拱，南北两桥的上部结构由沿江批次统一绘制。
      if (bz !== 66) continue;
      urbanBatcher.add(archGeo, mats.curbMat, { position: [riverCenterX, 0.3, railZ] }, { cast: true });

      // Slender vertical suspender cables tying the arch to the bridge deck
      for (let dx = -30; dx <= 30; dx += 6) {
        const archH = Math.sqrt(Math.max(0, 37 * 37 - dx * dx));
        if (archH < 2.5) continue;
        urbanBatcher.addCylinder(0.08, 0.08, archH - 0.5, 5, mats.curbMat, [
          riverCenterX + dx,
          0.4 + (archH - 0.5) * 0.5,
          railZ,
        ]);
      }
    }

    // Register bridge envelope in SpatialRegistry (so boat corridors prove 0 intersection!)
    spatial.registerBox(
      `yongjiang-bridge-${bz}`,
      'bridge-structure',
      [riverCenterX, 2.0, bz],
      [96, 6.0, bridgeWidth + 2.4],
      { hasCollider: true, hardBlocker: false }
    );
  }
  archGeo.dispose();

  // 6. West Yongjiang Waterfront Viewing Pavilion (观景凉亭, x=-136, z=-22 — visual + pillar colliders!)
  const pavX = -136;
  const pavZ = -22;
  urbanBatcher.addCylinder(3.4, 3.6, 0.24, 6, mats.plazaWarmMat, [pavX, 0.26, pavZ]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const px = pavX + Math.cos(a) * 2.75;
    const pz = pavZ + Math.sin(a) * 2.75;
    urbanBatcher.addCylinder(0.14, 0.16, 3.2, 6, mats.woodMat, [px, 1.98, pz], { castShadow: true });
    physics.addStaticCylinder([px, 1.8, pz], 1.8, 0.22);
    spatial.registerBox(`yongjiang-pavilion-col-${i}`, 'pavilion', [px, 1.8, pz], [0.44, 3.6, 0.44], {
      hasCollider: true,
      hardBlocker: true,
    });
  }
  const pavRoofGeo = new THREE.ConeGeometry(4.1, 1.65, 6);
  urbanBatcher.add(pavRoofGeo, mats.qilouEaveMat, { position: [pavX, 4.32, pavZ] }, { cast: true });
  pavRoofGeo.dispose();
  const pavFinialGeo = new THREE.SphereGeometry(0.24, 8, 6);
  urbanBatcher.add(pavFinialGeo, mats.goldMat, { position: [pavX, 5.25, pavZ] });
  pavFinialGeo.dispose();

  // 7. Two Authentic Low-Poly Yongjiang Double-Deck Cruise Boats in Dedicated Non-Bridge Reaches!
  //    Reach 1 (Central Scenic Reach): z ∈ [-112, 34] — stays >= 20m clear of BOTH bridges!
  //    Reach 2 (South Scenic Reach):   z ∈ [102, 232] — stays >= 24m clear of Minzu Bridge (z=66)!
  const boatConfigs = [
    {
      id: 'boat-central-reach',
      accentHex: GUANGLV_PALETTE.brandGold,
      x: -182,
      zMin: -112,
      zMax: 34,
      dir: 1,
      speed: 4.8,
      phase: 0,
    },
    {
      id: 'boat-south-reach',
      accentHex: 0x0f766e,
      x: -208,
      zMin: 102,
      zMax: 232,
      dir: -1,
      speed: 4.4,
      phase: 2.1,
    },
  ];

  const boats: AnimatedRiverBoat[] = [];
  for (const cfg of boatConfigs) {
    const built = buildYongjiangCruiseBoat(styleUnifier, cfg.accentHex);
    const startZ = (cfg.zMin + cfg.zMax) * 0.5;
    const initYaw = cfg.dir > 0 ? Math.PI : 0;
    built.root.position.set(cfg.x, waterY - 0.08, startZ);
    built.root.rotation.y = initYaw;
    scene.add(built.root);
    boats.push({
      obj: built.root,
      wakeMesh: built.wakeMesh,
      x: cfg.x,
      zMin: cfg.zMin,
      zMax: cfg.zMax,
      dir: cfg.dir,
      speed: cfg.speed,
      phase: cfg.phase,
      yaw: initYaw,
    });

    // Register full swept boat corridor for automated boat-bridge clearance verification
    spatial.registerBox(
      cfg.id,
      'boat-corridor',
      [cfg.x, waterY + 2.4, (cfg.zMin + cfg.zMax) * 0.5],
      [4.4, 5.2, cfg.zMax - cfg.zMin + 13],
      { hasCollider: false, hardBlocker: false }
    );
  }

  const update = (dt: number, elapsed: number, sunsetFactor: number, night: number, rain: number, cloud: number) => {
    waterUniforms.uTime.value = elapsed;
    waterUniforms.uSunsetFactor.value = sunsetFactor;
    waterUniforms.uClimate.value.set(night, rain, cloud);

    for (const boat of boats) {
      const nextZ = boat.obj.position.z + boat.dir * boat.speed * dt;
      if (nextZ > boat.zMax) {
        boat.dir = -1;
      } else if (nextZ < boat.zMin) {
        boat.dir = 1;
      }
      const targetYaw = boat.dir > 0 ? Math.PI : 0;
      const yawDiff = Math.atan2(Math.sin(targetYaw - boat.yaw), Math.cos(targetYaw - boat.yaw));
      boat.yaw += yawDiff * Math.min(1, dt * 3.5);

      const bobY = Math.sin(elapsed * 1.9 + boat.phase) * 0.055;
      const roll = Math.sin(elapsed * 1.3 + boat.phase) * 0.024;
      const pitch = Math.cos(elapsed * 1.6 + boat.phase) * 0.015;
      boat.obj.position.set(boat.x, waterY - 0.06 + bobY, nextZ);
      boat.obj.rotation.set(pitch, boat.yaw, roll);
      boat.wakeMesh.scale.set(1 + Math.sin(elapsed * 3 + boat.phase) * 0.06, 1, 1);
    }
  };

  return { waterUniforms, boats, update };
}
