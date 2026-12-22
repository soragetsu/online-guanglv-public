import crypto from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  QUICK_EMOTES,
  sanitizeNickname,
  type ActiveEmoteState,
  type AvatarConfig,
  type PlayerPresenceState,
  type WsClientMessage,
  type WsServerMessage,
} from '@guanglv/shared-protocol';
import type { GameDatabase } from './db';
import type { ServerEnvironmentService } from './environment-service';

interface ConnectedClient {
  sessionId: string;
  userId: string;
  ws: WebSocket;
  worldId: string;
  presence: PlayerPresenceState;
  lastPoseMs: number;
  lastHeartbeatMs: number;
}

export class WorldRoomManager {
  private readonly wss: WebSocketServer;
  private readonly clients = new Map<string, ConnectedClient>();
  private readonly rooms = new Map<string, Set<string>>();
  private readonly activityReservations = new Map<string, string>();
  private readonly heartbeatTimer: NodeJS.Timeout;
  private readonly envSyncTimer: NodeJS.Timeout;
  private readonly unsubscribeEnv: () => void;

  constructor(
    server: HttpServer,
    private readonly db: GameDatabase,
    private readonly envService: ServerEnvironmentService,
    wsPath = '/ws'
  ) {
    this.wss = new WebSocketServer({ server, path: wsPath });
    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req));

    this.unsubscribeEnv = this.envService.subscribe((envState) => {
      this.broadcastAll({ type: 'environment_sync', environment: envState });
    });

    this.envSyncTimer = setInterval(() => {
      if (this.clients.size > 0) {
        this.broadcastAll({
          type: 'environment_sync',
          environment: this.envService.getSnapshot(),
        });
      }
    }, 30_000);

    this.heartbeatTimer = setInterval(() => {
      const now = Date.now();
      for (const client of this.clients.values()) {
        if (now - client.lastHeartbeatMs > 35_000) {
          client.ws.terminate();
          this.handleDisconnect(client.sessionId);
        }
      }
    }, 10_000);
  }

  public getOnlineTotal(): number {
    return this.clients.size;
  }

  public getRoomCounts(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [worldId, set] of this.rooms.entries()) {
      out[worldId] = set.size;
    }
    return out;
  }

  public broadcastProfileUpdate(userId: string, nickname: string, avatar: AvatarConfig): void {
    for (const client of this.clients.values()) {
      if (client.userId !== userId) continue;
      client.presence.nickname = nickname;
      client.presence.avatar = avatar;
      client.presence.updatedAt = Date.now();
      this.broadcastToRoom(
        client.worldId,
        {
          type: 'player_updated',
          sessionId: client.sessionId,
          patch: { nickname, avatar, updatedAt: client.presence.updatedAt },
        },
        client.sessionId
      );
    }
  }

  private send(ws: WebSocket, msg: WsServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcastAll(msg: WsServerMessage): void {
    const payload = JSON.stringify(msg);
    for (const client of this.clients.values()) {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(payload);
      }
    }
  }

  private broadcastToRoom(worldId: string, msg: WsServerMessage, excludeSessionId?: string): void {
    const room = this.rooms.get(worldId);
    if (!room) return;
    const payload = JSON.stringify(msg);
    for (const sid of room) {
      if (sid === excludeSessionId) continue;
      const peer = this.clients.get(sid);
      if (peer && peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(payload);
      }
    }
  }

  private getRoomSnapshot(worldId: string): PlayerPresenceState[] {
    const room = this.rooms.get(worldId);
    if (!room) return [];
    const list: PlayerPresenceState[] = [];
    const now = Date.now();
    for (const sid of room) {
      const c = this.clients.get(sid);
      if (!c) continue;
      if (c.presence.emote && c.presence.emote.expiresAt < now) {
        c.presence.emote = null;
      }
      list.push(c.presence);
    }
    return list;
  }

  private addToRoom(worldId: string, sessionId: string): void {
    let set = this.rooms.get(worldId);
    if (!set) {
      set = new Set<string>();
      this.rooms.set(worldId, set);
    }
    set.add(sessionId);
  }

  private removeFromRoom(worldId: string, sessionId: string): void {
    const set = this.rooms.get(worldId);
    if (!set) return;
    set.delete(sessionId);
    if (set.size === 0) {
      this.rooms.delete(worldId);
    }
  }

  private releaseActivityReservation(sessionId: string): void {
    for (const [key, owner] of this.activityReservations) {
      if (owner === sessionId) this.activityReservations.delete(key);
    }
  }

  private reserveActivity(
    ws: WebSocket,
    sessionId: string,
    worldId: string,
    activity: PlayerPresenceState['activity'],
  ) {
    this.releaseActivityReservation(sessionId);
    if (worldId !== 'world-baishawan' || activity?.worldId !== worldId) return null;
    if (activity.seatId) {
      const key = worldId + ':' + activity.seatId;
      if (this.activityReservations.has(key)) {
        this.send(ws, {
          type: 'error', code: 'ACTIVITY_OCCUPIED', seatId: activity.seatId,
          message: '该活动位置已有玩家使用',
        });
        return null;
      }
      this.activityReservations.set(key, sessionId);
    }
    return {
      worldId: activity.worldId,
      kind: activity.kind,
      phase: activity.phase,
      paddle: activity.paddle ?? null,
      seatId: activity.seatId ?? null,
      updatedAt: Date.now(),
    };
  }

  private handleConnection(ws: WebSocket, _req: IncomingMessage): void {
    let boundSessionId: string | null = null;

    ws.on('message', (raw) => {
      let msg: WsClientMessage;
      try {
        msg = JSON.parse(String(raw)) as WsClientMessage;
      } catch {
        this.send(ws, { type: 'error', code: 'BAD_JSON', message: 'Invalid JSON payload' });
        return;
      }

      if (msg.type === 'ping') {
        if (boundSessionId) {
          const c = this.clients.get(boundSessionId);
          if (c) c.lastHeartbeatMs = Date.now();
        }
        this.send(ws, { type: 'pong', t: msg.t, serverTime: Date.now() });
        return;
      }

      if (msg.type === 'request_environment') {
        this.send(ws, {
          type: 'environment_sync',
          environment: this.envService.getSnapshot(),
        });
        return;
      }

      if (msg.type === 'join') {
        if (boundSessionId) {
          this.handleDisconnect(boundSessionId);
          boundSessionId = null;
        }
        const session = this.db.bootstrapSession(msg.token);
        const sessionId = `s_${crypto.randomBytes(6).toString('hex')}`;
        const worldId = (msg.worldId || 'world-hub-port').slice(0, 64);
        const now = Date.now();
        const presence: PlayerPresenceState = {
          userId: session.profile.userId,
          sessionId,
          nickname: session.profile.nickname,
          worldId,
          avatar: session.profile.avatar,
          mode: msg.pose?.mode ?? 'on-foot',
          vehicleKind: msg.pose?.vehicleKind ?? null,
          raft: msg.pose?.raft ?? null,
          position: msg.pose?.position ?? [0, 0.2, 40],
          yaw: msg.pose?.yaw ?? 0,
          speedKmh: msg.pose?.speedKmh ?? 0,
          anim: msg.pose?.anim ?? 'idle',
          activity: this.reserveActivity(ws, sessionId, worldId, msg.pose?.activity),
          emote: null,
          updatedAt: now,
        };

        const client: ConnectedClient = {
          sessionId,
          userId: session.profile.userId,
          ws,
          worldId,
          presence,
          lastPoseMs: 0,
          lastHeartbeatMs: now,
        };

        boundSessionId = sessionId;
        this.clients.set(sessionId, client);
        this.addToRoom(worldId, sessionId);
        this.send(ws, {
          type: 'welcome',
          sessionId,
          userId: session.profile.userId,
          worldId,
          serverTime: now,
          environment: this.envService.getSnapshot(now),
        });
        this.send(ws, {
          type: 'room_snapshot',
          worldId,
          players: this.getRoomSnapshot(worldId),
          onlineTotal: this.clients.size,
        });
        this.broadcastToRoom(
          worldId,
          {
            type: 'player_joined',
            player: presence,
            onlineTotal: this.clients.size,
          },
          sessionId
        );
        return;
      }

      if (!boundSessionId) return;
      const client = this.clients.get(boundSessionId);
      if (!client) return;
      client.lastHeartbeatMs = Date.now();

      if (msg.type === 'switch_world') {
        const nextWorldId = (msg.worldId || 'world-hub-port').slice(0, 64);
        if (nextWorldId === client.worldId) return;
        const oldWorldId = client.worldId;
        client.presence.activity = this.reserveActivity(ws, client.sessionId, nextWorldId, msg.pose?.activity);
        this.removeFromRoom(oldWorldId, client.sessionId);
        this.broadcastToRoom(oldWorldId, {
          type: 'player_left',
          sessionId: client.sessionId,
          onlineTotal: this.clients.size,
        });

        client.worldId = nextWorldId;
        client.presence.worldId = nextWorldId;
        if (msg.pose) {
          client.presence.mode = msg.pose.mode;
          client.presence.raft = msg.pose.raft ?? null;
          client.presence.vehicleKind = msg.pose.vehicleKind;
          client.presence.position = msg.pose.position;
          client.presence.yaw = msg.pose.yaw;
          client.presence.speedKmh = msg.pose.speedKmh;
          client.presence.anim = msg.pose.anim;
        }
        client.presence.updatedAt = Date.now();
        this.addToRoom(nextWorldId, client.sessionId);

        this.send(ws, {
          type: 'room_snapshot',
          worldId: nextWorldId,
          players: this.getRoomSnapshot(nextWorldId),
          onlineTotal: this.clients.size,
        });
        this.broadcastToRoom(
          nextWorldId,
          {
            type: 'player_joined',
            player: client.presence,
            onlineTotal: this.clients.size,
          },
          client.sessionId
        );
        return;
      }

      if (msg.type === 'pose') {
        const now = Date.now();
        // Throttle inbound pose updates to ~20Hz max per client
        if (now - client.lastPoseMs < 45) return;
        client.lastPoseMs = now;
        const p = msg.pose;
        client.presence.mode = p.mode;
        client.presence.raft = client.worldId === 'world-gulongshan' && p.raft && Number.isFinite(p.raft.phase) && Number.isFinite(p.raft.stroke)
          ? {phase:p.raft.phase, stroke: Math.min(1,Math.max(0,p.raft.stroke)),moored:!!p.raft.moored} : null;
        client.presence.vehicleKind = p.vehicleKind;
        client.presence.position = [
          Math.round(p.position[0] * 100) / 100,
          Math.round(p.position[1] * 100) / 100,
          Math.round(p.position[2] * 100) / 100,
        ];
        client.presence.yaw = Math.round(p.yaw * 1000) / 1000;
        client.presence.speedKmh = Math.round(p.speedKmh);
        client.presence.anim = p.anim;
        client.presence.activity = this.reserveActivity(ws, client.sessionId, client.worldId, p.activity);
        client.presence.updatedAt = now;

        this.broadcastToRoom(
          client.worldId,
          {
            type: 'player_updated',
            sessionId: client.sessionId,
            patch: {
              mode: client.presence.mode,
              vehicleKind: client.presence.vehicleKind,
              raft:client.presence.raft,
              position: client.presence.position,
              yaw: client.presence.yaw,
              speedKmh: client.presence.speedKmh,
              anim: client.presence.anim,
              activity: client.presence.activity,
              updatedAt: now,
            },
          },
          client.sessionId
        );
        return;
      }

      if (msg.type === 'profile_sync') {
        const nickname = sanitizeNickname(msg.nickname);
        client.presence.nickname = nickname;
        client.presence.avatar = msg.avatar;
        client.presence.updatedAt = Date.now();
        this.broadcastToRoom(
          client.worldId,
          {
            type: 'player_updated',
            sessionId: client.sessionId,
            patch: {
              nickname,
              avatar: msg.avatar,
              updatedAt: client.presence.updatedAt,
            },
          },
          client.sessionId
        );
        return;
      }

      if (msg.type === 'emote') {
        const def = QUICK_EMOTES.find((e) => e.id === msg.emoteId);
        const text = (def?.bubbleText ?? msg.text ?? '👋').slice(0, 32);
        const emote: ActiveEmoteState = {
          id: msg.emoteId,
          text,
          expiresAt: Date.now() + 4200,
        };
        client.presence.emote = emote;
        this.broadcastToRoom(client.worldId, {
          type: 'player_emote',
          sessionId: client.sessionId,
          emote,
        });
      }
    });

    ws.on('close', () => {
      if (boundSessionId) {
        this.handleDisconnect(boundSessionId);
        boundSessionId = null;
      }
    });

    ws.on('error', () => {
      if (boundSessionId) {
        this.handleDisconnect(boundSessionId);
        boundSessionId = null;
      }
    });
  }

  private handleDisconnect(sessionId: string): void {
    const client = this.clients.get(sessionId);
    if (!client) return;
    this.clients.delete(sessionId);
    this.removeFromRoom(client.worldId, sessionId);
    this.releaseActivityReservation(sessionId);
    this.broadcastToRoom(client.worldId, {
      type: 'player_left',
      sessionId,
      onlineTotal: this.clients.size,
    });
  }

  public close(): void {
    clearInterval(this.heartbeatTimer);
    clearInterval(this.envSyncTimer);
    this.unsubscribeEnv();
    this.wss.close();
  }
}
