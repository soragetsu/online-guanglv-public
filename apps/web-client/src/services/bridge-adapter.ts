import {
  DEFAULT_AVATAR_CONFIG,
  ECONOMY_RULES,
  FREE_COSMETIC_IDS,
  generateRandomNickname,
  getCosmeticById,
  getFishSpeciesById,
  getOutfitColors,
  getPassportLandmark,
  rewardKey,
  getVoucherTemplate,
  normalizeAvatarConfig,
  sanitizeNickname,
  type AvatarConfig,
  type BridgeMode,
  type EconomySnapshot,
  type FishCatchRequest,
  type FishCatchResponse,
  type FishingDexEntry,
  type IGuanglvBridgeAdapter,
  type LedgerEntry,
  type MiniGameRecordRequest,
  type MiniGameRecordResponse,
  type PassportStamp,
  type PlayerProfile,
  type PurchaseCosmeticResponse,
  type RedeemVoucherResponse,
  type RewardActionRequest,
  type RewardActionResponse,
  type ServerEnvironmentState,
  type SessionBootstrapResponse,
  type UpdateProfilePayload,
  type VoucherTicket,
} from '@guanglv/shared-protocol';

const TOKEN_STORAGE_KEY = 'guanglv_session_token_v1';
// 离线档案只含 JSON 数据，兼容尚未提供结构化克隆的安卓浏览器。
function cloneLocal<T>(value: T): T {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}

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
          parsed.profile.avatar = normalizeAvatarConfig(parsed.profile.avatar);
          const unlockedSet = new Set<string>(FREE_COSMETIC_IDS);
          for (const id of parsed.economy.unlockedItems ?? []) unlockedSet.add(id);
          parsed.economy.unlockedItems = Array.from(unlockedSet);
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
        miniGameScores: {},
        fishingDex: {},
        miniGameAchievements: [],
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
      profile: cloneLocal(s.profile),
      economy: cloneLocal(s.economy),
    };
  }

  public async getEnvironment(): Promise<ServerEnvironmentState | null> {
    return null;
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
      if (
        payload.avatar.vehiclePaint &&
        (payload.avatar.vehiclePaint === 'default' ||
          unlocked.has(`vehicle-paint:${payload.avatar.vehiclePaint}`))
      ) {
        nextAvatar.vehiclePaint = payload.avatar.vehiclePaint;
      }
      if (payload.avatar.hairId && unlocked.has(`hair:${payload.avatar.hairId}`)) {
        nextAvatar.hairId = payload.avatar.hairId;
      }
      if (payload.avatar.topId && unlocked.has(`top:${payload.avatar.topId}`)) {
        nextAvatar.topId = payload.avatar.topId;
      }
      if (payload.avatar.bottomId && unlocked.has(`bottom:${payload.avatar.bottomId}`)) {
        nextAvatar.bottomId = payload.avatar.bottomId;
      }
      if (payload.avatar.shoesId && unlocked.has(`shoes:${payload.avatar.shoesId}`)) {
        nextAvatar.shoesId = payload.avatar.shoesId;
      }
      if (
        payload.avatar.adDecalId &&
        (payload.avatar.adDecalId === 'none' || unlocked.has(`ad-decal:${payload.avatar.adDecalId}`))
      ) {
        nextAvatar.adDecalId = payload.avatar.adDecalId;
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
    return cloneLocal(s.profile);
  }

  public async claimReward(req: RewardActionRequest): Promise<RewardActionResponse> {
    const s = this.loadOrCreate();
    if (s.economy.recentLedger.some((e) => e.actionKey === rewardKey(req))
        || (req.stampId && s.economy.stamps.some(stamp => stamp.stampId === req.stampId))) {
      return {
        granted: false,
        alreadyClaimed: true,
        deltaCoins: 0,
        economy: cloneLocal(s.economy),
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
      actionKey: rewardKey(req),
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
        details: req.details,
      };
      s.economy.stamps.push(stamp);
    }

    this.persist();
    return {
      granted: true,
      alreadyClaimed: false,
      deltaCoins: delta,
      economy: cloneLocal(s.economy),
      stamp,
      message: `${req.reason} · 广旅币 +${delta}`,
    };
  }

  public async purchaseCosmetic(itemId: string): Promise<PurchaseCosmeticResponse> {
    const s = this.loadOrCreate();
    const item = getCosmeticById(itemId);
    if (!item) return { ok: false, error: '商品不存在', economy: cloneLocal(s.economy) };
    if (s.economy.unlockedItems.includes(itemId)) {
      return { ok: true, alreadyOwned: true, economy: cloneLocal(s.economy) };
    }
    if (s.economy.coins < item.priceCoins) {
      return {
        ok: false,
        error: `广旅币不足（需 ${item.priceCoins}，当前 ${s.economy.coins}）`,
        economy: cloneLocal(s.economy),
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
    return { ok: true, economy: cloneLocal(s.economy) };
  }

  public async redeemVoucher(templateId: string): Promise<RedeemVoucherResponse> {
    const s = this.loadOrCreate();
    const tpl = getVoucherTemplate(templateId);
    if (!tpl) return { ok: false, error: '券模板不存在', economy: cloneLocal(s.economy) };
    if (s.economy.coins < tpl.costCoins) {
      return {
        ok: false,
        error: `广旅币不足（需 ${tpl.costCoins}，当前 ${s.economy.coins}）`,
        economy: cloneLocal(s.economy),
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
    return { ok: true, voucher, economy: cloneLocal(s.economy) };
  }

  public async verifyVoucherCode(code: string) {
    const s = this.loadOrCreate();
    const v = s.economy.vouchers.find((x) => x.code === code.trim().toUpperCase());
    return v ? { ok: true, voucher: cloneLocal(v) } : { ok: false, error: '未找到该券码' };
  }

  public async markVoucherRedeemed(code: string) {
    const s = this.loadOrCreate();
    const v = s.economy.vouchers.find((x) => x.code === code.trim().toUpperCase());
    if (!v) return { ok: false, error: '未找到该券码' };
    v.redeemed = true;
    v.redeemedAt = Date.now();
    this.persist();
    return { ok: true, voucher: cloneLocal(v) };
  }

  public async recordMiniGameScore(req: MiniGameRecordRequest): Promise<MiniGameRecordResponse> {
    const s = this.loadOrCreate();
    const scores = (s.economy.miniGameScores ??= {});
    const achievements = (s.economy.miniGameAchievements ??= []);
    const prev = scores[req.gameId];
    const score = Math.max(0, Math.round(req.score));
    const safeReward = ECONOMY_RULES.clampMiniGameReward(req.rewardCoins);
    const bonus = !prev && score > 0 ? ECONOMY_RULES.minigameFirstPlayBonus : 0;
    const deltaCoins = safeReward + bonus;
    const now = Date.now();
    const isNewBest = !prev || score > prev.bestScore;
    const bestScore = Math.max(prev?.bestScore ?? 0, score);

    scores[req.gameId] = {
      gameId: req.gameId,
      bestScore,
      playCount: (prev?.playCount ?? 0) + 1,
      totalCoinsEarned: (prev?.totalCoinsEarned ?? 0) + deltaCoins,
      lastPlayedAt: now,
    };

    if (req.achievementIds) {
      for (const aid of req.achievementIds) {
        if (!achievements.includes(aid)) achievements.push(aid);
      }
    }

    if (deltaCoins > 0) {
      s.economy.coins += deltaCoins;
      s.economy.totalEarnedCoins += deltaCoins;
      s.economy.recentLedger.unshift({
        id: `tx_${randomHex(8)}`,
        userId: s.profile.userId,
        actionKey: `mg:${req.gameId}:${now}:${randomHex(4)}`,
        deltaCoins,
        balanceAfter: s.economy.coins,
        reason: `游玩「${req.gameTitle}」得分 ${score}${bonus > 0 ? '（含首玩礼遇）' : ''}`,
        worldId: req.worldId,
        createdAt: now,
      });
    }

    this.persist();
    return {
      ok: true,
      deltaCoins,
      isNewBest,
      bestScore,
      economy: cloneLocal(s.economy),
      message:
        deltaCoins > 0
          ? `「${req.gameTitle}」结算 · 得分 ${score} · 广旅币 +${deltaCoins}`
          : `「${req.gameTitle}」结算 · 得分 ${score}`,
    };
  }

  public async recordFishCatch(req: FishCatchRequest): Promise<FishCatchResponse> {
    const s = this.loadOrCreate();
    const dex = (s.economy.fishingDex ??= {});
    const scores = (s.economy.miniGameScores ??= {});
    const achievements = (s.economy.miniGameAchievements ??= []);
    const prev = dex[req.speciesId];
    const now = Date.now();
    const weightKg = Number(Math.max(0.05, Math.min(99, req.weightKg)).toFixed(2));
    const lengthCm = Number(Math.max(5, Math.min(300, req.lengthCm)).toFixed(1));
    const catalogFish = getFishSpeciesById(req.speciesId);
    const safeSpeciesName = catalogFish?.name ?? req.speciesName;
    const safeRarity = catalogFish?.rarity ?? req.rarity;
    const safeBaseReward = catalogFish
      ? catalogFish.rewardCoins
      : Math.max(5, ECONOMY_RULES.clampFishReward(req.rewardCoins));
    const safeBonusVoucherTpl = catalogFish
      ? catalogFish.bonusVoucherTemplateId
      : req.bonusVoucherTemplateId;
    const isNewSpecies = !prev;
    const isNewRecord = !prev || weightKg > prev.maxWeightKg;
    const deltaCoins = safeBaseReward + (isNewSpecies ? ECONOMY_RULES.fishNewSpeciesBonus : 0);

    const entry: FishingDexEntry = {
      speciesId: req.speciesId,
      speciesName: safeSpeciesName,
      rarity: safeRarity,
      catchCount: (prev?.catchCount ?? 0) + 1,
      maxWeightKg: Math.max(prev?.maxWeightKg ?? 0, weightKg),
      maxLengthCm: Math.max(prev?.maxLengthCm ?? 0, lengthCm),
      firstCaughtAt: prev?.firstCaughtAt ?? now,
      lastCaughtAt: now,
    };
    dex[req.speciesId] = entry;

    s.economy.coins += deltaCoins;
    s.economy.totalEarnedCoins += deltaCoins;
    s.economy.recentLedger.unshift({
      id: `tx_${randomHex(8)}`,
      userId: s.profile.userId,
      actionKey: `fish:${req.speciesId}:${now}:${randomHex(4)}`,
      deltaCoins,
      balanceAfter: s.economy.coins,
      reason: `邕江垂钓捕获「${safeSpeciesName}」${weightKg}kg${isNewSpecies ? '（新图鉴）' : ''}`,
      worldId: req.worldId,
      createdAt: now,
    });

    const mgPrev = scores['yongjiang-fishing'];
    const fishScore = ECONOMY_RULES.computeFishScore(weightKg, deltaCoins);
    scores['yongjiang-fishing'] = {
      gameId: 'yongjiang-fishing',
      bestScore: Math.max(mgPrev?.bestScore ?? 0, fishScore),
      playCount: (mgPrev?.playCount ?? 0) + 1,
      totalCoinsEarned: (mgPrev?.totalCoinsEarned ?? 0) + deltaCoins,
      lastPlayedAt: now,
    };

    let bonusVoucher: VoucherTicket | undefined;
    if (safeBonusVoucherTpl && isNewSpecies) {
      const tpl = getVoucherTemplate(safeBonusVoucherTpl);
      if (tpl) {
        const code = randomVoucherCode();
        bonusVoucher = {
          voucherId: `v_${randomHex(8)}`,
          templateId: tpl.templateId,
          code,
          title: `【邕江垂钓彩蛋】${tpl.title}`,
          discountLabel: tpl.discountLabel,
          venueName: tpl.venueName,
          worldId: tpl.worldId,
          redeemUrl: `/redeem/${code}`,
          issuedAt: now,
          expiresAt: now + tpl.validDays * 24 * 3600 * 1000,
          redeemed: false,
          redeemedAt: null,
        };
        s.economy.vouchers.unshift(bonusVoucher);
      }
    }

    if (isNewSpecies && !achievements.includes(`fish-dex:${req.speciesId}`)) {
      achievements.push(`fish-dex:${req.speciesId}`);
    }

    this.persist();
    return {
      ok: true,
      deltaCoins,
      isNewSpecies,
      isNewRecord,
      dexEntry: cloneLocal(entry),
      bonusVoucher,
      economy: cloneLocal(s.economy),
      message: bonusVoucher
        ? `钓获彩蛋「${req.speciesName}」！广旅币 +${deltaCoins}，并获赠模拟礼遇券 ${bonusVoucher.code}`
        : `成功钓起「${req.speciesName}」（${weightKg}kg / ${lengthCm}cm）· 广旅币 +${deltaCoins}`,
    };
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

  public async recordCanyonVisit(step: 'arrival' | 'board' | 'photo') {
    if (this.mode !== 'server') return;
    try {
      await fetchWithTimeout('/api/canyon/visit', {
        method: 'POST', headers: this.authHeaders(), body: JSON.stringify({step}),
      });
    } catch {
      // 网络中断不阻塞本地游览，也不以离线数据补造到访人数。
    }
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

  public async getEnvironment(): Promise<ServerEnvironmentState | null> {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout('/api/environment', { method: 'GET' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as ServerEnvironmentState;
      } catch {
        // Ignore network transient and keep client interpolation
      }
    }
    return this.fallback.getEnvironment();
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

  public async recordMiniGameScore(req: MiniGameRecordRequest): Promise<MiniGameRecordResponse> {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout('/api/minigames/score', {
          method: 'POST',
          headers: this.authHeaders(),
          body: JSON.stringify(req),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as MiniGameRecordResponse;
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.recordMiniGameScore(req);
  }

  public async recordFishCatch(req: FishCatchRequest): Promise<FishCatchResponse> {
    if (this.activeMode === 'server') {
      try {
        const res = await fetchWithTimeout('/api/minigames/fish-catch', {
          method: 'POST',
          headers: this.authHeaders(),
          body: JSON.stringify(req),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as FishCatchResponse;
      } catch {
        this.activeMode = 'mock';
      }
    }
    return this.fallback.recordFishCatch(req);
  }
}
