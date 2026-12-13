import { branch, site, stages, shortRoute, type RiverRoute } from './river-graph';
import { buildWonders } from './wonders';
import { buildExpedition } from './expedition';
import * as THREE from 'three';
import type { AcousticZoneDef } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { bay, flowAt, fork, splitAt, widening } from './river-flow';
import { growBanks } from './riparian';

const { sin, cos, PI } = Math;
const smooth = THREE.MathUtils.smoothstep;
const V = THREE.Vector3;
export type GulongCanyonHandle = ReturnType<typeof buildGulongCanyonRiver>;

// 几何、物理与无渲染回归共用同一条弧长采样器。
export function createRiverSampler(route: RiverRoute) {
  const { lengthM: totalLengthM, curve, caves, long } = route;
  const extra = totalLengthM - shortRoute.lengthM;
  const headings = Array.from({ length: Math.ceil(totalLengthM) + 2 }, (_, i) =>
    curve.getTangentAt(Math.min(1, i / totalLengthM))
  );
  function sampleAt(t: number) {
    t = THREE.MathUtils.clamp(t, 0, 1);
    const m = t * totalLengthM,
      i = Math.floor(m);
    const point = curve.getPointAt(t);
    const tangent = headings[i]
      .clone()
      .lerp(headings[i + 1], m - i)
      .normalize();
    const right = new V(-tangent.z, 0, tangent.x).normalize();
    const curvature = headings[i + 1].dot(right) - headings[i].dot(right);
    const {
      cave: caveFactor,
      rapid: rapidFactor,
      lake,
      main: flowSpeed,
      channel,
    } = flowAt(t, route);
    const zone = long ? site(m) : null;
    const covered = caves.some(([a, b]) => m >= a && m <= b);
    const halfWidth =
      6.45 +
      0.59 * sin(m * 0.084) +
      3.35 * widening(m) +
      (zone?.width ?? 9 * lake) +
      4 * smooth(m - extra, 640, 672);
    const actIndex = zone
      ? zone.stage
      : m < 58
        ? 0
        : m < 138
          ? 1
          : m < 211
            ? 2
            : m < 301
              ? 3
              : m < 343
                ? 4
                : m < 407
                  ? 5
                  : m < 615
                    ? 6
                    : 7;
    const actTitle = long
      ? stages[actIndex]
      : [
          '翡翠浅滩',
          '飞桥双汊',
          '石门急滩',
          '百福洞',
          '天光秘湖',
          '石幔长廊',
          '白浪连弯',
          '飞瀑潭',
        ][actIndex];
    return {
      point,
      tangent,
      right,
      curvature,
      m,
      halfWidth,
      split: long ? Math.max(branch(m), widening(m)) : widening(m),
      caveFactor,
      rapidFactor,
      lake,
      actIndex,
      covered,
      channel,
      actTitle,
      flowSpeed,
    };
  }
  return sampleAt;
}
export function buildGulongCanyonRiver(ctx: WorldRuntimeContext, route: RiverRoute = shortRoute) {
  const { lengthM: totalLengthM, caves, long } = route;
  const extra = totalLengthM - shortRoute.lengthM;
  const root = new THREE.Group();
  root.name = '古龙山河谷';
  ctx.scene.add(root);
  const sampleAt = createRiverSampler(route);
  const steps = long ? 3090 : 900;
  const rows = Array.from({ length: steps + 1 }, (_, i) => sampleAt(i / steps));
  const zones = long ? rows.map((r) => site(r.m)) : [];
  const sun = { value: 1 };
  const twilight = { value: 0 };
  const lamp = { value: new V() },
    beam = { value: new V() },
    power = { value: 0 };
  const stone = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { lamp, beam, power, sun, twilight },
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
      uniform float power,sun,twilight;
      float grain(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 v=fract(sin(dot(i,vec2(43.,127.))+vec4(0.,43.,127.,170.))*4375.);
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
      void main(){
        vec2 p=vec2(point.x*.77+point.z,point.y*1.6);
        float layer=grain(p*1.3)+grain(p*4.)*.54+grain(p*12.)*.32+grain(p*43.)*.21;
        vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
        float rim=max(0.,dot(normal,normalize(vec3(-.42,.8,.23))));
        float bands=grain(vec2(p.x*.19,p.y*2.1+grain(p*.36)));
        vec3 light=shade*(.37+.56*layer)*sun*(.76+.58*rim+.23*bands);
        float distanceM=length(cameraPosition-point);
        float cavern=smoothstep(760.,820.,-point.z);
        light=mix(light,mix(vec3(.29,.49,.48),vec3(.022,.095,.118),cavern)*sun,smoothstep(25.,155.,distanceM)*.76);
        light*=mix(vec3(1.),vec3(1.64,1.02,.69),twilight);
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
  const strips: { geo: THREE.BufferGeometry; stride: number }[] = [];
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
    if (long && height === steps) strips.push({ geo, stride: width * 6 });
    const mesh = new THREE.Mesh(geo, material);
    if (long && material === stone && height === steps) mesh.renderOrder = -2;
    if (long && material === water) mesh.renderOrder = 1;
    mesh.userData.visualRole = 'skip-enhancer';
    root.add(mesh);
  }
  const clock = { value: 0 };
  const splash = { value: new THREE.Vector4(0, 0, 0, -100) };
  const wake = { value: new V() };
  const water = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { clock, wake, splash, lamp, beam, power, sun, twilight },
    vertexShader: `
      attribute vec3 color;
      varying vec3 data, pos;
      varying vec2 coord;
      uniform float clock;
      void main(){
        data=color; pos=position; coord=uv;
        pos.y+=data.y*(.14*sin(uv.y*${((totalLengthM * 1320) / shortRoute.lengthM).toFixed(4)}-clock*9.+position.x)+.09*sin(position.z*3.+clock*6.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      varying vec3 data,pos;
      varying vec2 coord;
      uniform float clock;
      uniform vec3 wake,lamp,beam;
      uniform vec4 splash;
      uniform float power,sun,twilight;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(41.31,289.1)))*4375.54); }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float x=(coord.x-.5)*data.z*2., s=coord.y*${totalLengthM.toFixed(4)};
        float bank=abs(coord.x*2.-1.);
        float forkMask=smoothstep(59.,75.,s)*(1.-smoothstep(127.,143.,s));
        float drift=mix(4.3+7.1*data.y-data.x*.8,x<0.?10.8:3.7,forkMask);
        ${
          long
            ? `float underwater=smoothstep(1680.,1715.,s)*(1.-smoothstep(1840.,1870.,s));
        drift=mix(5.15+6.7*data.y-data.x*.48,x<0.?8.7:3.7,underwater);
        drift=mix(drift,x<0.?10.8:3.7,forkMask);`
            : ''
        }
        float flow=s-clock*2.6;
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
        float reflection=noise((pos.xz+view.xz*8.)*.27+vec2(ripple*.14,b*.32));
        float canopy=noise(pos.xz*.125+vec2(.018*clock,.0))*.67+noise(pos.xz*.54)*.24+noise(pos.xz*1.46)*.09;
        float sunPatch=smoothstep(.39,.63,canopy-.24*bank);
        vec3 green=mix(vec3(.014,.12,.104),vec3(.018,.24,.212),1.-bank);
        vec3 sky=mix(vec3(.013,.052,.031),vec3(.4,.68,.71),smoothstep(.39,.74,reflection));
        vec3 col=mix(green,sky,.21+f*.59)+glint*.46;
        float light=.5+.5*sin(s*.32+x*.4+a);
        col=mix(col*sun,vec3(.004,.024,.058)+vec3(.01,.21,.32)*light*b*b,data.x);
        float seams=1.-smoothstep(.15,.68,abs(abs(x)-4.+.19*sin(s*1.3)));
        col+=vec3(.45,.67,.61)*forkMask*seams*smoothstep(.47,.82,filament)*(x<0.?1.:.34);
        // 浅底折射、流动焦散与天光在湖中的倒影。
        float lake=${long ? 'smoothstep(1005.,1076.,s)*(1.-smoothstep(1173.,1243.,s))' : 'smoothstep(295.,316.,s)*(1.-smoothstep(330.,351.,s))'};

        vec2 bed=pos.xz+.17*vec2(a,b);
        float sand=noise(bed*3.)+.37*noise(bed*16.);
        float caustic=pow(max(0.,1.-abs(sin(bed.x*3.+a*3.)+sin(bed.y*3.+b*4.))),8.);
        col=mix(col,vec3(.055,.41,.31)*(.34+sand*.5+caustic*.64)*sun,(1.-data.x)*(1.-f)*(.4+.5*bank));
        col*=mix(.38+sunPatch*.92,1.,data.x);
        col=mix(col,vec3(.003,.07,.113)*sun,lake*.81);
        col+=vec3(.01,.16,.22)*lake*(.18+b*.47+caustic*.38)*sun;
        col+=vec3(.68,.89,.93)*pow(max(0.,reflection),10.)*f*sunPatch*(1.-data.x);
        col+=vec3(.1,.53,.62)*exp(-.042*x*x-.007*(s-${long ? '916.' : '322.'})*(s-${long ? '916.' : '322.'}))*(.5+b)*sun;
        col+=vec3(.84,.34,.095)*twilight*(.14+.92*reflection*reflection)*f*(1.-data.x);
        float beacon=exp(-1.1*pow(abs(abs(x)-data.z+1.3+ripple*.64),2.)-.22*pow(abs(mod(s+1.,14.)-7.),2.));
        col+=vec3(1.,.46,.12)*beacon*(1.-sun)*(.33+ripple);
        float age=clock-splash.w;
        float ring=length(pos.xz-splash.xz)-age*.84;
        float echo=(1.-smoothstep(.014,.065,abs(ring)))*(1.-smoothstep(.05,1.17,age));
        col+=vec3(.46,.73,.74)*echo+.14*vec3(.55,.95,.94)*smoothstep(.83,.98,filament)*(1.-data.x);
        col+=power*vec3(.28,.22,.16)*smoothstep(.78,.99,dot(normalize(pos-lamp),beam))*b*(1.-smoothstep(9.,25.,length(pos-lamp)));
        float d=(wake.y-coord.y)*${(totalLengthM / shortRoute.lengthM).toFixed(6)};
        ${
          long
            ? `float caustics=exp(-.006*x*x-.0009*(s-916.)*(s-916.));
        col+=vec3(.09,.42,.25)*caustics*(.62+b)*sun;
        if(lake>.001){float mirror=pow(max(0.,sin(pos.x*.14+view.x*3.+sin(pos.z*.086)+ripple*.09)),6.);
        float shafts=pow(.5+.5*sin(atan(view.z,view.x)*22.+ripple*.7),6.);
        col+=vec3(.09,.32,.29)*shafts*lake*f*sun;
        col+=lake*vec3(.08,.38,.42)*mirror*(.08+f)*sun;}
        col+=vec3(.6,.64,.57)*smoothstep(5.,10.,x)*exp(-.0009*(s-1340.)*(s-1340.))*b;`
            : ''
        }
        float trail=(1.-smoothstep(.0,.26,abs(abs(x-wake.x)-.76-d*82.+a*.18)))*step(0.,d)*(1.-smoothstep(.0,.014,d))*wake.z;
        col*=1.-.66*exp(-.88*pow(abs(x-wake.x),2.)-.24*pow(abs(d*711.),2.))*step(.001,wake.y);
        float pool=smoothstep(690.,705.,s-${extra.toFixed(4)})*(.48+.46*ripple);
        float foam=pool+smoothstep(.77,1.2,a+.14*ripple)*(data.y+smoothstep(.82,.98,bank)+trail);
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
                ? 18.3 * smooth(r.m - extra, 643, 654) * (1 - smooth(r.m - extra, 701, 711)) +
                  18.5 * (1 - smooth(r.m, 19, 24))
                : 0))
        ),
      new THREE.Color(r.caveFactor, r.rapidFactor, r.halfWidth + 0.45),
    ];
  });
  // 两岸从水下连续延伸至山脊，洞段共用同一条拱顶线。
  for (const side of [-1, 1]) {
    grid(40, steps, stone, (i, j) => {
      const r = rows[i],
        t = i / steps,
        h = j / 40;
      const cave = r.covered;
      const zone = long ? zones[i] : null;
      const bridge = 1 - smooth(Math.abs(r.point.z + 52), 12, 17);
      const ridge =
        (21 +
          6 * sin(t * 87 + side) +
          5 * cos(t * 57) +
          (zone
            ? zone.window * 56 + (zone.stage === 10 ? 39 : zone.stage === 3 ? 28 : 0)
            : r.lake * 19) +
          20 * smooth(r.m, 408, 445) * (1 - smooth(r.m, 462, 500))) *
        (1 - 0.69 * bridge);
      const rough =
        0.46 * sin(i * 0.23 + side + j * 0.12) +
        0.22 * cos(i * 0.74 + j * 0.27) +
        0.11 * sin(i * 7 + j * 4);
      const k = Math.max(0, (h - 0.16) / 0.84);
      let offset = r.halfWidth + (4 + 5 * smooth(r.m, 125, 160)) * h + rough * (0.4 + 2 * h);
      let y = -1.2 + h * ridge;
      if (cave) {
        offset = (r.halfWidth + rough * (0.6 + 2 * k) + sin(k * PI) * 1.5) * cos((k * PI) / 2);
        y = -1.2 + (zone?.roof ?? 9) * h + sin(i * 0.09) * h + rough * sin(h * PI);
      }
      if (side === 1 && r.m < 21) offset += 18 * smooth(h, 0, 0.12);
      if (side === 1 && r.m - extra > 652 && r.m - extra < 705) offset += 17 * smooth(h, 0, 0.1);
      const p = r.point.clone().addScaledVector(r.right, offset * side);
      p.y += y;
      if (side === 1 && r.m < 21 && p.x < 36 && p.z > 4) p.y = Math.min(p.y, -6.1);
      if (side === -1 && r.m < 19 && p.x > -3.5) p.y = Math.min(p.y, -5.1);
      if (!cave) {
        const cap =
          long && p.z < -320 ? 95 : 0.42 + 40 * smooth(-p.z, 80, 145) - 0.62 * smooth(p.z, -10, 4);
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
          new THREE.Color(
            zone
              ? [0, 0, 0x406279, 0, 0x956c49, 0, 0x246780, 0x376b5c, 0, 0x53446e][zone.stage] ||
                  0x225366
              : t < 0.3
                ? 0x245051
                : 0x125377
          )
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
  for (const [a, b] of caves) {
    const start = Math.ceil((a / totalLengthM) * steps),
      end = Math.floor((b / totalLengthM) * steps);
    grid(40, end - start + 10, stone, (i, j) => {
      const row = rows[start + Math.max(0, Math.min(i - 5, end - start))];
      const edge = Math.max(0, 5 - i, i - (end - start) - 5) / 5;
      const x = (j - 20) / 20;
      const noise =
        sin(j * 0.83 + i * 0.27) + cos(i * 0.48 + j * 0.26) + sin(i * 3.2 - j * 1.4) * 0.21;
      const p = row.point.clone().addScaledVector(row.right, x * (long ? row.halfWidth + 5 : 11));
      p.addScaledVector(row.tangent, (i < 5 ? -1 : 1) * edge * (1.16 + 0.43 * noise));
      p.y +=
        (long ? site(row.m).roof + 2.4 : 11.4) +
        (1 - x * x) * (a === caves[0][0] ? 4 : 11) +
        noise -
        edge * (a === caves[0][0] ? 10 : 17);
      const tint = new THREE.Color(noise > 0.1 && edge < 0.55 ? 0x496431 : 0x475747);
      return [p, tint.multiplyScalar(0.7 + 0.16 * noise - 0.35 * edge)];
    });
  }
  // 两端以整面山体收口，瀑布的落点延伸到水面以下。
  for (const index of [2, steps - 5]) {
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
      const p = rows[steps - 12].point
        .clone()
        .addScaledVector(
          rows[steps - 12].right,
          s * (4.4 + 0.63 * q) + (j - 20) * (0.232 - 0.094 * q)
        );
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
  const wonders = long ? buildWonders(root, sampleAt, stone, cascade, clock, sun) : null;
  const expedition = buildExpedition(ctx, root, sampleAt, route);
  const updateBanks = growBanks(root, rows, stone, long);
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
  if (!long)
    for (const x of [88, 100]) ctx.physics.addStaticBox([x, -13.57, -164], [0.09, 0.48, 3.94]);
  if (!long) ctx.physics.addStaticBox([94, -13.57, -167.88], [6, 0.48, 0.09]);
  if (!long) ctx.physics.addStaticBox([94, -13.57, -152.07], [6, 0.48, 0.09]);
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.16, 2, 12),
    pier.material,
    5
  );
  for (let i = 0; i < 5; i++)
    posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(88.3 + i * 2.85, -14.36, -167.7));
  root.add(planks, posts);
  if (!long) ctx.physics.addStaticBox([94, -14.3, -160], [6, 0.25, 8]);
  if (!long)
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
    ...(long
      ? caves.flatMap(([a, b]) =>
          Array.from({ length: Math.floor((b - a) / 26) }, (_, i) => a + 13 + 26 * i)
        )
      : [222, 244, 266, 288, 354, 376, 398]
    ).map((t): AcousticZoneDef => ({
      id: (long ? 'gl-north-' : 'gl-grotto-') + t,
      kind: 'cave',
      shape: 'sphere',
      center: sampleAt(t / totalLengthM).point.toArray(),
      radiusM: 11,
      falloffM: 7,
    })),
    {
      id: 'gl-river',
      kind: 'river',
      shape: 'box',
      center: [45, -10, -165],
      halfExtents: [85, 175],
      falloffM: 20,
      intensity: 0.85,
    },
  ];
  return {
    route,
    root,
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
      const eye = ctx.camera.position;
      // 镇街以南和东岭背面不可见水面及水下特效，进入谷口前恢复。
      root.visible = eye.z < (root.visible ? 49 : 44) && (long || (eye.x < 201 && eye.x > -115));
      if (long) {
        let near = 0,
          best = Infinity;
        if (wake.value.y === 0)
          for (let i = 0; i <= steps; i += 10) {
            const d = rows[i].point.distanceToSquared(eye);
            if (d < best) {
              near = i;
              best = d;
            }
          }
        if (wake.value.y > 0) near = Math.round(wake.value.y * steps);
        const start = Math.max(0, near - 235),
          end = Math.min(steps, near + 235);
        for (const { geo, stride } of strips)
          geo.setDrawRange(start * stride, (end - start) * stride);
      }
      clock.value = time;
      expedition.update(time, wake.value);
      updateBanks(ctx.camera);
      wonders?.update(ctx.camera);
      const env = ctx.getEnvironmentSnapshot();
      sun.value = (1 - env.nightFactor * 0.72) * (1 - env.rainIntensity * 0.22);
      twilight.value =
        (1 - smooth(Math.abs(env.sunElevationDeg - 6), 0, 18)) * (1 - env.rainIntensity);
      spray.visible =
        ctx.camera.position.distanceToSquared(sprayGeo.boundingSphere!.center) < 55 * 55;
      buoy.position.y = marker.point.y + 0.09 + 0.06 * sin(time * 2.4);
    },
    dispose() {
      root.removeFromParent();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });

      wonders?.dispose();
      expedition.dispose();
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
