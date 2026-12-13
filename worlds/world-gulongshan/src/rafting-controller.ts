import { Challenge } from './rafting-challenge';
import * as THREE from 'three';
import { site } from './river-graph';
import { band, RiverMotion } from './river-flow';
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
  isLong(): boolean;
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
  short: GulongCanyonHandle,
  north: GulongCanyonHandle
): RaftingControllerHandle {
  const { scene, camera, player, audio } = ctx;
  let canyon = new URLSearchParams(location.search).get('route') === 'short' ? short : north;
  let announced = false,
    record = new Challenge(),
    focusUntil = 0;
  const nearby = {
    position: new THREE.Vector3(),
    right: new THREE.Vector3(),
    offset: 0,
    room: 0,
    count: 0,
    nearest: Infinity,
    ahead: 0,
    side: 0,
  };
  let reverseView = false,
    lookAngle = 0;
  let blocked = 0,
    lastSurge = -1;
  function resetBoat() {
    ride.offset = ride.safeOffset;
    ride.spin = ride.lateral = ride.yaw = ride.speed = 0;
    capturePose();
    ride.moored = false;
    record.assisted = true;
    blocked = 0;
    ctx.alignCameraTo(0);
  }
  function choose(next: GulongCanyonHandle) {
    if (ride.metres > 138 || next === canyon) return;
    const m = ride.metres;
    canyon.wake.set(0, 0, 0);
    canyon = next;
    ride.route = next.route;
    if (next === north && m > 15) record.assisted = true;
    ride.t = m / next.totalLengthM;
    capturePose();
    hudTimer = 0;
  }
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
    ride = new RiverMotion(canyon.route);
  // 物理保持固定步长，仅对显示位姿插值，避免高刷新率下船和相机交替停顿。
  const step = 1 / 60;
  const previous = { t: canyon.route.launch, offset: 0, yaw: 0, lateral: 0 };
  function capturePose() {
    previous.t = ride.t;
    previous.offset = ride.offset;
    previous.yaw = ride.yaw;
    previous.lateral = ride.lateral;
  }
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
    ride = new RiverMotion(canyon.route);
    const { launch, finish } = canyon.route;
    announced = false;
    record = new Challenge();
    record.assisted = progress > 0;
    blocked = focusUntil = lookAngle = 0;
    reverseView = false;
    ride.t = launch + (finish - launch) * M.clamp(progress, 0, 1);
    // 从分水岩中段恢复时直接放到宽水道，不从岩内弹出。
    ride.offset = ride.safeOffset;
    capturePose();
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
      actorPosition: canyon.sampleAt(canyon.route.launch).point.toArray(),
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
    delete scene.userData.localRaft;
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
    if (action === 'route') choose(value ? north : short);
    if (action === 'look') reverseView = !!value;
    if (action === 'camera') {
      chase = !chase;
      ctx.alignCameraTo(0);
    }
    if (action === 'center') ctx.alignCameraTo(0);
    if (action === 'boost') rush = !!value;
    if (action === 'brace') brace = !!value;
    if (action === 'reset') resetBoat();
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
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !(
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.tagName === 'TEXTAREA')
      ) &&
      ['KeyQ', 'KeyV', 'KeyT', 'Digit1', 'Digit2', 'KeyX', 'KeyB'].includes(e.code) &&
      !(e.target instanceof HTMLInputElement)
    ) {
      if (e.code === 'KeyQ') {
        reverseView = true;
        return;
      }
      if (e.code === 'Digit1') return choose(north);
      if (e.code === 'Digit2') return choose(short);
      if (e.code === 'KeyT') {
        mode = mode === 'fun' ? 'relaxed' : 'fun';
        return;
      }

      if (e.code === 'KeyX') return resetBoat();
      if (e.code === 'KeyB') {
        if (announced) start(mode);
        return;
      }

      chase = !chase;
      ctx.alignCameraTo(0);
    }
  }
  function releaseLook(e: KeyboardEvent) {
    if (e.code === 'KeyQ') reverseView = false;
  }
  function clearInput() {
    reverseView = rush = brace = false;
    touchX = touchY = 0;
  }
  window.addEventListener('keyup', releaseLook);
  window.addEventListener('blur', clearInput);
  window.addEventListener('keydown', onKey);
  function photoState(e: Event) {
    rush = brace = false;
    reverseView = false;
    lookAngle = 0;
    photo = Boolean((e as CustomEvent).detail);
    touchX = touchY = 0;
  }
  window.addEventListener('gulong-paddle', command);
  window.addEventListener('gulong-photo-state', photoState);
  return {
    isLong: () => canyon === north,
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
      const { launch, finish, gates, lengthM, caves, long } = canyon.route;
      const input = ctx.getInputState();
      if (announced && input.interact && !interactHeld && !photo) {
        stop('finish');
        return;
      }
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
      if (long && record.timed && (photo || ride.moored)) record.assisted = true;
      if (!photo) accumulator += Math.min(dt, 0.15);
      while (accumulator >= step) {
        capturePose();
        ride.step(
          step,
          canyon,
          steer,
          throttle,
          mode === 'relaxed',
          rush || input.boost,
          brace || input.handbrake
        );
        if (long)
          record.sample(
            ride,
            previous.t * lengthM,
            steer,
            throttle,
            mode === 'relaxed',
            rush || input.boost,
            brace || input.handbrake
          );
        accumulator -= step;
      }
      blocked =
        ride.t < finish && !photo && !ride.moored && throttle > 0.4 && ride.speed < 0.1
          ? blocked + dt
          : 0;
      if (!Number.isFinite(ride.t + ride.offset + ride.speed) || blocked > 3) {
        ride.t = Number.isFinite(previous.t) ? previous.t : launch;
        resetBoat();
      }
      const { speed, progress, moored } = ride;
      const alpha = moored || ride.t >= finish ? 1 : accumulator / step;
      const t = M.lerp(previous.t, ride.t, alpha);
      const offset = M.lerp(previous.offset, ride.offset, alpha);
      const lateral = M.lerp(previous.lateral, ride.lateral, alpha);
      const heading = M.lerp(previous.yaw, ride.yaw, alpha);
      const r = canyon.sampleAt(t),
        finished = t >= finish;
      weather ??= scene.getObjectByName('guanglv-weather-fx');
      if (weather) weather.visible = !r.covered;
      if (
        long &&
        [1481, 1551, 1622].some((s) => previous.t * lengthM < s + 11 && ride.metres >= s + 11) &&
        ride.speed > 3
      ) {
        if (canyon.time.value - lastSurge > 0.6) {
          audio.playRapidWhoosh(0.62);
          lastSurge = canyon.time.value;
        }
      }
      if (ride.cleared !== lastGate) audio.playBadgeChime();
      if (lastHits !== ride.collisions) audio.playRockBump(0.42);
      for (const mat of surfaces) mat.color.setScalar(0.81 - 0.74 * r.caveFactor);
      if (!finished && !photo && !moored) elapsed += dt;
      const p = boat.position.copy(r.point).addScaledVector(r.right, offset);
      const wave = r.rapidFactor * (ride.stable ? 0.42 : 1);
      p.y +=
        wave *
        (0.14 * Math.sin(r.m * (1320 / short.totalLengthM) - canyon.time.value * 9 + p.x) +
          0.09 * Math.sin(p.z * 3 + canyon.time.value * 6));
      p.y += 0.021 * Math.sin(canyon.time.value * 3) - 0.043;
      nearby.position.copy(p);
      nearby.right.copy(r.right);
      nearby.offset = offset;
      nearby.room = Math.max(0, r.halfWidth - 1.65);
      nearby.side = ride.side;
      scene.userData.localRaft = nearby;
      const yaw = Math.atan2(-r.tangent.x, -r.tangent.z) - heading;
      boat.rotation.set(
        wave * 0.094 * Math.sin(r.m * (1320 / short.totalLengthM) - canyon.time.value * 9) +
          0.04 * Number(ride.boosting),
        yaw,
        0.024 * Math.cos(canyon.time.value * 2.2) -
          lateral * (ride.stable ? 0.013 : 0.032) +
          wave * 0.057 * Math.cos(r.m * (950 / short.totalLengthM)),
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
        echo = r.covered
          ? 0.12 + 0.25 * r.lake + 0.08 * (1 - M.clamp(Math.abs(offset) / r.halfWidth, 0, 1))
          : -1;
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
        // 进洞前逐渐收近，船尾和相机都离开洞口后再拉远。倒划时沿原路过渡。
        let shelter = 0;
        for (const [a, b] of caves) shelter = Math.max(shelter, band(r.m, a - 4, b + 4, 14));
        lookAngle = M.damp(lookAngle, reverseView ? Math.PI : 0, 14, dt);
        const viewYaw = orbit.yaw + lookAngle;
        const gap = chase
          ? Math.min(
              M.lerp(5.4, 3.44, shelter),
              (r.halfWidth - 1.53 - Math.abs(offset)) /
                Math.max(0.22, Math.abs(Math.sin(viewYaw - heading)))
            )
          : 0.51;
        camera.rotation.set(
          (chase ? -0.24 : -0.065) +
            pitchOrigin -
            orbit.pitch +
            ((long
              ? 0.36 * site(r.m).window + 0.14 * site(r.m).falls + 0.1 * r.lake
              : 0.12 * r.lake) +
              0.18 * M.smoothstep(r.m, lengthM - 62, lengthM - 32)) *
              (1 - M.smoothstep(Math.abs(viewYaw), 0.1, 0.75)),
          yaw + viewYaw,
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
          p.y + M.lerp(5.6, 3.33, shelter)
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
      if (long && !finished && record.observe(ride, canyon, camera, dt)) {
        audio.playBadgeChime();
        focusUntil = canyon.time.value + 3;
      }
      if (long && finished) record.finish(ride);
      if (!long && !discovered && r.covered && canyon.beam.y > 0.14) {
        discovered = true;
        hintUntil = elapsed + 4;
        audio.playBadgeChime();
      }
      const metres = t * canyon.totalLengthM;
      let title = '';
      if (long && canyon.time.value < focusUntil) title = '发现 · ' + record.name;
      else if (moored) title = '已停泊 · 拖动环顾，按 W 出发';
      else if (ride.pulse > 0) title = '穿门成功 · ' + ride.combo + ' 连击 · 冲刺恢复';
      else if (ride.inBay) title = '按 F 停泊 · 可环顾拍照';
      else if (reminder) {
        if (elapsed < hintUntil) title = '发现石幔 · 水滴携带矿物，层层沉积成帘';
        else if (metres < 34) title = '从两盏金灯之间穿过，补充冲刺体力';
        else if (metres < 74) title = '桥下分流 · 左侧急流，右侧可停泊';
        else if (long && metres > 1600 && metres < 1680) title = '地下双廊 · 左汊快槽，右汊石林';
        else if (long && metres >= 1680 && metres < 1874)
          title = ride.side < 0 ? '左汊 · 顺流穿门' : '右汊 · 绕行石笋林';
        else if (ride.side < 0) title = '左汊急流 · 压低重心稳住船身';
        else if (ride.side > 0) title = '右汊缓流 · 橙色浮标处可停泊';
        else if (!long && r.covered && !discovered) title = '抬头照亮洞顶的石幔';
        else if (long && metres > 655 && metres < 705) title = '向右抬头 · 用灯光寻找根帘';
        else if (long && metres > 850 && metres < 910) title = '沿着漂叶抬头看天坑';
        else if (long && metres > 1010 && metres < 1100) title = '停桨看湖面 · 前方可停泊';
        else if (long && metres > 1270 && metres < 1370) title = '右岸有悬瀑 · 留意横流';
        else if (long && metres > 1440 && metres < 1660) title = '三叠白浪 · 入坎稳船，出弯冲刺';
        else if (!long && metres > 410 && metres < 435) title = '白浪石滩 · 预判弯道，避开礁石';
        else if (metres > lengthM - 76) title = '飞瀑潭 · 即将靠岸';
      }
      hudTimer -= dt;
      if (hudTimer <= 0 || (finished && !announced)) {
        announced = finished;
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
          badgesCollected: long ? record.found.size : Number(discovered),
          badgesTotal: long ? 4 : 1,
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
          longRoute: long,
          company: nearby.count
            ? {
                count: nearby.count,
                metres: Math.round(Math.sqrt(nearby.nearest)),
                direction: Math.abs(nearby.ahead) < 3 ? '并行' : nearby.ahead > 0 ? '前方' : '后方',
              }
            : null,
          challenge: long
            ? {
                points: record.points(ride),
                assisted: record.assisted,
                best: record.best,
                technique: record.technique,
                timeBonus: record.timeBonus,
                found: [...record.found],
              }
            : null,
          chase,
          moored,
          inBay: ride.inBay,
          reminder,
        });
      }
    },
    dispose() {
      stop();
      window.removeEventListener('keyup', releaseLook);
      window.removeEventListener('blur', clearInput);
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
