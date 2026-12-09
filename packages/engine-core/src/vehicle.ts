import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type {
  InputState,
  Vec3Tuple,
  VehicleKind,
  VehicleTelemetry,
} from '@guanglv/shared-protocol';
import { AssetKit, CC0_ASSETS } from './asset-kit';
import type { CameraOrbitState } from './input-manager';
import { GUANGLV_PALETTE } from './palette';
import { PhysicsWorld } from './physics';
import { StyleUnifier } from './style-unifier';

export interface VehicleConfig {
  id?: string;
  kind?: VehicleKind;
  name?: string;
  bodyColor?: number;
  accentColor?: number;
  maxForwardSpeed?: number; // m/s
  boostSpeed?: number; // m/s
  maxReverseSpeed?: number; // m/s
  acceleration?: number;
  turnRate?: number;
}

interface VehiclePresetSpec {
  defaultName: string;
  modelUrl?: string;
  targetLengthMeters: number;
  halfExtents: Vec3Tuple;
  maxForwardSpeed: number;
  boostSpeed: number;
  maxReverseSpeed: number;
  acceleration: number;
  turnRate: number;
  cameraDist: number;
  cameraHeight: number;
  headlightZ: number;
  headlightY: number;
  headlightSpreadX: number;
  hornFreqs: number[];
  openRider: boolean;
  riderOffset: Vec3Tuple;
  exitSideOffset: number;
}

const VEHICLE_PRESETS: Record<VehicleKind, VehiclePresetSpec> = {
  escooter: {
    defaultName: '南宁灵魂小电驴',
    targetLengthMeters: 2.05,
    halfExtents: [0.46, 0.45, 1.02],
    maxForwardSpeed: 15.5, // ~56 km/h
    boostSpeed: 21.5, // ~77 km/h
    maxReverseSpeed: 4.5,
    acceleration: 20,
    turnRate: 3.1,
    cameraDist: 6.4,
    cameraHeight: 3.0,
    headlightZ: -0.96,
    headlightY: 0.96,
    headlightSpreadX: 0,
    hornFreqs: [659.25, 880.0], // Crisp e-scooter "滴滴"
    openRider: true,
    riderOffset: [0, 0.36, 0.12],
    exitSideOffset: 1.45,
  },
  convertible: {
    defaultName: '广旅敞篷观光跑车',
    modelUrl: CC0_ASSETS.cars.sedanSports,
    targetLengthMeters: 4.45,
    halfExtents: [1.02, 0.52, 2.22],
    maxForwardSpeed: 34, // ~122 km/h
    boostSpeed: 46, // ~165 km/h
    maxReverseSpeed: 12,
    acceleration: 30,
    turnRate: 2.6,
    cameraDist: 9.8,
    cameraHeight: 4.3,
    headlightZ: -2.18,
    headlightY: 0.68,
    headlightSpreadX: 0.64,
    hornFreqs: [415.3, 523.25],
    openRider: false,
    riderOffset: [0, 0.45, 0.1],
    exitSideOffset: 2.2,
  },
  suv: {
    defaultName: '广旅越野 SUV',
    modelUrl: CC0_ASSETS.cars.suvLuxury,
    targetLengthMeters: 4.65,
    halfExtents: [1.08, 0.58, 2.32],
    maxForwardSpeed: 29, // ~104 km/h
    boostSpeed: 41, // ~148 km/h
    maxReverseSpeed: 11,
    acceleration: 25,
    turnRate: 2.35,
    cameraDist: 10.6,
    cameraHeight: 4.8,
    headlightZ: -2.26,
    headlightY: 0.82,
    headlightSpreadX: 0.68,
    hornFreqs: [349.23, 440.0],
    openRider: false,
    riderOffset: [0, 0.55, 0.1],
    exitSideOffset: 2.3,
  },
  taxi: {
    defaultName: '南宁街头出租车',
    modelUrl: CC0_ASSETS.cars.taxi,
    targetLengthMeters: 4.35,
    halfExtents: [1.0, 0.55, 2.16],
    maxForwardSpeed: 28,
    boostSpeed: 38,
    maxReverseSpeed: 10,
    acceleration: 24,
    turnRate: 2.5,
    cameraDist: 10.0,
    cameraHeight: 4.5,
    headlightZ: -2.14,
    headlightY: 0.72,
    headlightSpreadX: 0.62,
    hornFreqs: [392.0, 493.88],
    openRider: false,
    riderOffset: [0, 0.48, 0.1],
    exitSideOffset: 2.2,
  },
  bus: {
    defaultName: '广旅文旅接驳车',
    modelUrl: CC0_ASSETS.cars.delivery,
    targetLengthMeters: 5.4,
    halfExtents: [1.18, 0.72, 2.68],
    maxForwardSpeed: 24,
    boostSpeed: 33,
    maxReverseSpeed: 9,
    acceleration: 19,
    turnRate: 2.0,
    cameraDist: 12.2,
    cameraHeight: 5.5,
    headlightZ: -2.62,
    headlightY: 0.88,
    headlightSpreadX: 0.78,
    hornFreqs: [261.63, 329.63],
    openRider: false,
    riderOffset: [0, 0.65, -0.5],
    exitSideOffset: 2.5,
  },
};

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

