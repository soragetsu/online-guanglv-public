import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import { axis, triangles, waveCode } from './shore';
import { skyCode, type Climate } from './climate';
import pier from './pier.json';
import { seaLevel } from './survey';

// 只绘制岸上可见的反射物，海床和水面不参加第二次渲染。
export const reflectedLayer = 6;

export function buildWater(ctx: WorldRuntimeContext, ground: Ground, climate: Climate) {
  const xs = axis(-1600, [
    [-480, 35],
    [-235, 3],
    [-135, 3],
    [145, 0.7],
    [480, 3],
    [1600, 35],
  ]);
  const zs = axis(-1600, [
    [-162, 24],
    [-80, 1.6],
    [-10, 0.64],
    [6, 0.24],
  ]);
  const vertices = new Float32Array(xs.length * zs.length * 3);
  const bottom = new Float32Array(xs.length * zs.length);
  let count = 0;
  for (const z of zs) {
    for (const x of xs) {
      vertices.set([x, seaLevel, z], count * 3);
      bottom[count++] = ground(x, z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute('bed', new THREE.BufferAttribute(bottom, 1));
  geometry.setIndex(new THREE.BufferAttribute(triangles(xs.length, zs.length), 1));

  const mirror = new THREE.PerspectiveCamera();
  const target = new THREE.WebGLRenderTarget(640, 360);
  const projection = new THREE.Matrix4();
  const fish = pier.huts[0];
  const uniforms = {
    fishWindow: { value: new THREE.Vector2(fish.center[0]+3.34*fish.front[0],-fish.center[1]-3.34*fish.front[1]) },
    ...climate.uniforms,
    mirrorMatrix: { value: projection },
    coast: { value: target.texture },
    reflectCoast: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float seconds,breeze,flood;
      attribute float bed;
      varying vec3 surface;
      varying float depth;
      ${waveCode}
      void main(){
        surface=position;
        surface.y+=flood+waveAt(position.xz,seconds);
        depth=surface.y-bed;
        gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
      }`,
    fragmentShader:
      skyCode +
      waveCode +
      `
      uniform sampler2D flow, coast;
      uniform mat4 mirrorMatrix;
      uniform float reflectCoast;
      uniform vec2 fishWindow;
      uniform vec3 walker;
      uniform vec4 wake, impacts[2];
      varying vec3 surface;
      varying float depth;
      void main(){
        vec2 p=surface.xz;
        float t=seconds;
        float d=max(0.,depth);
        float dist=length(cameraPosition-surface);
        vec3 eye=normalize(cameraPosition-surface);
        float calm=calmAt(p);
        vec2 wind=texture2D(flow,p*.051+t*vec2(.014,-.016)).rg-.5;
        vec3 ripple=texture2D(flow,p*.217+t*vec2(-.046,.018)).rgb;
        vec2 tiny=texture2D(flow,p.yx*.63+t*vec2(.04,.051)).rg-.5;
        vec2 slope=(wind*.26+(ripple.rg-.5)*.17+tiny*.084)*breeze*(1.-.61*calm);
        slope.y+=.067*cos(.77*p.y+.18*p.x+1.55*t)*(1.-calm);
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),4.);
        vec3 ray=reflect(-eye,n);
        ray.y=abs(ray.y);
        vec3 reflected=atmosphere(ray);
        if(reflectCoast>.5){
          vec4 clip=mirrorMatrix*vec4(p.x,.8+flood,p.y,1.);
          vec2 uv=clip.xy/clip.w*.5+.5+slope*vec2(.11,.24);
          if(min(uv.x,uv.y)>0. && max(uv.x,uv.y)<1.){
            vec4 detail=texture2D(coast,uv);
            reflected=mix(reflected,detail.rgb,detail.a);
          }
        }
        float cloudBed=texture2D(mineral,p*.024).g-.5;
        vec3 tint=mix(vec3(.16,.85,.72),vec3(.004,.398,.401),smoothstep(.1,1.94,d+cloudBed*.65));
        tint=mix(tint,vec3(.004,.15,.27),smoothstep(1.6,6.,d));
        tint*=1.+.87*slope.y+.34*cloudBed;
        tint=mix(tint,vec3(.061,.21,.246),cloud*.82);
        tint=mix(tint,vec3(.044,.135,.20),amber*.85);
        tint=mix(tint,vec3(.001,.013,.033),night);
        vec3 color=mix(tint,reflected,.075+(.33+.38*max(amber,calm))*fresnel);
        vec3 halfVec=normalize(eye+sunRay);
        float shine=pow(max(0.,dot(n,halfVec)),920.);
        color+=shine*mix(vec3(2.8,2.1,1.43),vec3(.32,.62,1.12),night)*(1.-cloud);
        float sandAlpha=mix(.1,.99,smoothstep(0.,1.47,d));
        float alpha=mix(sandAlpha,1.,.36*fresnel+.38*amber);
        // 只有俯看观鱼窗时降低反射层遮盖，正常海面保持原有水深表现。
        float glass = (1.-smoothstep(1.4,3.4,distance(p,fishWindow)))*(1.-smoothstep(2.,6.,distance(cameraPosition.xz,fishWindow)));
        alpha=mix(alpha,.21,glass);
        float foam=0.;
        if(dist<180.){
          vec3 cells=texture2D(flow,p*.51+vec2(.016*t,-.15*t)).rgb;
          float bubbles=clamp(.33+cells.b+.63*ripple.b+.53*wind.g,.07,1.);
          float front=d+.053*wind.x+.021*tiny.y;
          float crest=sin(1.61*p.y+.49*sin(.59*p.x)+t*2.55+wind.y*1.31);
          float push=smoothstep(-.04,.035,runup(p.x,t)-runup(p.x,t-.45));
          foam=(1.-smoothstep(.005,.081,abs(front-.044)))*(.31+.69*push);
          foam+=smoothstep(.67,1.,crest)*(1.-smoothstep(.47,1.32,d))*(.8+wind.x);
          float reef=smoothstep(43.,59.,p.x)*(1.-smoothstep(86.,98.,p.x))*smoothstep(0.,6.,-p.y);
          foam+=reef*(1.-smoothstep(.35,2.,d))*smoothstep(.18,.61,ripple.r+wind.x);
          float pool=smoothstep(85.,93.,p.x)*(1.-smoothstep(128.,135.,p.x))*smoothstep(-31.,-24.,p.y);
          foam*=bubbles*(1.-.68*calm)*(1.-.86*pool);
          float pulse=fract(t*2.1);
          float ring=abs(distance(p,walker.xy)+.041*tiny.x-.17-.61*pulse);
          // 喷流的实际入水点随上一瞬间的板姿移动。中心翻白，外围水纹碎裂。
          for(int i=0;i<2;i++){
            vec4 hit=impacts[i];
            if(hit.w>0. && distance(p,hit.xz)<2.4){
              float radius=length(p-hit.xz+.26*wind+.16*tiny);
              float wash=1.-smoothstep(.04,1.33,radius);
              float lace=smoothstep(.15,.84,ripple.b+cells.r*.32+tiny.y*.42);
              float ring=smoothstep(.43,.99,sin(17.*radius-9.*t+tiny.y*2.));
              foam+=hit.w*(wash*(.31+lace)+.48*ring*lace*(1.-smoothstep(.4,2.15,radius)));
              color+=vec3(.05,.27,.23)*wash*hit.w*(1.-night);
            }
          }
          if(wake.w<0.) {
            foam+=walker.z*(1.-smoothstep(.01,.09,ring))*(1.-pulse);
          }else if(distance(p,wake.xy)<6.){
            vec2 aft=vec2(sin(wake.z),cos(wake.z));
            vec2 offset=p-wake.xy+tiny*.16;
            float trail=dot(offset,aft);
            float width=abs(dot(offset,vec2(-aft.y,aft.x)));
            float edge=width-.28-max(trail,0.)*.23;
            float wash=(1.-smoothstep(.02,.39,abs(edge)))*smoothstep(-.5,.41,trail)*(1.-smoothstep(.1,5.,trail));
            float waves=sin(15.*length(offset)-6.*t+tiny.y);
            float waveCrest=smoothstep(.68,1.,waves)*(1.-smoothstep(.16,1.6,length(offset)));
            float lace=smoothstep(.26,.77,ripple.b+.34*tiny.x+.19*wind.y);
            float wakeFoam=(.39*waveCrest+wash*wake.w)*lace;
            foam+=wakeFoam*.7;
            color+=night*vec3(.01,.84,1.)*wakeFoam;
          }
        }
        foam=clamp(foam,0.,1.);
        color=mix(color,vec3(.96,1.01,1.04)*(1.-night*.88-cloud*.35),foam);
        color=mix(color,atmosphere(vec3(0.,0.,-1.)),smoothstep(147.,570.,dist)*.62);
        gl_FragColor=vec4(color,mix(alpha,1.,foam)*smoothstep(0.,.014,d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(geometry, material);
  water.name = '白沙湾·潮线与静湾反射';
  water.renderOrder = 2;
  ctx.scene.add(water);

  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const direction = new THREE.Vector3();
  const clear = new THREE.Color();
  water.onBeforeRender = (renderer, scene, camera) => {
    uniforms.reflectCoast.value = 0;
    if (camera !== ctx.camera || ctx.quality.shaderLod === 'mobile') return;
    const level = seaLevel + uniforms.flood.value;
    if (camera.position.y <= level) return;
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.position.copy(camera.position);
    mirror.position.y = 2 * level - camera.position.y;
    camera.getWorldDirection(direction);
    direction.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(direction.add(mirror.position));
    mirror.updateMatrixWorld();
    mirror.layers.set(reflectedLayer);
    projection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    // 斜近裁面贴合实时水位。否则水下岩根会从镜像相机前方一直铺向地平线。
    plane.setComponents(0, 1, 0, -level).applyMatrix4(mirror.matrixWorldInverse);
    clip.set(...plane.normal.toArray(), plane.constant);
    corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
    clip.multiplyScalar(2 / clip.dot(corner));
    const matrix = mirror.projectionMatrix.elements;
    matrix[2] = clip.x;
    matrix[6] = clip.y;
    matrix[10] = clip.z + 1;
    matrix[14] = clip.w;
    const background = scene.background;
    const previous = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try {
      renderer.shadowMap.autoUpdate = false;
      scene.background = null;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, mirror);
      uniforms.reflectCoast.value = 1;
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(clear, alpha);
      renderer.shadowMap.autoUpdate = shadows;
      scene.background = background;
    }
  };
  return () => target.dispose();
}
