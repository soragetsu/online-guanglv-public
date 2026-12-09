import * as THREE from 'three';
import type { StyleUnifier } from './style-unifier';

export type FishingPhase =
  | 'inactive'
  | 'ready'
  | 'charging'
  | 'casting'
  | 'waiting'
  | 'biting'
  | 'reeling'
  | 'caught'
  | 'escaped';

export interface FishingHookedTarget {
  speciesId: string;
  speciesName: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary' | 'treasure';
  rarityLabel: string;
  weightKg: number;
  lengthCm: number;
  rewardCoins: number;
  difficulty: number;
  aiBehavior: 'steady' | 'dart' | 'erratic' | 'heavy' | 'float-bottle';
  bodyColor: number;
  finColor: number;
  badgeColor: string;
  icon: string;
  description: string;
  bonusVoucherTemplateId?: string;
}

export interface FishingHudSnapshot {
  active: boolean;
  pierId: string;
  pierLabel: string;
  phase: FishingPhase;
  chargePower: number; // 0..1
  castDistanceM: number;
  biteTimeLeft: number; // 0..1
  /** Tension bar (0 = bottom, 1 = top) inspired by MIT littensy/fishing-minigame */
  fishPos: number;
  barPos: number;
  barSize: number;
  captureProgress: number; // 0..1
  isBarOverlapping: boolean;
  hooked: FishingHookedTarget | null;
  statusHint: string;
  sessionCatches: number;
}

export interface FishingStartOptions {
  pierId: string;
  pierLabel: string;
  /** World standing position on the wooden pier */
  standPos: [number, number, number];
  /** Water surface elevation (Yongjiang River = -0.58) */
  waterY: number;
  /** Legacy cast direction along X (-1 casts West). Prefer `castYaw` for arbitrary pier orientation. */
  castDirX?: number;
  /** World facing yaw in radians (Three.js convention: 0 = -Z, PI/2 = -X, -PI/2 = +X, PI = +Z). */
  castYaw?: number;
  /** Provider called when a fish bites */
  rollTarget: () => FishingHookedTarget;
  /** Callbacks for SFX and catch persistence */
  onEvent?: (event: {
    type: 'cast' | 'splash' | 'nibble' | 'bite' | 'reel-tick' | 'caught' | 'escaped';
    target?: FishingHookedTarget;
  }) => void;
  onSnapshot?: (snap: FishingHudSnapshot) => void;
}

interface SplashDrop {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface RippleRing {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
}

/**
 * Real-Scene 3D Yongjiang River Fishing Controller:
 * - Renders directly inside the live Three.js world scene on the Yongjiang wooden piers
 * - Features dynamic bending carbon-bamboo rod, parabolic cast arc, catenary fishing line,
 *   buoyant red/white bobber, expanding water ripple rings, splash droplets, leaping 3D fish/bottle
 * - Combines MIT `bridge-mind/tideline` 3D casting feel + MIT `littensy/fishing-minigame` tension reel bar
 * - Disposes 100% of GPU geometries & materials on exit (0 memory leak across repeated sessions)
 */
export class YongjiangFishingController {
  private scene: THREE.Scene | null = null;
  private root: THREE.Group | null = null;

  // 3D Rig meshes
  private rodPivot: THREE.Group | null = null;
  private rodSegments: THREE.Mesh[] = [];
  private rodTipWorld = new THREE.Vector3();
  private bobberGroup: THREE.Group | null = null;
  private lineMesh: THREE.Line | null = null;
  private linePositions = new Float32Array(16 * 3);
  private fishGroup: THREE.Group | null = null;
  private fishBodyMat: THREE.MeshStandardMaterial | null = null;
  private fishFinMat: THREE.MeshStandardMaterial | null = null;
  private bottleGroup: THREE.Group | null = null;
  private splashes: SplashDrop[] = [];
  private ripples: RippleRing[] = [];
  private sharedRippleGeo: THREE.RingGeometry | null = null;
  private sharedSplashGeo: THREE.SphereGeometry | null = null;

  // Session state
  private active = false;
  private opts: FishingStartOptions | null = null;
  private phase: FishingPhase = 'inactive';
  private standPos = new THREE.Vector3(-156.2, 0.14, 34);
  private waterY = -0.58;
  private castYaw = Math.PI * 0.5;
  private castFwdX = -1;
  private castFwdZ = 0;
  private castLeftX = 0;
  private castLeftZ = 1;

