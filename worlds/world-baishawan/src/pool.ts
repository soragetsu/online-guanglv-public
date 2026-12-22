import { optics, type Surf } from './surf';
import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import pier from './pier.json';
import { seaLevel } from './survey';


const [west, south, east, north] = pier.saltPool;
export const halfWidth = (east - west) / 2;
export const halfLength = (north - south) / 2;
export const center = (west + east) / 2;
export const poolZ = -(south + north) / 2;
export const water = seaLevel + 3.71 + .074;

export function buildPool(ctx: WorldRuntimeContext, surf: Surf) {
  const clock = { value: 0 };
  const shadow = { value: new THREE.Vector3(30, 30, 0) };
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(east - west, north - south).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { clock, shadow, ...surf },
      vertexShader: `
        varying vec2 p;
        void main() {
          p=position.xz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: optics + `
        varying vec2 p;
        uniform float clock;
        uniform vec3 shadow;
        void main() {
          vec2 bend=refraction(p);
          vec2 q=p+bend*.085;
          float light=smoothstep(-8.,7.,q.x+.7*sin(.45*q.y));
          vec3 rgb=mix(vec3(.026,.32,.38),vec3(.18,.75,.68),light);
          rgb+=vec3(.24,.43,.38)*caustics(q,bend)*(.45+light);
          vec2 tile = abs(fract(q * 3.) - .5);
          rgb *= 1. - .19 * smoothstep(.47,.50,max(tile.x,tile.y));
          float stair = (1.-smoothstep(1.39,1.48,abs(q.x)))*(1.-smoothstep(-6.6,-6.45,q.y));
          float stripe = smoothstep(.86,.98,fract((q.y+8.5)*3.));
          rgb = mix(rgb,vec3(.69,.83,.67)+.23*stripe,stair*(.67-.26*(q.y+8.5)));
          vec2 d=p-shadow.xy;
          float a=shadow.z;
          vec2 body=mat2(cos(a),sin(a),-sin(a),cos(a))*(d-vec2(.25,.22));
          rgb*=.56+.44*smoothstep(.42,1.18,length(body*vec2(2.6,1.)));
          rgb+=.24*smoothstep(.92,1.,cos(length(d)*22.-clock*4.))*max(0.,1.-length(d)*.52);
          float palms = length(vec2(abs(body.x)-.43, body.y+.08));
          rgb += vec3(.12,.26,.25)*smoothstep(.7,1.,cos(palms*36.-clock*6.))*(1.-smoothstep(.06,.65,palms));
          vec2 reflected = p + bend*.35;
          float rim = abs(reflected.y);
          float frame = abs(abs(reflected.x)-4.);
          rgb += vec3(.24,.2,.14)*(1.-smoothstep(.08,.26,frame))*smoothstep(5.,13.,rim);
          vec2 lamp = vec2(abs(p.x)-7.93, mod(p.y+2.,4.)-2.);
          rgb += vec3(.4,.65,.55)*exp(-3.2*length(lamp));
          gl_FragColor=vec4(rgb,1.);
          #include <colorspace_fragment>
        }`,
    }));
  surface.position.set(center, water, poolZ);
  ctx.scene.add(surface);
  return { clock, shadow };
}
