import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { Shapes } from './geometry';

// 生成带长纤维和深浅年轮的灰度木纹，靠重复采样和 mipmap 控制远景闪烁。
export function woodGrain() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#dddddd';
  pen.fillRect(0, 0, 1024, 512);
  let seed = 171;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let row = 0; row < 1350; row++) {
    const y = random() * 512;
    const offset = random() * 6;
    pen.strokeStyle = random() < 0.52 ? 'rgba(60,60,60,.19)' : 'rgba(255,255,255,.54)';
    pen.lineWidth = row % 21 ? 0.35 + random() : 2 + random() * 4;
    pen.beginPath();
    for (let x = 0; x <= 1024; x += 4) {
      const t = (x * Math.PI) / 512;
      const arc = Math.sin(t + y * 0.042) * 4 + Math.sin(3 * t + y * 0.09) * 1.3;
      const knot = 13 * Math.exp(-((x - 410) ** 2 / 12800 + (y - 210) ** 2 / 1400));
      pen.lineTo(x, y + arc + knot + 0.52 * Math.sin(t * 6 + offset) + random() * 0.45);
    }
    pen.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// 使用物体局部坐标让纹理跟随移门。墙板顺竖纹，地板顺横纹。
export function finishWood(ctx: WorldRuntimeContext, mesh: ReturnType<Shapes['mount']>, grain: THREE.Texture) {
  const night = { value: 0 };
  const crop = mesh.onBeforeRender;
  mesh.onBeforeRender = (...args) => {
    crop.call(mesh, ...args);
    night.value = ctx.getEnvironmentSnapshot().nightFactor;
  };
  mesh.material.customProgramCacheKey = () => 'bsw-wood-grain';
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: grain };
    shader.uniforms.nightMix = night;
    shader.vertexShader =
      'varying vec3 localPoint; varying vec3 faceDir;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPoint=position; faceDir=normal;',
      );
    shader.fragmentShader =
      `
      varying vec3 localPoint;
      varying vec3 faceDir;
      uniform sampler2D grainMap;
      uniform float nightMix;
      float contact(vec2 delta, vec2 size) {
        return 1. - smoothstep(0.,.36,length(max(abs(delta)-size,vec2(0.))));
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 q=localPoint-vec3(-210.,2.3,822.);
      vec3 n=abs(faceDir);
      vec2 uvWood=n.y>.65 ? q.xz : vec2(q.y,n.x>.65 ? q.z : q.x);
      float fiber=texture2D(grainMap,uvWood/vec2(3.7,.98)).r;
      float wood=step(vColor.g*1.36,vColor.r)*step(vColor.b,vColor.g);
      float grain=mix(1.,clamp(1.+(fiber-.84)*.98,.64,1.22),wood);
      float deckMask=1.-smoothstep(.01,.09,abs(q.y));
      float shade=1.;
      if (abs(q.x)<6.55 && abs(q.z)<7.1) {
        float foot=contact(q.xz-vec2(-3.25,.65),vec2(1.28,1.23));
        foot+=contact(vec2(abs(q.x)-3.28,q.z-5.71),vec2(.54,.95));
        foot+=contact(q.xz-vec2(-3.26,-3.32),vec2(1.24,.74));
        foot+=contact(q.xz-vec2(3.,-4.34),vec2(1.43,.4));
        foot+=1.-smoothstep(.38,.93,length(q.xz-vec2(3.,.3)));
        foot+=contact(vec2(abs(q.x)-2.8,q.z+6.52),vec2(.1));
        shade-=deckMask*.64*min(1.,foot);
        shade*=.7+.3*smoothstep(0.,.44,abs(q.y-3.));
        if (abs(q.z+5.)<.25) shade*=.72+.28*smoothstep(0.,.6,q.y);
      }
      float sky=.30+.09*n.y;
      if(vColor.g>vColor.r*1.12) sky+=.16;
      vec3 bounce=vec3(1.,.96,.88)*mix(sky,.082,nightMix);
      float lantern=length(vec2(abs(q.x)-1.62,q.y-1.68));
      float halo=(1.-smoothstep(.12,1.5,lantern))*(1.-smoothstep(.13,1.,abs(q.z+5.18)));
      bounce+=vec3(1.,.51,.19)*halo*(.14+1.9*nightMix);
      outgoingLight=(outgoingLight+diffuseColor.rgb*bounce)*shade*grain;
      #include <opaque_fragment>
    `,
      );
  };
}

export function cushion(batch: Shapes, center: Vec3Tuple, size: Vec3Tuple, color: number, pillow = false) {
  const [w, h, d] = size;
  const geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(0.12, h * 0.48));
  const points = geo.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i) / w,
      z = points.getZ(i) / d,
      y = points.getY(i);
    const crown = (1 - 4 * x * x) * (1 - 4 * z * z);
    const crease = Math.cos(23 * x + 4 * z) * Math.pow(Math.abs(z) * 2, 5);
    if (y > 0) points.setY(i, y + h * ((pillow ? 0.34 : 0.08) * crown + 0.05 * crease));
  }
  batch.solid(geo, center, color);
}

// 从玻璃反射方向投向室内窗框，斜视可见天空和梁柱，俯视保留鱼群。
export function glassPane(ctx: WorldRuntimeContext) {
  const daylight = { value: 1 };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { daylight },
    vertexShader: `
      varying vec3 spot;
      varying vec2 coord;
      void main(){
        coord=uv;
        spot=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);
      }`,
    fragmentShader: `
      varying vec3 spot;
      varying vec2 coord;
      uniform float daylight;
      void main(){
        vec3 ray=reflect(normalize(spot-cameraPosition),vec3(0.,1.,0.));
        float fresnel=pow(1.-abs(ray.y),3.);
        vec3 hit=spot+ray*(822.5-spot.z)/max(.01,ray.z);
        float frame=1.-smoothstep(.04,.09,abs(abs(hit.x+150.)-2.69));
        float sky=smoothstep(.04,.22,ray.z)*(1.-smoothstep(4.98,5.54,hit.y))*(1.-frame);
        sky*=1.-smoothstep(4.08,4.3,abs(hit.x+150.));
        float bevel=smoothstep(.481,.496,max(abs(coord.x-.5),abs(coord.y-.5)));
        vec3 color=mix(vec3(.055,.16,.15),vec3(.64,.89,1.),sky);
        gl_FragColor=vec4(mix(color,vec3(.74,.98,.94),bevel)*(.32+.68*daylight),
          .073+.46*fresnel+.14*sky+.43*bevel);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.4), material);
  mesh.onBeforeRender = () => {
    daylight.value = 1 - ctx.getEnvironmentSnapshot().nightFactor;
  };
  return mesh;
}