/**
 * GTA-style Drivable Vehicle Actor supporting multiple vehicle classes (Nanning E-Scooter,
 * Sports Convertible, Guanglv SUV, Nanning Taxi, Shuttle Van/Bus).
 * Uses real CC0 Kenney GLB models for cars and a bespoke multi-part Nanning E-Scooter
 * with visible rider seating. Supports parked static collision ↔ active dynamic driving.
 */
export class VehicleActor {
  public readonly id: string;
  public readonly kind: VehicleKind;
  public readonly displayName: string;
  public readonly spec: VehiclePresetSpec;
  public readonly root = new THREE.Group();
  public readonly riderMount = new THREE.Group();

  private readonly chassisGroup = new THREE.Group();
  private readonly visualHolder = new THREE.Group();
  private readonly wheels: THREE.Object3D[] = [];
  private parkedWheelsMesh: THREE.Mesh | null = null;
  private readonly frontWheelPivots: THREE.Object3D[] = [];
  private readonly headlightCones: THREE.Mesh[] = [];
  private readonly headlightSpotLeft: THREE.SpotLight;
  private readonly headlightSpotRight: THREE.SpotLight;
  private readonly hornWaveRing: THREE.Mesh;

  private physics: PhysicsWorld | null = null;
  private body: RAPIER.RigidBody | null = null;
  private parkedBody: RAPIER.RigidBody | null = null;

  private yaw = 0;
  private forwardSpeed = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private hornWaveTimer = 0;
  private hornWasDown = false;
  private audioCtx: AudioContext | null = null;
  private movementFrozen = false;

  // Fixed-timestep pose interpolation state
  private readonly prevPhysPos = new THREE.Vector3(0, 0.55, 0);
  private readonly currPhysPos = new THREE.Vector3(0, 0.55, 0);
  private prevPhysYaw = 0;
  private currPhysYaw = 0;

  private readonly maxForwardSpeed: number;
  private readonly boostSpeed: number;
  private readonly maxReverseSpeed: number;
  private readonly acceleration: number;
  private readonly turnRate: number;

  // Chase camera smoothing vectors
  private readonly camCurrentPos = new THREE.Vector3(0, 6, 12);
  private readonly camCurrentLook = new THREE.Vector3(0, 1.5, 0);
  private camCurrentDist = 9.0;
  private cameraSnapped = false;
  private hornHandler: ((kind: VehicleKind, freqs: number[]) => void) | null = null;

