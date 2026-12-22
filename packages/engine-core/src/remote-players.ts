import * as THREE from 'three';
import {
  getCosmeticById,
  normalizeAvatarConfig,
  type ActiveEmoteState,
  type ActivityPresenceState,
  type AvatarConfig,
  type PlayerAnimState,
  type PlayerPresenceState,
  type VehicleKind,
} from '@guanglv/shared-protocol';
import { AssetKit, CC0_ASSETS } from './asset-kit';
import { applyAvatarAppearanceAsync, updateNameplateSprite } from './avatar-appearance';
import { StyleUnifier } from './style-unifier';
import { VehicleRegistry } from './vehicle-registry';

interface RemotePlayerEntry {
  sessionId: string;
  state: PlayerPresenceState;
  root: THREE.Group;
  avatarHolder: THREE.Group;
  vehicleShell: THREE.Group;
  nameplate: THREE.Sprite;
  mixer: THREE.AnimationMixer | null;
  actions: Map<PlayerAnimState, THREE.AnimationAction>;
  currentAnim: PlayerAnimState;
  loadedGender: 'male' | 'female' | null;
  appearanceHash: string;
  shownEmoteText: string | null;
  vehicleKindShown: VehicleKind | null;
  // Smooth interpolation targets
  legacyRaft?: boolean;
  raftShift?: number;
  currPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  currYaw: number;
  targetYaw: number;
}

function hashAppearance(raw: AvatarConfig): string {
  const a = normalizeAvatarConfig(raw);
  return `${a.gender}|${a.outfitId}|${a.primaryColor}|${a.accentColor}|${a.headAccessory}|${a.backAccessory}|${a.vehiclePaint ?? 'default'}|${a.hairId ?? 'casual'}|${a.topId ?? 'casual'}|${a.bottomId ?? 'casual'}|${a.shoesId ?? 'casual'}|${a.adDecalId ?? 'none'}`;
}

function resolveRemoteVehicleColors(avatar: AvatarConfig): { primary: string; accent: string } {
  if (avatar.vehiclePaint && avatar.vehiclePaint !== 'default') {
    const paint = getCosmeticById(`vehicle-paint:${avatar.vehiclePaint}`);
    if (paint?.primaryColor) {
      return {
        primary: paint.primaryColor,
        accent: paint.accentColor ?? avatar.accentColor,
      };
    }
  }
  return { primary: avatar.primaryColor, accent: avatar.accentColor };
}

function activityLabel(activity: ActivityPresenceState | null | undefined): string {
  if (!activity) return '';
  const labels: Record<ActivityPresenceState['kind'], string> = {
    swim: '游泳', kayak: '皮划艇', flyboard: '水上飞人', floating: '盐海漂浮',
    'salt-art': '盐画', 'water-house': '水屋', photography: '摄影', tide: '赶海',
  };
  return labels[activity.kind] ?? '';
}

function buildCompactRemoteVehicle(
  kind: VehicleKind,
  primaryHex: string,
  accentHex: string,
  unifier: StyleUnifier
): THREE.Group {
  const def = VehicleRegistry.get(kind);
  const proxy = def.visual.remoteProxy;
  const g = new THREE.Group();
  const bodyMat = unifier.getToonMaterial(primaryHex);
  const accentMat = unifier.getToonMaterial(accentHex);
  const darkMat = unifier.getToonMaterial(0x1e293b);
  const glassMat = unifier.getToonMaterial(0x38bdf8);

  if (proxy.style === 'scooter') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 1.4), darkMat);
    deck.position.set(0, 0.34, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 0.9), bodyMat);
    body.position.set(0, 0.62, 0.35);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.78, 0.24), bodyMat);
    shield.position.set(0, 0.78, -0.55);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), accentMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.24, -0.56);
    g.add(deck, body, shield, bar);
    for (const wz of [-0.62, 0.56]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10), darkMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.24, wz);
      g.add(wheel);
    }
    return g;
  }

  const len = proxy.length;
  const h = proxy.height;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, h, len), bodyMat);
  chassis.position.set(0, 0.4 + h * 0.5, 0);
  chassis.castShadow = true;
  g.add(chassis);

  if (proxy.hasCabin) {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.62, 2.05), glassMat);
    cabin.position.set(0, 1.38, 0.12);
    g.add(cabin);
  }
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, len * 0.88), accentMat);
  stripe.position.set(0, 0.72, 0);
  g.add(stripe);

  for (const [wx, wz] of [
    [-0.92, -1.35],
    [0.92, -1.35],
    [-0.92, 1.35],
    [0.92, 1.35],
  ]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10), darkMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.36, wz);
    g.add(w);
  }
  return g;
}

