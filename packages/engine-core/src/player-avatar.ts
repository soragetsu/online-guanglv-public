import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { InputState, Vec3Tuple } from '@guanglv/shared-protocol';
import { AssetKit, CC0_ASSETS } from './asset-kit';
import { GUANGLV_PALETTE } from './palette';
import { PhysicsWorld } from './physics';
import { StyleUnifier } from './style-unifier';

type AvatarAnimName = 'idle' | 'walk' | 'sprint' | 'jump' | 'drive';

/**
 * GTA-style Third-Person Playable Character Actor.
 * Loads Kenney CC0 rigged character (character-male-a.glb) with full idle/walk/sprint/jump/drive
 * skeletal animations, backed by Rapier3D capsule physics and smooth follow/orbit camera.
 */
export class PlayerAvatarActor {
  public readonly root = new THREE.Group();
  private readonly visualPivot = new THREE.Group();
  private fallbackParts: {
    leftLeg: THREE.Object3D;
    rightLeg: THREE.Object3D;
    leftArm: THREE.Object3D;
    rightArm: THREE.Object3D;
  } | null = null;

  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<AvatarAnimName, THREE.AnimationAction>();
  private currentAnim: AvatarAnimName = 'idle';

  private physics: PhysicsWorld | null = null;
  private body: RAPIER.RigidBody | null = null;

  private yaw = 0; // Character facing yaw (0 faces -Z north)
  private cameraHeadingYaw = 0; // Follow camera reference heading
  private horizSpeed = 0;
  private jumpWasDown = false;
  private grounded = true;
  private walkPhase = 0;
  private mountedOpenVehicle = false;

  // Follow camera smoothing
  private readonly camCurrentPos = new THREE.Vector3(0, 3.2, 6);
  private readonly camCurrentLook = new THREE.Vector3(0, 1.4, 0);
  private cameraSnapped = false;

  private readonly walkSpeed = 6.4;
  private readonly sprintSpeed = 11.4;
  private readonly jumpImpulse = 9.6;

  constructor(private readonly styleUnifier: StyleUnifier) {
    this.root.name = 'guanglv-player-avatar';
    this.root.add(this.visualPivot);
    this.buildFallbackAvatar();
  }

  public async loadModel(assetKit: AssetKit): Promise<void> {
    const inst = await assetKit.instantiate(CC0_ASSETS.characters.maleA, this.styleUnifier, {
      targetHeightMeters: 1.78,
      yawOffset: Math.PI, // Kenney characters face +Z; align to engine forward -Z
      unifyToon: true,
      paletteBlend: 0,
      castShadow: true,
      receiveShadow: true,
    });
    if (!inst) return;

    // Swap out procedural fallback cleanly
    this.visualPivot.clear();
    this.fallbackParts = null;
    this.visualPivot.add(inst.root);

    if (inst.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(inst.root);
      const findClip = (name: string) =>
        inst.animations.find((c) => c.name.toLowerCase() === name.toLowerCase());

      const mapping: Record<AvatarAnimName, string[]> = {
        idle: ['idle', 'static'],
        walk: ['walk'],
        sprint: ['sprint', 'walk'],
        jump: ['jump', 'fall'],
        drive: ['drive', 'sit', 'idle'],
      };

      for (const [key, candidates] of Object.entries(mapping) as Array<[AvatarAnimName, string[]]>) {
        let clip: THREE.AnimationClip | undefined;
        for (const c of candidates) {
          clip = findClip(c);
          if (clip) break;
        }
        if (clip) {
          this.actions.set(key, this.mixer.clipAction(clip));
        }
      }

      const idleAction = this.actions.get('idle');
      if (idleAction) {
        idleAction.play();
        this.currentAnim = 'idle';
      }
    }
  }