  // Cast & Bite state
  private chargePower = 0;
  private chargeDir = 1;
  private castElapsed = 0;
  private castDuration = 0.72;
  private castStart = new THREE.Vector3();
  private castTarget = new THREE.Vector3();
  private castDistanceM = 12;
  private bobberPos = new THREE.Vector3();

  private waitTimer = 0;
  private nextNibbleTimer = 0;
  private nibbleDip = 0;
  private biteTimer = 0;
  private biteDuration = 1.9;
  private phaseElapsed = 0;

  // Tension minigame state (0..1 vertical track)
  private hookedTarget: FishingHookedTarget | null = null;
  private fishPos = 0.45;
  private fishVel = 0;
  private fishTargetPos = 0.55;
  private fishAiTimer = 0;
  private barPos = 0.35;
  private barVel = 0;
  private barSize = 0.28;
  private captureProgress = 0.3;
  private reelHeld = false;
  private reelTickAccum = 0;
  private sessionCatches = 0;
  private snapAccum = 0;

  // Camera smoothing
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camSeeded = false;

  public isActive(): boolean {
    return this.active;
  }

  public getPhase(): FishingPhase {
    return this.phase;
  }

  public getStandPose(): { position: [number, number, number]; yaw: number } {
    return {
      position: [this.standPos.x, this.standPos.y, this.standPos.z],
      yaw: this.castYaw,
    };
  }

