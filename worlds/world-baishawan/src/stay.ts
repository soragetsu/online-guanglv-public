import type { Ground } from './terrain';
import { shoal } from './reef-window';
import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { Surface } from './jet';
import { aimArm } from './spa';
import { deck, furnish, ladderLanding, localToWorld, waterHouseRooms, worldToLocal } from './water-house';

export function createStay(ctx: WorldRuntimeContext, height: Surface, grain: THREE.Texture, ground: Ground) {
  const { camera, player } = ctx;
  const { root } = player;
  const rooms = waterHouseRooms.map(room => ({ room, ...furnish(ctx, grain, room), updateFish: shoal(ctx, height, ground, room) }));
  let current = rooms[2];
  const { room } = current;
  let door = 0,
    curtain = 0,
    closeCamera = false;
  const checkedRooms = new Set<string>();
  const openRooms = new Set<string>();
  let action = '',
    nodeId = '',
    elapsed = 0,
    climbing = false,
    chair = 1;
  let start: Vec3Tuple = localToWorld(room, 0, 0, -5.8);
  let orbit = ctx.getCameraState();
  let lastX = 0,
    lastZ = 0;
  const hand = new THREE.Vector3();
  function nearby() {
    const [px, y, pz] = player.getPosition();
    const candidate = rooms
      .map(item => ({ item, local: worldToLocal(item.room, px, pz) }))
      .filter(({ local }) => Math.abs(local[0]) < 6.8 && local[1] > -7.6 && local[1] < 7.6)
      .sort((a, b) => Math.hypot(...a.local) - Math.hypot(...b.local))[0];
    if (candidate && Math.abs(y - deck) <= 0.48) current = candidate.item;
    const [x, z] = worldToLocal(current.room, px, pz);
    if (Math.abs(y - deck) > 0.48 || Math.abs(x) > 6.5) return '';
    if (!checkedRooms.has(current.room.id) && Math.abs(x) < 1.65 && Math.abs(z + 5) < 2) { nodeId = `${current.room.id}:entry`; return `入住 ${current.room.id}`; }
    if (!checkedRooms.has(current.room.id)) { nodeId = ''; return ''; }
    if (z > 5 && z <= 7.25 && x > 4.24) { nodeId = `${current.room.id}:ladder`; return '沿梯下水'; }
    if (z > 4.8 && z < 7 && Math.abs(Math.abs(x) - 3.28) < 1.53) { nodeId = `${current.room.id}:terrace-seat`; return '坐看海景'; }
    if ((current.room.id === 'E02' || current.room.id === 'E04' || current.room.id === 'N02' || current.room.id === 'N04') && x > 1.25 && x < 4.55 && z > -3.5 && z < -1.55) { nodeId = `${current.room.id}:private-pool`; return '私池泡脚'; }
    if (Math.abs(z - 4.37) < 1.48 && Math.abs(x) < 4.8) {
      if (openRooms.has(current.room.id) && Math.abs(z - 4.37) < 0.64) { nodeId = ''; return ''; }
      nodeId = `${current.room.id}:curtain`; return openRooms.has(current.room.id) ? '合上白帘' : '拉开白帘';
    }
    if (x < -1.36 && x > -4.8 && z > -1.24 && z < 2.85) { nodeId = `${current.room.id}:bed`; return '躺下听海'; }
    if (Math.abs(x) < 1.54 && z > -0.45 && z < 2.92) { nodeId = `${current.room.id}:reef-window`; return '俯看鱼群'; }
    nodeId = '';
    return '';
  }
  function releaseCamera() {
    if (closeCamera) ctx.setWorldActivity(null);
    closeCamera = false;
  }
  function begin(prompt: string) {
    if (!prompt || prompt !== nearby()) return false;
    ctx.audio.playUiConfirm();
    if (prompt.startsWith('入住 ')) { current = rooms.find(item => item.room.id === prompt.slice(3)) ?? current; checkedRooms.add(current.room.id); }
    else if (prompt.includes('白帘')) { if (openRooms.has(current.room.id)) openRooms.delete(current.room.id); else openRooms.add(current.room.id); }
    else {
      start = player.getPosition();
      orbit = ctx.getCameraState();
      chair = Math.sign(worldToLocal(current.room, start[0], start[2])[0]) || 1;
      action = prompt;
      elapsed = 0;
      climbing = false;
      releaseCamera();
      ctx.setWorldActivity({
        active: true,
        takeCamera: true,
        detachPlayerPhysics: true,
        suppressDefaultMovement: true,
      });
      player.setPhotoPose('stand');
      if (action === '坐看海景') player.setSeatedOnBench(true);
      if (action === '沿梯下水') start = ladderLanding(current.room);
      ctx.alignCameraTo(Math.PI, 0.15);
    }
    return true;
  }
  function leave() {
    player.setSeatedOnBench(false);
    player.setPhotoPose('none');
    root.rotation.set(0, 0, 0, 'XYZ');
    ctx.setWorldActivity(null);
    ctx.teleportPlayerOnFoot(start, orbit.yaw);
    ctx.alignCameraTo(orbit.yaw, orbit.pitch);
    action = '';
  }
  function update(dt: number, walking: boolean, photo: boolean) {
    const [px, , pz] = player.getPosition();
    const [x, z] = worldToLocal(current.room, px, pz);
    const near = Math.abs(x) < 10 && Math.abs(z) < 12;
    for (const item of rooms) item.lamp.intensity = item === current && near ? 2 + ctx.getEnvironmentSnapshot().nightFactor * 24 : 0;
    for (const item of rooms) {
      const [roomX, roomZ] = worldToLocal(item.room, px, pz);
      const itemNear = Math.abs(roomX) < 10 && Math.abs(roomZ) < 12;
      item.updateFish(dt, itemNear, item === current && Math.hypot(px - lastX, pz - lastZ) < dt * 0.25 && Math.hypot(x, z - 1.4) < 2.4);
    }
    lastX = px;
    lastZ = pz;
    if (near) {
      // 门洞本身始终可通行，靠近门廊时门扇自动打开，入住只是记录房间状态，
      // 不再形成“必须先进入才能开门”的自锁。
      door = THREE.MathUtils.damp(door, (checkedRooms.has(current.room.id) || z < -3.2) ? 1 : 0, 6, dt);
      curtain = THREE.MathUtils.damp(curtain, openRooms.has(current.room.id) ? 1 : 0, 5, dt);
      for (const { s, cloth, door: panel } of current.leaves) {
        panel.position.x = s * door * 1.12;
        cloth(dt, curtain);
      }
      if (current.doorBlock.isEnabled() && door > 0.75) current.doorBlock.setEnabled(false);

      const blocked = curtain < 0.44;
      if (current.curtainBlock.isEnabled() !== blocked) current.curtainBlock.setEnabled(blocked);
    }
    if (photo) return;
    if (walking && !ctx.vehicle.isDriving && Math.abs(x) < 6.7 && z > -7.4 && z < 7.3) {
      if (!closeCamera) ctx.setWorldActivity({ active: true, takeCamera: true });
      closeCamera = true;
      const state = ctx.getCameraState();
      player.updateFollowCamera(
        camera,
        dt,
        { ...state, zoom: Math.min(state.zoom, z > 4.4 ? 0.245 : 0.4), pitch: Math.min(state.pitch, 0.48) },
        ctx.physics,
      );
    } else releaseCamera();
    if (!action) return;
    elapsed += climbing ? -dt : dt;
    const yaw = ctx.getCameraState().yaw - Math.PI;
    if (action === '坐看海景' || action === '私池泡脚') {
      player.updateSeated(dt);
      if (action === '私池泡脚') {
        root.position.set(...localToWorld(current.room, 2.9, 0.18, -2.55));
        root.rotation.set(0, current.room.yaw + Math.PI, 0);
        camera.position.set(...localToWorld(current.room, 4.7, 1.45, 0.1));
        camera.lookAt(...localToWorld(current.room, 2.9, 0.25, -2.55));
        return;
      }
      root.position.set(...localToWorld(current.room, chair * 3.28, 0.065, 6.56));
      root.rotation.set(0, current.room.yaw + Math.PI, 0);
      camera.position.set(...localToWorld(current.room, chair * 3.28 + 1.23, 1.67, 4.67));
      camera.lookAt(...localToWorld(current.room, chair * 3.28, 0.73, 8));
      return;
    }
    player.syncVisual(dt, 1);
    if (action === '躺下听海') {
      root.rotation.set(Math.PI / 2, current.room.yaw + Math.PI, 0, 'YXZ');
      root.position.set(...localToWorld(current.room, -3.25, 0.9, 1.67));
      camera.position.set(...localToWorld(current.room, -2.75, 1.62, -0.07));
      camera.lookAt(...localToWorld(current.room, 0.2 - 4 * Math.sin(yaw), 0.75, 4.4 * Math.cos(yaw)));
    } else if (action === '俯看鱼群') {
      root.position.set(...localToWorld(current.room, 0, 0, -0.18));
      root.rotation.set(0, Math.PI, 0);
      camera.position.set(...localToWorld(current.room, 0, 1.81, 0.64));
      camera.lookAt(...localToWorld(current.room, 0, -1.2, 1.45));
    } else {
      const u = THREE.MathUtils.smoothstep(elapsed, 0, 0.53);
      const down = THREE.MathUtils.smoothstep(elapsed, 0.35, 1.72);
      const ladderSurface = localToWorld(current.room, 5.42, 0, 7.51);
      const y = height(ladderSurface[0], ladderSurface[2]) - 0.85;
      const ladder = localToWorld(current.room, 5.42, 0, 6.15 + 1.36 * u);
      root.position.set(ladder[0], THREE.MathUtils.lerp(deck, y, down), ladder[2]);
      root.rotation.set(0, 0, 0);
      for (const [suffix, side] of [
        ['L', 1],
        ['R', -1],
      ] as const) {
        const upper = root.getObjectByName('UpperArm' + suffix);
        const elbow = root.getObjectByName('LowerArm' + suffix);
        const wrist = root.getObjectByName('Wrist' + suffix);
        if (!upper || !elbow || !wrist) continue;
        aimArm(upper, elbow, 0.28 * side, -0.63, -0.75, u);
        elbow.getWorldPosition(hand);
        aimArm(
          elbow,
          wrist,
          localToWorld(current.room, 5.42 + side * 0.38, 0, 6.15)[0] - hand.x,
          root.position.y + 1.31 - hand.y,
          localToWorld(current.room, 5.42 + side * 0.38, 1.31, 7.14)[2] - hand.z,
          u,
        );
      }
      const ladderCam = localToWorld(current.room, 8.16, 1.98 - down * 2.29, 9.04);
      camera.position.set(...ladderCam);
      camera.lookAt(root.position.x, root.position.y + 1.07, root.position.z);
      if (!climbing && elapsed >= 1.19 && elapsed - dt < 1.19) ctx.audio.playPaddleSplash(0.46);
      if (climbing && elapsed <= 0) leave();
    }
  }
  return {
    nearby,
    get nodeId() { return nodeId; },
    begin,
    update,
    leave,
    get action() {
      return action;
    },
    climb() {
      climbing = true;
      elapsed = Math.min(1.72, elapsed);
    },
    dispose() {
      for (const item of rooms) item.map.dispose();
      if (action) player.setSeatedOnBench(false);
    },
  };
}
