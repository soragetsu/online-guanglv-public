import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { MathUtils, Vector3 } from 'three';
import type { Ground } from './terrain';
import { Batch, Finish, sides, ivory, type Point } from './craft';
import type { Climate } from './climate';
import type { FinishSet, Foam } from './whitewater';
import type { SeaHud } from './watersports';

const { sin, cos, PI } = Math;
export const animals = [
  {
    name: '菲律宾蛤仔',
    latin: 'Ruditapes philippinarum',
    trace: '沙孔冒泡',
    tip: '埋栖沙底，用水管滤食。贝壳有交错的放射纹和生长纹。',
  },
  {
    name: '白扇招潮蟹',
    latin: 'Austruca lactea',
    trace: '成对足迹',
    tip: '雄蟹会挥动一只大螯。受惊时横向疾跑，缩回洞中。',
  },
  {
    name: '珠带拟蟹守螺',
    latin: 'Pirenella cingulata',
    trace: '石缝爬痕',
    tip: '细长塔形壳上有成排颗粒，缓慢刮食泥面上的微藻。',
  },
];

// 浅盘在观察时托起标本，边沿刻线表示相对大小，不做实物测量。
function sampleKit(ctx: WorldRuntimeContext, looks: FinishSet) {
  const dish = new Batch(ctx);
  dish.turn(
    [0, 0, 0],
    [
      [0, -0.035],
      [0.244, -0.035],
      [0.288, 0.027],
      [0.287, 0.038],
      [0.273, 0.04],
      [0.247, 0],
      [0, 0],
    ],
    0x9ebebe,
    Finish.Tile,
    80,
  );
  dish.turn(
    [0, 0, 0],
    [
      [0.288, 0.027],
      [0.29, 0.036],
      [0.282, 0.043],
      [0.273, 0.04],
    ],
    0x235264,
    Finish.Brass,
    80,
  );
  for (let i = 0; i < 72; i++) {
    const a = (i * PI) / 36;
    const start = i % 6 ? 0.231 : 0.214;
    dish.beam(
      [start * cos(a), 0.001, start * sin(a)],
      [0.244 * cos(a), 0.001, 0.244 * sin(a)],
      0.0014,
      0x20505b,
    );
  }
  const tools = animals.map((_, i) => {
    const tool = new Batch(ctx);
    tool.beam([0.09, 0.032, 0], [0.48, 0.12, 0], 0.014, 0x704625, Finish.Wood, 14);
    if (i === 0) {
      tool.surface(
        24,
        16,
        (u, v) => [
          0.127 - 0.22 * u,
          0.023 + 0.034 * (v - 0.5) ** 2 - 0.018 * u,
          0.082 * (v * 2 - 1) * sin(PI * u) ** 0.5,
        ],
        0xb7c3c3,
        Finish.Brass,
      );
    } else if (i === 1) {
      tool.surface(
        48,
        8,
        (u, v) => [
          (0.116 + 0.005 * sin(2 * PI * v)) * cos(2 * PI * u),
          0.022 + 0.005 * cos(2 * PI * v),
          0.116 * sin(2 * PI * u),
        ],
        0x168a84,
        Finish.Linen,
      );
      for (let j = 0; j < 13; j++) {
        const a = (j * PI) / 13;
        tool.beam(
          [0.114 * cos(a), 0.022, 0.114 * sin(a)],
          [-0.114 * cos(a), 0.022, 0.114 * sin(a)],
          0.0014,
          ivory,
          Finish.Linen,
        );
      }
    } else {
      tool.panel([0.044, 0.033, 0], [0.13, 0.021, 0.047], 0x9d5734);
      for (let j = 0; j < 14; j++)
        for (let k = -3; k <= 3; k++) {
          tool.beam(
            [j * 0.009 - 0.014, 0.026, k * 0.006],
            [j * 0.009 - 0.032, 0, k * 0.008],
            0.0027,
            ivory,
            Finish.Linen,
          );
        }
    }
    return tool.mount(['沙铲', '抄网', '软刷'][i], looks.solid, false, false);
  });
  return { tools, tray: dish.mount('浅海观察盘', looks.solid, false, false) };
}

