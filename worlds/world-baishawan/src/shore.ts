import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { gridCell } from './geometry';
import { sampleLand } from './survey';
import { skyCode, type Climate } from './climate';
import { swash } from './surf';

export const waveCode = `
  float runup(float z,float time){return ${swash};}
  float calmAt(vec2 p){
    return (1.-smoothstep(-28.,-4.,p.x))*smoothstep(-153.,-115.,p.x)*(1.-smoothstep(51.,87.,-p.y));
  }
  float waveAt(vec2 p,float time){
    float wave=.105*sin(.77*p.y+.18*p.x+1.55*time)
      +.055*sin(1.33*p.y-.28*p.x+2.14*time)+.036*cos(2.3*p.y+.66*p.x+2.71*time);
    return mix(runup(p.x,time),wave,smoothstep(1.,12.,-p.y))*(1.-.86*calmAt(p))*breeze;
  }
`;

function shoreMaterial(climate: Climate) {
  const asphalt = new THREE.TextureLoader().load('/assets/textures/asphalt/diff.jpg');
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshLambertMaterial({ map: asphalt });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, climate.uniforms);
    const varyings = 'varying vec3 point; varying vec4 zone;\n';
    shader.vertexShader =
      varyings +
      'attribute vec4 survey;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n point=position; zone=survey;',
      );
    shader.fragmentShader =
      varyings +
      skyCode +
      waveCode +
      `
      uniform sampler2D flow;
      uniform float rain;
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 p=point.xz;
      vec3 viewRay=normalize(cameraPosition-point);
      float range=length(cameraPosition-point);
      vec3 grit=texture2D(mineral,p*.41).rgb-.5;
      vec3 drift=texture2D(mineral,p*.057).rgb-.5;
      float h=point.y-.8-flood;
      float depth=waveAt(p,seconds)-h;
      float history=max(depth,waveAt(p,seconds-.87)-h-.014);
      history=max(history,waveAt(p,seconds-1.83)-h-.032);
      float wet=smoothstep(-.22,.013,history+.021*grit.b);
      float damp=max(rain*.65,wet);
      vec2 bend=texture2D(flow,p*.2+seconds*vec2(.023,.014)).rg-.5;
      vec2 q=p+.19*bend*smoothstep(.01,.48,depth);
      float dune=sin(q.y*17.+2.5*sin(q.x*1.89+q.y)+1.4*sin(q.x*3.+q.y*1.42)+drift.y*3.);
      vec3 sand=mix(vec3(.94,.81,.64),vec3(.43,.30,.21),damp);
      sand*=1.+.38*grit.r+.13*grit.g+.22*drift.g+.021*dune;
      float shell=smoothstep(.29,.5,texture2D(mineral,p*.091).r-.5);
      sand+=shell*vec3(.34,.31,.26);
      if(depth>0.){
        vec2 flowUV=q*.19+vec2(.018,-.012)*seconds;
        float a=texture2D(flow,flowUV).b;
        float b=texture2D(flow,flowUV.yx*1.33+seconds*vec2(.028,.008)).b;
        float caustic=(a+b+3.*a*b)*(1.-cloud)*(1.-night);
        sand=mix(sand,vec3(.17,.63,.52)*(1.+.16*dune+.3*drift.y),smoothstep(0.,.85,depth));
        sand*=1.+(caustic*1.05+.13*dune)*smoothstep(.01,.2,depth)*exp(-depth*.57);
      }
      float headland=smoothstep(145.,185.,abs(p.x));
      float grass=smoothstep(11.,22.,p.y+drift.y*10.+grit.b*2.);
      grass=mix(grass,smoothstep(1.7,4.8,point.y+drift.y*2.+grit.b),headland);
      vec3 surface=mix(sand,vec3(.104,.147,.035)*(1.+grit.r+drift.g),grass);
      float trail=1.-smoothstep(1.79,2.02,zone.z+grit.g*.13);
      float basalt=smoothstep(.1,2.9,-p.y)*smoothstep(40.,53.,p.x)*(1.-smoothstep(85.,92.,p.x));
      surface=mix(surface,vec3(.12,.14,.17)*(1.+grit.r+drift.g),basalt);
      vec3 paving=mix(vec3(.69,.58,.43),vec3(.36,.32,.27),basalt)*(1.+grit.r*.28+drift.g*.19);
      if(p.x>54. && p.y<0.){
        float joint=min(abs(fract(p.x*.84)-.5),abs(fract(p.y*1.68)-.5));
        paving*=.71+.29*smoothstep(.0,.023,joint);
      }
      vec2 crossOffset=p-vec2(-25.988,43.459);
      float approach=(1.-smoothstep(1.8,1.92,abs(dot(crossOffset,vec2(.457,-.889)))))*
        (1.-smoothstep(6.65,6.8,abs(dot(crossOffset,vec2(.889,.457)))));
      surface=mix(surface,paving,max(trail,approach));
      float side=zone.x;
      float station=zone.y;
      float lane=zone.w;
      float shoulder=smoothstep(3.22,3.29,abs(side));
      float bay=smoothstep(.1,.35,abs(side)-lane);
      float white=1.-smoothstep(.048,.084,abs(abs(side)-3.25));
      white*=mix(1.,step(.6,fract(station*.42)),bay);
      white=max(white,bay*(1.-smoothstep(.045,.09,abs(lane-4.02))));
      white*=1.-step(side,0.)*smoothstep(42.,45.,station)*(1.-smoothstep(61.,63.,station));
      float dash=(1.-smoothstep(.047,.086,abs(side)))*step(.46,fract(station*.216));
      dash*=smoothstep(7.,12.,length(crossOffset))*smoothstep(17.,24.,length(p-vec2(21.,31.)));
      dash*=1.-smoothstep(.5,1.,fwidth(station));
      vec3 asphalt=texture2D(map,p*.32).rgb*1.9+.035;
      asphalt*=1.-.23*shoulder+.12*bay;
      asphalt=mix(asphalt,vec3(.13,.27,.25),bay*shoulder*.44);
      asphalt=mix(asphalt,vec3(.98,.72,.21),dash);
      asphalt=mix(asphalt,vec3(.91),white);
      asphalt*=1.+.26*grit.r+.24*drift.g-.45*rain;
      float crossing=(1.-smoothstep(1.95,2.,abs(dot(crossOffset,vec2(.457,-.889)))))*
        (1.-smoothstep(4.,4.25,abs(dot(crossOffset,vec2(.889,.457)))));
      float stripes=step(.41,fract((dot(crossOffset,vec2(.889,.457))+.25)*1.27));
      float stopBar=(1.-smoothstep(.13,.2,abs(abs(dot(crossOffset,vec2(.457,-.889)))-4.7)))*
        (1.-smoothstep(3.9,4.1,abs(dot(crossOffset,vec2(.889,.457)))));
      asphalt=mix(asphalt,vec3(.94,.93,.84),max(crossing*stripes,stopBar));
      surface=mix(surface,asphalt,1.-smoothstep(4.27,4.34,lane));
      diffuseColor.rgb=surface;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if(basalt>.0){
        vec3 rockLight=surface*mix(vec3(.52,.66,.82),vec3(.053,.089,.16),night);
        outgoingLight=mix(outgoingLight,rockLight,basalt*.51);
      }
      vec3 reflection=reflect(-viewRay,normalize(vec3(grit.x*.052,1.,grit.y*.039)));
      float sheen=pow(1.-clamp(viewRay.y,0.,1.),3.);
      float beacon=1.-smoothstep(1.2,6.,length((p-vec2(-25.99,43.46))*vec2(.86,1.)));
      outgoingLight+=night*beacon*vec3(.23,.175,.096)*surface;
      float studs=(1.-smoothstep(.06,.12,abs(abs(side)-3.49)))*(1.-smoothstep(.06,.15,abs(mod(station,6.)-3.)));
      outgoingLight+=vec3(.8,.51,.2)*night*studs*(1.-smoothstep(4.,4.3,lane))*(1.-smoothstep(32.,70.,range));
      float film=max(rain*.23,wet*(1.-smoothstep(.0,.07,depth)));
      outgoingLight=mix(outgoingLight,atmosphere(reflection),film*(.16+.66*sheen));
      #include <opaque_fragment>
    `,
        );
  };
  return mat;
}

