import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import { Batch, Finish, ivory } from './craft';
import { MathUtils, Vector3, type Group } from 'three';
import type { Ground } from './terrain';
import type { Climate } from './climate';
import { seaLevel } from './survey';
import { layout } from './circuit';
import { boundary, mariner, swimmer, waterCamera } from './mariner';
import { whitewater, type FinishSet } from './whitewater';
import { flyboard } from './flyboard';
import { paddling } from './paddling';
import { landing, ladderYaw } from './rooms';
import { intertidal } from './intertidal';

type Sport = 'fly' | 'boat' | 'hunt' | 'swim';
type Phase = 'near' | 'choose' | 'play' | 'pause' | 'result' | 'search' | 'inspect' | 'observe' | 'book';
export type SeaHud = {
  sport: Sport;
  phase: Phase;
  title: string;
  tip: string;
  choice?: number;
  action?: string;
  tick?: number;
  entries?: string[];
  paddle?: 'left' | 'right' | 'both' | null;
};

export function watersports(ctx: WorldRuntimeContext, ground: Ground, climate: Climate, looks: FinishSet) {
  const { player } = ctx;
  const markers = new Batch(ctx);
  function buoy(x: number, z: number) {
    markers.turn(
      [x, 0, z],
      [
        [0.18, -0.24],
        [0.26, 0.06],
        [0.23, 0.2],
        [0.09, 0.34],
        [0, 0.34],
      ],
      0xf3561b,
      Finish.Linen,
    );
    markers.turn(
      [x, 0, z],
      [
        [0.259, 0.076],
        [0.244, 0.146],
      ],
      ivory,
      Finish.Lamp,
    );
  }
  const [east, north] = layout.seaLimit;
  for (let i = -450; i <= 450; i += 15) buoy(i, -north - 1.7);
  for (let i = -155; i < -6; i += 15) {
    if (ground(-east, i) < seaLevel) buoy(-east - 1.5, i);
    if (ground(east, i) < seaLevel) buoy(east + 1.5, i);
  }
  for (let i = 0; i < 14; i++) {
    const angle = (i * Math.PI) / 7;
    buoy(21 + 26 * Math.sin(angle), -117 + 26 * Math.cos(angle));
  }
  const perimeter = markers.mount('海界与外湾浮标', looks.solid, false, false);
  const foam = whitewater(ctx, climate);
  const swim = swimmer(ctx, climate);
  const camera = waterCamera(ctx, climate);
  const flight = flyboard(ctx, climate, looks, foam);
  const boat = paddling(ctx, climate, looks, foam);
  const hunt = intertidal(ctx, ground, climate, looks, foam);
  const keys = new Set<string>();
  let sport: Sport = 'swim',
    phase: Phase = 'near',
    choice = 0;
  let model: Group, rig: ReturnType<typeof mariner> | undefined;
  let photo = false,
    locked = false,
    previous = '',
    time = 0,
    lastBubble = 0,
    swimDistance = 0;
  let home: Vec3Tuple = [0, 0, 3],
    homeYaw = 0,
    homePitch = 0.36;
  let last: SeaHud | undefined,
    summary = '',
    user = '';
  let interrupted: Phase = 'play';
  let ladder = 0;
  let houseLadder = false;
  const ladderStart = new Vector3();
  const level = () => seaLevel + climate.uniforms.flood.value;
  function hud(data?: SeaHud) {
    last = data;
    const id = data ? JSON.stringify(data) : '';
    if (id === previous) return;
    previous = id;
    ctx.emitWorldEvent(
      'bay-hud',
      data
        ? {
            mode: ['near', 'search'].includes(data.phase) || data.sport === 'swim' ? 'walk' : 'ride',
            prompt: '',
            status: '',
            auto: false,
            racing: false,
            sea: data,
          }
        : undefined,
    );
  }
  function lock(detached: boolean) {
    ctx.setWorldActivity({
      active: true,
      takeCamera: true,
      detachPlayerPhysics: detached,
      suppressDefaultMovement: true,
      actorPosition: player.getPosition(),
    });
    if (!locked && detached) {
      model = player.setActivityPose(true);
      rig = mariner(model);
      camera.reset();
    }
    locked = true;
  }
  function release() {
    keys.clear();
    if (rig) {
      rig.restore();
      player.setActivityPose(false);
      model.position.setScalar(0);
      model.rotation.set(0, 0, 0);
      rig = undefined;
    }
    if (locked) ctx.setWorldActivity(null);
    locked = false;
  }
  let spectatorFov: number | undefined;
  function restoreLens() {
    if (spectatorFov === undefined) return;
    ctx.camera.fov = spectatorFov;
    ctx.camera.updateProjectionMatrix();
    spectatorFov = undefined;
  }
  function exit() {
    restoreLens();
    const back = sport === 'boat' || sport === 'fly';
    boat.hide();
    flight.hide();
    hunt.close();
    foam.clear();
    release();
    if (back) {
      if (sport === 'boat') home = [-15, level() + 0.505, -15.56];
      ctx.teleportPlayerOnFoot(home, homeYaw);
      ctx.alignCameraTo(homeYaw, homePitch);
    }
    phase = 'near';
    hud();
  }
  function start(selection: number) {
    keys.clear();
    choice = selection;
    phase = 'play';
    summary = '';
    foam.clear();
    if (sport === 'hunt') {
      release();
      hunt.begin();
      phase = 'search';
      return;
    }
    if (!rig) {
      release();
      lock(true);
    }
    camera.reset();
    if (sport === 'boat') boat.begin(choice, model);
    if (sport === 'fly') flight.begin(choice);
  }
  function command(cmd: string, payload?: Record<string, unknown>) {
    if (cmd === 'bay-user') {
      const id = String(payload?.id ?? '');
      if (user && user !== id && sport === 'hunt' && phase !== 'near') exit();
      user = id;
      hunt.user(id);
      return;
    }
    if (cmd === 'bay-photo') {
      photo = !!payload?.active;
      if (photo) keys.clear();
      return;
    }
    if (cmd !== 'sea' || !last || photo || ctx.vehicle.isDriving) return;
    const key = String(payload?.key);
    if (payload?.down === false) {
      keys.delete(key);
      return;
    }
    if (key === 'blur') {
      keys.clear();
      if (['play', 'inspect', 'observe'].includes(phase) && sport !== 'swim') {
        interrupted = phase;
        phase = 'pause';
      }
      return;
    }
    if (sport === 'swim') {
      if (key === 'KeyG' && last.action && !ladder) {
        houseLadder = last.title.includes('海风屋');
        ladderStart.copy(player.root.position);
        ladder = 0.001;
      }
      return;
    }
    if (key === 'KeyX' && phase !== 'near') {
      exit();
      return;
    }
    if (phase === 'near' && key === 'KeyG' && last.action) {
      home = player.getPosition();
      homeYaw = ctx.getCameraState().yaw;
      homePitch = ctx.getCameraState().pitch;
      phase = 'choose';
      lock(false);
      return;
    }
    if (phase === 'choose') {
      const number = Number(key.replace('Digit', ''));
      if (number >= 1 && number <= (sport === 'fly' ? 4 : sport === 'boat' ? 3 : 1)) start(number);
      return;
    }
    if (phase === 'pause' && key === 'Enter') {
      phase = interrupted;
      return;
    }
    if (key === 'KeyR' && (phase === 'result' || phase === 'pause' || phase === 'play')) {
      start(choice);
      return;
    }
    if (phase === 'pause' || phase === 'result' || phase === 'near') return;
    if (sport === 'hunt') {
      phase = hunt.act(key, phase);
      if (phase === 'result') summary = hunt.summary();
      if (phase === 'search') release();
      else lock(false);
    } else if (key === 'Enter') {
      keys.clear();
      phase = 'result';
    } else if (key === 'KeyB' && phase === 'play') {
      keys.clear();
      interrupted = phase;
      phase = 'pause';
    } else keys.add(key);
  }
  function nearby(x: number, y: number, z: number) {
    const deck = Math.abs(y - level() - 0.473) < 0.24;
    if (deck && x > -17.9 && x < -2.6 && z < -14.2 && z > -16.9) {
      sport = 'boat';
      hud({ sport, phase, title: '听海水屋', action: '登艇', tip: '自由划行 · 穿桥计时 · 同舟双桨' });
    } else if (x >= 8 && x < 23 && z > -2 && z < 10) {
      sport = 'fly';
      hud({ sport, phase, title: '主滩试飞点', action: '水上飞人', tip: '外湾试飞 · 沿沙滩再走 45 米到盐花工坊' });
    } else if (x > 48 && x < 75 && z < -44 && z > -82 && y > level() + .28) {
      sport = 'fly';
      hud({ sport, phase, title: '黑礁观演台', action: '水上飞人', tip: '外湾表演与试飞' });
    } else if (x >= 59 && x < 84 && z > -45 && z <= 6.5 && y > level() - .25) {
      sport = 'fly';
      hud({ sport, phase, title: '黑礁步道', action: '水上飞人', tip: '向海走到灯塔 · 背海上坡到盐花工坊' });
    } else if (x >= 84 && x < 132 && z < 0 && z > -28) {
      sport = 'hunt';
      hud({ sport, phase, title: '北部湾潮滩', action: '赶海', tip: '找找沙孔、足迹和石缝' });
    } else if (Math.abs(x + 15) < 4 && z < 2 && z > -13.8) {
      sport = 'boat';
      hud({ sport, phase, title: '彩艇码头', tip: '沿引桥到蓝色浮排登艇' });
    } else if (Math.abs(x) < 9 && z < 9 && z > -3) {
      sport = 'swim';
      hud({ sport, phase, title: '主滩', tip: '左侧划艇 · 直行游泳 · 右行 13 米试飞、65 米盐画、100 米盐疗' });
    } else hud();
  }
  function swimming(dt: number) {
    const state = swim.move(
      ladder ? 0 : dt,
      rig!,
      model,
      ground(player.root.position.x, player.root.position.z),
    );
    const { x, z, speed, yaw } = state;
    const foot = landing(7.95);
    const atHouse = Math.hypot(x-foot[0],z-foot[2]) < 1.85;
    const deck = Math.hypot(x + 7.175, z + 17.42) < 1.53 && z < -16.74;
    const floor = ground(x, z);
    const depth = climate.heightAt(x, z) - floor;
    if (ladder) {
      ladder = Math.min(1, ladder + dt / 1.18);
      const f = MathUtils.smoothstep(ladder, 0, 1);
      model.position.multiplyScalar(1 - f);
      model.rotation.x *= 1 - f;
      const end = houseLadder ? landing(6.17) : [-7.175,level()+.51,-15.76];
      player.root.position.copy(ladderStart);
      player.root.position.x = MathUtils.lerp(ladderStart.x, end[0], houseLadder ? MathUtils.smoothstep(f,.58,1) : Math.min(1, f * 3));
      player.root.position.y = MathUtils.lerp(ladderStart.y, end[1], Math.min(1, f * 1.55));
      player.root.position.z = MathUtils.lerp(ladderStart.z, end[2], MathUtils.smoothstep(f, 0.48, 1));
      player.root.rotation.y = houseLadder ? ladderYaw : Math.PI;
    }
    if (depth < 0.88 || ladder >= 1 || !Number.isFinite(yaw)) {
      release();
      const end: Vec3Tuple = ladder && houseLadder ? landing(6.17) : ladder ? [-7.175, level() + 0.51, -15.76] : [x, floor + 0.04, z];
      player.teleport(Number.isFinite(yaw) ? end : [0, ground(0, 3) + 0.04, 3], ladder ? Math.PI : yaw || 0);
      player.seedCameraPosition(ctx.camera.position, camera.look);
      if (ladder) ctx.alignCameraTo(houseLadder ? ladderYaw + Math.PI : Math.PI, 0.38);
      phase = 'near';
      ladder = 0;
      hud();
      return;
    }
    foam.wake(x, z, yaw, speed);
    swimDistance += dt * speed;
    lastBubble -= dt;
    if (lastBubble <= 0) {
      const side = Math.sin(state.phase) > 0 ? 1 : -1;
      foam.splash(x + 0.39 * side * Math.cos(yaw), z - 0.39 * side * Math.sin(yaw), 0.45 + 0.35 * speed, 9);
      lastBubble = speed > 0.1 ? 0.19 : 0.58;
    }
    lock(true);
    let low = false;
    const orbit = ctx.getCameraState().yaw;
    for (const d of [-3, 0, 3, 6]) {
      const px = x + Math.sin(orbit) * d,
        pz = z + Math.cos(orbit) * d;
      if (ctx.physics.castCameraRay([px, level() + 0.52, pz], [px, level() + 4, pz]) !== null) low = true;
    }
    camera.follow(dt, x, z, orbit, 'swim', 0, low);
    const edge = boundary(x, z) < 15;
    hud({
      sport,
      phase,
      title: atHouse ? '海风屋 · 下水梯' : (speed > 0.2 ? '游泳' : '踩水') + '　' + Math.floor(swimDistance) + ' 米',
      tip: edge
        ? '接近外海浮标，沿界游或转向岸边'
        : deck
          ? '彩艇码头梯口'
          : swimDistance < 16
            ? '松开踩水 · 加速键快游'
            : '',
      action: (deck || atHouse) && !ladder ? '上梯' : undefined,
    });
  }
  function update(dt: number) {
    perimeter.position.y = level();
    if (ctx.vehicle.isDriving) {
      if (previous) hud();
      return;
    }
    if (photo) return;
    time += dt;
    if (phase !== 'pause' && phase !== 'result') foam.update(dt);
    hunt.display(dt);
    const [x, y, z] = player.getPosition();
    if (phase === 'near' || phase === 'search') {
      const water = climate.heightAt(x, z);
      if (water - ground(x, z) > 1.13 && y < water - 0.94 && y > -2.8) {
        if (phase === 'search') exit();
        sport = 'swim';
        phase = 'play';
        lock(true);
        swim.begin();
        ladder = swimDistance = lastBubble = 0;
        return;
      }
    }
    if (phase === 'near') {
      nearby(x, y, z);
      return;
    }
    if (sport === 'swim') {
      swimming(dt);
      return;
    }
    if (phase === 'choose' || phase === 'pause' || phase === 'result') {
      if (sport === 'hunt' && phase === 'result') {
        ctx.camera.position.set(x - 2.5, y + 2.8, z + 3.8);
        ctx.camera.lookAt(x, y + 0.85, z);
      }
      hud({
        sport,
        phase,
        choice,
        title: phase === 'choose' ? '选择玩法' : phase === 'pause' ? '已暂停' : '本次记录',
        tip: summary,
      });
      return;
    }
    if (sport === 'hunt') {
      if (x < 82 || x > 134 || z > 3 || z < -30) {
        exit();
        return;
      }
      const state = hunt.update(dt, phase);
      if (phase !== state.phase && state.phase === 'search') release();
      phase = state.phase;
      summary = state.title;
      hud(state);
      return;
    }
    const state = sport === 'fly' ? flight.tick(dt, keys, rig!) : boat.tick(dt, keys, rig!);
    summary = state.summary;
    lock(true);
    if ('show' in state) {
      if (state.show) {
        // 在看台靠海一端用长焦跟拍，避免航标遮住表演者。
        if (spectatorFov === undefined) {
          spectatorFov = ctx.camera.fov;
          ctx.camera.fov = ctx.camera.aspect < 1 ? 26 : 17;
          ctx.camera.updateProjectionMatrix();
        }
        ctx.camera.position.set(56.7, 4.39, -64.8);
        ctx.camera.lookAt(state.x, level() + state.height * 0.6, state.z);
      } else camera.follow(dt, state.x, state.z, state.yaw + 0.98, 'fly', state.height);
    } else camera.follow(dt, state.x, state.z, state.yaw, 'boat', 0, state.low);
    if (state.done) {
      keys.clear();
      phase = 'result';
      return;
    }
    if (last?.phase !== phase || time >= 0.08) {
      time = 0;
      const paddle: SeaHud['paddle'] = sport === 'boat'
        ? (keys.has('KeyA') && (choice !== 3 ? keys.has('KeyW') : keys.has('KeyL')) ? 'both' : keys.has('KeyA') ? 'left' : (choice === 3 ? keys.has('KeyL') : keys.has('KeyW')) ? 'right' : null)
        : null;
      hud({ sport, phase, choice, title: state.title, tip: state.tip, paddle });
    }
  }
  return {
    update,
    command,
    current: () => last,
    active: () => locked,
    dispose() {
      restoreLens();
      if (locked) release();
      boat.dispose();
      hud();
    },
  };
}