  constructor(private readonly unifier: StyleUnifier, config: VehicleConfig = {}) {
    this.kind = config.kind ?? 'suv';
    this.spec = VEHICLE_PRESETS[this.kind];
    this.id = config.id ?? `veh-${this.kind}-${Math.random().toString(36).slice(2, 7)}`;
    this.displayName = config.name ?? this.spec.defaultName;

    this.maxForwardSpeed = config.maxForwardSpeed ?? this.spec.maxForwardSpeed;
    this.boostSpeed = config.boostSpeed ?? this.spec.boostSpeed;
    this.maxReverseSpeed = config.maxReverseSpeed ?? this.spec.maxReverseSpeed;
    this.acceleration = config.acceleration ?? this.spec.acceleration;
    this.turnRate = config.turnRate ?? this.spec.turnRate;
    this.camCurrentDist = this.spec.cameraDist;

    this.root.name = `vehicle-${this.id}`;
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
    this.root.add(contactShadow);

    this.riderMount.position.set(...this.spec.riderOffset);
    this.chassisGroup.add(this.riderMount);

    // Build immediate visual (bespoke Nanning e-scooter OR fallback car until GLB loads)
    if (this.kind === 'escooter') {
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

    // Tunnel headlight cones & real SpotLights
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const sides =
      this.spec.headlightSpreadX > 0
        ? [-this.spec.headlightSpreadX, this.spec.headlightSpreadX]
        : [0];
    for (const side of sides) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.05, 9, 10, 1, true), coneMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(side, this.spec.headlightY - 0.12, this.spec.headlightZ - 4.6);
      cone.visible = false;
      this.chassisGroup.add(cone);
      this.headlightCones.push(cone);
    }