/**
 * Manages all remote multiplayer avatars inside the currently mounted world scene.
 * Uses smooth entity interpolation (100ms-class exponential damping) so 12Hz WS sync
 * renders at silky 60FPS with minimal Draw Call overhead.
 */
export class RemotePlayerManager {
  private scene: THREE.Scene | null = null;
  private readonly entries = new Map<string, RemotePlayerEntry>();
  private localSessionId: string | null = null;

  constructor(
    private readonly assetKit: AssetKit,
    private readonly styleUnifier: StyleUnifier
  ) {}

  public setLocalSessionId(sessionId: string | null): void {
    this.localSessionId = sessionId;
    if (sessionId && this.entries.has(sessionId)) {
      this.removePlayer(sessionId);
    }
  }

  public attachToScene(scene: THREE.Scene | null): void {
    if (this.scene === scene) return;
    if (this.scene) {
      for (const entry of this.entries.values()) {
        this.scene.remove(entry.root);
      }
    }
    this.scene = scene;
    if (this.scene) {
      for (const entry of this.entries.values()) {
        this.scene.add(entry.root);
        this.syncVehicleState(entry);
      }
    }
  }

  public applySnapshot(players: PlayerPresenceState[]): void {
    const validIds = new Set<string>();
    for (const p of players) {
      if (p.sessionId === this.localSessionId) continue;
      validIds.add(p.sessionId);
      this.upsertPlayer(p);
    }
    for (const sid of Array.from(this.entries.keys())) {
      if (!validIds.has(sid)) {
        this.removePlayer(sid);
      }
    }
  }

  public upsertPlayer(player: PlayerPresenceState): void {
    if (player.sessionId === this.localSessionId) return;
    const existing = this.entries.get(player.sessionId);
    if (existing) {
      this.patchPlayer(player.sessionId, player);
      return;
    }

    const root = new THREE.Group();
    root.name = `remote-player-${player.sessionId}`;
    root.position.set(player.position[0], player.position[1], player.position[2]);
    root.rotation.y = player.yaw;

    const avatarHolder = new THREE.Group();
    const vehicleShell = new THREE.Group();
    const emoteText =
      player.emote && player.emote.expiresAt > Date.now() ? player.emote.text : null;
    const nameplate = updateNameplateSprite(
      null,
      player.nickname,
      emoteText || activityLabel(player.activity),
      player.avatar.primaryColor
    );
    nameplate.position.set(0, 2.35, 0);

    root.add(avatarHolder, vehicleShell, nameplate);
    if (this.scene) {
      this.scene.add(root);
    }

    const entry: RemotePlayerEntry = {
      sessionId: player.sessionId,
      state: { ...player },
      root,
      avatarHolder,
      vehicleShell,
      nameplate,
      mixer: null,
      actions: new Map(),
      currentAnim: 'idle',
      loadedGender: null,
      appearanceHash: '',
      shownEmoteText: emoteText,
      vehicleKindShown: null,
      currPos: new THREE.Vector3(...player.position),
      targetPos: new THREE.Vector3(...player.position),
      currYaw: player.yaw,
      targetYaw: player.yaw,
    };

    this.entries.set(player.sessionId, entry);
    void this.syncVisualModel(entry);
    this.syncVehicleState(entry);
  }

