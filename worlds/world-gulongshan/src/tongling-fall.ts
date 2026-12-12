import * as THREE from 'three';
import { V, ValleyBatch } from './tongling-forest';

const { sin, cos, PI, max, min, hypot } = Math;

export function carveValley(
  root: THREE.Group,
  material: THREE.Material,
  rand: () => number,
  ground: (x: number, z: number) => number
) {
  const geology = new ValleyBatch();
  // 谷坡连续采样，向潭底下凹。栈道与谷坡共用标高。
  const floor = (x: number, z: number) => new V(x, ground(x, z), z);
  for (let x = -262; x < -130; x += 2)
    for (let z = -202; z < 16; z += 2) {
      const a = floor(x, z),
        b = floor(x + 2, z),
        c = floor(x + 2, z + 2),
        d = floor(x, z + 2);
      const wet = a.y < -13.5;
      const tone = 0.56 + 0.19 * sin(x * 0.48 + z * 0.1) + 0.13 * cos(z * 0.81) + rand() * 0.16;
      geology.quad(a, b, c, d, wet ? 0x245752 : 0x526436, tone);
    }
  // 峡谷的内壁、后脊和崖顶共用剖面，瀑口留出凹槽，底部向后退让栈道。
  const rim = [
    [-131, -23, 7],
    [-149, -15, 16],
    [-189, -16, 38],
    [-216, -55, 64],
    [-237, -96, 51],
    [-241, -131, 83],
    [-226, -161, 91],
    [-213, -166, 86],
    [-208, -163, 78],
    [-196, -163, 78],
    [-188, -165, 85],
    [-167, -155, 80],
    [-154, -126, 62],
    [-139, -98, 35],
    [-136, -58, 23],
    [-132, -44, 9],
  ];
  const layers = [-18, -12, -9, -6, -3, 0, 4, 10, 17, 26, 35, 48, 62, 70, 78];
  let prev: THREE.Vector3[] = [];
  for (let k = 1; k < rim.length; k++) {
    const [x0, z0, h0] = rim[k - 1],
      [x1, z1, h1] = rim[k];
    const n = Math.ceil(hypot(x1 - x0, z1 - z0) / 2.3);
    for (let i = k === 1 ? 0 : 1; i <= n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t,
        z = z0 + (z1 - z0) * t;
      const cascade = z < -160 && Math.abs(x + 202) < 6.1;
      const high =
        h0 + (h1 - h0) * t + (cascade ? 0 : 2 * sin(x + z) + 2.1 * sin(x * 0.42 - z * 0.11));
      const slope = new V(-z1 + z0, 0, x1 - x0).normalize();
      const rib = sin(x * 1.7 - z) * 1.25 + cos(z * 0.7 + x * 0.26) * 1.85;
      const row = layers.map((alt, j) => {
        const y = -18 + ((alt + 18) * (high + 18)) / 96;
        const notch = (sin(alt * 0.56) + cos(alt * 0.25)) * 1.2;
        const lip = z < -155 && x > -218 && x < -179;
        const offset = lip
          ? y < -6
            ? rand() * 0.9
            : y < 2
              ? 7 + rand()
              : 3 + rib * 0.5 + rand() * 1.2
          : rib + notch + rand() * 1.35;
        const p = new V(x, y, z).addScaledVector(
          slope,
          cascade && j === layers.length - 1 ? 0 : offset
        );
        if (j > 0 && j < layers.length - 1) p.y += sin(x * 0.29 + z * 0.1) + rand() * 0.74;
        return p;
      });
      const top = row[row.length - 1];
      row.push(
        top
          .clone()
          .addScaledVector(slope, -9)
          .add(new V(0, cascade ? -0.3 : rand() * 5, 0))
      );
      row.push(top.clone().addScaledVector(slope, -15).setY(-17));
      // 入口东侧为停车坪，山脊背坡不能越过 x=-130 的护栏。
      // 沿谷口压缩整个剖面，保留崖顶到坡脚的连续连接。
      if (x > -160 && z > -112) {
        for (const v of row) {
          if (v.x > -134) v.x = -134 + 3.25 * Math.tanh((v.x + 134) / 3.25);
        }
      }
      if (prev.length) {
        for (let j = 1; j < row.length; j++) {
          const p = row[j],
            y = p.y;
          const green =
            j === row.length - 2 ||
            (!cascade &&
              y > 2 &&
              sin(x * 0.23 + z * 0.75 + y * 0.09) + cos(z * 0.45 + x * 0.72) > -0.1);
          const tone =
            (0.61 + 0.09 * cos(x * 0.19 + z * 0.22) + 0.12 * rand() + 0.05 * sin(j * 2.9)) *
            (0.77 + (0.7 * j) / row.length);
          geology.quad(
            prev[j - 1],
            row[j - 1],
            p,
            prev[j],
            green ? 0x476958 : y < -4 || cascade ? 0x384d50 : 0x637577,
            tone
          );
          if (green && j < row.length - 1 && rand() < 0.89) {
            const shrub = p.clone().addScaledVector(slope, 0.58);
            const s = 0.9 + rand() * 2.75;
            geology.solid(
              shrub,
              new V(s, s * 0.67, s),
              j % 2 ? 0x385f52 : 0x587961,
              0.65 + rand() * 0.69,
              true
            );
            if (j % 3 === 0) {
              const end = shrub.clone().addScaledVector(slope, s * 0.7);
              end.y -= rand() * 7 + 1;
              geology.stem(shrub, end, 0.16, 0x4b7131, 0.03, 3);
            }
          }
        }
      }
      prev = row;
    }
  }
  // 两道向内伸出的岩脊形成先窄后宽的视野。
  for (const [x, z, r, h] of [
    [-191, -57, 14, 37],
    [-181, -65, 8, 26],
    [-174, -67, 5, 14],
    [-180, -93, 9, 28],
    [-176, -100, 5, 17],
    [-154, -99, 4.7, 17],
    [-199, -91, 13, 27],
  ]) {
    const low = ground(x, z) - 2;
    for (let i = 0; i < 12; i++) {
      const a = (i * PI) / 6,
        dx = cos(a) * r * 0.45,
        dz = sin(a) * r * 0.45;
      const tall = h * (0.66 + rand() * 0.37);
      const p = new V(x + dx, low + tall * 0.38, z + dz);
      geology.solid(
        p,
        new V(0.68 * r, tall * 0.73, 0.68 * r),
        i % 2 ? 0x495654 : 0x566451,
        0.65 + rand() * 0.48,
        true
      );
      p.y += tall * 0.61;
      geology.solid(
        p,
        new V(0.48 * r, r * 0.37, 0.55 * r),
        i % 2 ? 0x355834 : 0x588a45,
        0.72 + rand() * 0.4,
        true
      );
    }
  }
  for (let i = 0; i < 178; i++) {
    const a = (PI * 2 * i) / 178,
      r = 1 + sin(a * 9) * 0.05;
    const x = -202 + cos(a) * 28 * r,
      z = -139 + sin(a) * 22 * r;
    if ((x > -190 && x < -182) || (z > -158 && z < -150)) continue;
    const size = 0.45 + rand() * 1.72;
    geology.solid(
      new V(x, -12.25, z),
      new V(size, size * 0.9, size),
      0x476861,
      0.46 + rand() * 0.7,
      true
    );
  }
  return geology.mesh(root, '通灵·天坑层理与溪床', material);
}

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
  };
  const curtain = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform float clock;
      varying vec2 st;
      varying vec3 pos;
      void main(){
        st=uv; pos=position;
        float f=1.-uv.y;
        pos.x+=f*(.45*sin(clock*1.4+uv.y*7.)+.27*sin(uv.y*17.-clock*1.8));
        pos.z+=f*(.42*sin(uv.x*42.+clock*.65)+.35*cos(clock+uv.y*9.));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }
    `,
    fragmentShader: `
      uniform float clock,light;
      varying vec2 st;
      varying vec3 pos;
      ${noise}
      void main(){
        float drop=sqrt(max(0.,1.-st.y));
        float x=st.x+.013*sin(st.y*13.+clock*1.4)+.01*sin(st.y*23.-clock);
        float edge=smoothstep(.0,.13,min(x,1.-x));
        float strands=field(vec2(x*24.,drop*3.-clock*.66));
        float stripes=field(vec2(x*83.,drop*36.-clock*7.9));
        float spray=field(vec2(x*134.,drop*108.-clock*24.));
        float core=.46*strands+.32*stripes+.22*spray;
        float gap=1.-.83*smoothstep(.2,.255,x)*(1.-smoothstep(.26,.305,x));
        float body=edge*gap*smoothstep(.16,.62,core+.13*st.y);
        float foam=1.-smoothstep(.0,.065,st.y);
        vec3 color=mix(vec3(.14,.42,.54),vec3(1.58,1.77,1.78),smoothstep(.14,.82,core+foam*.18));
        gl_FragColor=vec4(color*light,clamp(body+foam*edge*.23,0.,.98));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const curtainGeo = new THREE.PlaneGeometry(1, 1, 36, 49);
  const pos = curtainGeo.getAttribute('position'),
    uv = curtainGeo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const f = 1 - uv.getY(i),
      t = uv.getX(i) - 0.5;
    pos.setXYZ(
      i,
      -202 + t * (12 + 11 * f) + sin(f * 5) * 0.6,
      78 - 90.4 * f,
      -163.7 + 18 * Math.sqrt(f) + 0.44 * sin(t * 17) + 1.4 * t
    );
  }
  const water = new THREE.Mesh(curtainGeo, curtain);
  water.name = '通灵·单级飞瀑';
  water.renderOrder = 2;
  const basinGeo = new THREE.CircleGeometry(1, 72);
  basinGeo
    .scale(28.8, 22.4, 1)
    .rotateX(-PI / 2)
    .translate(-202, -12, -139);
  const basin = new THREE.Mesh(
    basinGeo,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 p;
      void main(){
        p=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform float clock,light;
      varying vec3 p;
      ${noise}
      void main(){
        vec2 d=p.xz+vec2(202.,146.);
        float w=field(p.xz*vec2(.7,2.7)+clock*.62);
        float r=length(d*vec2(.47,1.))+.33*w;
        float wave=.5+.5*sin(6.*r-clock*4.4+w*6.);
        float froth=1.-smoothstep(.6,6.,r-1.2*w);
        float glint=smoothstep(.74,.99,w)*wave*.6;
        float reflect=1.-smoothstep(1.,12.,abs(d.x+w*3.-1.5));
        vec3 col=mix(vec3(.018,.142,.137),vec3(.07,.36,.31),w*.58+wave*.14);
        col+=vec3(.38,.53,.68)*reflect*(.2+w*.52)+glint*.61;
        gl_FragColor=vec4(light*mix(col,vec3(.94,1.2,1.3),froth*(.54+.46*w)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
  );
  basin.name = '通灵·鸳鸯潭';
  const mistGeo = new THREE.BufferGeometry();
  const points = [];
  for (let i = 0; i < 128; i++)
    points.push(-202 + (rand() - 0.5) * 23, rand(), -146 + rand() * 7 - 3);
  mistGeo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const mist = new THREE.Points(
    mistGeo,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      varying float strength;
      varying vec3 p;
      uniform float clock;
      void main(){
        float f=fract(position.y+clock*(.17+.08*fract(position.x)));
        p=vec3(position.x+f*3.,-12.+f*(4.+9.*position.y),position.z+f*6.);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((1.+f)*2400./max(1.,-eye.z),1.,340.);
        strength=(1.-f)*.36;
      }
    `,
      fragmentShader: `
      varying float strength;
      varying vec3 p;
      uniform float light,rainbow;
      void main(){
        float a=1.-smoothstep(.08,.49,length(gl_PointCoord-.5));
        float r=length((p.xy-vec2(-202.,-14.))*vec2(.72,1.));
        vec3 c=vec3(.77,1.,1.1)+rainbow*(.6+.6*cos(r*1.5+vec3(0.,2.,4.)));
        gl_FragColor=vec4(c*light,strength*a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    })
  );
  mist.name = '通灵·潭雾';
  mist.renderOrder = 3;
  mistGeo.boundingSphere = new THREE.Sphere(new V(-202, -6, -146), 24);
  for (const m of [mist, water, basin]) {
    m.userData.visualRole = 'skip-enhancer';
    root.add(m);
  }
  return { uniforms, mist, water, basin };
}
