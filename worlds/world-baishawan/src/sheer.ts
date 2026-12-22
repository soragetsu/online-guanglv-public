import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';

// 两片纱共用一条轨道。帘头固定，下缘受风；收帘时褶距缩短，腰部束紧。
export function sheer(ctx: WorldRuntimeContext, side: number, origin: Vec3Tuple) {
  const uniforms = {
    breeze: { value: 0 },
    gathered: { value: 0 },
    hand: { value: side },
    daylight: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform float breeze,gathered,hand;
      varying vec2 thread;
      varying float lightFold;
      void main(){
        float u=uv.x, y=uv.y, hem=1.-y;
        float phase=u*52.+1.46*sin(u*17.+hand)+.76*sin(u*31.+y*.95)+.58*hem;
        float wind=sin(breeze*1.37+hand+u*3.)+.33*cos(breeze*2.12+u*7.);
        float waist=exp(-pow(abs(y-.42)*5.,2.));
        float width=mix(4.87, .82-.45*waist+.28*hem,gathered);
        float fold=sin(phase)+.24*cos(phase*2.+y*2.);
        vec3 p=vec3(hand*(4.71-width*u),.07+y*2.94,0.);
        p.x+=hand*u*hem*hem*(.065*wind+.16*gathered);
        p.y+=hem*(.018*fold+.018*sin(phase*.37)+.035*wind*wind);
        p.z=(.115-.04*gathered)*fold+.12*hem*wind+.23*sin(y*3.14159)*(.48+.52*wind);
        lightFold=.52+.34*sin(phase+.57)+.12*sin(phase*2. + .7);
        thread=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 thread;
      varying float lightFold;
      uniform float daylight,gathered;
      void main(){
        float seam=max(1.-smoothstep(.011,.014,1.-thread.x),1.-smoothstep(.018,.022,thread.y));
        float pleat=clamp(lightFold,0.,1.);
        float a=.24+.34*pleat+.23*gathered+.21*seam;
        vec3 linen=mix(vec3(.54,.59,.61),vec3(1.,.98,.91),pleat);
        linen*=mix(vec3(.28,.20,.14),vec3(1.08),daylight);
        gl_FragColor=vec4(linen,min(.94,a));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 128, 14), material);
  mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(side * 2.4, 1.5, 0), 3.3);
  mesh.renderOrder = 4;
  mesh.position.set(...origin);
  ctx.scene.add(mesh);
  return (dt: number, open: number) => {
    uniforms.breeze.value += dt;
    uniforms.gathered.value = open;
    uniforms.daylight.value = 1 - ctx.getEnvironmentSnapshot().nightFactor;
  };
}
