import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple as Point } from '@guanglv/shared-protocol';
import { skyCode, type Climate } from './climate';
import { reflectedLayer } from './water';

export type { Point };
export const timber = 0x885134,
  teak = 0xbf8758,
  bronze = 0xbf894d,
  ebony = 0x472d25;
export const ivory = 0xfff1d7,
  stone = 0xe2cfb0,
  iron = 0x342d2b,
  jade = 0x1b6868;
export const sides = [-1, 1];
export enum Finish {
  Wood,
  Stone,
  Brass,
  Linen,
  Lamp,
  Roof,
  Deck,
  Tile,
  Window,
  Glass,
  Gauze,
  Sign,
  Flash,
  Water,
  Shade,
}

const names = [
  '观鱼',
  '听雨',
  '蜜月',
  '落日',
  '星海',
  '海风',
  '广悦臻酒店',
  '盐疗康乐中心',
  '盐花工坊',
  '更衣廊',
  '听海水屋',
  '彩艇码头',
  '水上飞人',
  '接待',
  '东滩潮纹', '东岬拾音', '林脊俯湾', '西岬落日', '盐疗馆', '酒店花园',
  '林脊慢行', '西岬方向', '礼让行人·限速10', '主滩落客', '直行环湾', '南宁返程',
];
const atlasHeight = names.length * 160;
function lettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = atlasHeight;
  const ink = canvas.getContext('2d')!;
  ink.fillStyle = '#392920';
  ink.fillRect(0, 0, canvas.width, canvas.height);
  ink.fillStyle = '#ffe3aa';
  ink.textBaseline = 'middle';
  ink.textAlign = 'center';
  names.forEach((name, i) => {
    ink.save();
    ink.translate(512, i * 160 + 80);
    ink.scale(6 / name.length, 1);
    ink.font = 'bold 110px SimSun, serif';
    ink.fillText([...name].join(' '), 0, 5);
    ink.restore();
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// 同一套光照下按面选择饰材，近看有纤维、瓦垄与金属擦痕。室内用局部坐标算窗光和暖灯衰减。
function finishMaterial(climate: Climate, atlas: THREE.Texture, transparent: boolean) {
  const material = new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide,
    vertexColors: true,
    transparent,
    depthWrite: !transparent,
    forceSinglePass: true,
  });
  const varyings = 'varying vec3 place, room; varying vec4 coat;\n';
  material.customProgramCacheKey = () => 'baishawan-architecture';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, climate.uniforms, { lettering: { value: atlas } });
    shader.vertexShader =
      varyings +
      'attribute vec4 finish; attribute vec3 local;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      vec3 transformed=vec3(position);
      room=local;
      coat=finish;
      if (finish.x==${Finish.Gauze}.) transformed.x+=.047*sin(1.43*seconds+position.z*4.)*finish.z;
      vec4 ws=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        ws=instanceMatrix*ws;
      #endif
      place=(modelMatrix*ws).xyz;`,
      );
    shader.vertexShader = 'uniform float seconds;\n' + shader.vertexShader;
    shader.fragmentShader =
      varyings +
      skyCode +
      `
      uniform sampler2D flow, lettering;
      uniform float rain;
      float noiseCell(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
      float grout(vec2 p,vec2 width){
        vec2 f=abs(fract(p+.5)-.5);
        vec2 b=fwidth(p);
        vec2 joint=smoothstep(vec2(0.),width+b*.55,f);
        return mix(min(joint.x,joint.y),1.,smoothstep(.17,.54,max(b.x,b.y)));
      }
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float kind=floor(coat.x+.5);
      vec2 uv=coat.yz;
      vec3 eye=normalize(cameraPosition-place);
      vec3 N=normalize(cross(dFdx(place),dFdy(place)));
      vec2 tex=room.xz+room.y*vec2(.69,.92);
      vec3 grit=texture2D(mineral,tex*.53).rgb-.5;
      float grain=texture2D(mineral,uv*vec2(.21,1.8)).r-.5;
      float warm=clamp(night+.42*amber+.55*cloud,0.,1.);
      float gloss=.024;
      float glow=0.;
      float indoors=coat.w;
      vec3 tint=diffuseColor.rgb;
      float wet=rain*(1.-indoors);
      tint*=1.+.26*grit.x+.13*grit.g;
      if(kind==${Finish.Wood}. || kind==${Finish.Deck}.){
        float rings=sin(uv.y*132.+3.*grain+.7*sin(uv.x*3.+uv.y));
        tint*=1.+.44*grain+.077*rings*(1.-smoothstep(.008,.035,fwidth(uv.y)));
        gloss=.067;
        if(kind==${Finish.Deck}.){
          vec2 plank=uv*vec2(.385,6.);
          plank.x+=fract(floor(plank.y)*.347);
          tint*= (.81+.31*noiseCell(floor(plank)))*(.53+.47*grout(plank,vec2(.002,.023)));
        }
      }else if(kind==${Finish.Roof}.){
        vec2 tile=uv*vec2(3.25,4.25);
        float ridge=fract(tile.y);
        float detail=1.-smoothstep(.13,.58,fwidth(tile.y));
        float roll=cos(6.28318*ridge);
        tint*=mix(vec3(.87,.85,.9),vec3(.74,.75,.83)+.27*floor(noiseCell(floor(tile))*6.)/5.,detail);
        tint*=1.+detail*(.14*roll+.09*sin(ridge*6.283)-.26*exp(-fract(tile.x)*18.));
        gloss=.048;
      }else if(kind==${Finish.Tile}.){
        vec2 slab=uv*1.32;
        tint*=(.91+.14*noiseCell(floor(slab)))*(.66+.34*grout(slab,vec2(.01)));
        gloss=.12;
      }else if(kind==${Finish.Brass}.){
        gloss=.58;
        tint*=.8+.25*grain;
      }else if(kind==${Finish.Linen}. || kind==${Finish.Gauze}.){
        tint*=1.+grit.b*.29;
        if(kind==${Finish.Gauze}.) diffuseColor.a=.66+.23*cos(uv.x*51.);
      }else if(kind==${Finish.Lamp}.) glow=1.9*warm+.12;
      else if(kind==${Finish.Flash}.) glow=night*9.*pow(max(0.,cos(seconds*2.)),14.);
      else if(kind==${Finish.Sign}.){
        tint=texture2D(lettering,uv).rgb;
        glow=.36+.74*warm;
      }else if(kind==${Finish.Window}.){
        glow=warm*(place.z<0.?.57:step(.51,noiseCell(floor(room.xy*vec2(.25,.274)))));
        gloss=.49;
      }else if(kind==${Finish.Glass}.){
        gloss=.58;
        diffuseColor.a=.22+.45*pow(1.-abs(dot(eye,N)),3.);
      }
      diffuseColor.rgb=tint*(1.-.26*wet);`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 normalWS=normalize(N+grit*.052);
      float edge=pow(1.-abs(dot(eye,normalWS)),4.);
      vec3 ray=reflect(-eye,normalWS);
      float spec=pow(max(0.,dot(normalWS,normalize(eye+sunRay))),120.);
      vec3 reflected=mix(vec3(.055,.125,.14)*(1.-.87*night),atmosphere(vec3(ray.x,max(.0,ray.y),ray.z)),smoothstep(-.3,.1,ray.y));
      vec3 bounce=mix(vec3(.33,.236,.174),vec3(.58,.283,.105),warm);
      float poolLight=.38+.62*pow(.5+.5*cos(room.z*1.65)*cos(room.x*1.54),2.);
      outgoingLight=outgoingLight*(1.-indoors*.28)+tint*bounce*indoors*(.48+.52*poolLight);
      outgoingLight+=tint*vec3(1.,.63,.28)*warm*.22+tint*vec3(.15,.14,.128)*(1.-night);
      outgoingLight+=((.24+.76*edge)*reflected+spec*(1.-cloud)*(1.-night))* (gloss+.15*wet)*(1.-.77*indoors);
      if(kind==${Finish.Window}.){
        outgoingLight+=vec3(1.,.51,.17)*glow*(.66+.15*cos(uv.x*21.));
      }else outgoingLight+=tint*glow;
      if(kind==${Finish.Water}.){
        vec2 wave=texture2D(flow,place.xz*.156+seconds*vec2(.02,.012)).rg-.5;
        vec2 q=uv+wave*.13;
        vec2 grid=q*3.25;
        float caustic=texture2D(flow,q*.27-seconds*.012).b+texture2D(flow,q.yx*.19+seconds*.019).b;
        float fleck=noiseCell(floor(grid));
        vec3 basin=mix(vec3(.017,.193,.212),vec3(.113,.56,.5),fleck)*(.62+.38*grout(grid,vec2(.027)));
        vec3 beam=reflect(-eye,normalize(vec3(wave.x*.23,1.,wave.y*.23)));
        vec3 sky=atmosphere(beam);
        if(indoors>.5){
          vec2 skylight=place.xz+beam.xz*9.85/max(.001,beam.y)-vec2(100.,36.);
          float light=(1.-smoothstep(12.3,13.,abs(skylight.x)))*(1.-smoothstep(9.4,10.1,abs(skylight.y)));
          sky=mix(vec3(.12,.183,.167),sky,light)*(.28+.72*grout(skylight/3.22,vec2(.08)));
        }
        outgoingLight=mix(basin*(.77+1.12*caustic),sky,.13+.61*edge)*(1.-.74*night);
        outgoingLight+=vec3(.11,.48,.41)*warm*exp(-1.5*abs(abs(uv.x)-6.));
      }
      if (place.z<0. && kind==${Finish.Deck}. && indoors>.5) {
        float wallDist=min(3.82-abs(room.x),min(6.-room.z,room.z+4.4));
        outgoingLight*=.69+.31*smoothstep(0.,.93,wallDist);
      }
      if (place.z>18. && kind==${Finish.Tile}. && room.y<.14) {
        float dist=abs(abs(place.x-100.)-17.4);
        if(place.x>76.)outgoingLight*=.49+.51*smoothstep(.2,2.,length(vec2(dist,mod(place.z-25.68+2.74,5.48)-2.74)));
      }
      if(kind==${Finish.Shade}.){
        diffuseColor.a=.44*(1.-smoothstep(.42,1.,length(uv)));
        outgoingLight=vec3(.022,.009,.002);
      }
      #include <opaque_fragment>`,
        );
  };
  return material;
}

