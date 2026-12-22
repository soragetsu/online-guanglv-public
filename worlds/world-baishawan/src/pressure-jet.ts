import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Climate } from './climate';
import type { Foam } from './whitewater';

const interval = 0.01;
const steps = 56;
const lifetime = steps * interval;

// 同一批水从喷口到入海只经历半秒左右。按发射时间保存位置和初速，
// 这样飞板回旋时，已经离板的水不会跟着喷口绕轴转动。
function nozzleHistory() {
  const samples = Array.from({ length: steps + 2 }, () => ({
    start: new THREE.Vector3(),
    speed: new THREE.Vector3(),
  }));
  const lastStart = new THREE.Vector3();
  const lastSpeed = new THREE.Vector3();
  let index = 0;
  let residual = 0;
  let fresh = true;

  return {
    reset() {
      residual = 0;
      fresh = true;
    },
    push(start: THREE.Vector3, speed: THREE.Vector3, dt: number) {
      if (fresh) {
        for (const sample of samples) {
          sample.start.copy(start);
          sample.speed.copy(speed);
        }
        fresh = false;
      } else if (dt > 0) {
        residual += dt;
        while (residual >= interval) {
          residual -= interval;
          index = (index + 1) % samples.length;
          samples[index].start.lerpVectors(lastStart, start, 1 - residual / dt);
          samples[index].speed.lerpVectors(lastSpeed, speed, 1 - residual / dt);
        }
      }
      lastStart.copy(start);
      lastSpeed.copy(speed);
    },
    positionAt(i: number, point: THREE.Vector3) {
      if (!i) return point.copy(lastStart);
      const k = (index - i + samples.length) % samples.length;
      const a = samples[k],
        b = samples[(k + 1) % samples.length];
      const blend = residual / interval;
      const age = i * interval;
      return point
        .lerpVectors(a.start, b.start, blend)
        .addScaledVector(a.speed, age * (1 - blend))
        .addScaledVector(b.speed, age * blend);
    },
  };
}

