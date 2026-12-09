import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { InputState, Vec3Tuple, VehicleTelemetry } from '@guanglv/shared-protocol';
import { GUANGLV_PALETTE } from './palette';
import { PhysicsWorld } from './physics';
import { StyleUnifier } from './style-unifier';

export interface VehicleConfig {
  bodyColor?: number;
  accentColor?: number;
  maxForwardSpeed?: number; // m/s
  boostSpeed?: number; // m/s
  maxReverseSpeed?: number; // m/s
  acceleration?: number;
  turnRate?: number;
}

/**
 * Low-Poly Guanglv Sightseeing SUV Actor.
 * Combines arcade-crisp driving physics on Rapier3D with headlights, brake lights,
 * spinning wheels, body roll/pitch animation, synthesized horn audio, and chase camera.
 */
export class VehicleActor {
  public readonly root = new THREE.Group();
  private readonly chassisGroup = new THREE.Group();
  private readonly wheels: THREE.Object3D[] = [];
  private readonly frontWheelPivots: THREE.Object3D[] = [];
  private readonly headlightMeshes: THREE.Mesh[] = [];
  private readonly taillightMeshes: THREE.Mesh[] = [];
  private readonly headlightCones: THREE.Mesh[] = [];
  private readonly headlightSpotLeft: THREE.SpotLight;
  private readonly headlightSpotRight: THREE.SpotLight;
  private readonly hornWaveRing: THREE.Mesh;

  private body: RAPIER.RigidBody | null = null;
  private yaw = 0;
  private forwardSpeed = 0;
  private steerAngle = 0;
  private wheelSpin = 0;
  private hornWaveTimer = 0;
  private hornWasDown = false;
  private audioCtx: AudioContext | null = null;

  private readonly maxForwardSpeed: number;
  private readonly boostSpeed: number;
  private readonly maxReverseSpeed: number;
  private readonly acceleration: number;
  private readonly turnRate: number;

  // Chase camera smoothing vectors
  private readonly camCurrentPos = new THREE.Vector3(0, 6, 12);
  private readonly camCurrentLook = new THREE.Vector3(0, 1.5, 0);
  private cameraSnapped = false;

