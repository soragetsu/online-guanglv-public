import type { Vec3Tuple } from './world';

export interface PlayerPresenceState {
  sessionId: string;
  displayName: string;
  worldId: string;
  vehicleColor: string;
  position: Vec3Tuple;
  yaw: number;
  speedKmh: number;
  updatedAt: number;
}

export type BridgeMode = 'mock' | 'yijianyou';

export interface PassportStamp {
  stampId: string;
  worldId: string;
  worldName: string;
  collectedAt: number;
}

export interface VoucherTicket {
  voucherId: string;
  code: string;
  title: string;
  discountLabel: string;
  worldId: string;
  redeemUrl: string;
  issuedAt: number;
  redeemed: boolean;
}

export interface IGuanglvBridgeAdapter {
  readonly mode: BridgeMode;
  loginAsGuest(nickname?: string): Promise<{ userId: string; nickname: string; points: number }>;
  awardPassportStamp(worldId: string): Promise<PassportStamp>;
  issueVoucher(worldId: string): Promise<VoucherTicket>;
}