export function materials(climate: Climate) {
  const atlas = lettering();
  return { solid: finishMaterial(climate, atlas, false), clear: finishMaterial(climate, atlas, true), atlas };
}

type UV = [number, number];
type Profile = number[][];
const pigment = new THREE.Color();

// 局部坐标为右、上、后。梁柱、曲面和物理盒共用同一个放样变换。
export class Batch {
  private vertices: number[] = [];
  private colors: number[] = [];
  private local: number[] = [];
  private finishes: number[] = [];
  private indices: number[] = [];
  indoor = 0;
  constructor(
    readonly ctx: WorldRuntimeContext,
    readonly origin: Point = [0, 0, 0],
    readonly yaw = 0,
  ) {}

  world([x, y, z]: Point): Point {
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    return [this.origin[0] + c * x + s * z, this.origin[1] + y, this.origin[2] + c * z - s * x];
  }

  block(center: Point, [w, h, d]: Point, yaw = 0, pitch = 0) {
    this.ctx.physics.addStaticBox(this.world(center), [w / 2, h / 2, d / 2], this.yaw + yaw, pitch);
  }

  private vertex(p: Point, color: number, finish: Finish, [u, v]: UV) {
    this.vertices.push(...this.world(p));
    this.local.push(...p);
    pigment.setHex(color);
    this.colors.push(pigment.r, pigment.g, pigment.b);
    this.finishes.push(finish, u, v, this.indoor);
  }

