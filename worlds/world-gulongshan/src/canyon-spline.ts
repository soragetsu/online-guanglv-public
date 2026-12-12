import * as THREE from 'three';
import type { AcousticZoneDef } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { bay, flowAt, fork, splitAt, widening } from './river-flow';
import { growBanks } from './riparian';

const { sin, cos, PI } = Math;
const smooth = THREE.MathUtils.smoothstep;
const V = THREE.Vector3;
export type GulongCanyonHandle = ReturnType<typeof buildGulongCanyonRiver>;

export function buildGulongCanyonRiver(ctx: WorldRuntimeContext) {
  const root = new THREE.Group();
  root.name = '古龙山河谷';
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
    ].map(([x, y, z]) => new V(x, y, z))
  );
  const totalLengthM = curve.getLength();
  function sampleAt(t: number) {
    t = THREE.MathUtils.clamp(t, 0, 1);
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const right = new V(-tangent.z, 0, tangent.x).normalize();
    const { cave: caveFactor, main, rapid: rapidFactor, channel } = flowAt(t);
    const covered = (t >= 0.135 && t <= 0.214) || (t >= 0.444 && t <= 0.729);
    const halfWidth =
      4.8 +
      3.6 * widening(t * totalLengthM) +
      sin(t * 32) * 0.67 +
      1.7 * (1 - smooth(t, 0.055, 0.12)) +
      5 * smooth(t, 0.8, 0.9) +
      2.28 * Math.exp(-(((t - bay) * 36) ** 2));
    const actIndex = t < 0.135 ? 0 : t < 0.214 ? 1 : t < 0.444 ? 2 : t < 0.729 ? 3 : 4;
    return {
      point,
      tangent,
      right,
      halfWidth,
      split: widening(t * totalLengthM),
      caveFactor,
      rapidFactor,
      actIndex,
      covered,
      channel,
      actTitle: [
        '古劳峡 · 林荫水道',
        '迎宾洞 · 滴水石帘',
        '新灵峡 · 桥下回湾',
        '百福洞 · 穿山暗河',
        '新桥峡 · 飞瀑潭',
      ][actIndex],
      flowSpeed: main,
    };
  }
  const steps = 520;
  const rows = Array.from({ length: steps + 1 }, (_, i) => sampleAt(i / steps));
  const sun = { value: 1 };
  const lamp = { value: new V() },
    beam = { value: new V() },
    power = { value: 0 };
  const stone = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { lamp, beam, power, sun },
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
      uniform vec3 lamp,beam;
      uniform float power,sun;
      float grain(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 v=fract(sin(dot(i,vec2(43.,127.))+vec4(0.,43.,127.,170.))*4375.);
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
      void main(){
        vec2 p=vec2(point.x*.77+point.z,point.y*1.6);
        float layer=grain(p*1.3)+grain(p*4.)*.54+grain(p*12.)*.32+grain(p*43.)*.21;
        vec3 light=shade*(.27+.71*layer)*sun;
        if(power>.001){
          vec3 ray=point-lamp;
          float lobe=smoothstep(.79,.98,dot(normalize(ray),beam));
          vec3 n=normalize(cross(dFdx(point),dFdy(point)));
          float lit=.22+.78*abs(dot(n,normalize(ray)));
          light+=power*vec3(1.,.81,.56)*lobe*lit*(.38+layer*.62)/(1.+dot(ray,ray)*.029);
        }
        gl_FragColor=vec4(light,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  function grid(
    width: number,
    height: number,
    material: THREE.Material,
    vertex: (i: number, j: number) => [THREE.Vector3, THREE.Color]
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
  const splash = { value: new THREE.Vector4(0, 0, 0, -100) };
  const wake = { value: new V() };
  const water = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { clock, wake, splash, lamp, beam, power, sun },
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
      uniform vec3 wake,lamp,beam;
      uniform vec4 splash;
      uniform float power,sun;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(41.31,289.1)))*4375.54); }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float x=(coord.x-.5)*data.z*2., s=coord.y*${totalLengthM.toFixed(4)};
        float bank=abs(coord.x*2.-1.);
        float channel=.35*sin(coord.y*31.)-.39*exp(-pow(abs((coord.y-.341)*32.),2.));
        float drift=1.3+.92*data.y-.29*data.x-.56*smoothstep(.81,.89,coord.y);
        drift*=1.-.74*min(1.,pow(abs(x/data.z-channel),2.)*1.38);
        float forkMask=smoothstep(62.,74.,s)*(1.-smoothstep(101.,113.,s));
        drift=mix(drift,x<0.?2.85:1.04,forkMask);
        float flow=s-clock*1.3;
        float phase=fract(clock/4.);
        float other=fract(phase+.5);
        float mask=abs(phase*2.-1.);
        vec2 streaks=vec2((x-sin(coord.y*31.)*.35)*7.,s*.7);
        float filament=mix(noise(streaks-vec2(0.,phase*4.*drift)),noise(streaks-vec2(0.,other*4.*drift)),mask);
        vec2 q=vec2(x,flow);
        float a=noise(q*vec2(1.8,3.1))+.36*noise(q*vec2(5.,12.)+clock);
        float b=noise(vec2(x*.85+a*.26,s*.36+a*.46));
        float ripple=noise(vec2(x*6.,flow*28.)+a*4.);
        b+=.32*(ripple-.5);
        float glint=smoothstep(.64,.98,b)*smoothstep(.57,.95,ripple);
        vec3 view=normalize(cameraPosition-pos);
        float f=pow(1.-abs(view.y),3.);
        float reflection=sin(x*1.4+sin(4.*coord.y*31.+b*.74)+s*.45)*.4+b;
        vec3 green=mix(vec3(.014,.12,.104),vec3(.057,.38,.295),1.-bank);
        vec3 sky=mix(vec3(.013,.052,.031),vec3(.35,.64,.63),smoothstep(.16,1.04,reflection));
        vec3 col=mix(green,sky,.21+f*.59)+glint*.46;
        float light=.5+.5*sin(s*.32+x*.4+a);
        col=mix(col*sun,vec3(.004,.024,.058)+vec3(.01,.21,.32)*light*b*b,data.x);
        float seams=1.-smoothstep(.15,.68,abs(abs(x)-4.+.19*sin(s*1.3)));
        col+=vec3(.45,.67,.61)*forkMask*seams*smoothstep(.47,.82,filament)*(x<0.?1.:.34);
        float age=clock-splash.w;
        float ring=length(pos.xz-splash.xz)-age*.84;
        float echo=(1.-smoothstep(.014,.065,abs(ring)))*(1.-smoothstep(.05,1.17,age));
        col+=vec3(.46,.73,.74)*echo+.14*vec3(.55,.95,.94)*smoothstep(.83,.98,filament)*(1.-data.x);
        col+=power*vec3(.28,.22,.16)*smoothstep(.78,.99,dot(normalize(pos-lamp),beam))*b;
        float d=wake.y-coord.y;
        float trail=(1.-smoothstep(.0,.26,abs(abs(x-wake.x)-.76-d*30.+a*.18)))*step(0.,d)*(1.-smoothstep(.0,.024,d))*wake.z;
        float pool=smoothstep(.908,.961,coord.y)*(.48+.46*ripple);
        float foam=pool+smoothstep(.72,1.08,a)*(data.y+smoothstep(.82,.98,bank)+trail);
        gl_FragColor=vec4(mix(col,vec3(.76,.93,.89)*(1.-.86*data.x),min(foam,.94)*sun),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  grid(16, steps, water, (i, j) => {
    const r = rows[i];
    return [
      r.point
        .clone()
        .addScaledVector(
          r.right,
          (j / 8 - 1) *
            (r.halfWidth +
              0.45 +
              (j > 8
                ? 18.3 * smooth(i / steps, 0.795, 0.83) * (1 - smooth(i / steps, 0.978, 1)) +
                  18.5 * (1 - smooth(i / steps, 0.071, 0.088))
                : 0))
        ),
      new THREE.Color(r.caveFactor, r.rapidFactor, r.halfWidth + 0.45),
    ];
  });
  // 两岸从水下连续延伸至山脊，洞段共用同一条拱顶线。
  for (const side of [-1, 1]) {
    grid(56, steps, stone, (i, j) => {
      const r = rows[i],
        t = i / steps,
        h = j / 56;
      const cave = r.covered;
      const bridge = 1 - smooth(Math.abs(r.point.z + 52), 12, 17);
      const ridge = (15 + 4 * sin(t * 39 + side) + 3 * cos(t * 19)) * (1 - 0.69 * bridge);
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
      if (side === 1 && t < 0.077) offset += 18 * smooth(h, 0, 0.12);
      if (side === 1 && t > 0.81 && t < 0.991) offset += 17 * smooth(h, 0, 0.1);
      const p = r.point.clone().addScaledVector(r.right, offset * side);
      p.y += y;
      if (side === 1 && t < 0.077 && p.x < 36 && p.z > 4) p.y = Math.min(p.y, -6.1);
      if (!cave) {
        const cap = 0.42 + 10 * smooth(-p.z, 80, 91) - 0.62 * smooth(p.z, -10, 4);
        p.y = Math.min(p.y, cap - 0.37 * (1 + sin(p.x * 0.63 + p.z * 0.77)));
      }
      const moss = sin(i * 0.13 + j * 0.09) + cos(i * 0.031 - j * 0.24) + rough;
      const c = new THREE.Color(moss > 0.45 && !cave ? 0x465831 : 0x77796b);
      c.multiplyScalar(
        (0.29 + 0.58 * h + 0.17 * sin(j * 0.45 + rough * 3 + i * 0.08) + 0.16 * rough) *
          (0.46 + 0.54 * smooth(y, 0, 0.95))
      );
      if (cave)
        c.lerp(
          new THREE.Color(t < 0.3 ? 0x245051 : 0x125377)
            .lerp(
              new THREE.Color(0xff5924),
              side === 1 ? Math.exp(-(((t - 0.595) * 62) ** 2)) * 0.82 : 0
            )
            .multiplyScalar(
              (0.14 +
                Math.pow(0.5 + 0.5 * cos(i * 0.085 + side + j * 0.043 + rough * 0.51), 4) * 1.7) *
                (0.67 + 0.29 * sin(j * 0.41 + rough * 2))
            ),
          r.caveFactor
        );
      return [p, c];
    });
  }
  // 天然岩盖覆盖拱顶外表，洞口留出不规则垂檐。
  for (const [start, end] of [
    [71, 111],
    [231, 379],
  ]) {
    grid(40, end - start + 10, stone, (i, j) => {
      const row = rows[start + Math.max(0, Math.min(i - 5, end - start))];
      const edge = Math.max(0, 5 - i, i - (end - start) - 5) / 5;
      const x = (j - 20) / 20;
      const noise =
        sin(j * 0.83 + i * 0.27) + cos(i * 0.48 + j * 0.26) + sin(i * 3.2 - j * 1.4) * 0.21;
      const p = row.point.clone().addScaledVector(row.right, x * 11);
      p.addScaledVector(row.tangent, (i < 5 ? -1 : 1) * edge * (1.16 + 0.43 * noise));
      p.y += 11.4 + (1 - x * x) * (start === 71 ? 4 : 11) + noise - edge * (start === 71 ? 10 : 17);
      const tint = new THREE.Color(noise > 0.1 && edge < 0.55 ? 0x496431 : 0x475747);
      return [p, tint.multiplyScalar(0.7 + 0.16 * noise - 0.35 * edge)];
    });
  }
  // 两端以整面山体收口，瀑布的落点延伸到水面以下。
  for (const index of [2, 510]) {
    const r = rows[index];
    grid(90, 64, stone, (i, j) => {
      const p = r.point.clone().addScaledVector(r.right, (j - 45) * 0.55);
      const relief =
        sin(j * 0.39 + i * 0.04) + cos(i * 0.34 + j * 0.14) * 0.45 + 0.24 * sin(i * 3 + j);
      p.addScaledVector(r.tangent, relief);
      if (index === 2) {
        p.x = Math.min(p.x, 17.7);
        p.y += i * 0.116 - 2 + 0.27 * relief;
        p.z += 2 * smooth(i, 43, 64);
      } else {
        p.y += i * (0.61 - 0.51 * smooth(Math.abs(j - 45), 8, 45)) - 2 + 0.7 * relief;
        p.x += 2 * smooth(i, 44, 64);
        if (j > 54) p.x -= 4 * smooth(j, 54, 70);
      }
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
    uniforms: { clock, sun },
    vertexShader: `
      varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader: `
      uniform float clock,sun;
      varying vec2 v;
      void main(){
        float x=v.x+.011*sin(v.y*19.+clock*1.9+sin(16.*v.x))+.007*sin(v.y*63.+clock*5.);
        float h=v.y+clock*.49;
        float split=.5+.32*sin(29.*x+sin(x*48.)*1.4)+.17*sin(89.*x+v.y*3.);
        float streak=.13*sin(x*238.+h*24.)+.07*sin(427.*x+h*54.)+.19*split;
        streak+=.14*sin(x*81.+sin(x*253.)+h*32.);
        float edge=smoothstep(.0,.22,min(x,1.-x));
        vec3 water=vec3(.57,.8,.82)+streak;
        float mist=1.-smoothstep(.0,.16,v.y);
        gl_FragColor=vec4(mix(water,vec3(.92,.97,.98),mist)*sun,edge*(.32+.46*split+.24*mist));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  cascade.forceSinglePass = true;
  // 两道错层水幕向潭面张开，落水点横向展开，保留两侧岩壁。
  for (const s of [-1, 1]) {
    grid(40, 42, cascade, (i, j) => {
      const q = i / 42;
      const p = rows[506].point
        .clone()
        .addScaledVector(rows[506].right, s * (4.4 + 0.63 * q) + (j - 20) * (0.232 - 0.094 * q));
      p.y += i * (s === 1 ? 0.74 : 0.63) - 0.74;
      p.x -= s * 0.78 + 4.3 * (1 - q * q) + sin(j * 0.4) * 0.21 - 3.58 * q ** 6;
      return [p, new THREE.Color()];
    });
  }
  // 分水岩由同一里程包络生成，两侧从水下抬起，在中脊合拢。
  grid(16, 64, stone, (i, j) => {
    const m = fork.start + ((fork.end - fork.start) * i) / 64;
    const row = sampleAt(m / totalLengthM);
    const u = j / 8 - 1,
      k = splitAt(m);
    const p = row.point.clone().addScaledVector(row.right, (u * 1.55 - 0.32) * k);
    const rough = 0.12 * sin(i * 1.4 + j * 0.8) + 0.07 * cos(i * 2.3 - j);
    p.y += -0.38 + k * (1.72 + rough + 0.31 * sin(m * 0.9)) * (1 - u ** 4);
    return [
      p,
      new THREE.Color(p.y > row.point.y + 0.7 ? 0x668243 : 0x666c5e).multiplyScalar(0.76 + rough),
    ];
  });
  const marker = sampleAt(bay);
  const buoy = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 10, 7),
    new THREE.MeshStandardMaterial({ color: 0xff6739 })
  );
  buoy.position.copy(marker.point).addScaledVector(marker.right, 6.4);
  root.add(buoy);
  // 落水后向外飞溅的雾团共用一个点池。
  const sprayGeo = new THREE.BufferGeometry();
  const seeds = Array.from({ length: 340 }, (_, i) => [
    sin(i * 15.762),
    cos(i * 8.27),
    i * 0.042,
  ]).flat();
  sprayGeo.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  sprayGeo.boundingSphere = new THREE.Sphere(new V(110, -14, -170), 19);
  const mist = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock, sun },
    vertexShader: `
      uniform float clock;
      varying float fade;
      void main(){
        float t=fract(position.z+clock*(.58+.12*position.x));
        vec3 p=vec3(111.7+2.3*position.y-t*4.,-14.8+t*(1.-t)*(12.+position.y*6.),-170.+position.x*(5.8+t*1.8));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=min(108.,(450.+t*1040.)/max(1.,-eye.z));
        fade=.24*(1.-t);
      }`,
    fragmentShader: `
      uniform float sun;
      varying float fade;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(vec3(.8,.91,.94)*sun,fade*(1.-smoothstep(.0,1.,r)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const spray = new THREE.Points(sprayGeo, mist);
  root.add(spray);
  const updateBanks = growBanks(root, rows, stone);
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.5, 16),
    new THREE.MeshStandardMaterial({ color: 0x805635 })
  );
  pier.position.set(94, -14.3, -160);
  root.add(pier);
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.29, 0.06, 16), pier.material, 40);
  for (let i = 0; i < 40; i++) {
    planks.setMatrixAt(i, new THREE.Matrix4().makeTranslation(88.15 + i * 0.3, -14.027, -160));
    planks.setColorAt(i, new THREE.Color().setScalar(0.66 + 0.17 * cos(i * 17)));
  }
  const legs = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.22, 0.3, 11, 9),
    pier.material,
    12
  );
  for (let i = 0; i < 12; i++) {
    legs.setMatrixAt(
      i,
      new THREE.Matrix4().makeTranslation(
        88.55 + (i % 4) * 3.6,
        -19.96,
        -167 + Math.floor(i / 4) * 7
      )
    );
  }
  root.add(legs);
  for (const x of [88, 100]) ctx.physics.addStaticBox([x, -13.57, -164], [0.09, 0.48, 3.94]);
  ctx.physics.addStaticBox([94, -13.57, -167.88], [6, 0.48, 0.09]);
  ctx.physics.addStaticBox([94, -13.57, -152.07], [6, 0.48, 0.09]);
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.16, 2, 12),
    pier.material,
    5
  );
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
      id: 'gl-falls',
      kind: 'waterfall',
      shape: 'sphere',
      center: [110, -14, -170],
      radiusM: 17,
      falloffM: 42,
    },
    ...[0.159, 0.191, 0.489, 0.548, 0.61, 0.665, 0.7].map((t): AcousticZoneDef => ({
      id: 'gl-grotto-' + t,
      kind: 'cave',
      shape: 'sphere',
      center: sampleAt(t).point.toArray(),
      radiusM: 6,
      falloffM: 7,
    })),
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
    lamp: lamp.value,
    beam: beam.value,
    power,
    splash: splash.value,
    time: clock,
    update(_dt: number, time: number) {
      clock.value = time;
      updateBanks(ctx.camera);
      const env = ctx.getEnvironmentSnapshot();
      sun.value = (1 - env.nightFactor * 0.8) * (1 - env.rainIntensity * 0.22);
      spray.visible =
        ctx.camera.position.distanceToSquared(sprayGeo.boundingSphere!.center) < 55 * 55;
      buoy.position.y = marker.point.y + 0.09 + 0.06 * sin(time * 2.4);
    },
    dispose() {
      root.removeFromParent();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });

      mist.dispose();
      sprayGeo.dispose();
      buoy.material.dispose();
      stone.dispose();
      water.dispose();
      cascade.dispose();
      legs.dispose();
      posts.dispose();
      planks.dispose();
      pier.material.dispose();
    },
  };
}
