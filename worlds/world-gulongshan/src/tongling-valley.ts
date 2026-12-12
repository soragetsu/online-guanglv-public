import * as THREE from 'three';
import type { AcousticZoneDef, Vec3Tuple } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { TONGLING_BOTANY_GUIDES } from './meta';
import { growForest, V, ValleyBatch } from './tongling-forest';
import { carveValley, makeFall } from './tongling-fall';

export interface TonglingValleyHandle {
  acousticZones: AcousticZoneDef[];
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

const { PI, abs, cos, sin, hypot, min, max } = Math;
const HALF = 2.5;
// 每个转角都有水平平台，坡面只在两平台边缘之间铺设。
const landings = [
  [-132.5, 0, -34],
  [-166, -2.2, -34],
  [-166, -4.1, -55],
  [-149, -5.4, -55],
  [-149, -7.2, -78],
  [-163, -8.3, -78],
  [-163, -11.3, -110],
  [-186, -11.3, -110],
  [-186, -11.3, -154],
  [-212, -11.3, -154],
].map(([x, y, z], i) => ({ p: new V(x, y, z), r: i === 7 ? 6 : HALF }));
const flights = landings.slice(1).map(({ p, r }, i) => {
  const start = landings[i];
  const dir = p.clone().sub(start.p).setY(0).normalize();
  const a = start.p.clone().addScaledVector(dir, start.r);
  const b = p.clone().addScaledVector(dir, -r);
  const span = b.clone().sub(a);
  return { a, b, dir, span, len: hypot(span.x, span.z) };
});

function ground(x: number, z: number) {
  let d = Infinity,
    y = 0;
  for (const { a, dir, span, len } of flights) {
    const t = max(0, min(1, ((x - a.x) * dir.x + (z - a.z) * dir.z) / len));
    const dist = hypot(a.x + span.x * t - x, a.z + span.z * t - z);
    if (dist < d) {
      d = dist;
      y = a.y + span.y * t;
    }
  }
  for (const { p, r } of landings) {
    const dist = hypot(max(0, abs(x - p.x) - r), max(0, abs(z - p.z) - r));
    if (dist < d) {
      d = dist;
      y = p.y;
    }
  }
  const shore = hypot((x + 202) / 28.8, (z + 139) / 22.4);
  const rough = sin(x * 0.41 + z * 0.5) * 0.57 + cos(x * 0.54 - z * 0.13) * 0.33;
  if (shore < 1.2)
    return min(
      -13.8 + min(1, max(0, (shore - 0.83) * 3.9)) * (2.58 + rough * 0.39),
      y - 0.44 + min(1, d / 5)
    );
  if (x >= -130) return 0;
  return y - 1.38 + rough * 0.52 + min(6, max(0, d - 6) * 0.38) * (1 + rough * 0.56);
}

function makeRedGateSign(title: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 228);

    ctx.fillStyle = '#fde68a';
    ctx.font = '800 29px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sub, 512, 72);

    ctx.fillStyle = '#ffe098';
    ctx.font = '900 84px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.fillText(title, 512, 162);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBotanyPlaqueTexture(title: string, tag: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = '#065f46';
    ctx.font = '800 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 256, 72);

    ctx.fillStyle = '#0f2926';
    ctx.font = '900 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(title, 256, 142);

