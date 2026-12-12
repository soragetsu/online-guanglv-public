import * as THREE from 'three';
import { gates, lengthM } from './river-route';
import { launch, finish, RiverMotion } from './river-flow';
import { createRaftModel } from './raft-model';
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

export function createRaftingController(
  ctx: WorldRuntimeContext,
  canyon: GulongCanyonHandle
): RaftingControllerHandle {
  const { scene, camera, player, audio } = ctx;
  const root = new THREE.Group();
  root.name = 'gulongshan-rafting-system';
  scene.add(root);

  const moorings = new THREE.Group();
  root.add(moorings);
  for (const [x, z, angle, tint] of [
    [14.2, 14.5, 0.18, 0xffc22a],
    [14.8, 10.2, -0.12, 0xf43f5e],
    [13.5, 6.2, 0.25, 0xffc22a],
  ]) {
    const raft = createRaftModel(false, tint);
    raft.position.set(x, -6.01, z);
    raft.rotation.y = angle;
    moorings.add(raft);
  }
  const boat = createRaftModel(true, 0xffb525, true),
    paddle = boat.getObjectByName('paddle')!;
  boat.getObjectByName('rider')!.visible = false;
  const vest = boat.getObjectByName('vest')!;
  root.add(boat);
  boat.visible = false;
  const left = new THREE.Object3D(),
    right = new THREE.Object3D();
  left.position.x = -0.32;
  right.position.x = 0.32;
  paddle.add(left, right);
  let weather: THREE.Object3D | undefined;
  const pose = { x: 0, y: 0, z: 0, yaw: 0, stroke: 0, phase: 0, moored: false };
  const M = THREE.MathUtils;
  let active = false,
    mode: RaftingMode = 'fun',
    ride = new RiverMotion();
  let originalFov = camera.fov,
    pitchOrigin = 0,
    chase = true,
    photo = false;
  let rush = false,
    brace = false,
    interactHeld = false;
  let touchX = 0,
    touchY = 0,
    elapsed = 0,
    phase = 0,
    hudTimer = 0,
    accumulator = 0;
  let echo = -1,
    hintUntil = 0,
    discovered = false,
    reminder = true;
  const surfaces: THREE.MeshStandardMaterial[] = [];
  boat.traverse((o) => {
    if (o instanceof THREE.Mesh) surfaces.push(o.material);
  });
  function locate(progress: number) {
    ride = new RiverMotion();
    ride.t = launch + (finish - launch) * M.clamp(progress, 0, 1);
    // 从分水岩中段恢复时直接放到宽水道，不从岩内弹出。
    ride.offset = canyon.sampleAt(ride.t).split * 4.86;
    elapsed = phase = hudTimer = accumulator = hintUntil = 0;
    discovered = false;
    rush = brace = false;
    touchX = touchY = 0;
    echo = -1;
    ctx.alignCameraTo(0);
    pitchOrigin = ctx.getCameraState().pitch;
  }
  function start(next: RaftingMode = 'fun') {
    if (!active) originalFov = camera.fov;
    mode = next;
    active = boat.visible = true;
    locate(0);
    ctx.setWorldActivity({
      active: true,
      takeCamera: true,
      actorPosition: canyon.sampleAt(launch).point.toArray(),
      detachPlayerPhysics: true,
      suppressDefaultMovement: true,
    });
    player.setSeatedOnVehicle(true, { left, right, gripRadius: 0.028 });
    player.root.userData.raftingPose = pose;
    audio.playPaddleSplash(0.65);
  }
  function stop(landing: 'launch' | 'finish' = 'launch') {
    if (!active) return;
    active = boat.visible = false;
    canyon.wake.set(0, 0, 0);
    canyon.power.value = 0;
    if (weather) weather.visible = true;
    delete player.root.userData.raftingPose;
    player.root.visible = true;
    player.root.rotation.order = 'XYZ';
    camera.fov = originalFov;
    camera.updateProjectionMatrix();
    ctx.setWorldActivity(null);
    ctx.teleportPlayerOnFoot(
      landing === 'finish' ? [95, -13.6, -159] : [22, -5, 12],
      landing === 'finish' ? -1 : Math.PI / 2
    );
    ctx.emitWorldEvent('rafting-hud', { active: false, finished: false });
  }
  function command(e: Event) {
    if (!active) return;
    const { action, value } = (e as CustomEvent).detail;
    if (action === 'camera') {
      chase = !chase;
      ctx.alignCameraTo(0);
    }
    if (action === 'center') ctx.alignCameraTo(0);
    if (action === 'boost') rush = !!value;
    if (action === 'brace') brace = !!value;
    if (action === 'reset') {
      ride.offset = canyon.sampleAt(ride.t).split * (ride.side || 1) * 4.86;
      ride.spin = ride.lateral = ride.yaw = ride.speed = 0;
      ride.moored = false;
      ctx.alignCameraTo(0);
    }
    if (action === 'berth' && ride.inBay) {
      ride.moored = !ride.moored;
      ride.speed = ride.lateral = 0;
    }
    if (action === 'steer') touchX = value;
    if (action === 'thrust') touchY = value;
    if (action === 'hint') reminder = !reminder;
  }
  function onKey(e: KeyboardEvent) {
    if (
      active &&
      !photo &&
      !e.repeat &&
      e.code === 'KeyV' &&
      !(e.target instanceof HTMLInputElement)
    ) {
      chase = !chase;
      ctx.alignCameraTo(0);
    }
  }
  window.addEventListener('keydown', onKey);
  function photoState(e: Event) {
    rush = brace = false;
    photo = Boolean((e as CustomEvent).detail);
    touchX = touchY = 0;
  }
  window.addEventListener('gulong-paddle', command);
  window.addEventListener('gulong-photo-state', photoState);
  return {
    isActive: () => active,
    start,
    stop,
    restart: () => start(mode),
    setMode(next) {
      mode = next;
      touchX = touchY = 0;
    },
    jumpProgress: locate,
    update(dt) {
      moorings.visible = camera.position.distanceToSquared(moorings.children[0].position) < 48 * 48;
      if (!active) return;
      const input = ctx.getInputState();
      const steer = touchX || input.steer,
        throttle = touchY || input.throttle;
      if (input.cameraReset) ctx.alignCameraTo(0);
      if (input.interact && !interactHeld && !photo && ride.inBay) {
        ride.moored = !ride.moored;
        ride.speed = ride.lateral = 0;
      }
      interactHeld = input.interact;
      if (!photo && (steer || throttle || input.boost || rush)) mode = 'fun';
      if (ride.moored && throttle > 0) ride.moored = false;
      const lastGate = ride.cleared;
      const lastHits = ride.collisions;
      if (!photo) accumulator += Math.min(dt, 0.15);
      while (accumulator >= 1 / 60) {
        ride.step(
          1 / 60,
          canyon,
          steer,
          throttle,
          mode === 'relaxed',
          rush || input.boost,
          brace || input.handbrake
        );
        accumulator -= 1 / 60;
      }
      const { t, speed, offset, lateral, progress, moored } = ride;
      const r = canyon.sampleAt(t),
        finished = t >= finish;
      weather ??= scene.getObjectByName('guanglv-weather-fx');
      if (weather) weather.visible = !r.covered;
      if (ride.cleared !== lastGate) audio.playBadgeChime();
      if (lastHits !== ride.collisions) audio.playRockBump(0.42);
      for (const mat of surfaces) mat.color.setScalar(0.81 - 0.74 * r.caveFactor);
      if (!finished && !photo && !moored) elapsed += dt;
      const p = boat.position.copy(r.point).addScaledVector(r.right, offset);
      const wave = r.rapidFactor * (ride.stable ? 0.42 : 1);
      p.y +=
        wave *
        (0.14 * Math.sin(t * 1320 - canyon.time.value * 9 + p.x) +
          0.09 * Math.sin(p.z * 3 + canyon.time.value * 6));
      p.y += 0.021 * Math.sin(canyon.time.value * 3) - 0.043;
      const yaw = Math.atan2(-r.tangent.x, -r.tangent.z) - ride.yaw;
      boat.rotation.set(
        wave * 0.094 * Math.sin(t * 1320 - canyon.time.value * 9) + 0.04 * Number(ride.boosting),
        yaw,
        0.024 * Math.cos(canyon.time.value * 2.2) -
          lateral * (ride.stable ? 0.013 : 0.032) +
          wave * 0.057 * Math.cos(t * 950),
        'YXZ'
      );
      const stroke =
        finished || photo || moored
          ? 0
          : mode === 'relaxed'
            ? 0.4
            : Math.min(1, Math.abs(steer) + Math.abs(throttle));
      const last = Math.floor((phase + 0.5 * Math.PI) / Math.PI);
      phase += dt * stroke * (4.2 + Math.abs(speed) * 0.17);
      paddle.rotation.z = M.damp(
        paddle.rotation.z,
        Math.min(1, stroke * 2.5) * Math.sin(phase) * 0.69,
        14,
        dt
      );
      paddle.rotation.y = stroke * Math.cos(phase) * 0.32 * (throttle < 0 ? -1 : 1);
      if (Math.floor((phase + 0.5 * Math.PI) / Math.PI) !== last) {
        audio.playPaddleSplash(0.57);
        echo = r.covered ? 0.23 : -1;
        const hit = paddle.localToWorld(
          new THREE.Vector3(Math.sin(phase) > 0 ? -1.52 : 1.52, 0, 0)
        );
        canyon.splash.set(hit.x, hit.y, hit.z, canyon.time.value);
      }
      if (echo > 0 && (echo -= dt) <= 0) audio.playPaddleSplash(0.19);
      canyon.wake.set(offset, t, Math.min(1.35, Math.abs(speed) * 0.085 + r.rapidFactor * 0.33));
      ctx.setWorldActivity({
        active: true,
        actorPosition: [p.x, p.y + 0.7, p.z],
        takeCamera: true,
        detachPlayerPhysics: true,
        suppressDefaultMovement: true,
        speedKmh: speed * 3.6,
      });
      Object.assign(pose, {
        x: p.x,
        y: p.y,
        z: p.z,
        yaw,
        stroke,
        phase,
        moored: moored || finished,
      });
      player.root.position.copy(p).addScaledVector(r.tangent, -0.23);
      player.root.position.y += 0.047;
      player.root.rotation.set(
        boat.rotation.x - (ride.stable ? 0.15 : stroke * 0.065 * (1 + Math.cos(phase * 2))),
        yaw,
        boat.rotation.z
      );
      vest.visible = player.root.visible = chase || photo;
      if (player.root.visible) player.updateSeated(dt);
      const orbit = ctx.getCameraState();
      if (!photo) {
        const gap = chase
          ? Math.min(
              r.covered ? 3.44 : 5.4,
              (r.halfWidth - 1.53 - Math.abs(offset)) /
                Math.max(0.22, Math.abs(Math.sin(orbit.yaw - ride.yaw)))
            )
          : 0.51;
        camera.rotation.set(
          (chase ? -0.24 : -0.065) +
            pitchOrigin -
            orbit.pitch +
            (0.12 * r.lake + 0.18 * M.smoothstep(ride.metres, 650, 680)) *
              (1 - M.smoothstep(Math.abs(orbit.yaw), 0.1, 0.75)),
          yaw + orbit.yaw,
          boat.rotation.z * 0.33,
          'YXZ'
        );
        camera.position.copy(p);
        if (chase)
          camera.position.addScaledVector(
            camera.getWorldDirection(new THREE.Vector3()),
            -Math.max(1, gap)
          );
        else camera.position.addScaledVector(r.tangent, -gap);
        camera.position.y = M.clamp(
          camera.position.y + (chase ? 1.81 : 1.48),
          p.y + 0.94,
          p.y + (r.covered ? 3.33 : 5.6)
        );
        const fov = M.damp(camera.fov, 67 + Math.min(13, Math.abs(speed) * 0.77), 4, dt);
        if (Math.abs(camera.fov - fov) > 0.001) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
      }
      canyon.lamp.copy(p);
      canyon.lamp.y += 1.25;
      camera.getWorldDirection(canyon.beam);
      canyon.power.value = M.damp(
        canyon.power.value,
        Math.max(r.caveFactor, ctx.getEnvironmentSnapshot().nightFactor * 0.8),
        3,
        dt
      );
      if (!discovered && r.covered && canyon.beam.y > 0.14) {
        discovered = true;
        hintUntil = elapsed + 4;
        audio.playBadgeChime();
      }
      const metres = t * canyon.totalLengthM;
      let title = '';
      if (moored) title = '已停泊 · 拖动环顾，按 W 出发';
      else if (ride.pulse > 0) title = '穿门成功 · ' + ride.combo + ' 连击 · 冲刺恢复';
      else if (ride.inBay) title = '按 F 停泊 · 可环顾拍照';
      else if (reminder) {
        if (elapsed < hintUntil) title = '发现石幔 · 水滴携带矿物，层层沉积成帘';
        else if (metres < 34) title = '从两盏金灯之间穿过，补充冲刺体力';
        else if (metres < 74) title = '桥下分流 · 左侧急流，右侧可停泊';
        else if (ride.side < 0) title = '左汊急流 · 压低重心稳住船身';
        else if (ride.side > 0) title = '右汊缓流 · 橙色浮标处可停泊';
        else if (r.covered && !discovered) title = '抬头照亮洞顶的石幔';
        else if (metres > 410 && metres < 435) title = '白浪石滩 · 预判弯道，避开礁石';
        else if (metres > 636) title = '飞瀑潭 · 即将靠岸';
      }
      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 0.1;
        const snap: RaftingHudSnapshot = {
          active,
          mode,
          finished,
          progressPct: Math.floor(progress * 100),
          speedKmh: Math.round(speed * 3.6),
          actTitle: r.actTitle,
          actIndex: r.actIndex,
          actSubtitle: title,
          badgesCollected: Number(discovered),
          badgesTotal: 1,
          collisionCount: ride.collisions,
          elapsedSec: elapsed,
          boostReadyPct: Math.round(ride.energy * 100),
          score: ride.cleared,
          starsEarned: ride.combo,
          inCave: r.covered,
          inStarlightCave: r.lake > 0.2,
          rewardCoins: finished ? 100 : undefined,
        };
        ctx.emitWorldEvent('rafting-hud', {
          ...snap,
          metres: Math.round(ride.metres - launch * lengthM),
          length: Math.round((finish - launch) * lengthM),
          gateCount: gates.length,
          chase,
          moored,
          inBay: ride.inBay,
          reminder,
        });
      }
    },
    dispose() {
      stop();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('gulong-paddle', command);
      window.removeEventListener('gulong-photo-state', photoState);
      root.removeFromParent();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    },
  };
}