  public start(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    options: FishingStartOptions,
    styleUnifier?: StyleUnifier
  ): void {
    this.stop();
    this.scene = scene;
    this.opts = options;
    this.active = true;
    this.phase = 'ready';
    this.standPos.set(options.standPos[0], options.standPos[1], options.standPos[2]);
    this.waterY = options.waterY;
    const legacyDirX = options.castDirX ?? -1;
    this.castYaw =
      options.castYaw ?? (legacyDirX < 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
    this.castFwdX = -Math.sin(this.castYaw);
    this.castFwdZ = -Math.cos(this.castYaw);
    this.castLeftX = -Math.cos(this.castYaw);
    this.castLeftZ = Math.sin(this.castYaw);
    this.chargePower = 0;
    this.chargeDir = 1;
    this.hookedTarget = null;
    this.reelHeld = false;
    this.sessionCatches = 0;
    this.camPos.copy(camera.position);
    this.camLook.set(
      this.standPos.x + this.castFwdX * 14,
      this.waterY + 0.5,
      this.standPos.z + this.castFwdZ * 14
    );
    this.camSeeded = true;

    this.build3DRig(scene);
    if (this.root && styleUnifier) {
      styleUnifier.registerDynamicSubtree(this.root);
    }
    this.emitSnapshot(true);
  }

  public stop(): void {
    if (this.root && this.scene) {
      this.scene.remove(this.root);
      this.disposeGroup(this.root);
    }
    this.root = null;
    this.rodPivot = null;
    this.rodSegments = [];
    this.bobberGroup = null;
    this.lineMesh = null;
    this.fishGroup = null;
    this.fishBodyMat = null;
    this.fishFinMat = null;
    this.bottleGroup = null;
    this.splashes = [];
    this.ripples = [];
    this.sharedRippleGeo?.dispose();
    this.sharedRippleGeo = null;
    this.sharedSplashGeo?.dispose();
    this.sharedSplashGeo = null;

    this.scene = null;
    this.active = false;
    this.phase = 'inactive';
    this.reelHeld = false;
    this.hookedTarget = null;
    this.camSeeded = false;
    this.opts?.onSnapshot?.(this.buildSnapshot());
    this.opts = null;
  }

  public startCharge(): void {
    if (!this.active) return;
    if (this.phase === 'ready' || this.phase === 'caught' || this.phase === 'escaped') {
      this.phase = 'charging';
      this.chargePower = 0.15;
      this.chargeDir = 1;
      this.hookedTarget = null;
      if (this.fishGroup) this.fishGroup.visible = false;
      if (this.bottleGroup) this.bottleGroup.visible = false;
      this.emitSnapshot(true);
    }
  }

  public releaseCast(): void {
    if (!this.active || this.phase !== 'charging') return;
    const dist = 7.5 + this.chargePower * 15.5; // 7.5m .. 23m into Yongjiang river
    this.castDistanceM = Number(dist.toFixed(1));
    this.castStart.copy(this.rodTipWorld);
    const sideJitter = (Math.random() - 0.5) * 2.4;
    this.castTarget.set(
      this.standPos.x + this.castFwdX * dist + this.castLeftX * sideJitter,
      this.waterY + 0.04,
      this.standPos.z + this.castFwdZ * dist + this.castLeftZ * sideJitter
    );
    this.castElapsed = 0;
    this.castDuration = 0.55 + this.chargePower * 0.32;
    this.phase = 'casting';
    if (this.bobberGroup) {
      this.bobberGroup.visible = true;
      this.bobberGroup.position.copy(this.castStart);
    }
    this.opts?.onEvent?.({ type: 'cast' });
    this.emitSnapshot(true);
  }

  public strikeOrInteract(): void {
    if (!this.active) return;
    if (this.phase === 'ready' || this.phase === 'caught' || this.phase === 'escaped') {
      this.startCharge();
      return;
    }
    if (this.phase === 'biting') {
      this.enterReelingPhase();
      return;
    }
    if (this.phase === 'waiting') {
      // Early pull-in cancels wait smoothly
      this.phase = 'ready';
      if (this.bobberGroup) this.bobberGroup.visible = false;
      this.emitSnapshot(true);
    }
  }

  public setReelHeld(held: boolean): void {
    this.reelHeld = held;
  }

  /** Helper for quick deterministic verification or impatient players during waiting */
  public forceBiteNow(): void {
    if (!this.active) return;
    if (this.phase === 'waiting') {
      this.triggerBite();
    }
  }

  /** Reset after caught/escaped back to ready state */
  public resetToReady(): void {
    if (!this.active) return;
    this.phase = 'ready';
    this.hookedTarget = null;
    if (this.bobberGroup) this.bobberGroup.visible = false;
    if (this.fishGroup) this.fishGroup.visible = false;
    if (this.bottleGroup) this.bottleGroup.visible = false;
    this.emitSnapshot(true);
  }

  private enterReelingPhase(): void {
    const target = this.hookedTarget ?? this.opts?.rollTarget();
    if (!target) return;
    this.hookedTarget = target;
    this.phase = 'reeling';
    this.phaseElapsed = 0;
    this.fishPos = 0.48;
    this.fishVel = 0;
    this.fishTargetPos = 0.62;
    this.fishAiTimer = 0.5;
    this.barSize = Math.max(0.19, 0.34 - target.difficulty * 0.14);
    this.barPos = Math.max(0, 0.45 - this.barSize * 0.5);
    this.barVel = 0;
    this.captureProgress = 0.32;
    this.spawnSplashBurst(this.bobberPos, 14, 1.35);
    this.spawnRipple(this.bobberPos, 2.2);
    this.opts?.onEvent?.({ type: 'splash', target });
    this.emitSnapshot(true);
  }

  private triggerBite(): void {
    const target = this.opts?.rollTarget() ?? null;
    this.hookedTarget = target;
    this.phase = 'biting';
    this.biteTimer = this.biteDuration;
    this.spawnSplashBurst(this.bobberPos, 12, 1.15);
    this.spawnRipple(this.bobberPos, 1.9);
    this.opts?.onEvent?.({ type: 'bite', target: target ?? undefined });
    this.emitSnapshot(true);
  }

  public update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.active || !this.root) return;
    this.phaseElapsed += dt;

