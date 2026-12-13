import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type {
  InputState,
  Vec3Tuple,
  VehicleDescriptor,
  VehicleGearLabel,
  VehicleKind,
  VehicleSurfaceKind,
  VehicleTelemetry,
} from '@guanglv/shared-protocol';
import { AssetKit } from './asset-kit';
import {
  resolveRoadSurface,
  type VehicleHandlingProfile,
} from './handling-profiles';
import type { CameraOrbitState } from './input-manager';
import { GUANGLV_PALETTE } from './palette';
import { PhysicsWorld } from './physics';
import { StyleUnifier } from './style-unifier';
import type { VehicleEffectsLayer } from './vehicle-effects';
import {
  cloneVehicleHandlingProfile,
  VehicleRegistry,
  type VehicleDefinition,
  type VehicleVisualSpec,
} from './vehicle-registry';
import type { VehicleHeadlightBeamAnchor } from './visual/light-source-manager';

export interface VehicleConfig {
  id?: string;
  kind?: VehicleKind;
  name?: string;
  bodyColor?: number;
  accentColor?: number;
  maxForwardSpeed?: number; // m/s
  boostSpeed?: number; // m/s
  maxReverseSpeed?: number; // m/s
}

export interface VehicleRuntimeSpec extends VehicleVisualSpec {
  defaultName: string;
  hornFreqs: number[];
  openRider: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

let sharedPlateTex: THREE.CanvasTexture | null = null;
function getNanningPlateTexture(): THREE.CanvasTexture {
  if (sharedPlateTex) return sharedPlateTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('桂A·绿城', 128, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sharedPlateTex = tex;
  return tex;
}

let sharedVehShadowTex: THREE.CanvasTexture | null = null;
function getVehicleContactShadowTexture(): THREE.CanvasTexture {
  if (sharedVehShadowTex) return sharedVehShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.50)');
    grad.addColorStop(0.6, 'rgba(15, 23, 42, 0.24)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  sharedVehShadowTex = tex;
  return tex;
}

function addMergedParts(
  parent: THREE.Object3D,
  material: THREE.Material,
  parts: THREE.BufferGeometry[],
  castShadow = true
): THREE.Mesh | null {
  if (parts.length === 0) return null;
  const nonIndexed = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(nonIndexed, false);
  for (const g of parts) g.dispose();
  for (const g of nonIndexed) {
    if (!parts.includes(g)) g.dispose();
  }
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export interface HandlebarGripAnchors {
  left: THREE.Object3D;
  right: THREE.Object3D;
  gripRadius: number;
}

/**
 * M3 Differentiated Driving Dynamics VehicleActor:
 * - Independent VehicleHandlingProfile per vehicle class (escooter / convertible / suv / taxi / bus)
 * - Multi-speed simulated gearbox (1–6 / E / R / P) with realistic RPM climbs, redline drops & shift kicks
 * - Ackermann bicycle steering with speed-adaptive non-twitch input smoothing
 * - 2nd-order spring-damper independent suspension (pitch squat/dive, roll/lean, heave bumps)
 * - Controllable RWD drift with anti-spin counter-steer assist + rear tire smoke & skidmarks
 * - Surface-aware physics (asphalt / granite / gravel / grass / speedbump / offroad-ramp)
 * - Per-vehicle Camera Juice (follow lag, launch pullback, shift micro-shake, elastic Boost FOV)
 */
export class VehicleActor {
  public readonly id: string;
  public readonly kind: VehicleKind;
  public readonly displayName: string;
  public readonly definition: VehicleDefinition;
  public readonly descriptor: VehicleDescriptor;
  public readonly spec: VehicleRuntimeSpec;
  public readonly root = new THREE.Group();
  public readonly riderMount = new THREE.Group();
  public handling: VehicleHandlingProfile;

  private readonly chassisGroup = new THREE.Group();
  private readonly visualHolder = new THREE.Group();
  private readonly wheels: THREE.Object3D[] = [];
  private parkedWheelsMesh: THREE.Mesh | null = null;
  private readonly frontWheelPivots: THREE.Object3D[] = [];
  private handlebarGripAnchors: HandlebarGripAnchors | null = null;
  private readonly headlightLensMat: THREE.MeshBasicMaterial;
  private readonly headlightLensMesh: THREE.Mesh | null;
  private readonly headlightSpots: THREE.SpotLight[] = [];
  private readonly tmpHeadOrigin = new THREE.Vector3();
  private readonly tmpHeadTarget = new THREE.Vector3();
  private readonly headlightAnchorCache: VehicleHeadlightBeamAnchor[] = [];
  private readonly contactShadowMesh: THREE.Mesh;
  private readonly brakeLightMat: THREE.MeshBasicMaterial;
  private readonly brakeLightMesh: THREE.Mesh | null;
  private readonly brakeGlowMesh: THREE.Mesh;
  private readonly hornWaveRing: THREE.Mesh;

  private physics: PhysicsWorld | null = null;
  private body: RAPIER.RigidBody | null = null;
  private parkedBody: RAPIER.RigidBody | null = null;
  private effectsLayer: VehicleEffectsLayer | null = null;

  // Core kinematic & powertrain states
  private yaw = 0;
  private forwardSpeed = 0;
  private lateralSpeed = 0;
  private prevForwardSpeed = 0;
  private longAccel = 0;
  private smoothedSteer = 0;
  private visualSteerAngle = 0;
  private wheelSpin = 0;
  private distanceTraveled = 0;
  private hornWaveTimer = 0;
  private hornWasDown = false;
  private audioCtx: AudioContext | null = null;
  private movementFrozen = false;

  // Multi-speed Gearbox & RPM states
  private gearIndex = 1; // 1..gearCount (0 when stationary or EV)
  private gearLabel: VehicleGearLabel = 'P';
  private currentRpm = 0;
  private rpmNormalized = 0;
  private shiftTimer = 0;
  private shiftKickPulse = 0;
  private throttleLoad = 0;
  private isBrakingState = false;

  // Drift & Tire Slip states
  private driftActive = false;
  private driftAngleDeg = 0;
  private slipIntensity = 0;

  // Touch-only Arcade Driving Assist states (never active for PC keyboard input)
  private touchDriftGraceTimer = 0;
  private touchBrakeHoldStoppedSec = 0;
  private prevTouchHandbrake = false;
  private touchHandbrakeStartedStopped = false;

  // Surface & 2nd-Order Spring-Damper Suspension states
  private currentSurface: VehicleSurfaceKind = 'asphalt';
  private weatherWetness = 0;
  private get floorY(): number {
    return this.physics?.vehicleFloorY ?? 0;
  }

  public get isDriving(): boolean {
    return this.body !== null;
  }

  private lastGroundHeight = 0;
  private groundSlopeRad = 0;
  private rollPos = 0;
  private rollVel = 0;
  private pitchPos = 0;
  private pitchVel = 0;
  private heavePos = 0;
  private heaveVel = 0;
  private lastBumpSurface: VehicleSurfaceKind = 'asphalt';

  // Fixed-timestep pose interpolation state
  private readonly prevPhysPos = new THREE.Vector3(0, 0.55, 0);
  private readonly currPhysPos = new THREE.Vector3(0, 0.55, 0);
  private prevPhysYaw = 0;
  private currPhysYaw = 0;

  // Chase camera smoothing & Camera Juice states
  private readonly camCurrentPos = new THREE.Vector3(0, 6, 12);
  private readonly camCurrentLook = new THREE.Vector3(0, 1.5, 0);
  private camCurrentDist = 9.0;
  private camBoostFovPos = 0;
  private camBoostFovVel = 0;
  private camLaunchPullback = 0;
  private camShiftShakeTimer = 0;
  private camDriftLookX = 0;
  private cameraSnapped = false;
  private hornHandler: ((kind: VehicleKind, freqs: number[]) => void) | null = null;

  constructor(private readonly unifier: StyleUnifier, config: VehicleConfig = {}) {
    this.kind = config.kind ?? 'suv';
    this.definition = VehicleRegistry.get(this.kind);
    this.descriptor = this.definition.descriptor;
    this.spec = {
      ...this.definition.visual,
      defaultName: this.descriptor.defaultName,
      hornFreqs: [...this.definition.audio.horn.freqs],
      openRider: this.descriptor.capabilities.openRider,
    };
    this.handling = cloneVehicleHandlingProfile(this.kind);

    if (config.maxForwardSpeed !== undefined) {
      this.handling.maxForwardSpeed = config.maxForwardSpeed;
    }
    if (config.boostSpeed !== undefined) {
      this.handling.boostSpeed = config.boostSpeed;
    }
    if (config.maxReverseSpeed !== undefined) {
      this.handling.maxReverseSpeed = config.maxReverseSpeed;
    }

    this.id = config.id ?? `veh-${this.kind}-${Math.random().toString(36).slice(2, 7)}`;
    this.displayName = config.name ?? this.spec.defaultName;
    this.camCurrentDist = this.spec.cameraDist;
    this.currentRpm = this.handling.idleRpm;

    this.root.name = `vehicle-${this.id}`;
    this.root.userData.perfRole = 'hero';
    this.root.add(this.chassisGroup);
    this.chassisGroup.add(this.visualHolder);

    // Soft blob contact shadow grounding every vehicle cleanly
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getVehicleContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    const shadowW = this.spec.halfExtents[0] * 2.5;
    const shadowL = this.spec.halfExtents[2] * 2.45;
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(shadowW, shadowL), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.04;
    contactShadow.renderOrder = 2;
    contactShadow.userData.liverySlot = 'skip';
    this.contactShadowMesh = contactShadow;
    this.root.add(contactShadow);

    this.riderMount.position.set(...this.spec.riderOffset);
    this.chassisGroup.add(this.riderMount);

    // Build immediate visual (procedural scooter OR fallback car until GLB loads)
    if (this.spec.proceduralKind === 'nanning-escooter') {
      this.buildNanningEscooter(
        config.bodyColor ?? GUANGLV_PALETTE.brandTeal,
        config.accentColor ?? GUANGLV_PALETTE.brandGold
      );
    } else {
      this.buildFallbackCar(
        config.bodyColor ?? GUANGLV_PALETTE.brandTeal,
        config.accentColor ?? GUANGLV_PALETTE.brandGold
      );
    }

    // Brake Taillight Lenses + Additive Braking Glow Strip (1 merged mesh + 1 glow mesh)
    this.brakeLightMat = new THREE.MeshBasicMaterial({ color: 0x5c1116 });
    const tailParts: THREE.BufferGeometry[] = [];
    const tailSides =
      this.spec.taillightSpreadX > 0
        ? [-this.spec.taillightSpreadX, this.spec.taillightSpreadX]
        : [0];
    const [lampW, lampH] = this.spec.taillightSize;
    for (const sx of tailSides) {
      const geo = new THREE.BoxGeometry(lampW, lampH, 0.06);
      geo.translate(sx, this.spec.taillightY, this.spec.taillightZ);
      tailParts.push(geo);
    }
    const tailMesh = addMergedParts(this.chassisGroup, this.brakeLightMat, tailParts, false);
    if (tailMesh) {
      tailMesh.name = 'vehicle-taillights';
      tailMesh.userData.liverySlot = 'skip';
    }
    this.brakeLightMesh = tailMesh;

    const glowGeo = new THREE.PlaneGeometry(
      this.spec.taillightSpreadX > 0 ? this.spec.taillightSpreadX * 2 + 0.55 : 0.45,
      0.34
    );
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xff2233,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.brakeGlowMesh = new THREE.Mesh(glowGeo, glowMat);
    this.brakeGlowMesh.name = 'vehicle-brake-glow';
    this.brakeGlowMesh.userData.liverySlot = 'skip';
    this.brakeGlowMesh.position.set(0, this.spec.taillightY, this.spec.taillightZ + 0.08);
    this.brakeGlowMesh.visible = false;
    this.chassisGroup.add(this.brakeGlowMesh);

    // Subtle glowing headlight lens beads (flush on lamp housing — ZERO floating volumetric cones!)
    this.headlightLensMat = new THREE.MeshBasicMaterial({
      color: 0xfff6dd,
      toneMapped: false,
    });
    const isDualHeadlamp = this.spec.headlightSpreadX > 0.001;
    const sides = isDualHeadlamp
      ? [-this.spec.headlightSpreadX, this.spec.headlightSpreadX]
      : [0];
    const lensParts: THREE.BufferGeometry[] = [];
    for (const side of sides) {
      const lensGeo = isDualHeadlamp
        ? new THREE.BoxGeometry(0.24, 0.13, 0.04)
        : new THREE.CylinderGeometry(0.095, 0.095, 0.03, 12);
      if (!isDualHeadlamp) {
        lensGeo.rotateX(Math.PI / 2);
      }
      lensGeo.translate(side, this.spec.headlightY, this.spec.headlightZ - 0.02);
      lensParts.push(lensGeo);
    }
    const lensMesh = addMergedParts(this.chassisGroup, this.headlightLensMat, lensParts, false);
    if (lensMesh) {
      lensMesh.name = 'vehicle-headlight-lenses';
      lensMesh.userData.liverySlot = 'skip';
      lensMesh.userData.visualRole = 'skip-enhancer';
      lensMesh.visible = false;
    }
    this.headlightLensMesh = lensMesh;

    // Real ground-projecting SpotLight(s) managed via `vehicle-headlight` LightSourceCategory
    for (const side of sides) {
      this.headlightSpots.push(this.createHeadlightSpot(side));
    }

    // Expanding visual horn ring
    const ringGeo = new THREE.RingGeometry(0.7, 0.95, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hornWaveRing = new THREE.Mesh(ringGeo, ringMat);
    this.hornWaveRing.rotation.x = -Math.PI / 2;
    this.hornWaveRing.position.set(0, 0.35, this.spec.headlightZ * 0.7);
    this.hornWaveRing.visible = false;
    this.root.add(this.hornWaveRing);
  }

  public setEffectsLayer(layer: VehicleEffectsLayer | null): void {
    this.effectsLayer = layer;
  }

  public setWeatherWetness(wetness: number): void {
    this.weatherWetness = clamp(wetness, 0, 1);
  }

  public resetHandlingProfile(): VehicleHandlingProfile {
    this.handling = cloneVehicleHandlingProfile(this.kind);
    return this.handling;
  }

  public getHandlebarGripAnchors(): HandlebarGripAnchors | null {
    return this.handlebarGripAnchors;
  }

  public async loadModel(assetKit: AssetKit): Promise<void> {
    if (!this.spec.modelUrl) return;
    const inst = await assetKit.instantiate(this.spec.modelUrl, this.unifier, {
      targetLengthMeters: this.spec.targetLengthMeters,
      yawOffset: Math.PI, // Kenney cars face +Z; flip to engine forward -Z
      unifyToon: true,
      paletteBlend: 0,
      castShadow: true,
      receiveShadow: true,
    });
    if (!inst) return;

    this.visualHolder.clear();
    this.wheels.length = 0;
    this.frontWheelPivots.length = 0;
    this.handlebarGripAnchors = null;

    // Batch all static non-wheel body meshes of the Kenney GLB by material to slash Draw Calls!
    inst.root.updateMatrixWorld(true);
    const bodyBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const wheelNodes: THREE.Object3D[] = [];
    const staticMeshesToRemove: THREE.Mesh[] = [];

    inst.root.traverse((obj) => {
      const n = obj.name.toLowerCase();
      if (n.includes('wheel')) {
        wheelNodes.push(obj);
      }
    });

    const isInsideWheel = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (wheelNodes.includes(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    inst.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || isInsideWheel(obj)) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat || !obj.geometry) return;
      const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      geo.applyMatrix4(obj.matrixWorld);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) {
        geo.setAttribute(
          'uv',
          new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)
        );
      }
      for (const k of Object.keys(geo.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
      }
      const list = bodyBuckets.get(mat);
      if (list) list.push(geo);
      else bodyBuckets.set(mat, [geo]);
      staticMeshesToRemove.push(obj);
    });

    if (staticMeshesToRemove.length > 1) {
      for (const m of staticMeshesToRemove) {
        m.parent?.remove(m);
      }
      for (const [mat, geos] of bodyBuckets.entries()) {
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (merged) {
          const mesh = new THREE.Mesh(merged, mat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          this.visualHolder.add(mesh);
        }
      }
    } else {
      for (const geos of bodyBuckets.values()) {
        for (const g of geos) g.dispose();
      }
    }

    this.visualHolder.add(inst.root);
    this.parkedWheelsMesh = null;
    const wheelBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const w of wheelNodes) {
      this.wheels.push(w);
      w.traverse((sub) => {
        if (!(sub instanceof THREE.Mesh) || !sub.geometry) return;
        const mat = Array.isArray(sub.material) ? sub.material[0] : sub.material;
        if (!mat) return;
        const g = sub.geometry.index ? sub.geometry.toNonIndexed() : sub.geometry.clone();
        g.applyMatrix4(sub.matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          g.setAttribute(
            'uv',
            new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)
          );
        }
        for (const k of Object.keys(g.attributes)) {
          if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        }
        const list = wheelBuckets.get(mat);
        if (list) list.push(g);
        else wheelBuckets.set(mat, [g]);
      });
    }
    if (wheelBuckets.size === 1) {
      const [[wMat, wGeos]] = Array.from(wheelBuckets.entries());
      const mergedWheels = mergeGeometries(wGeos, false);
      for (const g of wGeos) g.dispose();
      if (mergedWheels) {
        const wMesh = new THREE.Mesh(mergedWheels, wMat);
        wMesh.castShadow = true;
        wMesh.receiveShadow = true;
        this.visualHolder.add(wMesh);
        this.parkedWheelsMesh = wMesh;
      }
    } else {
      for (const geos of wheelBuckets.values()) {
        for (const g of geos) g.dispose();
      }
    }
  }