export function axis(first: number, ranges: number[][]) {
  const values = [first];
  for (const [end, step] of ranges) {
    const start = values[values.length - 1];
    const count = Math.ceil((end - start) / step);
    for (let i = 1; i <= count; i++) values.push(start + ((end - start) * i) / count);
  }
  return values;
}

export function triangles(width: number, height: number) {
  const data = new Uint32Array((width - 1) * (height - 1) * 6);
  let cursor = 0;
  for (let j = 1; j < height; j++) {
    for (let i = 1; i < width; i++) {
      const k = j * width + i;
      data.set([k - width - 1, k - 1, k, k - width - 1, k, k - width], cursor);
      cursor += 6;
    }
  }
  return data;
}

export function buildShore(ctx: WorldRuntimeContext, climate: Climate) {
  const xs = axis(-520, [
    [-470, 6],
    [-180, 1.5],
    [-55, 1],
    [137, 0.5],
    [180, 1],
    [470, 1.5],
    [520, 6],
  ]);
  const zs = axis(-170, [
    [-86, 1.5],
    [-6, 0.75],
    [0, 0.4],
    [11, 0.4],
    [80, 0.65],
    [225, 1.5],
  ]);
  const width = xs.length;
  const vertices = new Float32Array(width * zs.length * 3);
  const survey = new Float32Array(width * zs.length * 4);
  let index = 0;
  for (const z of zs) {
    for (const x of xs) {
      const { height, route, walk, width: apron } = sampleLand(x, z);
      vertices.set([x, height, z], index);
      survey.set([route.side, route.station, walk, route.distance - apron], index / 3 * 4);
      index += 3;
    }
  }
  const faces = triangles(width, zs.length);
  ctx.physics.characterFloorY = -12;
  ctx.physics.addTerrain(vertices, faces);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setAttribute('survey', new THREE.BufferAttribute(survey, 4));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((vertices.length / 3) * 2), 2));
  geo.setIndex(new THREE.BufferAttribute(faces, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, shoreMaterial(climate));
  mesh.name = '白沙湾·沙脊与海床';
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);

  // 按实际三角形的对角线插值，水深、足迹和物理射线共享同一表面。
  return (x: number, z: number) => {
    const i = gridCell(xs, x);
    const j = gridCell(zs, z);
    const u = THREE.MathUtils.clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1);
    const v = THREE.MathUtils.clamp((z - zs[j]) / (zs[j + 1] - zs[j]), 0, 1);
    const a = j * width + i;
    const level = (k: number) => vertices[k * 3 + 1];
    return (
      level(a) * (1 - Math.max(u, v)) +
      level(a + width + 1) * Math.min(u, v) +
      Math.abs(u - v) * level(u > v ? a + 1 : a + width)
    );
  };
}
