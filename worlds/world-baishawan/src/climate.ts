import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { swashAt } from './surf';
import { seaLevel } from './survey';

export const skyCode = `
uniform sampler2D noonSky, duskSky, mineral;
uniform float night, amber, cloud, seconds, flood, breeze;
uniform vec3 sunRay;
const float tau = 6.2831853;

vec3 atmosphere(vec3 dir) {
  float azimuth = atan(dir.x, -dir.z) / tau;
  float elevation = asin(clamp(dir.y,0.,1.)) * .63661977;
  vec2 uv = vec2(azimuth + .5, max(.006,elevation));
  // 经度在正南跳变，取最短方向的微分，避免天空贴图接缝误用最低层级。
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  dx.x -= floor(dx.x+.5);
  dy.x -= floor(dy.x+.5);
  vec3 day = textureGrad(noonSky, vec2(uv.x-.27+seconds*.00012,uv.y),dx,dy).rgb;
  vec3 evening = textureGrad(duskSky, vec2(uv.x+.10556,uv.y),dx,dy).rgb;
  float facing = max(0., dot(dir,sunRay));
  float halo = pow(facing, 46.);
  vec3 sky = mix(day * vec3(.85,1.06,1.36), evening * vec3(1.35,.88,.78), amber);
  sky += vec3(1.,.48,.19)*halo*amber*.6;
  sky = mix(sky,vec3(.004,.012,.036) + day*vec3(.037,.055,.103),night);
  vec3 haze = mix(vec3(.44,.659,.851),vec3(.98,.53,.32),amber);
  haze = mix(haze,vec3(.046,.08,.165),night);
  sky = mix(haze,sky,smoothstep(-.012,.118,dir.y));
  float disc = 1.-smoothstep( .007,.011,length(dir-sunRay));
  sky += mix(vec3(1.,.8,.55),vec3(.44,.71,1.),night)*(8.*disc+.21*halo);
  if(night>.1 && dir.y>.045){
    vec2 st = vec2(azimuth*1500.,elevation*390.);
    float star = fract(sin(dot(floor(st),vec2(59.871,21.961)))*43758.545);
    sky += night*smoothstep(.994,1.,star)*(1.-smoothstep(.08,.4,length(fract(st)-.5)));
  }
  // 以方位角描出两重海岛。中心留出外湾水面，西侧岛链收住静湾视线。
  if(dir.y<.11 && dir.z<.38){
    float a=atan(dir.x,-dir.z);
    float west=exp(-pow(abs((a+1.06)*3.6),2.));
    float east=exp(-pow(abs((a-.89)*4.1),2.));
    float low=exp(-pow(abs((a+.34)*10.),2.));
    float coast=.059*west+.046*east+.016*low;
    float fractal=sin(34.*a)*.12+sin(68.*a+1.4)*.066+sin(157.*a)*.036+sin(455.*a)*.018;
    float ridge=coast*(.8+fractal+.18*sin(a*17.))-.002;
    float farRidge=coast*(1.08+.59*fractal+.14*cos(a*22.))-.002;
    vec3 hazeColor=mix(haze,vec3(.138,.265,.32),.62)*(1.-.89*night);
    float distant=1.-smoothstep(farRidge-.001,farRidge+.001,max(0.,dir.y));
    float nearIsland=1.-smoothstep(ridge-.001,ridge+.001,max(0.,dir.y));
    sky=mix(sky,hazeColor,distant*.62);
    sky=mix(sky,hazeColor*(.67+fractal*.37),nearIsland*.79);
  }
  float grey = dot(day,vec3(.23,.62,.15));
  return mix(sky,(.13+.52*grey)*vec3(.76,.9,1.)*(1.-.87*night),cloud);
}
`;