    ctx.fillStyle = '#047857';
    ctx.font = '700 22px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('林下观察 · 靠近阅读图鉴', 256, 206);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildTonglingGrandCanyon(ctx: WorldRuntimeContext): TonglingValleyHandle {
  const { physics, camera } = ctx;
  const root = new THREE.Group();
  root.name = 'tongling-grand-canyon';
  ctx.scene.add(root);
  let seed = 99173;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  // 按世界坐标生成岩层冲刷沟与林下光斑，避免在三角面边界切断层理。
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 localSlope;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      localSlope=position;`
      );
    shader.fragmentShader =
      `
      varying vec3 localSlope;
      float grain(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      float band(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 p=localSlope;
      vec3 base=diffuseColor.rgb;
      float shadow=band(p.xz*.46+p.y*vec2(.21,-.43));
      float flecks=band(p.xz*1.32+p.y*.97);
      float spot=smoothstep(.51,.74,shadow*.69+flecks*.31);
      diffuseColor.rgb*=.87+.18*shadow+.13*spot;
      if(base.g>base.r*1.09){
        if(base.b>base.g*.8){
          float grainLine=band(vec2((p.x+p.z)*3.8,p.y*.15)+flecks*.12);
          float strata=band(vec2((p.x-p.z)*.4,p.y*2.1+shadow));
          float cling=smoothstep(.67,.84,grainLine*.6+strata*.4);
          diffuseColor.rgb=mix(diffuseColor.rgb*(.76+.26*strata+.25*grainLine),vec3(.048,.12,.039)*diffuseColor.g*12.,cling);
        }else{
          diffuseColor.rgb*=.88+.16*flecks+.09*smoothstep(.57,.66,flecks);
        }
      }
    `
      );
  };
  const wall = carveValley(root, mat, rand, ground);
  const forest = growForest(root, mat, rand, ground);
  // 天气层在世界更新后重设实例数，只在绘制期间按实际冠幅减少雨线。
  let cover = 0;
  let restoreRain: (() => void) | undefined;
  function bindRain() {
    const drops = ctx.scene
      .getObjectByName('guanglv-weather-fx')
      ?.children.find((o) => o instanceof THREE.InstancedMesh && o.material.uniforms?.uSpeed);
    if (!(drops instanceof THREE.InstancedMesh)) return;
    const before = drops.onBeforeRender,
      after = drops.onAfterRender;
    let count = 0;
    drops.onBeforeRender = function (...args) {
      before.apply(this, args);
      count = drops.count;
      drops.count = Math.round(count * (1 - cover * 0.74));
    };
    drops.onAfterRender = function (...args) {
      drops.count = count;
      after.apply(this, args);
    };
    restoreRain = () => {
      drops.onBeforeRender = before;
      drops.onAfterRender = after;
    };
  }
  const falls = makeFall(root, rand);
  const timber = new ValleyBatch();
  const boards: THREE.Mesh[] = [];
  function sign(texture: THREE.Texture, p: THREE.Vector3, w: number, h: number, yaw: number) {
    const s = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: texture })
    );
    s.position.copy(p);
    s.rotation.y = yaw;
    s.userData.visualRole = 'skip-enhancer';
    root.add(s);
    boards.push(s);
  }

  function rail(a: THREE.Vector3, b: THREE.Vector3) {
    const v = b.clone().sub(a);
    const yaw = Math.atan2(v.x, v.z),
      pitch = -Math.atan2(v.y, hypot(v.x, v.z));
    const mid = a.clone().lerp(b, 0.5);
    physics.addStaticBox(
      [mid.x, mid.y + 0.68, mid.z],
      [0.099, 0.7, v.length() * 0.5 + 0.06],
      yaw,
      pitch
    );
    for (const y of [0.45, 1.07]) {
      const up = new V(0, y, 0);
      timber.stem(a.clone().add(up), b.clone().add(up), y > 0.5 ? 0.075 : 0.045, 0x694433);
    }
    const n = Math.ceil(v.length() / 2.15);
    for (let j = 0; j <= n; j++) {
      const p = a.clone().lerp(b, j / n);
      timber.stem(p, p.clone().add(new V(0, 1.14, 0)), 0.082, 0x593929);
      timber.solid(p.clone().add(new V(0, 1.16, 0)), new V(0.17, 0.045, 0.17), 0xddad57);
    }
  }
  function deck(a: THREE.Vector3, b: THREE.Vector3, width: number) {
    const axis = b.clone().sub(a);
    const yaw = Math.atan2(axis.x, axis.z),
      pitch = -Math.atan2(axis.y, hypot(axis.x, axis.z));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const mid = a
      .clone()
      .lerp(b, 0.5)
      .add(new V(0, -0.18, 0).applyQuaternion(q));
    physics.addStaticBox(
      mid.toArray(),
      [width * 0.5, 0.18, axis.length() * 0.5 + 0.014],
      yaw,
      pitch
    );
    timber.solid(
      mid.clone().add(new V(0, -0.065, 0).applyQuaternion(q)),
      new V(width, 0.29, axis.length() + 0.02),
      0x50392b,
      0.9,
      false,
      q
    );
    const n = Math.ceil(axis.length() / 0.39);
    for (let i = 0; i < n; i++) {
      const p = a
        .clone()
        .lerp(b, (i + 0.5) / n)
        .add(new V(0, -0.058, 0).applyQuaternion(q));
      const shade = 0.67 + 0.26 * rand();
      // 按林冠高度给栈道投下斑驳天光，越往谷底越湿暗。
      const edge = new V(width * 0.5, 0, 0).applyQuaternion(q);
      const face = new V(0, 0.058, 0).applyQuaternion(q);
      const step = new V(0, 0, (axis.length() / n) * 0.5 - 0.006).applyQuaternion(q);
      const count = 6;
      const light = (x: number, z: number) => {
        const spot =
          sin(0.86 * x + 0.69 * z) +
          0.9 * cos(0.64 * x - 0.41 * z) +
          0.52 * sin(2.13 * z + 0.62 * x);
        return z < -150
          ? 0.22 + 0.08 * sin(x * 1.31)
          : 0.5 +
              0.45 * THREE.MathUtils.smoothstep(spot, -1, 1.1) +
              0.23 * THREE.MathUtils.smoothstep(spot, 1.1, 2.3);
      };
      const board = p.clone().add(face);
      let left = board.clone().sub(edge);
      for (let j = 1; j <= count; j++) {
        const right = board.clone().addScaledVector(edge, (j * 2) / count - 1);
        const k = shade * light((left.x + right.x) * 0.5, (left.z + right.z) * 0.5);
        timber.quad(
          left.clone().sub(step),
          left.clone().add(step),
          right.clone().add(step),
          right.clone().sub(step),
          0xa5774f,
          k
        );
        if (rand() < 0.027 && p.z > -116) {
          const leaf = left
            .clone()
            .lerp(right, 0.5)
            .add(new V(0, 0.009, 0));
          const tip = new V(0.069, 0, 0.079).applyQuaternion(q),
            side = new V(0.052, 0, -0.024).applyQuaternion(q);
          timber.quad(
            leaf.clone().sub(tip),
            leaf.clone().add(side),
            leaf.clone().add(tip),
            leaf.clone().sub(side),
            rand() < 0.5 ? 0xe9b350 : 0x7d9231,
            k
          );
        }
        left = right;
      }
    }
    const posts = Math.ceil(axis.length() / 5);
    for (const side of [-1, 1]) {
      const offset = new V(side * (width * 0.5 - 0.35), 0, 0).applyQuaternion(q);
      for (let i = 0; i < posts; i++) {
        const p = a
          .clone()
          .lerp(b, (i + 0.5) / posts)
          .add(offset);
        timber.stem(p.clone().setY(min(p.y - 1, ground(p.x, p.z) - 1.2)), p, 0.18, 0x584534);
      }
    }
  }

  // 西侧停车场与谷地之间仅在门径留出口。
  rail(new V(-129.86, 0, -112), new V(-129.86, 0, -36.5));
  rail(new V(-129.86, 0, -31.5), new V(-129.86, 0, 24));
  for (const { a, b, dir } of flights) {
    deck(a, b, HALF * 2);
    for (const side of [-1, 1]) {
      const offset = new V(dir.z, 0, -dir.x).multiplyScalar(side * (HALF - 0.12));
      rail(a.clone().add(offset), b.clone().add(offset));
    }
  }
  landings.forEach(({ p, r }, i) => {
    deck(p.clone().add(new V(0, 0, -r)), p.clone().add(new V(0, 0, r)), r * 2);
    for (const dir of [new V(1, 0, 0), new V(-1, 0, 0), new V(0, 0, 1), new V(0, 0, -1)]) {
      const opening =
        (i === 0 && dir.x === 1) ||
        flights[i - 1]?.dir.dot(dir) === -1 ||
        flights[i]?.dir.dot(dir) === 1;
      const edge = p.clone().addScaledVector(dir, r - 0.12);
      const across = new V(dir.z, 0, -dir.x);
      const at = (u: number) => edge.clone().addScaledVector(across, u);
      if (!opening) rail(at(-r), at(r));
      else if (r > HALF) for (const side of [-1, 1]) rail(at(side * HALF), at(side * r));
    }
  });

  // 门楼坡屋面沿屋脊逐段起翘，金色牌匾朝向停车场。
  for (const s of [-1, 1]) {
    const post = new V(-132, 0, -34 + s * 3.2);
    timber.stem(post, post.clone().setY(5.7), 0.35, 0x922724, 0.27, 10);
    timber.solid(post.clone().setY(0.37), new V(0.94, 0.78, 0.94), 0x736f65);
    timber.solid(post.clone().setY(5.28), new V(3.8, 0.34, 0.47), 0x62281d);
    physics.addStaticCylinder([-132, 2.9, post.z], 2.9, 0.395);
    for (let i = -11; i <= 11; i++) {
      const z = -34 + i * 0.44;
      const ridge = new V(-132, 7.15 + i * i * 0.002, z);
      const edge = new V(-132 + s * 2.7, 5.68 + 0.005 * i * i, z);
      timber.stem(ridge, edge, 0.117, 0x35424b, 0.14);
      if (i < 11) {
        const next = new V(0, 0.005 * (2 * i + 1), 0.44);
        timber.quad(ridge, edge, edge.clone().add(next), ridge.clone().add(next), 0x26333d);
      }
    }
  }
  timber.solid(new V(-132, 5.05, -34), new V(0.47, 0.5, 8.2), 0x61261b);
  timber.solid(new V(-132, 4.43, -34), new V(0.36, 1.6, 6.14), 0x82231a);
  sign(
    makeRedGateSign('通 灵 大 峡 谷', '靖 西    ·    雨 林 探 秘'),
    new V(-131.8, 4.43, -34),
    6.1,
    1.56,
    PI * 0.5
  );
  for (const s of [-1, 1]) {
    const foot = new V(-142, -0.62, -34 + s * 2.53);
    const top = foot.clone().setY(2.56);
    timber.stem(foot, top, 0.16, 0x7f3024);
    let prev = top;
    for (let i = 1; i <= 18; i++) {
      const t = (i * PI) / 36,
        p = new V(-142, 2.56 + 2.43 * sin(t), -34 + s * 2.53 * cos(t));
      timber.stem(prev, p, 0.19, 0x77342a);
      for (let j = 0; j < 7; j++) {
        const f = p
          .clone()
          .add(new V(rand() * 0.46 - 0.23, rand() * 0.56 - 0.28, rand() * 0.39 - 0.2));
        timber.solid(
          f,
          new V(0.18, 0.16, 0.19),
          j % 2 ? 0xd83e77 : 0x527c33,
          0.68 + rand() * 0.5,
          true
        );
      }
      prev = p;
    }
  }
  // 实体长椅和座位共用中心点。
  timber.solid(new V(-185, -10.88, -105.7), new V(3, 0.16, 0.55), 0x82532f);
  timber.solid(new V(-185, -10.48, -105.39), new V(3, 0.68, 0.12), 0x845637);
  for (const x of [-186, -184])
    timber.solid(new V(x, -11.11, -105.7), new V(0.22, 0.4, 0.44), 0x54301e);
  physics.addStaticBox([-185, -10.82, -105.7], [1.5, 0.48, 0.31]);
  ctx.registerBenchSeats('tl-pool-bench', '通灵大瀑布观瀑长椅', -185, -105.7, -10.8, 0, 3, 2, true);

  // 瀑后避雨石廊，天花板与后壁留出相机净空。
  for (let i = 0; i < 20; i++) {
    const x = -216 + i * 1.84,
      y = -4.8 + rand() * 0.9;
    timber.solid(
      new V(x, y, -157),
      new V(3.8, 1.7, 6 + rand() * 2),
      0x34474b,
      0.68 + rand() * 0.4,
      true
    );
    timber.solid(
      new V(x, -8.3, -159),
      new V(3.6, 7.1, 1.8 + rand() * 0.58),
      0x354b49,
      0.71 + rand() * 0.44,
      true
    );
    for (let j = 0; j < 9; j++) {
      const p = new V(x + rand(), -12 + rand() * 6, -157.45);
      timber.solid(
        p,
        new V(0.9 + rand(), 0.6 + rand(), 0.32 + rand() * 0.4),
        j % 3 ? 0x42585a : 0x445d3b,
        0.49 + rand() * 0.5,
        true
      );
    }
    if (i % 2 === 0) {
      timber.stem(
        new V(x, -5.15, -151.8),
        new V(x + 0.14, -6.55 - rand() * 1.3, -151.7),
        0.65,
        0x475857,
        0.05,
        7
      );
    }
  }
  physics.addStaticBox([-199, -8.3, -159], [19, 6, 2]);
  physics.addStaticBox([-199, -5.55, -155], [19, 1.04, 4.8]);

  const spots = [
    [-157, -34, 0, 1],
    [-166, -55, -1, 0],
    [-149, -78, 0, -1],
    [-163, -110, 0, -1],
  ];
  spots.forEach(([x, z, sx, sz], i) => {
    const guide = TONGLING_BOTANY_GUIDES[i];
    const p = landings[[1, 2, 4, 6][i]].p.clone();
    p.x = x + sx * 2.36;
    p.z = z + sz * 2.36;
    if (i === 0) p.y = flights[0].a.y + (flights[0].span.y * 22) / flights[0].len;
    timber.stem(p, p.clone().add(new V(0, 1.43, 0)), 0.065, 0x533824);
    const yaw = Math.atan2(-sx, -sz);
    timber.solid(
      p.clone().add(new V(0, 1.5, 0)),
      new V(1.54, 0.79, 0.12),
      0x57432d,
      1,
      false,
      new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw)
    );
    sign(
      makeBotanyPlaqueTexture(guide.title, guide.eraTag),
      p.clone().add(new V(-sx * 0.07, 1.5, -sz * 0.07)),
      1.46,
      0.73,
      yaw
    );
    ctx.registerInteractable({
      id: guide.id,
      kind: 'activity',
      label: '植物研学 · ' + guide.title,
      sublabel: i === 0 ? '试着拍下完整的桫椤树冠' : guide.eraTag,
      position: p.toArray(),
      radiusM: 4.3,
      rewardKey: 'botany:' + guide.id,
      rewardCoins: 50,
      payload: { gulongAction: 'open-botany', botanyGuide: guide },
    });
  });

  ctx.registerInteractable({
    id: 'tongling-return-shuttle',
    kind: 'activity',
    label: '乘接驳车返回通灵停车场',
    sublabel: '谷底接驳站',
    position: [-181, -11.3, -106],
    radiusM: 3.5,
    payload: { gulongAction: 'shuttle-to-tongling-gate' },
  });
  ctx.registerInteractable({
    id: 'tongling-pool-shuttle',
    kind: 'activity',
    label: '无障碍接驳 · 直达观瀑台',
    sublabel: '穿过花门可沿栈道步行下谷',
    position: [-129, 0, -34],
    radiusM: 4.6,
    payload: { gulongAction: 'shuttle-to-tongling-pool' },
  });
  const path = timber.mesh(root, '通灵·折返栈道与瀑后廊', mat);

  const acousticZones: AcousticZoneDef[] = [
    {
      id: 'tongling-grand-waterfall-zone',
      kind: 'waterfall',
      shape: 'sphere',
      center: [-202, -10, -146],
      radiusM: 17,
      falloffM: 93,
      intensity: 1.12,
    },
    {
      id: 'tongling-water-curtain-cave',
      kind: 'cave',
      shape: 'sphere',
      center: [-202, -10, -156],
      radiusM: 5,
      falloffM: 9,
      intensity: 0.83,
    },
  ];

  function onPhoto() {
    if (!forest.leaves.visible) return;
    camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    const blockers = [wall, path, forest.trees, ...boards];
    const right = new V().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new V().setFromMatrixColumn(camera.matrixWorld, 1);
    for (const { center, radius } of forest.specimens) {
      const distance = center.distanceTo(camera.position);
      if (distance > 34 || distance < radius) continue;
      const samples = [
        center,
        ...[right, up].flatMap((axis) =>
          [-1, 1].map((side) =>
            center.clone().addScaledVector(axis, radius * side * (axis === up ? 0.5 : 1))
          )
        ),
      ];
      const ndc = samples.map((p) => p.clone().project(camera));
      if (
        ndc.some((p) => abs(p.x) > 0.98 || abs(p.y) > 0.98 || abs(p.z) > 1) ||
        abs(ndc[1].x - ndc[2].x) < 0.16
      )
        continue;
      if (
        samples.some((p) => {
          const dir = p.clone().sub(camera.position);
          ray.far = dir.length() - 0.3;
          ray.set(camera.position, dir.normalize());
          return ray.intersectObjects(blockers, false).length > 0;
        })
      )
        continue;
      window.dispatchEvent(new Event('tongling-fern-found'));
      return;
    }
  }
  window.addEventListener('tongling-photo', onPhoto);
  let viewTime = 0,
    viewed = false,
    wetness = 0;
  const look = new V(),
    target = new V(-202, -7, -146);
  const wardrobe = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  function updateDamp(amount: number) {
    if (!wardrobe.size && amount > 0)
      ctx.player.root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (m.color && ['primary', 'bottom'].includes(m.userData.guanglvRole))
              wardrobe.set(m, m.color.clone());
          }
        }
      });
    for (const [m, c] of wardrobe) m.color.copy(c).multiplyScalar(1 - 0.33 * amount);
    if (!amount) wardrobe.clear();
  }
  return {
    acousticZones,
    update(dt, elapsed) {
      const [x, y, z] = ctx.getActiveActorPosition?.() ?? ctx.player.getPosition();
      const range = hypot(max(0, x + 130), max(0, z + 15));
      const close = range < (path.visible ? 83 : 72);
      path.visible = forest.trees.visible = forest.leaves.visible = falls.basin.visible = close;
      for (const board of boards)
        board.visible =
          close && board.position.distanceTo(camera.position) < (board === boards[0] ? 64 : 26);
      const waterfallRange = hypot(x + 202, z + 146);
      falls.mist.visible = waterfallRange < 104;
      falls.mist.geometry.setDrawRange(0, ctx.quality.dprMax <= 1 ? 64 : 128);
      const env = ctx.getEnvironmentSnapshot();
      if (!restoreRain && close && env.rainIntensity > 0) bindRain();
      let shade = 0;
      if (close && env.rainIntensity > 0)
        for (const c of forest.crowns) {
          if (c.y > y + 1) shade += max(0, 1 - ((c.x - x) ** 2 + (c.z - z) ** 2) / 49);
        }
      cover = THREE.MathUtils.damp(cover, min(1, shade * 0.53), 6, dt);
      const daylight = 1 - env.nightFactor * 0.69 - env.rainIntensity * 0.14;
      mat.color.setRGB(daylight, daylight, daylight + env.nightFactor * 0.11);
      falls.uniforms.clock.value = elapsed;
      falls.uniforms.light.value = daylight;
      falls.uniforms.rainbow.value =
        env.rainIntensity < 0.05 && env.sunElevationDeg > 8 && env.sunElevationDeg < 43 && z > -139
          ? max(0, 1 - abs(x + 193) / 11)
          : 0;
      if (!viewed && waterfallRange < 47 && y < -9) {
        camera.getWorldDirection(look);
        if (look.dot(target.clone().sub(camera.position).normalize()) > 0.83) {
          viewTime += dt;
          if (viewTime > 1.2) {
            viewed = true;
            window.dispatchEvent(new Event('tongling-view'));
          }
        } else viewTime = 0;
      }
      const damp = max(0, min(1, 1 - (waterfallRange - 9) / 11));
      if (damp || wetness) {
        wetness = max(damp, wetness - dt * 0.25);
        updateDamp(wetness);
      }
    },
    dispose() {
      restoreRain?.();
      window.removeEventListener('tongling-photo', onPhoto);
      updateDamp(0);
      for (const board of boards) (board.material as THREE.MeshBasicMaterial).map?.dispose();
    },
  };
}
