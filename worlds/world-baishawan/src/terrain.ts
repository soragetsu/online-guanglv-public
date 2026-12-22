import { optics, type Surf } from './surf';
import * as THREE from 'three';
import { cropRows, gridCell } from './geometry';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { beacon, islands, LAND, nearestRoad, sandbar, SEA, shoreX } from './layout';

const { smoothstep, lerp } = THREE.MathUtils;
const ridge = (x: number, z: number) => Math.sin(x * .021 + z * .014) * .36
  + Math.sin(x * .043 - z * .029) * .18 + Math.cos(z * .076 + Math.sin(x * .055)) * .08;

function barDistance(x: number, z: number) {
  const f = THREE.MathUtils.clamp((x - sandbar[0][0]) / (sandbar[1][0] - sandbar[0][0]), 0, sandbar.length - 1.001);
  const i = Math.floor(f);
  const cx = lerp(sandbar[i][0], sandbar[i + 1][0], f - i);
  const cz = lerp(sandbar[i][1], sandbar[i + 1][1], f - i);
  return Math.hypot(x - cx, z - cz);
}

// 潟湖口的岸线几乎东西向。用南北两岸距离约束横坡，避免把密集采样的弧线拉成陡墙。
function shoreDistance(x: number, z: number) {
  const east = x - shoreX(z);
  // 紧凑泻湖是内湾体验的核心。椭圆水面保留环桥、短桥和水屋之间的浅滩。
  const lagoonX = Math.hypot((x + 210) / 165, (z - 700) / 155);
  const lagoonEdge = (1 - lagoonX) * 34;
  const basin = Math.max(-18, lagoonEdge);
  const lagoonMask = smoothstep(z, 525, 565) * (1 - smoothstep(z, 845, 900));
  return lerp(east, Math.max(basin, east), lagoonMask);
}

export function terrainHeight(x: number, z: number) {
  const d = shoreDistance(x, z);
  const noise = ridge(x, z);
  const inland = smoothstep(-d, 90, 390);
  const south = smoothstep(z, 1120, 1510);
  const north = smoothstep(-z, 120, 420);
  const hills = (1.1 + noise) * (30 + 55 * smoothstep(-x, 300, 900)) * inland;
  const rise = south * 36 + north * 24 + hills;
  const lowland = LAND + (rise + noise * 1.7) * smoothstep(-d, 22, 90);
  let h = d < 0 ? lerp(SEA - d * .06, lowland, smoothstep(-d, 15, 50))
    : SEA - .035 * Math.min(d, 55) - (8 + noise * 2) * smoothstep(d, 55, 245);
  if (z > 515 && z < 900 && x < 80) {
    h = lerp(h, SEA - 2.6 + noise * .4, smoothstep(d, 8, 80) * (1 - smoothstep(x, 100, 250)));
  }
  // 北岸由缓沙坡过渡成陡峭岩岸，步道沿崖肩接近灯塔平台。
  if (z < 110 && d < 0) {
    const shelf = SEA + 37 * smoothstep(110 - z, 0, 180) * smoothstep(-d, 0, 23);
    h = Math.max(h, shelf);
  }
  // 黑礁岬角向海伸出，与北岸步道连成连续坡面。
  const cape = Math.hypot((x - beacon[0]) * .83, z - beacon[2]);
  h = Math.max(h, beacon[1] - 49 * smoothstep(cape, 24, 108));
  for (const [cx, cz, radius, top] of islands) {
    const r = Math.hypot(x - cx, z - cz) / radius;
    if (r > 1.9) continue;
    const edge = r + noise * .075 * r;
    const island = edge < 1 ? top * (1 - smoothstep(edge, .12, .95)) * (1 + noise * .35) + 4 * (1 - edge)
      : -2.8 * (edge - 1) - 9 * smoothstep(edge, 1.2, 1.9);
    h = Math.max(h, SEA + island);
  }
  if (z > 180 && z < 360 && x > 40 && x < 500) {
    // 中段收细，两端舒展。低鞍部涨潮时可踏浪穿过。
    const width = barDistance(x, z);
    const saddle = 1 - smoothstep(Math.abs(x - 220), 0, 42);
    const crest = 1.22 - .98 * saddle + noise * .23;
    h = Math.max(h, SEA + crest - (.074 - .036 * saddle) * width - 7 * smoothstep(width, 35, 104));
  }
  // 酒店与风情街共用平整台地，向西接山、向东接滨海道，避免楼体埋入山坡。
  if (x < 20 && x > -140 && z > 300 && z < 405) {
    const terrace = smoothstep(x, -140, -110) * (1 - smoothstep(x, -25, 20))
      * smoothstep(z, 300, 325) * (1 - smoothstep(z, 380, 405));
    h = lerp(h, LAND, terrace);
  }
  // 锁定山道到盐疗门前以及北岬停车台的横向通路，消除削坡边沿的陡坎。
  if (x > -321 && x < -143 && Math.abs(z - 460) < 44) {
    const approach = LAND + 4.8 * smoothstep(-x, 180, 302);
    h = lerp(h, approach, (1 - smoothstep(Math.abs(z - 460), 9, 44)) * smoothstep(-x, 143, 174));
  }
  // 盐疗馆、落客环路和绕行木桥共用一块平整台地。
  if (Math.abs(z - 460) < 90 && x > -225 && x < -58) {
    const apron = smoothstep(x, -225, -188) * (1 - smoothstep(x, -80, -58));
    h = lerp(h, LAND, apron * (1 - smoothstep(Math.abs(z - 460), 65, 90)));
  }
  if (x > 250 && x < 430 && Math.abs(z - 205) < 45) {
    const slope = 29 + 2 * smoothstep(x, 155, 325);
    h = lerp(h, slope, (1 - smoothstep(Math.abs(z + 1290), 10, 45)) * (1 - smoothstep(x, 345, 377)));
  }
  const road = nearestRoad(x, z);
  const bridgeGap = road.bridge ? Math.min(z - 430, 610 - z) : 0;
  const influence = (1 - smoothstep(road.distance, 16, 54)) * (1 - smoothstep(bridgeGap, 0, 22));
  return lerp(h, road.y - .13, influence);
}

