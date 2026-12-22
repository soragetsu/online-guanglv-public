import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  CANYON_STAMPS,
  getVoucherTemplate,
  normalizeAvatarConfig,
  sanitizeNickname,
  type AvatarConfig,
  type EconomySnapshot,
  type FishCatchRequest,
  type FishCatchResponse,
  type FishingDexEntry,
  type LedgerEntry,
  type MiniGameHighScore,
  type MiniGameRecordRequest,
  type MiniGameRecordResponse,
  type PassportStamp,
  type PassportStampDetails,
  type PlayerProfile,
  type PurchaseCosmeticResponse,
  type RedeemVoucherResponse,
  type RewardActionRequest,
  type RewardActionResponse,
  type UpdateProfilePayload,
  type VoucherTicket,
} from '@guanglv/shared-protocol';

const STARTER_COINS = ECONOMY_RULES.initialCoins;

interface UserRow {
  user_id: string;
  token: string;
  nickname: string;
  avatar_json: string;
  onboarded: number;
  coins: number;
  total_earned_coins: number;
  created_at: number;
  updated_at: number;
}

interface StampRow {
  stamp_id: string;
  world_id: string;
  world_name: string;
  label: string;
  collected_at: number;
  details_json?: string | null;
}

interface VoucherRow {
  voucher_id: string;
  template_id: string;
  code: string;
  title: string;
  discount_label: string;
  venue_name: string;
  world_id: string;
  issued_at: number;
  expires_at: number;
  redeemed: number;
  redeemed_at: number | null;
}

interface LedgerRow {
  id: string;
  user_id: string;
  action_key: string;
  delta_coins: number;
  balance_after: number;
  reason: string;
  world_id: string;
  created_at: number;
}

function makeCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const seg = (n: number) =>
    Array.from({ length: n }, () => chars[crypto.randomInt(0, chars.length)]).join('');
  return `GL-${seg(4)}-${seg(4)}`;
}

function parseStampDetails(raw: string | null | undefined): PassportStampDetails | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as PassportStampDetails;
    if (!parsed || typeof parsed !== 'object') return undefined;
    return parsed;
  } catch {
    return undefined;
  }
}

export class GameDatabase {
  private readonly db: DatabaseSync;
  public readonly dbPath: string;
  private readonly publicBaseUrl: string;