// 用互相交叠的水丝、离散水滴和风吹散的雾团形成轮廓。每个实例按出水时间
// 沿弹道前进，只在屏幕切平面展开自身宽度，保留前后深度和透视缩放。
function jetCloud(climate: Climate, path: THREE.Vector4[], impact: THREE.Vector4) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const count = 8200;
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  geometry.instanceCount = count;
  const uniforms = {
    path: { value: path },
    clock: { value: 0 },
    impact: { value: impact },
    night: climate.uniforms.night,
    breeze: climate.uniforms.breeze,
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute vec4 seed;
      uniform float clock, night, breeze;
      uniform vec4 impact, path[${steps + 1}];
      varying vec2 coords;
      varying vec4 shade;
      void main(){
        float angle=seed.x*6.283185;
        vec2 dir=vec2(cos(angle),sin(angle));
        float travel=fract(seed.z+clock*(1.0+0.06*seed.y)/${lifetime.toFixed(3)});
        float segment=travel*${steps}.0;
        int i=min(${steps - 1},int(segment));
        vec4 a=path[i], b=path[i+1];
        vec4 stream=mix(a,b,fract(segment));
        float age=travel*${lifetime.toFixed(3)};
        float spread=age*(0.44+age*2.2);
        float radius=sqrt(seed.y);
        float opacity=0.;
        vec2 size=vec2(0.);
        vec3 center=stream.xyz;
        vec3 direction=b.xyz-a.xyz;
        float distanceDown=clamp(age*2.5,0.,1.);
        if(seed.w<.66){
          // 紧密液芯沿途断成细丝，越靠近海面越透。
          float scatter=radius*(.056+spread*(.27+.63*seed.y));
          center.xz+=dir*scatter;
          size=vec2(.016+.018*seed.y,.085+.061*seed.x)*(1.+age);
          float strands=.74+.26*sin(11.*angle+9.*age);
          opacity=(.195-.106*distanceDown)*strands;
        }else if(seed.w<.81){
          // 从主流剥离的亮水滴。
          center.xz+=dir*radius*(.052+spread*1.43);
          size=vec2(.005+.009*seed.x,.018+.038*seed.y);
          opacity=.64;
        }else if(seed.w<.95){
          // 雾化部分更容易受横风影响。
          center.xz+=dir*radius*(.08+spread*1.35);
          center.xz+=vec2(.87,-.42)*age*age*3.1*breeze;
          size=vec2(.065+spread*.29,.12+spread*.37);
          opacity=.021+.021*distanceDown;
        }else{
          // 海面反卷的水雾在向外扩散时抬起，再随风消散。
          float pulse=fract(seed.z+clock*(1.25+seed.y*.93));
          float reach=(.26+pulse*1.24)*radius;
          center=vec3(impact.x,impact.y,impact.z);
          center.xz+=dir*reach+vec2(.65,-.24)*pulse*pulse*breeze;
          center.y+=pulse*(1.-pulse)*(.48+2.04*seed.x);
          size=vec2(.17+.33*pulse);
          opacity=.058*impact.w*(1.-pulse);
          direction=vec3(0.,1.,0.);
          stream.w=1.;
        }
        opacity*=stream.w;
        if(opacity<.001){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec4 view=modelViewMatrix*vec4(center,1.);
        vec2 tangent=normalize((mat3(modelViewMatrix)*direction).xy+vec2(0.,.00001));
        vec2 across=vec2(tangent.y,-tangent.x);
        view.xy+=across*size.x*position.x+tangent*size.y*position.y;
        gl_Position=projectionMatrix*view;
        coords=position.xy;
        vec3 tint=mix(vec3(.38,.72,.92),vec3(1.),seed.x);
        shade=vec4(tint*mix(vec3(1.),vec3(.17,.27,.4),night),opacity);
      }`,
    fragmentShader: `
      varying vec2 coords;
      varying vec4 shade;
      void main(){
        float edge=max(0.,1.-dot(coords,coords));
        gl_FragColor=vec4(shade.rgb,shade.a*edge*edge);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '湾岸·飞板喷流与回卷水雾';
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return { mesh, uniforms };
}

export function pressureJet(
  ctx: WorldRuntimeContext,
  climate: Climate,
  foam: Foam,
  side: number,
  impact: THREE.Vector4,
) {
  const history = nozzleHistory();
  const path = Array.from({ length: steps + 1 }, () => new THREE.Vector4());
  const { mesh, uniforms } = jetCloud(climate, path, impact);
  ctx.scene.add(mesh);
  const start = new THREE.Vector3(),
    velocity = new THREE.Vector3(),
    point = new THREE.Vector3();
  let running = 0,
    stopped = 0;
  function reset() {
    running = stopped = 0;
    mesh.visible = false;
    impact.w = 0;
    history.reset();
  }
  return {
    reset,
    update(board: THREE.Object3D, time: number, dt: number, verticalSpeed: number, powered: boolean) {
      if (!powered && !mesh.visible) return;
      if (powered && stopped > 0) reset();
      stopped = powered ? 0 : stopped + dt;
      if (stopped > lifetime) {
        reset();
        return;
      }
      running += dt;
      mesh.visible = true;
      uniforms.clock.value = time;
      start
        .set(side * 0.203, -0.245, 0.075)
        .applyQuaternion(board.quaternion)
        .add(board.position);
      velocity
        .set(side * 0.078, -1, 0.012)
        .applyQuaternion(board.quaternion)
        .multiplyScalar(22 + verticalSpeed * 0.35);
      history.push(start, velocity, dt);

      const wind = climate.uniforms.breeze.value;
      let lastGap = 0;
      impact.w = 0;
      for (let i = 0; i <= steps; i++) {
        const age = i * interval;
        const emitted = time - age;
        history.positionAt(i, point);
        point.y -= 4.905 * age * age;
        // 风偏随飞行时间累积，扰动跟着水团下落，两个喷口保留相位差。
        const swirl = emitted * 12 + side * 0.5;
        point.x +=
          age * age * wind * (5.6 + 1.08 * Math.sin(emitted * 3.8)) +
          age * (0.52 * Math.sin(swirl) + 0.101 * Math.sin(emitted * 63));
        point.z +=
          age * age * wind * (-3.3 + 0.77 * Math.sin(emitted * 5.1)) +
          age * (0.5 * Math.cos(swirl) + 0.094 * Math.cos(emitted * 56));
        const surface = climate.heightAt(point.x, point.z);
        const gap = point.y - surface;
        const active = age <= running && (!stopped || age > stopped);
        path[i].set(point.x, point.y, point.z, active && gap >= -0.12 ? 1 : 0);
        if (gap <= 0 && lastGap > 0 && active && impact.w === 0) {
          const before = path[i - 1];
          const k = lastGap / (lastGap - gap);
          const x = THREE.MathUtils.lerp(before.x, point.x, k);
          const z = THREE.MathUtils.lerp(before.z, point.z, k);
          impact.set(x, climate.heightAt(x, z), z, Math.min(1, 0.46 + age * 2.7));
          if (dt > 0) foam.splash(x, z, 2.15, Math.ceil(dt * 605));
        }
        lastGap = gap;
      }
    },
  };
}
