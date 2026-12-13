import * as THREE from 'three';
import type { AnimatedCrowdNpc } from './npc-crowd';
import type { AiCruiserAgent } from './ai-traffic';

// 摊位中点与骑楼柱网对齐，通行线位于柱外，进出时垂直穿过开间。
const stalls = [
  { id: 'laoyoufen', x: 139.5, z: 8, side: 1, start: 6, end: 24, call: '老友粉好了，趁热吃！' },
  { id: 'liubao-tea', x: 139.5, z: -32, side: 1, start: 7, end: 22, call: '六堡茶，慢慢品。' },
  { id: 'suanye', x: 172.5, z: 0, side: -1, start: 9, end: 24, call: '酸嘢拌好了，拿稳咯！' },
];
export const serving = (i: number, hour: number) => hour >= stalls[i].start && hour < stalls[i].end;
type Stage = '沿街' | '排队' | '等餐' | '取餐' | '落座' | '用餐' | '起身' | '离店' | '避雨' | '返程' | '候行' | '过街';
type Actor = ReturnType<typeof makeActor>;

function say(n: AnimatedCrowdNpc, text: string) {
  n.activeText = text;
  n.bubbleTimer = 2.6;
  n.bubbleCooldown = 12;
}

function makeActor(n: AnimatedCrowdNpc, i: number) {
  const joints: { bone: THREE.Object3D; rest: THREE.Quaternion; angle: number }[] = [];
  n.root.traverse(b => {
    const key = b.name.replace(/[._]/g, '');
    const angle = /^UpperLeg[LR]$/.test(key) ? 1.45 : /^LowerLeg[LR]$/.test(key) ? -1.45 :
      /^UpperArm[LR]$/.test(key) ? .55 : /^LowerArm[LR]$/.test(key) ? .88 : 0;
    if (angle) joints.push({bone:b,rest:b.quaternion.clone(),angle});
  });
  return { n, i, joints, stage: '沿街' as Stage, time: 0, seated: 0, moving: !!n.walk,
    lane: i === 2 ? 167 : n.spec.id.endsWith('1') ? 144 : 145.3, direction: 1, trading: false, shelterZ: 0 };
}

function enter(a: Actor, stage: Stage, text?: string) {
  a.stage = stage;
  a.time = 0;
  if (text) say(a.n, text);
}

function move(a: Actor, x: number, z: number, dt: number, yaw: number, speed = 1.62) {
  const n = a.n, p = n.root.position;
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
  const moving = d > .025;
  if (a.moving !== moving) {
    a.moving = moving;
    (moving ? n.idle : n.walk)?.fadeOut(.18);
    (moving ? n.walk : n.idle)?.reset().fadeIn(.18).play();
  }
  if (moving) {
    const t = Math.min(1, speed * dt / d);
    p.x += dx * t;
    p.z += dz * t;
  }
  const turn = (moving ? Math.atan2(-dx, -dz) : yaw) - n.root.rotation.y;
  n.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 10);
  return !moving;
}

// 每帧从动画混合后的姿势出发，绕角色横轴屈髋屈膝，避免关节旋转逐帧累加。
const axis = new THREE.Vector3(), q = new THREE.Quaternion(), rot = new THREE.Quaternion();
function pose(a: Actor, dt: number, reach: number) {
  const sit = a.stage === '用餐';
  a.seated = THREE.MathUtils.clamp(a.seated + (sit ? 1 : -1) * dt * 2, 0, 1);
  const blend = THREE.MathUtils.smoothstep(a.seated, 0, 1);
  const root = a.n.root;
  root.position.y = a.n.baseY - .35 * blend;
  for (const j of a.joints) {
    const weight = j.bone.name.includes('Leg') ? blend : reach;
    if (!weight) continue;
    axis.set(1,0,0).applyQuaternion(root.quaternion);
    j.bone.parent!.getWorldQuaternion(q);
    axis.applyQuaternion(q.invert());
    j.bone.quaternion.premultiply(rot.setFromAxisAngle(axis, j.angle * weight));
  }
}

