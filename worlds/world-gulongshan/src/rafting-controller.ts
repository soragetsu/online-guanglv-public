import * as THREE from 'three';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { GulongCanyonHandle } from './canyon-spline';

export type RaftingMode = 'fun' | 'relaxed';

export interface RaftingHudSnapshot {
  active: boolean;
  finished: boolean;
  mode: RaftingMode;
  progressPct: number; // 0..100
  speedKmh: number;
  actIndex: number;
  actTitle: string;
  actSubtitle: string;
  badgesCollected: number;
  badgesTotal: number;
  elapsedSec: number;
  collisionCount: number;
  boostReadyPct: number; // 0..100
  inCave: boolean;
  inStarlightCave: boolean;
  starsEarned?: number;
  score?: number;
  rewardCoins?: number;
}

export interface RaftingControllerHandle {
  isActive(): boolean;
  start(mode?: RaftingMode): void;
  stop(landingSpot?: 'launch' | 'finish'): void;
  setMode(mode: RaftingMode): void;
  jumpProgress(t: number): void;
  restart(): void;
  update(dt: number): void;
  dispose(): void;
}

interface SplashParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

/**
 * Builds an authentic Gulongshan inflatable river raft (yellow-blue or coral-grey) matching video 00:06 / 01:05!
 */
function createInflatableRaftMesh(
  outerHex: number,
  innerHex: number,
  accentHex: number
): THREE.Group {
  const raft = new THREE.Group();
  const outerMat = new THREE.MeshStandardMaterial({
    color: outerHex,
    roughness: 0.42,
    metalness: 0.05,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: innerHex,
    roughness: 0.65,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.48,
    metalness: 0.08,
  });

  // Floor deck
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.16, 2.75), innerMat);
  floor.position.y = 0.12;
  floor.receiveShadow = true;
  raft.add(floor);

  // Inflatable side pontoons (left & right)
  for (const sx of [-0.78, 0.78]) {
    const sideTube = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 2.25, 8, 12), outerMat);
    sideTube.rotation.x = Math.PI * 0.5;
    sideTube.position.set(sx, 0.34, 0);
    sideTube.castShadow = true;
    raft.add(sideTube);
  }
  // Curved bow & stern tubes
  for (const sz of [-1.22, 1.22]) {
    const endTube = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 1.12, 8, 12), outerMat);
    endTube.rotation.z = Math.PI * 0.5;
    endTube.position.set(0, 0.36, sz);
    endTube.castShadow = true;
    raft.add(endTube);
  }

  // Inflatable cross bench seat & safety grab handles
  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.26, 10), trimMat);
  seatTube.rotation.z = Math.PI * 0.5;
  seatTube.position.set(0, 0.34, 0.18);
  raft.add(seatTube);

  const bowCap = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.32), trimMat);
  bowCap.position.set(0, 0.68, -1.18);
  raft.add(bowCap);

  return raft;
}