function specimen(ctx: WorldRuntimeContext, looks: FinishSet, index: number) {
  const b = new Batch(ctx);
  if (index === 0) {
    for (const s of sides) {
      b.surface(
        84,
        46,
        (u, v) => {
          const a = 2 * PI * u;
          const r = v * (1 + 0.014 * sin(42 * a) + 0.007 * sin(v * 112));
          return [
            r * cos(a) * 0.16,
            0.097 + 0.089 * s * Math.sqrt(1 - v * v),
            0.13 * r * sin(a) + 0.061 * (1 - v),
          ];
        },
        0xc6a176,
        Finish.Stone,
      );
      for (let i = 0; i < 16; i++) {
        b.surface(
          5,
          32,
          (u, v) => {
            const a = ((i + (0.14 + 0.19 * sin(i * 0.61 + v * 14)) * u + 0.096 * sin(19 * v + i)) * PI) / 8;
            return [
              v * cos(a) * 0.16,
              0.097 + 0.093 * s * Math.sqrt(1 - v * v),
              0.13 * v * sin(a) + 0.061 * (1 - v),
            ];
          },
          i % 3 ? 0x916746 : 0xefdfad,
          Finish.Linen,
        );
      }
    }
  } else if (index === 1) {
    b.surface(
      32,
      16,
      (u, v) => [
        0.109 * cos(2 * PI * u) * sin(PI * v),
        0.078 + 0.057 * cos(PI * v),
        0.083 * sin(2 * PI * u) * sin(PI * v),
      ],
      0x485761,
      Finish.Stone,
    );
    for (let i = 0; i < 45; i++) {
      const a = i * 2.4,
        r = 0.84 * Math.sqrt(i / 45);
      b.turn(
        [0.109 * r * cos(a), 0.078 + 0.057 * Math.sqrt(1 - r * r), 0.083 * r * sin(a)],
        [
          [0.004, -0.003],
          [0.003, 0.002],
          [0, 0.004],
        ],
        i % 2 ? 0xb1b49e : 0x455232,
        Finish.Stone,
        8,
      );
    }
    for (const side of sides) {
      for (let j = 0; j < 4; j++) {
        const joint: Point = [side * (0.166 + 0.015 * sin(j)), 0.093, 0.056 - j * 0.045];
        b.surface(
          22,
          10,
          (u, v) => {
            const a = 2 * PI * v;
            const radius = 0.013 * (1 - 0.94 * u * u) * (1 + 0.09 * cos(4 * PI * u));
            const t = u < 0.5 ? 2 * u : 2 * u - 1;
            const px =
              u < 0.5 ? MathUtils.lerp(0.062 * side, joint[0], t) : MathUtils.lerp(joint[0], side * 0.206, t);
            const pz =
              u < 0.5
                ? MathUtils.lerp(0.034 - 0.02 * j, joint[2], t)
                : MathUtils.lerp(joint[2], 0.092 - 0.065 * j, t);
            return [
              px + radius * side * u * sin(a),
              0.06 * (1 - u) + 0.058 * sin(u * PI) + radius * cos(a),
              pz + radius * sin(a),
            ];
          },
          j % 2 ? 0xd98735 : 0xb96931,
          Finish.Linen,
        );
      }
      b.turn(
        [side * 0.052, 0.1, 0.052],
        [
          [0.009, 0],
          [0.008, 0.044],
          [0.014, 0.051],
          [0.009, 0.069],
          [0, 0.07],
        ],
        0x211d16,
      );
      b.beam([side * 0.075, 0.068, 0.041], [side * 0.115, 0.104, 0.129], 0.018, 0xec6f20);
    }
    for (const s of sides)
      b.surface(
        32,
        14,
        (u, v) => {
          const r = 0.046 * sin(PI * u) * (1.1 - u * 0.84);
          return [
            -0.151 + 0.205 * u,
            0.096 + 0.087 * u + s * (0.013 + 0.025 * sin(PI * u)) + r * cos(v * 2 * PI),
            0.126 + r * sin(v * 2 * PI),
          ];
        },
        ivory,
        Finish.Stone,
      );
  } else {
    b.surface(
      264,
      20,
      (u, v) => {
        const a = 17 * PI * u,
          t = 2 * PI * v;
        const r = (0.008 + 0.086 * u) * (1 + 0.49 * cos(t) + 0.085 * sin(19 * a) * sin(t * 6));
        return [0.375 * u - 0.18 + sin(t) * (0.025 + 0.015 * u), 0.053 + 0.101 * u + r * sin(a), r * cos(a)];
      },
      0x894226,
      Finish.Stone,
    );
    for (let k = 0; k < 3; k++)
      b.surface(
        260,
        3,
        (u, v) => {
          const a = 17 * PI * u,
            t = 0.69 * k + 0.13 * v - 0.69;
          const r = (0.008 + 0.086 * u) * (1.049 + 0.49 * cos(t));
          return [
            0.375 * u - 0.18 + sin(t) * (0.025 + 0.015 * u),
            0.053 + 0.101 * u + r * sin(a),
            r * cos(a),
          ];
        },
        0xe9be7b,
        Finish.Linen,
      );
  }
  return b.mount(animals[index].name, looks.solid, false, false);
}

