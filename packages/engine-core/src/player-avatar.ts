import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import {
  DEFAULT_AVATAR_CONFIG,
  normalizeAvatarConfig,
  type AvatarConfig,
  type InputState,
  type PlayerAnimState,
  type Vec3Tuple,
} from '@guanglv/shared-protocol';
import { AssetKit, CC0_ASSETS } from './asset-kit';
import { applyAvatarAppearanceAsync, updateNameplateSprite } from './avatar-appearance';
import type { CameraOrbitState } from './input-manager';
import { GUANGLV_PALETTE } from './palette';
import { PhysicsWorld } from './physics';
import { StyleUnifier } from './style-unifier';
import type { HandlebarGripAnchors } from './vehicle';

type AvatarAnimName = PlayerAnimState;

interface ArmIkChain {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  wrist: THREE.Object3D;
  middleKnuckle: THREE.Object3D | null;
}

interface ArmIkRig {
  left: ArmIkChain;
  right: ArmIkChain;
}

export interface PlayerMotionEvents {
  horizSpeed: number;
  grounded: boolean;
  sprinting: boolean;
  justJumped: boolean;
  justLanded: boolean;
}

let sharedBlobShadowTex: THREE.CanvasTexture | null = null;
function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedBlobShadowTex) return sharedBlobShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.46)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.22)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  sharedBlobShadowTex = tex;
  return tex;
}

/**
 * Third-Person Playable Character Actor:
 * - Strict camera-relative WASD (never fights mouse yaw), smooth character turning
 * - Spherical 360° free-look camera + smooth scroll zoom + Rapier3D anti-clipping raycast
 * - Soft radial blob contact shadow under feet to eliminate floating look
 */
export class PlayerAvatarActor {
  public readonly root = new THREE.Group();
  private readonly visualPivot = new THREE.Group();
  private readonly contactShadow: THREE.Mesh;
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
  private horizSpeed = 0;
  private jumpWasDown = false;
  /** 观景台允许越过栏杆俯看，离开后由世界恢复。 */
  public cameraLead = 0;
  private grounded = true;
  private takeoffLockSec = 0;
  private airborneSec = 0;
  private get floorY(): number {
    return this.physics?.characterFloorY ?? 0;
  }

  private groundElevationY = 0;
  private walkPhase = 0;
  private seatPosture: 'none' | 'bench' | 'vehicle' = 'none';
  private handlebarAnchors: HandlebarGripAnchors | null = null;
  private armIkRig: ArmIkRig | null = null;

  // Preallocated scratch objects for zero-GC runtime 2-bone handlebar arm IK
  private readonly ikSteerQ = new THREE.Quaternion();
  private readonly ikSteerRight = new THREE.Vector3();
  private readonly ikSteerUp = new THREE.Vector3();
  private readonly ikSteerFwd = new THREE.Vector3();
  private readonly ikWX = new THREE.Vector3();
  private readonly ikWY = new THREE.Vector3();
  private readonly ikWZ = new THREE.Vector3();
  private readonly ikMat = new THREE.Matrix4();
  private readonly ikWristQ = new THREE.Quaternion();
  private readonly ikYawQ = new THREE.Quaternion();
  private readonly ikParentQ = new THREE.Quaternion();
  private readonly ikCurQ = new THREE.Quaternion();
  private readonly ikDeltaQ = new THREE.Quaternion();
  private readonly ikTwistQ = new THREE.Quaternion();
  private readonly ikNewWorldQ = new THREE.Quaternion();
  private readonly ikGripPos = new THREE.Vector3();
  private readonly ikLocalOff = new THREE.Vector3();
  private readonly ikTargetWrist = new THREE.Vector3();
  private readonly ikShoulderPos = new THREE.Vector3();
  private readonly ikElbowPos = new THREE.Vector3();
  private readonly ikWristPos = new THREE.Vector3();
  private readonly ikKnucklePos = new THREE.Vector3();
  private readonly ikPole = new THREE.Vector3();
  private readonly ikDir = new THREE.Vector3();
  private readonly ikBend = new THREE.Vector3();
  private readonly ikElbowSol = new THREE.Vector3();
  private readonly ikWristSol = new THREE.Vector3();
  private readonly ikCurDir = new THREE.Vector3();
  private readonly ikTgtDir = new THREE.Vector3();
  private readonly ikHint = new THREE.Vector3();
  private readonly ikCurZ = new THREE.Vector3();
  private readonly ikDesZ = new THREE.Vector3();
  private readonly ikAimPosA = new THREE.Vector3();
  private readonly ikAimPosB = new THREE.Vector3();
  private movementFrozen = false;
  private photoPose: 'none' | 'stand' | 'wave' | 'cheer' = 'none';
  private photoPoseTime = 0;
  private avatarConfig: AvatarConfig = { ...DEFAULT_AVATAR_CONFIG };
  private loadedGender: 'male' | 'female' | null = null;
  private emoteAnimTimer = 0;
  private emoteAnimTarget: 'wave' | 'cheer' | null = null;
  private emoteBubbleSprite: THREE.Sprite | null = null;
  private emoteBubbleTimer = 0;
  private localNickname = '广旅旅人';
  private previewSpinYaw = 0;