// 两轴分别加密。渲染、物理、步道和足迹共享同一三角网，按实际对角线插值。
function axis(start: number, end: number, near: number, far: number) {
  const values: number[] = [];
  for (let p = start; p < end; p += p < near - 250 || p > far + 250 ? 20 : p < near || p > far ? 8 : 4) {
    values.push(p);
  }
  values.push(end);
  return values;
}
export const xs = axis(-1800, 2700, -500, 580);
export const zs = axis(-1750, 1750, -1500, 1550);
const width = xs.length;
export function buildTerrain(ctx: WorldRuntimeContext, surf: Surf) {
  const vertices = new Float32Array(width * zs.length * 3);
  const colors = new Float32Array(vertices.length);
  const indices = new Uint32Array((width - 1) * (zs.length - 1) * 6);
  const tint = new THREE.Color();
  const sand = new THREE.Color(0xffedc9), green = new THREE.Color(0x86bd62);
  const forest = new THREE.Color(0x28664e), rock = new THREE.Color(0x536163);
  let cursor = 0;
  for (let j = 0; j < zs.length; j++) {
    const z = zs[j];
    for (let i = 0; i < width; i++) {
      const x = xs[i], k = j * width + i;
      const y = terrainHeight(x, z);
      vertices.set([x, y, z], k * 3);
      const variation = ridge(x, z);
      const cape = smoothstep(-z, 1050, 1280) * (1 - smoothstep(x, 600, 710));
      const reef = 1 - smoothstep(Math.hypot(x - 1390, z - 80), 175, 250);
      tint.copy(sand).lerp(green, smoothstep(y + variation, SEA + 1.7, LAND))
        .lerp(forest, smoothstep(y, LAND, 54) * .92)
        .lerp(rock, Math.max(cape, reef) * (1 - smoothstep(y + variation * 6, 12, 31)))
        .multiplyScalar(.98 + variation * .25).toArray(colors, k * 3);
      if (i && j) {
        indices.set([k - width - 1, k - 1, k, k - width - 1, k, k - width], cursor);
        cursor += 6;
      }
    }
  }
  ctx.physics.addTerrain(vertices, indices);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surf);
    shader.vertexShader = 'varying vec3 beachPoint;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n beachPoint = position;');
    shader.fragmentShader = optics + 'varying vec3 beachPoint;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = beachPoint.xz;
      float grain = 0.5;
      float nearSand = 1.-smoothstep(6.,22.,length(cameraPosition-beachPoint));
      float dry = smoothstep(0.91,1.15,beachPoint.y);
      if (nearSand > 0. && beachPoint.y < 3.) {
        grain = fract(sin(dot(floor(p*32.),vec2(15.21,73.19)))*2531.3);
        dry = smoothstep(0.91,1.15,beachPoint.y + 0.018*sin(p.y*1.7));
      }
      if (beachPoint.y < 2.2) {
        float phase = washPhase(p);
        float energy = 1.-.8*shelter(p);
        float depth = ${SEA}+tideAt(p)-beachPoint.y;
        vec2 bend = refraction(p);
        vec2 q = p + bend*clamp(depth,0.,.9)*.18;
        float dune = sin(q.x*17.+2.4*sin(q.y*2.1+q.x*1.6)+sin(q.y*6.+q.x));
        float level = depth;
        if (depth > -.34 && depth < .22) {
          level += energy*swashAt(phase,tideTime)*(1.-smoothstep(.07,.22,depth));
          // 取近几秒的最高冲滩位置，较早的浪痕随时间变淡。
          float wet = max(level,depth + energy*swashAt(phase,tideTime-.65)-.006);
          wet = max(wet,depth + energy*swashAt(phase,tideTime-1.4)-.018);
          wet = max(wet,depth + energy*swashAt(phase,tideTime-2.35)-.043);
          wet = max(wet,depth + energy*swashAt(phase,tideTime-3.4)-.085);
          dry = 1.-smoothstep(-.065,.018,wet+.017*bend.y);
        }
        vec3 sand = mix(vec3(1.,.94,.84),vec3(.19,.83,.64),smoothstep(.01,.265,level));
        sand = mix(sand,vec3(.03,.75,.72),smoothstep(.24,1.5,depth));
        sand *= 1.+.044*dune*nearSand;
        if (depth > -.16 && nearSand > 0.) {
          sand += vec3(.84,.86,.79)*caustics(q,bend)*nearSand*smoothstep(.025,.16,level)*exp(-depth);
        }
        vec3 basalt = vec3(.081,.119,.125)*(.94+.28*bend.x+.12*grain);
        sand = mix(sand,basalt,reefWeight(p)*(1.-smoothstep(.25,1.45,depth)));
        diffuseColor.rgb = mix(sand,diffuseColor.rgb,smoothstep(1.55,2.2,beachPoint.y));
        dry = max(dry,smoothstep(.015,.16,level));
      }
      // 水屋下的沙床用与海面一致的流场生成动态焦散。
      float windowBed=1.-smoothstep(3.,5.,length(p-vec2(-210.,822.4)));
      if(windowBed>0.){
        vec2 flow=refraction(p);
        vec2 ripples=p+flow*.055;
        float ripple=sin(ripples.y*32.+2.*sin(ripples.x*7.)+sin(ripples.x*3.));
        float caustic=caustics(p*1.9,flow);
        vec3 shellSand=vec3(.64,.68,.48)*(.91+.08*ripple+.12*grain)+vec3(.73,.95,.83)*caustic;
        diffuseColor.rgb=mix(diffuseColor.rgb,shellSand,windowBed);
      }
      diffuseColor.rgb *= mix(vec3(0.62,0.71,0.82),vec3(1.),dry) + nearSand*.12*(grain-.5);
    `).replace('#include <opaque_fragment>',`
      vec2 offset=beachPoint.xz-vec2(-210.,822.4);
      float shoal=1.-smoothstep(2.8,5.,length(offset));
      outgoingLight+=shoal*diffuseColor.rgb*(.16+.45*sunlight);
      if(beachPoint.z>690. && beachPoint.z<1060. && beachPoint.x<80.){
        float haze=smoothstep(52.,355.,length(cameraPosition-beachPoint));
        float belt=smoothstep(690.,735.,beachPoint.z)*(1.-smoothstep(-210.,40.,beachPoint.x));
        #ifdef USE_FOG
          float canopy=texture2D(surfMap,beachPoint.xz*.013).g;
          vec3 slopes=vec3(.041,.14,.084)*(.62+canopy*.82);
          outgoingLight=mix(outgoingLight,slopes,belt*smoothstep(2.6,6.,beachPoint.y)*.74*sunlight);
          outgoingLight=mix(outgoingLight,fogColor*.65,.71*haze*belt);
        #endif
      }
      #include <opaque_fragment>
    `);
  };
  // 分行裁剪远处地形，物理始终保留整张网格。
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const visible = new Uint32Array(indices.length);
  const starts = [0];
  let count = 0;
  for (let k = 0; k < indices.length; k += 6) {
    const a = indices[k];
    const underGlass = Math.abs(vertices[3*a]+210)<10 && Math.abs(vertices[3*a+2]-822.5)<10;
    if (underGlass || Math.max(vertices[3 * a + 1], vertices[3 * (a + 1) + 1],
      vertices[3 * (a + width) + 1], vertices[3 * (a + width + 1) + 1]) > SEA - 2.2) {
      visible.set(indices.subarray(k, k + 6), count);
      count += 6;
    }
    if ((k + 6) % ((width - 1) * 6) === 0) starts.push(count);
  }
  geometry.setIndex(new THREE.BufferAttribute(visible.slice(0, count), 1));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '白沙湾·全域地形';
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  cropRows(mesh, zs, starts, 1);
  return function ground(x: number, z: number) {
    const i = gridCell(xs, x), j = gridCell(zs, z);
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]);
    const v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    const a = j * width + i;
    const y = (n: number) => vertices[n * 3 + 1];
    return y(a) * (1 - Math.max(u, v)) + y(a + width + 1) * Math.min(u, v)
      + Math.abs(u - v) * y(u > v ? a + 1 : a + width);
  };
}
export type Ground = ReturnType<typeof buildTerrain>;
