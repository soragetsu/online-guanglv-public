import type {
  ActiveEmoteState,
  AvatarConfig,
  LocalPosePacket,
  PlayerPresenceState,
  QuickEmoteId,
  ServerEnvironmentState,
  WsClientMessage,
  WsServerMessage,
} from '@guanglv/shared-protocol';

export interface MultiplayerClientCallbacks {
  onBayOccupied?: (seatId: string) => void;
  onStatusChange?: (status: 'connecting' | 'online' | 'offline-fallback') => void;
  onWelcome?: (
    sessionId: string,
    userId: string,
    worldId: string,
    environment?: ServerEnvironmentState
  ) => void;
  onEnvironmentSync?: (environment: ServerEnvironmentState) => void;
  onSnapshot?: (worldId: string, players: PlayerPresenceState[], onlineTotal: number) => void;
  onPlayerJoined?: (player: PlayerPresenceState, onlineTotal: number) => void;
  onPlayerUpdated?: (sessionId: string, patch: Partial<PlayerPresenceState>) => void;
  onPlayerLeft?: (sessionId: string, onlineTotal: number) => void;
  onPlayerEmote?: (sessionId: string, emote: ActiveEmoteState) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private currentWorldId = 'world-hub-port';
  private lastPose: LocalPosePacket | undefined;
  private lastPoseSentAt = -Infinity;
  private disposed = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempts = 0;

  constructor(private readonly callbacks: MultiplayerClientCallbacks) {}

  private buildWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  public connect(token: string, worldId: string, initialPose?: LocalPosePacket): void {
    this.token = token;
    this.currentWorldId = worldId;
    this.lastPose = initialPose;
    this.disposed = false;
    this.openSocket();
  }

  private openSocket(): void {
    if (this.disposed || !this.token) return;
    this.cleanupSocketOnly();
    this.callbacks.onStatusChange?.('connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.buildWsUrl());
    } catch {
      this.callbacks.onStatusChange?.('offline-fallback');
      return;
    }

    this.ws = ws;
    const connectTimeout = window.setTimeout(() => {
      if (ws.readyState === WebSocket.CONNECTING) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        this.callbacks.onStatusChange?.('offline-fallback');
      }
    }, 3000);

    ws.onopen = () => {
      window.clearTimeout(connectTimeout);
      this.reconnectAttempts = 0;
      this.callbacks.onStatusChange?.('online');
      this.send({
        type: 'join',
        token: this.token!,
        worldId: this.currentWorldId,
        pose: this.lastPose,
      });
      this.pingTimer = window.setInterval(() => {
        this.send({ type: 'ping', t: Date.now() });
      }, 15_000);
    };

    ws.onmessage = (ev) => {
      let msg: WsServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as WsServerMessage;
      } catch {
        return;
      }
      switch (msg.type) {
        case 'error':
          if (msg.code === 'ACTIVITY_OCCUPIED' && msg.seatId) this.callbacks.onBayOccupied?.(msg.seatId);
          break;
        case 'welcome':
          this.callbacks.onWelcome?.(msg.sessionId, msg.userId, msg.worldId, msg.environment);
          if (msg.environment) {
            this.callbacks.onEnvironmentSync?.(msg.environment);
          }
          break;
        case 'environment_sync':
          this.callbacks.onEnvironmentSync?.(msg.environment);
          break;
        case 'room_snapshot':
          this.callbacks.onSnapshot?.(msg.worldId, msg.players, msg.onlineTotal);
          break;
        case 'player_joined':
          this.callbacks.onPlayerJoined?.(msg.player, msg.onlineTotal);
          break;
        case 'player_updated':
          this.callbacks.onPlayerUpdated?.(msg.sessionId, msg.patch);
          break;
        case 'player_left':
          this.callbacks.onPlayerLeft?.(msg.sessionId, msg.onlineTotal);
          break;
        case 'player_emote':
          this.callbacks.onPlayerEmote?.(msg.sessionId, msg.emote);
          break;
        default:
          break;
      }
    };

    ws.onclose = () => {
      window.clearTimeout(connectTimeout);
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.disposed) return;
      this.callbacks.onStatusChange?.('offline-fallback');
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // Handled silently by onclose to keep console clean in offline fallback mode
    };
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    if (this.reconnectAttempts >= 6) return;
    const delay = Math.min(15_000, 2000 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private send(msg: WsClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public switchWorld(worldId: string, pose?: LocalPosePacket): void {
    this.currentWorldId = worldId;
    if (pose) this.lastPose = pose;
    this.send({ type: 'switch_world', worldId, pose });
  }

  public sendPose(pose: LocalPosePacket): void {
    const previous = this.lastPose;
    const now = performance.now();
    // 按服务端广播精度比较。静止时每秒校准，漂流仍逐包同步划桨相位。
    if (
      previous && now - this.lastPoseSentAt < 1000 &&
      !pose.raft && !previous.raft &&
      pose.activity?.kind === previous.activity?.kind &&
      pose.activity?.phase === previous.activity?.phase &&
      pose.activity?.seatId === previous.activity?.seatId &&
      pose.activity?.paddle === previous.activity?.paddle &&
      pose.mode === previous.mode && pose.vehicleKind === previous.vehicleKind &&
      pose.anim === previous.anim && pose.speedKmh === 0 && previous.speedKmh === 0 &&
      Math.round(pose.yaw * 1000) === Math.round(previous.yaw * 1000) &&
      pose.position.every((value, i) => Math.round(value * 100) === Math.round(previous.position[i] * 100))
    ) return;

    this.lastPose = pose;
    this.lastPoseSentAt = now;
    this.send({ type: 'pose', pose });
  }

  public syncProfile(nickname: string, avatar: AvatarConfig): void {
    this.send({ type: 'profile_sync', nickname, avatar });
  }

  public sendEmote(emoteId: QuickEmoteId, text: string): void {
    this.send({ type: 'emote', emoteId, text });
  }

  public requestEnvironment(): void {
    this.send({ type: 'request_environment' });
  }

  private cleanupSocketOnly(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocketOnly();
  }
}
