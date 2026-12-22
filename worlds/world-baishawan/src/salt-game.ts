import { MathUtils, Plane, Raycaster, Vector2, Vector3 } from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import {
  advanceBed,
  columns,
  collected,
  reach,
  total,
  deliver,
  grams,
  makeBed,
  rake,
  rows,
  type GridPoint,
  type Harvest,
  type Receipt,
  type SaltBed,
} from './salt-bed';
import { buildSaltYard, beachTap, bedX, yardZ } from './salt-yard';
import { openHarvest } from './salt-store';
import { createPoolSound } from './spa-audio';
import { LAND } from './salt-yard';

export type SaltHud = {
  demo: boolean;
  painting?: Receipt;
  hint: boolean;
  fill: number;
  phase: SaltBed['phase'];
  depth: number;
  gate: number;
  covered: boolean;
  progress: number;
  weather: string;
  rain: boolean;
  basket: number;
  delivered: number;
  low: boolean;
  pushing: boolean;
  message: string;
};

export function receiptText(receipt?: Receipt) {
  return receipt
    ? receipt.source + ' · ' + receipt.id.slice(-5).toUpperCase() + ' · 已收 ' + grams(receipt.delivered) + ' 克'
    : '';
}

export function createSaltGame(ctx: WorldRuntimeContext, ground: Ground) {
  const yard = buildSaltYard(ctx, ground);
  const { camera } = ctx;
  const sound = createPoolSound(ctx.audio);
  let store: ReturnType<typeof openHarvest> | undefined;
  let harvest: Harvest = { personal: makeBed(), demo: makeBed(true) };
  let active = false,
    demo = false,
    low = false,
    pushing = false,
    held = false;
  let travel = 0,
    cooldown = 0,
    clock = 0,
    notice = 0;
  let pour = 0;
  let previous: GridPoint | undefined;
  const cursor = { x: reach, y: rows - 1 };
  let aiming = false;

  // 锁鼠标时以木耙本身作指针。收进槽后落到下一列有盐的位置。
  function resetAim() {
    aiming = false;
    const bed = current();
    const ridge = bed.ridges?.[0];
    let index = -1;
    for (let y = rows - 1; y >= 0 && index < 0; y--) {
      for (let x = 0; x < columns; x++) {
        if (bed.grains[y * columns + x]) {
          index = y * columns + x;
          break;
        }
      }
    }
    cursor.x = ridge?.x ?? MathUtils.clamp(index % columns + reach, reach, columns - reach);
    cursor.y = ridge?.y ?? rows - 1;
  }
  let speed = 0, finishing = 0, intro = 0;
  let hint = true;
  let redraw = false;
  let lastTime = 0,
    savedAt = 0;
  let orbitZoom = camera.zoom;
  function zoom(value: number) {
    if (camera.zoom === value) return;
    camera.zoom = value;
    camera.updateProjectionMatrix();
  }
  let dirty = false;
  let message = '';
  const current = () => (demo ? harvest.demo : harvest.personal);
  const pointer = new Vector2(),
    ray = new Raycaster(),
    hit = new Vector3();
  const plane = new Plane(new Vector3(0, 1, 0), -yard.base - 0.09);

  function paint() {
    const bed = harvest.personal;
    yard.panels[0].draw(bed);
    yard.panels[1].draw(harvest.demo);
    yard.door.position.set(bedX(false) - 2.65, yard.base + 0.24 + bed.gate * 0.31, yardZ);
    yard.flow.visible = !demo && bed.gate > 0 && bed.depth < 12;
    yard.flow.scale.z = Math.max(0.05, bed.gate);
    yard.focus(active && demo);
    yard.load(current().basket + (demo ? current().delivered : 0));
  }
  function release() {
    held = false;
    if (aiming && previous && previous.y <= rows * .15) resetAim();
    previous = undefined;
    speed = 0;
    yard.rake.visible = false;
    yard.rake.rotation.x = 0;
  }
  function settle(offline = false) {
    const bed = harvest.personal;
    if (bed.phase !== 'dry' && !(bed.phase === 'fill' && bed.gate && bed.depth < 12)) return;
    if (advanceBed(bed, Date.now(), offline ? 'offline' : ctx.getEnvironmentSnapshot().weather)) {
      notice = 4;
      ctx.audio.playUiConfirm();
    }
    dirty = true;
    yard.panels[0].draw(bed);
    yard.flow.visible = !demo && bed.gate > 0 && bed.depth < 12;
  }
  function save() {
    if (!dirty || !store) return;
    if (!store.save()) {
      release();
      store = openHarvest(user);
      harvest = store.harvest;
      resetAim();
      message = '另一窗口已更新，已载入最新盐田';
      pushing = false;
      finishing = 0;
      paint();
    }
    dirty = false;
    savedAt = clock;
  }
  let user = '';
  function bind(id: string) {
    if (!id || user === id) return;
    save();
    user = id;
    store = openHarvest(id);
    harvest = store.harvest;
    resetAim();
    settle(true);
    paint();
    save();
  }
  function pageChange() {
    release();
    settle(!document.hidden);
    save();
  }
  window.addEventListener('pagehide', pageChange);
  document.addEventListener('visibilitychange', pageChange);
  window.addEventListener('blur', release);

  function nearby(x: number, z: number) {
    if (Math.hypot(x - beachTap.x, z - beachTap.z) < 4.5) {
      if (harvest.personal.phase === 'empty') return '舀一桶海水';
      return harvest.personal.phase === 'bucket' ? '带水去盐田' : '前往盐田';
    }
    if (Math.abs(z - yardZ) < 7.5 && x > bedX(false) - 4.5 && x < bedX(true) + 4.5) {
      return x > (bedX(false) + bedX(true)) / 2 ? '收盐画灯塔' : '我的盐田';
    }
    return '';
  }
  function scoop() {
    if (harvest.personal.phase !== 'empty') return;
    harvest.personal.phase = 'bucket';
    harvest.personal.source = '主滩海水';
    ctx.audio.playPaddleSplash(0.6);
    dirty = true;
    save();
  }
  function resumeBasket() {
    // 兼容旧版已收净但未送达的示范筐。
    if (!demo || !collected(harvest.demo) || !harvest.demo.basket) return;
    deliver(harvest, harvest.demo);
    dirty = true;
    save();
  }
  function enter(isDemo: boolean) {
    orbitZoom = camera.zoom;
    demo = isDemo;
    resetAim();
    intro = finishing = 0;
    hint = !current().marks.some(Boolean);
    resumeBasket();
    active = true;
    low = pushing = false;
    message = '';
    settle();
    sound.enter();
    paint();
    ctx.player.root.visible = false;
  }
  function exit() {
    zoom(orbitZoom);
    release();
    active = pushing = false;
    demo = false;
    aiming = false;
    sound.leave();
    ctx.player.root.visible = true;
    save();
    paint();
  }
  function showRake(point: GridPoint, lift: number) {
    yard.rake.visible = true;
    yard.rake.position.set(
      bedX(demo) + (point.x - columns / 2) * yard.cell,
      yard.base + 0.078 + lift,
      yardZ + (point.y + 0.5 - rows / 2) * yard.cell,
    );
  }
  function stroke(data: Record<string, unknown>) {
    if (collected(current())) return;
    if (current().phase !== 'ready' || pushing || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    pointer.set(Number(data.x), Number(data.y));
    ray.setFromCamera(pointer, camera);
    if (!ray.ray.intersectPlane(plane, hit)) return;
    const x = (hit.x - bedX(demo)) / yard.cell + columns / 2 - 0.5;
    const y = (hit.z - yardZ) / yard.cell + rows / 2 - 0.5;
    if (!previous && (x < -5 || x > columns + 5 || y < -5 || y > rows + 18)) return;
    const offset = data.touch ? 4 : 0;
    const point = {
      x: MathUtils.clamp(x, reach, columns - reach),
      y: MathUtils.clamp(y - offset, 0, rows - 1),
    };
    if (!previous) {
      const ridge = current().ridges?.find(r => Math.abs(r.x - x) <= reach + 1 && Math.abs(r.y - y) < 7);
      if (ridge) point.y = ridge.y;
      else if (y >= rows * .7) point.y = rows - 1;
    }
    push(point);
  }
  function push(point: GridPoint) {
    const now = performance.now();
    showRake(point, 0);
    if (previous) {
      const dx = point.x - previous.x, dy = point.y - previous.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 0.12) return;
      const bed = current();
      const before = bed.basket;
      const load = rake(bed, previous, point);
      speed = load ? Math.min(1, distance * 8 / Math.max(4, now - lastTime)) : 0;
      yard.rake.position.y += dy > 0 ? 0.18 : 0;
      yard.rake.rotation.x = dy > 0 ? -0.18 : 0;
      if (load) {
        hint = false;
        sound.scrape(load * .7 + speed * 15);
      }
      if (bed.basket > before) {
        const last = demo && collected(bed);
        if (demo) yard.deposit((point.x - columns / 2) * yard.cell, last);
        sound.collect();
        if (last) {
          deliver(harvest, bed);
          finishing = 1.22;
          release();
        }
      }
      redraw = dirty = true;
      message = '';
      if (finishing) {
        save();
        return;
      }
    }
    previous = point;
    lastTime = now;
  }
  function command(name: string, data: Record<string, unknown> = {}) {
    if (name === 'release') {
      release();
      save();
      return;
    }
    if (name === 'stroke') return stroke(data);
    if (name === 'aim') {
      if (finishing && data.start) finishing = 0;
      if (current().phase !== 'ready' || collected(current()) || pushing) return;
      const dx = Number(data.dx), dy = Number(data.dy);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      aiming = true;
      cursor.x = MathUtils.clamp(cursor.x + dx * .14, reach, columns - reach);
      cursor.y = MathUtils.clamp(cursor.y + dy * .22, 0, rows - 1);
      if (data.down) push({ ...cursor });
      else showRake(cursor, .11);
      return;
    }
    if (name === 'unlock') {
      release();
      aiming = false;
      save();
      return;
    }
    if (name === 'skip') {
      finishing = 0;
      return;
    }
    if (demo && name !== 'renew' && name !== 'switch') return;
    if (name === 'hold') {
      held = !!data.down;
      return;
    }
    release();
    settle();
    const bed = current();
    message = '';
    if (name === 'switch') {
      demo = !demo;
      resumeBasket();
      intro = finishing = 0;
      hint = !current().marks.some(Boolean);
      low = pushing = false;
    } else if (name === 'view') low = !low;
    else if (name === 'scoop' && bed.phase === 'empty') {
      bed.phase = 'bucket';
      ctx.audio.playPaddleSplash(0.55);
    } else if (name === 'pour' && bed.phase === 'bucket') {
      pour = 1;
      bed.phase = 'fill';
      bed.stamp = Date.now();
      bed.depth = 1;
      ctx.audio.playPaddleSplash(0.85);
    } else if (name === 'gate' && bed.phase === 'fill') {
      bed.gate = data.full ? 1 : 0.5;
      bed.stamp = Date.now();
      ctx.audio.playPaddleSplash(0.4);
    } else if (name === 'drain' && bed.phase === 'fill' && bed.depth > 8) {
      bed.depth = 6;
      bed.gate = 0;
      ctx.audio.playPaddleSplash(0.45);
    } else if (name === 'dry' && bed.phase === 'fill') {
      bed.gate = 0;
      if (bed.depth >= 4 && bed.depth <= 8) {
        bed.phase = 'dry';
        bed.stamp = Date.now();
      }
    } else if (name === 'cover' && bed.phase === 'dry') bed.covered = !bed.covered;
    else if (name === 'cart' && bed.basket > 0) {
      pushing = true;
      travel = 0;
    } else if (name === 'retrieve') pushing = false;
    else if (name === 'send' && bed.basket > 0) {
      pushing = false;
      deliver(harvest, bed);
      message = '盐画工坊 · ' + receiptText(demo ? harvest.sample : harvest.receipt);
      ctx.audio.playUiConfirm();
    } else if (name === 'renew' && !bed.basket && (demo || bed.delivered > 0)) {
      if (demo) {
        if (!collected(bed)) return;
        harvest.demo = makeBed(true);
        hint = true;
        intro = finishing = 0;
      } else harvest.personal = makeBed();
      low = false;
    } else return;
    resetAim();
    dirty = true;
    paint();
    save();
  }
  function snapshot(): SaltHud {
    const bed = current(),
      env = ctx.getEnvironmentSnapshot();
    return {
      demo,
      hint,
      fill: (bed.basket + bed.delivered) / total,
      painting: demo && !finishing && collected(bed) && harvest.sample?.id === bed.id ? harvest.sample : undefined,
      low,
      pushing,
      phase: bed.phase,
      depth: bed.depth,
      progress: bed.progress,
      gate: bed.gate,
      covered: bed.covered,
      weather: env.weatherLabel,
      rain: env.weather === 'light-rain' || env.weather === 'storm',
      basket: grams(bed.basket),
      delivered: grams(bed.delivered),
      message: store?.volatile ? '存储不可用 · 仅本次会话保存' : message,
    };
  }
  function update(dt: number, photo: boolean) {
    clock += dt;
    notice = Math.max(0, notice - dt);
    cooldown -= dt;
    if (!document.hidden && cooldown <= 0) {
      cooldown = harvest.personal.gate ? 0.08 : 0.5;
      settle();
      if (clock - savedAt > 2 || notice === 4) save();
    }
    const cx = bedX(demo);
    const { cart, shade } = yard;
    pour = Math.max(0, pour - dt * 0.74);
    const tilt = Math.min(1, Math.sin(pour * Math.PI) * 1.5);
    const lift = harvest.personal.phase === 'bucket' ? 0.29 : 0;
    yard.jug.position.set(bedX(false) - 2.99 + tilt * 0.91, yard.base + 0.27 + tilt * 0.58 + lift, yardZ + 1.54);
    yard.jug.rotation.z = -tilt * 1.8;
    yard.stream.visible = !demo && tilt > 0.98;
    yard.stream.position.set(bedX(false) - 1.62, yard.base + 0.32, yardZ + 1.54);
    yard.stream.scale.y = 0.65;
    shade.visible = !demo && harvest.personal.covered;
    const folded = active && !demo && !pushing;
    shade.scale.z = folded ? 0.095 : 1;
    shade.position.z = yardZ - (folded ? 1.94 : 0);
    cart.position.set(cx, LAND + 0.075, yardZ - 2.95);
    cart.rotation.x = 0;
    cart.rotation.y = 0;
    if (redraw) {
      redraw = false;
      yard.panels[demo ? 1 : 0].draw(current());
      yard.load(current().basket + (demo ? current().delivered : 0));
    }
    for (const panel of yard.panels) {
      panel.uniforms.clock.value = clock;
      panel.uniforms.sun.value = 1 - 0.35 * ctx.getEnvironmentSnapshot().nightFactor;
    }
    if (!active) return;
    if (photo) {
      zoom(orbitZoom);
      return;
    }
    ctx.player.root.visible = false;
    if (pushing) {
      zoom(orbitZoom);
      if (held || ctx.getInputState().throttle > 0) travel = Math.min(1, travel + dt / 5);
      const endX = 55.4;
      const endZ = yardZ - 2.95;
      const angle = Math.PI * 0.5 * travel;
      const x = cx + (endX - cx) * (1 - Math.cos(angle)),
        z = yardZ - 2.95 + (endZ - yardZ + 2.95) * Math.sin(angle);
      const yaw = -Math.PI / 2;
      cart.position.set(x, LAND + 0.075, z);
      cart.rotation.y = yaw;
      camera.position.set(x + Math.sin(yaw) * 1.75, LAND + 1.8, z + Math.cos(yaw) * 1.75);
      camera.lookAt(x, LAND + 0.83, z);
      if (travel >= 1) command('send');
      return;
    }
    const floating = ctx.getCameraState().isPointerLocked && !previous &&
      current().phase === 'ready' && !collected(current());
    if (floating) showRake(cursor, .11);
    if (demo) {
      const bed = current();
      intro += dt;
      finishing = Math.max(0, finishing - dt);
      const pour = finishing ? Math.max(0, 1 - finishing / 0.62) : 0;
      cart.rotation.x = pour * 0.93;
      cart.position.y += pour * 0.68;
      if (hint && !previous && !floating && !collected(bed)) {
        const nudge = Math.max(0, Math.sin(intro * 2.7));
        yard.rake.visible = true;
        yard.rake.rotation.set(0, 0, 0);
        yard.rake.position.set(cx, yard.base + 0.09, yardZ + 1.78 - nudge * 0.36);
        yard.animate(dt, { x: 32, y: 46 - nudge * 4 }, nudge * 0.45, 0);
      } else {
        speed = Math.max(0, speed - dt * 2.8);
        yard.animate(dt, previous, speed, pour);
      }
      const span = Math.max(3.08, 3.08 / camera.aspect) * (1 - pour * 0.47);
      const requested = span / Math.tan(camera.fov * Math.PI / 360);
      const distance = Math.min(7.2, requested);
      zoom(distance / requested);
      const targetZ = yardZ - 0.47 - pour * 1.95;
      camera.position.set(cx, yard.base + distance * .965, targetZ + distance * .26);
      camera.lookAt(cx, yard.base + 0.06, targetZ);
      return;
    }
    // 竖屏按宽度适配，横屏留出竹筐和下方操作区。
    const span = Math.max(3.73, 3.37 / camera.aspect);
    const requested = span / Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.min(7.2, requested);
    zoom(distance / requested);
    const angle = low ? 0.38 : 1.23;
    camera.position.set(cx, yard.base + distance * Math.sin(angle), yardZ + distance * Math.cos(angle));
    camera.lookAt(cx, yard.base + 0.06, yardZ - 0.21);
  }
  paint();
  return {
    enter,
    exit,
    update,
    command,
    snapshot,
    nearby,
    scoop,
    bind,
    release,
    get toast() {
      return notice > 0 ? '盐结晶了 · 回工坊旁收盐' : '';
    },
    get materials() {
      return [harvest.receipt, harvest.sample].flatMap(r => r ? [{
        id: r.id, label: receiptText(r), marks: r.marks.slice(),
      }] : []);
    },
    get receipt() {
      return [receiptText(harvest.receipt), receiptText(harvest.sample)].filter(Boolean).join(' ｜ ');
    },
    dispose() {
      if (active) exit();
      save();
      window.removeEventListener('pagehide', pageChange);
      document.removeEventListener('visibilitychange', pageChange);
      window.removeEventListener('blur', release);
    },
  };
}