    // 1. Update Phase Logic
    if (this.phase === 'charging') {
      this.chargePower += this.chargeDir * dt * 1.15;
      if (this.chargePower >= 1) {
        this.chargePower = 1;
        this.chargeDir = -1;
      } else if (this.chargePower <= 0.12) {
        this.chargePower = 0.12;
        this.chargeDir = 1;
      }
    } else if (this.phase === 'casting') {
      this.castElapsed += dt;
      const t = Math.min(1, this.castElapsed / this.castDuration);
      this.bobberPos.lerpVectors(this.castStart, this.castTarget, t);
      const arcH = 2.4 + this.chargePower * 2.8;
      this.bobberPos.y += Math.sin(t * Math.PI) * arcH;

      if (t >= 1) {
        this.bobberPos.copy(this.castTarget);
        this.phase = 'waiting';
        this.waitTimer = 1.9 + Math.random() * 2.6;
        this.nextNibbleTimer = 0.9 + Math.random() * 1.2;
        this.spawnSplashBurst(this.bobberPos, 9, 0.85);
        this.spawnRipple(this.bobberPos, 1.45);
        this.opts?.onEvent?.({ type: 'splash' });
        this.emitSnapshot(true);
      }
    } else if (this.phase === 'waiting') {
      this.waitTimer -= dt;
      this.nextNibbleTimer -= dt;
      if (this.nextNibbleTimer <= 0 && this.waitTimer > 0.45) {
        this.nibbleDip = 0.16;
        this.nextNibbleTimer = 1.1 + Math.random() * 1.3;
        this.spawnRipple(this.bobberPos, 0.9);
        this.opts?.onEvent?.({ type: 'nibble' });
      }
      this.nibbleDip = Math.max(0, this.nibbleDip - dt * 0.65);
      const wave = Math.sin(performance.now() * 0.0042) * 0.045;
      this.bobberPos.y = this.waterY + 0.04 + wave - this.nibbleDip;

      if (this.waitTimer <= 0) {
        this.triggerBite();
      }
    } else if (this.phase === 'biting') {
      this.biteTimer -= dt;
      // Bobber plunges below surface violently!
      this.bobberPos.y = this.waterY - 0.16 + Math.sin(performance.now() * 0.045) * 0.06;
      if (Math.random() < dt * 7) {
        this.spawnRipple(this.bobberPos, 1.25);
      }
      if (this.biteTimer <= 0) {
        this.phase = 'escaped';
        if (this.bobberGroup) this.bobberGroup.visible = false;
        this.opts?.onEvent?.({ type: 'escaped', target: this.hookedTarget ?? undefined });
        this.emitSnapshot(true);
      }
    } else if (this.phase === 'reeling' && this.hookedTarget) {
      this.updateTensionMinigame(dt, this.hookedTarget);
    } else if (this.phase === 'caught') {
      // Animate leaping 3D fish / bottle toward pier front
      const showObj =
        this.hookedTarget?.rarity === 'treasure' ? this.bottleGroup : this.fishGroup;
      if (showObj) {
        const t = Math.min(1, this.phaseElapsed / 0.85);
        const startX = this.castTarget.x;
        const endX = this.standPos.x + this.castFwdX * 2.2;
        const endZ = this.standPos.z + this.castFwdZ * 2.2;
        const x = THREE.MathUtils.lerp(startX, endX, t);
        const z = THREE.MathUtils.lerp(this.castTarget.z, endZ, t);
        const y =
          THREE.MathUtils.lerp(this.waterY, this.standPos.y + 1.35, t) +
          Math.sin(t * Math.PI) * 2.3;
        showObj.position.set(x, y, z);
        showObj.rotation.y += dt * 3.4;
        showObj.rotation.z = Math.sin(this.phaseElapsed * 14) * 0.22;
      }
    }

    // 2. Update 3D Rod Bending & Fishing Line
    this.updateRodAndLine(dt);

    // 3. Update Water Ripples & Splash Droplets
    this.updateWaterEffects(dt);

    // 4. Smoothly Position Scenic Pier Camera
    this.updateCamera(dt, camera);

    // 5. Throttled HUD Snapshot (~30Hz during active phases)
    this.snapAccum += dt;
    if (this.snapAccum >= 0.032) {
      this.snapAccum = 0;
      this.emitSnapshot(false);
    }
  }