// 小吊牌与餐具共用原场景光照。只在营业状态变化时重画文字。
function shopProps(scene: THREE.Scene, i: number) {
  const s = stalls[i];
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(.85,.37),new THREE.MeshBasicMaterial({map}));
  sign.position.set(s.x+.79*s.side,2.18,s.z);
  sign.rotation.y = s.side*Math.PI/2;
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(.155,.082,.13,12),
    new THREE.MeshStandardMaterial({color:[0xffe7ba,0x659b91,0xffac60][i]}));
  scene.add(sign,bowl);
  let previous: boolean | undefined;
  return {
    update(open: boolean, a?: Actor) {
      if (open !== previous) {
        previous = open;
        ctx.fillStyle = open ? '#20554a' : '#493835';
        ctx.fillRect(0,0,256,112);
        ctx.strokeStyle = ctx.fillStyle = '#ffe4a3';
        ctx.lineWidth = 4;
        ctx.strokeRect(6,6,244,100);
        ctx.font='bold 54px sans-serif';
        ctx.textAlign='center';
        ctx.fillText(open ? '营业中' : '已收摊',128,76);
        map.needsUpdate = true;
      }

      bowl.visible = !!a && a.n.root.visible && ['取餐','落座','用餐'].includes(a.stage);
      if (a && bowl.visible) {
        const p = a.n.root.position;
        const t = a.stage==='取餐' ? THREE.MathUtils.smoothstep(a.time,0,1.4) : 1;
        bowl.position.set(THREE.MathUtils.lerp(s.x+.4*s.side,p.x-.48*s.side,t),1.27-.15*a.seated,p.z);
      }
    },
    dispose() {
      for (const o of [sign,bowl]) {
        o.removeFromParent();
        o.geometry.dispose();
        o.material.dispose();
      }
      map.dispose();
    },
    sign,
  };
}

