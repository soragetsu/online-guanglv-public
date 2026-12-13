import * as T from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { branchX, type RiverRoute } from './river-graph';

type Row = { point: T.Vector3; right: T.Vector3; halfWidth: number; covered: boolean };
const V = T.Vector3;
const { sin, cos, PI } = Math;

// 岸边细节共用实例缓冲，按河段裁剪。不同树种使用不同冠幅和分枝角。
export function buildExpedition(
  ctx: WorldRuntimeContext,
  root: T.Group,
  sample: (t: number) => Row,
  route: RiverRoute
) {
  const { gates, rocks, lengthM, long } = route;
  let seed = 137;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mat = new T.MeshLambertMaterial();
  // 岩体用世界坐标采样沉积层，山脚和近岸共用，不随实例尺寸拉伸纹理。
  const limestone = new T.ShaderMaterial({
    uniforms: { day: { value: 1 } },
    vertexShader: `
      varying vec3 p,tint;
      void main(){
        vec3 v=position;
        v.xz*=1.+.12*sin(v.y*11.+instanceMatrix[3].x)+.1*cos(v.z*6.+v.x*4.);
        p=(instanceMatrix*vec4(v,1.)).xyz;
        tint=instanceColor;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 p,tint;
      uniform float day;
      float strata(vec2 a){
        vec2 f=fract(a);f=f*f*(3.-2.*f);
        vec4 b=fract(sin(dot(floor(a),vec2(39.4,91.3))+vec4(.0,39.4,91.3,130.7))*4375.);
        return mix(mix(b.x,b.y,f.x),mix(b.z,b.w,f.x),f.y);
      }
      void main(){
        vec3 n=normalize(cross(dFdx(p),dFdy(p)));
        vec2 uv=vec2(p.x+p.z,p.y*2.);
        float a=strata(uv*.6);
        float grain=strata(uv*vec2(.8,2.)+a)+.51*strata(uv*5.)+.28*strata(uv*17.);
        vec3 col=mix(tint,vec3(.036,.125,.051),smoothstep(.82,1.2,a+.49*n.y));
        col*=day*(.43+.52*grain)*(.56+.66*max(0.,dot(n,normalize(vec3(-.34,.82,.29)))));
        gl_FragColor=vec4(mix(col,day*vec3(.27,.44,.42),smoothstep(48.,157.,length(cameraPosition-p))*.85),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const lit = new T.MeshBasicMaterial();
  const trunk = new T.CylinderGeometry(0.58, 1, 1, 7),
    stone = new T.IcosahedronGeometry(1, 1),
    leaf = new T.SphereGeometry(1, 7, 4);
  // 以分枝和对生叶绘制树梢轮廓，沿树冠方向交叠，避免球形树冠剪影。
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4,
      l = 65 + rand() * 59;
    c.save();
    c.translate(128, 128);
    c.rotate(a);
    c.strokeStyle = '#99896b';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(l, 0);
    c.stroke();
    for (let j = 1; j <= 9; j++)
      for (const sign of [-1, 1]) {
        const f = rand() * 0.44 + 0.56;
        c.fillStyle =
          'rgb(' +
          Math.floor(233 * f) +
          ',' +
          Math.floor(255 * f) +
          ',' +
          Math.floor(196 * f) +
          ')';
        c.beginPath();
        c.ellipse((l * j) / 10, sign * 8, 13 + rand() * 7, 4 + rand() * 4, sign * 0.83, 0, 2 * PI);
        c.fill();
      }
    c.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const foliage = new T.MeshLambertMaterial({
    map,
    alphaTest: 0.42,
    side: T.DoubleSide,
    emissive: 0x143321,
  });
  const breeze = { value: 0 };
  foliage.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze;
    shader.vertexShader =
      'uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   transformed.x+=.022*sin(instanceMatrix[3].x*.6+breeze*1.8+position.y*4.)*uv.y;
   `
      );
  };
  const twig = new T.PlaneGeometry(1, 1);
  const dummy = new T.Object3D();
  const batches = new Map<T.BufferGeometry, Array<[T.Matrix4, number]>>();
  const instances: T.InstancedMesh[] = [];
  function add(
    g: T.BufferGeometry,
    p: T.Vector3,
    x: number,
    y: number,
    z: number,
    color: number,
    yaw = 0,
    roll = 0
  ) {
    dummy.position.copy(p);
    dummy.scale.set(x, y, z);
    dummy.rotation.set(g === twig ? -0.45 - rand() * 0.93 : 0, yaw, roll, 'YXZ');
    dummy.updateMatrix();
    if (!batches.has(g)) batches.set(g, []);
    batches.get(g)!.push([dummy.matrix.clone(), color]);
  }
  const lamp = new T.SphereGeometry(1, 10, 6);
  function flush() {
    for (const [g, list] of batches) {
      const mesh = new T.InstancedMesh(
        g,
        g === lamp ? lit : g === twig ? foliage : g === stone ? limestone : mat,
        list.length
      );
      list.forEach(([matrix, c], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, new T.Color(c));
      });
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      instances.push(mesh);
      root.add(mesh);
    }
    batches.clear();
  }
  function at(m: number, x: number, y: number) {
    const r = sample(m / lengthM);
    const p = r.point.clone().addScaledVector(r.right, x);
    p.y += y;
    return p;
  }
  for (const [m, base] of gates)
    for (const x of long && m > 1700 && m < 1850 ? [branchX(m, -1), branchX(m, 1)] : [base]) {
      for (const side of [-1, 1]) {
        const p = at(m, x + side * 2.14, 0.06);
        add(stone, p, 0.31, 0.26, 0.31, 0xff6825);
        p.y += 0.57;
        add(trunk, p, 0.054, 1.2, 0.054, 0x303b39);
        p.y += 0.38;
        add(lamp, p, 0.095, 0.29, 0.095, 0xffdd79);
        p.y += 0.36;
        add(
          lamp,
          p,
          0.24,
          0.065,
          0.11,
          0xffb435,
          Math.atan2(sample(m / lengthM).right.z * -1, sample(m / lengthM).right.x),
          side * 0.56
        );
      }
    }
  for (const [m, x] of rocks) {
    add(stone, at(m, x, -0.31), 1.63, 1.66, 1.9, 0x475858, m, 0.31);
    add(stone, at(m, x, 0.82), 1.12, 0.52, 1.24, 0x698146, m, 0.22);
    add(stone, at(m + 1.3, x + Math.sign(x), -0.08), 1.24, 0.77, 1.3, 0x6d7771);
  }
  flush();
  for (let m = 5; m < lengthM - 47; m += 2 + rand() * 2.8) {
    const r = sample(m / lengthM);
    if (r.covered || Math.abs(m - 75) < 15 || (r.point.z < -255 && m > 410 && m < 480)) continue;
    for (const s of [-1, 1]) {
      if (s > 0 && (m < 27 || m > lengthM - 74)) continue;
      const p = at(m, s * (r.halfWidth + 1.5 + rand() * 2), 0.2);
      const height = 9 + rand() * 11;
      const tilt = (rand() - 0.5) * 0.4;
      add(
        trunk,
        p.clone().add(new V(-height * tilt * 0.5, height * 0.46, 0)),
        0.44,
        height,
        0.4,
        0x564733,
        0,
        tilt
      );
      p.y += height * 0.92;
      p.x -= height * tilt;
      const tone = rand() < 0.5 ? 0x235542 : 0x3e7148;
      for (let k = 0; k < 6; k++) {
        const a = k * 2.4,
          h = rand() * 2.3;
        const q = p.clone().add(new V(2.2 * cos(a), h, 2.2 * sin(a)));
        add(leaf, q, 1.96, 0.98, 1.78, tone, a, 0.25 * sin(a));
        for (let i = 0; i < 3; i++)
          add(
            twig,
            q.clone().add(new V(rand() * 4 - 2, rand() * 2 - 1, rand() * 4 - 2)),
            3.7,
            3.5,
            1,
            i % 3 ? 0x578b55 : 0x93b962,
            rand() * 6,
            rand() - 0.5
          );
      }
    }
    if ((batches.get(leaf)?.length ?? 0) > 224) flush();
  }
  flush();
  // 夜航引导灯沿两岸交错放置。光晕使用加法混合，避免逐盏增加实时光源。
  const pins: number[] = [];
  for (let m = 20; m < lengthM - 37; m += 14) {
    const row = sample(m / lengthM);
    if (row.covered) continue;
    const side = (m - 20) % 28 === 0 ? -1 : 1;
    const p = at(m, side * (row.halfWidth - 0.94), 1.04);
    pins.push(p.x, p.y, p.z);
  }
  const beacons = new T.BufferGeometry();
  beacons.setAttribute('position', new T.Float32BufferAttribute(pins, 3));
  const lights = new T.Points(
    beacons,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { night: { value: 0 } },
      vertexShader: `void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(1150./-v.z,2.,138.);}`,
      fragmentShader: `uniform float night;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.65,.2,night*(exp(-d*10.)+.7*(1.-smoothstep(.034,.073,d))));}`,
    })
  );
  root.add(lights);
  // 各处裸露坡脚分层布置碎石、垂叶和苔藓，预留码头、栈道与河道净宽。
  function outcrop(x: number, y: number, z: number, w: number, h: number) {
    add(stone, new V(x, y, z), w, h, w * 0.89, 0x586861, x, 0.19 * sin(x));
    add(stone, new V(x, y + h * 0.78, z), w * 0.93, h * 0.34, w * 0.91, 0x416033, z, 0.11);
    for (let n = 0; n < 7; n++) {
      const a = n * 2.4;
      add(
        twig,
        new V(x + cos(a) * w * 0.73, y + h * 0.9 + rand() * 0.7, z + sin(a) * w * 0.73),
        2.6,
        2.7,
        1,
        n % 3 ? 0x597e42 : 0xb4ca69,
        a,
        0.1
      );
    }
  }
  for (let i = 0; i < 32; i++) {
    const z = -35 + i * 1.05;
    const x = 56 - 9 * Math.sin((Math.PI * (z + 52)) / 52) ** 2;
    outcrop(x + 12 + rand() * 4, 0.25, z, 2 + rand() * 2, 1.2 + rand() * 3.4);
    if (i % 4 === 0) outcrop(x + 23, 2, Math.max(-32, z), 6, 7 + rand() * 16);
  }
  for (let i = 0; i < 16; i++) outcrop(32 + rand() * 2, 0, -24 + i * 0.7, 3, 1 + rand() * 4);
  flush();
  for (let i = 0; i < 18; i++) {
    outcrop(-5.8, -5, 1 + i * 1.25, 2.4, 4 + rand() * 6);
    outcrop(19 + i * 0.91, -5, -0.6 - rand() * 1.9, 2.7, 2 + rand() * 6.4);
  }
  for (let i = 0; i < 12; i++) {
    const m = 84 + i * 3;
    outcrop(...at(m, 0.26 * sin(m), 0.47).toArray(), 0.73 + rand() * 0.45, 0.5 + rand() * 1.65);
  }
  flush();
  for (let i = 0; i < 26; i++) {
    const x = 62 + i * 2.26;
    outcrop(x, -13, -145 - 4 * sin(i * 0.25), 3.5, 7 + rand() * 8);
    if (i % 2 === 0) outcrop(x, -15, -137 + 4 * cos(i), 6 + rand() * 3, 15 + rand() * 13);
  }
  for (let i = 0; i < 13; i++)
    outcrop(68 + i * 1.31, -14, -157 + rand() * 2.2, 2.52, 1 + rand() * 5.4);
  flush();
  // 天坑上方岩环中心留空，垂藤和穿透雾滴勾勒开口。
  const center = at(long ? 916 : 322, 0, 0);
  for (let i = 0; i < 60; i++) {
    const a = (2 * PI * i) / 60;
    const radius = long ? 23 : 14;
    const q = center
      .clone()
      .add(new V(radius * cos(a), (long ? 52 : 18) + rand() * 3, radius * sin(a)));
    add(stone, q, 7 + rand() * 2, 4 + rand() * 4, 4, 0x344949, -a);
    const l = 3 + rand() * 8;
    q.x -= 5 * cos(a);
    q.z -= 5 * sin(a);
    q.y -= l * 0.5;
    add(trunk, q, 0.075, l, 0.075, 0x294839);
    for (let k = 0; k < 12; k++)
      add(
        leaf,
        q.clone().add(new V(0.24 * sin(k), l * (k / 12 - 0.5), 0.2 * cos(k))),
        0.36,
        0.18,
        0.22,
        0x547e49,
        k,
        0.65
      );
  }
  flush();
  const shaft = new T.Mesh(
    new T.CylinderGeometry(4.3, 8.4, 23, 48, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { light: { value: 1 } },
      vertexShader: `varying vec2 v;varying float fade;
 void main(){v=uv;vec4 p=modelViewMatrix*vec4(position,1.);fade=abs(dot(normalize(p.xyz),normalMatrix*normal));gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 v;varying float fade;uniform float light;
   void main(){float r=sin(v.x*188.496)*.15+sin(v.x*56.55)*.23+.62;
   gl_FragColor=vec4(vec3(.54,.91,1.),fade*r*(.082+.29*v.y)*light*smoothstep(0.,.18,v.y));}`,
    })
  );
  shaft.position.copy(center);
  shaft.position.y += long ? 26 : 10.5;
  if (long) shaft.scale.set(1.7, 2.5, 1.7);
  shaft.rotation.z = 0.13;
  root.add(shaft);
  const dust = new T.BufferGeometry();
  const seeds = new Float32Array(550 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  dust.setAttribute('position', new T.BufferAttribute(seeds, 3));
  const motes = new T.Points(
    dust,
    new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float time;void main(){vec3 p=(position-.5)*vec3(14.,16.,14.);
 p.y=mod(p.y+time*.28,16.);p.x+=sin(time*.8+p.z);
 vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(40./-v.z,1.,6.);}`,
      fragmentShader: `void main(){gl_FragColor=vec4(.95,.99,.78,.68*(1.-smoothstep(.0,.5,length(gl_PointCoord-.5))));}`,
    })
  );
  motes.frustumCulled = false;
  motes.position.copy(center);
  root.add(motes);
  // 船首浪花只在水面附近生成，弹道由流速和船头朝向驱动。
  const spray = new T.Points(
    dust,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, strength: { value: 0 } },
      vertexShader: `uniform float time,strength; varying float alpha;void main(){
 float age=fract(position.x+time*(1.3+position.y));float side=position.z>.5?1.:-1.;
 vec3 p=vec3(side*(.87+age*(.4+position.y)),.13+age*(1.-age)*(1.+position.y*4.)*strength,-1.4+age*3.8);
 vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp((9.+position.z*14.)/-v.z,1.,8.);alpha=(1.-age)*strength;}`,
      fragmentShader: `varying float alpha;void main(){gl_FragColor=vec4(.83,1.,1.,alpha*(1.-smoothstep(.0,.5,length(gl_PointCoord-.5))));}`,
    })
  );
  spray.frustumCulled = false;
  root.add(spray);
  return {
    update(time: number, wake: T.Vector3) {
      breeze.value = time;
      limestone.uniforms.day.value = 1 - ctx.getEnvironmentSnapshot().nightFactor * 0.74;
      lights.material.uniforms.night.value = ctx.getEnvironmentSnapshot().nightFactor;
      lights.visible = lights.material.uniforms.night.value > 0.05;
      const dist = center.distanceTo(ctx.camera.position);
      shaft.visible = motes.visible = dist < (long ? 110 : 52);
      shaft.material.uniforms.light.value = 1 - ctx.getEnvironmentSnapshot().nightFactor * 0.8;
      motes.material.uniforms.time.value = time;
      spray.visible = wake.z > 0.32;
      if (spray.visible) {
        const row = sample(wake.y);
        spray.position.copy(row.point).addScaledVector(row.right, wake.x);
        spray.rotation.y = Math.atan2(-row.right.z, row.right.x);
        spray.material.uniforms.time.value = time;
        spray.material.uniforms.strength.value = Math.min(1, wake.z - 0.32);
      }
      for (const mesh of instances) {
        const sphere = mesh.boundingSphere!;
        mesh.visible =
          ctx.camera.position.distanceTo(sphere.center) <
          sphere.radius + (mesh.geometry === twig ? 46 : 85);
      }
    },
    dispose() {
      for (const mesh of instances) mesh.dispose();
      for (const g of [dust, beacons, twig, trunk, stone, leaf, lamp]) g.dispose();
      for (const m of [
        mat,
        limestone,
        map,
        lights.material,
        foliage,
        lit,
        shaft.material,
        motes.material,
        spray.material,
      ])
        m.dispose();
    },
  };
}
