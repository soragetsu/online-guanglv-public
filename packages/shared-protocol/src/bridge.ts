import type {
  EconomySnapshot,
  FishCatchRequest,
  FishCatchResponse,
  MiniGameRecordRequest,
  MiniGameRecordResponse,
  PurchaseCosmeticResponse,
  RedeemVoucherResponse,
  RewardActionRequest,
  RewardActionResponse,
  VoucherTicket,
} from './economy';
import type { ServerEnvironmentState } from './environment';
import type { AvatarConfig, PlayerProfile } from './profile';

export type BridgeMode = 'mock' | 'server' | 'yijianyou';

export interface SessionBootstrapResponse {
  mode: BridgeMode;
  token: string;
  profile: PlayerProfile;
  economy: EconomySnapshot;
  environment?: ServerEnvironmentState;
  wsUrl?: string;
}

export interface UpdateProfilePayload {
  nickname?: string;
  avatar?: Partial<AvatarConfig>;
  onboarded?: boolean;
}

export interface IGuanglvBridgeAdapter {
  readonly mode: BridgeMode;
  bootstrapSession(existingToken?: string | null): Promise<SessionBootstrapResponse>;
  getEnvironment?(): Promise<ServerEnvironmentState | null>;
  updateProfile(payload: UpdateProfilePayload): Promise<PlayerProfile>;
  claimReward(req: RewardActionRequest): Promise<RewardActionResponse>;
  purchaseCosmetic(itemId: string): Promise<PurchaseCosmeticResponse>;
  redeemVoucher(templateId: string): Promise<RedeemVoucherResponse>;
  verifyVoucherCode(code: string): Promise<{ ok: boolean; voucher?: VoucherTicket; error?: string }>;
  markVoucherRedeemed(code: string): Promise<{ ok: boolean; voucher?: VoucherTicket; error?: string }>;
  recordMiniGameScore(req: MiniGameRecordRequest): Promise<MiniGameRecordResponse>;
  recordFishCatch(req: FishCatchRequest): Promise<FishCatchResponse>;
}
