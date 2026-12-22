import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Batch, Finish, sides, ivory, iron, type Point } from './craft';
import type { Climate } from './climate';
import { vest, type FinishSet, type Foam } from './whitewater';
import { pressureJet } from './pressure-jet';
import type { mariner } from './mariner';

const { sin, cos, PI, hypot } = Math;
const { clamp, damp } = THREE.MathUtils;

// 只有编织软管沿中心线重算截面，水流按离开喷口的时刻独立运动。
function supplyHose(ctx: WorldRuntimeContext) {
  const rows = 48,
    cols = 12;
  const points = new THREE.BufferAttribute(new Float32Array((rows + 1) * cols * 3), 3);
  const colors = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
  const indices: number[] = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j < cols; j++) {
      const k = i * cols + j,
        next = i * cols + ((j + 1) % cols);
      const c = i % 7 === 0 ? 0.51 : 0.89;
      colors.setXYZ(k, c, 0.025, 0.026);
      if (i > 0) indices.push(k - cols, next - cols, k, next - cols, next, k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', points);
  geo.setAttribute('color', colors);
  geo.setIndex(indices);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = '湾岸·编织供水软管';
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  ctx.scene.add(mesh);
  const side = new THREE.Vector3(),
    axis = new THREE.Vector3(),
    radial = new THREE.Vector3();
  const center = new THREE.Vector3();
  function bend(a: THREE.Vector3, b: THREE.Vector3) {
    const sag = Math.abs(a.y - b.y) * 0.28;
    side.set(b.z - a.z, 0, a.x - b.x).normalize();
    if (side.lengthSq() < 0.1) side.set(1, 0, 0);
    for (let i = 0; i <= rows; i++) {
      const u = i / rows;
      center.lerpVectors(a, b, u);
      center.y -= sag * u * (1 - u) * 3.2;
      axis.subVectors(b, a);
      axis.y -= sag * (1 - 2 * u) * 3.2;
      radial.crossVectors(side, axis).normalize();
      for (let j = 0; j < cols; j++) {
        const angle = (2 * PI * j) / cols;
        const r = 0.068 + 0.0025 * sin(i * 2);
        const x = r * cos(angle),
          y = r * sin(angle);
        points.setXYZ(
          i * cols + j,
          center.x + side.x * x + radial.x * y,
          center.y + radial.y * y,
          center.z + side.z * x + radial.z * y,
        );
      }
    }
    points.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { mesh, bend };
}

function equipment(ctx: WorldRuntimeContext, looks: FinishSet) {
  const b = new Batch(ctx);
  b.surface(
    48,
    12,
    (u, v) => {
      const r = 2 * PI * u;
      return [
        0.36 * cos(r),
        -0.06 + 0.036 * cos(v * 2 * PI),
        0.075 + 0.205 * sin(r) * (1 + 0.17 * cos(r * 2)),
      ];
    },
    0xd51e20,
    Finish.Brass,
  );
  b.panel([0, -0.051, 0.065], [0.58, 0.069, 0.29], 0xe32b18, Finish.Brass);
  for (const s of sides) {
    b.turn(
      [0.203 * s, 0, 0.075],
      [
        [0.052, -0.26],
        [0.088, -0.26],
        [0.104, -0.21],
        [0.094, -0.13],
        [0.12, -0.08],
      ],
      iron,
      Finish.Brass,
      24,
    );
    b.turn(
      [0.203 * s, 0, 0.075],
      [
        [0.098, -0.21],
        [0.099, -0.17],
      ],
      ivory,
      Finish.Brass,
      24,
    );
    b.beam([0, -0.18, 0.21], [0.2 * s, -0.156, 0.07], 0.06, 0xc3201a, Finish.Brass, 16);
    b.turn(
      [0.15 * s, 0, 0.09],
      [
        [0.095, -0.021],
        [0.097, 0.044],
        [0.084, 0.137],
      ],
      iron,
      Finish.Linen,
    );
  }
  const board = b.mount('分流飞板', looks.solid, false);
  const hull = new Batch(ctx);
  const shell = (u: number, v: number): Point => {
    const a = 2 * PI * v,
      w = Math.pow(sin(PI * u), 0.53);
    return [0.58 * w * sin(a), 0.16 + 0.31 * w * cos(a) + 0.35 * (1 - u) ** 6, 3.44 * (u - 0.5)];
  };
  hull.surface(40, 28, shell, ivory, Finish.Linen);
  for (const s of sides) {
    hull.surface(40, 6, (u, v) => shell(u, s * (0.07 + v * 0.19)), 0x08738e, Finish.Brass);
    hull.surface(40, 3, (u, v) => shell(u, s * (0.27 + v * 0.045)), iron, Finish.Brass);
    hull.beam([0, 0.55, -0.57], [0.24 * s, 0.88, -0.36], 0.048, iron, Finish.Brass, 10);
  }
  hull.surface(
    28,
    16,
    (u, v) => [
      0.27 * sin(PI * u) * cos(v * 2 * PI),
      0.495 + 0.21 * sin(PI * u) * sin(v * 2 * PI),
      1.85 * u - 0.84,
    ],
    iron,
    Finish.Linen,
  );
  hull.beam([-0.38, 0.88, -0.36], [0.38, 0.88, -0.36], 0.033, iron, Finish.Brass, 12);
  return { board, tender: hull.mount('外湾供水艇', looks.solid, false), jacket: vest(ctx, looks) };
}

export function flyboard(ctx: WorldRuntimeContext, climate: Climate, looks: FinishSet, foam: Foam) {
  const { board, tender, jacket } = equipment(ctx, looks);
  const hose = supplyHose(ctx);
  const jets = sides.map((side, i) =>
    pressureJet(ctx, climate, foam, side, climate.uniforms.impacts.value[i]),
  );
  const origin = new THREE.Vector3(),
    end = new THREE.Vector3();
  let x = 21,
    z = -117,
    height = 0,
    vy = 0,
    yaw = 2.4,
    lean = 0,
    bank = 0,
    spin = 0,
    tilt = 0;
  let score = 0,
    combo = 0,
    chain = 0,
    elapsed = 0,
    falls = 0,
    best = 0,
    fall = 0,
    mode = 0;
  let message = '',
    notice = 0,
    stage = 0,
    steady = 0,
    arc = 0,
    skim = 0,
    cooldown = 0;
  let lastTrick = '';
  const goals = [
    '定高 3～6 米，松开升降 1 秒',
    '保持高度，持续转向一圈',
    '升到 4 米以上，完成转体',
    '降至 0.3～1.8 米，前倾掠水 1 秒',
  ];
  function note(text: string) {
    message = text;
    notice = 1.65;
  }
  function trick(name: string, value: number, index: number) {
    if (chain > 0 && name !== lastTrick) combo = Math.min(5, combo + 1);
    else combo = 1;
    const points = value * combo;
    score += points;
    chain = 7;
    lastTrick = name;
    note(name + '　+' + points);
    if (index === stage) stage++;
  }
  function lose(reason: string) {
    note(reason + ' · 浮起后可再起飞');
    fall = 1.35;
    falls++;
    spin = chain = combo = arc = steady = skim = 0;
    vy = -3;
    foam.splash(x, z, 3, 110);
  }
  function hide() {
    for (const part of [board, tender, jacket, hose.mesh]) part.visible = false;
    for (const jet of jets) jet.reset();
  }
  hide();
  return {
    hide,
    begin(choice: number) {
      hide();
      mode = choice;
      x = 21;
      z = -117;
      yaw = 2.4;
      height = vy = lean = bank = 0;
      spin = tilt = cooldown = fall = 0;
      score = combo = chain = 0;
      elapsed = falls = best = 0;
      notice = stage = 0;
      steady = arc = skim = 0;
      lastTrick = '';
      board.visible = tender.visible = jacket.visible = hose.mesh.visible = true;
      tender.position.set(28, 0, -122);
    },
    tick(dt: number, keys: Set<string>, rig: ReturnType<typeof mariner>) {
      elapsed += dt;
      chain -= dt;
      notice -= dt;
      cooldown -= dt;
      const show = mode === 4;
      const down = (key: string) => Number(keys.has(key));
      const lift = show ? (height < 5 ? 1 : 0) : down('Space') - down('KeyC');
      const turn = show ? 0.68 : down('KeyA') - down('KeyD');
      const push = show ? 0.76 : down('KeyW') - down('KeyS');
      lean = damp(lean, push, 4, dt);
      bank = damp(bank, turn, 5, dt);
      const imbalance = hypot(lean, bank);
      tilt = clamp(tilt + dt * (imbalance > 1.24 ? 0.47 : -0.8), 0, 1);
      if (fall > 0) {
        fall = Math.max(0, fall - dt);
        height = Math.max(-0.95, height + vy * dt);
        vy -= 11 * dt;
        if (!fall) {
          height = vy = tilt = 0;
        }
      } else {
        vy = damp(vy, lift * 4.25 - 0.56 * Math.abs(lean) - 0.23 * Math.abs(bank), 3.8, dt);
        height = clamp(height + vy * dt, 0, 9);
        if (height === 0 && vy < -3.65) lose('重落水');
        if (height === 0 || height === 9) vy = 0;
        if (tilt >= 1 && height > 1) lose('重心失衡');
        if (height > 0.14) {
          const change = bank * dt * 1.93;
          yaw += change;
          const radius = hypot(x - 21, z + 117);
          const speed = lean * 5.9;
          const returnForce = Math.max(0, radius - 18) * 1.25;
          x -= dt * (speed * sin(yaw) + (returnForce * (x - 21)) / Math.max(1, radius));
          z -= dt * (speed * cos(yaw) + (returnForce * (z + 117)) / Math.max(1, radius));
          if (radius > 18) note('缓冲区 · 向内回旋');
          if (!spin && cooldown <= 0 && (keys.has('KeyJ') || show)) {
            if (height < 3.5) {
              if (!show) lose('转体高度不足');
            } else {
              spin = 1;
              cooldown = 2.25;
            }
          }
          if (spin > 0) {
            spin = Math.max(0, spin - dt / 0.84);
            if (!spin && height > 1) trick('腾空转体', 180, 2);
          }
          if (!lift && Math.abs(vy) < 0.32 && height >= 3 && height <= 6 && imbalance < 0.2) {
            steady += dt;
            if (steady >= 1) {
              trick('定高悬停', 60, 0);
              steady = -100;
            }
          } else steady = 0;
          if (Math.abs(bank) > 0.54) {
            arc += change;
            if (Math.abs(arc) >= 2 * PI) {
              trick('海湾回旋', 120, 1);
              arc = 0;
            }
          } else arc = 0;
          if (height > 0.3 && height < 1.8 && lean > 0.48) {
            skim += dt;
            if (skim >= 1) {
              trick('逐浪贴水', 130, 3);
              skim = -100;
            }
          } else skim = 0;
        }
      }
      best = Math.max(height, best);
      const level = climate.heightAt(x, z);
      const theta = yaw + (spin > 0 ? 2 * PI * (1 - spin) : 0);
      const root = ctx.player.root;
      root.position.set(x, level + height, z);
      root.rotation.set(-0.22 * lean + 0.38 * fall, theta, 0.24 * bank, 'YXZ');
      rig.pose('fly', elapsed, Math.min(1, 0.22 + imbalance * 0.29 + sin(PI * spin)), bank * 0.45);
      for (const part of [board, jacket]) {
        part.position.copy(root.position);
        part.quaternion.copy(root.quaternion);
      }
      const tx = damp(tender.position.x, x + 5.5, 0.55, dt),
        tz = damp(tender.position.z, z - 3.6, 0.55, dt);
      tender.position.set(tx, climate.heightAt(tx, tz), tz);
      tender.rotation.set(0.04 * sin(elapsed * 2.4), Math.atan2(x - tx, z - tz), 0.036 * cos(elapsed), 'YXZ');
      origin.set(0, -0.17, 0.205).applyQuaternion(board.quaternion).add(board.position);
      end.set(0, 0.29, 1.27).applyQuaternion(tender.quaternion).add(tender.position);
      hose.bend(origin, end);
      for (const jet of jets) jet.update(board, elapsed, dt, vy, height > 0.19 && !fall);
      if (height < 0.6 && dt > 0) foam.splash(x, z, 0.87, 3);
      const done = (mode === 2 && elapsed >= 90) || (mode === 3 && stage === 4);
      const outcome = mode === 3 ? (stage === 4 ? '四项完成 · ' : stage + '/4 项 · ') : '';
      const summary = outcome + score + ' 分 · 最高 ' + best.toFixed(1) + ' 米 · 落水 ' + falls + ' 次';
      const meter =
        mode === 2 ? Math.ceil(Math.max(0, 90 - elapsed)) + ' 秒' : mode === 3 ? stage + '/4' : '外湾';
      const title =
        meter +
        '　' +
        Math.max(0, height).toFixed(1) +
        ' 米　' +
        score +
        ' 分' +
        (chain > 0 ? ' ×' + combo : '');
      let tip = mode === 3 ? goals[stage] : '升高后松开悬停 · 轻推重心转弯';
      if (notice > 0) tip = message;
      if (mode === 3 && !done && !fall && notice > 0) tip = message + ' · ' + goals[stage];
      if (tilt > 0.51 && !fall) tip = '重心偏移过大，松开方向键';
      return { x, z, height, yaw, title, tip, summary, done, show };
    },
  };
}
