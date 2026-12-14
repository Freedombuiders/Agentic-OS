// Cửa hàng Pancake POS nối với page, và tra cứu POS theo hội thoại cho agent chăm sóc (MCP care, docs/CARE-AGENT-API.md).
// Khách của hội thoại được tìm qua số điện thoại: số Pancake/Zalo lưu ở hội thoại, không có thì số khách tự gõ trong tin.
import type { PosShop } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { getPancake } from '../pancake/service.js';
import { PosClient, PosError, briefOrder, type PosAuth } from './client.js';

interface ShopRow { shop_id: string; name: string; auth_mode: string; key_enc: string | null; key_last4: string | null; last_error: string | null; checked_at: string | null }

let clientOverride: PosClient | null = null;
let cipherCache: Cipher | null = null;
/** Chỉ cho test. */
export function setPosClientForTest(c: PosClient | null): void { clientOverride = c; }
const client = () => clientOverride ?? new PosClient();
const cipher = () => (cipherCache ??= createCipher());

export async function listShops(ctx: ServerContext): Promise<PosShop[]> {
  const rows = (await ctx.db.prepare('SELECT * FROM pos_shops ORDER BY created_at').all()) as ShopRow[];
  const links = (await ctx.db.prepare('SELECT account_id, pos_shop_id FROM care_account_assignments WHERE pos_shop_id IS NOT NULL').all()) as { account_id: string; pos_shop_id: string }[];
  return rows.map((r) => ({
    shopId: r.shop_id, name: r.name, authMode: r.auth_mode === 'api_key' ? 'api_key' : 'user', keyLast4: r.key_last4,
    lastError: r.last_error, checkedAt: r.checked_at, accountIds: links.filter((l) => l.pos_shop_id === r.shop_id).map((l) => l.account_id),
  }));
}

function authOf(ctx: ServerContext, r: ShopRow): PosAuth {
  if (r.auth_mode === 'api_key' && r.key_enc) return { mode: 'api_key', token: cipher().decrypt(r.key_enc) };
  const t = getPancake(ctx).userToken();
  if (!t) throw new PosError('Chưa có token tài khoản Pancake để đọc POS. Lưu token ở Chăm sóc › Tài khoản, hoặc thêm API key của shop.', 400);
  return { mode: 'user', token: t };
}

/** Thêm/cập nhật shop: gọi thử POS trước (chỉ đọc) để lấy tên và chắc chắn khoá dùng được. */
export async function addShop(ctx: ServerContext, v: { shopId: string; apiKey?: string }): Promise<{ ok: true; shop: PosShop } | { ok: false; status: 400 | 502; error: string }> {
  const auth: PosAuth | null = v.apiKey ? { mode: 'api_key', token: v.apiKey } : (() => { const t = getPancake(ctx).userToken(); return t ? { mode: 'user' as const, token: t } : null; })();
  if (!auth) return { ok: false, status: 400, error: 'Chưa có token tài khoản Pancake. Lưu token trước, hoặc nhập API key của shop.' };
  let name: string;
  try {
    name = (await client().shop(v.shopId, auth)).name;
  } catch (e) {
    return { ok: false, status: e instanceof PosError && e.status < 500 ? 400 : 502, error: e instanceof Error ? e.message : String(e) };
  }
  await ctx.db.prepare(
    `INSERT INTO pos_shops (shop_id, name, auth_mode, key_enc, key_last4, last_error, checked_at) VALUES (?,?,?,?,?,NULL,?)
     ON CONFLICT(shop_id) DO UPDATE SET name=excluded.name, auth_mode=excluded.auth_mode, key_enc=excluded.key_enc, key_last4=excluded.key_last4, last_error=NULL, checked_at=excluded.checked_at`,
  ).run(v.shopId, name, auth.mode, v.apiKey ? cipher().encrypt(v.apiKey) : null, v.apiKey ? v.apiKey.slice(-4) : null, new Date().toISOString());
  return { ok: true, shop: (await listShops(ctx)).find((s) => s.shopId === v.shopId)! };
}