  constructor(dataDir: string, publicBaseUrl = '') {
    fs.mkdirSync(dataDir, { recursive: true });
    this.dbPath = path.join(dataDir, 'online-guanglv.sqlite');
    this.publicBaseUrl = publicBaseUrl.replace(/\/$/, '');
    this.db = new DatabaseSync(this.dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS users (
        user_id TEXT PRIMARY KEY,
        token TEXT UNIQUE NOT NULL,
        nickname TEXT NOT NULL,
        avatar_json TEXT NOT NULL,
        onboarded INTEGER NOT NULL DEFAULT 0,
        coins INTEGER NOT NULL DEFAULT 0,
        total_earned_coins INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ledger_entries (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        action_key TEXT NOT NULL,
        delta_coins INTEGER NOT NULL,
        balance_after INTEGER NOT NULL,
        reason TEXT NOT NULL,
        world_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE(user_id, action_key),
        FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS canyon_visits (
        user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
        step TEXT NOT NULL,
        occurred_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, step)
      );

      CREATE TABLE IF NOT EXISTS passport_stamps (
        user_id TEXT NOT NULL,
        stamp_id TEXT NOT NULL,
        world_id TEXT NOT NULL,
        world_name TEXT NOT NULL,
        label TEXT NOT NULL,
        collected_at INTEGER NOT NULL,
        details_json TEXT,
        PRIMARY KEY(user_id, stamp_id),
        FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS unlocked_items (
        user_id TEXT NOT NULL,
        item_id TEXT NOT NULL,
        unlocked_at INTEGER NOT NULL,
        PRIMARY KEY(user_id, item_id),
        FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS vouchers (
        voucher_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        code TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        discount_label TEXT NOT NULL,
        venue_name TEXT NOT NULL,
        world_id TEXT NOT NULL,
        issued_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        redeemed INTEGER NOT NULL DEFAULT 0,
        redeemed_at INTEGER,
        FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS minigame_scores (
        user_id TEXT NOT NULL,
        game_id TEXT NOT NULL,
        best_score INTEGER NOT NULL DEFAULT 0,
        play_count INTEGER NOT NULL DEFAULT 0,
        total_coins_earned INTEGER NOT NULL DEFAULT 0,
        last_played_at INTEGER NOT NULL,
        PRIMARY KEY(user_id, game_id),
        FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS fishing_dex (
        user_id TEXT NOT NULL,
        species_id TEXT NOT NULL,
        species_name TEXT NOT NULL,
        rarity TEXT NOT NULL,
        catch_count INTEGER NOT NULL DEFAULT 0,
        max_weight_kg REAL NOT NULL DEFAULT 0,
        max_length_cm REAL NOT NULL DEFAULT 0,
        first_caught_at INTEGER NOT NULL,
        last_caught_at INTEGER NOT NULL,
        PRIMARY KEY(user_id, species_id),
        FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS minigame_achievements (
        user_id TEXT NOT NULL,
        achievement_id TEXT NOT NULL,
        unlocked_at INTEGER NOT NULL,
        PRIMARY KEY(user_id, achievement_id),
        FOREIGN KEY(user_id) REFERENCES users(user_id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_ledger_user_time ON ledger_entries(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_vouchers_user_time ON vouchers(user_id, issued_at DESC);
    `);
    const stampColumns = this.db.prepare('PRAGMA table_info(passport_stamps)').all() as unknown as Array<{ name: string }>;
    if (!stampColumns.some((column) => column.name === 'details_json')) {
      this.db.exec('ALTER TABLE passport_stamps ADD COLUMN details_json TEXT');
    }
  }

  private runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private parseAvatar(jsonStr: string): AvatarConfig {
    try {
      const parsed = JSON.parse(jsonStr) as Partial<AvatarConfig>;
      return normalizeAvatarConfig(parsed);
    } catch {
      return { ...DEFAULT_AVATAR_CONFIG };
    }
  }

  private toProfile(row: UserRow): PlayerProfile {
    return {
      userId: row.user_id,
      nickname: row.nickname,
      avatar: this.parseAvatar(row.avatar_json),
      onboarded: Boolean(row.onboarded),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private toVoucher(row: VoucherRow): VoucherTicket {
    const redeemPath = `/redeem/${encodeURIComponent(row.code)}`;
    return {
      voucherId: row.voucher_id,
      templateId: row.template_id,
      code: row.code,
      title: row.title,
      discountLabel: row.discount_label,
      venueName: row.venue_name,
      worldId: row.world_id,
      redeemUrl: this.publicBaseUrl ? `${this.publicBaseUrl}${redeemPath}` : redeemPath,
      issuedAt: row.issued_at,
      expiresAt: row.expires_at,
      redeemed: Boolean(row.redeemed),
      redeemedAt: row.redeemed_at,
    };
  }

  public getUserByToken(token: string): UserRow | null {
    if (!token) return null;
    const row = this.db
      .prepare('SELECT * FROM users WHERE token = ?')
      .get(token) as unknown as UserRow | undefined;
    return row ?? null;
  }

  public getUserById(userId: string): UserRow | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE user_id = ?')
      .get(userId) as unknown as UserRow | undefined;
    return row ?? null;
  }

  public bootstrapSession(existingToken?: string | null): {
    token: string;
    profile: PlayerProfile;
    economy: EconomySnapshot;
  } {
    if (existingToken) {
      const existing = this.getUserByToken(existingToken);
      if (existing) {
        return {
          token: existing.token,
          profile: this.toProfile(existing),
          economy: this.getEconomySnapshot(existing.user_id),
        };
      }
    }

    const now = Date.now();
    const userId = `u_${crypto.randomBytes(6).toString('hex')}`;
    const token = `glt_${crypto.randomBytes(18).toString('hex')}`;
    const nickname = generateRandomNickname();
    const avatar: AvatarConfig = { ...DEFAULT_AVATAR_CONFIG };

    this.runInTransaction(() => {
      this.db
        .prepare(
          `INSERT INTO users (user_id, token, nickname, avatar_json, onboarded, coins, total_earned_coins, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`
        )
        .run(userId, token, nickname, JSON.stringify(avatar), STARTER_COINS, STARTER_COINS, now, now);

      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, user_id, action_key, delta_coins, balance_after, reason, world_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `tx_${crypto.randomBytes(6).toString('hex')}`,
          userId,
          'welcome:starter_bonus',
          STARTER_COINS,
          STARTER_COINS,
          '初登网上广旅 · 见面文旅币礼遇',
          'world-hub-port',
          now
        );

      const insItem = this.db.prepare(
        'INSERT OR IGNORE INTO unlocked_items (user_id, item_id, unlocked_at) VALUES (?, ?, ?)'
      );
      for (const itemId of FREE_COSMETIC_IDS) {
        insItem.run(userId, itemId, now);
      }
    });

    const created = this.getUserById(userId)!;
    return {
      token,
      profile: this.toProfile(created),
      economy: this.getEconomySnapshot(userId),
    };
  }

  public getEconomySnapshot(userId: string): EconomySnapshot {
    const user = this.getUserById(userId);
    const coins = user?.coins ?? 0;
    const totalEarnedCoins = user?.total_earned_coins ?? 0;

    const stampRows = this.db
      .prepare('SELECT * FROM passport_stamps WHERE user_id = ? ORDER BY collected_at ASC')
      .all(userId) as unknown as StampRow[];
    const stamps: PassportStamp[] = stampRows.map((r) => ({
      stampId: r.stamp_id,
      worldId: r.world_id,
      worldName: r.world_name,
      label: r.label,
      collectedAt: r.collected_at,
      details: parseStampDetails(r.details_json),
    }));

    const itemRows = this.db
      .prepare('SELECT item_id FROM unlocked_items WHERE user_id = ?')
      .all(userId) as unknown as Array<{ item_id: string }>;
    const unlockedSet = new Set<string>(FREE_COSMETIC_IDS);
    for (const r of itemRows) unlockedSet.add(r.item_id);

    const voucherRows = this.db
      .prepare('SELECT * FROM vouchers WHERE user_id = ? ORDER BY issued_at DESC')
      .all(userId) as unknown as VoucherRow[];

    const ledgerRows = this.db
      .prepare(
        'SELECT * FROM ledger_entries WHERE user_id = ? ORDER BY created_at DESC LIMIT 30'
      )
      .all(userId) as unknown as LedgerRow[];
    const recentLedger: LedgerEntry[] = ledgerRows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      actionKey: r.action_key,
      deltaCoins: r.delta_coins,
      balanceAfter: r.balance_after,
      reason: r.reason,
      worldId: r.world_id,
      createdAt: r.created_at,
    }));

    const mgRows = this.db
      .prepare('SELECT * FROM minigame_scores WHERE user_id = ?')
      .all(userId) as unknown as Array<{
      game_id: string;
      best_score: number;
      play_count: number;
      total_coins_earned: number;
      last_played_at: number;
    }>;
    const miniGameScores: Record<string, MiniGameHighScore> = {};
    for (const r of mgRows) {
      miniGameScores[r.game_id] = {
        gameId: r.game_id,
        bestScore: r.best_score,
        playCount: r.play_count,
        totalCoinsEarned: r.total_coins_earned,
        lastPlayedAt: r.last_played_at,
      };
    }

    const fishRows = this.db
      .prepare('SELECT * FROM fishing_dex WHERE user_id = ?')
      .all(userId) as unknown as Array<{
      species_id: string;
      species_name: string;
      rarity: FishingDexEntry['rarity'];
      catch_count: number;
      max_weight_kg: number;
      max_length_cm: number;
      first_caught_at: number;
      last_caught_at: number;
    }>;
    const fishingDex: Record<string, FishingDexEntry> = {};
    for (const r of fishRows) {
      fishingDex[r.species_id] = {
        speciesId: r.species_id,
        speciesName: r.species_name,
        rarity: r.rarity,
        catchCount: r.catch_count,
        maxWeightKg: r.max_weight_kg,
        maxLengthCm: r.max_length_cm,
        firstCaughtAt: r.first_caught_at,
        lastCaughtAt: r.last_caught_at,
      };
    }

    const achRows = this.db
      .prepare('SELECT achievement_id FROM minigame_achievements WHERE user_id = ?')
      .all(userId) as unknown as Array<{ achievement_id: string }>;
    const miniGameAchievements = achRows.map((r) => r.achievement_id);

    return {
      coins,
      totalEarnedCoins,
      stamps,
      unlockedItems: Array.from(unlockedSet),
      vouchers: voucherRows.map((r) => this.toVoucher(r)),
      recentLedger,
      miniGameScores,
      fishingDex,
      miniGameAchievements,
    };
  }

  public updateProfile(userId: string, payload: UpdateProfilePayload): PlayerProfile | null {
    const row = this.getUserById(userId);
    if (!row) return null;

    const unlocked = new Set<string>(this.getEconomySnapshot(userId).unlockedItems);
    const curAvatar = this.parseAvatar(row.avatar_json);
    const nextAvatar: AvatarConfig = { ...curAvatar };

    if (payload.avatar) {
      if (payload.avatar.gender === 'male' || payload.avatar.gender === 'female') {
        nextAvatar.gender = payload.avatar.gender;
      }
      if (payload.avatar.outfitId) {
        const oid = `outfit:${payload.avatar.outfitId}`;
        if (unlocked.has(oid)) {
          nextAvatar.outfitId = payload.avatar.outfitId;
          const colors = getOutfitColors(payload.avatar.outfitId);
          nextAvatar.primaryColor = colors.primaryColor;
          nextAvatar.accentColor = colors.accentColor;
        }
      }
      if (payload.avatar.headAccessory) {
        const hid = `head:${payload.avatar.headAccessory}`;
        if (unlocked.has(hid)) {
          nextAvatar.headAccessory = payload.avatar.headAccessory;
        }
      }
      if (payload.avatar.backAccessory) {
        const bid = `back:${payload.avatar.backAccessory}`;
        if (unlocked.has(bid)) {
          nextAvatar.backAccessory = payload.avatar.backAccessory;
        }
      }
      if (payload.avatar.vehiclePaint) {
        const pid = `vehicle-paint:${payload.avatar.vehiclePaint}`;
        if (unlocked.has(pid) || payload.avatar.vehiclePaint === 'default') {
          nextAvatar.vehiclePaint = payload.avatar.vehiclePaint;
        }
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

    const nextNickname =
      payload.nickname !== undefined ? sanitizeNickname(payload.nickname) : row.nickname;
    const nextOnboarded =
      payload.onboarded !== undefined ? (payload.onboarded ? 1 : 0) : row.onboarded;
    const now = Date.now();

    this.db
      .prepare(
        `UPDATE users SET nickname = ?, avatar_json = ?, onboarded = ?, updated_at = ? WHERE user_id = ?`
      )
      .run(nextNickname, JSON.stringify(nextAvatar), nextOnboarded, now, userId);

    const updated = this.getUserById(userId)!;
    return this.toProfile(updated);
  }

  public claimReward(userId: string, req: RewardActionRequest): RewardActionResponse {
    const cleanActionKey = rewardKey(req);
    const landmarkDef = req.stampId ? getPassportLandmark(req.stampId) : undefined;
    const safeDelta = Math.max(
      0,
      Math.min(500, Math.round(landmarkDef ? landmarkDef.rewardCoins : req.deltaCoins))
    );
    const now = Date.now();

    return this.runInTransaction(() => {
      const user = this.getUserById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      const existing = this.db
        .prepare('SELECT id FROM ledger_entries WHERE user_id = ? AND action_key = ?')
        .get(userId, cleanActionKey) as unknown as { id: string } | undefined;

      if (existing) {
        return {
          granted: false,
          alreadyClaimed: true,
          deltaCoins: 0,
          economy: this.getEconomySnapshot(userId),
          message: '该探索奖励已领取过',
        };
      }

      const nextBalance = user.coins + safeDelta;
      const nextTotalEarned = user.total_earned_coins + safeDelta;

      this.db
        .prepare(
          'UPDATE users SET coins = ?, total_earned_coins = ?, updated_at = ? WHERE user_id = ?'
        )
        .run(nextBalance, nextTotalEarned, now, userId);

      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, user_id, action_key, delta_coins, balance_after, reason, world_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `tx_${crypto.randomBytes(6).toString('hex')}`,
          userId,
          cleanActionKey,
          safeDelta,
          nextBalance,
          req.reason.slice(0, 120),
          req.worldId.slice(0, 64),
          now
        );

      let stamp: PassportStamp | undefined;
      if (req.stampId) {
        const stampWorldId = landmarkDef?.worldId ?? req.worldId;
        const stampWorldName = landmarkDef?.worldName ?? req.worldId;
        const stampLabel = landmarkDef?.label ?? req.reason;
        this.db
          .prepare(
          `INSERT OR IGNORE INTO passport_stamps (user_id, stamp_id, world_id, world_name, label, collected_at, details_json)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(userId, req.stampId, stampWorldId, stampWorldName, stampLabel, now, JSON.stringify(req.details ?? null));
        stamp = {
          stampId: req.stampId,
          worldId: stampWorldId,
          worldName: stampWorldName,
          label: stampLabel,
          collectedAt: now,
          details: req.details,
        };
      }

      return {
        granted: true,
        alreadyClaimed: false,
        deltaCoins: safeDelta,
        economy: this.getEconomySnapshot(userId),
        stamp,
        message: `${req.reason} · 广旅币 +${safeDelta}`,
      };
    });
  }

  public purchaseCosmetic(userId: string, itemId: string): PurchaseCosmeticResponse {
    const item = getCosmeticById(itemId);
    if (!item) {
      return {
        ok: false,
        error: '装扮商品不存在',
        economy: this.getEconomySnapshot(userId),
      };
    }

    const now = Date.now();
    return this.runInTransaction(() => {
      const user = this.getUserById(userId);
      if (!user) throw new Error('User not found');

      const owned = this.db
        .prepare('SELECT item_id FROM unlocked_items WHERE user_id = ? AND item_id = ?')
        .get(userId, itemId) as unknown as { item_id: string } | undefined;

      if (owned || item.freeByDefault || item.priceCoins === 0) {
        this.db
          .prepare('INSERT OR IGNORE INTO unlocked_items (user_id, item_id, unlocked_at) VALUES (?, ?, ?)')
          .run(userId, itemId, now);
        return {
          ok: true,
          alreadyOwned: true,
          economy: this.getEconomySnapshot(userId),
        };
      }

      if (user.coins < item.priceCoins) {
        return {
          ok: false,
          error: `广旅币不足（需 ${item.priceCoins}，当前 ${user.coins}）`,
          economy: this.getEconomySnapshot(userId),
        };
      }

      const nextBalance = user.coins - item.priceCoins;
      this.db
        .prepare('UPDATE users SET coins = ?, updated_at = ? WHERE user_id = ?')
        .run(nextBalance, now, userId);

      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, user_id, action_key, delta_coins, balance_after, reason, world_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `tx_${crypto.randomBytes(6).toString('hex')}`,
          userId,
          `buy:${itemId}`,
          -item.priceCoins,
          nextBalance,
          `解锁装扮 · ${item.name}`,
          'global',
          now
        );

      this.db
        .prepare('INSERT INTO unlocked_items (user_id, item_id, unlocked_at) VALUES (?, ?, ?)')
        .run(userId, itemId, now);

      return {
        ok: true,
        economy: this.getEconomySnapshot(userId),
      };
    });
  }

  public redeemVoucher(userId: string, templateId: string): RedeemVoucherResponse {
    const tpl = getVoucherTemplate(templateId);
    if (!tpl) {
      return {
        ok: false,
        error: '文旅礼遇券模板不存在',
        economy: this.getEconomySnapshot(userId),
      };
    }

    const now = Date.now();
    return this.runInTransaction(() => {
      const user = this.getUserById(userId);
      if (!user) throw new Error('User not found');

      if (user.coins < tpl.costCoins) {
        return {
          ok: false,
          error: `广旅币不足（需 ${tpl.costCoins}，当前 ${user.coins}）`,
          economy: this.getEconomySnapshot(userId),
        };
      }

      const nextBalance = user.coins - tpl.costCoins;
      const voucherId = `v_${crypto.randomBytes(6).toString('hex')}`;
      const code = makeCode();
      const expiresAt = now + tpl.validDays * 24 * 3600 * 1000;

      this.db
        .prepare('UPDATE users SET coins = ?, updated_at = ? WHERE user_id = ?')
        .run(nextBalance, now, userId);

      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, user_id, action_key, delta_coins, balance_after, reason, world_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `tx_${crypto.randomBytes(6).toString('hex')}`,
          userId,
          `voucher:${voucherId}`,
          -tpl.costCoins,
          nextBalance,
          `兑换礼遇券 · ${tpl.title}`,
          tpl.worldId,
          now
        );

      this.db
        .prepare(
          `INSERT INTO vouchers (voucher_id, user_id, template_id, code, title, discount_label, venue_name, world_id, issued_at, expires_at, redeemed, redeemed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)`
        )
        .run(
          voucherId,
          userId,
          tpl.templateId,
          code,
          tpl.title,
          tpl.discountLabel,
          tpl.venueName,
          tpl.worldId,
          now,
          expiresAt
        );

      const vRow = this.db
        .prepare('SELECT * FROM vouchers WHERE voucher_id = ?')
        .get(voucherId) as unknown as VoucherRow;

      return {
        ok: true,
        voucher: this.toVoucher(vRow),
        economy: this.getEconomySnapshot(userId),
      };
    });
  }

  public getVoucherByCode(code: string): VoucherTicket | null {
    const row = this.db
      .prepare('SELECT * FROM vouchers WHERE code = ?')
      .get(code.trim().toUpperCase()) as unknown as VoucherRow | undefined;
    return row ? this.toVoucher(row) : null;
  }

  public markVoucherRedeemed(code: string): { ok: boolean; voucher?: VoucherTicket; error?: string } {
    const clean = code.trim().toUpperCase();
    const row = this.db
      .prepare('SELECT * FROM vouchers WHERE code = ?')
      .get(clean) as unknown as VoucherRow | undefined;
    if (!row) return { ok: false, error: '无效核销码' };
    if (row.redeemed) {
      return { ok: true, voucher: this.toVoucher(row) };
    }
    const now = Date.now();
    this.db
      .prepare('UPDATE vouchers SET redeemed = 1, redeemed_at = ? WHERE code = ?')
      .run(now, clean);
    const updated = this.db
      .prepare('SELECT * FROM vouchers WHERE code = ?')
      .get(clean) as unknown as VoucherRow;
    return { ok: true, voucher: this.toVoucher(updated) };
  }

  public recordMiniGameScore(
    userId: string,
    req: MiniGameRecordRequest
  ): MiniGameRecordResponse {
    const cleanGameId = req.gameId.trim().slice(0, 64);
    const cleanTitle = req.gameTitle.trim().slice(0, 64) || cleanGameId;
    const score = Math.max(0, Math.round(req.score));
    const safeReward = ECONOMY_RULES.clampMiniGameReward(req.rewardCoins);
    const now = Date.now();

    return this.runInTransaction(() => {
      const user = this.getUserById(userId);
      if (!user) throw new Error('User not found');

      const prev = this.db
        .prepare('SELECT * FROM minigame_scores WHERE user_id = ? AND game_id = ?')
        .get(userId, cleanGameId) as unknown as
        | {
            best_score: number;
            play_count: number;
            total_coins_earned: number;
          }
        | undefined;

      const isNewBest = !prev || score > prev.best_score;
      const bestScore = Math.max(prev?.best_score ?? 0, score);
      const nextPlayCount = (prev?.play_count ?? 0) + 1;

      const bonusCoins = !prev && score > 0 ? ECONOMY_RULES.minigameFirstPlayBonus : 0;
      const deltaCoins = safeReward + bonusCoins;
      const nextTotalForGame = (prev?.total_coins_earned ?? 0) + deltaCoins;

      this.db
        .prepare(
          `INSERT INTO minigame_scores (user_id, game_id, best_score, play_count, total_coins_earned, last_played_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, game_id) DO UPDATE SET
             best_score = excluded.best_score,
             play_count = excluded.play_count,
             total_coins_earned = excluded.total_coins_earned,
             last_played_at = excluded.last_played_at`
        )
        .run(userId, cleanGameId, bestScore, nextPlayCount, nextTotalForGame, now);

      if (req.achievementIds && req.achievementIds.length > 0) {
        const insAch = this.db.prepare(
          'INSERT OR IGNORE INTO minigame_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)'
        );
        for (const aid of req.achievementIds.slice(0, 8)) {
          insAch.run(userId, aid.trim().slice(0, 64), now);
        }
      }

      if (deltaCoins > 0) {
        const nextBalance = user.coins + deltaCoins;
        const nextTotalEarned = user.total_earned_coins + deltaCoins;
        this.db
          .prepare(
            'UPDATE users SET coins = ?, total_earned_coins = ?, updated_at = ? WHERE user_id = ?'
          )
          .run(nextBalance, nextTotalEarned, now, userId);

        const txId = `tx_${crypto.randomBytes(6).toString('hex')}`;
        this.db
          .prepare(
            `INSERT INTO ledger_entries (id, user_id, action_key, delta_coins, balance_after, reason, world_id, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            txId,
            userId,
            `mg:${cleanGameId}:${now}:${crypto.randomBytes(3).toString('hex')}`,
            deltaCoins,
            nextBalance,
            `游玩「${cleanTitle}」得分 ${score}${bonusCoins > 0 ? '（含首玩礼遇）' : ''}`,
            req.worldId.slice(0, 64),
            now
          );
      }

      return {
        ok: true,
        deltaCoins,
        isNewBest,
        bestScore,
        economy: this.getEconomySnapshot(userId),
        message:
          deltaCoins > 0
            ? `「${cleanTitle}」结算 · 得分 ${score} · 广旅币 +${deltaCoins}`
            : `「${cleanTitle}」结算 · 得分 ${score}`,
      };
    });
  }

  public recordFishCatch(userId: string, req: FishCatchRequest): FishCatchResponse {
    const cleanSpeciesId = req.speciesId.trim().slice(0, 64);
    // Server-authoritative catalog lookup prevents client-side reward/voucher spoofing!
    const catalogFish = getFishSpeciesById(cleanSpeciesId);
    const cleanName = catalogFish?.name ?? (req.speciesName.trim().slice(0, 64) || cleanSpeciesId);
    const safeRarity = catalogFish?.rarity ?? req.rarity;
    const weightKg = Number(Math.max(0.05, Math.min(99, req.weightKg)).toFixed(2));
    const lengthCm = Number(Math.max(5, Math.min(300, req.lengthCm)).toFixed(1));
    const safeReward = catalogFish
      ? catalogFish.rewardCoins
      : Math.max(5, ECONOMY_RULES.clampFishReward(req.rewardCoins));
    const safeBonusVoucherTpl = catalogFish
      ? catalogFish.bonusVoucherTemplateId
      : req.bonusVoucherTemplateId;
    const now = Date.now();

    return this.runInTransaction(() => {
      const user = this.getUserById(userId);
      if (!user) throw new Error('User not found');

      const prev = this.db
        .prepare('SELECT * FROM fishing_dex WHERE user_id = ? AND species_id = ?')
        .get(userId, cleanSpeciesId) as unknown as
        | {
            catch_count: number;
            max_weight_kg: number;
            max_length_cm: number;
            first_caught_at: number;
          }
        | undefined;

      const isNewSpecies = !prev;
      const isNewRecord = !prev || weightKg > prev.max_weight_kg;
      const nextCount = (prev?.catch_count ?? 0) + 1;
      const maxWeightKg = Math.max(prev?.max_weight_kg ?? 0, weightKg);
      const maxLengthCm = Math.max(prev?.max_length_cm ?? 0, lengthCm);
      const firstCaughtAt = prev?.first_caught_at ?? now;

      this.db
        .prepare(
          `INSERT INTO fishing_dex (user_id, species_id, species_name, rarity, catch_count, max_weight_kg, max_length_cm, first_caught_at, last_caught_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id, species_id) DO UPDATE SET
             catch_count = excluded.catch_count,
             max_weight_kg = excluded.max_weight_kg,
             max_length_cm = excluded.max_length_cm,
             last_caught_at = excluded.last_caught_at`
        )
        .run(
          userId,
          cleanSpeciesId,
          cleanName,
          safeRarity,
          nextCount,
          maxWeightKg,
          maxLengthCm,
          firstCaughtAt,
          now
        );

      const newSpeciesBonus = isNewSpecies ? ECONOMY_RULES.fishNewSpeciesBonus : 0;
      const deltaCoins = safeReward + newSpeciesBonus;
      const nextBalance = user.coins + deltaCoins;
      const nextTotalEarned = user.total_earned_coins + deltaCoins;

      this.db
        .prepare(
          'UPDATE users SET coins = ?, total_earned_coins = ?, updated_at = ? WHERE user_id = ?'
        )
        .run(nextBalance, nextTotalEarned, now, userId);

      const txId = `tx_${crypto.randomBytes(6).toString('hex')}`;
      this.db
        .prepare(
          `INSERT INTO ledger_entries (id, user_id, action_key, delta_coins, balance_after, reason, world_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          txId,
          userId,
          `fish:${cleanSpeciesId}:${now}:${crypto.randomBytes(3).toString('hex')}`,
          deltaCoins,
          nextBalance,
          `邕江垂钓捕获「${cleanName}」${weightKg}kg${isNewSpecies ? '（新图鉴）' : ''}`,
          req.worldId.slice(0, 64),
          now
        );

      // Update fishing minigame aggregate stats
      const mgPrev = this.db
        .prepare('SELECT * FROM minigame_scores WHERE user_id = ? AND game_id = ?')
        .get(userId, 'yongjiang-fishing') as unknown as
        | { best_score: number; play_count: number; total_coins_earned: number }
        | undefined;
      const fishScore = ECONOMY_RULES.computeFishScore(weightKg, deltaCoins);
      this.db
        .prepare(
          `INSERT INTO minigame_scores (user_id, game_id, best_score, play_count, total_coins_earned, last_played_at)
           VALUES (?, 'yongjiang-fishing', ?, ?, ?, ?)
           ON CONFLICT(user_id, game_id) DO UPDATE SET
             best_score = excluded.best_score,
             play_count = excluded.play_count,
             total_coins_earned = excluded.total_coins_earned,
             last_played_at = excluded.last_played_at`
        )
        .run(
          userId,
          Math.max(mgPrev?.best_score ?? 0, fishScore),
          (mgPrev?.play_count ?? 0) + 1,
          (mgPrev?.total_coins_earned ?? 0) + deltaCoins,
          now
        );

      // Optional complimentary voucher for cultural-tourism treasure bottle (server-authoritative!)
      let bonusVoucher: VoucherTicket | undefined;
      if (safeBonusVoucherTpl && isNewSpecies) {
        const tpl = getVoucherTemplate(safeBonusVoucherTpl);
        if (tpl) {
          const voucherId = `v_${crypto.randomBytes(6).toString('hex')}`;
          const code = makeCode();
          const expiresAt = now + tpl.validDays * 24 * 3600 * 1000;
          this.db
            .prepare(
              `INSERT INTO vouchers (voucher_id, user_id, template_id, code, title, discount_label, venue_name, world_id, issued_at, expires_at, redeemed, redeemed_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)`
            )
            .run(
              voucherId,
              userId,
              tpl.templateId,
              code,
              `【邕江垂钓彩蛋】${tpl.title}`,
              tpl.discountLabel,
              tpl.venueName,
              tpl.worldId,
              now,
              expiresAt
            );
          const vRow = this.db
            .prepare('SELECT * FROM vouchers WHERE voucher_id = ?')
            .get(voucherId) as unknown as VoucherRow;
          bonusVoucher = this.toVoucher(vRow);
        }
      }

      if (isNewSpecies) {
        this.db
          .prepare(
            'INSERT OR IGNORE INTO minigame_achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)'
          )
          .run(userId, `fish-dex:${cleanSpeciesId}`, now);
      }

      const dexEntry: FishingDexEntry = {
        speciesId: cleanSpeciesId,
        speciesName: cleanName,
        rarity: safeRarity,
        catchCount: nextCount,
        maxWeightKg,
        maxLengthCm,
        firstCaughtAt,
        lastCaughtAt: now,
      };

      return {
        ok: true,
        deltaCoins,
        isNewSpecies,
        isNewRecord,
        dexEntry,
        bonusVoucher,
        economy: this.getEconomySnapshot(userId),
        message: bonusVoucher
          ? `钓获彩蛋「${cleanName}」！广旅币 +${deltaCoins}，并获赠模拟礼遇券 ${bonusVoucher.code}`
          : `成功钓起「${cleanName}」（${weightKg}kg / ${lengthCm}cm）· 广旅币 +${deltaCoins}`,
      };
    });
  }

  public verifyLedgerBalance(userId: string): { coins: number; ledgerSum: number; matched: boolean } {
    const user = this.getUserById(userId);
    const sumRow = this.db
      .prepare('SELECT COALESCE(SUM(delta_coins), 0) AS total FROM ledger_entries WHERE user_id = ?')
      .get(userId) as unknown as { total: number };
    const coins = user?.coins ?? 0;
    const ledgerSum = Number(sumRow?.total ?? 0);
    return { coins, ledgerSum, matched: coins === ledgerSum };
  }

  public recordCanyonVisit(userId: string, step: 'arrival' | 'board' | 'photo') {
    this.db.prepare('INSERT OR IGNORE INTO canyon_visits VALUES (?, ?, ?)').run(userId, step, Date.now());
  }

  public getCanyonStats() {
    // 两线可任选先后。各项按到访用户去重，允许回港后再兑换和核销。
    const rows = this.db.prepare(`WITH events AS (
      SELECT user_id, step, occurred_at FROM canyon_visits
      UNION ALL SELECT user_id, stamp_id, collected_at FROM passport_stamps WHERE stamp_id IN (?, ?)
      UNION ALL SELECT user_id, 'claim', issued_at FROM vouchers WHERE world_id = 'world-gulongshan'
      UNION ALL SELECT user_id, 'redeem', redeemed_at FROM vouchers WHERE world_id = 'world-gulongshan' AND redeemed = 1
    )
    SELECT e.step, COUNT(DISTINCT e.user_id) AS users
    FROM events e INNER JOIN canyon_visits a ON a.user_id = e.user_id AND a.step = 'arrival'
    WHERE e.occurred_at >= a.occurred_at GROUP BY e.step`).all(CANYON_STAMPS.passage.id, CANYON_STAMPS.view.id);
    const counts = new Map(rows.map(r => [String(r.step),Number(r.users)]));
    const arrivals = counts.get('arrival') ?? 0;
    return [
      ['arrival', '抵达双峡'], ['board', '古龙山登艇'], [CANYON_STAMPS.passage.id, '完成漂流'],
      [CANYON_STAMPS.view.id, '通灵观瀑'], ['photo', '保存照片'], ['claim', '兑换体验券'], ['redeem', '完成模拟核销'],
    ].map(([step,label]) => {
      const users = counts.get(step) ?? 0;
      return {step, label, users, conversion: arrivals ? users / arrivals : 0};
    });
  }

  public getAdminStats(): {
    totalUsers: number;
    totalStamps: number;
    totalVouchers: number;
    redeemedVouchers: number;
    totalCoinsEarned: number;
  } {
    const u = this.db.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(total_earned_coins), 0) AS earned FROM users').get() as unknown as { c: number; earned: number };
    const s = this.db.prepare('SELECT COUNT(*) AS c FROM passport_stamps').get() as unknown as { c: number };
    const v = this.db.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(redeemed), 0) AS r FROM vouchers').get() as unknown as { c: number; r: number };
    return {
      totalUsers: Number(u.c),
      totalStamps: Number(s.c),
      totalVouchers: Number(v.c),
      redeemedVouchers: Number(v.r),
      totalCoinsEarned: Number(u.earned),
    };
  }

  public close(): void {
    this.db.close();
  }
}