  // Fixed-timestep pose interpolation state
  private readonly prevPhysPos = new THREE.Vector3(0, 0.95, 0);
  private readonly currPhysPos = new THREE.Vector3(0, 0.95, 0);
  private prevPhysYaw = 0;
  private currPhysYaw = 0;

  // Follow camera smoothing & collision spring
  private readonly camCurrentPos = new THREE.Vector3(0, 3.2, 6);
  private readonly camCurrentLook = new THREE.Vector3(0, 1.5, 0);
  private camCurrentDist = 6.2;
  private cameraSnapped = false;

  private readonly walkSpeed = 6.4;
  private readonly sprintSpeed = 11.4;
  private readonly jumpImpulse = 9.6;

  constructor(private readonly styleUnifier: StyleUnifier) {
    this.root.name = 'guanglv-player-avatar';
    this.root.userData.perfRole = 'hero';
    this.root.add(this.visualPivot);

    // Soft blob contact shadow grounding the character on plaza/asphalt
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.04;
    this.contactShadow.renderOrder = 2;
    this.root.add(this.contactShadow);

    this.buildFallbackAvatar();
  }

  public async loadModel(
    assetKit: AssetKit,
    avatar: AvatarConfig = this.avatarConfig
  ): Promise<void> {
    const normalized = normalizeAvatarConfig(avatar);
    this.avatarConfig = normalized;
    const url =
      normalized.gender === 'female'
        ? CC0_ASSETS.characters.femaleA
        : CC0_ASSETS.characters.maleA;
    const inst = await assetKit.instantiate(url, this.styleUnifier, {
      targetHeightMeters: normalized.gender === 'female' ? 1.72 : 1.78,
      yawOffset: Math.PI, // Quaternius characters face +Z; align to engine forward -Z
      unifyToon: false, // Preserve multi-material PBR slots (Skin/Eye/Hair/Cloth)
      paletteBlend: 0,
      castShadow: true,
      receiveShadow: true,
    });
    if (!inst) return;

    this.loadedGender = normalized.gender;
    // Swap out previous visual cleanly & dispose previous SkinnedMesh skeletons/materials
    this.mixer?.stopAllAction();
    this.actions.clear();
    StyleUnifier.disposeSubtree(this.visualPivot);
    this.visualPivot.clear();
    this.fallbackParts = null;
    this.armIkRig = null;
    this.visualPivot.add(inst.root);
    await applyAvatarAppearanceAsync(inst.root, this.avatarConfig, this.styleUnifier, assetKit);
    this.armIkRig = this.extractArmIkRig(inst.root);

    if (inst.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(inst.root);
      const findClip = (name: string) =>
        inst.animations.find((c) => c.name.toLowerCase() === name.toLowerCase());

      const mapping: Record<AvatarAnimName, string[]> = {
        idle: ['idle', 'characterarmature|idle_neutral', 'characterarmature|idle', 'static'],
        walk: ['walk', 'characterarmature|walk'],
        sprint: ['sprint', 'run', 'characterarmature|run', 'walk'],
        jump: ['jump', 'fall'],
        sit: ['sit', 'drive', 'idle'],
        drive: ['drive', 'sit', 'idle', 'characterarmature|idle'],
        wave: ['wave', 'characterarmature|wave', 'interact-right', 'emote-yes', 'idle'],
        cheer: ['cheer', 'interact', 'characterarmature|interact', 'wave', 'emote-yes', 'idle'],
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

      const initialAnim: AvatarAnimName =
        this.seatPosture === 'vehicle'
          ? 'drive'
          : this.seatPosture === 'bench'
            ? 'sit'
            : 'idle';
      const startAction = this.actions.get(initialAnim) ?? this.actions.get('idle');
      if (startAction) {
        startAction.play();
        this.currentAnim = this.actions.has(initialAnim) ? initialAnim : 'idle';
      }
      if (this.seatPosture === 'vehicle' && this.handlebarAnchors) {
        this.mixer.update(0);
        this.applyHandlebarArmIK(this.handlebarAnchors);
      }
    }
  }

  public async setAppearance(
    assetKit: AssetKit,
    avatar: AvatarConfig,
    nickname?: string
  ): Promise<void> {
    if (nickname) this.localNickname = nickname;
    const normalized = normalizeAvatarConfig(avatar);
    const genderChanged = this.loadedGender !== normalized.gender;
    this.avatarConfig = normalized;
    if (genderChanged) {
      await this.loadModel(assetKit, normalized);
      return;
    }
    await applyAvatarAppearanceAsync(this.visualPivot, this.avatarConfig, this.styleUnifier, assetKit);
  }

  public getAvatarConfig(): AvatarConfig {
    return { ...this.avatarConfig };
  }

  public getCurrentAnim(): PlayerAnimState {
    return this.currentAnim;
  }

  public triggerQuickEmote(
    text: string,
    anim?: 'wave' | 'cheer',
    nickname?: string
  ): void {
    if (nickname) this.localNickname = nickname;
    if (anim) {
      this.emoteAnimTarget = anim;
      this.emoteAnimTimer = 1.9;
    }
    this.emoteBubbleTimer = 4.0;
    this.emoteBubbleSprite = updateNameplateSprite(
      this.emoteBubbleSprite,
      this.localNickname,
      text,
      this.avatarConfig.primaryColor
    );
    this.emoteBubbleSprite.position.set(0, 2.45, 0);
    if (this.emoteBubbleSprite.parent !== this.root) {
      this.root.add(this.emoteBubbleSprite);
    }
    this.emoteBubbleSprite.visible = true;
  }

  /**
   * Smooth front-facing studio close-up camera for live 3D avatar customization
   * right inside Guanglv Plaza (zero extra WebGL context!).
   */
  public updatePreviewCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    this.previewSpinYaw += dt * 0.22;
    const px = this.root.position.x;
    const py = this.root.position.y;
    const pz = this.root.position.z;
    // Place camera in front of the 6.5-head 1.78m avatar with slight left framing so right wardrobe modal never overlaps
    const frontAngle = this.yaw + Math.PI + Math.sin(this.previewSpinYaw) * 0.22;
    const dist = 3.68;
    const desiredPos = new THREE.Vector3(
      px + Math.sin(frontAngle) * dist,
      py + 1.28,
      pz + Math.cos(frontAngle) * dist
    );
    const rightX = Math.cos(frontAngle);
    const rightZ = -Math.sin(frontAngle);
    const desiredLook = new THREE.Vector3(
      px + rightX * 0.68,
      py + 0.96,
      pz + rightZ * 0.68
    );
    const smooth = 1 - Math.exp(-8 * dt);
    this.camCurrentPos.lerp(desiredPos, smooth);
    this.camCurrentLook.lerp(desiredLook, smooth);
    camera.position.copy(this.camCurrentPos);
    camera.lookAt(this.camCurrentLook);
    if (Math.abs(camera.fov - 42) > 0.1) {
      camera.fov += (42 - camera.fov) * Math.min(1, dt * 7);
      camera.updateProjectionMatrix();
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
    this.seatPosture = 'none';
    this.movementFrozen = false;
    this.photoPose = 'none';
    this.root.visible = true;
    this.contactShadow.visible = true;
    const spawnY = Math.max(position[1] + 0.92, this.floorY + 0.95);
    this.body = physics.createCharacterBody([position[0], spawnY, position[2]]);
    this.yaw = yaw;
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    this.prevPhysPos.set(position[0], spawnY, position[2]);
    this.currPhysPos.set(position[0], spawnY, position[2]);
    this.horizSpeed = 0;
    this.grounded = true;
    this.takeoffLockSec = 0;
    this.airborneSec = 0;
    this.groundElevationY = Math.max(this.floorY, position[1]);
    this.root.position.set(position[0], Math.max(this.floorY, position[1]), position[2]);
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
    this.prevPhysYaw = yaw;
    this.currPhysYaw = yaw;
    this.horizSpeed = 0;
    this.grounded = true;
    this.takeoffLockSec = 0;
    this.airborneSec = 0;
    this.groundElevationY = Math.max(this.floorY, position[1]);
    const spawnY = Math.max(position[1] + 0.92, this.floorY + 0.95);
    if (this.body) {
      this.body.setTranslation({ x: position[0], y: spawnY, z: position[2] }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.prevPhysPos.set(position[0], spawnY, position[2]);
    this.currPhysPos.set(position[0], spawnY, position[2]);
    this.root.position.set(position[0], Math.max(this.floorY, position[1]), position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.cameraSnapped = false;
  }

  /** 自定义活动使用原有装扮和骨架，隐藏陆地接触阴影。 */
  public setActivityPose(active: boolean): THREE.Group {
    this.contactShadow.visible = !active;
    if (active) {
      this.playAnimation('idle');
      this.mixer?.update(0.35);
    }
    return this.visualPivot;
  }

  public setMovementFrozen(frozen: boolean): void {
    this.movementFrozen = frozen;
    if (this.body) {
      this.body.setGravityScale(frozen ? 0 : 1, true);
      if (frozen) {
        this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        const t = this.body.translation();
        this.prevPhysPos.set(t.x, t.y, t.z);
        this.currPhysPos.set(t.x, t.y, t.z);
        this.horizSpeed = 0;
      }
    }
    if (!frozen) {
      this.photoPose = 'none';
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
    }
  }

  public setPhotoPose(pose: 'none' | 'stand' | 'wave' | 'cheer'): void {
    this.photoPose = pose;
    this.photoPoseTime = 0;
    if (pose === 'stand' || pose === 'none') {
      this.visualPivot.rotation.set(0, 0, 0);
      this.visualPivot.position.set(0, 0, 0);
      this.playAnimation('idle');
    } else if (pose === 'wave') {
      this.playAnimation('idle');
    } else if (pose === 'cheer') {
      this.playAnimation('jump');
    }
  }

  public setSeatedOnVehicle(seated: boolean, anchors?: HandlebarGripAnchors | null): void {
    this.seatPosture = seated ? 'vehicle' : 'none';
    this.handlebarAnchors = seated ? (anchors ?? null) : null;
    this.contactShadow.visible = !seated;
    if (seated) {
      this.root.visible = true;
      this.playAnimation('drive');
      if (this.handlebarAnchors) {
        this.mixer?.update(0);
        this.applyHandlebarArmIK(this.handlebarAnchors);
      }
    } else {
      this.playAnimation('idle');
    }
  }

  public setSeatedOnBench(seated: boolean): void {
    this.seatPosture = seated ? 'bench' : 'none';
    this.handlebarAnchors = null;
    this.contactShadow.visible = !seated;
    if (seated) {
      this.root.visible = true;
      this.playAnimation('sit');
    } else {
      this.playAnimation('idle');
    }
  }

  // 场景接管位移时，沿用角色原来的步态和换姿过渡，避免用骨骼硬摆迈步。
  public updateActivityWalk(dt: number, speed: number): void {
    if (!this.movementFrozen || !this.mixer || !this.actions.has('walk')) {
      this.syncVisual(dt, 1);
      return;
    }
    this.playAnimation('walk');
    this.mixer.update(Math.min(dt, 0.05) * Math.min(1.6, Math.max(0.45, speed / 1.65)));
  }

  public updateSeated(dt: number): void {
    if (this.mixer && this.seatPosture !== 'none') {
      this.mixer.update(dt);
    }
    if (this.seatPosture === 'vehicle' && this.handlebarAnchors) {
      this.applyHandlebarArmIK(this.handlebarAnchors);
    }
  }

  private extractArmIkRig(root: THREE.Object3D): ArmIkRig | null {
    const byKey = new Map<string, THREE.Object3D>();
    root.traverse((obj) => {
      const key = obj.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key && !byKey.has(key)) {
        byKey.set(key, obj);
      }
    });
    const upperL = byKey.get('upperarml');
    const lowerL = byKey.get('lowerarml');
    const wristL = byKey.get('wristl');
    const upperR = byKey.get('upperarmr');
    const lowerR = byKey.get('lowerarmr');
    const wristR = byKey.get('wristr');
    if (!upperL || !lowerL || !wristL || !upperR || !lowerR || !wristR) {
      return null;
    }
    return {
      left: {
        upper: upperL,
        lower: lowerL,
        wrist: wristL,
        middleKnuckle: byKey.get('middle2l') ?? null,
      },
      right: {
        upper: upperR,
        lower: lowerR,
        wrist: wristR,
        middleKnuckle: byKey.get('middle2r') ?? null,
      },
    };
  }

  private aimBoneWorld(
    bone: THREE.Object3D,
    child: THREE.Object3D,
    targetDirWorld: THREE.Vector3,
    hintZWorld: THREE.Vector3
  ): void {
    const parent = bone.parent;
    if (!parent) return;
    bone.updateMatrixWorld(true);
    bone.getWorldPosition(this.ikAimPosA);
    child.getWorldPosition(this.ikAimPosB);
    this.ikCurDir.subVectors(this.ikAimPosB, this.ikAimPosA);
    if (this.ikCurDir.lengthSq() < 1e-8) return;
    this.ikCurDir.normalize();

    this.ikTgtDir.copy(targetDirWorld);
    if (this.ikTgtDir.lengthSq() < 1e-8) return;
    this.ikTgtDir.normalize();

    bone.getWorldQuaternion(this.ikCurQ);
    this.ikDeltaQ.setFromUnitVectors(this.ikCurDir, this.ikTgtDir);
    this.ikNewWorldQ.multiplyQuaternions(this.ikDeltaQ, this.ikCurQ);

    // Twist around bone axis so bone's local +Z aligns toward ergonomic dorsal hint
    this.ikCurZ.set(0, 0, 1).applyQuaternion(this.ikNewWorldQ);
    this.ikCurZ.addScaledVector(this.ikTgtDir, -this.ikCurZ.dot(this.ikTgtDir));
    this.ikDesZ.copy(hintZWorld).addScaledVector(this.ikTgtDir, -hintZWorld.dot(this.ikTgtDir));
    if (this.ikCurZ.lengthSq() > 1e-6 && this.ikDesZ.lengthSq() > 1e-6) {
      this.ikCurZ.normalize();
      this.ikDesZ.normalize();
      this.ikTwistQ.setFromUnitVectors(this.ikCurZ, this.ikDesZ);
      this.ikNewWorldQ.premultiply(this.ikTwistQ);
    }

    parent.getWorldQuaternion(this.ikParentQ);
    bone.quaternion.copy(this.ikParentQ).invert().multiply(this.ikNewWorldQ);
    bone.updateMatrixWorld(true);
  }

  /**
   * Analytic zero-allocation 2-bone arm IK locking male/female hands in a natural
   * pronated overhand grip onto live steering-coupled handlebar grip anchors.
   */
  private applyHandlebarArmIK(anchors: HandlebarGripAnchors): void {
    const rig = this.armIkRig;
    if (!rig) return;
    const steerPivot = anchors.left.parent;
    if (!steerPivot) return;

    steerPivot.updateMatrixWorld(true);
    this.root.updateMatrixWorld(true);

    steerPivot.getWorldQuaternion(this.ikSteerQ);
    this.ikSteerRight.set(1, 0, 0).applyQuaternion(this.ikSteerQ).normalize();
    this.ikSteerUp.set(0, 1, 0).applyQuaternion(this.ikSteerQ).normalize();
    this.ikSteerFwd.set(0, 0, -1).applyQuaternion(this.ikSteerQ).normalize();

    const pitchDown = 0.384; // 22 deg neutral forearm-to-hand line onto waist-height grips (zero wrist hump!)
    const cosP = Math.cos(pitchDown);
    const sinP = Math.sin(pitchDown);

    const sides: ReadonlyArray<{ side: 'left' | 'right'; chain: ArmIkChain; anchor: THREE.Object3D }> = [
      { side: 'left', chain: rig.left, anchor: anchors.left },
      { side: 'right', chain: rig.right, anchor: anchors.right },
    ];

    for (const { side, chain, anchor } of sides) {
      const sign = side === 'left' ? -1 : 1;

      // Desired Wrist world basis: +X along handlebar right, +Y forward & down 14 deg, +Z dorsal UP & forward 14 deg
      this.ikWX.copy(this.ikSteerRight);
      this.ikWY.copy(this.ikSteerFwd).multiplyScalar(cosP).addScaledVector(this.ikSteerUp, -sinP).normalize();
      this.ikWZ.crossVectors(this.ikWX, this.ikWY).normalize();
      this.ikMat.makeBasis(this.ikWX, this.ikWY, this.ikWZ);
      this.ikWristQ.setFromRotationMatrix(this.ikMat);

      // Subtle ±4 deg ergonomic inward hand yaw
      this.ikYawQ.setFromAxisAngle(this.ikSteerUp, sign * 0.0698);
      this.ikWristQ.premultiply(this.ikYawQ);

      // Measure live scaled bone lengths so both 1.78m male & 1.72m female stay millimeter-accurate
      chain.upper.getWorldPosition(this.ikShoulderPos);
      chain.lower.getWorldPosition(this.ikElbowPos);
      chain.wrist.getWorldPosition(this.ikWristPos);
      const L1 = this.ikShoulderPos.distanceTo(this.ikElbowPos);
      const L2 = this.ikElbowPos.distanceTo(this.ikWristPos);
      if (L1 < 0.05 || L2 < 0.05) continue;

      let palmLen = 0.145;
      if (chain.middleKnuckle) {
        chain.middleKnuckle.getWorldPosition(this.ikKnucklePos);
        const measured = this.ikWristPos.distanceTo(this.ikKnucklePos);
        if (measured > 0.06 && measured < 0.26) {
          palmLen = measured;
        }
      }

      // Place grip cylinder center concentrically inside the palm hollow & curled finger ring
      anchor.getWorldPosition(this.ikGripPos);
      this.ikLocalOff.set(sign * 0.08 * palmLen, 0.88 * palmLen, -0.22 * palmLen);
      this.ikLocalOff.applyQuaternion(this.ikWristQ);
      this.ikTargetWrist.subVectors(this.ikGripPos, this.ikLocalOff);

      // Analytic 2-bone IK triangle with natural downward-and-slightly-outward elbow pole
      this.ikDir.subVectors(this.ikTargetWrist, this.ikShoulderPos);
      const rawDist = this.ikDir.length();
      if (rawDist < 1e-4) continue;
      this.ikDir.divideScalar(rawDist);

      const minReach = Math.abs(L1 - L2) + 0.02;
      const maxReach = (L1 + L2) * 0.992;
      const dist = Math.max(minReach, Math.min(maxReach, rawDist));

      const cosA = Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist)));
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

      this.ikPole
        .copy(this.ikSteerRight)
        .multiplyScalar(sign * 0.42)
        .addScaledVector(this.ikSteerUp, -0.88)
        .addScaledVector(this.ikSteerFwd, -0.22);
      this.ikBend.copy(this.ikPole).addScaledVector(this.ikDir, -this.ikPole.dot(this.ikDir));
      if (this.ikBend.lengthSq() < 1e-6) {
        this.ikBend.copy(this.ikSteerUp).negate();
        this.ikBend.addScaledVector(this.ikDir, -this.ikBend.dot(this.ikDir));
      }
      this.ikBend.normalize();

      this.ikElbowSol
        .copy(this.ikShoulderPos)
        .addScaledVector(this.ikDir, L1 * cosA)
        .addScaledVector(this.ikBend, L1 * sinA);
      this.ikWristSol.copy(this.ikShoulderPos).addScaledVector(this.ikDir, dist);

      // Aim upper arm -> solved elbow
      this.ikHint.copy(this.ikSteerUp).multiplyScalar(0.85).addScaledVector(this.ikSteerFwd, 0.5);
      this.ikTgtDir.subVectors(this.ikElbowSol, this.ikShoulderPos);
      this.aimBoneWorld(chain.upper, chain.lower, this.ikTgtDir, this.ikHint);

      // Aim forearm -> solved wrist (using live solved elbow position)
      chain.lower.getWorldPosition(this.ikElbowPos);
      this.ikTgtDir.subVectors(this.ikWristSol, this.ikElbowPos);
      this.ikHint.set(0, 0, 1).applyQuaternion(this.ikWristQ);
      this.aimBoneWorld(chain.lower, chain.wrist, this.ikTgtDir, this.ikHint);

      // Lock wrist world orientation directly onto live handlebar grip basis
      const wristParent = chain.wrist.parent;
      if (wristParent) {
        wristParent.getWorldQuaternion(this.ikParentQ);
        chain.wrist.quaternion.copy(this.ikParentQ).invert().multiply(this.ikWristQ);
        chain.wrist.updateMatrixWorld(true);
      }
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

  public capturePrePhysicsStep(): void {
    if (!this.body) return;
    const t = this.body.translation();
    this.prevPhysPos.set(t.x, t.y, t.z);
    this.prevPhysYaw = this.yaw;
  }

  public capturePostPhysicsStep(): void {
    if (!this.body) return;
    const t = this.body.translation();
    this.currPhysPos.set(t.x, t.y, t.z);
    this.currPhysYaw = this.yaw;
  }

  public applyControls(
    dt: number,
    input: InputState,
    cameraState: Pick<CameraOrbitState, 'yaw' | 'pitch'>
  ): PlayerMotionEvents {
    const clampedDt = Math.min(dt, 0.05);
    let justJumped = false;
    let justLanded = false;
    const wasGrounded = this.grounded;

    if (this.movementFrozen) {
      if (this.body) {
        this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
      this.horizSpeed = 0;
      this.jumpWasDown = input.jump;
      return {
        horizSpeed: 0,
        grounded: true,
        sprinting: false,
        justJumped: false,
        justLanded: false,
      };
    }

    if (this.body) {
      const linvel = this.body.linvel();
      const pos = this.body.translation();
      this.takeoffLockSec = Math.max(0, this.takeoffLockSec - clampedDt);

      let rayGrounded = false;
      if (this.physics) {
        const bodyCenter: Vec3Tuple = [pos.x, pos.y, pos.z];
        rayGrounded = this.physics.checkFootGrounded(bodyCenter, 0.9, this.body);
        const dropDist = this.physics.castGroundRay(
          [pos.x, pos.y - 0.66, pos.z],
          6.0,
          this.body
        );
        if (dropDist !== null) {
          this.groundElevationY = Math.max(this.floorY, pos.y - 0.66 - dropDist);
        } else {
          this.groundElevationY = this.floorY;
        }
      } else {
        rayGrounded = pos.y <= 0.96;
        this.groundElevationY = this.floorY;
      }

      if (this.takeoffLockSec > 0 || linvel.y > 1.5) {
        this.grounded = false;
      } else {
        this.grounded = rayGrounded;
      }

      if (this.grounded) {
        this.airborneSec = 0;
        if (!wasGrounded) {
          justLanded = true;
        }
      } else {
        this.airborneSec += clampedDt;
      }

      const moveForward = input.throttle;
      const moveRight = input.steer;
      const moveMag = Math.hypot(moveForward, moveRight);

      // Pure camera-relative WASD (walking NEVER forces or pulls camera yaw!)
      const refYaw = cameraState.yaw;
      const fwdX = -Math.sin(refYaw);
      const fwdZ = -Math.cos(refYaw);
      const rightX = Math.cos(refYaw);
      const rightZ = -Math.sin(refYaw);

      let targetVx = 0;
      let targetVz = 0;
      let effectiveSprint = input.boost;

      if (moveMag > 0.05) {
        const clampedMag = Math.min(1, moveMag);
        const normF = moveForward / Math.max(1, moveMag);
        const normR = moveRight / Math.max(1, moveMag);
        const dirX = fwdX * normF + rightX * normR;
        const dirZ = fwdZ * normF + rightZ * normR;
        const dirLen = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / dirLen;
        const nz = dirZ / dirLen;

        let targetSpd: number;
        if (input.source === 'touch') {
          const deadzone = 0.08;
          const analog = Math.max(0, Math.min(1, (clampedMag - deadzone) / (1 - deadzone)));
          // Full outer rim push (>= 92%) auto-sprints smoothly like Genshin / Eggy Party
          const rimAutoSprint = analog >= 0.92;
          effectiveSprint = input.boost || rimAutoSprint;
          if (effectiveSprint) {
            targetSpd = this.sprintSpeed;
          } else {
            const speedCurve = 0.24 + 0.76 * Math.pow(analog, 1.12);
            targetSpd = this.walkSpeed * speedCurve;
          }
        } else {
          targetSpd = input.boost ? this.sprintSpeed : this.walkSpeed;
        }

        targetVx = nx * targetSpd;
        targetVz = nz * targetSpd;

        // Smoothly rotate character to face travel direction
        const desiredYaw = Math.atan2(-nx, -nz);
        const diff = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
        this.yaw += diff * Math.min(1, clampedDt * 14);
      }

      const blend = Math.min(1, clampedDt * (moveMag > 0.05 ? 14 : 18));
      const vx = linvel.x + (targetVx - linvel.x) * blend;
      const vz = linvel.z + (targetVz - linvel.z) * blend;
      let vy = linvel.y;

      // 0.12s Coyote Time makes mobile thumb jumps feel crisp & forgiving
      const canCoyoteJump = this.grounded || (this.airborneSec <= 0.12 && this.takeoffLockSec <= 0);
      if (input.jump && !this.jumpWasDown && canCoyoteJump) {
        vy = this.jumpImpulse;
        this.grounded = false;
        this.takeoffLockSec = 0.12;
        this.airborneSec = 0.15;
        justJumped = true;
      }
      this.jumpWasDown = input.jump;

      this.body.setLinvel({ x: vx, y: vy, z: vz }, true);
      this.horizSpeed = Math.hypot(vx, vz);
    }

    return {
      horizSpeed: this.horizSpeed,
      grounded: this.grounded && this.takeoffLockSec <= 0,
      sprinting: (input.boost || this.horizSpeed > 8.6) && this.horizSpeed > 7.5 && this.grounded,
      justJumped,
      justLanded,
    };
  }

  public isRestingOnGround(): boolean {
    return this.grounded && !this.movementFrozen && this.body?.isSleeping() === true;
  }

  public syncVisual(dt: number, alpha: number): void {
    const clampedDt = Math.min(dt, 0.05);
    const t = Math.max(0, Math.min(1, alpha));

    if (this.body && !this.movementFrozen) {
      const ix = this.prevPhysPos.x + (this.currPhysPos.x - this.prevPhysPos.x) * t;
      const iy = this.prevPhysPos.y + (this.currPhysPos.y - this.prevPhysPos.y) * t;
      const iz = this.prevPhysPos.z + (this.currPhysPos.z - this.prevPhysPos.z) * t;
      const yawDiff = Math.atan2(
        Math.sin(this.currPhysYaw - this.prevPhysYaw),
        Math.cos(this.currPhysYaw - this.prevPhysYaw)
      );
      const iyaw = this.prevPhysYaw + yawDiff * t;

      const footY = Math.max(this.floorY, iy - 0.9);
      this.root.position.set(ix, footY, iz);
      this.root.rotation.set(0, iyaw, 0);

      // Keep contact shadow glued to ground/step surface below feet
      const airHeight = Math.max(0, footY - this.groundElevationY);
      const shadowScale = Math.max(0.42, 1 - airHeight * 0.16);
      this.contactShadow.scale.setScalar(shadowScale);
      this.contactShadow.position.y = -airHeight + 0.04;
    }

    if (this.emoteBubbleTimer > 0) {
      this.emoteBubbleTimer = Math.max(0, this.emoteBubbleTimer - clampedDt);
      if (this.emoteBubbleTimer <= 0 && this.emoteBubbleSprite) {
        this.emoteBubbleSprite.visible = false;
      }
    }
    if (this.emoteAnimTimer > 0) {
      this.emoteAnimTimer = Math.max(0, this.emoteAnimTimer - clampedDt);
      if (this.emoteAnimTimer <= 0) {
        this.emoteAnimTarget = null;
      }
    }

    if (this.seatPosture === 'bench') {
      this.playAnimation('sit');
    } else if (this.seatPosture === 'vehicle') {
      this.playAnimation('drive');
    } else if (this.movementFrozen && this.photoPose !== 'none') {
      this.photoPoseTime += clampedDt;
      if (this.photoPose === 'wave') {
        this.playAnimation('wave');
        this.visualPivot.position.y = 0;
        this.visualPivot.rotation.z = Math.sin(this.photoPoseTime * 5.0) * 0.06;
      } else if (this.photoPose === 'cheer') {
        this.playAnimation('cheer');
        this.visualPivot.position.y = Math.abs(Math.sin(this.photoPoseTime * 4.2)) * 0.12;
        this.visualPivot.rotation.z = Math.sin(this.photoPoseTime * 4.2) * 0.04;
      } else {
        this.playAnimation('idle');
        this.visualPivot.position.set(0, 0, 0);
        this.visualPivot.rotation.set(0, 0, 0);
      }
    } else if (!this.grounded && (this.takeoffLockSec > 0 || this.airborneSec > 0.12)) {
      this.playAnimation('jump');
    } else if (this.horizSpeed > 8.2) {
      this.playAnimation('sprint');
    } else if (this.horizSpeed > 0.6) {
      this.playAnimation('walk');
    } else if (this.emoteAnimTarget) {
      this.playAnimation(this.emoteAnimTarget);
    } else {
      this.playAnimation('idle');
    }

    if (this.mixer) {
      this.mixer.update(clampedDt);
      if (this.seatPosture === 'vehicle' && this.handlebarAnchors) {
        this.applyHandlebarArmIK(this.handlebarAnchors);
      }
    } else if (this.fallbackParts) {
      this.walkPhase += clampedDt * (this.horizSpeed > 0.5 ? this.horizSpeed * 1.5 : 0);
      const swing = this.horizSpeed > 0.5 ? Math.sin(this.walkPhase) * 0.65 : 0;
      this.fallbackParts.leftLeg.rotation.x = swing;
      this.fallbackParts.rightLeg.rotation.x = -swing;
      this.fallbackParts.leftArm.rotation.x = -swing * 0.8;
      this.fallbackParts.rightArm.rotation.x = swing * 0.8;
    }
  }

  public updateOnFoot(
    dt: number,
    input: InputState,
    cameraState: Pick<CameraOrbitState, 'yaw' | 'pitch'>
  ): PlayerMotionEvents {
    const events = this.applyControls(dt, input, cameraState);
    this.capturePrePhysicsStep();
    this.capturePostPhysicsStep();
    this.syncVisual(dt, 1);
    return events;
  }

  public updateFollowCamera(
    camera: THREE.PerspectiveCamera,
    dt: number,
    cameraState: CameraOrbitState,
    physics?: PhysicsWorld | null
  ): void {
    const yaw = cameraState.yaw;
    const pitch = cameraState.pitch;
    const targetDist = 6.2 * cameraState.zoom;

    const pivotX = this.root.position.x - this.cameraLead * Math.sin(yaw);
    const pivotY = this.root.position.y + 1.58;
    const pivotZ = this.root.position.z - this.cameraLead * Math.cos(yaw);

    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const dirX = Math.sin(yaw) * cosP;
    const dirY = sinP;
    const dirZ = Math.cos(yaw) * cosP;

    // Rapier3D anti-clipping raycast from shoulder pivot to desired camera location
    let allowedDist = targetDist;
    if (physics) {
      const rawTarget: Vec3Tuple = [
        pivotX + dirX * targetDist,
        pivotY + dirY * targetDist,
        pivotZ + dirZ * targetDist,
      ];
      const hitDist = physics.castCameraRay([pivotX, pivotY, pivotZ], rawTarget, this.body);
      if (hitDist !== null) {
        allowedDist = Math.max(0.85, hitDist - 0.35);
      }
    }

    // Pull in briskly on collision to prevent wall clipping; ease back out smoothly when clear
    if (!this.cameraSnapped) {
      this.camCurrentDist = allowedDist;
    } else if (allowedDist < this.camCurrentDist) {
      this.camCurrentDist += (allowedDist - this.camCurrentDist) * Math.min(1, dt * 28);
    } else {
      this.camCurrentDist += (allowedDist - this.camCurrentDist) * (1 - Math.exp(-8 * dt));
    }

    const desiredPos = new THREE.Vector3(
      pivotX + dirX * this.camCurrentDist,
      Math.max(this.root.position.y + 0.45, pivotY + dirY * this.camCurrentDist),
      pivotZ + dirZ * this.camCurrentDist
    );

    // Look slightly above & ahead of player along camera view ray so 360° horizon & tall HQ frame majestically
    const desiredLook = new THREE.Vector3(
      pivotX - Math.sin(yaw) * 3.8,
      pivotY + 0.65 - sinP * 1.4,
      pivotZ - Math.cos(yaw) * 3.8
    );

    if (!this.cameraSnapped) {
      this.camCurrentPos.copy(desiredPos);
      this.camCurrentLook.copy(desiredLook);
      this.cameraSnapped = true;
    } else {
      const posSmooth = 1 - Math.exp(-16 * dt);
      const lookSmooth = 1 - Math.exp(-18 * dt);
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

  public seedCameraPosition(pos: THREE.Vector3, look?: THREE.Vector3): void {
    this.camCurrentPos.copy(pos);
    if (look) this.camCurrentLook.copy(look);
    this.cameraSnapped = true;
  }

  public dispose(): void {
    this.detachFromPhysics();
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.actions.clear();
    StyleUnifier.disposeSubtree(this.root);
  }
}
