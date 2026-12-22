import { optics, swashAt, tideOffset, type Surf } from './surf';
import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { SEA, shoreX } from './layout';
import { xs, zs, type Ground } from './terrain';
import { cropRows, gridCell, Shapes } from './geometry';

// 振幅、X/Z 空间频率、角速度。正相速向岸推进，CPU 和顶点着色器用同一组系数。
const waves = [
  [0.099, 0.43, 0.086, 1.27],
  [0.044, 0.71, -0.21, 1.76],
  [0.021, 1.24, 0.53, 2.2],
] as const;

function vertexHeight(x: number, z: number, depth: number, seconds: number, strength: number, tide: number) {
  const { smoothstep, lerp } = THREE.MathUtils;
  const shelter = (1 - smoothstep(x, -95, 145)) * smoothstep(z, 515, 635) * (1 - smoothstep(z, 1120, 1240));
  const phase = z + .69 * Math.max(0, x - 150) + .81 * Math.min(0, x + 30);
  const phaseX = x + .12 * z + 1.4 * Math.sin(z * .073);
  let wave = 0;
  for (const [a, kx, kz, speed] of waves) {
    wave += a * Math.sin(phaseX * kx + z * kz + speed * seconds);
  }
  const offshore = smoothstep(depth, 1.8, 7);
  wave = lerp(wave, .19 * Math.sin(.077 * x + .033 * z + .83 * seconds), offshore);
  const wash = 1 - smoothstep(depth, .07, .62);
  if (wash > 0) wave = lerp(wave, swashAt(phase, seconds), wash);
  return SEA + tideOffset(x, z, tide) + strength * (1 - .8 * shelter) * wave;
}

const displacement = waves.map(([a, kx, kz, speed]) =>
  `${a} * sin(dot(vec2(phaseX,position.z), vec2(${kx}, ${kz})) + ${speed} * tideTime)`).join(' + ');