export function createClimate(ctx: WorldRuntimeContext) {
  const loader = new THREE.TextureLoader();
  function texture(url: string, color = false) {
    const map = loader.load(url);
    if (color) map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    if (!color) map.wrapT = THREE.RepeatWrapping;
    return { value: map };
  }
  const uniforms = {
    noonSky: texture(new URL('./noon.jpg', import.meta.url).href, true),
    duskSky: texture(new URL('./dusk.jpg', import.meta.url).href, true),
    mineral: texture(new URL('./mineral.png', import.meta.url).href),
    flow: texture(new URL('./surf.png', import.meta.url).href),
    sunRay: { value: new THREE.Vector3() },
    seconds: { value: 0 },
    night: { value: 0 },
    amber: { value: 0 },
    cloud: { value: 0 },
    flood: { value: 0 },
    breeze: { value: 1 },
    rain: { value: 0 },
    impacts: { value: [new THREE.Vector4(0,0,0,0), new THREE.Vector4(0,0,0,0)] },
    wake: { value: new THREE.Vector4(0,0,0,-1) },
    walker: { value: new THREE.Vector3() },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({
      uniforms,
      depthWrite: false,
      side: THREE.BackSide,
      vertexShader: `
      varying vec3 bearing;
      void main(){
        bearing=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
      fragmentShader:
        skyCode +
        `
      varying vec3 bearing;
      void main(){
        gl_FragColor=vec4(atmosphere(normalize(bearing)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.name = '北部湾云天';
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  ctx.scene.add(sky);
  // 夜间用冷色天光与暖色地面反射补亮树下车身和水屋人物，不改变天空和海面自发光。
  const moonlight = new THREE.HemisphereLight(0xc1daff, 0xffc894, 0);
  ctx.scene.add(moonlight);

  function update(dt: number) {
    const env = ctx.getEnvironmentSnapshot();
    const u = uniforms;
    const { smoothstep } = THREE.MathUtils;
    const hour = env.timeHours;
    const elevation = env.sunElevationDeg;
    u.seconds.value += dt;
    u.night.value = 1 - smoothstep(elevation, -10, 1);
    moonlight.intensity = 0.86 * u.night.value;
    u.amber.value = 1 - smoothstep(elevation, 8, 34);
    u.cloud.value = Math.min(0.96, smoothstep(env.cloudCoverage, 0.26, 0.94) * 0.85 + 0.27 * env.rainIntensity);
    u.rain.value = env.wetness;
    u.breeze.value = 0.94 + 0.38 * env.rainIntensity;
    const dayArc = smoothstep(hour, 6, 18);
    const azimuth = THREE.MathUtils.lerp(142, -38, dayArc);
    const angle = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(azimuth, -38, u.night.value));
    const altitude = THREE.MathUtils.degToRad(Math.max(1, elevation) + 12 * u.night.value);
    u.sunRay.value.set(
      Math.sin(angle) * Math.cos(altitude),
      Math.sin(altitude),
      -Math.cos(angle) * Math.cos(altitude),
    );
    // 常水位为预览默认。两次高低潮间顺滑插值，午前十点半、晚十点半经过常水线。
    const phase = Math.sin(((hour - 10.5) * Math.PI) / 6);
    u.flood.value = phase * (phase < 0 ? 0.32 : 0.18);
    const [x, y, z] = ctx.player.getPosition();
    u.wake.value.w=-1;
    u.walker.value.set(
      x,
      z,
      !ctx.vehicle.isDriving && y < heightAt(x, z) && ctx.player.getSpeedKmh() > 1 ? 1 : 0,
    );
  }

  function heightAt(x: number, z: number) {
    const u = uniforms;
    const t = u.seconds.value;
    const { smoothstep, lerp } = THREE.MathUtils;
    const calm = (1 - smoothstep(x, -28, -4)) * smoothstep(x, -153, -115) * (1 - smoothstep(-z, 51, 87));
    const wave =
      0.105 * Math.sin(0.77 * z + 0.18 * x + 1.55 * t) +
      0.055 * Math.sin(1.33 * z - 0.28 * x + 2.14 * t) +
      0.036 * Math.cos(2.3 * z + 0.66 * x + 2.71 * t);
    const swell = lerp(swashAt(x, t), wave, smoothstep(-z, 1, 12));
    return seaLevel + u.flood.value + swell * (1 - 0.86 * calm) * u.breeze.value;
  }

  update(0);
  return { uniforms, update, heightAt };
}

export type Climate = ReturnType<typeof createClimate>;