export function intertidal(
  ctx: WorldRuntimeContext,
  ground: Ground,
  climate: Climate,
  looks: FinishSet,
  foam: Foam,
) {
  const clues = new Batch(ctx);
  const spots = [
    [95, 6, 0],
    [99, 4, 1],
    [103, 6, 2],
    [111, 6, 0],
    [118, 4, 1],
    [126, 7, 2],
    [96, 12, 1],
    [106, 11, 0],
    [117, 14, 2],
    [110, 21, 1],
    [124, 23, 0],
  ].map(([x, y, type]) => {
    const z = -y,
      h = ground(x, z);
    if (type === 0) {
      for (const s of sides)
        clues.turn(
          [x + s * 0.061, h, z],
          [
            [0, 0.013],
            [0.046, 0.017],
            [0.068, 0.042],
            [0.116, 0],
          ],
          0x705539,
        );
    } else if (type === 1) {
      for (let j = 0; j < 9; j++)
        for (const s of sides) {
          const px = x - 0.63 + j * 0.132,
            pz = z + s * 0.099 + 0.107 * sin(j * 0.8);
          clues.surface(
            12,
            3,
            (u, v) => [
              px + 0.017 * cos(2 * PI * u) * v,
              ground(px, pz) + 0.007,
              pz + 0.031 * sin(2 * PI * u) * v,
            ],
            0x76573f,
            Finish.Stone,
          );
        }
    } else {
      for (const s of sides)
        clues.surface(
          23,
          14,
          (u, v) => {
            const a = PI * 2 * u,
              r = (0.214 + 0.031 * cos(7 * a)) * sin(PI * v);
            return [
              x + s * 0.39 + r * cos(a),
              h + (0.19 + 0.035 * cos(5 * a)) * cos(PI * v),
              z + 1.53 * r * sin(a),
            ];
          },
          0x52534a,
          Finish.Stone,
        );
    }
    for (let j = 0; j < 17; j++) {
      const a = j * 2.4,
        r = 0.26 + 0.036 * (j % 6);
      clues.turn(
        [x + cos(a) * r, h, z + sin(a) * r],
        [
          [0.027, 0],
          [0.021, 0.013],
          [0, 0.017],
        ],
        j % 3 ? 0xdbb684 : ivory,
        Finish.Stone,
        7,
      );
    }
    return { x, z, h, type };
  });
  clues.mount('沙孔、蟹迹与石缝', looks.solid, false, false);
  const { tools, tray } = sampleKit(ctx, looks);
  const specimens = animals.map((_, i) => specimen(ctx, looks, i));
  const seen = new Set<number>(),
    released = new Set<number>();
  const view = new Vector3();
  let id = '',
    focus = -1,
    age = 0,
    tool = -1,
    flash = '',
    notice = 0,
    breath = 0,
    tick = 0;
  function record(type: number) {
    seen.add(type);
    if (!id) return;
    try {
      localStorage.setItem('bsw04:' + id + ':' + animals[type].latin, '1');
    } catch {
      flash = '浏览器未允许保存，本次游览有效';
      notice = 3;
    }
  }
  function close() {
    tray.visible = false;
    for (const obj of [...specimens, ...tools]) obj.visible = false;
    ctx.player.root.visible = true;
    tool = -1;
    focus = -1;
  }
  tray.visible = false;
  for (const obj of [...specimens, ...tools]) obj.visible = false;
  const available = (i: number) => {
    const p = spots[i];
    // 潮位决定关闭，瞬时波峰不取消正在进行的调查。
    return 0.8 + climate.uniforms.flood.value - p.h <= 0.18 && !released.has(i);
  };
  function act(key: string, phase: SeaHud['phase']): SeaHud['phase'] {
    if (key === 'KeyI' && (phase === 'book' || phase === 'search'))
      return phase === 'book' ? 'search' : 'book';
    if (phase === 'search' && key === 'KeyG' && focus >= 0 && available(focus)) {
      age = notice = 0;
      tool = -1;
      ctx.player.root.visible = false;
      return 'inspect';
    }
    if (phase === 'inspect') {
      if (key === 'KeyQ') {
        close();
        return 'search';
      }
      if (key.startsWith('Digit')) tool = Number(key.slice(-1)) - 1;
      if (key === 'Space') {
        const type = spots[focus].type;
        if (tool === type && tick >= 0.59 && tick <= 0.87) {
          notice = 0;
          return 'observe';
        }
        flash = tool !== type ? '换一种工具再试' : '扑空了 · 等它再靠近';
        notice = 1.15;
      }
    }
    if (phase === 'observe' && key === 'KeyG') {
      record(spots[focus].type);
      released.add(focus);
      close();
      return released.size >= 3 ? 'result' : 'search';
    }
    return phase;
  }
  return {
    close,
    act,
    summary: () => '已调查并放归 ' + released.size + ' 处 · 图鉴 ' + seen.size + '/3',
    begin() {
      released.clear();
      close();
      notice = 0;
    },
    user(next: string) {
      if (next === id) return;
      seen.clear();
      id = next;
      try {
        animals.forEach((animal, i) => {
          if (localStorage.getItem('bsw04:' + id + ':' + animal.latin) === '1') seen.add(i);
        });
      } catch {
        /* 禁用存储时仍可进行本次调查。 */
      }
    },
    display(dt: number) {
      breath -= dt;
      const { x, z } = ctx.player.root.position;
      if (breath > 0 || x < 81 || x > 140) return;
      breath = 0.55;
      spots.forEach((p, i) => {
        if (!available(i) || Math.hypot(x - p.x, z - p.z) > 12) return;
        foam.splash(
          p.x,
          p.z,
          p.type === 0 ? 0.73 : 0.22,
          p.type === 0 ? 7 : 2,
          Math.max(p.h, climate.heightAt(p.x, p.z)) + 0.03,
        );
      });
    },
    update(dt: number, phase: SeaHud['phase']): SeaHud {
      age += dt;
      notice -= dt;
      const sport = 'hunt';
      if (phase === 'book')
        return {
          sport,
          phase,
          title: '北部湾图鉴　' + seen.size + '/3',
          tip: '放归后记录',
          entries: animals.map((a, i) =>
            seen.has(i) ? a.name + ' · ' + a.latin + '　' + a.tip : '尚未记录 · ' + a.trace,
          ),
        };
      if (focus >= 0 && phase === 'inspect' && !available(focus)) {
        flash = '涨潮了，回高滩找新线索';
        notice = 2;
        close();
        phase = 'search';
      }
      if (phase === 'search') {
        const { x, z } = ctx.player.root.position;
        let distance = Infinity;
        focus = -1;
        spots.forEach((p, i) => {
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < distance && available(i)) {
            distance = d;
            focus = i;
          }
        });
        const spot = spots[focus];
        const dir = spot ? Math.atan2(x - spot.x, z - spot.z) - ctx.getCameraState().yaw : 0;
        const direction =
          cos(dir) > 0.81 ? '前方' : cos(dir) < -0.81 ? '身后' : sin(dir) > 0 ? '左侧' : '右侧';
        const tip =
          notice > 0
            ? flash
            : spot
              ? direction + ' ' + distance.toFixed(1) + ' 米 · ' + animals[spot.type].trace
              : '沿木阶回高滩';
        const action = distance < 2.3 ? '调查' : undefined;
        if (!action) focus = -1;
        return {
          sport,
          phase,
          title:
            '放归 ' + released.size + '/3　潮位 ' + Math.round(climate.uniforms.flood.value * 100) + ' 厘米',
          tip,
          action,
        };
      }
      const p = spots[focus],
        item = animals[p.type],
        obj = specimens[p.type];
      const inspect = phase === 'inspect';
      tick = 0.5 + 0.5 * sin(age * [2.1, 3.24, 1.44][p.type]);
      obj.visible = true;
      const level = inspect
        ? p.h
        : Math.max(p.h + (p.type === 2 ? 0.26 : 0.09), climate.heightAt(p.x, p.z) + 0.054);
      tray.visible = !inspect;
      tray.position.set(p.x, level, p.z);
      tools.forEach((obj, i) => {
        obj.visible = inspect && i === tool;
        obj.position.set(
          p.x + 0.185 + tick * 0.069,
          Math.max(level, climate.heightAt(p.x, p.z)) + 0.018,
          p.z + 0.135,
        );
        obj.rotation.y = -0.46;
      });
      const movement = inspect ? tick - 0.5 : 0;
      obj.position.set(
        p.x + movement * [0, 0.51, 0.27][p.type],
        level + 0.003 - (inspect && p.type === 0 ? (1 - tick) * 0.154 : 0),
        p.z,
      );
      obj.rotation.y = inspect ? 0.08 * sin(age * 3) : age * 0.64;
      view.set(p.x, level + 0.083, p.z);
      const zoom = ctx.camera.aspect < 1 ? 1.66 : 1;
      ctx.camera.position.set(p.x, level + 0.57 * zoom, p.z + 0.61 * zoom);
      ctx.camera.lookAt(view);
      if (!inspect)
        return { sport, phase, title: item.name + ' · ' + item.latin, tip: item.tip, action: '记录并放归' };
      return {
        sport,
        phase,
        title: item.trace + '　' + (['沙铲', '抄网', '软刷'][tool] ?? '请选择工具'),
        tip: notice > 0 ? flash : '指针进入金色区间时轻取',
        tick: Math.round(100 * tick),
      };
    },
  };
}
