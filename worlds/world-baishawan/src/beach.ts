import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import { buildBeachLife } from './beach-life';
import { Shapes } from './geometry';
import { SEA, shoreX } from './layout';
import { submerge, type Surf } from './surf';
import type { Ground } from './terrain';

function coconut(lean = 0) {
  const tree = new Shapes();
  for (let k = 0; k < 12; k++) {
    const u = (k + .5) / 12;
    const slope = 2 * lean * u / 6.96;
    const trunk = new THREE.CylinderGeometry(.21 - k * .007, .24 - k * .007, .61 * Math.hypot(1, slope), 8);
    tree.solid(trunk.rotateZ(-Math.atan(slope)), [lean * u * u, u * 6.96, 0], k % 2 ? 0x916044 : 0xad7651);
  }
  for (let i = 0; i < 15; i++) {
    const angle = i * 2.4;
    const length = 3.7 + .6 * Math.sin(i);
    const drop = i % 4;
    const point = (u: number, v: number): Vec3Tuple => [
      lean + Math.cos(angle) * length * u - Math.sin(angle) * v,
      6.9 + (4.8 - drop * .74) * u - 4.15 * u * u - .45 * Math.abs(v),
      Math.sin(angle) * length * u + Math.cos(angle) * v,
    ];
    const color = [0x9cc844, 0x6ba62d, 0x388948, 0x287452][drop];
    for (let k = 0; k < 10; k++) {
      const u = k * .1;
      const width = .58 * Math.sin(Math.PI * (u + .05));
      for (const side of [-1, 1]) {
        tree.quad(point(u, 0), point(u + .104, 0), point(u + .19, side * width),
          point(u + .11, side * width), color);
      }
    }
  }
  for (let i = 0; i < 5; i++) tree.mound([lean + .26 * Math.cos(i * 2), 6.69, .26 * Math.sin(i * 2)], [.17,.23,.17], 0x81962b);
  return tree;
}

function cabana() {
  const hut = new Shapes();
  hut.box([0,.23,0], [3.6,.4,3.6], 0xb48758);
  hut.box([0,.53,0], [3.45,.25,3.4], 0xfff8e8);
  hut.box([0,2.85,0], [3.9,.29,3.9], 0xfff9e8);
  for (const side of [-1,1]) {
    hut.box([-1.24,.86,side * .72], [.6,.43,1.17], 0x4dc0c0);
    for (const end of [-1,1]) {
      const x = end * 1.64, z = side * 1.64;
      hut.column([x,1.5,z], .072,.072,3,0xad7440);
      hut.column([x,2.05,z], .38,.095,1.42,0xfff9e8);
      hut.column([x,.86,z], .1,.28,.96,0xfff9e8);
      hut.column([x,1.34,z], .11,.11,.09,0xcca26c);
    }
  }
  return hut;
}

function sunshade() {
  const set = new Shapes();
  set.column([0,1.24,0],.044,.06,2.55,0xa06f48);
  for (let i = 0; i < 16; i++) {
    const rim = (k: number): Vec3Tuple => [1.85 * Math.cos(k * Math.PI / 8),2,1.85 * Math.sin(k * Math.PI / 8)];
    const shade = i % 2 ? 0xfffaf1 : 0x7ecdc5;
    set.triangle([0,2.56,0],rim(i),rim(i+1),shade);
    set.triangle(rim(i),rim(i+1),[rim(i+.5)[0],1.84,rim(i+.5)[2]],shade);
  }
  for (const z of [-.76,.76]) {
    set.box([.5,.27,z],[1.97,.14,.78],0xbe8356);
    set.box([.55,.38,z],[1.84,.13,.7],0xfff5d9);
    set.solid(new THREE.BoxGeometry(.77,.16,.71).rotateZ(-.66),[-.31,.61,z],0xfff8ed);
    for (const x of [-.21,1.22]) set.box([x,.11,z],[.1,.32,.68],0x99562d);
  }
  return set;
}