  public patchPlayer(sessionId: string, patch: Partial<PlayerPresenceState>): void {
    if (sessionId === this.localSessionId) return;
    const entry = this.entries.get(sessionId);
    if (!entry) return;

    const previous = entry.state;
    const prevNick = previous.nickname;
    const prevColor = entry.state.avatar.primaryColor;
    entry.state = { ...entry.state, ...patch };

    if (patch.position) {
      entry.targetPos.set(patch.position[0], patch.position[1], patch.position[2]);
      // Teleport immediately if distance jumped > 18m (e.g. respawn)
      if (entry.currPos.distanceTo(entry.targetPos) > 18) {
        entry.currPos.copy(entry.targetPos);
      }
    }
    if (patch.yaw !== undefined) {
      entry.targetYaw = patch.yaw;
    }
    if (patch.avatar) {
      void this.syncVisualModel(entry);
    }
    if (
      entry.state.mode !== previous.mode ||
      entry.state.vehicleKind !== previous.vehicleKind ||
      Boolean(entry.state.raft) !== Boolean(previous.raft) ||
      (this.scene?.userData.raftFactory && (patch.anim || patch.position)) ||
      patch.avatar
    ) {
      this.syncVehicleState(entry);
    }
    if (
      (patch.nickname && patch.nickname !== prevNick) ||
      (patch.avatar && patch.avatar.primaryColor !== prevColor)
    ) {
      updateNameplateSprite(
        entry.nameplate,
        entry.state.nickname,
        entry.shownEmoteText || activityLabel(entry.state.activity),
        entry.state.avatar.primaryColor
      );
    }
    if (patch.activity) {
      updateNameplateSprite(
        entry.nameplate,
        entry.state.nickname,
        entry.shownEmoteText || activityLabel(entry.state.activity),
        entry.state.avatar.primaryColor
      );
    }
    if (patch.anim) {
      this.playEntryAnim(entry, patch.anim);
    }
  }

  public triggerEmote(sessionId: string, emote: ActiveEmoteState): void {
    const entry = this.entries.get(sessionId);
    if (!entry) return;
    entry.state.emote = emote;
    entry.shownEmoteText = emote.text;
    updateNameplateSprite(
      entry.nameplate,
      entry.state.nickname,
      emote.text,
      entry.state.avatar.primaryColor
    );
    if (emote.id === 'wave' || emote.id === 'photo') {
      this.playEntryAnim(entry, 'wave');
    } else if (emote.id === 'cheer') {
      this.playEntryAnim(entry, 'cheer');
    }
  }

  public removePlayer(sessionId: string): void {
    const entry = this.entries.get(sessionId);
    if (!entry) return;
    entry.mixer?.stopAllAction();
    this.scene?.remove(entry.root);
    // 使尚在加载的配饰失效，避免离线后重新挂到旧角色。
    entry.avatarHolder.userData.__appearanceGen = undefined;
    StyleUnifier.disposeSubtree(entry.avatarHolder);
    StyleUnifier.disposeSubtree(entry.vehicleShell);
    const mat = entry.nameplate.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.dispose();
    this.entries.delete(sessionId);
  }

  public clear(): void {
    for (const sid of Array.from(this.entries.keys())) {
      this.removePlayer(sid);
    }
  }

  public getRemotePlayersCount(): number {
    return this.entries.size;
  }

