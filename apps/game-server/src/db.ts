import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  type EconomySnapshot,
  type LedgerEntry,
  type PassportStamp,
  type PlayerProfile,
  type PurchaseCosmeticResponse,
  type RedeemVoucherResponse,
  type RewardActionRequest,
  type RewardActionResponse,
  type UpdateProfilePayload,
  type VoucherTicket,
} from '@guanglv/shared-protocol';

const STARTER_COINS = 100;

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

      CREATE TABLE IF NOT EXISTS passport_stamps (
        user_id TEXT NOT NULL,
        stamp_id TEXT NOT NULL,
        world_id TEXT NOT NULL,
        world_name TEXT NOT NULL,
        label TEXT NOT NULL,
        collected_at INTEGER NOT NULL,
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

      CREATE INDEX IF NOT EXISTS idx_ledger_user_time ON ledger_entries(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_vouchers_user_time ON vouchers(user_id, issued_at DESC);
    `);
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
      const outfitId = parsed.outfitId ?? DEFAULT_AVATAR_CONFIG.outfitId;
      const colors = getOutfitColors(outfitId);
      return {
        gender: parsed.gender === 'female' ? 'female' : 'male',
        outfitId,
        primaryColor: parsed.primaryColor ?? colors.primaryColor,
        accentColor: parsed.accentColor ?? colors.accentColor,
        headAccessory: parsed.headAccessory ?? 'none',
        backAccessory: parsed.backAccessory ?? 'none',
      };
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

    return {
      coins,
      totalEarnedCoins,
      stamps,
      unlockedItems: Array.from(unlockedSet),
      vouchers: voucherRows.map((r) => this.toVoucher(r)),
      recentLedger,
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
    const cleanActionKey = req.actionKey.trim().slice(0, 120);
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
            `INSERT OR IGNORE INTO passport_stamps (user_id, stamp_id, world_id, world_name, label, collected_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(userId, req.stampId, stampWorldId, stampWorldName, stampLabel, now);
        stamp = {
          stampId: req.stampId,
          worldId: stampWorldId,
          worldName: stampWorldName,
          label: stampLabel,
          collectedAt: now,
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

  public verifyLedgerBalance(userId: string): { coins: number; ledgerSum: number; matched: boolean } {
    const user = this.getUserById(userId);
    const sumRow = this.db
      .prepare('SELECT COALESCE(SUM(delta_coins), 0) AS total FROM ledger_entries WHERE user_id = ?')
      .get(userId) as unknown as { total: number };
    const coins = user?.coins ?? 0;
    const ledgerSum = Number(sumRow?.total ?? 0);
    return { coins, ledgerSum, matched: coins === ledgerSum };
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