export function buildBeach(ctx: WorldRuntimeContext, ground: Ground, surf: Surf) {
  const batches: THREE.InstancedMesh[] = [];
  const stamp = new THREE.Object3D();
  function repeat(shape: Shapes, name: string, count: number, submerged = false) {
    const source = shape.mount(ctx, name);
    ctx.scene.remove(source);
    const mesh = new THREE.InstancedMesh(source.geometry, source.material, count);
    mesh.name = name;
    mesh.castShadow = !submerged;
    mesh.receiveShadow = true;
    if (submerged) submerge(mesh, surf);
    ctx.scene.add(mesh);
    batches.push(mesh);
    return mesh;
  }
  function place(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, yaw: number, size = 1) {
    stamp.position.set(x,y,z);
    stamp.rotation.set(0,yaw,0);
    stamp.scale.setScalar(size);
    stamp.updateMatrix();
    mesh.setMatrixAt(index,stamp.matrix);
  }
  const trees = repeat(coconut(), '白沙湾·主滩椰林', 168);
  const huts = repeat(cabana(), '白沙湾·白纱亭', 10);
  const umbrellas = repeat(sunshade(), '白沙湾·薄荷伞', 36);
  const garden = new Shapes();
  for (let i = 0; i < 84; i++) {
    const z = -32 - i * 4.56 + Math.sin(i * 8) * 1.6;
    const x = shoreX(z) - (i % 3 ? 32 : 21) + 1.3 * Math.cos(i * 18);
    const y = ground(x,z);
    place(trees,i,x,y-.17,z,i*7,1+.28*Math.sin(i*2.45));
    ctx.physics.addStaticCylinder([x,y+2,z],2,.2);
    if (i % 3) {
      for (let j = 0; j < 6; j++) {
        const px = x - 1.6 + 2*Math.sin(j*4), pz = z + j - 3;
        garden.mound([px,ground(px,pz)+.28,pz],[1.7,.8+.42*Math.sin(j+i),1.4], [0x489746,0x7bb447,0x327e48][j%3],j);
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const z = 360 + i * 5.4;
    const x = -56 + 1.6 * Math.sin(i);
    const y = ground(x,z);
    place(trees,84+i,x,y-.17,z,i*4,1.22+.18*Math.cos(i));
    ctx.physics.addStaticCylinder([x,y+2,z],2,.2);
    garden.mound([x,y+.35,z],[2.4,1.3,2.9],i%2?0x57963f:0x6cb44a,i);
  }
  // 椰林按组留出通海窗口，避开横向木栈道和沙洲入口。
  for (const [group, start] of [520, 480, 450, 420, 390, 370, 350, 330, 310, 290, 270, 500].entries()) {
    for (let j = 0; j < 4; j++) {
      const z = start - j * 5.3;
      const x = shoreX(z) - 19 + 1.6 * Math.sin(group + j * 4);
      const y = ground(x,z);
      place(trees,96 + group * 4 + j,x,y-.18,z,j * 2,1 + .24 * Math.sin(group + j));
      ctx.physics.addStaticCylinder([x,y+2,z],2,.2);
      for (const side of [-1,1]) {
        garden.mound([x+side,y+.16,z+.8],[1.6,.68,1.3],side === 1 ? 0x74af3e : 0x388451);
      }
    }
  }
  // 蜜月岛朝沙洲留一条上坡通道，双侧椰林包住岛心。
  for (let i = 0; i < 24; i++) {
    const angle = 2.78 + i * .235;
    const radius = 29 + 13 * Math.sin(i * 2.4);
    const x = 210 + radius * Math.cos(angle), z = 228 + radius * Math.sin(angle);
    const y = ground(x,z);
    place(trees,144+i,x,y-.24,z,angle,1.1 + .33 * Math.cos(i));
    ctx.physics.addStaticCylinder([x,y+2,z],2,.2);
    for (let j = 0; j < 4; j++) {
      const px = x + 2*Math.sin(j*2), pz = z + 2*Math.cos(j*2);
      garden.mound([px,ground(px,pz)+.38,pz],[2.2,1.5,2.1],j%2 ? 0x7eb634 : 0x338558);
    }
  }
  const arch = coconut(5.2).mount(ctx, '白沙湾·望月椰', false, false, true);
  const base = ground(210,228);
  arch.position.set(210,base-.17,228);
  arch.rotation.y = -.74;
  ctx.physics.addStaticCylinder([438.13,base+1,-746.88],1,.24);
  buildBeachLife(ctx, ground);
  garden.mount(ctx, '白沙湾·林下灌丛');
  for (let i = 0; i < huts.count; i++) {
    const z = 370 + 18 * i;
    const x = shoreX(z)-17;
    const y = ground(x,z);
    place(huts,i,x,y,z,-.12);
    ctx.physics.addStaticBox([x,y+.33,z],[1.8,.33,1.8],-.12);
    for (const side of [-1,1]) for (const end of [-1,1]) {
      ctx.physics.addStaticCylinder([x+side*1.63-end*.2,y+1.5,z+end*1.63+side*.2],1.5,.15);
    }
  }
  for (let i = 0; i < umbrellas.count; i++) {
    const row = Math.floor(i / 3);
    const z = (row < 8 ? -49 - 38 * row : [74, 127, 213, 335][row - 8]) - 8 * (i % 3);
    const x = shoreX(z)-12+Math.sin(i);
    const y = ground(x,z);
    place(umbrellas,i,x,y,z,-.12);
    ctx.physics.addStaticCylinder([x,y+1.2,z],1.2,.065);
    for (const side of [-1,1]) ctx.physics.addStaticBox([x+.46,y+.22,z+.76*side],[1,.22,.38],-.12);
  }

  const shell = new Shapes();
  shell.mound([0,0,0],[.092,.054,.07],0xffdca9);
  shell.mound([.21,0,.12],[.048,.03,.055],0xab7652);
  shell.mound([-.33,0,.27],[.05,.035,.065],0xe7906b);
  const mobile = ctx.quality.shaderLod === 'mobile';
  const radius = mobile ? 1 : 2;
  const cells = (radius * 2 + 1) ** 2;
  const perCell = mobile ? 42 : 38;
  const reefCount = mobile ? 8 : 3;
  const shells = repeat(shell, '白沙湾·贝壳与砾石', cells * perCell, true);
  const reef = new Shapes();
  reef.mound([0,0,0],[.65,.29,.42],0x64736a);
  reef.mound([.6,0,0],[.29,.19,.26],0x8d8873);
  for (let i = 0; i < 14; i++) {
    const x = .3*Math.sin(i*7), z = .48+.12*Math.cos(i);
    reef.triangle([x,0,z],[x+.07,0,z],[x+.15,.25+.12*Math.sin(i),z+.1],i%2?0x29826e:0x79aa52);
  }
  const rocks = repeat(reef,'白沙湾·浅礁海草', cells * reefCount, true);
  const fish = new Shapes();
  fish.mound([0,0,0],[.14,.05,.031],0x207d82);
  fish.triangle([-.09,0,0],[-.19,.064,0],[-.19,-.064,0],0xf8b04c);
  fish.mound([.092,.014,0],[.012,.012,.03],0x152737);
  const school = repeat(fish,'白沙湾·蓝鳍小鱼',108,true);
  // 以相机附近的固定海床方格复用实例。随机序列绑定格子，往返时贝壳和鱼群位置一致。
  const schools: [number, number][] = [];
  const cell = 32;
  let lastColumn = NaN, lastRow = NaN;
  function populate(column: number, row: number) {
    let seed = Math.abs((column * 73856093) ^ (row * 19349663)) + 287;
    function random() {
      seed = seed * 16807 % 2147483647;
      return seed / 2147483647;
    }
    let foundSchool = false;
    let reefTotal = 0;
    for (let i = 0; i < perCell; i++) {
      const x = (column + random()) * cell;
      const z = (row + random()) * cell;
      const yaw = random() * 6;
      const size = .5 + random();
      const y = ground(x, z);
      const depth = SEA - y;
      if (depth < -.14 || depth > 1.3) continue;
      if (depth < .52) place(shells, shells.count++, x, y, z, yaw, size);
      if (depth > .39 && reefTotal < reefCount) {
        place(rocks, rocks.count++, x, y, z, yaw, size);
        reefTotal++;
      }
      if (!foundSchool && depth > .43 && depth < .96 && schools.length < school.instanceMatrix.count / 6) {
        schools.push([x, z]);
        foundSchool = true;
      }
    }
  }
  for (const mesh of [shells, rocks, school]) mesh.frustumCulled = false;
  function update() {
    const t = surf.tideTime.value;
    const column = Math.floor(ctx.camera.position.x / cell);
    const row = Math.floor(ctx.camera.position.z / cell);
    if (column !== lastColumn || row !== lastRow) {
      lastColumn = column;
      lastRow = row;
      shells.count = rocks.count = 0;
      schools.length = 0;
      for (let i = -radius; i <= radius; i++) {
        for (let j = -radius; j <= radius; j++) populate(column + i, row + j);
      }
      shells.instanceMatrix.needsUpdate = rocks.instanceMatrix.needsUpdate = true;
      shells.visible = shells.count > 0;
      rocks.visible = rocks.count > 0;
      school.visible = schools.length > 0;
    }
    school.count = 0;
    for (const [cx, cz] of schools) {
      for (let i = 0; i < 6; i++) {
        const a = t * .43 + i * .19 + cx;
        const z = cz + 1.7 * Math.sin(a) + Math.sin(i * 34);
        const x = cx + 1.7 * Math.cos(a) + Math.cos(i * 32);
        const floor = ground(x, z);
        if (floor > SEA - .32) continue;
        place(school, school.count++, x, Math.min(SEA - .2, floor + .18), z,
          -a - Math.PI / 2 + .14 * Math.sin(t * 13 + i), .9 + .22 * Math.cos(i));
      }
    }
    if (school.count) school.instanceMatrix.needsUpdate = true;
  }
  return { update, dispose: () => batches.forEach(mesh => mesh.dispose()) };
}
