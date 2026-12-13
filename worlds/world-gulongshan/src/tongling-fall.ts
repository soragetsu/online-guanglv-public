import * as THREE from 'three';
import { V } from './tongling-forest';
import { edge, trail } from './tongling-route';
const noise = `
  float hash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
  }
  float field(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
`;
export function makeFall(root: THREE.Group, rand: () => number) {
  const uniforms = {
    clock: { value: 0 },
    light: { value: 1 },
    rainbow: { value: 0 },
    sun: { value: new V() },
    rain: { value: 0 },
  };
  const { sin, cos, PI } = Math;
  const v: number[] = [],
    uv: number[] = [],
    ids: number[] = [];
  // 水股以飞行时间而非等高差采样，每圈闭合截面。薄股靠近檐口。
  function sheet(
    x: number,
    y: number,
    z: number,
    drop: number,
    reach: number,
    width: number,
    depth: number
  ) {
    const count = drop > 50 ? 248 : 8,
      segments = drop > 50 ? 32 : 10;
    for (let j = 0; j <= count; j++) {
      const t = j / count;
      for (let i = 0; i <= segments; i++) {
        const a = (i * 2 * PI) / segments,
          b = v.length / 3;
        const spread = 1 - 0.31 * sin(t * PI) + t ** 5 * 0.1;
        v.push(
          x + reach * t + cos(a) * depth * spread + 0.34 * sin(5 * a + 9 * t) * depth,
          y - drop * t * t,
          z + sin(a) * width * 0.5 * spread + 0.045 * width * sin(6 * t + z) * t
        );
        uv.push(i / segments, t);
        if (j && i) ids.push(b - segments - 2, b - 1, b, b, b - segments - 1, b - segments - 2);
      }
    }
  }
  sheet(-482, 100.6, -168, 188.6, 23, 9.4, 2.4);
  sheet(-482, 100.6, -150, 188.6, 23, 5.5, 1.6);
  sheet(-482, 100.6, -145, 188.6, 22, 8, 2);
  sheet(-482, 100.6, -140, 188.6, 17, 2.3, 0.6);
  // 中部水束被岩齿分开，落水时让出瀑后看向东岸的窗口。
  sheet(-482, 100.6, -162, 188.6, 26, 1.8, 0.49);
  for (let j = 0; j < 8; j++) {
    const t = j / 7;
    sheet(-482, 100.6, -172 + t * 8, 188.6, 19 + t * 8, 0.34, 0.23);
  }
  // 九叠瀑逐级衔接，末级入暗河。细股与主股共用同一批顶点和水流时钟。
  for (let j = 0; j < 9; j++) {
    const x = -389 + j * 0.7, y = -79.5 - j * 1.14, z = -193 + j * 0.24;
    const drop = j === 8 ? 2.55 : 1.32;
    sheet(x, y, z, drop, 0.77, 2.2 + 0.26 * sin(j * 2), 0.34);
    sheet(x + 0.04, y - 0.11, z + 0.79 + 0.11 * cos(j), drop, 0.55, 0.74, 0.17);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(ids);
  const water = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `
    varying vec2 st;varying vec3 p;uniform float clock,rain;
    void main(){
      st=uv;p=position;
      float k=step(430.,-p.x)*uv.y;
      p.z+=k*rain*1.1*sin(uv.x*6.283);
      p.z+=k*(.44*sin(p.y*.092+clock*1.6)+.105*sin(p.y*.46+clock*3.+p.z*.8));
      p.x+=k*.31*cos(p.z*1.94+clock*2.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
      fragmentShader: `
    varying vec2 st;varying vec3 p;uniform float clock,light;
    ${noise}
    void main(){
      float x=st.x+.006*sin(20.*st.y+clock);
      float t=st.y-clock*mix(.86,.161,step(430.,-p.x));
      float k=field(vec2(x*32.,t*5.))*.44+field(vec2(x*109.,t*75.))*.37+field(vec2(x*220.,t*335.))*.19;
      float edge=abs(cos(st.x*6.283));
      float lip=(1.-step(430.,-p.x))*smoothstep(.68,.96,st.y);
      if(k+.32*lip<.38*(1.-edge)+.17*st.y) discard;
      float foam=smoothstep(.9,1.,st.y);
      vec3 c=mix(vec3(.018,.085,.107),vec3(.96,1.18,1.29),smoothstep(.27,.93,k+.12*edge+.12*foam));
      c*=.56+.23*edge+.24*field(vec2(x*22.,t*11.));
      c=mix(c,vec3(.68,.93,.94),lip*(.43+.45*k));
      c=mix(c,vec3(.24,.53,.55),smoothstep(45.,320.,distance(cameraPosition,p))*.28);
      gl_FragColor=vec4(c*light,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    })
  );
  water.name = '通灵·飞瀑与九叠';
  const pool = new THREE.CircleGeometry(1, 80)
    .scale(35, 29, 1)
    .rotateX(-PI / 2)
    .translate(-446, -88, -155);
  const pos = Array.from(pool.getAttribute('position').array),
    idx = Array.from(pool.index!.array);
  // 岸线回流到暗河，桥下单独保留一段明溪。
  for (const [a, b, h, w] of [
    [41, 55, -91, 6],
    [21, 24, -80, 4],
    [29, 38, -87, 4],
  ]) {
    for (let i = a; i <= b; i++) {
      const at = Math.min(i, trail.length - 2),
        t = i === trail.length - 1 ? 1 : 0;
      const c = edge(at, t, 0),
        n = edge(at, t, 1).sub(c).normalize();
      const k = pos.length / 3;
      for (const side of [-1, 1]) {
        const p = c.clone().addScaledVector(n, side * w + (a === 29 ? 4 : 0));
        pos.push(p.x, a === 29 ? c.y - 2.4 : h, p.z);
      }
      if (i > a) idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  // 落水周围增加密集环带，顶点波浪在真实水面上翻卷。
  for (let j = 0; j <= 18; j++) {
    const radius = 1 + j * 0.55;
    for (let i = 0; i <= 90; i++) {
      const a = (2 * PI * i) / 90,
        k = pos.length / 3;
      pos.push(
        -459 + cos(a) * radius,
        -87.91 + 0.24 * sin((j / 18) * PI),
        -155 + sin(a) * radius * 1.75
      );
      if (i && j) idx.push(k - 92, k - 1, k, k, k - 91, k - 92);
    }
  }
  pool.dispose();
  const basinGeo = new THREE.BufferGeometry();
  basinGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  basinGeo.setIndex(idx);
  const basin = new THREE.Mesh(
    basinGeo,
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader: `varying vec3 p;uniform float clock;
    void main(){
      p=position;float r=length((p.xz+vec2(459.,155.))*vec2(1.,.53));
      p.y+=.08*sin(r*3.-clock*5.)+.84*exp(-.035*(r-6.)*(r-6.))*sin(p.x*1.42+clock*4.+sin(p.z));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
      fragmentShader: `varying vec3 p;uniform float clock,light;
    ${noise}
    void main(){
      vec2 d=p.xz+vec2(459.,155.);
      float w=field(p.xz*vec2(.79,2.7)+clock*.62);
      float r=length(d*vec2(1.,.53))+.8*w;
      float wave=.5+.5*sin(4.*r-clock*4.4+w*6.);
      float froth=1.-smoothstep(2.,10.,r-2.2*w-wave);
      float reflect=1.-smoothstep(1.,15.,abs(d.y+w*5.-2.));
      vec3 col=mix(vec3(.008,.081,.089),vec3(.07,.34,.29),w*.61+wave*.17);
      col+=vec3(.34,.52,.62)*reflect*(.2+w*.52)+smoothstep(.76,.99,w)*wave*.49;
      gl_FragColor=vec4(light*mix(col,vec3(.94,1.2,1.3),froth*(.54+.46*w)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    })
  );
  basin.name = '通灵·鸳鸯潭与暗河';
  const mistGeo = new THREE.BufferGeometry(),
    points = [];
  for (let i = 0; i < 260; i++) points.push(-459 + rand() * 6 - 3, rand(), -155 + rand() * 33 - 16);
  mistGeo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  mistGeo.boundingSphere = new THREE.Sphere(new V(-453, -79, -155), 37);
  const mist = new THREE.Points(
    mistGeo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying float strength;varying vec3 p;uniform float clock;
    void main(){
      float f=fract(position.y+clock*(.14+.1*fract(position.x)));
      p=vec3(position.x+f*(17.*fract(position.z)-4.),-88.+f*(5.+17.*position.y),position.z+f*6.);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp((1.+f)*3400./max(1.,-eye.z),1.,350.);
      strength=(1.-f)*.24*smoothstep(0.,4.,-eye.z)*mix(.37,1.,smoothstep(-474.,-450.,cameraPosition.x));
    }`,
      fragmentShader: `varying float strength;varying vec3 p;uniform float light,rainbow;uniform vec3 sun;
    void main(){
      float a=1.-smoothstep(.04,.49,length(gl_PointCoord-.5));
      float r=acos(clamp(dot(normalize(cameraPosition-p),sun),-1.,1.))-.733;
      vec3 c=vec3(.77,1.,1.1)+rainbow*exp(-1300.*r*r)*(.8+.8*cos(r*116.+vec3(0.,2.,4.)));
      gl_FragColor=vec4(c*light,strength*a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    })
  );
  mist.name = '通灵·迎面潭雾';
  mist.renderOrder = 3;
  for (const m of [mist, water, basin]) {
    m.userData.visualRole = 'skip-enhancer';
    root.add(m);
  }
  return { uniforms, mist, water, basin };
}