  private updateTensionMinigame(dt: number, target: FishingHookedTarget): void {
    // Fish AI movement along 0..1 track
    this.fishAiTimer -= dt;
    if (this.fishAiTimer <= 0) {
      const diff = target.difficulty;
      if (target.aiBehavior === 'float-bottle') {
        this.fishAiTimer = 0.8 + Math.random() * 0.9;
        this.fishTargetPos = 0.25 + Math.random() * 0.5;
      } else if (target.aiBehavior === 'dart') {
        this.fishAiTimer = 0.45 + Math.random() * 0.65;
        this.fishTargetPos = Math.max(0.06, Math.min(0.94, this.fishPos + (Math.random() - 0.5) * (0.65 + diff * 0.4)));
      } else if (target.aiBehavior === 'erratic') {
        this.fishAiTimer = 0.35 + Math.random() * 0.5;
        this.fishTargetPos = 0.08 + Math.random() * 0.84;
      } else if (target.aiBehavior === 'heavy') {
        this.fishAiTimer = 0.7 + Math.random() * 0.8;
        this.fishTargetPos = Math.random() < 0.65 ? 0.12 + Math.random() * 0.35 : 0.65 + Math.random() * 0.25;
      } else {
        this.fishAiTimer = 0.75 + Math.random() * 0.85;
        this.fishTargetPos = 0.15 + Math.random() * 0.7;
      }
    }

    const fishAccel = 1.6 + target.difficulty * 2.4;
    const desiredVel = Math.max(-1.3, Math.min(1.3, (this.fishTargetPos - this.fishPos) * fishAccel));
    this.fishVel += (desiredVel - this.fishVel) * Math.min(1, dt * 6);
    this.fishPos = Math.max(0.04, Math.min(0.96, this.fishPos + this.fishVel * dt));

    // Player capture bar physics (gravity down, thrust up when holding space/mouse/touch)
    const gravity = -1.65;
    const thrust = 3.55;
    this.barVel += (gravity + (this.reelHeld ? thrust : 0)) * dt;
    this.barVel *= Math.pow(0.22, dt);
    this.barPos += this.barVel * dt;

    const maxBarBottom = 1 - this.barSize;
    if (this.barPos < 0) {
      this.barPos = 0;
      this.barVel = Math.max(0, -this.barVel * 0.28);
    } else if (this.barPos > maxBarBottom) {
      this.barPos = maxBarBottom;
      this.barVel = Math.min(0, -this.barVel * 0.2);
    }

    const overlapping = this.fishPos >= this.barPos && this.fishPos <= this.barPos + this.barSize;
    const gainRate = 0.27;
    const drainRate = 0.14 + target.difficulty * 0.09;
    this.captureProgress = Math.max(
      0,
      Math.min(1, this.captureProgress + (overlapping ? gainRate : -drainRate) * dt)
    );

    // Move 3D bobber dynamically toward pier as capture progresses!
    const pullX = THREE.MathUtils.lerp(
      this.castTarget.x,
      this.standPos.x + this.castFwdX * 3.5,
      this.captureProgress * 0.78
    );
    const pullZ = THREE.MathUtils.lerp(
      this.castTarget.z,
      this.standPos.z + this.castFwdZ * 3.5,
      this.captureProgress * 0.78
    );
    const swayLat = Math.sin(this.phaseElapsed * (5 + target.difficulty * 4)) * (0.9 + this.fishPos * 0.8);
    this.bobberPos.set(
      pullX + this.castLeftX * swayLat,
      this.waterY - 0.04 + Math.sin(this.phaseElapsed * 18) * 0.05,
      pullZ + this.castLeftZ * swayLat
    );

    if (Math.random() < dt * 9) {
      this.spawnSplashBurst(this.bobberPos, 3, 0.7);
      this.spawnRipple(this.bobberPos, 1.3);
    }

    if (this.reelHeld) {
      this.reelTickAccum += dt;
      if (this.reelTickAccum >= 0.11) {
        this.reelTickAccum = 0;
        this.opts?.onEvent?.({ type: 'reel-tick' });
      }
    }

    if (this.captureProgress >= 1) {
      this.phase = 'caught';
      this.phaseElapsed = 0;
      this.sessionCatches += 1;
      if (this.bobberGroup) this.bobberGroup.visible = false;
      this.prepareCaught3DVisual(target);
      this.spawnSplashBurst(this.bobberPos, 18, 1.55);
      this.spawnRipple(this.bobberPos, 2.5);
      this.opts?.onEvent?.({ type: 'caught', target });
      this.emitSnapshot(true);
    } else if (this.captureProgress <= 0) {
      this.phase = 'escaped';
      this.phaseElapsed = 0;
      if (this.bobberGroup) this.bobberGroup.visible = false;
      this.opts?.onEvent?.({ type: 'escaped', target });
      this.emitSnapshot(true);
    }
  }