export function createRaftingController(
  ctx: WorldRuntimeContext,
  canyon: GulongCanyonHandle
): RaftingControllerHandle {
  const { scene, camera, player, audio } = ctx;
  const root = new THREE.Group();
  root.name = 'gulongshan-rafting-system';
  scene.add(root);

  // Decorative moored rafts floating gently at the Launch Pier (video 00:06 / 01:05!)
  const mooredRafts: THREE.Group[] = [];
  const mooredSpecs: Array<{ pos: Vec3Tuple; yaw: number; outer: number; inner: number; trim: number }> = [
    { pos: [14.2, -5.95, 14.5], yaw: 0.18, outer: 0xfacc15, inner: 0x1d4ed8, trim: 0x0f172a },
    { pos: [14.8, -5.95, 10.2], yaw: -0.12, outer: 0xf43f5e, inner: 0x334155, trim: 0xfef08a },
    { pos: [13.5, -5.95, 6.2], yaw: 0.25, outer: 0xfacc15, inner: 0x0284c7, trim: 0x1e293b },
  ];
  for (const spec of mooredSpecs) {
    const m = createInflatableRaftMesh(spec.outer, spec.inner, spec.trim);
    m.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    m.rotation.y = spec.yaw;
    m.userData.baseY = spec.pos[1];
    root.add(m);
    mooredRafts.push(m);
  }

  // Active player raft assembly
  const activeRaft = createInflatableRaftMesh(0xfacc15, 0x1d4ed8, 0xf97316);
  activeRaft.visible = false;
  root.add(activeRaft);

  // Rider mount point + Life Vest + Yellow Helmet + Cave Headlamp + Animated Double Paddle!
  const riderSeat = new THREE.Group();
  riderSeat.position.set(0, 0.34, 0.16);
  activeRaft.add(riderSeat);

  // Safety gear overlay attached while rafting (sleek orange life jacket & yellow helmet!)
  const safetyGear = new THREE.Group();
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.52 });
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.44, 10), vestMat);
  vest.scale.set(1.12, 1, 0.72);
  vest.position.set(0, 0.96, 0.0);
  safetyGear.add(vest);

  const helmetMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32 });
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetMat
  );
  helmet.position.set(0, 1.56, 0.0);
  safetyGear.add(helmet);

  const lampHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 0.07, 8),
    new THREE.MeshBasicMaterial({ color: 0xfef9c3 })
  );
  lampHousing.rotation.x = Math.PI * 0.5;
  lampHousing.position.set(0, 1.62, -0.2);
  safetyGear.add(lampHousing);
  riderSeat.add(safetyGear);

  // Automatic Cave Headlamp Spotlight (lights up dark stalactites inside Welcome & Starlight Caves!)
  const caveHeadlamp = new THREE.SpotLight(0xfffbeb, 0, 48, Math.PI * 0.32, 0.45, 1.1);
  caveHeadlamp.position.set(0, 1.85, -0.25);
  const lampTarget = new THREE.Object3D();
  lampTarget.position.set(0, 1.2, -16);
  activeRaft.add(caveHeadlamp);
  activeRaft.add(lampTarget);
  caveHeadlamp.target = lampTarget;

  // Double-bladed paddle pivoted in front of the rider
  const paddlePivot = new THREE.Group();
  paddlePivot.position.set(0, 0.85, -0.24);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 2.35, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.35 })
  );
  shaft.rotation.z = Math.PI * 0.5;
  paddlePivot.add(shaft);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 });
  for (const sx of [-1.22, 1.22]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.04), bladeMat);
    blade.position.x = sx;
    paddlePivot.add(blade);
  }
  riderSeat.add(paddlePivot);

  // Pooled whitewater splash droplets & stern foam wake
  const splashes: SplashParticle[] = [];
  const splashGeo = new THREE.SphereGeometry(0.15, 6, 6);
  const splashMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7fa,
    transparent: true,
    opacity: 0.85,
  });

  const spawnSplashBurst = (origin: THREE.Vector3, count: number, power = 1.0) => {
    for (let i = 0; i < count; i++) {
      if (splashes.length > 90) break;
      const m = new THREE.Mesh(splashGeo, splashMat);
      m.position.copy(origin);
      m.position.x += (Math.random() - 0.5) * 1.4;
      m.position.z += (Math.random() - 0.5) * 1.4;
      m.userData.visualRole = 'skip-enhancer';
      root.add(m);
      splashes.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 4.5 * power,
          (2.2 + Math.random() * 3.8) * power,
          (Math.random() - 0.5) * 4.5 * power
        ),
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  };

  // Runtime rafting state
  let active = false;
  let finished = false;
  let mode: RaftingMode = 'fun';
  let progressT = 0.005;
  let lateralOffset = 0;
  let lateralVel = 0;
  let forwardSpeed = 4.2;
  let yawOffset = 0;
  let elapsedRunSec = 0;
  let badgesCollected = 0;
  let collisionCount = 0;
  let boostCooldown = 0;
  let boostActiveTimer = 0;
  let paddlePhase = 0;
  let paddleAudioCooldown = 0;
  let wakeTimer = 0;
  let hudEmitAccum = 0;
  let camShake = 0;
  let globalElapsed = 0;

  const smoothCamPos = new THREE.Vector3();
  const smoothCamLook = new THREE.Vector3();
  const triggeredBoostPads = new Set<string>();
  const hitRockCooldown = new Map<string, number>();

  const emitHudSnapshot = (force = false) => {
    if (!force && hudEmitAccum < 0.08) return;
    hudEmitAccum = 0;
    const sample = canyon.sampleAt(progressT);
    const starsEarned = finished
      ? badgesCollected >= 7 && collisionCount <= 2
        ? 3
        : badgesCollected >= 4
          ? 2
          : 1
      : undefined;
    const score = finished
      ? Math.max(
          100,
          Math.round(badgesCollected * 120 + Math.max(0, 180 - elapsedRunSec) * 4 - collisionCount * 35)
        )
      : undefined;
    const rewardCoins = finished ? 100 + badgesCollected * 15 : undefined;

    const snap: RaftingHudSnapshot = {
      active,
      finished,
      mode,
      progressPct: Math.round(progressT * 100),
      speedKmh: Math.round(forwardSpeed * 3.6),
      actIndex: sample.actIndex,
      actTitle: sample.actTitle,
      actSubtitle: sample.actSubtitle,
      badgesCollected,
      badgesTotal: canyon.badges.length,
      elapsedSec: Number(elapsedRunSec.toFixed(1)),
      collisionCount,
      boostReadyPct: Math.round((1 - Math.min(1, boostCooldown / 4.5)) * 100),
      inCave: sample.caveFactor > 0.35,
      inStarlightCave: sample.starlightFactor > 0.35,
      starsEarned,
      score,
      rewardCoins,
    };
    ctx.emitWorldEvent('rafting-hud', snap as unknown as Record<string, unknown>);
  };

  const resetRunState = () => {
    finished = false;
    progressT = 0.005;
    lateralOffset = 0;
    lateralVel = 0;
    forwardSpeed = 4.5;
    yawOffset = 0;
    elapsedRunSec = 0;
    badgesCollected = 0;
    collisionCount = 0;
    boostCooldown = 0;
    boostActiveTimer = 0;
    camShake = 0;
    triggeredBoostPads.clear();
    hitRockCooldown.clear();
    canyon.resetBadges();

    const s0 = canyon.sampleAt(progressT);
    activeRaft.position.copy(s0.point);
    const yaw0 = Math.atan2(-s0.tangent.x, -s0.tangent.z);
    activeRaft.rotation.set(0, yaw0, 0);
    smoothCamPos.copy(s0.point).addScaledVector(s0.tangent, -8.5).add(new THREE.Vector3(0, 4.4, 0));
    smoothCamLook.copy(s0.point).addScaledVector(s0.tangent, 6.0).add(new THREE.Vector3(0, 1.2, 0));
    ctx.alignCameraTo(yaw0);
  };

  const start = (startMode: RaftingMode = 'fun') => {
    mode = startMode;
    active = true;
    resetRunState();
    activeRaft.visible = true;

    ctx.setWorldActivity({
      active: true,
      actorPosition: [activeRaft.position.x, activeRaft.position.y, activeRaft.position.z],
      takeCamera: true,
      detachPlayerPhysics: true,
      suppressDefaultMovement: true,
    });

    // Visually seat player avatar inside the raft!
    if (player.root.parent) {
      player.root.parent.remove(player.root);
    }
    player.root.visible = true;
    player.root.position.set(0, 0, 0);
    player.root.rotation.set(0, Math.PI, 0);
    riderSeat.add(player.root);
    player.setSeatedOnVehicle(true);

    audio.playPaddleSplash(0.9);
    emitHudSnapshot(true);
  };

  const stop = (landingSpot: 'launch' | 'finish' = 'launch') => {
    if (!active) return;
    active = false;
    finished = false;
    activeRaft.visible = false;
    caveHeadlamp.intensity = 0;

    if (player.root.parent === riderSeat) {
      riderSeat.remove(player.root);
    }
    player.setSeatedOnVehicle(false);

    ctx.setWorldActivity(null);

    const dest: Vec3Tuple =
      landingSpot === 'finish' ? [95, -13.6, -159] : [22.0, -5.0, 12.0];
    const destYaw = landingSpot === 'finish' ? 0 : Math.PI * 0.5;
    ctx.teleportPlayerOnFoot(dest, destYaw);

    ctx.emitWorldEvent('rafting-hud', { active: false, finished: false });
  };

  return {
    isActive: () => active,
    start,
    stop,
    setMode(nextMode: RaftingMode) {
      mode = nextMode;
      emitHudSnapshot(true);
    },
    jumpProgress(nextT: number) {
      if (!active) return;
      progressT = THREE.MathUtils.clamp(nextT, 0.005, 0.98);
      lateralOffset = 0;
      lateralVel = 0;
      const s = canyon.sampleAt(progressT);
      activeRaft.position.copy(s.point);
      const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
      activeRaft.rotation.set(0, yaw, 0);
      smoothCamPos.copy(s.point).addScaledVector(s.tangent, -8.5).add(new THREE.Vector3(0, 3.8, 0));
      smoothCamLook.copy(s.point).addScaledVector(s.tangent, 8.0).add(new THREE.Vector3(0, 1.4, 0));
      ctx.alignCameraTo(yaw);
      emitHudSnapshot(true);
    },
    restart() {
      if (!active) {
        start(mode);
      } else {
        resetRunState();
        audio.playPaddleSplash(0.95);
        emitHudSnapshot(true);
      }
    },
    update(dt: number) {
      globalElapsed += dt;

      // Gently bob moored decorative rafts at the Launch Pier
      for (let i = 0; i < mooredRafts.length; i++) {
        const m = mooredRafts[i];
        m.position.y = (m.userData.baseY as number) + Math.sin(globalElapsed * 2.1 + i * 1.4) * 0.08;
        m.rotation.z = Math.sin(globalElapsed * 1.6 + i) * 0.04;
      }

      // Update splash droplets
      for (let i = splashes.length - 1; i >= 0; i--) {
        const p = splashes[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          root.remove(p.mesh);
          splashes.splice(i, 1);
          continue;
        }
        p.vel.y -= 9.8 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        const s = 1.0 - p.life / p.maxLife;
        p.mesh.scale.setScalar(Math.max(0.05, s));
      }

      if (!active) return;

      const sample = canyon.sampleAt(progressT);
      const input = ctx.getInputState();

      if (!finished) {
        elapsedRunSec += dt;
        boostCooldown = Math.max(0, boostCooldown - dt);
        boostActiveTimer = Math.max(0, boostActiveTimer - dt);
        paddleAudioCooldown = Math.max(0, paddleAudioCooldown - dt);
        camShake = Math.max(0, camShake - dt * 2.4);

        for (const [id, cd] of hitRockCooldown) {
          if (cd - dt <= 0) hitRockCooldown.delete(id);
          else hitRockCooldown.set(id, cd - dt);
        }

        // Steering & Speed Control
        let targetSteer = 0;
        let paddleThrottle = 0;
        if (mode === 'relaxed') {
          // Gentle autopilot weaves gracefully around river boulders!
          let desiredLat = Math.sin(progressT * 24) * 1.8;
          for (const obs of canyon.obstacles) {
            const dtAhead = obs.t - progressT;
            if (dtAhead > -0.01 && dtAhead < 0.065) {
              const avoidSign = obs.lateralOffset >= 0 ? -1 : 1;
              desiredLat = avoidSign * Math.min(sample.halfWidth * 0.55, 3.6);
              break;
            }
          }
          // Still allow slight manual nudge if player taps A/D!
          targetSteer = THREE.MathUtils.clamp((desiredLat - lateralOffset) * 0.55 + input.steer * 0.5, -1, 1);
          paddleThrottle = 0.2;
        } else {
          // Fun Arcade Rafting: A/D steer, W paddle faster, S slow slightly, Space = rapid boost!
          targetSteer = input.steer;
          paddleThrottle = input.throttle;
          if ((input.jump || input.boost) && boostCooldown <= 0) {
            boostCooldown = 4.5;
            boostActiveTimer = 1.25;
            camShake = 0.35;
            audio.playRapidWhoosh(1.0);
            spawnSplashBurst(activeRaft.position, 14, 1.25);
          }
        }

        const boostBonus = boostActiveTimer > 0 ? 5.6 : 0;
        const targetSpeed = THREE.MathUtils.clamp(
          sample.flowSpeed + paddleThrottle * 3.4 + boostBonus,
          2.6,
          17.5
        );
        forwardSpeed = THREE.MathUtils.lerp(forwardSpeed, targetSpeed, Math.min(1, dt * 3.2));

        // Lateral steering hydrodynamics with smooth damping
        const steerAccel = targetSteer * (mode === 'fun' ? 11.5 : 6.5);
        lateralVel += steerAccel * dt;
        lateralVel *= Math.exp(-dt * 3.6);
        lateralOffset += lateralVel * dt;

        // Soft elastic canyon bank containment (never clips into cliffs or gets stuck!)
        const maxLat = Math.max(2.5, sample.halfWidth - 1.9);
        if (Math.abs(lateralOffset) > maxLat) {
          lateralOffset = Math.sign(lateralOffset) * maxLat;
          lateralVel *= -0.45;
          if (Math.abs(lateralVel) > 1.2) {
            audio.playRockBump(0.45);
            spawnSplashBurst(activeRaft.position, 6, 0.7);
          }
        }

        // Advance spline arc progress
        progressT += (forwardSpeed * dt) / Math.max(10, canyon.totalLengthM);

        // Compute world hull position + 4-point wave buoyancy pitch & roll!
        const nextSample = canyon.sampleAt(progressT);
        const hullPos = nextSample.point.clone().addScaledVector(nextSample.right, lateralOffset);
        const waveBob =
          Math.sin(globalElapsed * (4.4 + nextSample.rapidFactor * 4.0) + progressT * 60) *
          (0.08 + nextSample.rapidFactor * 0.16);
        hullPos.y += waveBob;

        const baseYaw = Math.atan2(-nextSample.tangent.x, -nextSample.tangent.z);
        yawOffset = THREE.MathUtils.lerp(yawOffset, -targetSteer * 0.36, Math.min(1, dt * 5.0));
        const slopePitch = Math.asin(THREE.MathUtils.clamp(nextSample.tangent.y, -0.45, 0.45));
        const wavePitch =
          Math.cos(globalElapsed * 5.2 + progressT * 45) * (0.04 + nextSample.rapidFactor * 0.08);
        const roll =
          -targetSteer * 0.16 +
          Math.sin(globalElapsed * 3.8 + progressT * 38) * (0.04 + nextSample.rapidFactor * 0.09);

        activeRaft.position.copy(hullPos);
        activeRaft.rotation.order = 'YXZ';
        activeRaft.rotation.set(slopePitch + wavePitch, baseYaw + yawOffset, roll);

        // Animate paddle stroke & splash audio
        const strokeSpeed = 2.8 + Math.abs(paddleThrottle) * 3.5 + Math.abs(targetSteer) * 2.4 + (boostActiveTimer > 0 ? 4.0 : 0);
        paddlePhase += dt * strokeSpeed;
        paddlePivot.rotation.z = Math.sin(paddlePhase) * 0.48;
        paddlePivot.rotation.y = Math.cos(paddlePhase) * 0.32 + targetSteer * 0.35;
        if (Math.abs(Math.sin(paddlePhase)) > 0.96 && paddleAudioCooldown <= 0 && (Math.abs(paddleThrottle) > 0.15 || Math.abs(targetSteer) > 0.25 || boostActiveTimer > 0)) {
          paddleAudioCooldown = 0.42;
          audio.playPaddleSplash(boostActiveTimer > 0 ? 1.0 : 0.65);
        }

        // Dynamic Cave Headlamp Auto-Switch (lights dark caverns naturally!)
        const targetLamp = nextSample.caveFactor > 0.15 ? 42 * nextSample.caveFactor : 0;
        caveHeadlamp.intensity = THREE.MathUtils.lerp(caveHeadlamp.intensity, targetLamp, Math.min(1, dt * 4));

        // Continuous whitewater wake foam particles
        wakeTimer -= dt;
        if (wakeTimer <= 0) {
          wakeTimer = nextSample.rapidFactor > 0.2 || boostActiveTimer > 0 ? 0.055 : 0.12;
          const stern = hullPos.clone().addScaledVector(nextSample.tangent, -1.55);
          spawnSplashBurst(stern, nextSample.rapidFactor > 0.3 ? 3 : 1, 0.45 + nextSample.rapidFactor * 0.5);
        }

        // Check River Boulders collisions
        for (const obs of canyon.obstacles) {
          if (hitRockCooldown.has(obs.id)) continue;
          const d = Math.hypot(hullPos.x - obs.position.x, hullPos.z - obs.position.z);
          if (d < obs.radius + 1.15) {
            hitRockCooldown.set(obs.id, 1.2);
            collisionCount++;
            const pushSign = lateralOffset >= obs.lateralOffset ? 1 : -1;
            lateralVel = pushSign * 5.8;
            forwardSpeed = Math.max(3.0, forwardSpeed * 0.65);
            camShake = 0.55;
            audio.playRockBump(0.9);
            spawnSplashBurst(hullPos, 12, 1.1);
          }
        }

        // Check Rapid Boost Pads
        for (const pad of canyon.boostPads) {
          if (triggeredBoostPads.has(pad.id)) continue;
          const d = Math.hypot(hullPos.x - pad.position.x, hullPos.z - pad.position.z);
          if (d < pad.radius + 1.2) {
            triggeredBoostPads.add(pad.id);
            boostActiveTimer = Math.max(boostActiveTimer, 1.45);
            camShake = 0.32;
            audio.playRapidWhoosh(1.0);
            spawnSplashBurst(hullPos, 15, 1.3);
          }
        }

        // Check Collectible Guanglv River Badges
        for (const badge of canyon.badges) {
          if (badge.collected) continue;
          const d = Math.hypot(hullPos.x - badge.position.x, hullPos.z - badge.position.z);
          if (d < 2.6) {
            badge.collected = true;
            badge.mesh.visible = false;
            badgesCollected++;
            audio.playBadgeChime();
            emitHudSnapshot(true);
          }
        }

        // Finish trigger at Rainbow Waterfall Plunge Pool!
        if (progressT >= 0.985) {
          progressT = 0.985;
          finished = true;
          forwardSpeed = 0;
          audio.playStampCeremony();
          emitHudSnapshot(true);
        }
      }

      // Sync actor position for Engine CSM shadows, Audio Zones & Weather!
      ctx.setWorldActivity({
        active: true,
        actorPosition: [activeRaft.position.x, activeRaft.position.y + 0.6, activeRaft.position.z],
        speedKmh: Math.round(forwardSpeed * 3.6),
        takeCamera: true,
        detachPlayerPhysics: true,
        suppressDefaultMovement: true,
      });

      // Smooth Chase Camera with Mouse/Touch Free Orbit & Rapid FOV Juice!
      const curSample = canyon.sampleAt(progressT);
      const camOrbit = ctx.getCameraState();
      const boatForwardYaw = Math.atan2(-curSample.tangent.x, -curSample.tangent.z);
      const camYaw = mode === 'relaxed' ? camOrbit.yaw : THREE.MathUtils.lerp(boatForwardYaw, camOrbit.yaw, 0.25);
      const camPitch = THREE.MathUtils.clamp(camOrbit.pitch, 0.14, 0.72);
      const camDist = finished ? 11.5 : 8.6 + (boostActiveTimer > 0 ? 1.1 : 0);

      const desiredPos = new THREE.Vector3(
        activeRaft.position.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
        activeRaft.position.y + 1.8 + Math.sin(camPitch) * camDist,
        activeRaft.position.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist
      );
      if (camShake > 0.01) {
        desiredPos.x += (Math.random() - 0.5) * camShake * 0.45;
        desiredPos.y += (Math.random() - 0.5) * camShake * 0.35;
      }

      const desiredLook = finished
        ? new THREE.Vector3(114, 4, -188) // Frame the 128m Rainbow Waterfall hero shot at finish!
        : activeRaft.position.clone().addScaledVector(curSample.tangent, 6.5).add(new THREE.Vector3(0, 1.35, 0));

      smoothCamPos.lerp(desiredPos, Math.min(1, dt * 5.2));
      smoothCamLook.lerp(desiredLook, Math.min(1, dt * 6.0));
      camera.position.copy(smoothCamPos);
      camera.lookAt(smoothCamLook);

      const targetFov = boostActiveTimer > 0 ? 66 : 58 + curSample.rapidFactor * 4.5;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 4.5));
        camera.updateProjectionMatrix();
      }

      hudEmitAccum += dt;
      emitHudSnapshot(false);
    },
    dispose() {
      if (active) {
        stop('launch');
      }
      for (const p of splashes) {
        root.remove(p.mesh);
      }
      splashes.length = 0;
      splashGeo.dispose();
      splashMat.dispose();
    },
  };
}
