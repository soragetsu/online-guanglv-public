import {
  DEFAULT_AVATAR_CONFIG,
  FREE_COSMETIC_IDS,
  generateRandomNickname,
  getCosmeticById,
  getOutfitColors,
  getPassportLandmark,
  getVoucherTemplate,
  sanitizeNickname,
  type AvatarConfig,
  type BridgeMode,
  type EconomySnapshot,
  type IGuanglvBridgeAdapter,
  type LedgerEntry,
  type PassportStamp,
  type PlayerProfile,
  type PurchaseCosmeticResponse,
  type RedeemVoucherResponse,
  type RewardActionRequest,
  type RewardActionResponse,
  type SessionBootstrapResponse,
  type UpdateProfilePayload,
  type VoucherTicket,
} from '@guanglv/shared-protocol';

const TOKEN_STORAGE_KEY = 'guanglv_session_token_v1';
const LOCAL_STATE_KEY = 'guanglv_local_fallback_state_v1';
const API_TIMEOUT_MS = 3000;

interface LocalPersistedState {
  token: string;
  profile: PlayerProfile;
  economy: EconomySnapshot;
}

function randomHex(len: number): string {
  const chars = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function randomVoucherCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `GL-${seg(4)}-${seg(4)}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = API_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Full offline/local fallback adapter implementing the exact same IGuanglvBridgeAdapter
 * contract (idempotent ledger, coins, stamps, cosmetics, mock vouchers) when game-server
 * is unreachable.
 */
class LocalFallbackBridgeAdapter implements IGuanglvBridgeAdapter {
  public readonly mode: BridgeMode = 'mock';
  private state: LocalPersistedState | null = null;

  private loadOrCreate(): LocalPersistedState {
    if (this.state) return this.state;
    try {
      const raw = window.localStorage.getItem(LOCAL_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalPersistedState;
        if (parsed?.profile?.userId && parsed?.economy) {
          this.state = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }

    const now = Date.now();
    const userId = `local_${randomHex(10)}`;
    const token = `local_tok_${randomHex(16)}`;
    const starterEntry: LedgerEntry = {
      id: `tx_${randomHex(8)}`,
      userId,
      actionKey: 'welcome:starter_bonus',
      deltaCoins: 100,
      balanceAfter: 100,
      reason: '初登网上广旅 · 见面文旅币礼遇',
      worldId: 'world-hub-port',
      createdAt: now,
    };
    const initial: LocalPersistedState = {
      token,
      profile: {
        userId,
        nickname: generateRandomNickname(),
        avatar: { ...DEFAULT_AVATAR_CONFIG },
        onboarded: false,
        createdAt: now,
        updatedAt: now,
      },
      economy: {
        coins: 100,
        totalEarnedCoins: 100,
        stamps: [],
        unlockedItems: [...FREE_COSMETIC_IDS],
        vouchers: [],
        recentLedger: [starterEntry],
      },
    };
    this.state = initial;
    this.persist();
    return initial;
  }

  private persist(): void {
    if (!this.state) return;
    try {
      window.localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore storage errors
    }
  }

  public async bootstrapSession(): Promise<SessionBootstrapResponse> {
    const s = this.loadOrCreate();
    return {
      mode: 'mock',
      token: s.token,
      profile: structuredClone(s.profile),
      economy: structuredClone(s.economy),
    };
  }

  public async updateProfile(payload: UpdateProfilePayload): Promise<PlayerProfile> {
    const s = this.loadOrCreate();
    const unlocked = new Set(s.economy.unlockedItems);
    const nextAvatar: AvatarConfig = { ...s.profile.avatar };

    if (payload.avatar) {
      if (payload.avatar.gender === 'male' || payload.avatar.gender === 'female') {
        nextAvatar.gender = payload.avatar.gender;
      }
      if (payload.avatar.outfitId && unlocked.has(`outfit:${payload.avatar.outfitId}`)) {
        nextAvatar.outfitId = payload.avatar.outfitId;
        const c = getOutfitColors(payload.avatar.outfitId);
        nextAvatar.primaryColor = c.primaryColor;
        nextAvatar.accentColor = c.accentColor;
      }
      if (payload.avatar.headAccessory && unlocked.has(`head:${payload.avatar.headAccessory}`)) {
        nextAvatar.headAccessory = payload.avatar.headAccessory;
      }
      if (payload.avatar.backAccessory && unlocked.has(`back:${payload.avatar.backAccessory}`)) {
        nextAvatar.backAccessory = payload.avatar.backAccessory;
      }
    }

    s.profile = {
      ...s.profile,
      nickname:
        payload.nickname !== undefined ? sanitizeNickname(payload.nickname) : s.profile.nickname,
      avatar: nextAvatar,
      onboarded: payload.onboarded ?? s.profile.onboarded,
      updatedAt: Date.now(),
    };
    this.persist();
    return structuredClone(s.profile);
  }

  public async claimReward(req: RewardActionRequest): Promise<RewardActionResponse> {
    const s = this.loadOrCreate();
    if (s.economy.recentLedger.some((e) => e.actionKey === req.actionKey)) {
      return {
        granted: false,
        alreadyClaimed: true,
        deltaCoins: 0,
        economy: structuredClone(s.economy),
        message: '该探索奖励已领取过',
      };
    }

    const landmarkDef = req.stampId ? getPassportLandmark(req.stampId) : undefined;
    const delta = Math.max(0, Math.min(500, landmarkDef ? landmarkDef.rewardCoins : req.deltaCoins));
    const now = Date.now();
    s.economy.coins += delta;
    s.economy.totalEarnedCoins += delta;
    s.economy.recentLedger.unshift({
      id: `tx_${randomHex(8)}`,
      userId: s.profile.userId,
      actionKey: req.actionKey,
      deltaCoins: delta,
      balanceAfter: s.economy.coins,
      reason: req.reason,
      worldId: req.worldId,
      createdAt: now,
    });

    let stamp: PassportStamp | undefined;
    if (req.stampId && !s.economy.stamps.some((st) => st.stampId === req.stampId)) {
      stamp = {
        stampId: req.stampId,
        worldId: landmarkDef?.worldId ?? req.worldId,
        worldName: landmarkDef?.worldName ?? req.worldId,
        label: landmarkDef?.label ?? req.reason,
        collectedAt: now,
      };
      s.economy.stamps.push(stamp);
    }

    this.persist();
    return {
      granted: true,
      alreadyClaimed: false,
      deltaCoins: delta,
      economy: structuredClone(s.economy),
      stamp,
      message: `${req.reason} · 广旅币 +${delta}`,
    };
  }

  public async purchaseCosmetic(itemId: string): Promise<PurchaseCosmeticResponse> {
    const s = this.loadOrCreate();
    const item = getCosmeticById(itemId);
    if (!item) return { ok: false, error: '商品不存在', economy: structuredClone(s.economy) };
    if (s.economy.unlockedItems.includes(itemId)) {
      return { ok: true, alreadyOwned: true, economy: structuredClone(s.economy) };
    }
    if (s.economy.coins < item.priceCoins) {
      return {
        ok: false,
        error: `广旅币不足（需 ${item.priceCoins}，当前 ${s.economy.coins}）`,
        economy: structuredClone(s.economy),
      };
    }
    s.economy.coins -= item.priceCoins;
    s.economy.unlockedItems.push(itemId);
    s.economy.recentLedger.unshift({
      id: `tx_${randomHex(8)}`,
      userId: s.profile.userId,
      actionKey: `buy:${itemId}`,
      deltaCoins: -item.priceCoins,
      balanceAfter: s.economy.coins,
      reason: `解锁装扮 · ${item.name}`,
      worldId: 'global',
      createdAt: Date.now(),
    });
    this.persist();
    return { ok: true, economy: structuredClone(s.economy) };
  }

  public async redeemVoucher(templateId: string): Promise<RedeemVoucherResponse> {
    const s = this.loadOrCreate();
    const tpl = getVoucherTemplate(templateId);
    if (!tpl) return { ok: false, error: '券模板不存在', economy: structuredClone(s.economy) };
    if (s.economy.coins < tpl.costCoins) {
      return {
        ok: false,
        error: `广旅币不足（需 ${tpl.costCoins}，当前 ${s.economy.coins}）`,
        economy: structuredClone(s.economy),
      };
    }
    const now = Date.now();
    const code = randomVoucherCode();
    const voucher: VoucherTicket = {
      voucherId: `v_${randomHex(8)}`,
      templateId: tpl.templateId,
      code,
      title: tpl.title,
      discountLabel: tpl.discountLabel,
      venueName: tpl.venueName,
      worldId: tpl.worldId,
      redeemUrl: `/redeem/${code}`,
      issuedAt: now,
      expiresAt: now + tpl.validDays * 24 * 3600 * 1000,
      redeemed: false,
      redeemedAt: null,
    };
    s.economy.coins -= tpl.costCoins;
    s.economy.vouchers.unshift(voucher);
    s.economy.recentLedger.unshift({
      id: `tx_${randomHex(8)}`,
      userId: s.profile.userId,
      actionKey: `voucher:${voucher.voucherId}`,
      deltaCoins: -tpl.costCoins,
      balanceAfter: s.economy.coins,
      reason: `兑换礼遇券 · ${tpl.title}`,
      worldId: tpl.worldId,
      createdAt: now,
    });
    this.persist();
    return { ok: true, voucher, economy: structuredClone(s.economy) };
  }

  public async verifyVoucherCode(code: string) {
    const s = this.loadOrCreate();
    const v = s.economy.vouchers.find((x) => x.code === code.trim().toUpperCase());
    return v ? { ok: true, voucher: structuredClone(v) } : { ok: false, error: '未找到该券码' };
  }

  public async markVoucherRedeemed(code: string) {
    const s = this.loadOrCreate();
    const v = s.economy.vouchers.find((x) => x.code === code.trim().toUpperCase());
    if (!v) return { ok: false, error: '未找到该券码' };
    v.redeemed = true;
    v.redeemedAt = Date.now();
    this.persist();
    return { ok: true, voucher: structuredClone(v) };
  }
}

/**
 * Primary hybrid bridge:
 * Connects to `@guanglv/game-server` (/api/*) with a 3-second timeout and automatically
 * degrades to LocalFallbackBridgeAdapter with zero crashes if backend is offline.
 */
export class HybridGuanglvBridge implements IGuanglvBridgeAdapter {
  private activeMode: BridgeMode = 'mock';
  private token: string | null = null;
  private readonly fallback = new LocalFallbackBridgeAdapter();

  public get mode(): BridgeMode {
    return this.activeMode;
  }

  public getToken(): string | null {
    return this.token;
  }

  private getSavedToken(): string | null {
    try {
      return window.localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private saveToken(tok: string): void {
    this.token = tok;
    try {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, tok);
    } catch {
      // ignore
    }
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    return headers;
  }

  public async bootstrapSession(existingToken?: string | null): Promise<SessionBootstrapResponse> {
    const tok = existingToken ?? this.getSavedToken();
    try {
      const res = await fetchWithTimeout('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tok }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as SessionBootstrapResponse;
      this.activeMode = 'server';
      this.saveToken(data.token);
      return data;
    } catch {
      this.activeMode = 'mock';
      const localRes = await this.fallback.bootstrapSession();
      this.token = localRes.token;
      return localRes;
    }
  }

  public async updateProfile(payload: UpdateProfilePayload): Promise<PlayerProfile> {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout('/api/profile', {
          method: 'PATCH',
          headers: this.authHeaders(),
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { profile: PlayerProfile };
        return data.profile;
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.updateProfile(payload);
  }

  public async claimReward(req: RewardActionRequest): Promise<RewardActionResponse> {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout('/api/economy/reward', {
          method: 'POST',
          headers: this.authHeaders(),
          body: JSON.stringify(req),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as RewardActionResponse;
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.claimReward(req);
  }

  public async purchaseCosmetic(itemId: string): Promise<PurchaseCosmeticResponse> {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout('/api/economy/purchase', {
          method: 'POST',
          headers: this.authHeaders(),
          body: JSON.stringify({ itemId }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as PurchaseCosmeticResponse;
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.purchaseCosmetic(itemId);
  }

  public async redeemVoucher(templateId: string): Promise<RedeemVoucherResponse> {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout('/api/economy/redeem-voucher', {
          method: 'POST',
          headers: this.authHeaders(),
          body: JSON.stringify({ templateId }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as RedeemVoucherResponse;
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.redeemVoucher(templateId);
  }

  public async verifyVoucherCode(code: string) {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout(`/api/vouchers/${encodeURIComponent(code)}`, {
          method: 'GET',
        });
        return (await res.json()) as { ok: boolean; voucher?: VoucherTicket; error?: string };
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.verifyVoucherCode(code);
  }

  public async markVoucherRedeemed(code: string) {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout(`/api/vouchers/${encodeURIComponent(code)}/redeem`, {
          method: 'POST',
        });
        return (await res.json()) as { ok: boolean; voucher?: VoucherTicket; error?: string };
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.markVoucherRedeemed(code);
  }
}