  private buildNanningEscooter(bodyColor: number, accentColor: number): void {
    const bodyMat = this.unifier.getToonMaterial(bodyColor);
    const creamMat = this.unifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
    const accentMat = this.unifier.getToonMaterial(accentColor);
    const darkMat = this.unifier.getToonMaterial(0x1f2937);
    const chromeMat = this.unifier.getToonMaterial(0xe2e8f0);

    const rearShellGeo = new THREE.BoxGeometry(0.5, 0.44, 0.82);
    rearShellGeo.translate(0, 0.56, 0.44);
    const frontShieldGeo = new THREE.BoxGeometry(0.48, 0.72, 0.24);
    frontShieldGeo.rotateX(0.16);
    frontShieldGeo.translate(0, 0.72, -0.56);
    addMergedParts(this.visualHolder, bodyMat, [rearShellGeo, frontShieldGeo], true);

    const deckGeo = new THREE.BoxGeometry(0.46, 0.14, 0.92);
    deckGeo.translate(0, 0.34, 0.02);
    const seatGeo = new THREE.BoxGeometry(0.42, 0.14, 0.68);
    seatGeo.translate(0, 0.84, 0.38);
    const darkGeos: THREE.BufferGeometry[] = [deckGeo, seatGeo];
    const creamGeos: THREE.BufferGeometry[] = [];
    for (const wz of [-0.66, 0.56]) {
      const tireGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12);
      tireGeo.rotateZ(Math.PI / 2);
      tireGeo.translate(0, 0.26, wz);
      darkGeos.push(tireGeo);
      const rimGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.16, 8);
      rimGeo.rotateZ(Math.PI / 2);
      rimGeo.translate(0, 0.26, wz);
      creamGeos.push(rimGeo);
    }
    addMergedParts(this.visualHolder, darkMat, darkGeos, true);

    const trunkGeo = new THREE.BoxGeometry(0.44, 0.34, 0.38);
    trunkGeo.translate(0, 0.94, 0.88);
    const headlampGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.14, 10);
    headlampGeo.rotateX(Math.PI / 2);
    headlampGeo.translate(0, 1.2, -0.72);
    creamGeos.push(trunkGeo, headlampGeo);
    addMergedParts(this.visualHolder, creamMat, creamGeos, false);

    const steerPivot = new THREE.Group();
    steerPivot.position.set(0, 0.96, -0.54);

    // Ergonomic backward stem rake placing handlebar tube at local (0, 0.21, 0.15) -> chassis (0, 1.17, -0.39)
    const stemGeo = new THREE.CylinderGeometry(0.042, 0.054, 0.31, 8);
    stemGeo.rotateX(0.54);
    stemGeo.translate(0, 0.105, 0.075);
    // Steel handlebar tube ends at X = ±0.32 (tucked cleanly inside outer rubber grips at ±0.342 -> zero end-cap Z-fighting!)
    const handleBarGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.64, 10);
    handleBarGeo.rotateZ(Math.PI / 2);
    handleBarGeo.translate(0, 0.21, 0.15);
    const pivotChrome: THREE.BufferGeometry[] = [stemGeo, handleBarGeo];
    const pivotGrips: THREE.BufferGeometry[] = [];
    const gripRadius = 0.025;
    const gripCenterX = 0.265;
    const gripY = 0.21;
    const gripZ = 0.15;

    for (const sideSign of [-1, 1] as const) {
      // Switch housing & mirror mount positioned INBOARD of the rubber grip (X = ±0.158) so mirror stalks never pierce hands
      const switchGeo = new THREE.BoxGeometry(0.054, 0.056, 0.062);
      switchGeo.translate(sideSign * 0.158, gripY, gripZ);
      pivotGrips.push(switchGeo);

      // Slightly outward-canted mirror stalk rooted on the inboard switch housing
      const stalkGeo = new THREE.CylinderGeometry(0.01, 0.011, 0.18, 6);
      stalkGeo.rotateZ(-sideSign * 0.26);
      stalkGeo.translate(sideSign * 0.183, gripY + 0.105, gripZ);
      const mirrorGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.024, 10);
      mirrorGeo.rotateX(Math.PI / 2);
      mirrorGeo.translate(sideSign * 0.208, gripY + 0.195, gripZ);
      pivotChrome.push(stalkGeo, mirrorGeo);

      // Connected brake lever bracket + ergonomic blade sprouting from the front of the switch housing
      const bracketGeo = new THREE.BoxGeometry(0.024, 0.014, 0.044);
      bracketGeo.translate(sideSign * 0.175, gripY - 0.004, gripZ - 0.036);
      const leverGeo = new THREE.BoxGeometry(0.115, 0.011, 0.015);
      leverGeo.rotateY(-sideSign * 0.14);
      leverGeo.rotateX(0.35);
      leverGeo.translate(sideSign * 0.235, gripY - 0.008, gripZ - 0.058);
      pivotChrome.push(bracketGeo, leverGeo);

      // Matte rubber handlebar grip sleeve centered at X = ±0.265 (diameter 5.0 cm so fingers cleanly wrap 270 deg)
      const gripGeo = new THREE.CylinderGeometry(gripRadius, gripRadius, 0.154, 10);
      gripGeo.rotateZ(Math.PI / 2);
      gripGeo.translate(sideSign * gripCenterX, gripY, gripZ);
      pivotGrips.push(gripGeo);

      // Bar-end chrome cap offset cleanly outside the rubber sleeve (zero coplanar overlap)
      const capGeo = new THREE.CylinderGeometry(gripRadius + 0.001, gripRadius + 0.001, 0.014, 10);
      capGeo.rotateZ(Math.PI / 2);
      capGeo.translate(sideSign * (gripCenterX + 0.084), gripY, gripZ);
      pivotChrome.push(capGeo);
    }
    addMergedParts(steerPivot, chromeMat, pivotChrome, false);
    addMergedParts(steerPivot, darkMat, pivotGrips, false);

    // Live steering-coupled grip anchors for runtime 2-bone arm IK (facing -Z: left is -X, right is +X)
    const leftGripAnchor = new THREE.Object3D();
    leftGripAnchor.name = 'scooter-grip-left';
    leftGripAnchor.position.set(-gripCenterX, gripY, gripZ);
    steerPivot.add(leftGripAnchor);

    const rightGripAnchor = new THREE.Object3D();
    rightGripAnchor.name = 'scooter-grip-right';
    rightGripAnchor.position.set(gripCenterX, gripY, gripZ);
    steerPivot.add(rightGripAnchor);

    this.handlebarGripAnchors = {
      left: leftGripAnchor,
      right: rightGripAnchor,
      gripRadius,
    };

    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.26), accentMat);
    basket.position.set(0, 0.02, -0.24);
    basket.castShadow = false;
    steerPivot.add(basket);

    this.visualHolder.add(steerPivot);
    this.frontWheelPivots.push(steerPivot);

    const plateTex = getNanningPlateTexture();
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.14),
      new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.56, 0.88);
    this.visualHolder.add(plate);
  }

  private buildFallbackCar(bodyColor: number, accentColor: number): void {
    const bodyMat = this.unifier.getToonMaterial(bodyColor);
    const roofMat = this.unifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
    const accentMat = this.unifier.getToonMaterial(accentColor);
    const glassMat = this.unifier.getToonMaterial(0x38bdf8);
    const tireMat = this.unifier.getToonMaterial(0x1f2937);

    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.7, 4.2), bodyMat);
    lowerBody.position.set(0, 0.7, 0);
    lowerBody.castShadow = true;
    this.visualHolder.add(lowerBody);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.14, 3.85), accentMat);
    stripe.position.set(0, 0.62, 0);
    this.visualHolder.add(stripe);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.65, 2.2), roofMat);
    cabin.position.set(0, 1.32, 0.12);
    cabin.castShadow = true;
    this.visualHolder.add(cabin);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.42, 1.9), glassMat);
    glass.position.set(0, 1.32, 0.12);
    this.visualHolder.add(glass);

    for (const [wx, wz] of [
      [-1.02, -1.3],
      [1.02, -1.3],
      [-1.02, 1.3],
      [1.02, 1.3],
    ]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.36, wz);
      this.visualHolder.add(wheel);
      this.wheels.push(wheel);
    }
  }

  private createHeadlightSpot(xOffset: number): THREE.SpotLight {
    const isSingleLamp = this.spec.headlightSpreadX <= 0.001;
    const distance = isSingleLamp ? 48 : 58;
    const angle = isSingleLamp ? Math.PI * 0.25 : Math.PI * 0.23;
    const penumbra = 0.84;
    const decay = 1.24;
    const spot = new THREE.SpotLight(0xfff4da, 0, distance, angle, penumbra, decay);
    spot.position.set(xOffset, this.spec.headlightY, this.spec.headlightZ - 0.04);
    // CRITICAL PERF: Keep SpotLights hidden whenever off so Three.js NEVER compiles 22+ parked
    // vehicle SpotLights into every world PBR fragment shader (`NUM_SPOT_LIGHTS` stays 0 outdoors!).
    spot.visible = false;
    const target = new THREE.Object3D();
    target.position.set(
      xOffset * 1.15,
      0.0,
      this.spec.headlightZ - (isSingleLamp ? 15.0 : 17.5)
    );
    this.chassisGroup.add(target);
    spot.target = target;
    this.chassisGroup.add(spot);
    return spot;
  }

  public getHeadlightLights(): readonly THREE.SpotLight[] {
    return this.headlightSpots;
  }

  /**
   * Computes world-space headlight beam origins & road targets for the constant 2-slot
   * world SpotLight rig in `LightSourceManager` (zero per-frame allocations, zero shader recompiles!).
   */
  public getHeadlightBeamAnchors(): readonly VehicleHeadlightBeamAnchor[] {
    this.root.updateMatrixWorld(true);
    const isDual = this.spec.headlightSpreadX > 0.001;
    const sides = isDual ? [-this.spec.headlightSpreadX, this.spec.headlightSpreadX] : [0];
    const distance = isDual ? 58 : 48;
    const angle = isDual ? Math.PI * 0.23 : Math.PI * 0.25;
    const penumbra = 0.84;
    const decay = 1.24;
    const maxIntensity = isDual ? 38 : 48;
    const minActiveIntensity = isDual ? 18 : 24;
    const reachZ = this.spec.headlightZ - (isDual ? 17.5 : 15.0);

    this.headlightAnchorCache.length = sides.length;
    for (let i = 0; i < sides.length; i++) {
      const side = sides[i];
      this.tmpHeadOrigin
        .set(side, this.spec.headlightY, this.spec.headlightZ - 0.04)
        .applyMatrix4(this.chassisGroup.matrixWorld);
      this.tmpHeadTarget
        .set(side * 1.15, 0.0, reachZ)
        .applyMatrix4(this.chassisGroup.matrixWorld);
      this.headlightAnchorCache[i] = {
        origin: [this.tmpHeadOrigin.x, this.tmpHeadOrigin.y, this.tmpHeadOrigin.z],
        target: [this.tmpHeadTarget.x, this.tmpHeadTarget.y, this.tmpHeadTarget.z],
        distance,
        angle,
        penumbra,
        decay,
        maxIntensity,
        minActiveIntensity,
      };
    }
    return this.headlightAnchorCache;
  }

  /**
   * Updates only the flush headlamp lens bead (used in open worlds where LightSourceManager's
   * constant 2-slot SpotLight pool provides the real road beam without toggling SpotLight.visible).
   */
  public setHeadlightLensState(enabled: boolean, intensity = 28): void {
    const active = enabled && intensity > 0.01;
    if (this.headlightLensMesh) {
      this.headlightLensMesh.visible = active;
      if (active) {
        const hdr = clamp(1.15 + (intensity / 36) * 0.95, 1.1, 2.2);
        this.headlightLensMat.color.setRGB(hdr, hdr * 0.96, hdr * 0.84);
      }
    }
  }

  private resetDynamicStates(initialSpeed = 0): void {
    this.forwardSpeed = initialSpeed;
    this.prevForwardSpeed = initialSpeed;
    this.lateralSpeed = 0;
    this.longAccel = 0;
    this.smoothedSteer = 0;
    this.visualSteerAngle = 0;
    this.shiftTimer = 0;
    this.shiftKickPulse = 0;
    this.driftActive = false;
    this.driftAngleDeg = 0;
    this.slipIntensity = 0;
    this.touchDriftGraceTimer = 0;
    this.touchBrakeHoldStoppedSec = 0;
    this.prevTouchHandbrake = false;
    this.touchHandbrakeStartedStopped = false;
    this.isBrakingState = false;
    this.throttleLoad = 0;
    this.rollPos = 0;
    this.rollVel = 0;
    this.pitchPos = 0;
    this.pitchVel = 0;
    this.heavePos = 0;
    this.heaveVel = 0;
    this.groundSlopeRad = 0;
    this.camBoostFovPos = 0;
    this.camBoostFovVel = 0;
    this.camLaunchPullback = 0;
    this.camShiftShakeTimer = 0;
    this.camDriftLookX = 0;
    this.chassisGroup.rotation.set(0, 0, 0);
    this.chassisGroup.position.set(0, 0, 0);

    // Choose matching initial gear for entrySpeed
    if (this.handling.gearCount === 0) {
      this.gearIndex = 0;
      this.gearLabel = Math.abs(initialSpeed) < 0.25 ? 'P' : 'E';
      this.currentRpm =
        (Math.abs(initialSpeed) / Math.max(1, this.handling.maxForwardSpeed)) *
        this.handling.redlineRpm;
    } else {
      let g = 1;
      for (let i = 0; i < this.handling.gearCount; i++) {
        if (Math.abs(initialSpeed) > this.handling.gearSpeedTops[i] * 0.92 && i + 1 < this.handling.gearCount) {
          g = i + 2;
        }
      }
      this.gearIndex = g;
      this.gearLabel = Math.abs(initialSpeed) < 0.25 ? 'P' : (String(g) as VehicleGearLabel);
      this.currentRpm = this.handling.idleRpm;
    }
    this.rpmNormalized = clamp(
      this.currentRpm / Math.max(1, this.handling.redlineRpm),
      0,
      1
    );
    this.updateBrakeLightVisual(false);
    this.effectsLayer?.breakSkidRibbon();
  }

  public parkInWorld(physics: PhysicsWorld, position: Vec3Tuple, yaw: number): void {
    this.detachFromPhysics();
    this.physics = physics;
    this.yaw = yaw;
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    // Parked vehicles rely on CSM + N8AO contact shadows and turn off idle taillights to save 2 DC per parked car!
    this.contactShadowMesh.visible = false;
    if (this.brakeLightMesh) this.brakeLightMesh.visible = false;
    this.brakeGlowMesh.visible = false;
    this.movementFrozen = false;
    this.resetDynamicStates(0);

    const he = this.spec.halfExtents;
    const groundY = Math.max(this.floorY, position[1]);
    const bodyY = groundY + he[1];
    this.parkedBody = physics.addStaticBoxBody([position[0], bodyY, position[2]], he, yaw);
    this.prevPhysPos.set(position[0], bodyY, position[2]);
    this.currPhysPos.set(position[0], bodyY, position[2]);
    this.root.position.set(position[0], groundY, position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.lastGroundHeight = groundY;
    this.setHeadlights(false);
    if (this.parkedWheelsMesh) {
      this.parkedWheelsMesh.visible = true;
      for (const w of this.wheels) w.visible = false;
    }
  }

  public attachToPhysics(physics: PhysicsWorld, position: Vec3Tuple, yaw: number): void {
    this.detachFromPhysics();
    this.physics = physics;
    this.contactShadowMesh.visible = false;
    if (this.brakeLightMesh) this.brakeLightMesh.visible = true;
    if (this.parkedWheelsMesh) {
      this.parkedWheelsMesh.visible = false;
      for (const w of this.wheels) w.visible = true;
    }
    const he = this.spec.halfExtents;
    const groundY = Math.max(this.floorY, position[1]);
    const bodyY = groundY + he[1] + 0.12;
    this.body = physics.createVehicleBody([position[0], bodyY, position[2]], yaw, he);
    // Eliminate phantom flat-box Coulomb ground friction (0.325 * 24 = 7.8 m/s^2)
    // so engineered VehicleHandlingProfile torque, braking, coasting & surface drag are exact.
    this.body.setLinearDamping(0.02);
    if (this.body.numColliders() > 0) {
      const col = this.body.collider(0);
      col.setFriction(0.0);
      col.setFrictionCombineRule(1 as RAPIER.CoefficientCombineRule); // CoefficientCombineRule.Min
    }
    this.yaw = yaw;
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    this.movementFrozen = false;
    this.resetDynamicStates(0);
    this.prevPhysPos.set(position[0], bodyY, position[2]);
    this.currPhysPos.set(position[0], bodyY, position[2]);
    this.root.position.set(position[0], groundY, position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.lastGroundHeight = groundY;
    this.cameraSnapped = false;
  }

  public detachFromPhysics(): void {
    if (this.physics) {
      if (this.body) this.physics.removeBody(this.body);
      if (this.parkedBody) this.physics.removeBody(this.parkedBody);
    }
    this.body = null;
    this.parkedBody = null;
    this.physics = null;
    this.effectsLayer?.breakSkidRibbon();
  }

  public setMovementFrozen(frozen: boolean): void {
    this.movementFrozen = frozen;
    if (this.body) {
      this.body.setGravityScale(frozen ? 0 : 1, true);
      if (frozen) {
        this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        const t = this.body.translation();
        this.prevPhysPos.set(t.x, t.y, t.z);
        this.currPhysPos.set(t.x, t.y, t.z);
        this.prevPhysYaw = this.yaw;
        this.currPhysYaw = this.yaw;
        this.forwardSpeed = 0;
        this.lateralSpeed = 0;
      }
    }
  }

  public teleport(position: Vec3Tuple, yaw: number, entrySpeed = 0): void {
    this.yaw = yaw;
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    this.resetDynamicStates(entrySpeed);
    const he = this.spec.halfExtents;
    const groundY = Math.max(this.floorY, position[1]);
    const spawnY = groundY + he[1] + 0.1;

    if (this.body) {
      const half = yaw * 0.5;
      this.body.setTranslation({ x: position[0], y: spawnY, z: position[2] }, true);
      this.body.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      this.body.setLinvel({ x: fwdX * entrySpeed, y: 0, z: fwdZ * entrySpeed }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }

    this.prevPhysPos.set(position[0], spawnY, position[2]);
    this.currPhysPos.set(position[0], spawnY, position[2]);
    this.root.position.set(position[0], groundY, position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.lastGroundHeight = groundY;
    this.currentSurface = resolveRoadSurface(position, 0);
    this.lastBumpSurface = this.currentSurface;
    this.cameraSnapped = false;
  }

  public getExitPosition(): Vec3Tuple {
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const offset = this.spec.exitSideOffset;
    const { x, y, z } = this.root.position;
    // 窄桥上常规车门偏移会越过栏杆。先试左右两侧，再试车尾和车头。
    if (this.physics && this.floorY < 0 && y < 0) {
      const [halfWidth, , halfLength] = this.spec.halfExtents;
      const side = halfWidth + 0.5;
      const end = halfLength + 0.56;
      for (const [across, along] of [
        [-offset, 0], [offset, 0], [-side, 0], [side, 0], [0, end], [0, -end],
      ]) {
        const px = x + across * rightX - along * rightZ;
        const pz = z + across * rightZ + along * rightX;
        const clearance = Math.hypot(across, along) + 0.45;
        const scale = clearance / Math.hypot(across, along);
        const obstacle = this.physics.castCameraRay(
          [x, y + 0.7, z],
          [x + (px - x) * scale, y + 0.7, z + (pz - z) * scale],
          this.body
        );
        if (obstacle !== null) continue;
        const hit = this.physics.castGroundRay([px, y + 0.65, pz], 1.35, this.body);
        if (hit !== null && hit > 0.2) return [px, y + 0.68 - hit, pz];
      }
    }
    return [x - rightX * offset, Math.max(this.floorY, y), z - rightZ * offset];
  }

  public setHeadlights(enabled: boolean, intensity = 28): void {
    const active = enabled && intensity > 0.01;
    for (const spot of this.headlightSpots) {
      spot.visible = active;
      spot.intensity = active ? intensity : 0;
    }
    this.setHeadlightLensState(active, intensity);
  }

  public getPosition(): Vec3Tuple {
    return [this.root.position.x, this.root.position.y, this.root.position.z];
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getSpeedKmh(): number {
    return Math.abs(this.forwardSpeed) * 3.6;
  }

  public getForwardSpeed(): number {
    return this.forwardSpeed;
  }

  public getSurfaceKind(): VehicleSurfaceKind {
    return this.currentSurface;
  }

  public getCurrentGearLabel(): VehicleGearLabel {
    return this.gearLabel;
  }

  public getCurrentRpm(): number {
    return this.currentRpm;
  }

  public isDrifting(): boolean {
    return this.driftActive;
  }

  public getDriftAngleDeg(): number {
    return this.driftAngleDeg;
  }

  public getSlipIntensity(): number {
    return this.slipIntensity;
  }

  /**
   * Fixed-timestep 60Hz vehicle dynamics step:
   * 1. Surface detection & 2-point ground slope / bump probing
   * 2. Speed-adaptive non-twitch steering smoothing
   * 3. Multi-speed gearbox, RPM & torque curve
   * 4. Ackermann bicycle steering + controllable drift + anti-spin stabilizer
   * 5. 2nd-order spring-damper independent suspension (pitch, roll/lean, heave)
   */
  public stepPhysicsControl(fixedDt: number, input: InputState): void {
    if (!this.body) return;

    const prePos = this.body.translation();
    this.prevPhysPos.set(prePos.x, prePos.y, prePos.z);
    this.prevPhysYaw = this.yaw;

    if (this.movementFrozen) {
      this.forwardSpeed = 0;
      this.lateralSpeed = 0;
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    const h = this.handling;
    const he = this.spec.halfExtents;
    const groundY = Math.max(this.floorY, prePos.y - he[1]);
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    // -----------------------------------------------------------------------
    // 1. Ground Slope Probe, Climbable Curb Detection & Surface Resolution
    // -----------------------------------------------------------------------
    let measuredSlope = 0;
    let climbableStep = false;
    let climbStepDeltaM = 0;
    const verticalStepDelta = groundY - this.lastGroundHeight;
    this.lastGroundHeight = groundY;

    if (this.physics) {
      const probe = this.physics.probeVehicleGroundStep(
        [prePos.x, prePos.y, prePos.z],
        this.yaw,
        he,
        h.wheelbaseM,
        this.forwardSpeed,
        this.body
      );
      measuredSlope = probe.slopeRad;
      climbableStep = probe.climbableStep;
      climbStepDeltaM = probe.stepDeltaM;
    }
    this.groundSlopeRad += (measuredSlope - this.groundSlopeRad) * Math.min(1, fixedDt * 14);
    this.currentSurface = resolveRoadSurface([prePos.x, groundY, prePos.z], this.groundSlopeRad);
    const baseSurfaceMod = h.surfaces[this.currentSurface];
    const wet = this.weatherWetness;
    const surfaceMod =
      wet > 0.02
        ? {
            ...baseSurfaceMod,
            gripMult: baseSurfaceMod.gripMult * (1 - 0.16 * wet),
            brakeMult: baseSurfaceMod.brakeMult * (1 - 0.12 * wet),
            accelMult: baseSurfaceMod.accelMult * (1 - 0.05 * wet),
          }
        : baseSurfaceMod;

    // -----------------------------------------------------------------------
    // 2. Smooth Anti-Twitch Steering Input Filter
    // -----------------------------------------------------------------------
    const rawSteer = clamp(input.steer, -1, 1);
    const isIncreasingSteer =
      Math.abs(rawSteer) > Math.abs(this.smoothedSteer) &&
      Math.sign(rawSteer) === (Math.sign(this.smoothedSteer) || Math.sign(rawSteer));
    const steerRate = isIncreasingSteer ? h.steerAttackRate : h.steerReturnRate;
    const maxSteerStep = steerRate * fixedDt;
    const steerDelta = clamp(rawSteer - this.smoothedSteer, -maxSteerStep, maxSteerStep);
    this.smoothedSteer = clamp(this.smoothedSteer + steerDelta, -1, 1);

    // -----------------------------------------------------------------------
    // 3. Project Current World Velocity into Vehicle Heading Frame
    // -----------------------------------------------------------------------
    const linvel = this.body.linvel();
    const currentForward = linvel.x * fwdX + linvel.z * fwdZ;
    const currentLateral = linvel.x * rightX + linvel.z * rightZ;
    const speedAbs = Math.abs(currentForward);

    // -----------------------------------------------------------------------
    // 4. Touch-Only Smart Input Assist (Zero impact on PC keyboard!)
    // -----------------------------------------------------------------------
    const isTouchInput = input.source === 'touch';

    // Track touch handbrake rising edge so holding Drift/Brake from standstill enters Reverse crisply,
    // while braking from speed pauses briefly at 0 km/h before reversing (easy open-world parking).
    if (isTouchInput && input.handbrake && !input.brake) {
      if (!this.prevTouchHandbrake) {
        this.touchHandbrakeStartedStopped = currentForward <= 0.45;
      }
      this.prevTouchHandbrake = true;
    } else {
      this.prevTouchHandbrake = false;
      this.touchHandbrakeStartedStopped = false;
      this.touchBrakeHoldStoppedSec = 0;
    }

    // Touch-only: pressing Nitro alone automatically supplies full forward throttle (unless braking/reversing).
    let effectiveThrottle =
      isTouchInput && input.boost && !input.brake && input.throttle >= -0.05
        ? Math.max(input.throttle, 1.0)
        : input.throttle;

    // Touch-only: holding combined Drift/Brake while stopped engages smooth Reverse.
    let touchHandbrakeReversing = false;
    if (
      isTouchInput &&
      input.handbrake &&
      !input.brake &&
      !input.boost &&
      !this.driftActive &&
      currentForward <= 0.22
    ) {
      this.touchBrakeHoldStoppedSec += fixedDt;
      const reverseEngageDelay = this.touchHandbrakeStartedStopped ? 0.06 : 0.34;
      if (this.touchBrakeHoldStoppedSec >= reverseEngageDelay || currentForward < -0.15) {
        touchHandbrakeReversing = true;
        effectiveThrottle = -1.0;
      }
    } else if (!isTouchInput || !input.handbrake || currentForward > 0.35) {
      this.touchBrakeHoldStoppedSec = 0;
    }

    // -----------------------------------------------------------------------
    // 5. Multi-Speed Gearbox & Realistic RPM Simulation
    // -----------------------------------------------------------------------
    if (this.shiftTimer > 0) {
      this.shiftTimer = Math.max(0, this.shiftTimer - fixedDt);
    }
    this.shiftKickPulse = Math.max(0, this.shiftKickPulse - fixedDt * 4.5);

    const boostRatio = input.boost ? h.boostSpeed / Math.max(1, h.maxForwardSpeed) : 1.0;
    const effTopSpeed =
      (input.boost ? h.boostSpeed : h.maxForwardSpeed) * surfaceMod.topSpeedMult;
    let torqueFactor = 1.0;

    if (h.gearCount === 0) {
      // Single-speed EV (Nanning E-Scooter)
      this.gearIndex = 0;
      this.gearLabel =
        speedAbs < 0.25 && Math.abs(effectiveThrottle) < 0.05
          ? 'P'
          : currentForward < -0.25
            ? 'R'
            : 'E';
      const evRpmTarget = clamp(
        (speedAbs / Math.max(1, h.boostSpeed)) * h.redlineRpm +
          Math.max(0, effectiveThrottle) * 950,
        0,
        h.redlineRpm
      );
      this.currentRpm += (evRpmTarget - this.currentRpm) * Math.min(1, fixedDt * 14);
      const lowPunch =
        1 + h.lowSpeedTorqueBoost * Math.max(0, 1 - speedAbs / h.lowSpeedTorqueCeiling);
      torqueFactor = lowPunch;
    } else {
      // Multi-speed combustion gearbox (4 / 5 / 6 gears)
      if (currentForward < -0.25) {
        this.gearIndex = 0;
        this.gearLabel = 'R';
        const revRatio = clamp(speedAbs / Math.max(1, h.maxReverseSpeed), 0, 1);
        const revRpm = h.idleRpm + revRatio * (h.redlineRpm - h.idleRpm) * 0.62;
        this.currentRpm += (revRpm - this.currentRpm) * Math.min(1, fixedDt * 12);
        torqueFactor = 0.85;
      } else {
        if (this.gearIndex < 1) this.gearIndex = 1;
        const gearScale = 1 + (boostRatio - 1) * 0.55;
        const curTop = h.gearSpeedTops[this.gearIndex - 1] * gearScale * surfaceMod.topSpeedMult;
        const prevTop =
          this.gearIndex > 1
            ? h.gearSpeedTops[this.gearIndex - 2] * gearScale * surfaceMod.topSpeedMult
            : 0;

        // Upshift near redline when accelerating
        if (
          this.shiftTimer <= 0 &&
          this.gearIndex < h.gearCount &&
          currentForward >= curTop * 0.94 &&
          effectiveThrottle > 0.12
        ) {
          this.gearIndex += 1;
          this.shiftTimer = h.shiftDurationSec;
          this.shiftKickPulse = h.shiftKickStrength;
          this.camShiftShakeTimer = 0.14;
          // Crisp RPM drop & shift torque kick into suspension pitch!
          this.currentRpm = Math.max(h.idleRpm + 900, this.currentRpm * 0.66);
          this.pitchVel -= h.shiftKickStrength * 0.36;
        } else if (
          this.shiftTimer <= 0 &&
          this.gearIndex > 1 &&
          currentForward < prevTop * 0.72
        ) {
          // Smooth downshift with hysteresis
          this.gearIndex -= 1;
          this.currentRpm = Math.min(h.redlineRpm * 0.88, this.currentRpm * 1.24);
        }

        const nextGearTop =
          h.gearSpeedTops[this.gearIndex - 1] * gearScale * surfaceMod.topSpeedMult;
        const gearFloor = this.gearIndex > 1 ? h.gearSpeedTops[this.gearIndex - 2] * 0.48 : 0;
        const gearSpan = Math.max(2.5, nextGearTop - gearFloor);
        const inGearFrac = clamp((currentForward - gearFloor) / gearSpan, 0, 1.04);
        const clutchLaunchSlip =
          Math.max(0, 1 - speedAbs / 3.2) * Math.max(0, effectiveThrottle) * 0.18;

        const targetRpm =
          this.shiftTimer > 0
            ? h.idleRpm + (h.redlineRpm - h.idleRpm) * clamp(inGearFrac * 0.78, 0.22, 0.72)
            : h.idleRpm +
              (h.redlineRpm - h.idleRpm) *
                clamp(
                  inGearFrac * 0.99 + clutchLaunchSlip + (this.driftActive ? 0.1 : 0),
                  0,
                  1
                );

        const rpmLerp = this.shiftTimer > 0 ? 22 : 16;
        this.currentRpm += (targetRpm - this.currentRpm) * Math.min(1, fixedDt * rpmLerp);

        const rpmBand = clamp(
          (this.currentRpm - h.idleRpm) / Math.max(1, h.redlineRpm - h.idleRpm),
          0,
          1
        );
        const gearMult = h.gearTorqueMults[this.gearIndex - 1] ?? 0.5;
        const curveMult = 0.82 + 0.28 * Math.sin(rpmBand * Math.PI);
        const lowPunch =
          1 + h.lowSpeedTorqueBoost * Math.max(0, 1 - speedAbs / h.lowSpeedTorqueCeiling);
        torqueFactor = gearMult * curveMult * lowPunch;

        if (this.shiftTimer > 0) {
          // Brief torque cut during gear change creates authentic manual/DCT cadence
          torqueFactor *= 0.32;
        }

        this.gearLabel =
          speedAbs < 0.25 && Math.abs(effectiveThrottle) < 0.05
            ? 'P'
            : (String(this.gearIndex) as VehicleGearLabel);
      }
    }

    this.rpmNormalized = clamp(this.currentRpm / Math.max(1, h.redlineRpm), 0, 1);

    // -----------------------------------------------------------------------
    // 6. Drift State Detection (RWD / AWD Controlled Slide vs Straight Brake)
    // -----------------------------------------------------------------------
    const footBraking =
      input.brake || (effectiveThrottle < -0.1 && currentForward > 0.65);

    const steerThreshold = isTouchInput ? 0.12 : 0.15;
    const canTouchPreDrift =
      isTouchInput &&
      h.driftCapable &&
      input.handbrake &&
      !input.brake &&
      !touchHandbrakeReversing &&
      currentForward >= h.driftMinSpeedMs;

    if (canTouchPreDrift && Math.abs(this.smoothedSteer) <= steerThreshold && !this.driftActive) {
      this.touchDriftGraceTimer = Math.min(0.4, this.touchDriftGraceTimer + fixedDt);
    } else {
      this.touchDriftGraceTimer = 0;
    }

    // 0.26s pre-input grace so tapping Drift slightly before steering glides into drift instead of locking brakes
    const touchInDriftPreInputGrace =
      canTouchPreDrift && this.touchDriftGraceTimer > 0 && this.touchDriftGraceTimer < 0.26;

    const wantsDriftEntry =
      h.driftCapable &&
      input.handbrake &&
      !input.brake &&
      !touchHandbrakeReversing &&
      currentForward >= h.driftMinSpeedMs &&
      (Math.abs(this.smoothedSteer) > steerThreshold || this.driftActive);

    const prevSlipDeg =
      speedAbs > 2.5
        ? Math.abs((Math.atan2(currentLateral, Math.max(2.0, speedAbs)) * 180) / Math.PI)
        : 0;

    if (wantsDriftEntry) {
      this.driftActive = true;
    } else if (
      this.driftActive &&
      (!h.driftCapable ||
        currentForward < h.driftMinSpeedMs * 0.58 ||
        footBraking ||
        (!input.handbrake && prevSlipDeg < 6.5))
    ) {
      this.driftActive = false;
    }

    // Emergency braking applies when foot brake is pressed OR straight-line handbrake without drifting
    const emergencyBrake =
      input.brake ||
      (input.handbrake &&
        !this.driftActive &&
        !touchInDriftPreInputGrace &&
        !touchHandbrakeReversing);
    this.isBrakingState = emergencyBrake || footBraking;

    // Touch-only: keep momentum alive during an active drift even if the right thumb lifted off the gas pedal.
    const driveThrottle =
      isTouchInput && this.driftActive && input.handbrake && !footBraking && effectiveThrottle < 0.76
        ? 0.76
        : touchInDriftPreInputGrace
          ? 0
          : effectiveThrottle;

    // -----------------------------------------------------------------------
    // 7. Longitudinal Dynamics (Accel / Brake / Coasting / Surface Drag)
    // -----------------------------------------------------------------------
    let nextSpeed = currentForward;
    this.throttleLoad = 0;

    if (emergencyBrake || footBraking) {
      const decel = h.brakeDecel * surfaceMod.brakeMult * fixedDt;
      if (Math.abs(nextSpeed) <= decel) {
        nextSpeed = 0;
      } else {
        nextSpeed -= Math.sign(nextSpeed) * decel;
      }
    } else if (driveThrottle > 0.02) {
      this.throttleLoad = driveThrottle;
      const boostMult = input.boost ? h.boostAccelMult : 1.0;
      const driveAcc =
        driveThrottle * h.driveAccel * torqueFactor * boostMult * surfaceMod.accelMult;
      const aeroDecel = h.aeroDrag * nextSpeed * Math.abs(nextSpeed);
      const driftScrub = this.driftActive ? 1.85 : 0;
      const slopeForce = -Math.sin(this.groundSlopeRad) * 9.8;

      if (nextSpeed > effTopSpeed) {
        // Gently scrub excess speed when leaving Boost or entering grass/gravel
        const excessDrag = (nextSpeed - effTopSpeed) * 2.4 + 2.2;
        nextSpeed = Math.max(effTopSpeed, nextSpeed - excessDrag * fixedDt);
      } else {
        nextSpeed = Math.min(
          effTopSpeed,
          nextSpeed + (driveAcc - aeroDecel - driftScrub + slopeForce) * fixedDt
        );
      }
    } else if (driveThrottle < -0.02) {
      this.throttleLoad = Math.abs(driveThrottle) * 0.7;
      const revAcc = driveThrottle * h.driveAccel * 0.72 * surfaceMod.accelMult;
      nextSpeed = Math.max(-h.maxReverseSpeed, nextSpeed + revAcc * fixedDt);
    } else {
      // Natural inertia-weighted coasting (Bus glides long, E-scooter slows smoothly)
      const surfaceRollExtra = (1 - surfaceMod.topSpeedMult) * 1.9;
      const coastDecay = Math.exp(-(h.coastDrag + surfaceRollExtra) * fixedDt);
      nextSpeed *= coastDecay;
      if (Math.abs(nextSpeed) < 0.08) nextSpeed = 0;
    }

    // Smoothly cap top speed in drift so slide stays controllable (PC coast-drift behavior preserved)
    if (!isTouchInput && this.driftActive && input.handbrake && input.throttle <= 0.05) {
      nextSpeed = Math.max(0, nextSpeed - h.brakeDecel * 0.28 * fixedDt);
    }

    this.prevForwardSpeed = this.forwardSpeed;
    this.forwardSpeed = nextSpeed;
    this.longAccel = clamp((nextSpeed - this.prevForwardSpeed) / fixedDt, -30, 22);
    this.distanceTraveled += Math.abs(nextSpeed) * fixedDt;

    // -----------------------------------------------------------------------
    // 7. Ackermann Bicycle Steering + Controllable Drift + Anti-Spin Stabilizer
    // -----------------------------------------------------------------------
    const speedFrac = clamp(Math.abs(nextSpeed) / Math.max(1, h.maxForwardSpeed), 0, 1.15);
    const speedSteerReduction = 1 - h.highSpeedSteerDamp * Math.min(1, speedFrac * speedFrac);
    const maxSteerRad = (h.maxSteerDeg * Math.PI) / 180;
    const frontSteerRad = this.smoothedSteer * maxSteerRad * speedSteerReduction;

    // Surface understeer factor (convertible pushes slightly on grass, SUV stays planted)
    const gripTurnFactor = 0.78 + 0.22 * surfaceMod.gripMult;
    let yawRate =
      Math.abs(nextSpeed) > 0.08
        ? -(nextSpeed / h.wheelbaseM) * Math.tan(frontSteerRad) * gripTurnFactor
        : 0;

    // Limit extreme low-speed/high-speed yaw spikes from VehicleRegistry visual spec
    const maxYawRate = this.spec.maxYawRate;
    yawRate = clamp(yawRate, -maxYawRate, maxYawRate);

    if (this.driftActive) {
      // Boost turn-in authority to kick rear end out cleanly
      yawRate *= h.driftYawBoost;

      // Anti-spin counter-steer stabilizer: keeps slip angle right inside the sweet spot!
      const signedSlipRad = Math.atan2(currentLateral, Math.max(2.5, Math.abs(nextSpeed)));
      const signedSlipDeg = (signedSlipRad * 180) / Math.PI;
      const absSlipDeg = Math.abs(signedSlipDeg);
      if (absSlipDeg > h.driftTargetSlipDeg) {
        const excessRad = ((absSlipDeg - h.driftTargetSlipDeg) * Math.PI) / 180;
        // Slip to the right (+lateral) happens during left turn (+yawRate) -> stabilize yawRate toward 0
        yawRate -= Math.sign(signedSlipRad) * excessRad * h.driftStabilizer;
      }
      yawRate = clamp(yawRate, -maxYawRate * 1.25, maxYawRate * 1.25);
    }

    const yawDelta = yawRate * fixedDt;
    this.yaw += yawDelta;

    // Re-project world velocity into NEW heading frame (authentic lateral drift momentum!)
    const newFwdX = -Math.sin(this.yaw);
    const newFwdZ = -Math.cos(this.yaw);
    const newRightX = Math.cos(this.yaw);
    const newRightZ = -Math.sin(this.yaw);

    const projectedLat = linvel.x * newRightX + linvel.z * newRightZ;
    const baseLatGrip = this.driftActive ? h.driftLateralGrip : h.lateralGrip;
    const effectiveLatGrip = baseLatGrip * surfaceMod.gripMult;
    let nextLateral = projectedLat * Math.exp(-effectiveLatGrip * fixedDt);

    // During active drift, feed subtle progressive rear-kick velocity so the slide looks & feels silky
    if (this.driftActive && Math.abs(this.smoothedSteer) > 0.12 && nextSpeed > 4.0) {
      const targetLat =
        -Math.sign(this.smoothedSteer) *
        Math.min(nextSpeed * 0.56, nextSpeed * Math.tan((h.driftTargetSlipDeg * Math.PI) / 180));
      nextLateral += (targetLat - nextLateral) * Math.min(1, fixedDt * 2.8);
    }

    if (Math.abs(nextLateral) < 0.02) nextLateral = 0;
    this.lateralSpeed = nextLateral;

    // Drift angle & slip intensity (drives tire smoke, skidmarks, HUD & M4 tire screech)
    const rawSlipRad =
      Math.abs(nextSpeed) > 1.8
        ? Math.atan2(nextLateral, Math.max(2.0, Math.abs(nextSpeed)))
        : 0;
    this.driftAngleDeg = Number(((Math.abs(rawSlipRad) * 180) / Math.PI).toFixed(1));

    let slip = 0;
    if (this.driftActive) {
      slip = clamp(0.42 + (this.driftAngleDeg - 6) / 28, 0.35, 1.0);
    } else if (
      emergencyBrake &&
      Math.abs(nextSpeed) > 8.0 &&
      this.descriptor.capabilities.brakeLockupSkid
    ) {
      // Heavy emergency brake lockup skid
      slip = clamp((Math.abs(nextSpeed) - 8.0) / 16.0, 0.25, 0.85);
    } else if (
      (this.currentSurface === 'grass' || this.currentSurface === 'gravel') &&
      Math.abs(nextSpeed) > 9.0 &&
      (Math.abs(this.smoothedSteer) > 0.45 || input.boost)
    ) {
      // Off-road gravel/grass roost dust
      slip = clamp(0.28 + Math.abs(this.smoothedSteer) * 0.35, 0.22, 0.65);
    }
    this.slipIntensity = slip;

    // Write final linear velocity & locked upright heading to Rapier body.
    // When climbing a low curb/plaza lip (<= 0.28m) while moving, apply smooth upward assist
    // so rounded chassis edges glide cleanly onto the raised deck without killing momentum.
    let targetVy = Math.min(linvel.y, 1.6);
    if (climbableStep && Math.abs(nextSpeed) > 0.35) {
      const liftVy = clamp(climbStepDeltaM * 18.0 + 0.85, 1.35, 4.2);
      targetVy = Math.max(targetVy, liftVy);
    }
    this.body.setLinvel(
      {
        x: newFwdX * nextSpeed + newRightX * nextLateral,
        y: targetVy,
        z: newFwdZ * nextSpeed + newRightZ * nextLateral,
      },
      true
    );
    const half = this.yaw * 0.5;
    this.body.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

    // -----------------------------------------------------------------------
    // 8. 2nd-Order Spring-Damper Independent Suspension (Roll, Pitch, Heave)
    // -----------------------------------------------------------------------
    // Lateral acceleration: positive when steering RIGHT (pushes cars outward LEFT -> +rotation.z;
    // e-scooter rollDirection=-1 leans INWARD RIGHT -> -rotation.z up to -24°!)
    const latAccel = nextSpeed * -yawRate;
    const maxRollRad = (h.maxRollDeg * Math.PI) / 180;
    const targetRollRad = clamp(
      ((h.rollDirection * latAccel * h.rollPerLatG) * Math.PI) / 180,
      -maxRollRad,
      maxRollRad
    );

    const maxPitchRad = (h.maxPitchDeg * Math.PI) / 180;
    // Positive rotation.x lifts nose UP (launch squat); negative dives nose DOWN (brake dive)
    const accelPitchRad = clamp(
      ((this.longAccel * h.pitchPerLongG) * Math.PI) / 180,
      -maxPitchRad,
      maxPitchRad
    );
    const targetPitchRad = clamp(
      accelPitchRad + this.groundSlopeRad * 0.82,
      -maxPitchRad - 0.28,
      maxPitchRad + 0.28
    );

    // Road micro-undulations & discrete speed-bump / ramp impulses
    const speedFactor = clamp(Math.abs(nextSpeed) / 9.0, 0, 1.4);
    let bumpImpulse = 0;

    // Crossing onto a speedbump strip injects a crisp suspension thump!
    if (this.currentSurface === 'speedbump' && this.lastBumpSurface !== 'speedbump') {
      bumpImpulse += 1.65 * speedFactor * h.bumpCompliance;
      this.pitchVel += 0.85 * speedFactor * h.bumpCompliance;
    }
    this.lastBumpSurface = this.currentSurface;

    // Real physical ground elevation step changes (ramps / curbs / moguls)
    if (Math.abs(verticalStepDelta) > 0.012 && Math.abs(verticalStepDelta) < 0.65) {
      bumpImpulse += clamp(verticalStepDelta * 12.0, -1.8, 1.8) * h.bumpCompliance;
    }

    // Continuous procedural surface chatter (grass/gravel/granite/speedbump)
    const waveA = Math.sin(this.distanceTraveled * surfaceMod.bumpFreq * Math.PI * 2);
    const waveB = Math.sin(this.distanceTraveled * surfaceMod.bumpFreq * 2.37 * Math.PI * 2 + 1.3);
    const targetHeave = clamp(
      (waveA * 0.65 + waveB * 0.35) *
        surfaceMod.bumpStrength *
        0.11 *
        h.bumpCompliance *
        speedFactor,
      -h.heaveMaxTravelM,
      h.heaveMaxTravelM
    );
    const bumpRollRipple =
      (waveB * 0.018) * surfaceMod.bumpStrength * h.bumpCompliance * speedFactor;

    // Integrate 2nd-order spring-damper ODEs
    const rollAcc =
      h.rollStiffness * (targetRollRad + bumpRollRipple - this.rollPos) -
      h.rollDamping * this.rollVel;
    this.rollVel += rollAcc * fixedDt;
    this.rollPos = clamp(this.rollPos + this.rollVel * fixedDt, -maxRollRad * 1.15, maxRollRad * 1.15);

    const pitchAcc =
      h.pitchStiffness * (targetPitchRad - this.pitchPos) -
      h.pitchDamping * this.pitchVel;
    this.pitchVel += pitchAcc * fixedDt;
    this.pitchPos = clamp(
      this.pitchPos + this.pitchVel * fixedDt,
      -maxPitchRad - 0.32,
      maxPitchRad + 0.32
    );

    const heaveAcc =
      h.heaveStiffness * (targetHeave - this.heavePos) -
      h.heaveDamping * this.heaveVel;
    this.heaveVel += (heaveAcc + bumpImpulse * 14.0) * fixedDt;
    this.heavePos = clamp(
      this.heavePos + this.heaveVel * fixedDt,
      -h.heaveMaxTravelM,
      h.heaveMaxTravelM
    );

    // -----------------------------------------------------------------------
    // 9. Emit Rear Tire Smoke & Ground Skidmarks into Shared FX Layer
    // -----------------------------------------------------------------------
    if (this.effectsLayer) {
      if (this.slipIntensity >= 0.16 && Math.abs(nextSpeed) > 2.2) {
        const rearAxleOffset = h.wheelbaseM * 0.48;
        const halfTrack = this.spec.rearHalfTrackM;
        const rearCenterX = prePos.x - newFwdX * rearAxleOffset;
        const rearCenterZ = prePos.z - newFwdZ * rearAxleOffset;
        const leftW: Vec3Tuple = [
          rearCenterX - newRightX * halfTrack,
          groundY,
          rearCenterZ - newRightZ * halfTrack,
        ];
        const rightW: Vec3Tuple = [
          rearCenterX + newRightX * halfTrack,
          groundY,
          rearCenterZ + newRightZ * halfTrack,
        ];
        this.effectsLayer.emitWheelSlip(
          fixedDt,
          leftW,
          rightW,
          this.slipIntensity,
          this.currentSurface,
          [newFwdX * nextSpeed + newRightX * nextLateral, 0, newFwdZ * nextSpeed + newRightZ * nextLateral]
        );
      } else {
        this.effectsLayer.breakSkidRibbon();
      }
    }
  }

  public capturePostPhysicsStep(): void {
    if (!this.body) return;
    const pos = this.body.translation();
    this.currPhysPos.set(pos.x, pos.y, pos.z);
    this.currPhysYaw = this.yaw;
  }

  public syncVisual(dt: number, alpha: number, input: InputState): void {
    const clampedDt = Math.min(dt, 0.05);
    const t = Math.max(0, Math.min(1, alpha));
    if (this.body) {
      const ix = this.prevPhysPos.x + (this.currPhysPos.x - this.prevPhysPos.x) * t;
      const iy = this.prevPhysPos.y + (this.currPhysPos.y - this.prevPhysPos.y) * t;
      const iz = this.prevPhysPos.z + (this.currPhysPos.z - this.prevPhysPos.z) * t;
      const yawDiff = Math.atan2(
        Math.sin(this.currPhysYaw - this.prevPhysYaw),
        Math.cos(this.currPhysYaw - this.prevPhysYaw)
      );
      const iyaw = this.prevPhysYaw + yawDiff * t;
      this.root.position.set(ix, Math.max(this.floorY, iy - this.spec.halfExtents[1]), iz);
      this.root.rotation.set(0, iyaw, 0);
    }
    this.updateVisualAnimations(clampedDt, input);
  }

  public updateInWorld(dt: number, input: InputState): void {
    const clampedDt = Math.min(dt, 0.05);
    this.stepPhysicsControl(clampedDt, input);
    this.capturePostPhysicsStep();
    this.syncVisual(clampedDt, 1, input);
  }

  public updateInTunnel(
    dt: number,
    input: InputState,
    lateralLimit = 2.4,
    cruiseSpeedMs = 34
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    this.forwardSpeed = cruiseSpeedMs;
    this.currentSurface = 'asphalt';
    this.driftActive = false;
    this.slipIntensity = 0;
    this.isBrakingState = false;
    this.gearLabel =
      this.handling.gearCount === 0
        ? 'E'
        : (String(Math.max(1, this.handling.gearCount - 1)) as VehicleGearLabel);
    this.rpmNormalized = 0.72;
    this.currentRpm = this.handling.redlineRpm * 0.72;

    const nextX = clamp(
      this.root.position.x + input.steer * 6.5 * clampedDt,
      -lateralLimit,
      lateralLimit
    );
    this.root.position.set(nextX, 0, 0);
    this.yaw = -input.steer * 0.08;
    this.root.rotation.set(0, this.yaw, 0);
    this.rollPos = input.steer * this.spec.tunnelRollFactor;
    this.pitchPos = 0;
    this.heavePos = Math.sin(performance.now() * 0.012) * 0.015;

    this.updateVisualAnimations(clampedDt, input);
  }

  private updateBrakeLightVisual(braking: boolean): void {
    this.brakeLightMat.color.setHex(braking ? 0xff2233 : 0x5c1116);
    this.brakeGlowMesh.visible = braking;
    (this.brakeGlowMesh.material as THREE.MeshBasicMaterial).opacity = braking ? 0.42 : 0;
  }

  private updateVisualAnimations(dt: number, input: InputState): void {
    const wheelRadius = this.spec.wheelRadiusM;
    this.wheelSpin -= (this.forwardSpeed * dt) / wheelRadius;
    for (const w of this.wheels) {
      w.rotation.x = this.wheelSpin;
    }

    const maxVisualSteer = this.kind === 'escooter' ? 0.30 : 0.46;
    const targetSteerAngle = -this.smoothedSteer * maxVisualSteer;
    this.visualSteerAngle += (targetSteerAngle - this.visualSteerAngle) * Math.min(1, dt * 14);
    for (const pivot of this.frontWheelPivots) {
      pivot.rotation.y = this.visualSteerAngle;
    }

    // Apply 2nd-order spring-damper suspension directly to chassisGroup
    this.chassisGroup.rotation.z = this.rollPos;
    this.chassisGroup.rotation.x = this.pitchPos;
    this.chassisGroup.position.y = this.heavePos;

    // Brake taillights highlight
    this.updateBrakeLightVisual(this.isBrakingState);

    if (input.horn && !this.hornWasDown) {
      this.triggerHorn();
    }
    this.hornWasDown = input.horn;

    if (this.hornWaveTimer > 0) {
      this.hornWaveTimer = Math.max(0, this.hornWaveTimer - dt);
      const t = 1 - this.hornWaveTimer / 0.55;
      const scale = 1 + t * 5.0;
      this.hornWaveRing.visible = true;
      this.hornWaveRing.scale.setScalar(scale);
      (this.hornWaveRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    } else {
      this.hornWaveRing.visible = false;
      (this.hornWaveRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  }

  public setHornHandler(handler: ((kind: VehicleKind, freqs: number[]) => void) | null): void {
    this.hornHandler = handler;
  }

  public triggerHorn(): void {
    this.hornWaveTimer = 0.55;
    if (this.hornHandler) {
      this.hornHandler(this.kind, this.spec.hornFreqs);
      return;
    }
    try {
      if (typeof window === 'undefined') return;
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtor();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime;
      for (const freq of this.spec.hornFreqs) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = this.kind === 'escooter' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
      }
    } catch {
      // Ignore audio autoplay blocks gracefully
    }
  }

  public updateChaseCamera(
    camera: THREE.PerspectiveCamera,
    dt: number,
    cameraState: CameraOrbitState,
    inTunnel: boolean,
    physics?: PhysicsWorld | null,
    isBoosting = false
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const h = this.handling;
    const speedRatio = clamp(Math.abs(this.forwardSpeed) / Math.max(1, h.boostSpeed), 0, 1);

    if (inTunnel) {
      const baseDist = Math.min(8.2, this.spec.cameraDist) + speedRatio * 0.6;
      const backX = Math.sin(this.yaw);
      const backZ = Math.cos(this.yaw);
      const desiredPos = new THREE.Vector3(
        this.root.position.x + backX * baseDist,
        this.root.position.y + 3.2,
        this.root.position.z + backZ * baseDist
      );
      const desiredLook = new THREE.Vector3(
        this.root.position.x - Math.sin(this.yaw) * 16,
        this.root.position.y + 1.5,
        this.root.position.z - Math.cos(this.yaw) * 16
      );
      if (!this.cameraSnapped) {
        this.camCurrentPos.copy(desiredPos);
        this.camCurrentLook.copy(desiredLook);
        this.cameraSnapped = true;
      } else {
        this.camCurrentPos.lerp(desiredPos, 1 - Math.exp(-12 * clampedDt));
        this.camCurrentLook.lerp(desiredLook, 1 - Math.exp(-11 * clampedDt));
      }
      camera.position.copy(this.camCurrentPos);
      camera.lookAt(this.camCurrentLook);
      if (Math.abs(camera.fov - 64) > 0.05) {
        camera.fov += (64 - camera.fov) * Math.min(1, clampedDt * 6);
        camera.updateProjectionMatrix();
      }
      return;
    }

    // Per-vehicle Camera Juice:
    // 1. Launch / Acceleration pullback (visceral torque push-back feel)
    const accelNorm = clamp(this.longAccel / Math.max(4, h.driveAccel), -0.75, 1.3);
    const targetPullback = accelNorm * h.cameraLaunchPullbackM;
    this.camLaunchPullback +=
      (targetPullback - this.camLaunchPullback) * (1 - Math.exp(-7.5 * clampedDt));

    // 2. Elastic Boost FOV spring (overshoots subtly on Boost ignition!)
    const boostTarget = isBoosting && this.forwardSpeed > 2.5 ? 1.0 : 0.0;
    const fovSpringAcc = 48 * (boostTarget - this.camBoostFovPos) - 8.5 * this.camBoostFovVel;
    this.camBoostFovVel += fovSpringAcc * clampedDt;
    this.camBoostFovPos = clamp(this.camBoostFovPos + this.camBoostFovVel * clampedDt, -0.1, 1.35);

    // 3. Gear-shift micro-shake & road bump subtle cabin rumble
    if (this.camShiftShakeTimer > 0) {
      this.camShiftShakeTimer = Math.max(0, this.camShiftShakeTimer - clampedDt);
    }
    const shiftShakeAmp =
      (this.camShiftShakeTimer / 0.14) * h.cameraShiftShake;
    const shakeY =
      shiftShakeAmp > 0.001
        ? Math.sin(this.camShiftShakeTimer * 120) * shiftShakeAmp
        : 0;

    // 4. Drift lateral look-ahead
    const driftDir = this.driftActive ? Math.sign(this.lateralSpeed) : 0;
    const targetDriftLook = driftDir * h.cameraDriftLookOffset * clamp(this.driftAngleDeg / 28, 0, 1);
    this.camDriftLookX +=
      (targetDriftLook - this.camDriftLookX) * (1 - Math.exp(-6.5 * clampedDt));

    const yaw = cameraState.yaw;
    const pitch = cameraState.pitch;
    const targetDist =
      (this.spec.cameraDist + speedRatio * 1.9 + this.camLaunchPullback) * cameraState.zoom;

    const pivotX = this.root.position.x;
    const pivotY = this.root.position.y + 1.65 + this.heavePos * 0.45;
    const pivotZ = this.root.position.z;

    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const dirX = Math.sin(yaw) * cosP;
    const dirY = sinP;
    const dirZ = Math.cos(yaw) * cosP;

    let allowedDist = targetDist;
    if (physics) {
      const rawTarget: Vec3Tuple = [
        pivotX + dirX * targetDist,
        pivotY + dirY * targetDist,
        pivotZ + dirZ * targetDist,
      ];
      const hitDist = physics.castCameraRay([pivotX, pivotY, pivotZ], rawTarget, this.body);
      if (hitDist !== null) {
        allowedDist = Math.max(2.2, hitDist - 0.45);
      }
    }

    if (!this.cameraSnapped) {
      this.camCurrentDist = allowedDist;
    } else if (allowedDist < this.camCurrentDist) {
      this.camCurrentDist += (allowedDist - this.camCurrentDist) * Math.min(1, clampedDt * 26);
    } else {
      this.camCurrentDist += (allowedDist - this.camCurrentDist) * (1 - Math.exp(-7 * clampedDt));
    }

    const camRightX = Math.cos(yaw);
    const camRightZ = -Math.sin(yaw);

    const desiredPos = new THREE.Vector3(
      pivotX + dirX * this.camCurrentDist,
      Math.max(this.root.position.y + 0.65, pivotY + dirY * this.camCurrentDist + 0.6) + shakeY,
      pivotZ + dirZ * this.camCurrentDist
    );

    const desiredLook = new THREE.Vector3(
      pivotX - Math.sin(yaw) * 4.5 + camRightX * this.camDriftLookX,
      pivotY + 0.35 - sinP * 1.1 + shakeY * 0.5,
      pivotZ - Math.cos(yaw) * 4.5 + camRightZ * this.camDriftLookX
    );

    if (!this.cameraSnapped) {
      this.camCurrentPos.copy(desiredPos);
      this.camCurrentLook.copy(desiredLook);
      this.cameraSnapped = true;
    } else {
      const posSmooth = 1 - Math.exp(-h.cameraPosLag * clampedDt);
      const lookSmooth = 1 - Math.exp(-h.cameraLookLag * clampedDt);
      this.camCurrentPos.lerp(desiredPos, posSmooth);
      this.camCurrentLook.lerp(desiredLook, lookSmooth);
    }

    camera.position.copy(this.camCurrentPos);
    camera.lookAt(this.camCurrentLook);

    const targetFov =
      h.cameraBaseFov +
      speedRatio * h.cameraSpeedFovGain +
      this.camBoostFovPos * h.cameraBoostFovBonus;
    if (Math.abs(camera.fov - targetFov) > 0.04) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, clampedDt * 8.5);
      camera.updateProjectionMatrix();
    }
  }

  public snapCameraNextFrame(): void {
    this.cameraSnapped = false;
  }

  public seedCameraPosition(pos: THREE.Vector3): void {
    this.camCurrentPos.copy(pos);
    this.cameraSnapped = true;
  }

  public getTelemetry(
    input: InputState,
    nearestPortal: VehicleTelemetry['nearestPortal'],
    inTunnel: boolean
  ): VehicleTelemetry {
    const speedKmh = Math.round(Math.abs(this.forwardSpeed) * 3.6);
    const headingDeg = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;

    return {
      mode: inTunnel ? 'tunnel' : 'driving',
      activeVehicleId: this.id,
      activeVehicleName: this.displayName,
      activeVehicleKind: this.kind,
      nearbyVehicle: null,
      nearbyInteractable: null,
      speedKmh,
      gear: inTunnel ? this.gearLabel : this.gearLabel,
      rpmNormalized: Number(this.rpmNormalized.toFixed(3)),
      headingDeg: Math.round(headingDeg),
      position: this.getPosition(),
      isBoosting: input.boost && this.forwardSpeed > 2,
      isHonking: this.hornWaveTimer > 0.05,
      isAutopilot: input.source === 'autopilot',
      nearestPortal,
      rpm: Math.round(this.currentRpm),
      idleRpm: this.handling.idleRpm,
      redlineRpm: this.handling.redlineRpm,
      gearIndex: this.gearIndex,
      maxGear: this.handling.gearCount,
      isDrifting: this.driftActive,
      driftAngleDeg: this.driftAngleDeg,
      slipRatio: Number(this.slipIntensity.toFixed(2)),
      surfaceKind: this.currentSurface,
      handlingTag: this.handling.handlingTag,
      isBraking: this.isBrakingState,
      throttleLoad: Number(this.throttleLoad.toFixed(2)),
      shiftKick: Number(this.shiftKickPulse.toFixed(2)),
      // Normalized 0..1 suspension travel (aligns M3 heave meters with M4 thump threshold!)
      suspensionCompression: Number(
        clamp(Math.abs(this.heavePos) / Math.max(0.05, this.handling.heaveMaxTravelM), 0, 1).toFixed(3)
      ),
    };
  }

  public dispose(): void {
    this.detachFromPhysics();
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    StyleUnifier.disposeSubtree(this.root);
  }
}
