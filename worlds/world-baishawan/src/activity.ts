import { Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import type { Point } from './jet';
import type { SeaHud } from './watersports';
import { landing, ladderYaw, rooms } from './rooms';
import type { Climate } from './climate';
import type { materials } from './craft';
import { animals } from './intertidal';
import pier from './pier.json';
import { seaLevel } from './survey';
import { nearestOverlook } from './overlooks';
import { createSurf } from './surf';
import { buildPool, center, halfLength, halfWidth, poolZ, water } from './pool';
import { aimArm } from './spa';
import { prepareWardrobe } from './spa-wardrobe';
import { openJourney } from './journey';
import { Floating } from './floating';
import { createSaltGame, type SaltHud } from './salt-game';
import { poolProps } from './pool-props';
import { createCoastalRecorder, createPierSound, createPoolSound } from './spa-audio';

export type BayHud = {
  sea?: import('./watersports').SeaHud;
  mode: 'walk' | 'ride' | 'pool' | 'visit' | 'art' | 'salt' | 'stay';
  house?: boolean;
  houseId?: string;
  salt?: SaltHud;
  art?: ReturnType<ReturnType<typeof openJourney>['snapshot']> & {
    materials: ReturnType<typeof createSaltGame>['materials'];
    map: { coast: Point[]; islands: number[][]; sandbar: Point[] };
    best: number;
    user: string;
  };
  toast?: string;
  prompt: string;
  status: string;
  auto: boolean;
  racing: boolean;
  guide?: string;
  poolPhase?: 'cover' | 'rise' | 'ready' | 'leaving';
  floating?: Floating['mode'];
  route?: { title: string; reached: number; total: number; next: string; complete: boolean };
};

// 仅使用本次地形的常潮线和弧桥，旧版行程独立保存。
function shoreline(ground: Ground) {
  const coast: Point[] = [];
  for (let x = -180; x <= 180; x++) {
    let z = -84;
    while (z < 18 && ground(x, z) < seaLevel) z += 0.5;
    coast.push([x, z]);
  }
  const sandbar = pier.bridge.map(([x, y]): Point => [x, -y]);
  return { coast, islands: [], sandbar };
}

function rubbings(user: string) {
  return animals.flatMap(({ latin, name }, index) => {
    try {
      if (localStorage.getItem('bsw04:' + user + ':' + latin) !== '1') return [];
    } catch {
      return [];
    }
    const marks = Array.from({ length: 3072 }, (_, i) => {
      const x = i % 64,
        y = Math.floor(i / 64);
      const radius = Math.hypot(x - 32, y - 24);
      const phase = [radius * 1.55, x * 0.8 + Math.abs(y - 24) * 0.58, Math.atan2(y - 24, x - 32) + radius][
        index
      ];
      return Math.round(50 + 49 * Math.sin(phase));
    });
    return [{ id: latin, label: name + ' · 潮滩拓纹', marks }];
  });
}

export async function createActivity(
  ctx: WorldRuntimeContext,
  ground: Ground,
  climate: Climate,
  looks: ReturnType<typeof materials>,
) {
  const wardrobe = await prepareWardrobe(ctx);
  const surf = createSurf();
  const stay = rooms(ctx, ground, climate, looks);
  const props = poolProps(ctx);
  const pool = buildPool(ctx, surf);
  const yardStart = ctx.scene.children.length;
  const salt = createSaltGame(ctx, ground);
  const yard = new Group();
  yard.name = '盐花工坊与主滩取水';
  yard.add(...ctx.scene.children.slice(yardStart));
  ctx.scene.add(yard);
  const sound = createPoolSound(ctx.audio);
  const pierSound = createPierSound(ctx.audio);
  const recording = createCoastalRecorder(ctx.audio);
  let ripple = 0;
  let ridgeTarget = 0;
  const views = [
    { name: '听海弧桥', x: -94, z: -34 },
    { name: '黑礁灯塔', x: 55, z: -75 },
    { name: '东岬', x: 416, z: -66 },
  ];
  const sounds = ['浪花', '海风', '艇桨'];
  const notes: number[] = [];
  let playback = 0;
  function selectedSound() {
    const yaw = ctx.getCameraState().yaw;
    const delta = Math.atan2(Math.sin(yaw + 0.28), Math.cos(yaw + 0.28));
    if (delta < -0.35) return 0;
    return delta > 0.35 ? 2 : 1;
  }
  function playNote(index: number) {
    recording.play(index);
  }
  function ambience(dt: number, sea?: SeaHud) {
    const { x, y, z } = root.position;
    const env = ctx.getEnvironmentSnapshot();
    const room = stay.acoustics();
    const onBridge = x > -145 && x < -15 && z < 0 && y > 2 && !sea && hud.mode === 'walk';
    pierSound.update(dt, room, onBridge ? player.getSpeedKmh() : 0, env.rainIntensity);
    if (ctx.vehicle.isDriving || document.hidden || photo || nearestOverlook(x, z)?.station !== 415) {
      notes.length = 0;
      playback = 0;
    } else if (notes.length === 3) {
      playback += dt;
      const beat = Math.floor(playback / 0.55);
      if (beat > 0 && beat <= 3 && Math.floor((playback - dt) / 0.55) < beat) playNote(notes[beat - 1]);
      if (beat >= 4) notes.length = 0;
    }
    if (ctx.vehicle.isDriving || document.hidden || ctx.audio.isMuted() || !ctx.audio.isUnlocked()) return;
    const damp = room.indoor && !room.open ? 0.2 : 1;
    const breeze = (1 - 0.26 * env.nightFactor) * damp;
    ripple -= dt;
    if (ripple > 0 || hud.mode === 'pool' || hud.mode === 'salt') return;
    ripple = 1.42 + Math.random() * 0.94;
    if (sea?.sport === 'fly' && sea.phase === 'play')
      ctx.audio.playRapidWhoosh(sea.choice === 4 ? 0.13 : 0.38);
    else if (Math.abs(z) < 11 && y < 2.5) ctx.audio.playPaddleSplash(0.24 * breeze * (1 - Math.abs(z) / 11));
    else if (room.indoor) ctx.audio.playPaddleSplash(0.15 * breeze);
  }
  const { player, camera } = ctx;
  const root = player.root;
  let journey: ReturnType<typeof openJourney> | undefined;
  let user = '';
  const hud: BayHud = { mode: 'walk', prompt: '', status: '', auto: false, racing: false };
  const publish = () => ctx.emitWorldEvent('bay-hud', { ...hud });
  let photo = false,
    refresh = 0;
  let exitX = 0, exitZ = 0;
  let poolSteer = 0, poolThrottle = 0;
  const pose = new Map<Quaternion, Quaternion>();
  const feet = new Map<Vector3, Vector3>();
  const ankleOffset = new Matrix4();
  const footTransform = new Matrix4();
  function restorePose() {
    for (const [position, original] of feet) position.copy(original);
    for (const [joint, original] of pose) joint.copy(original);
  }
  let pass = false,
    changed = false;
  let swim = new Floating();
  let best = 0;
  let scoreKey = '';
  let home = player.getPosition();
  let orbit = ctx.getCameraState();
  const shoulder = new Vector3(),
    grip = new Vector3(),
    axis = new Vector3(),
    bend = new Vector3();
  function saveScore() {
    if (swim.longest <= best) return;
    best = swim.longest;
    try {
      localStorage.setItem(scoreKey, String(best));
    } catch {
      /* 仅本次游览 */
    }
  }

  function enter(mode: BayHud['mode']) {
    home = player.getPosition();
    orbit = { ...ctx.getCameraState() };
    hud.toast = '';
    hud.mode = mode;
    hud.prompt = '';
    hud.guide = '';
    refresh = 0;
    ctx.setWorldActivity({
      active: true,
      takeCamera: true,
      detachPlayerPhysics: true,
      suppressDefaultMovement: true,
    });
    player.setPhotoPose('stand');
    if (stay.seated()) player.setSeatedOnBench(true);
    publish();
  }

  function leave() {
    if (hud.mode === 'stay') stay.leave();
    if (hud.mode === 'salt') salt.exit();
    if (hud.mode === 'pool') {
      saveScore();
      restorePose();
      pose.clear();
      feet.clear();
      player.setActivityPose(false);
      props.hide();
      sound.leave();
      pool.shadow.value.x = 30;
      wardrobe.update(pass, changed, false);
      hud.poolPhase = hud.floating = undefined;
    }
    const facing = hud.mode === 'pool' ? swim.yaw : orbit.yaw;
    hud.mode = 'walk';
    hud.art = hud.salt = undefined;
    hud.status = '';
    player.setPhotoPose('none');
    root.rotation.set(0, 0, 0, 'XYZ');
    ctx.setWorldActivity(null);
    ctx.teleportPlayerOnFoot(home, facing);
    ctx.alignCameraTo(orbit.yaw, orbit.pitch);
    publish();
  }

  function caption() {
    const env = ctx.getEnvironmentSnapshot();
    const light =
      env.nightFactor > 0.68
        ? '夜色'
        : env.timeHours > 16.5 && env.timeHours < 19
          ? '晚霞'
          : env.timeHours < 9
            ? '晨光'
            : '晴昼';
    const sky = env.rainIntensity > 0.02 ? '雨中' : env.cloudCoverage > 0.7 ? '云下' : light;
    function visible(x: number, y: number, z: number) {
      const point = new Vector3(x, y, z);
      const distance = camera.position.distanceTo(point);
      const obstruction = ctx.physics.castCameraRay(camera.position.toArray(), [x, y, z]);
      if (obstruction !== null && obstruction < distance - 1.4) return false;
      point.project(camera);
      return point.z > -1 && point.z < 1 && Math.abs(point.x) < 0.86 && Math.abs(point.y) < 0.91;
    }
    if (hud.mode === 'pool' && visible(root.position.x, water + 0.2, root.position.z)) {
      return swim.mode === 'paper' ? '盐海读报' : '盐海漂浮';
    }
    const site = nearestOverlook(root.position.x, root.position.z);
    if (site && !ctx.vehicle.isDriving) return sky + ' · ' + site.name;
    if (visible(55, 11.7, -75) && visible(55, 5.8, -75)) return sky + ' · 黑礁灯塔';
    if (pier.huts.filter((h) => visible(h.center[0], 7.2, -h.center[1])).length >= 2)
      return sky + ' · 听海水屋';
    return '';
  }

  function control(name: string, data?: Record<string, unknown>) {
    if (name === 'bay-user' && typeof data?.id === 'string') {
      if (user === data.id && journey) return;
      if (hud.mode !== 'walk') leave();
      journey?.dispose();
      stay.reset();
      user = data.id;
      journey = openJourney(user);
      salt.bind(user);
      pass = changed = false;
      wardrobe.update(false, false, false);
      scoreKey = 'guanglv:bsw:duck:v1:' + user;
      try {
        best = MathUtils.clamp(Number(localStorage.getItem(scoreKey)) || 0, 0, 20);
      } catch {
        best = 0;
      }
      return;
    }
    if (name === 'bay-shutter') {
      ctx.emitWorldEvent('bay-caption', { title: caption() });
      return;
    }
    if (name === 'bay-photo') {
      salt.release();
      photo = Boolean(data?.active);
      swim.release();
      poolSteer = poolThrottle = 0;
      if (!photo && hud.mode !== 'walk') {
        player.setMovementFrozen(true);
        if (stay.seated()) player.setSeatedOnBench(true);
      }
      return;
    }
    if (photo || ctx.vehicle.isDriving) return;
    if (hud.mode === 'salt' && name === 'bay-salt' && typeof data?.action === 'string') {
      salt.command(data.action, data);
      refresh = 0;
      return;
    }
    if (hud.mode === 'pool') {
      if (name === 'bay-release') {
        swim.release();
        poolSteer = poolThrottle = 0;
      }
      if (name === 'bay-pool-stick') {
        poolSteer = Number(data?.turn) || 0;
        poolThrottle = Number(data?.gas) || 0;
      }
      if (hud.poolPhase === 'leaving') return;
      if (name === 'bay-exit') {
        saveScore();
        const side = halfWidth - Math.abs(swim.x) < halfLength - Math.abs(swim.z);
        exitX = side ? Math.sign(swim.x) || 1 : 0;
        exitZ = side ? 0 : Math.sign(swim.z) || 1;
        swim.select('free');
        props.hide();
        hud.poolPhase = 'leaving';
        publish();
        return;
      }
      if (hud.poolPhase !== 'ready') return;
      if (name === 'bay-paddle') {
        const key = data?.key;
        if (key === 'left' || key === 'right' || key === 'press') swim.input(key, !!data?.down);
      }
      if (name === 'bay-game') {
        const mode = data?.mode;
        if (mode === 'paper' || mode === 'duck' || mode === 'free') {
          saveScore();
          swim.select(mode);
          hud.floating = mode;
          refresh = 0;
          publish();
        }
      }

      return;
    }
    if (hud.mode !== 'walk') {
      if (name === 'bay-exit') leave();
      return;
    }
    if (name === 'bay-enter') {
      const site = nearestOverlook(root.position.x, root.position.z);
      if (site?.station === 415) {
        if (notes.length === 3) {
          playback = 0;
        } else {
          notes.push(selectedSound());
          playNote(notes[notes.length - 1]);
          playback = 0;
        }
        return;
      }
      if (site?.station === 970) {
        const target = views[ridgeTarget];
        ctx.alignCameraTo(Math.atan2(root.position.x - target.x, root.position.z - target.z), 0.15);
        ridgeTarget = (ridgeTarget + 1) % views.length;
        return;
      }
    }
    if (!hud.prompt || !journey) return;
    if (name === 'bay-harvest' || (name === 'bay-enter' && ['我的盐田', '收盐画灯塔'].includes(hud.prompt))) {
      salt.enter(name === 'bay-harvest' || hud.prompt === '收盐画灯塔');
      hud.salt = salt.snapshot();
      enter('salt');
      return;
    }
    if (name !== 'bay-enter') return;
    ctx.audio.playUiConfirm();
    if (hud.house) {
      hud.status = stay.begin(hud.prompt);
      if (hud.status) enter('stay');
      return;
    }
    switch (hud.prompt) {
      case '扫盐成画':
        hud.art = {
          ...journey.snapshot(),
          user,
          best,
          materials: [...salt.materials, ...rubbings(user)],
          map: shoreline(ground),
        };
        enter('art');
        break;
      case '舀一桶海水':
        salt.scoop();
        break;
      case '接待 · 领取手环':
        pass = true;
        wardrobe.update(true, false, false);
        break;
      case '换泳装':
      case '换回原装':
        pass = true;
        changed = !changed;
        wardrobe.update(pass, changed, false);
        break;
    }
  }

  function nearby(x: number, z: number) {
    const site = nearestOverlook(x, z);
    if (site?.station === 265) return ['拍摄潮纹', '穿过取景框，俯拍东滩潮线'];
    if (site?.station === 970) return ['望向' + views[ridgeTarget].name, '林脊俯湾'];
    if (site?.station === 415) {
      if (notes.length === 3) return ['', '回放 · ' + notes.map(index => sounds[index]).join(' / ')];
      return ['采集' + sounds[selectedSound()], '左右转动视角，收集三声合奏 · ' + notes.length + '/3'];
    }
    if (Math.hypot(x + 25.99, z - 43.46) < 8) return ['', '主滩过街 · 确认来车后沿斑马线通行'];
    if (Math.hypot(x + 35.8, z - 53.9) < 5)
      return ['', '可驾驶敞篷车自由游览 · 主滩右侧可试飞、做盐画'];
    if (Math.abs(x) < 8 && z >= 9 && z < 23)
      return ['', '面朝海，右转到飞人试飞点 · 沿岸再走到盐花工坊和盐疗馆'];
    if (x > 56 && x < 74 && z > 18 && z < 32) return ['扫盐成画'];
    const field = salt.nearby(x, z);
    if (field === '带水去盐田' || field === '前往盐田') return ['', '背海向前 25 米 · 工坊左侧木槽晒盐'];
    if (field) return [field];
    if (x > 79 && x < 121 && z >= 16 && z < 52) {
      if (x >= 83.5 && x < 88 && z > 27 && z < 46) return [changed ? '换回原装' : '换泳装'];
      if (!pass && z < 26 && Math.abs(x - center) < 5) return ['接待 · 领取手环', '盐疗康乐中心'];
      return ['', '更衣廊在进门右手边'];
    }
    if (x > 80 && x < 119 && z >= 1 && z < 16) return ['', '沿宽阶进盐疗馆 · 池前仰漂、看报'];
    if (x > 37 && x < 79 && z > 2 && z < 29) return ['', '背海上坡 · 木槽晒盐，红砖工坊做盐画'];
    if (x >= 23 && x <= 37 && z > -2 && z < 12) return ['', '前方主滩取水 · 红砖工坊做盐画 · 高窗池厅仰漂'];
    return [];
  }

  function edgeDistance(x: number, z: number) {
    return Math.min(halfWidth - Math.abs(x), halfLength - Math.abs(z));
  }

  function enterPool(x: number, z: number) {
    pass = true;
    wardrobe.update(true, true, true);
    sound.enter();
    poolSteer = poolThrottle = 0;
    swim = new Floating();
    swim.x = x - center;
    swim.z = z - poolZ;
    swim.yaw = root.rotation.y;
    hud.floating = 'free';
    hud.poolPhase = 'rise';
    enter('pool');
    player.setActivityPose(true);
    root.traverse(node => {
      if (/^Foot[LR]$/.test(node.name)) feet.set(node.position, node.position.clone());
      if (/^(UpperArm|LowerArm|Wrist|UpperLeg|LowerLeg|Foot)[LR]$/.test(node.name)) {
        pose.set(node.quaternion, node.quaternion.clone());
      }
    });
    ctx.audio.playPaddleSplash(0.23);
  }

  function float(dt: number) {
    const leaving = hud.poolPhase === 'leaving';
    const input = ctx.getInputState();
    orbit = ctx.getCameraState();
    const sin = Math.sin(orbit.yaw), cos = Math.cos(orbit.yaw);
    const usingStick = poolSteer !== 0 || poolThrottle !== 0;
    const steer = usingStick ? poolSteer : input.steer;
    const throttle = usingStick ? poolThrottle : input.throttle;
    const dx = leaving ? exitX : cos * steer - sin * throttle;
    const dz = leaving ? exitZ : -sin * steer - cos * throttle;
    const magnitude = Math.hypot(dx, dz);
    const moving = swim.mode === 'free' && magnitude > 0.08;
    const elapsed = document.hidden || !document.hasFocus() ? 0 : Math.min(dt, 0.05);
    if (moving) {
      const stride = 2.25 * elapsed / Math.max(1, magnitude);
      swim.x += dx * stride;
      swim.z += dz * stride;
      const delta = Math.atan2(-dx, -dz) - swim.yaw;
      swim.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-10 * elapsed));
    }
    swim.advance(elapsed);
    const margin = edgeDistance(swim.x, swim.z);
    const cx = center + swim.x, cz = poolZ + swim.z;
    // 以当前位置连续进出，不倒放入池轨迹，也不把远处角色瞬移回台阶。
    if (margin <= -0.16) {
      home = [cx, water - 0.074, cz];
      ctx.audio.playPaddleSplash(0.19);
      leave();
      return;
    }
    const depth = MathUtils.smoothstep(margin, -0.12, 1.35);
    const lean = MathUtils.smoothstep(margin, 1.05, 2.34);
    const phase = lean >= 0.99 ? 'ready' : 'rise';
    if (!leaving && hud.poolPhase !== phase) {
      hud.poolPhase = phase;
      if (phase === 'rise') {
        saveScore();
        swim.select('free');
        hud.floating = 'free';
        hud.status = '';
      }
      publish();
    }
    const t = swim.time;
    const yaw = swim.yaw;
    // 每帧先撤销上一帧的手脚修正，避免混合器跳过未变化的轨道后累积旋转。
    restorePose();
    if (moving && lean < 0.08) player.updateActivityWalk(dt, 2.25);
    else player.syncVisual(dt, 1);
    for (const [joint, original] of pose) original.copy(joint);
    for (const [position, original] of feet) original.copy(position);
    const sx = Math.sin(yaw),
      sz = Math.cos(yaw);
    const angle = (Math.PI / 2 - 0.055) * lean;
    const y = MathUtils.lerp(
      water - 0.074,
      water +
        0.064 +
        0.024 * Math.sin(t * 1.65) -
        swim.depth -
        1.23 * (Math.cos(angle) - Math.sin(0.055)) -
        0.085 * Math.sin(lean * Math.PI),
      depth,
    );
    root.rotation.set(angle, yaw, 0, 'YXZ');
    root.rotateY(-swim.roll * 0.55 * lean);
    root.position.set(cx - sx * 0.75 * lean, y, cz - sz * 0.75 * lean);
    props.pose(swim, cx, y, cz, lean);
    const reading = swim.mode === 'paper';
    for (const [suffix, sign] of [
      ['L', 1],
      ['R', -1],
    ] as const) {
      const upper = root.getObjectByName('UpperArm' + suffix);
      const elbow = root.getObjectByName('LowerArm' + suffix);
      const wrist = root.getObjectByName('Wrist' + suffix);
      if (!upper || !elbow || !wrist) continue;
      const raised = reading && swim.finished && suffix === 'L';
      const bendWeight = raised ? 1 : Math.sin(Math.PI * lean);
      if (bendWeight > 0.0001) {
        const thigh = root.getObjectByName('UpperLeg' + suffix);
        const knee = root.getObjectByName('LowerLeg' + suffix);
        const foot = root.getObjectByName('Foot' + suffix);
        if (thigh && knee && foot?.parent) {
          // 部分角色的脚骨是根节点的子骨。保留动画中的踝关节偏移，随小腿一起转动。
          const end = knee.getObjectByName('LowerLeg' + suffix + '_end') ?? foot;
          const detached = !knee.getObjectById(foot.id);
          if (detached) {
            knee.updateWorldMatrix(true, false);
            foot.updateWorldMatrix(true, false);
            ankleOffset.copy(knee.matrixWorld).invert().multiply(foot.matrixWorld);
          }
          if (raised) {
            aimArm(thigh, knee, -sx, 0.69, -sz, 1);
            aimArm(knee, end, -sx + sz * 0.27, -0.25, -sz - sx * 0.27, 1);
          } else {
            aimArm(thigh, knee, -sx - 0.12 * sign * sz, 0.35, -sz + 0.12 * sign * sx, bendWeight);
            aimArm(knee, end, -0.46 * sx, -1, -0.46 * sz, bendWeight);
          }
          if (detached) {
            knee.updateWorldMatrix(true, false);
            footTransform.copy(foot.parent.matrixWorld).invert().multiply(knee.matrixWorld).multiply(ankleOffset);
            footTransform.decompose(foot.position, foot.quaternion, axis);
          }
        }
      }
      const stroke = swim.sweep(sign === 1 ? 'left' : 'right');
      const sweep = moving ? Math.max(stroke, lean * (0.5 + 0.5 * sign * Math.sin(t * 5))) : stroke;
      const side = sign * (0.65 + 1.65 * sweep + Math.sin(lean * Math.PI));
      if (props.paper.visible) {
        // 按报纸左右握点解两段手臂，肘部向外弯曲。
        upper.getWorldPosition(shoulder);
        const a = elbow.getWorldPosition(bend).distanceTo(shoulder);
        const b = wrist.getWorldPosition(grip).distanceTo(bend);
        props.paper.localToWorld(grip.set(sign * 0.31, -0.09, -0.034));
        const reach = Math.max(0.001, grip.distanceTo(shoulder));
        const along = Math.min(a, (reach * reach + a * a - b * b) / (2 * reach));
        axis.copy(grip).sub(shoulder).normalize();
        bend.set(-sz * sign, -0.6, sx * sign);
        bend
          .addScaledVector(axis, -bend.dot(axis))
          .normalize()
          .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
          .addScaledVector(axis, along);
        aimArm(upper, elbow, bend.x, bend.y, bend.z, 1);
        grip.sub(elbow.getWorldPosition(bend));
        aimArm(elbow, wrist, grip.x, grip.y, grip.z, 1);
        const finger = wrist.getObjectByName('Middle3' + suffix);
        if (finger) {
          props.paper.localToWorld(grip.set(sign * 0.296, 0.05, -0.044));
          grip.sub(wrist.getWorldPosition(bend));
          aimArm(wrist, finger, grip.x, grip.y, grip.z, 1);
        }
      } else {
        aimArm(upper, elbow, -sx - side * sz, lean - 1 - 0.35 * sweep, -sz + side * sx, lean);
        aimArm(elbow, wrist, -sx - sign * sz * 0.12, -0.15 + 0.55 * sweep, -sz + sign * sx * 0.12, lean);
      }
    }
    pool.shadow.value.set(cx - center, cz - poolZ, yaw);
    if (swim.mode === 'free') {
      const distance = (6.2 - 2.7 * lean) * orbit.zoom;
      const pitch = MathUtils.lerp(Math.max(0.03, orbit.pitch), 0.54, lean);
      const target = water + 1.5 - 1.32 * depth;
      camera.position.set(
        cx + sin * distance * Math.cos(pitch),
        target + distance * Math.sin(pitch),
        cz + cos * distance * Math.cos(pitch),
      );
      camera.lookAt(cx, target, cz);
    } else {
      const distance = camera.aspect < 1 ? 3.35 : reading ? 0.92 : 1.72;
      const side = reading ? 1.75 : 1.03;
      camera.position.set(cx - sx * distance - sz * side, water + 1.53, cz + sx * side - sz * distance);
      camera.lookAt(cx, water + 0.21, cz);
    }
    if (hud.poolPhase !== 'ready') return;
    if (swim.splash) {
      ctx.audio.playPaddleSplash(swim.splash);
      swim.splash = 0;
    }
    if (swim.mode === 'duck' && !swim.remaining) saveScore();
    refresh -= dt;
    if (refresh > 0) return;
    refresh = 0.09;
    let status = '靠岸自动起身';
    if (reading) {
      status = swim.finished
        ? '读报成功 · 拍一张留念'
        : Math.abs(swim.roll) > 0.13
          ? swim.roll > 0
            ? '左角沾水 · 轻划右手'
            : '右角沾水 · 轻划左手'
          : '保持平稳 · ' + swim.steady.toFixed(1) + ' / 3 秒';
    }
    if (swim.mode === 'duck') {
      const hint =
        swim.fallen > 0
          ? '落水啦，捞回中'
          : Math.abs(swim.duck) < 0.04
            ? '保持平衡'
            : swim.duck > 0
              ? '轻划右手'
              : '轻划左手';
      status =
        (swim.remaining ? Math.ceil(swim.remaining) + ' 秒 · ' + hint : '挑战结束') +
        ' ｜ 本轮最长 ' +
        swim.longest.toFixed(1) +
        ' · 最佳 ' +
        Math.max(best, swim.longest).toFixed(1) +
        ' 秒';
    }
    if (status !== hud.status) {
      hud.status = status;
      publish();
    }
  }

  function update(dt: number, sea?: SeaHud) {
    yard.visible = Math.hypot(camera.position.x - 46, camera.position.z - 15) < 82 || hud.mode === 'salt';
    salt.update(dt, photo);
    pool.clock.value += dt;
    surf.tideTime.value = pool.clock.value;
    const promptRoom = stay.tick(dt);
    ambience(dt, sea);
    if (photo) return;
    const [x, y, z] = player.getPosition();
    if (hud.mode === 'walk') {
      if (!ctx.vehicle.isDriving && !sea && y < water + 0.15 && edgeDistance(x - center, z - poolZ) > 0) {
        enterPool(x, z);
        return;
      }
      if (pass && (x < 78 || x > 122 || z < 15 || z > 52 || ctx.vehicle.isDriving)) {
        pass = changed = false;
        wardrobe.update(false, false, false);
      }
      if (ctx.vehicle.isDriving || (sea && sea.phase !== 'near' && sea.phase !== 'search')) {
        if (sea?.sport === 'boat' && sea.phase === 'play') journey?.sample('ride', x, z);
        else journey?.end();
      } else journey?.sample('walk', x, z);
      // 行车或水上提示拥有独占权，不用空白事件覆盖刚出现的试飞菜单。
      if (ctx.vehicle.isDriving || sea) {
        hud.prompt = '';
        hud.guide = '';
        return;
      }
      hud.house = !!promptRoom;
      hud.houseId = promptRoom ? stay.roomId() : undefined;
      const [prompt = '', guide = ''] = promptRoom ? [promptRoom] : nearby(x, z);
      const toast = salt.toast;
      if (prompt === hud.prompt && guide === hud.guide && toast === hud.toast) return;
      hud.toast = toast;
      hud.prompt = prompt;
      hud.guide = guide;
      if (prompt || guide || toast) publish();
      else ctx.emitWorldEvent('bay-hud');
      return;
    }
    if (hud.mode === 'pool') {
      sound.update(pool.clock.value);
      float(dt);
    } else if (hud.mode === 'stay' && stay.pose(dt)) {
      const [x, , z] = landing(7.95);
      home = [x, climate.heightAt(x, z) - 1.06, z];
      orbit = { ...orbit, yaw: ladderYaw + Math.PI, pitch: 0.26 };
      leave();
    } else if (hud.mode === 'salt') {
      refresh -= dt;
      if (refresh <= 0) {
        refresh = 0.09;
        hud.salt = salt.snapshot();
        publish();
      }
    }
  }
  return {
    control,
    update,
    active: () => hud.mode !== 'walk',
    dispose() {
      if (hud.mode !== 'walk') leave();
      journey?.dispose();
      wardrobe.dispose();
      salt.dispose();
      sound.leave();
      pierSound.dispose();
      recording.dispose();
      ctx.emitWorldEvent('bay-hud');
    },
  };
}