    this.headlightSpotLeft = this.createHeadlightSpot(-this.spec.headlightSpreadX);
    this.headlightSpotRight = this.createHeadlightSpot(this.spec.headlightSpreadX);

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
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      }
      for (const k of Object.keys(geo.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
      }
      const list = bodyBuckets.get(mat);
      if (list) list.push(geo);
      else bodyBuckets.set(mat, [geo]);
      staticMeshesToRemove.push(obj);
    });

    // Replace individual body sub-meshes with 1 merged body mesh per material while keeping spinning wheels!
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
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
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
    const seatMat = this.unifier.getToonMaterial(0x78350f);

    // 1. Merged painted body shell (rear fairing + slanted front shield + basket accent) -> 1 DC!
    const rearShellGeo = new THREE.BoxGeometry(0.5, 0.44, 0.82);
    rearShellGeo.translate(0, 0.56, 0.44);
    const frontShieldGeo = new THREE.BoxGeometry(0.48, 0.72, 0.24);
    frontShieldGeo.rotateX(0.16);
    frontShieldGeo.translate(0, 0.72, -0.56);
    addMergedParts(this.visualHolder, bodyMat, [rearShellGeo, frontShieldGeo], true);

    // 2. Merged dark chassis (footboard deck + both tires + seat) -> 1 DC!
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

    // 3. Cute rear trunk + headlamp + wheel rims merged into 1 crisp light-ivory mesh -> 1 DC!
    const trunkGeo = new THREE.BoxGeometry(0.44, 0.34, 0.38);
    trunkGeo.translate(0, 0.94, 0.88);
    const headlampGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.14, 10);
    headlampGeo.rotateX(Math.PI / 2);
    headlampGeo.translate(0, 1.2, -0.72);
    creamGeos.push(trunkGeo, headlampGeo);
    addMergedParts(this.visualHolder, creamMat, creamGeos, false);

    // 4. Steering column + handlebars + basket + mirrors (only 2 DCs inside steerPivot!)
    const steerPivot = new THREE.Group();
    steerPivot.position.set(0, 0.98, -0.58);

    const stemGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.32, 8);
    stemGeo.translate(0, 0.14, 0);
    const handleBarGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.74, 8);
    handleBarGeo.rotateZ(Math.PI / 2);
    handleBarGeo.translate(0, 0.28, 0);
    const pivotChrome: THREE.BufferGeometry[] = [stemGeo, handleBarGeo];
    for (const sx of [-0.28, 0.28]) {
      const stalkGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.18, 6);
      stalkGeo.translate(sx, 0.37, 0);
      const mirrorGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 8);
      mirrorGeo.rotateX(Math.PI / 2);
      mirrorGeo.translate(sx, 0.45, 0);
      pivotChrome.push(stalkGeo, mirrorGeo);
    }
    addMergedParts(steerPivot, chromeMat, pivotChrome, false);

    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.26), accentMat);
    basket.position.set(0, 0.02, -0.24);
    basket.castShadow = false;
    steerPivot.add(basket);

    this.visualHolder.add(steerPivot);
    this.frontWheelPivots.push(steerPivot);

    // 5. Iconic Nanning Green E-Bike Plate (桂A·绿城) sharing one cached texture
    const plateTex = getNanningPlateTexture();
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.14),
      new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide })
    );
    plate.position.set(0, 0.56, 0.88);
    this.visualHolder.add(plate);
    void seatMat;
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
    const spot = new THREE.SpotLight(0xfff5d6, 0, 58, Math.PI * 0.28, 0.6, 1.1);
    spot.position.set(xOffset, this.spec.headlightY, this.spec.headlightZ + 0.08);
    const target = new THREE.Object3D();
    target.position.set(xOffset * 1.3, 0.3, -18);
    this.chassisGroup.add(target);
    spot.target = target;
    this.chassisGroup.add(spot);
    return spot;
  }

  /**
   * Place vehicle as a parked physical object in the world (players can walk around it and press F to enter).
   */
  public parkInWorld(physics: PhysicsWorld, position: Vec3Tuple, yaw: number): void {
    this.detachFromPhysics();
    this.physics = physics;
    this.yaw = yaw;
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    this.forwardSpeed = 0;
    this.steerAngle = 0;
    this.movementFrozen = false;
    this.chassisGroup.rotation.set(0, 0, 0);

    const he = this.spec.halfExtents;
    const bodyY = Math.max(position[1], 0) + he[1];
    this.parkedBody = physics.addStaticBoxBody(
      [position[0], bodyY, position[2]],
      he,
      yaw
    );
    this.prevPhysPos.set(position[0], bodyY, position[2]);
    this.currPhysPos.set(position[0], bodyY, position[2]);
    this.root.position.set(position[0], Math.max(0, position[1]), position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.setHeadlights(false);
    if (this.parkedWheelsMesh) {
      this.parkedWheelsMesh.visible = true;
      for (const w of this.wheels) w.visible = false;
    }
  }

  /**
   * Switch vehicle into active dynamic driving physics.
   */
  public attachToPhysics(physics: PhysicsWorld, position: Vec3Tuple, yaw: number): void {
    this.detachFromPhysics();
    this.physics = physics;
    if (this.parkedWheelsMesh) {
      this.parkedWheelsMesh.visible = false;
      for (const w of this.wheels) w.visible = true;
    }
    const he = this.spec.halfExtents;
    const bodyY = Math.max(position[1], 0) + he[1] + 0.12;
    this.body = physics.createVehicleBody(
      [position[0], bodyY, position[2]],
      yaw,
      he
    );
    this.yaw = yaw;
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    this.forwardSpeed = 0;
    this.movementFrozen = false;
    this.prevPhysPos.set(position[0], bodyY, position[2]);
    this.currPhysPos.set(position[0], bodyY, position[2]);
    this.root.position.set(position[0], Math.max(0, position[1]), position[2]);
    this.root.rotation.set(0, yaw, 0);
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
      }
    }
  }

  public teleport(position: Vec3Tuple, yaw: number, entrySpeed = 0): void {
    this.yaw = yaw;
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    this.forwardSpeed = entrySpeed;
    this.steerAngle = 0;
    const he = this.spec.halfExtents;
    const spawnY = Math.max(position[1], 0) + he[1] + 0.1;

    if (this.body) {
      const half = yaw * 0.5;
      this.body.setTranslation({ x: position[0], y: spawnY, z: position[2] }, true);
      this.body.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      this.body.setLinvel(
        { x: fwdX * entrySpeed, y: 0, z: fwdZ * entrySpeed },
        true
      );
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }

    this.prevPhysPos.set(position[0], spawnY, position[2]);
    this.currPhysPos.set(position[0], spawnY, position[2]);
    this.root.position.set(position[0], Math.max(0, position[1]), position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.cameraSnapped = false;
  }

  public getExitPosition(): Vec3Tuple {
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    // Step out on driver's left side (-right)
    const offset = this.spec.exitSideOffset;
    return [
      this.root.position.x - rightX * offset,
      Math.max(0, this.root.position.y),
      this.root.position.z - rightZ * offset,
    ];
  }

  public setHeadlights(enabled: boolean, intensity = 22): void {
    this.headlightSpotLeft.intensity = enabled ? intensity : 0;
    this.headlightSpotRight.intensity = enabled ? intensity : 0;
    for (const cone of this.headlightCones) {
      cone.visible = enabled;
    }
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

  public stepPhysicsControl(fixedDt: number, input: InputState): void {
    if (!this.body) return;

    const prePos = this.body.translation();
    this.prevPhysPos.set(prePos.x, prePos.y, prePos.z);
    this.prevPhysYaw = this.yaw;

    if (this.movementFrozen) {
      this.forwardSpeed = 0;
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    const linvel = this.body.linvel();
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const currentForward = linvel.x * fwdX + linvel.z * fwdZ;

    const targetMax = input.boost ? this.boostSpeed : this.maxForwardSpeed;
    const accel = input.boost ? this.acceleration * 1.45 : this.acceleration;

    let nextSpeed = currentForward;
    if (input.handbrake || input.brake) {
      const brakeDecel = 38 * fixedDt;
      if (Math.abs(nextSpeed) <= brakeDecel) {
        nextSpeed = 0;
      } else {
        nextSpeed -= Math.sign(nextSpeed) * brakeDecel;
      }
    } else if (Math.abs(input.throttle) > 0.02) {
      if (input.throttle > 0) {
        nextSpeed = Math.min(targetMax, nextSpeed + input.throttle * accel * fixedDt);
      } else {
        nextSpeed = Math.max(
          -this.maxReverseSpeed,
          nextSpeed + input.throttle * accel * 0.85 * fixedDt
        );
      }
    } else {
      nextSpeed *= Math.exp(-1.8 * fixedDt);
      if (Math.abs(nextSpeed) < 0.08) nextSpeed = 0;
    }

    const speedRatio = Math.min(1, Math.abs(nextSpeed) / 5.5);
    const reverseSign = nextSpeed >= -0.2 ? 1 : -1;
    const highSpeedSteerDamp = 1 - Math.min(0.4, Math.abs(nextSpeed) / 68);
    const yawDelta =
      -input.steer *
      this.turnRate *
      speedRatio *
      highSpeedSteerDamp *
      reverseSign *
      fixedDt;

    this.yaw += yawDelta;
    this.forwardSpeed = nextSpeed;

    const newFwdX = -Math.sin(this.yaw);
    const newFwdZ = -Math.cos(this.yaw);
    const lateralGrip = input.handbrake ? 0.9 : 0.72;
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const currentLateral = (linvel.x * rightX + linvel.z * rightZ) * lateralGrip;

    this.body.setLinvel(
      {
        x: newFwdX * nextSpeed + rightX * currentLateral,
        y: Math.min(linvel.y, 1.5),
        z: newFwdZ * nextSpeed + rightZ * currentLateral,
      },
      true
    );
    const half = this.yaw * 0.5;
    this.body.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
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
      this.root.position.set(ix, Math.max(0, iy - this.spec.halfExtents[1]), iz);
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
    const nextX = Math.max(
      -lateralLimit,
      Math.min(lateralLimit, this.root.position.x + input.steer * 6.5 * clampedDt)
    );
    this.root.position.set(nextX, 0, 0);
    this.yaw = -input.steer * 0.08;
    this.root.rotation.set(0, this.yaw, 0);

    this.updateVisualAnimations(clampedDt, input);
  }

  private updateVisualAnimations(dt: number, input: InputState): void {
    const wheelRadius = this.kind === 'escooter' ? 0.26 : 0.36;
    this.wheelSpin -= (this.forwardSpeed * dt) / wheelRadius;
    for (const w of this.wheels) {
      w.rotation.x = this.wheelSpin;
    }

    const targetSteerAngle = -input.steer * 0.42;
    this.steerAngle += (targetSteerAngle - this.steerAngle) * Math.min(1, dt * 12);
    for (const pivot of this.frontWheelPivots) {
      pivot.rotation.y = this.steerAngle;
    }

    // E-scooter leans playfully into corners, cars roll outward gently
    const leanFactor = this.kind === 'escooter' ? -0.18 : 0.075;
    const targetRoll = input.steer * Math.min(1, Math.abs(this.forwardSpeed) / 14) * leanFactor;
    const targetPitch =
      (input.handbrake || input.brake ? 0.04 : -input.throttle * 0.025) *
      (input.boost ? 1.45 : 1);
    this.chassisGroup.rotation.z +=
      (targetRoll - this.chassisGroup.rotation.z) * Math.min(1, dt * 10);
    this.chassisGroup.rotation.x +=
      (targetPitch - this.chassisGroup.rotation.x) * Math.min(1, dt * 10);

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

  public getForwardSpeed(): number {
    return this.forwardSpeed;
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
    physics?: PhysicsWorld | null
  ): void {
    const speedRatio = Math.min(1, Math.abs(this.forwardSpeed) / this.boostSpeed);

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
        this.camCurrentPos.lerp(desiredPos, 1 - Math.exp(-12 * dt));
        this.camCurrentLook.lerp(desiredLook, 1 - Math.exp(-11 * dt));
      }
      camera.position.copy(this.camCurrentPos);
      camera.lookAt(this.camCurrentLook);
      if (Math.abs(camera.fov - 64) > 0.05) {
        camera.fov += (64 - camera.fov) * Math.min(1, dt * 6);
        camera.updateProjectionMatrix();
      }
      return;
    }

    // Spherical free-look orbit around driving vehicle + wheel zoom + Rapier3D anti-clipping raycast
    const yaw = cameraState.yaw;
    const pitch = cameraState.pitch;
    const targetDist = (this.spec.cameraDist + speedRatio * 2.0) * cameraState.zoom;

    const pivotX = this.root.position.x;
    const pivotY = this.root.position.y + 1.65;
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
      this.camCurrentDist += (allowedDist - this.camCurrentDist) * Math.min(1, dt * 26);
    } else {
      this.camCurrentDist += (allowedDist - this.camCurrentDist) * (1 - Math.exp(-7 * dt));
    }

    const desiredPos = new THREE.Vector3(
      pivotX + dirX * this.camCurrentDist,
      Math.max(this.root.position.y + 0.65, pivotY + dirY * this.camCurrentDist + 0.6),
      pivotZ + dirZ * this.camCurrentDist
    );

    const desiredLook = new THREE.Vector3(
      pivotX - Math.sin(yaw) * 4.5,
      pivotY + 0.35 - sinP * 1.1,
      pivotZ - Math.cos(yaw) * 4.5
    );

    if (!this.cameraSnapped) {
      this.camCurrentPos.copy(desiredPos);
      this.camCurrentLook.copy(desiredLook);
      this.cameraSnapped = true;
    } else {
      const posSmooth = 1 - Math.exp(-13 * dt);
      const lookSmooth = 1 - Math.exp(-15 * dt);
      this.camCurrentPos.lerp(desiredPos, posSmooth);
      this.camCurrentLook.lerp(desiredLook, lookSmooth);
    }

    camera.position.copy(this.camCurrentPos);
    camera.lookAt(this.camCurrentLook);

    const targetFov = 56 + speedRatio * 13;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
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
    const gear: VehicleTelemetry['gear'] =
      Math.abs(this.forwardSpeed) < 0.3
        ? 'P'
        : this.forwardSpeed < -0.3
          ? 'R'
          : 'D';
    const headingDeg = (((-this.yaw * 180) / Math.PI) % 360 + 360) % 360;

    return {
      mode: inTunnel ? 'tunnel' : 'driving',
      activeVehicleId: this.id,
      activeVehicleName: this.displayName,
      activeVehicleKind: this.kind,
      nearbyVehicle: null,
      nearbyInteractable: null,
      speedKmh,
      gear,
      rpmNormalized: Math.min(1, Math.abs(this.forwardSpeed) / this.boostSpeed),
      headingDeg: Math.round(headingDeg),
      position: this.getPosition(),
      isBoosting: input.boost && this.forwardSpeed > 2,
      isHonking: this.hornWaveTimer > 0.05,
      isAutopilot: input.source === 'autopilot',
      nearestPortal,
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