  public update(dt: number, eye?: THREE.Vector3): void {
    const now = Date.now();
    const posSmooth = 1 - Math.exp(-12 * dt);
    const yawSmooth = 1 - Math.exp(-14 * dt);
    const local = this.scene?.userData.localRaft;
    if (local) {
      local.count = 0;
      local.nearest = Infinity;
    }

    for (const entry of this.entries.values()) {
      entry.currPos.lerp(entry.targetPos, posSmooth);
      const diff = Math.atan2(
        Math.sin(entry.targetYaw - entry.currYaw),
        Math.cos(entry.targetYaw - entry.currYaw)
      );
      entry.currYaw += diff * yawSmooth;

      entry.root.position.copy(entry.currPos);
      entry.root.rotation.y = entry.currYaw;
      const distanceSq = eye ? eye.distanceToSquared(entry.currPos) : 0;
      entry.root.visible = !this.scene?.userData.raftFactory || distanceSq < 115 * 115;
      if (!entry.root.visible) continue;
      entry.mixer?.update(dt);
      const raft =
        entry.state.raft ??
        (entry.legacyRaft
          ? {
              stroke: 0.65,
              phase: now * 0.004,
              moored: (entry.state.speedKmh ?? 0) < 1,
            }
          : null);
      if (raft) {
        // 同时登艇时只在显示层错开重合船体，不修改服务端坐标或操舵结果。

        if (local) {
          const dx = entry.currPos.x - local.position.x,
            dz = entry.currPos.z - local.position.z;
          const distance = dx * dx + dz * dz;
          if (distance < 100 * 100) {
            local.count++;
            if (distance < local.nearest) {
              local.nearest = distance;
              local.ahead = dx * local.right.z - dz * local.right.x;
            }
          }
          const side = dx * local.right.x + dz * local.right.z;
          const along = Math.abs(dx * local.right.z - dz * local.right.x);
          const sign =
            local.side ||
            (Math.abs(local.offset) > local.room - 3
              ? -Math.sign(local.offset)
              : Math.abs(side) > 0.35
                ? Math.sign(side)
                : entry.raftShift
                  ? Math.sign(entry.raftShift)
                  : entry.sessionId < (this.localSessionId ?? '')
                    ? -1
                    : 1);
          const separation =
            Math.max(0, 2.7 - Math.abs(side)) * (1 - THREE.MathUtils.smoothstep(along, 1.4, 3.7));
          const target = THREE.MathUtils.clamp(
            sign * separation,
            -local.room - local.offset - side,
            local.room - local.offset - side
          );
          entry.raftShift = THREE.MathUtils.damp(
            entry.raftShift ?? 0,
            along < 3.7 && Math.abs(side) < 2.7 ? target : 0,
            14,
            dt
          );
          entry.root.position.addScaledVector(local.right, entry.raftShift);
        } else entry.raftShift = 0;
        const paddle = entry.vehicleShell.getObjectByName('paddle');
        if (paddle) {
          const amp = raft.moored ? 0 : raft.stroke;
          paddle.rotation.z = THREE.MathUtils.damp(
            paddle.rotation.z,
            Math.sin(raft.phase) * amp * 0.65,
            14,
            dt
          );
          paddle.rotation.y = THREE.MathUtils.damp(
            paddle.rotation.y,
            Math.cos(raft.phase) * amp * 0.36,
            14,
            dt
          );
          paddle.parent?.userData.syncPaddler?.(distanceSq < 36 * 36);
        }
      }

      // Clear expired emote bubble automatically
      if (entry.shownEmoteText && (!entry.state.emote || entry.state.emote.expiresAt < now)) {
        entry.shownEmoteText = null;
        entry.state.emote = null;
        updateNameplateSprite(
          entry.nameplate,
          entry.state.nickname,
          null,
          entry.state.avatar.primaryColor
        );
      }
    }
  }

