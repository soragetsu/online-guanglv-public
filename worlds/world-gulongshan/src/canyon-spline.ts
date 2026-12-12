import * as THREE from 'three';
import type { AcousticZoneDef } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { growBanks } from './riparian';

const { sin, cos, PI } = Math;
const smooth = THREE.MathUtils.smoothstep;
const V = THREE.Vector3;
export type GulongCanyonHandle = ReturnType<typeof buildGulongCanyonRiver>;

export function buildGulongCanyonRiver(ctx: WorldRuntimeContext) {
  const root = new THREE.Group();
  ctx.scene.add(root);
  const curve = new THREE.CatmullRomCurve3(
    [
      [10, -6, 22],
      [10, -6, 4],
      [3, -6.7, -17],
      [8, -7.6, -39],
      [6, -8, -55],
      [-2, -9, -79],
      [11, -10, -98],
      [38, -11, -105],
      [61, -12, -118],
      [69, -13, -140],
      [78, -14, -161],
      [96, -14.7, -170],
      [123, -14.7, -170],
    ].map(([x, y, z]) => new V(x, y, z)),
  );
  const totalLengthM = curve.getLength();
  function sampleAt(t: number) {
    t = THREE.MathUtils.clamp(t, 0, 1);
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const right = new V(-tangent.z, 0, tangent.x).normalize();
    const caveFactor = smooth(t, 0.421, 0.495) * (1 - smooth(t, 0.674, 0.75));
    const halfWidth =
      4.8 + sin(t * 32) * 0.67 + 1.7 * (1 - smooth(t, 0.055, 0.12)) + 5 * smooth(t, 0.8, 0.9);
    const rapidFactor = Math.exp(-Math.pow((t - 0.218) * 37, 2));
    const actIndex = t < 0.18 ? 0 : t < 0.421 ? 1 : t < 0.71 ? 2 : 3;
    return {
      point,
      tangent,
      right,
      halfWidth,
      caveFactor,
      rapidFactor,
      actIndex,
      actTitle: ['古劳峡 · 林荫水道', '石滩回湾', '暗河 · 穿山', '出洞 · 飞瀑潭'][actIndex],
      flowSpeed: 3.15 + rapidFactor * 1.65 - caveFactor * 0.55,
    };
  }
  const steps = 520;
  const rows = Array.from({ length: steps + 1 }, (_, i) => sampleAt(i / steps));
  const stone = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 color;
      varying vec3 shade,point;
      void main(){
        shade=color;
        point=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 shade,point;
      float grain(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 v=fract(sin(dot(i,vec2(43.,127.))+vec4(0.,43.,127.,170.))*4375.);
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
      void main(){
        vec2 p=vec2(point.x*.77+point.z,point.y*1.6);
        float layer=grain(p*1.3)+grain(p*4.)*.54+grain(p*12.)*.32+grain(p*43.)*.21;
        gl_FragColor=vec4(shade*(.25+.71*layer),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  function grid(
    width: number,
    height: number,
    material: THREE.Material,
    vertex: (i: number, j: number) => [THREE.Vector3, THREE.Color],
  ) {
    const positions: number[] = [],
      colors: number[] = [],
      indices: number[] = [],
      uv: number[] = [];
    for (let i = 0; i <= height; i++)
      for (let j = 0; j <= width; j++) {
        const [p, c] = vertex(i, j);
        positions.push(p.x, p.y, p.z);
        colors.push(c.r, c.g, c.b);
        uv.push(j / width, i / height);
        const a = i * (width + 1) + j,
          b = a + width + 1;
        if (i < height && j < width) indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, material);
    mesh.userData.visualRole = 'skip-enhancer';
    root.add(mesh);
  }
  const clock = { value: 0 };
  const wake = { value: new V() };
  const water = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { clock, wake },
    vertexShader: `
      attribute vec3 color;
      varying vec3 data, pos;
      varying vec2 coord;
      void main(){
        data=color; pos=position; coord=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 data,pos;
      varying vec2 coord;
      uniform float clock;
      uniform vec3 wake;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(41.31,289.1)))*4375.54); }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float x=(coord.x-.5)*data.z*2., s=coord.y*255.;
        float bank=abs(coord.x*2.-1.);
        float flow=s-clock*3.0;
        vec2 q=vec2(x,flow);
        float a=noise(q*vec2(1.8,3.1))+.36*noise(q*vec2(5.,12.)+clock);
        float b=noise(vec2(x*.85+a*.26,s*.36+a*.46));
        float ripple=noise(vec2(x*6.,flow*28.)+a*4.);
        b+=.32*(ripple-.5);
        float glint=smoothstep(.64,.98,b)*smoothstep(.57,.95,ripple);
        vec3 view=normalize(cameraPosition-pos);
        float f=pow(1.-abs(view.y),3.);
        vec3 green=mix(vec3(.014,.12,.104),vec3(.057,.38,.295),1.-bank);
        vec3 sky=mix(vec3(.013,.052,.031),vec3(.28,.53,.49),smoothstep(.34,.91,b));
        vec3 col=mix(green,sky,.22+f*.68)+glint*.6;
        float light=.5+.5*sin(s*.32+x*.4+a);
        col=mix(col,vec3(.004,.024,.058)+vec3(.01,.21,.32)*light*b*b,data.x);
        float d=wake.y-coord.y;
        float trail=(1.-smoothstep(.0,.26,abs(abs(x-wake.x)-.76-d*30.+a*.18)))*step(0.,d)*(1.-smoothstep(.0,.024,d))*wake.z;
        float pool=smoothstep(.908,.961,coord.y)*(.48+.46*ripple);
        float foam=pool+smoothstep(.72,1.08,a)*(data.y+smoothstep(.82,.98,bank)+trail);
        gl_FragColor=vec4(mix(col,vec3(.76,.93,.89),min(foam,.94)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  grid(16, steps, water, (i, j) => {
    const r = rows[i];
    return [
      r.point.clone().addScaledVector(r.right, (j / 8 - 1) * (r.halfWidth + 0.45)),
      new THREE.Color(r.caveFactor, r.rapidFactor, r.halfWidth + 0.45),
    ];
  });
  // 两岸从水下连续延伸至山脊，洞段共用同一条拱顶线。
  for (const side of [-1, 1]) {
    grid(56, steps, stone, (i, j) => {
      const r = rows[i],
        t = i / steps,
        h = j / 56;
      const cave = i >= 231 && i <= 379;
      const ridge = 15 + 4 * sin(t * 39 + side) + 3 * cos(t * 19);
      const rough =
        0.46 * sin(i * 0.23 + side + j * 0.12) +
        0.22 * cos(i * 0.74 + j * 0.27) +
        0.11 * sin(i * 7 + j * 4);
      const k = Math.max(0, (h - 0.16) / 0.84);
      let offset = r.halfWidth + 4 * h + rough * (0.4 + 2 * h);
      let y = -1.2 + h * ridge;
      if (cave) {
        offset = (r.halfWidth + rough * (0.6 + 2 * k) + sin(k * PI) * 1.5) * cos((k * PI) / 2);
        y = -1.2 + 9 * h + sin(i * 0.09) * h + rough * sin(h * PI);
      }
      if (side === 1 && (t < 0.077 || (t > 0.84 && t < 0.93))) offset += 11 * smooth(h, 0, 0.15);
      const p = r.point.clone().addScaledVector(r.right, offset * side);
      p.y += y;
      const moss = sin(i * 0.13 + j * 0.09) + cos(i * 0.031 - j * 0.24) + rough;
      const c = new THREE.Color(moss > 0.45 && !cave ? 0x465831 : 0x77796b);
      c.multiplyScalar(
        (0.29 + 0.58 * h + 0.17 * sin(j * 0.45 + rough * 3 + i * 0.08) + 0.16 * rough) *
          (0.46 + 0.54 * smooth(y, 0, 0.95)),
      );
      if (cave)
        c.lerp(
          new THREE.Color(0x125377).multiplyScalar(
            (0.14 + Math.pow(0.5 + 0.5 * cos(i * 0.085 + side + j * 0.043 + rough * 0.51), 4) * 1.7) *
              (0.67 + 0.29 * sin(j * 0.41 + rough * 2)),
          ),
          r.caveFactor,
        );
      return [p, c];
    });
  }
  // 两端以整面山体收口，瀑布的落点延伸到水面以下。
  for (const index of [2, 510]) {
    const r = rows[index];
    grid(90, 64, stone, (i, j) => {
      const p = r.point.clone().addScaledVector(r.right, (j - 45) * 0.55);
      const relief = sin(j * 0.39 + i * 0.04) + cos(i * 0.34 + j * 0.14) * 0.45 + 0.24 * sin(i * 3 + j);
      p.addScaledVector(r.tangent, relief);
      p.y += i * 0.56 - 2;
      return [
        p,
        new THREE.Color(relief > 0.33 ? 0x3e5936 : 0x566258).multiplyScalar(0.59 + relief * 0.26),
      ];
    });
  }
  const cascade = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { clock },
    vertexShader: `
      varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      uniform float clock;
      varying vec2 v;
      void main(){
        float x=v.x+.006*sin(v.y*26.+clock*2.);
        float h=v.y+clock*.43;
        float split=sin(29.*x+sin(x*53.)*1.4)+.65*sin(89.*x+v.y*3.);
        float streak=.12*sin(x*381.+h*64.)+.13*sin(697.*x+h*94.)+.13*split;
        streak+=.13*sin(x*81.+sin(x*253.)+h*32.)+.12*sin(x*1571.+h*81.);
        float edge=smoothstep(.0,.19,min(v.x,1.-v.x));
        gl_FragColor=vec4(.67+streak,.88+streak,.94+streak,edge*(.63+streak));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  grid(40, 42, cascade, (i, j) => {
    const p = rows[501].point.clone().addScaledVector(rows[501].right, (j - 20) * (0.24 - i * 0.002));
    p.y += i * 0.62 - 0.8;
    p.x -= Math.pow(1 - i / 42, 2) * 3;
    return [p, new THREE.Color()];
  });
  growBanks(root, rows, stone);
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.5, 16),
    new THREE.MeshStandardMaterial({ color: 0x805635 }),
  );
  pier.position.set(94, -14.3, -160);
  root.add(pier);
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.29, 0.06, 16), pier.material, 40);
  for (let i = 0; i < 40; i++) {
    planks.setMatrixAt(i, new THREE.Matrix4().makeTranslation(88.15 + i * 0.3, -14.027, -160));
    planks.setColorAt(i, new THREE.Color().setScalar(0.66 + 0.17 * cos(i * 17)));
  }
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.16, 2, 12), pier.material, 5);
  for (let i = 0; i < 5; i++)
    posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(88.3 + i * 2.85, -14.36, -167.7));
  root.add(planks, posts);
  ctx.physics.addStaticBox([94, -14.3, -160], [6, 0.25, 8]);
  ctx.registerInteractable({
    id: 'gulong-finish-shuttle',
    kind: 'activity',
    label: '返回起漂码头',
    position: [95, -14, -159],
    radiusM: 7,
    payload: { gulongAction: 'shuttle-to-launch' },
  });
  const acousticZones: AcousticZoneDef[] = [
    {
      id: 'gl-river',
      kind: 'river',
      shape: 'box',
      center: [45, -10, -85],
      halfExtents: [85, 105],
      falloffM: 20,
      intensity: 0.85,
    },
  ];
  return {
    sampleAt,
    totalLengthM,
    acousticZones,
    wake: wake.value,
    update(_dt: number, time: number) {
      clock.value = time;
    },
    dispose() {
      root.removeFromParent();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });

      stone.dispose();
      water.dispose();
      cascade.dispose();
      posts.dispose();
      planks.dispose();
      pier.material.dispose();
    },
  };
}