export function marketLife(npcs: AnimatedCrowdNpc[], scene: THREE.Scene) {
  const props = stalls.map((_,i)=>shopProps(scene,i));
  const actors = new Map<AnimatedCrowdNpc, Actor>();
  const owners: (Actor | undefined)[] = [];
  const vendors = stalls.map(s => npcs.find(n => n.spec.id === 'npc-qilou-' + s.id.replace('liubao-tea','tea') + '-vendor'));
  for (const n of npcs) {
    if (n.spec.district !== 'qilou') continue;
    const i = vendors.includes(n) ? vendors.indexOf(n) : n.spec.id.endsWith('east') ? 2 : 0;
    actors.set(n, makeActor(n, i));
  }
  let rain = false;
  let previousZ: number | undefined;
  let approachSpeed = 0;
  function update(dt: number, hour: number, intensity: number, player: number[], cars: AiCruiserAgent[]) {
    // 只预测沿街方向，传送跳点不计为车辆速度。
    const dz = player[2] - (previousZ ?? player[2]);
    previousZ = player[2];
    if (Math.abs(dz)>3) approachSpeed = 0;
    else if (dt>0) approachSpeed += (dz/dt-approachSpeed)*Math.min(1,dt*10);
    for (const [i,prop] of props.entries()) {
      const s = stalls[i];
      prop.sign.visible = Math.hypot(player[0]-s.x,player[2]-s.z)<36;
      prop.update(serving(i,hour),owners[i]);
    }
    rain = intensity > (rain ? .08 : .22);
    for (const a of actors.values()) {
      const { n, i } = a, s = stalls[i], p = n.root.position;
      a.time += dt;
      const open = serving(i, hour);
      const yaw = s.side * Math.PI / 2;
      n.bubbleCooldown = 10;
      if (vendors[i] === n) {
        a.trading = open;
        n.root.visible &&= open;
        const order = owners[i];
        const busy = order?.stage === '等餐';
        const near = Math.hypot(player[0]-p.x, player[2]-p.z) < 6;
        const target = busy ? -yaw * .88 : near ? Math.atan2(p.x-player[0],p.z-player[2]) : -yaw;
        const turn = target - n.root.rotation.y;
        n.root.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn)) * Math.min(1,dt*6);
        if (open && near && !busy && a.time > 12) {
          say(n, hour >= 18 ? '夜市开摊啦，来尝尝！' : n.spec.phrases[0]);
          a.time = 0;
        }
        if (!open) n.activeText = null;
        if (n.root.visible) pose(a,dt,busy ? .58+.24*Math.sin(a.time*6) : order?.stage === '取餐' ? .9 : 0);
        continue;
      }
      if (n.spec.id.endsWith('crossing')) {
        // 上路前给接驳车留足距离。途中遇到来车时让行，避免在车道中折返。
        const side = a.direction;
        const laneGap = side*(player[0]-p.x);
        const roadUser = Math.abs(player[0]-156)<9;
        const eta = (12-player[2])/approachSpeed;
        const approaching = roadUser && (Math.abs(player[2]-12)<9 ||
          (eta>0 && eta<Math.max(0,laneGap)/2.05+2));
        if (a.stage !== '过街') {
          const blocked = approaching ||
            cars.some(c=>Math.abs(c.x-156)<9 && Math.abs(c.z-12)<8);
          if (rain) {
            if (a.stage !== '避雨') enter(a,'避雨','先到廊下避避雨。');
            if (Math.abs(p.z-16)>.05) move(a,p.x,16,dt,0);
            else move(a,156-side*15,16,dt,0);
          } else if (Math.abs(p.x-156)>11.1) move(a,156-side*11,16,dt,0);
          else if (move(a,156-side*11,12,dt,-side*Math.PI/2)) {
            if (a.stage!=='候行') enter(a,'候行');
            if (!blocked && a.time>3) enter(a,'过街');
          }
        } else if (approaching && laneGap>2.7 && laneGap<5.5) {
          move(a,p.x,12,dt,-side*Math.PI/2);
        } else if (move(a,156+side*11,12,dt,0,approaching && laneGap<=2.7 ? 3.7 : 2.05)) {
          a.direction *= -1;
          enter(a,'候行');
        }
        p.y = Math.abs(p.x-156)<8 ? .11 : n.baseY;
        continue;
      }
      const seatX = s.x + s.side * 1.38, seatZ = s.z + s.side * .78;
      const occupied = Math.hypot(player[0]-seatX, player[2]-seatZ)<.92;
      const walk = (x: number,z: number) => move(a,x,z,dt,yaw,rain ? 2.1 : 1.55);
      // 只从开间中央进入，先沿柱外步道找到就近檐口。
      if (rain && (a.stage==='沿街' || a.stage==='返程')) {
        a.shelterZ = Math.round(p.z/8)*8 + (a.lane===144 ? 2.7 : -2.6);
        enter(a,'避雨','先避一阵雨。');
      }
      if (!open && a.stage==='等餐') enter(a,'离店','明早再来吧。');
      if (a.stage==='沿街') {
        if (walk(a.lane,s.z)) enter(a,'排队');
      } else if (a.stage==='排队') {
        const front = !owners[i] || owners[i]===a;
        if (front && open) owners[i]=a;
        if (!open || (rain && !front)) {
          if (owners[i]===a) owners[i]=undefined;
          a.shelterZ = s.z + (a.lane===144 ? 2.7 : -2.6);
          enter(a,'避雨',rain ? '檐下等雨停。' : '明早再来吧。');
        } else if (walk(front ? seatX+.5*s.side : a.lane,s.z) && front) {
          enter(a,'等餐',n.spec.phrases[0]);
        }
      } else if (a.stage==='等餐') {
        if (a.time>3) {
          enter(a,'取餐');
          const vendor=vendors[i];
          if (vendor && open) say(vendor,s.call);
        }
      } else if (a.stage==='取餐') {
        if (a.time>1.5) enter(a,occupied ? '离店' : '落座');
      } else if (a.stage==='落座') {
        if (occupied) enter(a,'离店');
        else if (walk(seatX,seatZ)) enter(a,'用餐');
      } else if (a.stage==='用餐') {
        move(a,seatX,seatZ,dt,yaw);
        if (occupied || a.time>6) enter(a,'起身');
      } else if (a.stage==='起身') {
        if (a.time>.55) enter(a,'离店');
      } else if (a.stage==='离店') {
        if (walk(a.lane,s.z+1.6)) {
          if (owners[i]===a) owners[i]=undefined;
          a.shelterZ = s.z + (a.lane===144 ? 2.7 : -2.6);
          enter(a,rain ? '避雨' : '返程',rain ? '等雨小点再走。' : undefined);
        }
      } else if (a.stage==='避雨') {
        const z = a.shelterZ;
        if (Math.abs(p.z-z)>.04) walk(p.x,z);
        else if (walk(seatX,z) && !rain && (open || a.time>6)) enter(a,'返程');
      } else if (a.stage==='返程') {
        if (Math.abs(p.x-a.lane)>.03) walk(a.lane,p.z);
        else if (Math.abs(p.z-s.z)>17) enter(a,'沿街');
        else if (walk(a.lane,s.z+(i===2 ? 15 : i===0 ? -9 : 9))) {
          if (i!==2) a.i=1-i;
          enter(a,'沿街');
        }
      }
      if (n.root.visible || a.seated || a.stage==='用餐') pose(a,dt,a.stage==='取餐' ? Math.min(1,a.time*2) : a.stage==='落座' ? .9 :
        a.stage==='用餐' ? .7+.24*Math.sin(4*a.time) : 0);
    }
  }
  return {actors,update,dispose:()=>props.forEach(p=>p.dispose())};
}