  private async syncVisualModel(entry: RemotePlayerEntry): Promise<void> {
    const avatar = normalizeAvatarConfig(entry.state.avatar);
    entry.state.avatar = avatar;
    const nextHash = hashAppearance(avatar);
    if (entry.appearanceHash === nextHash && entry.loadedGender === avatar.gender) {
      return;
    }
    entry.appearanceHash = nextHash;

    const gender = avatar.gender;
    if (entry.loadedGender !== gender) {
      entry.loadedGender = gender;
      const url = gender === 'female' ? CC0_ASSETS.characters.femaleA : CC0_ASSETS.characters.maleA;
      const inst = await this.assetKit.instantiate(url, this.styleUnifier, {
        targetHeightMeters: gender === 'female' ? 1.72 : 1.78,
        yawOffset: Math.PI,
        unifyToon: false,
        paletteBlend: 0,
        castShadow: true,
        receiveShadow: true,
      });
      if (!inst) return;
      // 加载期间可能已换房、离线或更换形象。
      if (this.entries.get(entry.sessionId) !== entry || entry.loadedGender !== gender) {
        StyleUnifier.disposeSubtree(inst.root);
        return;
      }

      entry.mixer?.stopAllAction();
      StyleUnifier.disposeSubtree(entry.avatarHolder);
      entry.avatarHolder.clear();
      entry.actions.clear();
      entry.avatarHolder.add(inst.root);

      if (inst.animations.length > 0) {
        entry.mixer = new THREE.AnimationMixer(inst.root);
        const findClip = (name: string) =>
          inst.animations.find((c) => c.name.toLowerCase() === name.toLowerCase());
        const mapping: Record<PlayerAnimState, string[]> = {
          idle: ['idle', 'characterarmature|idle_neutral', 'characterarmature|idle', 'static'],
          walk: ['walk', 'characterarmature|walk'],
          sprint: ['sprint', 'run', 'characterarmature|run', 'walk'],
          jump: ['jump', 'fall'],
          sit: ['sit', 'drive', 'idle'],
          drive: ['drive', 'sit', 'idle', 'characterarmature|idle'],
          wave: ['wave', 'characterarmature|wave', 'interact-right', 'emote-yes', 'idle'],
          cheer: ['cheer', 'interact', 'characterarmature|interact', 'wave', 'emote-yes', 'idle'],
        };
        for (const [k, list] of Object.entries(mapping) as Array<[PlayerAnimState, string[]]>) {
          const clip = list.map(findClip).find(Boolean);
          if (clip) entry.actions.set(k, entry.mixer.clipAction(clip));
        }
        entry.actions.get(entry.state.anim ?? 'idle')?.play();
        entry.currentAnim = entry.state.anim ?? 'idle';
      }
    }

    await applyAvatarAppearanceAsync(
      entry.avatarHolder,
      entry.state.avatar,
      this.styleUnifier,
      this.assetKit
    );
    if (this.scene?.userData.raftFactory || entry.state.worldId === 'world-baishawan') {
      // 远处游客仅保留面积最大的两块蒙皮投影。
      const parts: THREE.Mesh[] = [];
      entry.avatarHolder.traverse((o) => {
        if (o instanceof THREE.Mesh && o.castShadow) parts.push(o);
      });
      parts.sort(
        (a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count
      );
      for (const part of parts.slice(2)) part.castShadow = false;
    }
  }

  private syncVehicleState(entry: RemotePlayerEntry): void {
    const makeRaft = this.scene?.userData.raftFactory;
    // 旧服务可能只回传坐姿及坐标，只有世界确认位于可漂水面才补艇。
    entry.legacyRaft = !!(
      makeRaft &&
      entry.state.raft == null &&
      entry.state.anim === 'sit' &&
      entry.state.mode === 'on-foot' &&
      this.scene?.userData.onRaftWater?.(entry.state.position)
    );
    if ((entry.state.raft || entry.legacyRaft) && makeRaft) {
      if (entry.vehicleShell.userData.__paintKey !== 'raft') {
        StyleUnifier.disposeSubtree(entry.vehicleShell);
        entry.vehicleShell.clear().add(makeRaft(entry.sessionId));
        entry.vehicleShell.userData.__paintKey = 'raft';
      }
      entry.avatarHolder.visible = false;
      entry.nameplate.position.set(0, 2, 0);
      return;
    }
    const isDriving = entry.state.mode === 'driving' && entry.state.vehicleKind !== null;
    if (!isDriving) {
      if (entry.vehicleShell.children.length) StyleUnifier.disposeSubtree(entry.vehicleShell);
      entry.vehicleShell.clear();
      delete entry.vehicleShell.userData.__paintKey;
      entry.vehicleKindShown = null;
      entry.avatarHolder.visible = true;
      entry.avatarHolder.position.set(0, 0, 0);
      entry.nameplate.position.set(0, 2.35, 0);
      return;
    }

    const kind = entry.state.vehicleKind!;
    const def = VehicleRegistry.get(kind);
    const paintKey = `${kind}:${entry.state.avatar.vehiclePaint ?? 'default'}:${entry.state.avatar.primaryColor}`;
    if ((entry.vehicleShell.userData.__paintKey as string | undefined) !== paintKey) {
      if (entry.vehicleShell.children.length) StyleUnifier.disposeSubtree(entry.vehicleShell);
      entry.vehicleShell.clear();
      delete entry.vehicleShell.userData.__paintKey;
      const colors = resolveRemoteVehicleColors(entry.state.avatar);
      entry.vehicleShell.add(
        buildCompactRemoteVehicle(kind, colors.primary, colors.accent, this.styleUnifier)
      );
      entry.vehicleShell.userData.__paintKey = paintKey;
      entry.vehicleKindShown = kind;
      this.styleUnifier.registerDynamicSubtree(entry.vehicleShell);
    }

    if (def.descriptor.capabilities.openRider) {
      entry.avatarHolder.visible = true;
      entry.avatarHolder.position.set(...def.visual.riderOffset);
      entry.nameplate.position.set(0, def.visual.remoteProxy.nameplateY, 0);
    } else {
      entry.avatarHolder.visible = false;
      entry.nameplate.position.set(0, def.visual.remoteProxy.nameplateY, 0);
    }
  }

  private playEntryAnim(entry: RemotePlayerEntry, next: PlayerAnimState): void {
    if (entry.currentAnim === next) return;
    const prevAct = entry.actions.get(entry.currentAnim);
    const nextAct = entry.actions.get(next) ?? entry.actions.get('idle');
    if (nextAct) {
      nextAct.reset().fadeIn(0.14).play();
      prevAct?.fadeOut(0.14);
      entry.currentAnim = next;
    }
  }
}