  private prepareCaught3DVisual(target: FishingHookedTarget): void {
    if (target.rarity === 'treasure') {
      if (this.fishGroup) this.fishGroup.visible = false;
      if (this.bottleGroup) {
        this.bottleGroup.visible = true;
        this.bottleGroup.position.copy(this.bobberPos);
      }
    } else {
      if (this.bottleGroup) this.bottleGroup.visible = false;
      if (this.fishGroup && this.fishBodyMat && this.fishFinMat) {
        this.fishBodyMat.color.setHex(target.bodyColor);
        this.fishFinMat.color.setHex(target.finColor);
        const s = 0.72 + Math.min(0.85, target.lengthCm / 75);
        this.fishGroup.scale.setScalar(s);
        this.fishGroup.visible = true;
        this.fishGroup.position.copy(this.bobberPos);
      }
    }
  }

  private updateRodAndLine(dt: number): void {
    if (!this.rodPivot || !this.lineMesh) return;

    // Rod pitch angle by phase
    let targetPitch = 0.42;
    let bendStrength = 0.04;
    if (this.phase === 'charging') {
      targetPitch = -0.35 - this.chargePower * 0.55;
      bendStrength = 0.14 * this.chargePower;
    } else if (this.phase === 'casting') {
      targetPitch = 0.82;
      bendStrength = 0.18;
    } else if (this.phase === 'waiting') {
      targetPitch = 0.46;
      bendStrength = 0.05;
    } else if (this.phase === 'biting') {
      targetPitch = 0.56 + Math.sin(performance.now() * 0.04) * 0.08;
      bendStrength = 0.28;
    } else if (this.phase === 'reeling') {
      targetPitch = this.reelHeld ? 0.16 : 0.42;
      bendStrength = this.reelHeld ? 0.48 : 0.26;
    } else if (this.phase === 'caught') {
      targetPitch = -0.15;
      bendStrength = 0.08;
    }

    this.rodPivot.rotation.z = THREE.MathUtils.lerp(
      this.rodPivot.rotation.z,
      targetPitch,
      Math.min(1, dt * 10)
    );

    // Apply progressive bending along rod segments
    let tipLocalY = 0;
    let tipLocalX = 0;
    const segLen = 0.64;
    for (let i = 0; i < this.rodSegments.length; i++) {
      const seg = this.rodSegments[i];
      const frac = (i + 1) / this.rodSegments.length;
      const curveAngle = bendStrength * frac * frac;
      seg.rotation.z = curveAngle;
      seg.position.set(tipLocalX, tipLocalY, 0);
      tipLocalX += -Math.sin(curveAngle) * segLen;
      tipLocalY += Math.cos(curveAngle) * segLen;
    }

    // Compute world position of rod tip
    this.rodPivot.updateMatrixWorld(true);
    this.rodTipWorld.set(tipLocalX, tipLocalY, 0).applyMatrix4(this.rodPivot.matrixWorld);

    // Update bobber mesh & 3D fishing line catenary
    const showLine =
      this.phase === 'casting' ||
      this.phase === 'waiting' ||
      this.phase === 'biting' ||
      this.phase === 'reeling';
    this.lineMesh.visible = showLine;

    if (this.bobberGroup) {
      this.bobberGroup.position.copy(this.bobberPos);
      if (this.phase === 'reeling' || this.phase === 'biting') {
        this.bobberGroup.rotation.z = Math.sin(performance.now() * 0.03) * 0.35;
      } else {
        this.bobberGroup.rotation.z = Math.sin(performance.now() * 0.003) * 0.08;
      }
    }

    if (showLine) {
      const sag = this.phase === 'reeling' ? 0.08 : this.phase === 'biting' ? 0.14 : 0.85;
      const posAttr = this.lineMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const x = THREE.MathUtils.lerp(this.rodTipWorld.x, this.bobberPos.x, t);
        const z = THREE.MathUtils.lerp(this.rodTipWorld.z, this.bobberPos.z, t);
        const y =
          THREE.MathUtils.lerp(this.rodTipWorld.y, this.bobberPos.y + 0.16, t) -
          Math.sin(t * Math.PI) * sag;
        this.linePositions[i * 3] = x;
        this.linePositions[i * 3 + 1] = y;
        this.linePositions[i * 3 + 2] = z;
      }
      posAttr.needsUpdate = true;
    }
  }

  private updateWaterEffects(dt: number): void {
    const aliveSplashes: SplashDrop[] = [];
    for (const sp of this.splashes) {
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.mesh.parent?.remove(sp.mesh);
        (sp.mesh.material as THREE.Material).dispose();
      } else {
        sp.vel.y -= 9.5 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        const mat = sp.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, (sp.life / sp.maxLife) * 0.85);
        aliveSplashes.push(sp);
      }
    }
    this.splashes = aliveSplashes;

    const aliveRipples: RippleRing[] = [];
    for (const r of this.ripples) {
      r.age += dt;
      if (r.age >= r.duration) {
        r.mesh.parent?.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
      } else {
        const p = r.age / r.duration;
        const sc = 0.25 + p * r.maxScale;
        r.mesh.scale.set(sc, sc, 1);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
        aliveRipples.push(r);
      }
    }
    this.ripples = aliveRipples;
  }

  private updateCamera(dt: number, camera: THREE.PerspectiveCamera): void {
    const desiredPos = new THREE.Vector3(
      this.standPos.x - this.castFwdX * 3.8 + this.castLeftX * 3.4,
      this.standPos.y + 2.55,
      this.standPos.z - this.castFwdZ * 3.8 + this.castLeftZ * 3.4
    );
    const trackBobber =
      this.phase === 'waiting' || this.phase === 'biting' || this.phase === 'reeling';
    const focusX = trackBobber
      ? THREE.MathUtils.lerp(this.standPos.x + this.castFwdX * 10, this.bobberPos.x, 0.55)
      : this.standPos.x + this.castFwdX * 13;
    const focusZ = trackBobber
      ? THREE.MathUtils.lerp(this.standPos.z + this.castFwdZ * 10, this.bobberPos.z, 0.55)
      : this.standPos.z + this.castFwdZ * 13;
    const desiredLook = new THREE.Vector3(
      focusX,
      this.phase === 'caught' ? this.standPos.y + 1.3 : this.waterY + 0.35,
      focusZ
    );

    if (!this.camSeeded) {
      this.camPos.copy(desiredPos);
      this.camLook.copy(desiredLook);
      this.camSeeded = true;
    } else {
      const k = Math.min(1, dt * 4.5);
      this.camPos.lerp(desiredPos, k);
      this.camLook.lerp(desiredLook, k);
    }

    camera.position.copy(this.camPos);
    camera.lookAt(this.camLook);
  }

  private spawnSplashBurst(origin: THREE.Vector3, count: number, strength: number): void {
    if (!this.root || !this.sharedSplashGeo) return;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xe0f2fe : 0xffffff,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(this.sharedSplashGeo, mat);
      mesh.position.set(origin.x, this.waterY + 0.08, origin.z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.7 + Math.random() * 1.9) * strength;
      this.root.add(mesh);
      this.splashes.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, (2.2 + Math.random() * 2.4) * strength, Math.sin(ang) * spd),
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  private spawnRipple(origin: THREE.Vector3, maxScale: number): void {
    if (!this.root || !this.sharedRippleGeo) return;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe6fffa,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedRippleGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, this.waterY + 0.05, origin.z);
    this.root.add(mesh);
    this.ripples.push({
      mesh,
      age: 0,
      duration: 1.05,
      maxScale,
    });
  }

  private build3DRig(scene: THREE.Scene): void {
    const root = new THREE.Group();
    root.name = 'yongjiang-3d-fishing-rig';
    this.root = root;

    this.sharedRippleGeo = new THREE.RingGeometry(0.28, 0.38, 24);
    this.sharedSplashGeo = new THREE.SphereGeometry(0.075, 6, 5);

    // 1. 5-Segment Carbon-Bamboo Fishing Rod mounted near player right hand
    const rodPivot = new THREE.Group();
    rodPivot.position.set(
      this.standPos.x + this.castFwdX * 0.32 + this.castLeftX * 0.28,
      this.standPos.y + 1.08,
      this.standPos.z + this.castFwdZ * 0.32 + this.castLeftZ * 0.28
    );
    rodPivot.rotation.y = this.castYaw - Math.PI * 0.5;
    root.add(rodPivot);
    this.rodPivot = rodPivot;

    const handleMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.7 });
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.42, metalness: 0.15 });
    const reelMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.28, metalness: 0.6 });

    const reelMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.09, 10), reelMat);
    reelMesh.rotation.x = Math.PI / 2;
    reelMesh.position.set(0, 0.32, 0.07);
    rodPivot.add(reelMesh);

    const segCount = 5;
    const segLen = 0.64;
    for (let i = 0; i < segCount; i++) {
      const rBot = 0.028 - i * 0.004;
      const rTop = Math.max(0.007, rBot - 0.004);
      const geo = new THREE.CylinderGeometry(rTop, rBot, segLen, 8);
      geo.translate(0, segLen * 0.5, 0);
      const mesh = new THREE.Mesh(geo, i === 0 ? handleMat : bambooMat);
      mesh.castShadow = true;
      rodPivot.add(mesh);
      this.rodSegments.push(mesh);
    }

    // 2. Dynamic 3D Fishing Line
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf0fdfa, transparent: true, opacity: 0.9 });
    const lineMesh = new THREE.Line(lineGeo, lineMat);
    lineMesh.frustumCulled = false;
    lineMesh.visible = false;
    root.add(lineMesh);
    this.lineMesh = lineMesh;

    // 3. Red & White Buoyant Bobber
    const bobber = new THREE.Group();
    const redTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25 })
    );
    const whiteBot = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
    );
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    antenna.position.y = 0.16;
    bobber.add(redTop, whiteBot, antenna);
    bobber.visible = false;
    root.add(bobber);
    this.bobberGroup = bobber;

    // 4. Stylized 3D Fish Mesh for Catch Leap Celebration
    const fishGroup = new THREE.Group();
    this.fishBodyMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.3, metalness: 0.25 });
    this.fishFinMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), this.fishBodyMat);
    body.scale.set(1.55, 0.62, 0.44);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), this.fishFinMat);
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-0.56, 0, 0);
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.26, 4), this.fishFinMat);
    dorsal.position.set(-0.04, 0.24, 0);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    for (const ez of [-0.12, 0.12]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      eye.position.set(0.32, 0.06, ez);
      fishGroup.add(eye);
    }
    fishGroup.add(body, tail, dorsal);
    fishGroup.visible = false;
    root.add(fishGroup);
    this.fishGroup = fishGroup;

    // 5. Cultural-Tourism Glass Treasure Bottle Mesh
    const bottleGroup = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82,
    });
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.46, 12), glassMat);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.16, 10), glassMat);
    neck.position.y = 0.28;
    const cork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.055, 0.1, 8),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 })
    );
    cork.position.y = 0.39;
    const scroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.3, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    bottleGroup.add(jar, neck, cork, scroll);
    bottleGroup.visible = false;
    root.add(bottleGroup);
    this.bottleGroup = bottleGroup;

    scene.add(root);
  }

  private disposeGroup(group: THREE.Object3D): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
  }

  private buildSnapshot(): FishingHudSnapshot {
    let statusHint = '按住空格或下方按钮蓄力抛竿';
    if (this.phase === 'charging') statusHint = '松开立即抛竿入江！';
    else if (this.phase === 'casting') statusHint = `抛竿中 · 落点 ${this.castDistanceM}m`;
    else if (this.phase === 'waiting') statusHint = '浮漂静候邕江江面，留意轻啄与黑漂…';
    else if (this.phase === 'biting') statusHint = '⚡ 鱼咬钩黑漂了！快按空格 / 点击提竿刺鱼！';
    else if (this.phase === 'reeling') statusHint = '按住鼠标 / 空格 / 按钮抬升绿区，稳住鱼标！';
    else if (this.phase === 'caught') statusHint = `成功钓起「${this.hookedTarget?.speciesName ?? ''}」！`;
    else if (this.phase === 'escaped') statusHint = '差一点点，鱼儿挣脱回江里了，再来一竿！';

    return {
      active: this.active,
      pierId: this.opts?.pierId ?? 'north',
      pierLabel: this.opts?.pierLabel ?? '邕江木码头',
      phase: this.phase,
      chargePower: Number(this.chargePower.toFixed(2)),
      castDistanceM: this.castDistanceM,
      biteTimeLeft: this.phase === 'biting' ? Math.max(0, this.biteTimer / this.biteDuration) : 0,
      fishPos: this.fishPos,
      barPos: this.barPos,
      barSize: this.barSize,
      captureProgress: this.captureProgress,
      isBarOverlapping: this.fishPos >= this.barPos && this.fishPos <= this.barPos + this.barSize,
      hooked: this.hookedTarget,
      statusHint,
      sessionCatches: this.sessionCatches,
    };
  }

  private emitSnapshot(force: boolean): void {
    if (!force && !this.opts?.onSnapshot) return;
    this.opts?.onSnapshot?.(this.buildSnapshot());
  }
}