  private buildFallbackAvatar(): void {
    const jacketMat = this.styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);
    const pantsMat = this.styleUnifier.getToonMaterial(0x1e293b);
    const skinMat = this.styleUnifier.getToonMaterial(0xfde68a);
    const hairMat = this.styleUnifier.getToonMaterial(0x1f2937);
    const shoeMat = this.styleUnifier.getToonMaterial(0xf8fafc);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.32), jacketMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    this.visualPivot.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
    head.position.y = 1.58;
    head.castShadow = true;
    this.visualPivot.add(head);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.48), hairMat);
    cap.position.set(0, 1.82, -0.02);
    this.visualPivot.add(cap);

    const makeLimb = (w: number, h: number, d: number, mat: THREE.Material, yOff: number) => {
      const g = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.y = yOff;
      mesh.castShadow = true;
      g.add(mesh);
      return g;
    };

    const leftLeg = makeLimb(0.22, 0.72, 0.24, pantsMat, -0.36);
    leftLeg.position.set(-0.15, 0.74, 0);
    const rightLeg = makeLimb(0.22, 0.72, 0.24, pantsMat, -0.36);
    rightLeg.position.set(0.15, 0.74, 0);
    const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), shoeMat);
    leftShoe.position.set(0, -0.68, -0.04);
    leftLeg.add(leftShoe);
    const rightShoe = leftShoe.clone();
    rightLeg.add(rightShoe);

    const leftArm = makeLimb(0.18, 0.56, 0.2, jacketMat, -0.26);
    leftArm.position.set(-0.38, 1.32, 0);
    const rightArm = makeLimb(0.18, 0.56, 0.2, jacketMat, -0.26);
    rightArm.position.set(0.38, 1.32, 0);

    this.visualPivot.add(leftLeg, rightLeg, leftArm, rightArm);
    this.fallbackParts = { leftLeg, rightLeg, leftArm, rightArm };
  }

  public attachToPhysics(physics: PhysicsWorld, position: Vec3Tuple, yaw: number): void {
    this.detachFromPhysics();
    this.physics = physics;
    this.mountedOpenVehicle = false;
    this.root.visible = true;
    const spawnY = Math.max(position[1] + 0.92, 0.95);
    this.body = physics.createCharacterBody([position[0], spawnY, position[2]]);
    this.yaw = yaw;
    this.cameraHeadingYaw = yaw;
    this.horizSpeed = 0;
    this.root.position.set(position[0], Math.max(0, position[1]), position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.cameraSnapped = false;
    this.playAnimation('idle');
  }

  public detachFromPhysics(): void {
    if (this.physics && this.body) {
      this.physics.removeBody(this.body);
    }
    this.body = null;
    this.physics = null;
  }

  public teleport(position: Vec3Tuple, yaw: number): void {
    this.yaw = yaw;
    this.cameraHeadingYaw = yaw;
    this.horizSpeed = 0;
    const spawnY = Math.max(position[1] + 0.92, 0.95);
    if (this.body) {
      this.body.setTranslation({ x: position[0], y: spawnY, z: position[2] }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.root.position.set(position[0], Math.max(0, position[1]), position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.cameraSnapped = false;
  }

  public setSeatedOnVehicle(seated: boolean): void {
    this.mountedOpenVehicle = seated;
    if (seated) {
      this.root.visible = true;
      this.playAnimation('drive');
    } else {
      this.playAnimation('idle');
    }
  }

  public updateSeated(dt: number): void {
    if (this.mixer && this.mountedOpenVehicle) {
      this.mixer.update(dt);
    }
  }

  public getPosition(): Vec3Tuple {
    return [this.root.position.x, this.root.position.y, this.root.position.z];
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getSpeedKmh(): number {
    return this.horizSpeed * 3.6;
  }

  public updateOnFoot(
    dt: number,
    input: InputState,
    orbit: { yaw: number; pitch: number }
  ): void {
    const clampedDt = Math.min(dt, 0.05);

    if (this.body) {
      const linvel = this.body.linvel();
      const pos = this.body.translation();

      // Ground check: character capsule center sits ~0.90m above y=0 floor (or elevated surface when vy ~ 0)
      this.grounded = pos.y <= 1.05 || (Math.abs(linvel.y) < 0.2 && pos.y < 14);

      const moveForward = input.throttle;
      const moveRight = input.steer;
      const moveMag = Math.hypot(moveForward, moveRight);

      // Camera-relative GTA movement direction
      const refYaw = this.cameraHeadingYaw + orbit.yaw;
      const fwdX = -Math.sin(refYaw);
      const fwdZ = -Math.cos(refYaw);
      const rightX = Math.cos(refYaw);
      const rightZ = -Math.sin(refYaw);

      let targetVx = 0;
      let targetVz = 0;

      if (moveMag > 0.05) {
        const normF = moveForward / Math.max(1, moveMag);
        const normR = moveRight / Math.max(1, moveMag);
        const dirX = fwdX * normF + rightX * normR;
        const dirZ = fwdZ * normF + rightZ * normR;
        const dirLen = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / dirLen;
        const nz = dirZ / dirLen;

        const maxSpd = input.boost ? this.sprintSpeed : this.walkSpeed;
        targetVx = nx * maxSpd;
        targetVz = nz * maxSpd;

        // Smoothly rotate character to face travel direction
        const desiredYaw = Math.atan2(-nx, -nz);
        const diff = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
        this.yaw += diff * Math.min(1, clampedDt * 14);

        // Gently follow behind character when moving left/right if not dragging mouse
        if (Math.abs(orbit.yaw) < 0.05 && Math.abs(moveRight) > 0.15) {
          this.cameraHeadingYaw -= moveRight * clampedDt * 1.15;
        }
      }

      const blend = Math.min(1, clampedDt * (moveMag > 0.05 ? 14 : 18));
      const vx = linvel.x + (targetVx - linvel.x) * blend;
      const vz = linvel.z + (targetVz - linvel.z) * blend;
      let vy = linvel.y;

      if (input.jump && !this.jumpWasDown && this.grounded) {
        vy = this.jumpImpulse;
        this.grounded = false;
      }
      this.jumpWasDown = input.jump;

      this.body.setLinvel({ x: vx, y: vy, z: vz }, true);
      this.horizSpeed = Math.hypot(vx, vz);

      const nextPos = this.body.translation();
      this.root.position.set(nextPos.x, Math.max(0, nextPos.y - 0.9), nextPos.z);
      this.root.rotation.set(0, this.yaw, 0);
    }

    // Choose animation state
    if (!this.grounded && this.root.position.y > 0.25) {
      this.playAnimation('jump');
    } else if (this.horizSpeed > 8.2) {
      this.playAnimation('sprint');
    } else if (this.horizSpeed > 0.6) {
      this.playAnimation('walk');
    } else {
      this.playAnimation('idle');
    }

    if (this.mixer) {
      this.mixer.update(clampedDt);
    } else if (this.fallbackParts) {
      this.walkPhase += clampedDt * (this.horizSpeed > 0.5 ? this.horizSpeed * 1.5 : 0);
      const swing = this.horizSpeed > 0.5 ? Math.sin(this.walkPhase) * 0.65 : 0;
      this.fallbackParts.leftLeg.rotation.x = swing;
      this.fallbackParts.rightLeg.rotation.x = -swing;
      this.fallbackParts.leftArm.rotation.x = -swing * 0.8;
      this.fallbackParts.rightArm.rotation.x = swing * 0.8;
    }
  }

  public updateFollowCamera(
    camera: THREE.PerspectiveCamera,
    dt: number,
    orbit: { yaw: number; pitch: number }
  ): void {
    const totalYaw = this.cameraHeadingYaw + orbit.yaw;
    const dist = 6.6;
    const height = 2.75 + orbit.pitch * 3.6;

    const backX = Math.sin(totalYaw);
    const backZ = Math.cos(totalYaw);

    const desiredPos = new THREE.Vector3(
      this.root.position.x + backX * dist,
      this.root.position.y + height,
      this.root.position.z + backZ * dist
    );
    const desiredLook = new THREE.Vector3(
      this.root.position.x - backX * 4.5,
      this.root.position.y + 2.4,
      this.root.position.z - backZ * 4.5
    );

    if (!this.cameraSnapped) {
      this.camCurrentPos.copy(desiredPos);
      this.camCurrentLook.copy(desiredLook);
      this.cameraSnapped = true;
    } else {
      const posSmooth = 1 - Math.exp(-9.5 * dt);
      const lookSmooth = 1 - Math.exp(-13 * dt);
      this.camCurrentPos.lerp(desiredPos, posSmooth);
      this.camCurrentLook.lerp(desiredLook, lookSmooth);
    }

    camera.position.copy(this.camCurrentPos);
    camera.lookAt(this.camCurrentLook);

    const targetFov = this.horizSpeed > 8.2 ? 62 : 57;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
  }

  private playAnimation(name: AvatarAnimName): void {
    if (this.currentAnim === name) return;
    const prev = this.actions.get(this.currentAnim);
    const next = this.actions.get(name);
    if (!next) return;

    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, 0.16, false);
    }
    this.currentAnim = name;
  }

  public snapCameraNextFrame(): void {
    this.cameraSnapped = false;
  }

  public dispose(): void {
    this.detachFromPhysics();
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.actions.clear();
    StyleUnifier.disposeSubtree(this.root);
  }
}
