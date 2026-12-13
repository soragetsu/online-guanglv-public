import * as THREE from 'three';
import type { AcousticZoneDef, Vec3Tuple } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { TONGLING_BOTANY_GUIDES } from './meta';
import { growForest, V, ValleyBatch } from './tongling-forest';
import { makeFall } from './tongling-fall';
import { carveValley } from './tongling-caves';
import { trail, buildTrail, edge, ground, locate } from './tongling-route';

export interface TonglingValleyHandle {
  acousticZones: AcousticZoneDef[];
  update(dt: number, elapsed: number): void;
  dispose(): void;
  rescue(x: number, y: number, z: number): void;
}

const { PI, abs, cos, sin, hypot, min, max } = Math;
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

function makeBotanyPlaqueTexture(
  title: string,
  tag: string,
  footer = '林下观察 · 靠近阅读图鉴'
): THREE.CanvasTexture {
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
    ctx.fillText(tag === '返程接驳' ? '靠近乘车 · 返回地面' : footer, 256, 206);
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
      // 树叶投下细碎光斑，岩壁按局部朝向压暗；洞内只保留天窗与暖色路灯。
      vec3 n=normalize(cross(dFdx(p),dFdy(p)));
      float sun=clamp(dot(n,normalize(vec3(.45,.83,.26))),0.,1.);
      float shaft=band(p.xz*.118+p.y*vec2(.044,.027));
      float beam=smoothstep(.49,.76,shaft*.78+.22*shadow);
      float low=1.-smoothstep(-10.,45.,p.y);
      float rainForest=smoothstep(-150.,-110.,p.z)*smoothstep(-310.,-275.,p.x);
      float cavern=1.-smoothstep(-181.,-169.,p.z);
      float windowLight=max(1.-smoothstep(1.,10.,abs(p.x+298.)),1.-smoothstep(1.,11.,abs(p.x+225.)));
      float stair=(1.-smoothstep(28.,39.,abs(p.x+321.)))*(1.-smoothstep(20.,32.,abs(p.z+64.)));
      float skylight=1.-smoothstep(.5,7.,abs(p.x+321.+p.y*.14));
      float room=mix(1.,.45+1.4*windowLight,cavern*low)*mix(1.,.42+1.3*skylight,stair*low);
      float dapple=mix(.82, .54+.96*spot+.37*beam, rainForest);
      diffuseColor.rgb*=(.54+.44*sun+.25*beam+.12*shadow)*dapple*room;
      // 立柱灯罩使用专用顶点色，夜间沿通行面补一条低亮度暖色引导。
      vec3 tint=base/max(diffuse,vec3(.001));
      float dusk=1.-smoothstep(.2,.84,diffuse.r);
      if(tint.r>.04 && tint.r>tint.g*1.15 && n.y>.55){
        diffuseColor.rgb+=vec3(.125,.072,.034)*dusk*(.48+.52*shaft);
      }
      if(tint.b>1.2 && tint.r>1.2) diffuseColor.rgb=vec3(1.5,.76,.24);
      if(base.r>base.g*1.08&&base.r<.6)diffuseColor.rgb*=.74+.51*band(p.xz*vec2(2.,13.));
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
      float farMist=smoothstep(7.,120.,distance(cameraPosition,p))*.37;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.215,.208)*diffuse,farMist*low);
    `
      );
  };
  const { wall, shafts, barrier, faces } = carveValley(root, mat, rand);
  physics.addTerrain(new Float32Array(barrier), new Uint32Array(faces));
  barrier.length = faces.length = 0;
  const plants: number[][] = [],
    trees: number[][] = [],
    margins: number[][] = [];
  for (let i = 1; i < trail.length - 1; i++) {
    const zone = trail[i + 1].zone;
    if (![1, 2, 4, 5, 7, 8].includes(zone)) continue;
    for (const side of [-1, 1]) {
      const at = (t: number, w: number) => edge(i, t, side * w);
      const a = at(0.08, 2.24),
        b = at(0.94, 2.24);
      if ((zone >= 7 && a.z < -145) || i === 22) continue;
      margins.push([a.x, a.z, b.x, b.z]);
      const p = at(0.27, 2.97),
        q = at(0.72, 4.1);
      if (locate(p.x, p.z).dist > 4.6 && p.x < -139 && p.z > -145) plants.push([p.x, p.z]);
      if (locate(q.x, q.z).dist > 5 && q.x < -139 && q.z > -144) trees.push([q.x, q.z]);
    }
  }
  // 同一棵树及其附着物放在同一批次，拍照时只检测当前可见的标本。
  const buckets = new Map<string, { plants: number[][]; trees: number[][]; margins: number[][] }>();
  for (const [kind, items] of Object.entries({ plants, trees, margins }) as [
    'plants' | 'trees' | 'margins',
    number[][],
  ][]) {
    for (const item of items) {
      const key = Math.floor(item[0] / 64) + '/' + Math.floor(item[1] / 64);
      if (!buckets.has(key)) buckets.set(key, { plants: [], trees: [], margins: [] });
      buckets.get(key)![kind].push(item);
    }
  }
  const groves = Array.from(buckets.values(), (b) => {
    const grove = growForest(root, mat, rand, ground, b.plants, b.trees, b.margins);
    const sphere = new THREE.Sphere();
    for (const m of [grove.trees, grove.leaves]) {
      if (!m.geometry.getAttribute('position').count) {
        root.remove(m);
        m.geometry.dispose();
        continue;
      }
      m.geometry.computeBoundingSphere();
      sphere.union(m.geometry.boundingSphere!);
    }
    return { ...grove, sphere };
  });
  const paths = buildTrail(ctx, root, mat, rand);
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
      drops.count = Math.round(count * (1 - cover));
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
  rail(new V(-129.86, 0, -112), new V(-129.86, 0, -36.5));
  rail(new V(-129.86, 0, -31.5), new V(-129.86, 0, 24));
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
  // 古石垒顺坡退台，留出净宽，门内只从缝隙看见下一折。
  const masonry = new ValleyBatch();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const a = edge(4, i / 18, side * 1.76),
        b = edge(4, (i + 1) / 18, side * 1.76);
      const axis = b.clone().sub(a);
      const q = new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.atan2(axis.x, axis.z));
      const height = 3 + Math.floor((1 + cos(i * 0.4 + side)) * 2.1);
      for (let k = 0; k < height; k++) {
        const mid = a.clone().lerp(b, k % 2 ? 0.64 : 0.48);
        mid.y += k * 0.33 - 0.4;
        masonry.solid(
          mid,
          new V(0.85 - 0.05 * k, 0.35, axis.length() * 0.98),
          k % 2 ? 0x717665 : 0x7d8069,
          0.84 + 0.1 * cos(i + k),
          false,
          q
        );
      }
      if (i % 2 === 1)
        masonry.solid(
          a.clone().add(new V(0, height * 0.33 - 0.52, 0)),
          new V(0.55, 0.24, 0.92),
          0x599043,
          0.76,
          true
        );
    }
  }
  const rampart = masonry.mesh(root, '通灵·古石垒', mat);
  const seat = new V(-210, -77.55, -151.9);
  timber.solid(seat, new V(3, 0.18, 0.55), 0x906239);
  timber.solid(seat.clone().add(new V(0, 0.46, 0.3)), new V(3, 0.76, 0.13), 0x83532f);
  for (const x of [-211, -209])
    timber.solid(new V(x, -77.8, -151.9), new V(0.24, 0.48, 0.45), 0x584133);
  physics.addStaticBox([-210, -77.5, -151.9], [1.5, 0.52, 0.31]);
  for (const [i, offset] of [-0.84, 0.84].entries()) {
    ctx.registerSeat({
      id: `tl-pool-bench-${i}`,
      label: '通灵大瀑布观瀑长椅',
      x: seat.x + offset,
      z: seat.z,
      seatTopY: seat.y + 0.09,
      platformY: -78,
      facingYaw: 0,
      hasBackrest: true,
    });
  }
  const spots = [15, 17, 4, 21];
  spots.forEach((idx, i) => {
    const guide = TONGLING_BOTANY_GUIDES[i];
    const p = edge(idx, 0.45, 0.94);
    const n = p
      .clone()
      .sub(edge(idx, 0.45, 0))
      .normalize();
    const sx = n.x,
      sz = n.z;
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
    sublabel: '继续沿溪前行可进入水帘洞',
    position: [-210, -78, -155],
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
  // 小路牌沿步行方向设置，避免低头看地图错过转角。
  for (const [idx, title, tag] of [
    [8, '天隙折梯', '入谷 254 m'],
    [22, '听瀑吊桥', '巨瀑前方'],
    [30, '鸳鸯潭', '沿溪走近瀑布'],
    [37, '水帘洞', '穿帘后可沿暗河返回'],
    [44, '盘龙洞 · 九叠瀑', '前往返程岩厅'],
  ] as const) {
    // 桥面有垂直吊索，把牌设在上桥前。其余牌也从内侧斜向来客。
    const span = idx === 22 ? idx - 1 : idx;
    const t = idx === 22 ? 0.72 : 0.25;
    const back = trail[span].p.clone().sub(trail[span + 1].p).setY(0).normalize();
    const inward = new V(back.z, 0, -back.x);
    const front = back.clone().addScaledVector(inward, 0.85).normalize();
    const yaw = Math.atan2(front.x, front.z);
    const foot = edge(span, t, 1).addScaledVector(inward, 0.69);
    const centre = foot.clone().add(new V(0, 1.64, 0));
    timber.stem(foot, centre.clone().add(new V(0, -0.4, 0)), 0.07, 0x513b2b);
    timber.solid(
      centre,
      new V(1.61, 0.84, 0.1),
      0x513b2b,
      1,
      false,
      new THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw)
    );
    sign(
      makeBotanyPlaqueTexture(title, tag, '通灵大峡谷  ·  徒步导览'),
      centre.clone().addScaledVector(front, 0.06),
      1.55,
      0.78,
      yaw
    );
  }
  const path = timber.mesh(root, '通灵·折返栈道与瀑后廊', mat);

  for (const [i, action, label] of [
    [56, 'tongling-gate', '返回通灵红门'],
    [55, 'car', '接驳取回原车'],
  ] as const) {
    const p = trail[i].p;
    ctx.registerInteractable({
      id: 'tl-exit-' + action,
      kind: 'activity',
      label,
      sublabel: '暗河出口 · 返程岩厅',
      position: p.toArray(),
      radiusM: 4.6,
      payload: { gulongAction: 'shuttle-to-' + action },
    });
    sign(
      makeBotanyPlaqueTexture(label, '返程接驳'),
      p.clone().add(new V(1.8, 2, 0)),
      2.9,
      1.45,
      -Math.PI * 0.68
    );
  }
  const acousticZones: AcousticZoneDef[] = [
    ...[10, 12, 14, 43, 46, 49, 51, 53].map((i) => ({
      id: 'tl-cave-' + i,
      kind: 'cave' as const,
      shape: 'sphere' as const,
      center: trail[i].p.toArray(),
      radiusM: 12,
      falloffM: 21,
    })),
    {
      id: 'tl-creek',
      kind: 'river',
      shape: 'sphere',
      center: [-200, -75, -99],
      radiusM: 16,
      falloffM: 62,
    },
    {
      id: 'tl-listen',
      kind: 'waterfall',
      shape: 'sphere',
      center: [-223, -77, -150],
      radiusM: 27,
      falloffM: 57,
      intensity: 0.32,
    },
    {
      id: 'tl-stream',
      kind: 'waterfall',
      shape: 'sphere',
      center: [-313, -82, -142],
      radiusM: 24,
      falloffM: 98,
      intensity: 0.54,
    },
    {
      id: 'tl-nine',
      kind: 'waterfall',
      shape: 'sphere',
      center: [-389, -85, -193],
      radiusM: 8,
      falloffM: 31,
      intensity: 0.78,
    },
    {
      id: 'tongling-grand-waterfall-zone',
      kind: 'waterfall',
      shape: 'sphere',
      center: [-459, -86, -155],
      radiusM: 17,
      falloffM: 169,
      intensity: 1.12,
    },
    {
      id: 'tongling-water-curtain-cave',
      kind: 'cave',
      shape: 'sphere',
      center: [-470, -85, -158],
      radiusM: 5,
      falloffM: 9,
      intensity: 0.83,
    },
  ];

  function onPhoto() {
    if (!root.visible) return;
    camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    const blockers = [
      wall,
      path,
      ...paths,
      ...groves.filter((g) => g.trees.visible).map((g) => g.trees),
      ...boards,
    ];
    const right = new V().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new V().setFromMatrixColumn(camera.matrixWorld, 1);
    for (const { center, radius } of groves.flatMap((g) => (g.leaves.visible ? g.specimens : []))) {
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
  const zones = acousticZones.map((zone) => ({
    zone,
    base: zone.intensity ?? 1,
  }));
  let inOverlook = false;
  let inWindow = false;
  let viewTime = 0,
    viewed = false,
    wetness = 0;
  const look = new V(),
    target = new V(-459, -73, -155);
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
    rescue(x, y, z) {
      const r = locate(x, z);
      if (y < r.y - 4 || r.dist > 8) {
        const p = trail[r.i].p;
        if (ctx.vehicle.isDriving) {
          // 保留驾驶状态，沿当前路段中心线摆正，避开急弯接缝。
          const next = trail[r.i + 1].p;
          const safe = p.clone().lerp(next, THREE.MathUtils.clamp(r.t, 0.2, 0.8));
          let yaw = Math.atan2(p.x - next.x, p.z - next.z);
          if (cos(ctx.vehicle.getYaw() - yaw) < 0) yaw += PI;
          ctx.vehicle.teleport([safe.x, safe.y + 0.25, safe.z], yaw);
        } else {
          ctx.teleportPlayerOnFoot([p.x, p.y + 0.2, p.z], 0);
        }
      }
    },
    update(dt, elapsed) {
      const [x, y, z] = ctx.getActiveActorPosition?.() ?? ctx.player.getPosition();
      const range = hypot(max(0, x + 130), max(0, z + 15, -z - 207));
      const close = range < (root.visible ? 83 : 72);
      // 不跨层串音。引擎距离按水平面算，谷内补上竖向与岩屏遮挡。
      for (const { zone, base } of zones) {
        const level = THREE.MathUtils.smoothstep(abs(y - zone.center[1]), 9, 28);
        const muffled = zone.id === 'tongling-grand-waterfall-zone' && z < -174 && x > -427;
        zone.intensity = base * (1 - level) * (muffled ? 0.21 : 1);
      }
      // 石窗正中向东看，人物转动视角时不再接管。
      const onDeck = hypot(x + 210, z + 155) < 5.5 && abs(y + 78) < 2;
      if (onDeck && !inOverlook && !ctx.getInputState().throttle && !ctx.getInputState().brake) {
        const orbit = ctx.getCameraState();
        if (!orbit.isActiveLook && cos(orbit.yaw - PI * 0.5) > 0.94) ctx.alignCameraTo(1.39, -0.25);
      }
      inOverlook = onDeck && !ctx.getInputState().throttle && !ctx.getInputState().brake;
      const windowSpot = hypot(x + 470, z + 158) < 2.6 && abs(y + 85.77) < 1.6;
      if (windowSpot && !inWindow) {
        const orbit = ctx.getCameraState();
        if (
          !orbit.isActiveLook &&
          Math.abs(cos(orbit.yaw)) > 0.72 &&
          !ctx.getInputState().throttle &&
          !ctx.getInputState().brake
        )
          ctx.alignCameraTo(-PI * 0.5, 0.02);
      }
      inWindow = windowSpot && !ctx.getInputState().throttle && !ctx.getInputState().brake;
      root.visible = close;
      if (!close) {
        cover = 0;
        if (!wetness) return;
      }
      path.visible = close;
      rampart.visible = close && hypot(camera.position.x + 234, camera.position.z + 24) < 100;
      for (const g of groves) {
        const distance = g.sphere.distanceToPoint(camera.position);
        g.trees.visible = !!g.trees.parent && distance < (g.trees.visible ? 136 : 125);
        g.leaves.visible = !!g.leaves.parent && distance < (g.leaves.visible ? 88 : 79);
      }
      for (const m of paths) {
        const g = m.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        m.visible = g.boundingSphere!.distanceToPoint(camera.position) < 155;
      }
      for (const board of boards)
        board.visible =
          close && board.position.distanceTo(camera.position) < (board === boards[0] ? 64 : 26);
      const waterfallRange = hypot(x + 459, z + 155);
      falls.mist.visible = waterfallRange < 104;
      falls.mist.geometry.setDrawRange(0, ctx.quality.dprMax <= 1 ? 92 : 260);
      const env = ctx.getEnvironmentSnapshot();
      if (!restoreRain && close && env.rainIntensity > 0) bindRain();
      let shade = 0;
      if (close && env.rainIntensity > 0)
        for (const grove of groves)
          if (grove.trees.visible)
            for (const c of grove.crowns) {
              if (c.y > y + 1) shade += max(0, 1 - ((c.x - x) ** 2 + (c.z - z) ** 2) / 49);
            }
      const cave =
        close &&
        y < -14 &&
        ((z < -172 && x < -165) || (x < -295 && z > -90 && z < -43) || (x < -465 && z < -140));
      cover = THREE.MathUtils.damp(cover, cave ? 1 : min(1, shade * 0.53), 6, dt);
      const daylight = 1 - env.nightFactor * 0.55 - env.rainIntensity * 0.1;
      mat.color.setRGB(daylight, daylight, daylight + env.nightFactor * 0.11);
      falls.uniforms.clock.value = elapsed;
      falls.uniforms.rain.value = env.rainIntensity;
      falls.uniforms.light.value = daylight;
      shafts.material.uniforms.day.value = (1 - env.nightFactor) * (1 - env.rainIntensity);
      // 复用环境周期的东升西落轨迹，在雾滴着色器中计算反太阳夹角。
      const solar = ((env.timeHours - 6) * PI) / 12;
      falls.uniforms.sun.value
        .set(cos(solar), 0.88 * sin(solar), (115 + 28 * cos(solar * 0.5)) / 260)
        .normalize();
      falls.uniforms.rainbow.value =
        env.rainIntensity < 0.05 && env.sunElevationDeg > 8 && env.sunElevationDeg < 43 && x > -445
          ? max(0, 1 - abs(z + 130) / 21)
          : 0;
      const inViewZone = z < -116 && z > -180 && x < -190 && y < -76 && (z < -143 || x < -270);
      if (!inViewZone) viewTime = 0;
      if (!viewed && inViewZone) {
        camera.getWorldDirection(look);
        if (
          look.dot(target.clone().sub(camera.position).normalize()) > 0.83 &&
          !new THREE.Raycaster(
            camera.position,
            target.clone().sub(camera.position).normalize(),
            0.1,
            camera.position.distanceTo(target) - 1
          ).intersectObject(wall, false).length
        ) {
          viewTime += dt;
          if (viewTime > 1.2) {
            viewed = true;
            window.dispatchEvent(new Event('tongling-view'));
          }
        } else viewTime = 0;
      }
      const damp = max(0, min(1, 1 - (waterfallRange - 12) / 22));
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