// 海床真实高程随水网格上传，内湾和外海共用连续波面。
function oceanGrid(ground: Ground, mobile: boolean) {
  const vertices: number[] = [], indices: number[] = [], depths: number[] = [];
  // 共用海床节点和对角线，避免水深插值跨过陡岸。主滩额外细分。
  const offsets = xs.filter(x => x >= -800 && x <= 1800);
  for (let x = -8; x < 80; x += mobile ? 2 : 1) {
    if (!offsets.includes(x)) offsets.push(x);
  }
  offsets.sort((a, b) => a - b);
  for (let x = 1900; x <= 3800; x += 100) offsets.push(x);
  const rows = [...zs];
  for (let z = 1800; z <= 2900; z += 50) {
    rows.unshift(-z);
    rows.push(z);
  }
  const starts: number[] = [];
  const width = offsets.length;
  for (const z of rows) {
    for (const x of offsets) {
      const i = vertices.length / 3;
      vertices.push(x, SEA, z);
      depths.push(Math.abs(z) > 1750 || x > 2700 ? 12 : SEA - ground(x, z));
      if (i >= width && i % width &&
        Math.max(depths[i - width - 1], depths[i - width], depths[i], depths[i - 1]) > -.8) {
        indices.push(i - width - 1, i - 1, i, i, i - width, i - width - 1);
      }
    }
    starts.push(indices.length);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('waterDepth', new THREE.Float32BufferAttribute(depths, 1));
  geometry.setIndex(indices);
  return { geometry, rows, offsets, starts };
}

export function createSea(ctx: WorldRuntimeContext, ground: Ground, surf: Surf) {
  const uniforms = {
    wader: { value: new THREE.Vector3() },
    ...surf, sun: { value: new THREE.Vector3() }, darkness: { value: 0 },
    clouds: { value: 0 }, sunset: { value: 0 }, mobileSea: { value: 0 },
  };
  const declarations = optics + `
    uniform vec3 sun;
    uniform float darkness, clouds, sunset, mobileSea;
    uniform vec3 wader;
    varying vec3 seaPoint;
    varying float bedDepth;
  `;
  // 浅水叠在海床和浸水物体上，深水完全吸收底色。
  const material = new THREE.MeshBasicMaterial({ transparent: true });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'attribute float waterDepth;\n' + declarations + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      bedDepth = waterDepth;
      float phaseX = position.x + .12*position.z + 1.4*sin(position.z*.073);
      float longWave = .19*sin(.077*position.x+.033*position.z+.83*tideTime);
      float wave = swell*mix(${displacement},longWave,smoothstep(1.8,7.,waterDepth));
      float wash = 1.-smoothstep(.07,.62,waterDepth);
      if (wash > 0.) wave = mix(wave,swashAt(washPhase(position.xz),tideTime),wash);
      transformed.y += tideAt(position.xz) + (1.-.8*shelter(position.xz))*wave;
      seaPoint = transformed;
    `);
    shader.fragmentShader = declarations + shader.fragmentShader.replace('#include <color_fragment>', `
      vec2 p = seaPoint.xz;
      float t = tideTime;
      float dist = length(cameraPosition - seaPoint);
      float detail = 1.0 - smoothstep(30., 160., dist);
      float h = seaPoint.y - ${SEA};
      float d = max(0., bedDepth + h);
      float calm = shelter(p);
      float reef = reefWeight(p);
      float phase = washPhase(p);
      vec3 viewDir = normalize(cameraPosition-seaPoint);
      vec2 slope = refraction(p);
      vec2 wind = texture2D(surfMap,p*.052+vec2(.014,-.009)*t).rg-.5;
      vec2 capillary = mobileSea > .5 ? slope.yx : texture2D(surfMap,p.yx*.61+vec2(.06,.035)*t).rg-.5;
      vec2 tilt = (slope*.27+wind*.31+capillary*.15)*swell*(1.-.68*calm);
      vec3 normal = normalize(vec3(tilt.x,1.,tilt.y));
      float edge = pow(1.-clamp(dot(viewDir,normal),0.,1.),3.);
      float grazing = pow(1.-max(0.,viewDir.y),4.);
      float light = max(0.,dot(normal,normalize(sun+viewDir)));
      float sparkle = pow(light,260.)*(1.-smoothstep(30.,140.,dist));
      float path = pow(max(0.,dot(normalize(-viewDir.xz+vec2(.0001)),normalize(sun.xz))),36.);
      float gold = sunset*(1.-darkness)*path*(.23+smoothstep(-.1,.35,tilt.x*4.));
      float moon = darkness*path*smoothstep(.03,.35,tilt.x*4.);
      vec3 tint = mix(vec3(.14,.89,.74), vec3(.008,.72,.66),smoothstep(.05,1.4,d));
      tint = mix(tint,vec3(.006,.28,.55),smoothstep(1.1,4.,d));
      tint = mix(tint,vec3(.009,.11,.3),smoothstep(5.,11.,d));
      tint = mix(tint,vec3(.008,.49,.51),calm*smoothstep(.1,2.5,d)*.66);
      tint += (tilt.x*.22+h*.19)*detail;
      tint = mix(tint,vec3(.32,.72,.94),.28*edge+.11*grazing);
      // 南湾的沙脊和林带在浅水中形成窄色带，碎波打散远岸映色。
      float bayMask=(1.-smoothstep(80.,150.,abs(p.x+210.)))*smoothstep(545.,610.,p.y);
      if(bayMask>0.){
        float streak=sin(p.y*1.6+p.x*.13+tilt.x*6.+t*.85);
        float channel=smoothstep(.2,1.3,d+.14*streak+.35*wind.x);
        vec3 lagoon=mix(vec3(.46,.91,.72),vec3(.013,.49,.54),channel);
        lagoon+=vec3(.18,.26,.19)*(.4*streak+wind.y)*detail;
        float trees=1.-smoothstep(.04,.14,viewDir.y+tilt.y);
        lagoon=mix(lagoon,vec3(.065,.35,.28),trees*(.57+.4*wind.x));
        tint=mix(tint,lagoon,bayMask*.74);
      }
      tint = mix(tint,vec3(.23,.44,.51),clouds*.65);
      vec3 dusk = mix(vec3(.13,.16,.26),vec3(.55,.18,.07),path);
      tint = mix(tint,dusk,sunset*.92);
      float opacity = mix(.28,1.,smoothstep(.06,1.65,d));
      opacity = mix(opacity,1.,.65*grazing+.3*edge);
      // 近岸薄水以沙色为主。上冲时只在前缘形成破碎的泡沫，退水时快速消散。
      float film = smoothstep(0.,.115,d);
      float froth = 0.;
      if (d < .42 && detail > 0.) {
        float push = smoothstep(-.019,.037,swashAt(phase,t)-swashAt(phase,t-.38));
        vec3 foamNoise = texture2D(surfMap,p*.39+vec2(t*.066,0.)).rgb;
        float front = d+.032*slope.x+.014*capillary.y;
        float fringe = 1.-smoothstep(.003,.033,abs(front-.018));
        float pockets = smoothstep(.31,.71,foamNoise.r+.42*wind.y+.22*slope.x);
        float bubbles = .35+.52*foamNoise.b+.34*foamNoise.g;
        froth = fringe*pockets*bubbles*(.14+.86*push);
        float crest = 1.-smoothstep(.005,.055,abs(front-.132-.048*wind.x));
        froth += .47*crest*smoothstep(.04,.11,h)*pockets*bubbles;
        froth *= detail*smoothstep(0.,.006,d);
      }
      if (reef > 0. && detail > 0. && d < 1.35) {
        float breaker = smoothstep(.19,.52,wind.x+slope.y*.48+h*2.);
        froth += reef*breaker*detail*(1.-smoothstep(.28,1.35,d))*film;
      }
      froth *= 1.-.88*calm;
      float halo = distance(p,wader.xy);
      if (halo < .55 && d > .035) {
        tint += vec3(.52,.76,.72)*caustics(p,slope)*(1.-smoothstep(.2,.55,halo));
      }
      float ring = halo+.038*slope.x;
      float pulse = fract(t*2.1);
      froth += wader.z*(1.-smoothstep(.015,.085,abs(ring-.17-.61*pulse)))*(1.-pulse);
      froth = clamp(froth,0.,1.);
      tint = mix(tint,vec3(.95,1.,1.),froth);
      tint *= mix(vec3(1.),vec3(.026,.083,.16),darkness);
      tint += (sparkle*.8+gold*1.42)*mix(vec3(1.,.99,.89),vec3(1.,.46,.072),sunset)*(1.-clouds);
      tint += moon*vec3(.3,.51,.74)*(1.-clouds);
      opacity = mix(opacity,1.,sunset*.41);
      opacity = mix(opacity*film,1.,froth);
      float plankton = smoothstep(.09,.36,wind.x+.36*slope.y);
      tint += darkness*plankton*(froth+.32*smoothstep(.3,.47,slope.y)*detail)*vec3(.0,.55,1.);
      // 将水面反射方向投到南组山墙，用波纹打散三角窗光。
      if (darkness > .05 && p.y > 790. && p.y < 860. && viewDir.z < -.1 && abs(p.x+210.) < 100.) {
        float ray = (860. - p.y) / -viewDir.z;
        float hitX = p.x + 210. - ray * viewDir.x + 3.4 * wind.x + slope.x;
        float bay = clamp(floor(hitX / 35. + .5), -2., 2.);
        float hitY = seaPoint.y + ray * viewDir.y + 2.6 * wind.y + slope.y;
        float mask = max(5.85 - hitY, hitY + .79 * abs(hitX - bay * 35.) - 9.51);
        float reflection = (1. - smoothstep(-.22,.35,mask)) * (.48 + .81 * capillary.y);
        tint += darkness * reflection * vec3(1.,.46,.12);
      }
      // 玻璃窗下的浅水区保留海床和鱼群的透射色。
      float poolRadius = length((seaPoint.xz - vec2(-210.,822.))*vec2(.92,1.));
      opacity *= mix(.23,1.,smoothstep(2.4,4.2,poolRadius));
      diffuseColor = vec4(tint,opacity);
    `);
  };
  const { geometry, rows, offsets, starts } = oceanGrid(ground, ctx.quality.shaderLod === 'mobile');
  const sea = new THREE.Mesh(geometry, material);
  sea.renderOrder = -1;
  sea.name = '白沙湾·外海波面';
  cropRows(sea, rows, starts, 1);
  ctx.scene.add(sea);
  const markers = new Shapes();
  markers.column([0, 0.15, 0], 0.31, 0.42, 0.55, 0xff5024, 8);
  markers.column([0, 0.49, 0], 0.27, 0.31, 0.16, 0xfff9e1, 8);
  markers.column([0, 0.72, 0], 0.1, 0.27, 0.3, 0xff5024, 8);
  const template = markers.mount(ctx, '白沙湾·浮标');
  ctx.scene.remove(template);
  const buoys = new THREE.InstancedMesh(template.geometry, template.material, 18);
  buoys.name = template.name;
  const matrix = new THREE.Matrix4();
  ctx.scene.add(buoys);
  const position = geometry.getAttribute('position');
  const depths = geometry.getAttribute('waterDepth');
  function waveAt(index: number) {
    return vertexHeight(position.getX(index), position.getZ(index), depths.getX(index), uniforms.tideTime.value, uniforms.swell.value, uniforms.barTide.value);
  }
  function heightAt(x: number, z: number) {
    const row = gridCell(rows, z);
    const v = (z - rows[row]) / (rows[row + 1] - rows[row]);
    const width = offsets.length;
    const start = row * width;
    const edge = THREE.MathUtils.lerp(position.getX(start), position.getX(start + width), v);
    const offset = x - edge + offsets[0];
    const col = gridCell(offsets, offset);
    const u = THREE.MathUtils.clamp((offset - offsets[col]) / (offsets[col + 1] - offsets[col]), 0, 1);
    const a = start + col;
    const diagonal = waveAt(a) * (1 - Math.max(u, v)) + waveAt(a + width + 1) * Math.min(u, v);
    return diagonal + Math.abs(u - v) * waveAt(u > v ? a + 1 : a + width);
  }
  function update(dt: number) {
    const env = ctx.getEnvironmentSnapshot();
    uniforms.tideTime.value += dt;
    // 沙洲采用四分钟一轮的体验潮，主滩与港池维持原水位。
    uniforms.barTide.value = .22 * Math.sin(uniforms.tideTime.value * Math.PI / 120);
    uniforms.swell.value = 0.92 + Math.min(1, env.windStrength) * 0.42;
    const [x, y, z] = ctx.player.getPosition();
    const speed = ctx.player.getSpeedKmh();
    const moving = !ctx.vehicle.isDriving && y < heightAt(x, z) && speed > 1;
    uniforms.wader.value.set(x, z, moving ? Math.min(1, .32 + speed / 25) : 0);
    const angle = (env.timeHours - 6) * Math.PI / 12;
    const night = env.nightFactor > .8;
    uniforms.sun.value.set(Math.cos(angle) * (night ? -1 : 1),
      Math.max(.04, Math.sin(angle) * (night ? -.82 : .88)), (night ? 95 : 115 + 28 * Math.cos(angle * .5)) / 260).normalize();
    surf.sunlight.value = (1 - env.nightFactor) * (1 - env.cloudCoverage * .83);
    uniforms.darkness.value = env.nightFactor;
    uniforms.clouds.value = env.cloudCoverage;
    uniforms.sunset.value = env.warmGlowFactor * (1 - env.nightFactor);
    uniforms.mobileSea.value = ctx.quality.shaderLod === 'mobile' ? 1 : 0;
    for (let i = 0; i < buoys.count; i++) {
      const z = 520 - i * 42;
      const x = shoreX(z) + 28 + 3 * Math.sin(i);
      matrix.makeTranslation(x, heightAt(x, z), z);
      buoys.setMatrixAt(i, matrix);
    }
    buoys.instanceMatrix.needsUpdate = true;
  }
  return { update, heightAt, dispose: () => buoys.dispose() };
}
