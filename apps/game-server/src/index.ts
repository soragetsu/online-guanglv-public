import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from '@fastify/cors';
import Fastify, { type FastifyRequest } from 'fastify';
import type {
  FishCatchRequest,
  MiniGameRecordRequest,
  RewardActionRequest,
  UpdateProfilePayload,
  WorldEnvironmentControlPatch,
} from '@guanglv/shared-protocol';
import { canyonDashboard } from './canyon-dashboard';
import { GameDatabase } from './db';
import { ServerEnvironmentService } from './environment-service';
import { WorldRoomManager } from './rooms';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';
const DATA_DIR =
  process.env.GUANGLV_DATA_DIR ?? path.resolve(__dirname, '../../../data');
const PUBLIC_BASE_URL = process.env.GUANGLV_PUBLIC_URL ?? '';

const db = new GameDatabase(DATA_DIR, PUBLIC_BASE_URL);
const app = Fastify({ logger: false });

await app.register(cors, {
  origin: true,
  methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
});

const envService = new ServerEnvironmentService();
const rooms = new WorldRoomManager(app.server, db, envService, '/ws');
const startedAt = Date.now();

function extractBearerToken(req: FastifyRequest): string | null {
  const auth = req.headers.authorization;
  if (!auth) return null;
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return auth.trim();
}

app.get('/api/health', async () => ({
  ok: true,
  service: 'online-guanglv-game-server',
  onlineTotal: rooms.getOnlineTotal(),
  rooms: rooms.getRoomCounts(),
  environment: envService.getSnapshot(),
  uptimeSec: Math.round((Date.now() - startedAt) / 1000),
}));

app.get('/api/environment', async () => envService.getSnapshot());

app.post<{ Body: WorldEnvironmentControlPatch }>('/api/admin/environment', async (req) => {
  return envService.applyPatch(req.body ?? {});
});

app.post<{ Body: { token?: string | null } }>('/api/auth/bootstrap', async (req) => {
  const incomingToken = req.body?.token ?? extractBearerToken(req);
  const result = db.bootstrapSession(incomingToken);
  return {
    mode: 'server' as const,
    token: result.token,
    profile: result.profile,
    economy: result.economy,
    environment: envService.getSnapshot(),
  };
});

app.patch<{ Body: UpdateProfilePayload }>('/api/profile', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token ? db.getUserByToken(token) : null;
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  const updated = db.updateProfile(user.user_id, req.body ?? {});
  if (!updated) {
    return reply.code(404).send({ error: 'User not found' });
  }
  rooms.broadcastProfileUpdate(updated.userId, updated.nickname, updated.avatar);
  return { profile: updated };
});

app.post<{ Body: RewardActionRequest }>('/api/economy/reward', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token ? db.getUserByToken(token) : null;
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  const body = req.body;
  if (!body?.actionKey || !body?.worldId || !body?.reason) {
    return reply.code(400).send({ error: 'Missing required reward fields' });
  }
  return db.claimReward(user.user_id, body);
});

app.post<{ Body: { itemId?: string } }>('/api/economy/purchase', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token ? db.getUserByToken(token) : null;
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  if (!req.body?.itemId) {
    return reply.code(400).send({ error: 'Missing itemId' });
  }
  return db.purchaseCosmetic(user.user_id, req.body.itemId);
});

app.post<{ Body: { templateId?: string } }>('/api/economy/redeem-voucher', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token ? db.getUserByToken(token) : null;
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  if (!req.body?.templateId) {
    return reply.code(400).send({ error: 'Missing templateId' });
  }
  return db.redeemVoucher(user.user_id, req.body.templateId);
});

app.get<{ Params: { code: string } }>('/api/vouchers/:code', async (req, reply) => {
  const voucher = db.getVoucherByCode(req.params.code);
  if (!voucher) {
    return reply.code(404).send({ ok: false, error: '无效核销码' });
  }
  return { ok: true, voucher };
});

app.post<{ Params: { code: string } }>('/api/vouchers/:code/redeem', async (req, reply) => {
  const res = db.markVoucherRedeemed(req.params.code);
  if (!res.ok) {
    return reply.code(404).send(res);
  }
  return res;
});

app.post<{ Body: MiniGameRecordRequest }>('/api/minigames/score', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token ? db.getUserByToken(token) : null;
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  if (!req.body?.gameId || !req.body?.worldId) {
    return reply.code(400).send({ error: 'Missing required minigame score fields' });
  }
  return db.recordMiniGameScore(user.user_id, req.body);
});

app.post<{ Body: FishCatchRequest }>('/api/minigames/fish-catch', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token ? db.getUserByToken(token) : null;
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  if (!req.body?.speciesId || !req.body?.worldId) {
    return reply.code(400).send({ error: 'Missing required fish catch fields' });
  }
  return db.recordFishCatch(user.user_id, req.body);
});

app.get('/api/economy/audit', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token ? db.getUserByToken(token) : null;
  if (!user) {
    return reply.code(401).send({ error: 'Unauthorized' });
  }
  return db.verifyLedgerBalance(user.user_id);
});

