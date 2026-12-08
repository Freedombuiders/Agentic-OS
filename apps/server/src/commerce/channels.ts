// [BW] Kênh bán: lưu khoá sàn (mã hoá AES-GCM như các khoá khác của AIOS), kiểm khoá, đồng bộ đơn định kỳ.
import {
  COM_CHANNEL_FIELDS,
  COM_CHANNEL_IDS,
  COM_CHANNEL_META,
  COM_ACTIVE_STATUSES,
  type ComChannel,
  type ComChannelId,
  type ComChannelSave,
  type ComSyncLog,
} from '@aios/shared';
import type { Feature, ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { lazadaAdapter } from './adapters/lazada.js';
import { shopeeAdapter } from './adapters/shopee.js';
import { tiktokAdapter } from './adapters/tiktok.js';
import { AdapterError, type ChannelAdapter, type Creds } from './adapters/types.js';
import { CommerceError, upsertOrder } from './repo.js';

const ADAPTERS: Partial<Record<ComChannelId, ChannelAdapter>> = { tiktokshop: tiktokAdapter, shopee: shopeeAdapter, lazada: lazadaAdapter };
const BACKFILL_DAYS = 30;
const OVERLAP_SEC = 15 * 60;
const SYNC_EVERY_MS = 10 * 60_000;

interface ChannelRow { id: ComChannelId; shop_name: string; status: ComChannel['status']; credentials_enc: string | null; auto_sync: number; cursor: string | null; last_sync_at: string | null; last_error: string | null }

const isChannel = (id: string): id is ComChannelId => (COM_CHANNEL_IDS as readonly string[]).includes(id);

function row(ctx: ServerContext, id: string): ChannelRow {
  if (!isChannel(id)) throw new CommerceError('Kênh không hợp lệ.', 404);
  return ctx.db.prepare('SELECT * FROM com_channels WHERE id=?').get(id) as ChannelRow;
}

function readCreds(r: ChannelRow): Creds {
  if (!r.credentials_enc) return {};
  try {
    return JSON.parse(createCipher().decrypt(r.credentials_enc)) as Creds;
  } catch {
    return {};
  }
}

function writeCreds(ctx: ServerContext, id: ComChannelId, creds: Creds): void {
  ctx.db.prepare('UPDATE com_channels SET credentials_enc=?, updated_at=? WHERE id=?').run(createCipher().encrypt(JSON.stringify(creds)), new Date().toISOString(), id);
}

export function listChannels(ctx: ServerContext): ComChannel[] {
  const rows = ctx.db.prepare('SELECT * FROM com_channels').all() as ChannelRow[];
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  const act = COM_ACTIVE_STATUSES.map((s) => `'${s}'`).join(',');
  const stats = new Map(
    (ctx.db.prepare(`SELECT channel_id, COUNT(*) AS n, COALESCE(SUM(total_vnd),0) AS rev FROM com_orders WHERE status IN (${act}) AND ordered_at>=? GROUP BY channel_id`).all(since) as { channel_id: string; n: number; rev: number }[]).map((s) => [s.channel_id, s]),
  );
  return COM_CHANNEL_IDS.map((id) => {
    const r = rows.find((x) => x.id === id)!;
    const meta = COM_CHANNEL_META[id];
    const creds = readCreds(r);
    return {
      id,
      name: meta.name,
      color: meta.color,
      api: meta.api,
      status: r.status,
      shopName: r.shop_name,
      hasCredentials: Object.values(creds).some(Boolean),
      savedFields: Object.entries(creds).filter(([, v]) => !!v).map(([k]) => k),
      autoSync: !!r.auto_sync,
      lastSyncAt: r.last_sync_at,
      lastError: r.last_error,
      orders30d: stats.get(id)?.n ?? 0,
      revenue30d: stats.get(id)?.rev ?? 0,
      ...(meta.docs ? { docs: meta.docs } : {}),
    };
  });
}

export function saveChannel(ctx: ServerContext, id: string, body: ComChannelSave): ComChannel {
  const r = row(ctx, id);
  const allowed = new Set((COM_CHANNEL_FIELDS as Record<string, { key: string }[]>)[r.id]?.map((f) => f.key) ?? []);
  const creds = readCreds(r);
  for (const [k, v] of Object.entries(body.fields)) {
    if (!allowed.has(k)) continue;
    const t = v.trim();
    if (t) creds[k] = t; // ô để trống = giữ giá trị đã lưu
  }
  if (allowed.size) writeCreds(ctx, r.id, creds);
  if (body.shopName !== undefined) ctx.db.prepare('UPDATE com_channels SET shop_name=? WHERE id=?').run(body.shopName, r.id);
  if (body.autoSync !== undefined) ctx.db.prepare('UPDATE com_channels SET auto_sync=? WHERE id=?').run(body.autoSync ? 1 : 0, r.id);
  // Kênh không có API (website, cửa hàng): bật là "đã nối" để hiện trong báo cáo.
  if (!COM_CHANNEL_META[r.id].api) ctx.db.prepare("UPDATE com_channels SET status='da-noi' WHERE id=?").run(r.id);
  return listChannels(ctx).find((c) => c.id === r.id)!;
}

export function disconnectChannel(ctx: ServerContext, id: string): ComChannel {
  const r = row(ctx, id);
  ctx.db.prepare("UPDATE com_channels SET credentials_enc=NULL, status='chua-noi', cursor=NULL, last_error=NULL WHERE id=?").run(r.id);
  return listChannels(ctx).find((c) => c.id === r.id)!;
}

export async function testChannel(ctx: ServerContext, id: string): Promise<{ ok: boolean; shopName?: string; error?: string }> {
  const r = row(ctx, id);
  const adapter = ADAPTERS[r.id];
  if (!adapter) return { ok: false, error: 'Kênh này không nối bằng API: nhập đơn bằng CSV hoặc tạo đơn tay.' };
  try {
    const res = await adapter.test(readCreds(r));
    if (res.creds) writeCreds(ctx, r.id, res.creds);
    ctx.db.prepare("UPDATE com_channels SET status='da-noi', last_error=NULL, shop_name=CASE WHEN ?<>'' THEN ? ELSE shop_name END WHERE id=?").run(res.shopName ?? '', res.shopName ?? '', r.id);
    return { ok: true, ...(res.shopName ? { shopName: res.shopName } : {}) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    ctx.db.prepare("UPDATE com_channels SET status='loi', last_error=? WHERE id=?").run(msg, r.id);
    return { ok: false, error: msg };
  }
}

const running = new Set<string>();

export async function syncChannel(ctx: ServerContext, id: string): Promise<ComSyncLog> {
  const r = row(ctx, id);
  const adapter = ADAPTERS[r.id];
  if (!adapter) throw new CommerceError('Kênh này không nối bằng API.', 422);
  if (running.has(r.id)) throw new CommerceError('Kênh này đang đồng bộ, đợi một chút.', 409);
  running.add(r.id);
  const logId = Number(ctx.db.prepare('INSERT INTO com_sync_log (channel_id) VALUES (?)').run(r.id).lastInsertRowid);
  const toSec = Math.floor(Date.now() / 1000);
  const fromSec = r.cursor ? Number(r.cursor) - OVERLAP_SEC : toSec - BACKFILL_DAYS * 86400;
  let fetched = 0;
  let created = 0;
  let updated = 0;
  try {
    const res = await adapter.fetchOrders(readCreds(r), fromSec, toSec);
    if (res.creds) writeCreds(ctx, r.id, res.creds);
    fetched = res.orders.length;
    for (const o of res.orders) {
      const out = upsertOrder(ctx.db, o);
      if (out === 'created') created++;
      else if (out === 'updated') updated++;
    }
    const at = new Date().toISOString();
    ctx.db.prepare("UPDATE com_channels SET status='da-noi', cursor=?, last_sync_at=?, last_error=NULL, shop_name=CASE WHEN ?<>'' THEN ? ELSE shop_name END WHERE id=?").run(String(toSec), at, res.shopName ?? '', res.shopName ?? '', r.id);
    ctx.db.prepare('UPDATE com_sync_log SET finished_at=?, ok=1, fetched=?, created=?, updated=? WHERE id=?').run(at, fetched, created, updated, logId);
    if (created) ctx.log(`[commerce] ${COM_CHANNEL_META[r.id].name}: ${created} đơn mới, ${updated} đơn cập nhật`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    ctx.db.prepare("UPDATE com_channels SET status=?, last_error=? WHERE id=?").run(e instanceof AdapterError && e.auth ? 'loi' : r.status === 'chua-noi' ? 'loi' : r.status, msg, r.id);
    ctx.db.prepare('UPDATE com_sync_log SET finished_at=?, ok=0, fetched=?, created=?, updated=?, error=? WHERE id=?').run(new Date().toISOString(), fetched, created, updated, msg, logId);
  } finally {
    running.delete(r.id);
  }
  return syncLog(ctx, r.id, 1)[0]!;
}

export function syncLog(ctx: ServerContext, channelId?: string, limit = 20): ComSyncLog[] {
  const rows = (channelId
    ? ctx.db.prepare('SELECT * FROM com_sync_log WHERE channel_id=? ORDER BY id DESC LIMIT ?').all(channelId, limit)
    : ctx.db.prepare('SELECT * FROM com_sync_log ORDER BY id DESC LIMIT ?').all(limit)) as Array<{ id: number; channel_id: ComChannelId; started_at: string; finished_at: string | null; ok: number; fetched: number; created: number; updated: number; error: string | null }>;
  return rows.map((x) => ({ id: x.id, channelId: x.channel_id, startedAt: x.started_at, finishedAt: x.finished_at, ok: !!x.ok, fetched: x.fetched, created: x.created, updated: x.updated, error: x.error }));
}

let timer: NodeJS.Timeout | null = null;

/** Tiến trình nền: 10 phút một lần đồng bộ các kênh đã có khoá và bật tự đồng bộ. */
export const commerceFeature: Feature = {
  name: 'commerce',
  start(ctx) {
    const tick = async () => {
      const rows = ctx.db.prepare("SELECT id FROM com_channels WHERE auto_sync=1 AND credentials_enc IS NOT NULL AND status<>'chua-noi'").all() as { id: ComChannelId }[];
      for (const r of rows) if (ADAPTERS[r.id]) await syncChannel(ctx, r.id).catch(() => {});
    };
    timer = setInterval(() => void tick(), SYNC_EVERY_MS);
    setTimeout(() => void tick(), 20_000).unref();
  },
  stop() {
    if (timer) clearInterval(timer);
    timer = null;
  },
};
