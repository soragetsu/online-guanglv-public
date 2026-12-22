import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Climate } from './climate';
import { Batch, Finish, sides, ivory, iron, type materials } from './craft';

export type FinishSet = ReturnType<typeof materials>;

// 所有水上运动共用一个粒子池。飞溅按弹道运动，落回水面后扩散成浮沫。
export function whitewater(ctx: WorldRuntimeContext, climate: Climate) {
  const count = 2200;
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    THREE.DynamicDrawUsage,
  );
  const styles = new THREE.BufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', positions);
  geometry.setAttribute('style', styles);
  const mist = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { night: climate.uniforms.night },
      vertexShader: `
    attribute vec2 style;
    varying float density;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(style.x*780./max(1.8,-view.z),1.,21.);
      density=style.y;
    }`,
      fragmentShader: `
    uniform float night;
    varying float density;
    void main(){
      float r=length(gl_PointCoord-.5);
      float alpha=(1.-smoothstep(.13,.49,r))*density;
      gl_FragColor=vec4(mix(vec3(.93,1.,1.),vec3(.07,.89,1.),night),alpha);
      #include <colorspace_fragment>
    }`,
    }),
  );
  mist.frustumCulled = false;
  mist.name = '湾岸·浪花与夜光桨痕';
  mist.renderOrder = 5;
  ctx.scene.add(mist);
  const drops = Array.from({ length: count }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 2,
    size: 0,
  }));
  let next = 0;
  function splash(x: number, z: number, strength: number, n: number, y = climate.heightAt(x, z)) {
    for (let i = 0; i < n; i++) {
      const drop = drops[next];
      next = (next + 1) % count;
      const angle = Math.random() * Math.PI * 2;
      const speed = strength * (0.25 + Math.random());
      drop.x = x;
      drop.y = y;
      drop.z = z;
      drop.age = 0;
      drop.size = 0.012 + 0.039 * Math.random() * Math.sqrt(strength);
      drop.vx = Math.sin(angle) * speed;
      drop.vy = strength * (0.35 + Math.random() * 1.6);
      drop.vz = Math.cos(angle) * speed;
    }
  }
  return {
    splash,
    wake(x: number, z: number, yaw: number, speed: number) {
      climate.uniforms.wake.value.set(x, z, yaw, Math.min(1, speed * 0.4));
    },
    clear() {
      for (const drop of drops) drop.age = 2;
      mist.visible = false;
    },
    update(dt: number) {
      let active = 0;

      for (const p of drops) {
        if (p.age >= 1.27) continue;
        p.age += dt;
        p.x += dt * p.vx;
        p.z += dt * p.vz;
        p.vy -= 9.8 * dt;
        p.y += dt * p.vy;
        const h = climate.heightAt(p.x, p.z) + 0.02;
        if (p.y < h) {
          p.y = h;
          p.vx *= 0.95;
          p.vz *= 0.95;
        }
        positions.setXYZ(active, p.x, p.y, p.z);
        styles.setXY(active, p.size * (1 + 0.52 * p.age), (1 - p.age / 1.28) * 0.87);
        active++;
      }

      geometry.setDrawRange(0, active);
      mist.visible = active > 0;
      if (active) positions.needsUpdate = styles.needsUpdate = true;
    },
  };
}

export function vest(ctx: WorldRuntimeContext, looks: FinishSet) {
  const b = new Batch(ctx);
  const shell = (u: number, v: number, pad = 0): [number, number, number] => {
    const a = 2 * Math.PI * u;
    const hem = 0.166 + 0.037 * Math.sin(v * 2.56) + pad + 0.007 * Math.cos(a * 10);
    return [
      0.024 + hem * Math.sin(a),
      1.01 + 0.392 * v + 0.047 * v * Math.abs(Math.sin(a)),
      0.09 + hem * 0.71 * Math.cos(a),
    ];
  };
  b.surface(40, 12, shell, 0xfc6621, Finish.Linen);
  for (const h of [0.15, 0.41, 0.89]) {
    b.surface(40, 2, (u, v) => shell(u, h + 0.082 * v, 0.004), h === 0.89 ? ivory : iron, Finish.Linen);
    b.panel([0.023, 1.03 + h * 0.397, -0.084], [0.082, 0.037, 0.022], iron, Finish.Brass);
  }
  for (const side of sides) {
    b.surface(
      6,
      20,
      (u, v) => [
        0.024 + side * (0.079 + 0.087 * u),
        1.337 + 0.166 * Math.sin(Math.PI * v),
        0.088 + 0.154 * Math.cos(Math.PI * v),
      ],
      0xff8226,
      Finish.Linen,
    );
    b.surface(
      6,
      3,
      (u, v) => shell(0.5 + side * (0.019 + u * 0.09), 0.66 + v * 0.1, 0.006),
      ivory,
      Finish.Linen,
    );
  }
  for (const side of sides) {
    b.surface(3, 10, (u, v) => shell(side * (0.07 + u * 0.022), 0.03 + v * 0.83, 0.007), iron, Finish.Linen);
  }
  b.surface(8, 6, (u, v) => shell((u - 0.5) * 0.132, 0.6 + v * 0.135, 0.008), ivory, Finish.Linen);
  return b.mount('救生衣与反光织带', looks.solid, false, false);
}
export type Foam = ReturnType<typeof whitewater>;