/** Shop mà token tài khoản Pancake đọc được, để chọn nhanh khi thêm. */
export async function availableShops(ctx: ServerContext): Promise<{ ok: true; shops: { id: string; name: string; added: boolean }[] } | { ok: false; status: 400 | 502; error: string }> {
  const t = getPancake(ctx).userToken();
  if (!t) return { ok: false, status: 400, error: 'Chưa có token tài khoản Pancake.' };
  try {
    const have = new Set(((await ctx.db.prepare('SELECT shop_id FROM pos_shops').all()) as { shop_id: string }[]).map((r) => r.shop_id));
    return { ok: true, shops: (await client().shops({ mode: 'user', token: t })).map((s) => ({ ...s, added: have.has(s.id) })) };
  } catch (e) {
    return { ok: false, status: e instanceof PosError && e.status < 500 ? 400 : 502, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function removeShop(ctx: ServerContext, shopId: string): Promise<boolean> {
  return (await ctx.db.prepare('DELETE FROM pos_shops WHERE shop_id=?').run(shopId)).changes > 0;
}

/** Số điện thoại Việt Nam trong một đoạn chữ (0xxxxxxxxx hoặc +84/84…), chuẩn hoá về 0xxxxxxxxx. */
export function phonesIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.replace(/[.\s-]/g, '').matchAll(/(?:\+?84|0)(3|5|7|8|9)\d{8}(?!\d)/g)) out.add(`0${m[0].replace(/^\+?84|^0/, '')}`);
  return [...out];
}

export interface PosContext { conversationId: number; accountId: string; shopId: string; auth: PosAuth; phones: string[] }

/** Tìm shop và số điện thoại khách của một hội thoại. Lỗi rõ ràng để agent biết vì sao không tra được. */
export async function posContext(ctx: ServerContext, conversationId: number): Promise<PosContext> {
  const r = (await ctx.db.prepare(
    `SELECT t.id AS thread_id, t.account_id, t.phone, a.pos_shop_id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id
     LEFT JOIN care_account_assignments a ON a.account_id=t.account_id WHERE c.id=?`,
  ).get(conversationId)) as { thread_id: number; account_id: string; phone: string | null; pos_shop_id: string | null } | undefined;
  if (!r) throw new PosError('Không tìm thấy hội thoại.', 404);
  if (!r.pos_shop_id) throw new PosError('Page này chưa nối cửa hàng POS (Chăm sóc › Tài khoản › Định tuyến).', 400);
  const shop = (await ctx.db.prepare('SELECT * FROM pos_shops WHERE shop_id=?').get(r.pos_shop_id)) as ShopRow | undefined;
  if (!shop) throw new PosError('Cửa hàng POS của page đã bị gỡ.', 400);
  const phones = new Set<string>(r.phone ? phonesIn(r.phone) : []);
  if (!phones.size) {
    const msgs = (await ctx.db.prepare("SELECT text FROM zalo_messages WHERE thread_id=? AND sender='customer' AND text<>'' ORDER BY sent_at DESC, id DESC LIMIT 60").all(r.thread_id)) as { text: string }[];
    for (const m of msgs) for (const p of phonesIn(m.text)) phones.add(p);
  }
  return { conversationId, accountId: r.account_id, shopId: shop.shop_id, auth: authOf(ctx, shop), phones: [...phones].slice(0, 3) };
}

async function noteShop(ctx: ServerContext, shopId: string, error: string | null): Promise<void> {
  await ctx.db.prepare('UPDATE pos_shops SET last_error=?, checked_at=? WHERE shop_id=?').run(error, new Date().toISOString(), shopId);
}
async function guarded<T>(ctx: ServerContext, shopId: string, fn: () => Promise<T>): Promise<T> {
  try {
    const v = await fn();
    await noteShop(ctx, shopId, null);
    return v;
  } catch (e) {
    if (e instanceof PosError && e.status >= 401 && e.status !== 404) await noteShop(ctx, shopId, e.message.slice(0, 300));
    throw e;
  }
}

const noPhone = { found: false, reason: 'Chưa biết số điện thoại của khách (hội thoại không có SĐT và khách chưa gõ số). Hỏi khách số điện thoại đặt hàng.' };

export async function posCustomer(ctx: ServerContext, conversationId: number) {
  const c = await posContext(ctx, conversationId);
  if (!c.phones.length) return noPhone;
  return guarded(ctx, c.shopId, async () => {
    for (const p of c.phones) {
      const list = await client().customersByPhone(c.shopId, c.auth, p);
      if (list.length) return { found: true, phone: p, customer: list[0] };
    }
    return { found: false, phones: c.phones, reason: 'Không có khách POS nào với số này (khách mới).' };
  });
}

export async function posOrders(ctx: ServerContext, conversationId: number, limit = 5) {
  const c = await posContext(ctx, conversationId);
  if (!c.phones.length) return { ...noPhone, orders: [] };
  return guarded(ctx, c.shopId, async () => {
    const seen = new Set<string>();
    const orders = [];
    for (const p of c.phones) {
      for (const o of await client().ordersByPhone(c.shopId, c.auth, p, limit)) if (!seen.has(o.id)) { seen.add(o.id); orders.push(o); }
    }
    orders.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
    return { found: orders.length > 0, phones: c.phones, orders: orders.slice(0, limit) };
  });
}

/** Chi tiết một đơn, chỉ khi đơn thuộc số điện thoại của khách trong hội thoại (agent không đọc được đơn người khác). */
export async function posOrder(ctx: ServerContext, conversationId: number, orderId: string) {
  const c = await posContext(ctx, conversationId);
  if (!c.phones.length) return noPhone;
  return guarded(ctx, c.shopId, async () => {
    const raw = await client().order(c.shopId, c.auth, orderId);
    if (!raw) return { found: false, reason: 'Không có đơn này.' };
    const o = briefOrder(raw);
    const owner = [o.receiver.phone, raw.bill_phone_number].filter(Boolean).flatMap((x: string) => phonesIn(x));
    if (!owner.some((p) => c.phones.includes(p))) return { found: false, reason: 'Đơn này không thuộc khách của hội thoại.' };
    return { found: true, order: o };
  });
}

export async function posProducts(ctx: ServerContext, conversationId: number, q: string, limit = 10) {
  const c = await posContext(ctx, conversationId);
  return guarded(ctx, c.shopId, async () => {
    const items = await client().variations(c.shopId, c.auth, q, limit);
    return { query: q, count: items.length, items };
  });
}