  constructor(unifier: StyleUnifier, config: VehicleConfig = {}) {
    this.maxForwardSpeed = config.maxForwardSpeed ?? 27; // ~97 km/h
    this.boostSpeed = config.boostSpeed ?? 39; // ~140 km/h
    this.maxReverseSpeed = config.maxReverseSpeed ?? 11;
    this.acceleration = config.acceleration ?? 24;
    this.turnRate = config.turnRate ?? 2.35;

    this.root.name = 'guanglv-player-vehicle';
    this.root.add(this.chassisGroup);

    const bodyColor = config.bodyColor ?? GUANGLV_PALETTE.brandTeal;
    const accentColor = config.accentColor ?? GUANGLV_PALETTE.brandGold;

    const bodyMat = unifier.getToonMaterial(bodyColor);
    const roofMat = unifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
    const accentMat = unifier.getToonMaterial(accentColor);
    const glassMat = unifier.getToonMaterial(0x38bdf8, {
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.12,
    });
    const bumperMat = unifier.getToonMaterial(GUANGLV_PALETTE.asphaltDark);
    const tireMat = unifier.getToonMaterial(0x1f2937);
    const rimMat = unifier.getToonMaterial(0xe2e8f0);

    // Lower body
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 4.2), bodyMat);
    lowerBody.position.set(0, 0.72, 0);
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    unifier.attachOutline(lowerBody, 1.03);
    this.chassisGroup.add(lowerBody);

    // Gold Guanglv side stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 3.85), accentMat);
    stripe.position.set(0, 0.62, 0);
    this.chassisGroup.add(stripe);

    // Cabin / Greenhouse
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.68, 2.25), roofMat);
    cabin.position.set(0, 1.38, 0.15);
    cabin.castShadow = true;
    unifier.attachOutline(cabin, 1.03);
    this.chassisGroup.add(cabin);

    // Windshield & side windows
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.46, 2.3), glassMat);
    windshield.position.set(0, 1.36, 0.15);
    this.chassisGroup.add(windshield);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.83, 0.42, 1.95), glassMat);
    sideGlass.position.set(0, 1.36, 0.15);
    this.chassisGroup.add(sideGlass);

    // Roof luggage rack + Guanglv badge bar
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 1.55), bumperMat);
    rack.position.set(0, 1.78, 0.25);
    this.chassisGroup.add(rack);

    const roofSign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.24), accentMat);
    roofSign.position.set(0, 1.88, -0.25);
    this.chassisGroup.add(roofSign);

    // Front & rear bumpers
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.28, 0.25), bumperMat);
    frontBumper.position.set(0, 0.44, -2.14);
    this.chassisGroup.add(frontBumper);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.28, 0.25), bumperMat);
    rearBumper.position.set(0, 0.44, 2.14);
    this.chassisGroup.add(rearBumper);

    // Spare wheel mounted on rear tailgate (iconic SUV vibe!)
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 12), tireMat);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 0.92, 2.2);
    this.chassisGroup.add(spareTire);

    // Headlights & Taillights
    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff8dc,
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    for (const side of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.08), headlightMat);
      hl.position.set(side, 0.82, -2.12);
      this.chassisGroup.add(hl);
      this.headlightMeshes.push(hl);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.15, 9, 10, 1, true), coneMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(side, 0.62, -6.7);
      cone.visible = false;
      this.chassisGroup.add(cone);
      this.headlightCones.push(cone);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.08), taillightMat);
      tl.position.set(side, 0.82, 2.12);
      this.chassisGroup.add(tl);
      this.taillightMeshes.push(tl);
    }

    // Real spotlights for illuminating the dark tunnel walls
    this.headlightSpotLeft = this.createHeadlightSpot(-0.68);
    this.headlightSpotRight = this.createHeadlightSpot(0.68);

    // 4 wheels
    const wheelOffsets: Array<[number, number, number, boolean]> = [
      [-1.08, 0.38, -1.32, true],
      [1.08, 0.38, -1.32, true],
      [-1.08, 0.38, 1.32, false],
      [1.08, 0.38, 1.32, false],
    ];
    for (const [wx, wy, wz, isFront] of wheelOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);

      const wheelGroup = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheelGroup.add(tire);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.32, 8), rimMat);
      rim.rotation.z = Math.PI / 2;
      wheelGroup.add(rim);

      pivot.add(wheelGroup);
      this.root.add(pivot);
      this.wheels.push(wheelGroup);
      if (isFront) {
        this.frontWheelPivots.push(pivot);
      }
    }

    // Expanding visual horn ring
    const ringGeo = new THREE.RingGeometry(0.8, 1.05, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hornWaveRing = new THREE.Mesh(ringGeo, ringMat);
    this.hornWaveRing.rotation.x = -Math.PI / 2;
    this.hornWaveRing.position.set(0, 0.35, -1.5);
    this.root.add(this.hornWaveRing);
  }

  private createHeadlightSpot(xOffset: number): THREE.SpotLight {
    const spot = new THREE.SpotLight(0xfff5d6, 0, 55, Math.PI * 0.28, 0.6, 1.1);
    spot.position.set(xOffset, 0.85, -2.05);
    const target = new THREE.Object3D();
    target.position.set(xOffset * 1.3, 0.3, -18);
    this.chassisGroup.add(target);
    spot.target = target;
    this.chassisGroup.add(spot);
    return spot;
  }

  public attachToPhysics(physics: PhysicsWorld, position: Vec3Tuple, yaw: number): void {
    this.body = physics.createVehicleBody(
      [position[0], Math.max(position[1], 0.8), position[2]],
      yaw
    );
    this.yaw = yaw;
    this.forwardSpeed = 0;
    this.root.position.set(position[0], position[1], position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.cameraSnapped = false;
  }

  public detachFromPhysics(): void {
    this.body = null;
  }

  public teleport(position: Vec3Tuple, yaw: number, entrySpeed = 0): void {
    this.yaw = yaw;
    this.forwardSpeed = entrySpeed;
    this.steerAngle = 0;
    const spawnY = Math.max(position[1], 0.65);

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

    this.root.position.set(position[0], Math.max(0, position[1]), position[2]);
    this.root.rotation.set(0, yaw, 0);
    this.cameraSnapped = false;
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

  /**
   * Physics-backed free driving update in a world.
   */
  public updateInWorld(dt: number, input: InputState): void {
    const clampedDt = Math.min(dt, 0.05);

    if (this.body) {
      const linvel = this.body.linvel();
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const currentForward = linvel.x * fwdX + linvel.z * fwdZ;

      const targetMax = input.boost ? this.boostSpeed : this.maxForwardSpeed;
      const accel = input.boost ? this.acceleration * 1.45 : this.acceleration;

      let nextSpeed = currentForward;
      if (input.handbrake || input.brake) {
        const brakeDecel = 38 * clampedDt;
        if (Math.abs(nextSpeed) <= brakeDecel) {
          nextSpeed = 0;
        } else {
          nextSpeed -= Math.sign(nextSpeed) * brakeDecel;
        }
      } else if (Math.abs(input.throttle) > 0.02) {
        if (input.throttle > 0) {
          nextSpeed = Math.min(targetMax, nextSpeed + input.throttle * accel * clampedDt);
        } else {
          nextSpeed = Math.max(
            -this.maxReverseSpeed,
            nextSpeed + input.throttle * accel * 0.85 * clampedDt
          );
        }
      } else {
        // Gentle coasting drag
        nextSpeed *= Math.exp(-1.7 * clampedDt);
        if (Math.abs(nextSpeed) < 0.08) nextSpeed = 0;
      }

      // Smooth steering scaled by speed
      const speedRatio = Math.min(1, Math.abs(nextSpeed) / 6.5);
      const reverseSign = nextSpeed >= -0.2 ? 1 : -1;
      const highSpeedSteerDamp = 1 - Math.min(0.38, Math.abs(nextSpeed) / 65);
      const yawDelta =
        -input.steer *
        this.turnRate *
        speedRatio *
        highSpeedSteerDamp *
        reverseSign *
        clampedDt;

      this.yaw += yawDelta;
      this.forwardSpeed = nextSpeed;

      const newFwdX = -Math.sin(this.yaw);
      const newFwdZ = -Math.cos(this.yaw);
      const lateralGrip = input.handbrake ? 0.92 : 0.72;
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

      const pos = this.body.translation();
      // Sync mesh (body center is ~0.55 above wheel contact)
      this.root.position.set(pos.x, Math.max(0, pos.y - 0.55), pos.z);
      this.root.rotation.set(0, this.yaw, 0);
    }

    this.updateVisualAnimations(clampedDt, input);
  }

  /**
   * Lightweight kinematic cruise update inside the infinite highway tunnel micro-scene.
   */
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
    // Subtle visual yaw lean when nudging lane inside tunnel
    this.yaw = -input.steer * 0.08;
    this.root.rotation.set(0, this.yaw, 0);

    this.updateVisualAnimations(clampedDt, input);
  }

  private updateVisualAnimations(dt: number, input: InputState): void {
    // Wheel spin & front wheel steering angle
    this.wheelSpin -= (this.forwardSpeed * dt) / 0.38;
    for (const w of this.wheels) {
      w.rotation.x = this.wheelSpin;
    }

    const targetSteerAngle = -input.steer * 0.45;
    this.steerAngle += (targetSteerAngle - this.steerAngle) * Math.min(1, dt * 12);
    for (const pivot of this.frontWheelPivots) {
      pivot.rotation.y = this.steerAngle;
    }

    // Playful Low-Poly suspension body roll & pitch
    const targetRoll = input.steer * Math.min(1, Math.abs(this.forwardSpeed) / 18) * 0.075;
    const targetPitch =
      (input.handbrake || input.brake ? 0.045 : -input.throttle * 0.025) *
      (input.boost ? 1.5 : 1);
    this.chassisGroup.rotation.z += (targetRoll - this.chassisGroup.rotation.z) * Math.min(1, dt * 10);
    this.chassisGroup.rotation.x += (targetPitch - this.chassisGroup.rotation.x) * Math.min(1, dt * 10);

    // Brighten taillights when braking or reversing
    const braking = input.handbrake || input.brake || input.throttle < -0.1;
    for (const tl of this.taillightMeshes) {
      (tl.material as THREE.MeshBasicMaterial).color.setHex(braking ? 0xff2222 : 0x991b1b);
    }

    // Horn sound & expanding pulse ring
    if (input.horn && !this.hornWasDown) {
      this.triggerHorn();
    }
    this.hornWasDown = input.horn;

    if (this.hornWaveTimer > 0) {
      this.hornWaveTimer = Math.max(0, this.hornWaveTimer - dt);
      const t = 1 - this.hornWaveTimer / 0.55;
      const scale = 1 + t * 5.2;
      this.hornWaveRing.scale.setScalar(scale);
      (this.hornWaveRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    } else {
      (this.hornWaveRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }
  }

  public triggerHorn(): void {
    this.hornWaveTimer = 0.55;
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
      // Friendly dual-tone highway SUV horn (F4 + A4)
      for (const freq of [349.23, 440.0]) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.3);
      }
    } catch {
      // Ignore audio autoplay failures gracefully
    }
  }

  public updateChaseCamera(
    camera: THREE.PerspectiveCamera,
    dt: number,
    orbit: { yaw: number; pitch: number },
    inTunnel: boolean
  ): void {
    const baseDist = inTunnel ? 8.2 : 10.6;
    const baseHeight = inTunnel ? 3.2 : 4.9;
    const speedRatio = Math.min(1, Math.abs(this.forwardSpeed) / this.boostSpeed);
    const dynamicDist = baseDist + speedRatio * (inTunnel ? 0.6 : 2.1);

    const totalYaw = this.yaw + orbit.yaw;
    const backX = Math.sin(totalYaw);
    const backZ = Math.cos(totalYaw);

    const desiredPos = new THREE.Vector3(
      this.root.position.x + backX * dynamicDist,
      this.root.position.y + baseHeight + orbit.pitch * 5.0,
      this.root.position.z + backZ * dynamicDist
    );

    const lookAhead = inTunnel ? 16 : 6.5;
    const desiredLook = new THREE.Vector3(
      this.root.position.x - Math.sin(this.yaw) * lookAhead,
      this.root.position.y + (inTunnel ? 1.5 : 1.7),
      this.root.position.z - Math.cos(this.yaw) * lookAhead
    );

    if (!this.cameraSnapped) {
      this.camCurrentPos.copy(desiredPos);
      this.camCurrentLook.copy(desiredLook);
      this.cameraSnapped = true;
    } else {
      const posSmooth = 1 - Math.exp(-(inTunnel ? 12 : 7.5) * dt);
      const lookSmooth = 1 - Math.exp(-11 * dt);
      this.camCurrentPos.lerp(desiredPos, posSmooth);
      this.camCurrentLook.lerp(desiredLook, lookSmooth);
    }

    camera.position.copy(this.camCurrentPos);
    camera.lookAt(this.camCurrentLook);

    const targetFov = inTunnel ? 64 : 56 + speedRatio * 12;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
  }

  public getTelemetry(
    input: InputState,
    nearestPortal: VehicleTelemetry['nearestPortal']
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
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    StyleUnifier.disposeSubtree(this.root);
  }
}