app.post<{ Body: { step?: string } }>('/api/canyon/visit', async (req, reply) => {
  const token = extractBearerToken(req);
  const user = token && db.getUserByToken(token);
  if (!user) return reply.code(401).send({error: '请先登录'});
  const step = req.body?.step;
  if (step !== 'board' && step !== 'arrival' && step !== 'photo') {
    return reply.code(400).send({error: '无效的游览事件'});
  }
  db.recordCanyonVisit(user.user_id,step);
  return {ok:true};
});

app.get('/admin', async (_, reply) => reply.type('text/html; charset=utf-8').send(canyonDashboard));

app.get('/api/admin/stats', async () => ({
  canyon: db.getCanyonStats(),
  ...db.getAdminStats(),
  onlineTotal: rooms.getOnlineTotal(),
  rooms: rooms.getRoomCounts(),
  dbPath: db.dbPath,
}));

// Mobile-friendly mock Guanglv / 一键游广西 voucher redemption H5 page
app.get<{ Params: { code: string } }>('/redeem/:code', async (req, reply) => {
  const voucher = db.getVoucherByCode(req.params.code);
  const escapeHtml = (s: string) =>
    s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));

  const html = voucher
    ? `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Cpath fill=%22%23166559%22 d=%22M1 28L13 4L20 17L24 10L31 28Z%22/%3E%3C/svg%3E"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>广旅文旅礼遇核销 · ${escapeHtml(voucher.code)}</title>
<style>
  body{margin:0;font-family:"Microsoft YaHei","PingFang SC",sans-serif;background:linear-gradient(160deg,#dff5f2,#f7fbf9);color:#0f2926;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box}
  .card{width:100%;max-width:420px;background:#fff;border-radius:24px;box-shadow:0 18px 48px rgba(15,41,38,.14);overflow:hidden;border:1px solid rgba(13,148,136,.2)}
  .hd{background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;padding:22px 24px}
  .tag{display:inline-block;background:rgba(255,255,255,.2);border-radius:999px;padding:4px 12px;font-size:12px;font-weight:700}
  .bd{padding:24px}
  .code{font-family:monospace;font-size:24px;font-weight:900;letter-spacing:2px;text-align:center;background:#f0fdfa;border:2px dashed #0d9488;border-radius:14px;padding:14px;color:#0f766e;margin:16px 0}
  .meta{font-size:13px;color:#476661;line-height:1.8}
  button{width:100%;margin-top:18px;border:0;border-radius:14px;padding:14px;font-size:15px;font-weight:800;color:#fff;background:linear-gradient(90deg,#0d9488,#059669);cursor:pointer}
  button:disabled{background:#cbd5e1;color:#475569;cursor:default}
  .ok{color:#059669;font-weight:800;text-align:center;margin-top:12px}
</style></head>
<body><div class="card">
  <div class="hd"><span class="tag">网上广旅 × 一键游广西（模拟核销承接页）</span><h2 style="margin:10px 0 4px">${escapeHtml(voucher.title)}</h2><div style="font-size:14px;opacity:.92">${escapeHtml(voucher.discountLabel)} · ${escapeHtml(voucher.venueName)}</div></div>
  <div class="bd">
    <div class="code">${escapeHtml(voucher.code)}</div>
    <div class="meta">
      <div>适用场地：${escapeHtml(voucher.venueName)}</div>
      <div>签发时间：${new Date(voucher.issuedAt).toLocaleString('zh-CN')}</div>
      <div>当前状态：<strong id="st">${voucher.redeemed ? '已核销' : '待核销（有效）'}</strong></div>
    </div>
    <button id="btn" ${voucher.redeemed ? 'disabled' : ''}>${voucher.redeemed ? '已完成模拟核销 ✓' : '模拟门店扫码确认核销'}</button>
    <div class="ok" id="msg"></div>
  </div>
</div>
<script>
const btn=document.getElementById('btn'),st=document.getElementById('st'),msg=document.getElementById('msg');
btn&&btn.addEventListener('click',async()=>{
  btn.disabled=true;
  const r=await fetch('/api/vouchers/${encodeURIComponent(voucher.code)}/redeem',{method:'POST'});
  const d=await r.json();
  if(d.ok){st.textContent='已核销';btn.textContent='已完成模拟核销 ✓';msg.textContent='核销成功！数据已实时同步至广旅运营账本。';}
  else{btn.disabled=false;msg.textContent=d.error||'核销失败';}
});
</script></body></html>`
    : `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Cpath fill=%22%23166559%22 d=%22M1 28L13 4L20 17L24 10L31 28Z%22/%3E%3C/svg%3E"><title>无效核销码</title></head><body style="font-family:sans-serif;padding:40px;text-align:center"><h2>未找到该广旅核销码</h2><p>${escapeHtml(req.params.code)}</p></body></html>`;

  reply.type('text/html; charset=utf-8').send(html);
});

const shutdown = async () => {
  rooms.close();
  envService.dispose();
  await app.close();
  db.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

await app.listen({ port: PORT, host: HOST });
console.log(
  `[online-guanglv/game-server] HTTP+WS listening on http://${HOST}:${PORT} (db: ${db.dbPath})`
);