  face(a: Point, b: Point, c: Point, d: Point, color: number, finish = Finish.Wood, uv?: UV[]) {
    const k = this.vertices.length / 3;
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.vertex(a, color, finish, uv?.[0] ?? [0, 0]);
    this.vertex(b, color, finish, uv?.[1] ?? [w, 0]);
    this.vertex(c, color, finish, uv?.[2] ?? [w, h]);
    this.vertex(d, color, finish, uv?.[3] ?? [0, h]);
    this.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }

  panel([x, y, z]: Point, [w, h, d]: Point, color: number, finish = Finish.Wood, solid = false) {
    const a = x - w / 2,
      b = x + w / 2,
      l = y - h / 2,
      t = y + h / 2,
      f = z - d / 2,
      r = z + d / 2;
    const p: Point = [a, l, f],
      q: Point = [b, l, f],
      u: Point = [a, l, r],
      v: Point = [b, l, r];
    const P: Point = [a, t, f],
      Q: Point = [b, t, f],
      U: Point = [a, t, r],
      V: Point = [b, t, r];
    this.face(P, U, V, Q, color, finish);
    this.face(p, q, v, u, color, finish);
    if (h > w) {
      this.face(p, P, Q, q, color, finish);
      this.face(v, V, U, u, color, finish);
    } else {
      this.face(q, p, P, Q, color, finish);
      this.face(u, v, V, U, color, finish);
    }
    this.face(p, u, U, P, color, finish);
    this.face(v, q, Q, V, color, finish);
    if (solid) this.block([x, y, z], [w, h, d]);
  }

