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

function createInflatableRaftMesh(outerHex: number, innerHex: number, accentHex: number): THREE.Group {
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
  canyon: GulongCanyonHandle,
): RaftingControllerHandle {
  const { scene, camera, player, audio } = ctx;
  const root = new THREE.Group();
  root.name = 'gulongshan-rafting-system';
  scene.add(root);

  // Decorative moored rafts floating gently at the Launch Pier (video 00:06 / 01:05!)

  const mooredSpecs: Array<{ pos: Vec3Tuple; yaw: number; outer: number; inner: number; trim: number }> =
    [
      { pos: [14.2, -5.95, 14.5], yaw: 0.18, outer: 0xfacc15, inner: 0x1d4ed8, trim: 0x0f172a },
      { pos: [14.8, -5.95, 10.2], yaw: -0.12, outer: 0xf43f5e, inner: 0x334155, trim: 0xfef08a },
      { pos: [13.5, -5.95, 6.2], yaw: 0.25, outer: 0xfacc15, inner: 0x0284c7, trim: 0x1e293b },
    ];
  for (const spec of mooredSpecs) {
    const m = createInflatableRaftMesh(spec.outer, spec.inner, spec.trim);
    m.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    m.rotation.y = spec.yaw;

    root.add(m);
  }

  // Active player raft assembly
  const activeRaft = createInflatableRaftMesh(0xfacc15, 0x1d4ed8, 0xf97316);
  activeRaft.visible = false;
  root.add(activeRaft);

  // Double-bladed paddle pivoted in front of the rider
  const paddlePivot = new THREE.Group();
  paddlePivot.position.set(0, 0.49, -0.44);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 2.35, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.45, roughness: 0.35 }),
  );
  shaft.rotation.z = Math.PI * 0.5;
  paddlePivot.add(shaft);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 });
  for (const sx of [-1.22, 1.22]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.04), bladeMat);
    blade.position.x = sx;
    paddlePivot.add(blade);
  }
  activeRaft.add(paddlePivot);

  const finish = 0.89;
  const surfaces = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  activeRaft.traverse((obj) => {
    if (obj instanceof THREE.Mesh) surfaces.set(obj.material, obj.material.color.clone());
  });
  let active = false,
    mode: RaftingMode = 'fun';
  let progress = 0,
    offset = 0,
    speed = 0,
    lateral = 0,
    elapsed = 0,
    phase = 0,
    hudTimer = 0;
  let originalFov = camera.fov;
  let pitchOrigin = 0;
  function locate(t: number) {
    progress = THREE.MathUtils.clamp(t, 0, 1);
    offset = lateral = elapsed = speed = hudTimer = 0;
    ctx.alignCameraTo(0);
    pitchOrigin = ctx.getCameraState().pitch;
  }
  function start(next: RaftingMode = 'fun') {
    if (!active) originalFov = camera.fov;
    mode = next;
    active = true;
    activeRaft.visible = true;

    locate(0);
    const p = canyon.sampleAt(0.04).point;
    ctx.setWorldActivity({
      active: true,
      takeCamera: true,
      actorPosition: [p.x, p.y, p.z],
      detachPlayerPhysics: true,
      suppressDefaultMovement: true,
    });
    player.root.visible = false;
    audio.playPaddleSplash(0.65);
  }
  function stop(landing: 'launch' | 'finish' = 'launch') {
    if (!active) return;
    active = activeRaft.visible = false;
    canyon.wake.z = 0;
    player.root.visible = true;
    camera.fov = originalFov;
    camera.updateProjectionMatrix();
    ctx.setWorldActivity(null);
    ctx.teleportPlayerOnFoot(landing === 'finish' ? [95, -13.6, -159] : [22, -5, 12], Math.PI / 2);
    ctx.emitWorldEvent('rafting-hud', { active: false, finished: false });
  }
  return {
    isActive: () => active,
    start,
    stop,
    restart: () => start(mode),
    setMode(next) {
      mode = next;
    },
    jumpProgress: locate,
    update(dt) {
      if (!active) return;
      const input = ctx.getInputState();
      const steer = progress < 1 && mode === 'fun' ? input.steer : 0;
      const throttle = progress < 1 && mode === 'fun' ? input.throttle : 0;
      const distance = (finish - 0.04) * canyon.totalLengthM;
      const current = canyon.sampleAt(0.04 + progress * (finish - 0.04));
      const bank = Math.abs(offset) / current.halfWidth;
      const target = Math.max(0, current.flowSpeed * (1 - bank * 0.36) + throttle * 4);
      speed = THREE.MathUtils.damp(speed, target, 3, dt);
      progress = Math.min(1, progress + (dt * speed) / distance);
      const t = 0.04 + progress * (finish - 0.04);
      const r = canyon.sampleAt(t);
      const finished = progress >= 1;
      surfaces.forEach((color, material) =>
        material.color.copy(color).multiplyScalar(0.72 - 0.65 * r.caveFactor),
      );
      if (finished) speed = 0;
      else elapsed += dt;
      lateral = THREE.MathUtils.damp(lateral, steer * 2.1 - offset * 0.31, 4, dt);
      // 靠近码头与停泊艇时逐渐收窄可操舵范围。
      const approach = THREE.MathUtils.smoothstep(progress, 0.86, 1);
      const launch = THREE.MathUtils.smoothstep(progress, 0, 0.06);
      const limit = Math.min(r.halfWidth - 2.35, 1.3 + 4 * launch) * (1 - approach);
      offset = THREE.MathUtils.clamp(offset + lateral * dt, -limit, limit);
      const p = activeRaft.position.copy(r.point).addScaledVector(r.right, offset);
      p.y += 0.035 * Math.sin(elapsed * 3) - 0.065;
      const yaw = Math.atan2(-r.tangent.x, -r.tangent.z) - lateral * 0.105 * (1 - approach);
      activeRaft.rotation.set(0, yaw, 0.025 * Math.cos(elapsed * 2.2) - lateral * 0.018, 'YXZ');
      const stroke = Math.min(1, Math.abs(steer) + Math.abs(throttle));
      const last = Math.floor(phase / Math.PI);
      phase += dt * stroke * 4.7;
      if (Math.floor(phase / Math.PI) !== last) audio.playPaddleSplash(0.55);
      paddlePivot.rotation.z = THREE.MathUtils.damp(
        paddlePivot.rotation.z,
        stroke * Math.sin(phase) * 0.63,
        10,
        dt,
      );
      paddlePivot.rotation.y = stroke * Math.cos(phase) * 0.36;
      canyon.wake.set(offset, t, Math.min(1, speed * 0.4));
      ctx.setWorldActivity({
        active: true,
        actorPosition: [p.x, p.y + 0.7, p.z],
        takeCamera: true,
        detachPlayerPhysics: true,
        suppressDefaultMovement: true,
        speedKmh: speed * 3.6,
      });
      const orbit = ctx.getCameraState();
      camera.position.copy(p).addScaledVector(r.tangent, -0.54);
      camera.position.y += 1.47;
      camera.rotation.set(
        -0.08 + pitchOrigin - orbit.pitch,
        yaw + orbit.yaw,
        activeRaft.rotation.z * 0.33,
        'YXZ',
      );
      if (camera.fov !== 71) {
        camera.fov = 71;
        camera.updateProjectionMatrix();
      }
      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 0.12;
        const snap: RaftingHudSnapshot = {
          active,
          mode,
          finished,
          progressPct: Math.round(progress * 100),
          speedKmh: Math.round(speed * 3.6),
          actTitle: r.actTitle,
          actIndex: r.actIndex,
          actSubtitle: '',
          badgesCollected: 0,
          badgesTotal: 0,
          collisionCount: 0,
          elapsedSec: elapsed,
          boostReadyPct: 0,
          inCave: r.caveFactor > 0.4,
          inStarlightCave: false,
          rewardCoins: finished ? 100 : undefined,
        };
        ctx.emitWorldEvent('rafting-hud', { ...snap });
      }
    },
    dispose() {
      stop();
    },
  };
}
