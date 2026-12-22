import type { ServerEnvironmentState } from './environment';
import type { ControlMode, VehicleKind } from './input';
import type { AvatarConfig } from './profile';
import type { Vec3Tuple } from './world';

export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'jump'
  | 'sit'
  | 'drive'
  | 'wave'
  | 'cheer';

export type QuickEmoteId = 'wave' | 'cheer' | 'hi' | 'photo' | 'go';

export interface QuickEmoteDef {
  id: QuickEmoteId;
  label: string;
  bubbleText: string;
  anim?: 'wave' | 'cheer';
}

export const QUICK_EMOTES: readonly QuickEmoteDef[] = [
  { id: 'wave', label: '挥手', bubbleText: '👋 你好呀，老友！', anim: 'wave' },
  { id: 'cheer', label: '点赞', bubbleText: '🎉 广旅这风景绝了！', anim: 'cheer' },
  { id: 'photo', label: '合影', bubbleText: '📸 来合张明信片吧！', anim: 'wave' },
  { id: 'go', label: '兜风', bubbleText: '🛵 骑小电驴去逛骑楼街！' },
  { id: 'hi', label: '八桂', bubbleText: '🌿 欢迎来到网上广旅！' },
];

export interface ActiveEmoteState {
  id: QuickEmoteId;
  text: string;
  expiresAt: number;
}

export interface PlayerPresenceState {
  userId: string;
  sessionId: string;
  nickname: string;
  worldId: string;
  avatar: AvatarConfig;
  mode: ControlMode;
  vehicleKind: VehicleKind | null;
  position: Vec3Tuple;
  yaw: number;
  speedKmh: number;
  anim: PlayerAnimState;
  raft?: {stroke:number;phase:number;moored:boolean} | null;
  /** 白沙湾活动状态，只传输受限枚举与双桨占用，便于同房间隔离显示。 */
  activity?: ActivityPresenceState | null;
  emote?: ActiveEmoteState | null;
  updatedAt: number;
}

export type ActivityPresenceState = {
  worldId: 'world-baishawan';
  kind: 'swim' | 'kayak' | 'flyboard' | 'floating' | 'salt-art' | 'water-house' | 'photography' | 'tide';
  phase: 'near' | 'choose' | 'play' | 'pause' | 'result' | 'search' | 'inspect' | 'observe' | 'book' | 'active' | 'leaving';
  /** 双人皮划艇的左右桨占用，服务端只广播本玩家声明，不替玩家结算。 */
  paddle?: 'left' | 'right' | 'both' | null;
  seatId?: string | null;
  updatedAt: number;
};

export interface LocalPosePacket {
  mode: ControlMode;
  vehicleKind: VehicleKind | null;
  position: Vec3Tuple;
  yaw: number;
  speedKmh: number;
  anim: PlayerAnimState;
  raft?: {stroke:number;phase:number;moored:boolean} | null;
  activity?: ActivityPresenceState | null;
}

export type WsClientMessage =
  | {
      type: 'join';
      token: string;
      worldId: string;
      pose?: LocalPosePacket;
    }
  | {
      type: 'switch_world';
      worldId: string;
      pose?: LocalPosePacket;
    }
  | {
      type: 'pose';
      pose: LocalPosePacket;
    }
  | {
      type: 'profile_sync';
      nickname: string;
      avatar: AvatarConfig;
    }
  | {
      type: 'emote';
      emoteId: QuickEmoteId;
      text: string;
    }
  | {
      type: 'ping';
      t: number;
    }
  | {
      type: 'request_environment';
    };

export type WsServerMessage =
  | {
      type: 'welcome';
      sessionId: string;
      userId: string;
      worldId: string;
      serverTime: number;
      environment?: ServerEnvironmentState;
    }
  | {
      type: 'environment_sync';
      environment: ServerEnvironmentState;
    }
  | {
      type: 'room_snapshot';
      worldId: string;
      players: PlayerPresenceState[];
      onlineTotal: number;
    }
  | {
      type: 'player_joined';
      player: PlayerPresenceState;
      onlineTotal: number;
    }
  | {
      type: 'player_updated';
      sessionId: string;
      patch: Partial<PlayerPresenceState>;
    }
  | {
      type: 'player_left';
      sessionId: string;
      onlineTotal: number;
    }
  | {
      type: 'player_emote';
      sessionId: string;
      emote: ActiveEmoteState;
    }
  | {
      type: 'pong';
      t: number;
      serverTime: number;
    }
  | {
      type: 'error';
      seatId?: string;
      code: string;
      message: string;
    };