  // 截面沿任意两点扫掠，四边为方材，其余为索、管和圆木。
  beam(a: Point, b: Point, r: number, color: number, finish = Finish.Wood, n = 4) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const len = axis.length();
    axis.normalize();
    const u = new THREE.Vector3(0, 1, 0);
    if (Math.abs(axis.y) > 0.99) u.set(1, 0, 0);
    u.cross(axis).normalize();
    const v = axis.clone().cross(u);
    const edge = (point: Point, i: number): Point => {
      const angle = ((i + 0.5) * Math.PI * 2) / n;
      const radius = n === 4 ? r * Math.SQRT2 : r;
      return new THREE.Vector3(...point)
        .addScaledVector(u, Math.cos(angle) * radius)
        .addScaledVector(v, Math.sin(angle) * radius)
        .toArray();
    };
    for (let i = 0; i < n; i++) {
      const k = this.vertices.length / 3;
      this.vertex(edge(a, i), color, finish, [0, 0]);
      this.vertex(edge(b, i), color, finish, [len, 0]);
      this.vertex(edge(b, i + 1), color, finish, [len, r * 2]);
      this.vertex(edge(a, i + 1), color, finish, [0, r * 2]);
      this.indices.push(k, k + 3, k + 2, k, k + 2, k + 1);
    }
  }

  surface(
    nx: number,
    ny: number,
    point: (u: number, v: number) => Point,
    color: number,
    finish: Finish,
    uv: (u: number, v: number) => UV = (u, v) => [u, v],
  ) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          v = j / ny,
          k = this.vertices.length / 3;
        this.vertex(point(u, v), color, finish, uv(u, v));
        if (i && j) this.indices.push(k - nx - 2, k - nx - 1, k, k - nx - 2, k, k - 1);
      }
    }
  }

  turn([x, y, z]: Point, profile: Profile, color: number, finish = Finish.Stone, n = 16) {
    this.surface(
      n,
      profile.length - 1,
      (u, v) => {
        const [r, h] = profile[Math.round(v * (profile.length - 1))];
        return [x + r * Math.cos(u * 2 * Math.PI), y + h, z + r * Math.sin(u * 2 * Math.PI)];
      },
      color,
      finish,
    );
  }

  sign([x, y, z]: Point, w: number, text: string, facing = 1) {
    const h = w / (text.length * 1.12);
    this.panel([x, y, z], [w + 0.063, h + 0.063, 0.072], bronze, Finish.Brass);
    const top = 1 - (names.indexOf(text) * 160 + 2) / atlasHeight;
    const bottom = top - 156 / atlasHeight;
    this.surface(
      1,
      1,
      (u, v) => [x + (u - 0.5) * facing * w, y + (v - 0.5) * h, z + facing * 0.039],
      ivory,
      Finish.Sign,
      (u, v) => [u, bottom + v * (top - bottom)],
    );
  }

  append(batch: Batch) {
    const offset = this.vertices.length / 3;
    for (const index of batch.indices) this.indices.push(offset + index);
    for (const value of batch.vertices) this.vertices.push(value);
    for (const value of batch.local) this.local.push(value);
    for (const value of batch.colors) this.colors.push(value);
    for (const value of batch.finishes) this.finishes.push(value);
  }

  mount(
    name: string,
    material: THREE.MeshLambertMaterial,
    reflect = true,
    shadow = true,
    instances?: THREE.Matrix4[],
  ) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.vertices, 3));
    geometry.setAttribute('local', new THREE.Float32BufferAttribute(this.local, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('finish', new THREE.Float32BufferAttribute(this.finishes, 4));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh = instances
      ? new THREE.InstancedMesh(geometry, material, instances.length)
      : new THREE.Mesh(geometry, material);
    if (mesh instanceof THREE.InstancedMesh) instances?.forEach((pose, i) => mesh.setMatrixAt(i, pose));
    mesh.name = '湾岸·' + name;
    mesh.castShadow = shadow && !material.transparent;
    mesh.receiveShadow = !material.transparent;
    if (material.transparent) mesh.renderOrder = 4;
    if (reflect) mesh.layers.enable(reflectedLayer);
    this.ctx.scene.add(mesh);
    return mesh;
  }
}
