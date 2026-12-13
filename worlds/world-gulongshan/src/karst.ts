import * as T from 'three';
import { roadAt } from './ridge-road';
import type { WorldRuntimeContext } from '@guanglv/engine-core';

// 岩层按世界坐标着色，坡面和远峰共享湿度、雾距与昼夜参数。
export function highlands(
  ground: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>,
  ctx: WorldRuntimeContext
) {
  const { sin, cos, abs, max, min, PI } = Math;
  let seed = 710591;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const time = { value: 0 },
    night = { value: 0 },
    rain = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { night, rain },
    vertexShader: `varying vec3 p,n; void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `
    varying vec3 p,n;uniform float night,rain;
    float noise2(vec2 uv){
      vec2 f=fract(uv); f=f*f*(3.-2.*f);
      vec4 a=fract(sin(dot(floor(uv),vec2(27.31,87.2))+vec4(0.,27.31,87.2,114.51))*4375.);
      return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
    }
    void main(){
      float d=length(cameraPosition-p);
      vec3 normal=normalize(n);
      vec2 uv=vec2(p.x+.81*p.z,p.y+.06*p.z);
      float a=noise2(uv*.19),b=noise2(uv*vec2(.31,1.64)+a);
      float vein=noise2(uv*vec2(.65,.075)+a);
      float soil=smoothstep(.19,.82,normal.y+.63*a+.33*vein-.37);
      vec3 stone=mix(vec3(.074,.102,.094),vec3(.405,.412,.355),.55*b+.45*vein);
      vec3 leaf=mix(vec3(.018,.070,.048),vec3(.14,.265,.068),noise2(p.xz*.23)*.67+.33*a);
      vec3 col=mix(stone,leaf,soil);
      col*=.48+.61*max(0.,dot(normal,normalize(vec3(-.49,.76,.42))))+.17*noise2(uv*4.8);
      col*=.78+.22*smoothstep(0.,26.,p.y);
      float mist=clamp(1.-exp(-max(0.,d-20.)*(.0025+.002*rain))+.07*exp(-abs(p.y-10.)*.08)*smoothstep(35.,175.,d),0.,.98);
      vec3 fog=mix(vec3(.165,.35,.36),vec3(.36,.61,.68),smoothstep(90.,450.,d));
      gl_FragColor=vec4(mix(col*(1.-.23*rain),fog,mist)*(1.-.905*night),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  ground.material.dispose();
  const base: T.Mesh = ground;
  base.material = material;
  const v: number[] = [],
    idx: number[] = [];
  // 外围用疏密交替的峰簇收口，主峰偏轴，坡脚搭接。
  for (let j = 0; j < 76; j++) {
    const a = j * 2.4,
      rad = 335 + rand() * 150;
    const x = 125 + cos(a) * (rad + 115),
      z = -48 + sin(a) * rad;
    // 北侧远峰向新流域外退，避免原山环横断航道。
    const ridgeZ = z < -290 && x > -270 && x < 435 ? z - 830 : z;
    const w = 43 + rand() * 67,
      h = 60 + rand() * 123,
      skew = rand() * 0.58 - 0.29;
    for (let k = 0; k <= 13; k++)
      for (let m = 0; m < 27; m++) {
        const t = k / 13,
          b = (m * 2 * PI) / 27,
          r =
            w *
            (1 - 0.51 * Math.pow(t, 0.36) - 0.48 * Math.pow(t, 8)) *
            (0.98 + 0.15 * sin(b * 5 + j) + 0.09 * cos(b * 8 + t * 4));
        const i = v.length / 3;
        v.push(
          (x < -210 && z > -325 && z < 135 ? x - 355 : x) + r * cos(b) + t * h * skew,
          -38 + t * h + sin(b * 3 + j) * r * 0.12,
          ridgeZ + r * 0.83 * sin(b)
        );
        if (k) {
          const q = m === 26 ? i - 26 : i + 1;
          idx.push(i - 27, i, q, q, q - 27, i - 27);
        }
      }
  }
  const shell = new T.BufferGeometry();
  shell.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  shell.setIndex(idx);
  shell.computeVertexNormals();
  material.side = T.DoubleSide;
  const skyline = new T.Mesh(shell, material);
  skyline.name = '靖西远峰';
  ctx.scene.add(skyline);
  // 树干和多层偏冠以顶点色合成一个实例原型。
  const verts: number[] = [],
    colors: number[] = [];
  const crown = new T.IcosahedronGeometry(1, 0),
    stem = new T.CylinderGeometry(0.065, 0.14, 1, 6).toNonIndexed();
  function part(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number
  ) {
    const a = g.attributes.position,
      col = new T.Color(c);
    for (let i = 0; i < a.count; i++) {
      const vy = a.getY(i),
        k = 0.76 + 0.24 * vy;
      verts.push(x + a.getX(i) * w, y + vy * h, z + a.getZ(i) * d);
      colors.push(col.r * k, col.g * k, col.b * k);
    }
  }
  part(stem, 0, 1.8, 0, 1, 3.6, 1, 0x5d4937);
  for (let i = 0; i < 9; i++) {
    const r = i < 6 ? 1.08 : 0.51;
    part(
      crown,
      r * sin(i * 2.4),
      3.05 + 0.21 * i,
      r * cos(i * 2.4),
      1.46,
      0.88,
      1.38,
      [0x234c37, 0x33603b, 0x537739, 0x698c44][Math.floor(i * 0.42)]
    );
  }
  const tree = new T.BufferGeometry();
  tree.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  tree.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  tree.computeVertexNormals();
  const foliage = new T.ShaderMaterial({
    uniforms: { time, night, rain },
    vertexColors: true,
    vertexShader: `uniform float time;varying vec3 tint;varying float dist;void main(){
    vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
    p.x+=.072*max(0.,position.y-2.)*sin(time*1.35+p.z*.47+p.x*.14);
    vec3 n=normalize(mat3(instanceMatrix)*normal);
    dist=distance(p,cameraPosition);tint=color*instanceColor*(.72+.49*max(0.,dot(n,normalize(vec3(-.5,.71,.4)))));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float night,rain; varying vec3 tint; varying float dist;void main(){
    float f=1.-exp(-max(0.,dist-24.)*(.0042+.003*rain));
    gl_FragColor=vec4(mix(tint,vec3(.23,.42,.43),f)*(1.-.9*night),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  });
  const tiles = new Map<number, T.Object3D[]>();
  const a = ground.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    if (
      ground.geometry.attributes.normal.getY(i) < 0.48 ||
      y < -0.22 ||
      (x < -129 && z < 24) ||
      (x < 141 && z < -65) ||
      (x > -36 && x < 38 && z < 27)
    )
      continue;
    const road = roadAt(x, z);
    if (
      Math.hypot(x - 238, z + 43) < 14 ||
      Math.hypot(x - 74, z + 21) < 11 ||
      Math.hypot(x - 65, z - 16) < 6 ||
      Math.hypot(x + 74, z - 42) < 6 ||
      road.d < 8.4 ||
      (x > 135 && x < 174 && z < -134) ||
      (x > -133 && x < -93 && z < -12) ||
      (x > -116 && x < -95 && z < 60) ||
      (x > -97 && x < -73 && z > 46) ||
      (x < -44 && x > -113 && z > 48 && z < 68) ||
      (x > -68 && x < 68 && z > 22 && z < 99) ||
      (abs(x) < 13 && z > 95) ||
      (x > 36 && x < 66 && z > -45 && z < 68)
    )
      continue;
    if (y < 1 && road.d > 13 && rand() > 0.065) continue;
    if (
      rand() >
      (road.d < 14 ? 0.23 : 0.09 + 0.064 * sin(x * 0.21 + sin(z * 0.17)) + 0.04 * cos(z * 0.3))
    )
      continue;
    const obj = new T.Object3D(),
      k = (rand() ** 2 * 1.5 + 0.46) * (y > 24 ? 0.46 : 1);
    obj.position.set(x, y - 0.39, z);
    obj.scale.set(k, k * (0.82 + rand() * 0.61), k);
    obj.rotation.y = rand() * 6.28;
    obj.updateMatrix();
    const key = Math.floor((x + 240) / 160) + 10 * Math.floor((z + 250) / 160);
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key)!.push(obj);
    if (road.d < 13 && y < road.y + 1.2 && k > 0.85)
      ctx.physics.addStaticCylinder([x, y + 1.2, z], 1.4, 0.13 * k);
  }
  const groves: T.InstancedMesh[] = [];
  for (const list of tiles.values()) {
    const mesh = new T.InstancedMesh(tree, foliage, list.length);
    mesh.name = '峰林阔叶';
    list.forEach((o, i) => {
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(
        i,
        new T.Color().setRGB(0.72 + rand() * 0.54, 0.74 + rand() * 0.45, 0.76 + rand() * 0.52)
      );
    });
    mesh.userData.__onDispose = () => mesh.dispose();
    mesh.computeBoundingSphere();
    ctx.scene.add(mesh);
    groves.push(mesh);
  }
  stem.dispose();
  crown.dispose();
  return (elapsed: number) => {
    // 进入北部后，旧台地已被首洞和山脊遮住。
    base.visible = ctx.camera.position.z > -333;
    time.value = elapsed;
    const env = ctx.getEnvironmentSnapshot();
    night.value = env.nightFactor;
    rain.value = env.rainIntensity;
    for (const m of groves) {
      const s = m.boundingSphere!;
      m.visible = s.center.distanceTo(ctx.camera.position) < s.radius + (m.visible ? 155 : 141);
    }
  };
}
