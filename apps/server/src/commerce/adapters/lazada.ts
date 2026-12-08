// [BW] Lazada Open Platform (Việt Nam). Ký: HMAC-SHA256(app_secret, api_path + các tham số xếp theo tên ghép key+value), HEX HOA.
// Lấy đơn: /orders/get theo update_after, rồi /orders/items/get (nhiều đơn một lần). Mỗi order_item là 1 đôi.
// Chưa chạy thử với shop thật: cần App Key/Secret của ứng dụng Lazada Open Platform + token của shop Bluewind.
import crypto from 'node:crypto';
import { AdapterError, fetchJson, groupUnits, money, need, type ChannelAdapter, type Creds, type StatusMap } from './types.js';
import type { NormalizedOrder } from '../repo.js';

const API = 'https://api.lazada.vn/rest';
const AUTH = 'https://auth.lazada.com/rest';

export function lazadaSign(apiPath: string, params: Record<string, string>, secret: string): string {
  // Tham số tên rỗng hoặc giá trị rỗng không vào chuỗi ký (tài liệu Lazada).
  const base = apiPath + Object.keys(params).filter((k) => k && k !== 'sign' && params[k] !== '' && params[k] != null).sort().map((k) => k + params[k]).join('');
  return crypto.createHmac('sha256', secret).update(base).digest('hex').toUpperCase();
}

const STATUS: StatusMap = {
  unpaid: 'cho-xac-nhan',
  pending: 'cho-xac-nhan',
  topack: 'cho-lay-hang',
  packed: 'cho-lay-hang',
  ready_to_ship: 'cho-lay-hang',
  ready_to_ship_pending: 'cho-lay-hang',
  repacked: 'cho-lay-hang',
  shipped: 'dang-giao',
  delivered: 'da-giao',
  confirmed: 'da-giao',
  failed_delivery: 'hoan-tra',
  lost_by_3pl: 'hoan-tra',
  damaged_by_3pl: 'hoan-tra',
  returned: 'hoan-tra',
  canceled: 'huy',
  cancelled: 'huy',
};

async function call(base: string, creds: Creds, apiPath: string, params: Record<string, string>, withToken = true): Promise<any> {
  const p: Record<string, string> = { app_key: creds.appKey!, timestamp: String(Date.now()), sign_method: 'sha256' };
  for (const [k, v] of Object.entries(params)) if (k && v !== '' && v != null) p[k] = v;
  if (withToken) p.access_token = creds.accessToken!;
  p.sign = lazadaSign(apiPath, p, creds.appSecret!);
  const res = await fetchJson(`${base}${apiPath}?${new URLSearchParams(p)}`);
  if (res.code && res.code !== '0') {
    const auth = /token|session|auth|sign/i.test(`${res.code} ${res.message}`);
    throw new AdapterError(`Lazada: ${res.message ?? res.code}`, auth);
  }
  return res;
}

async function refresh(creds: Creds): Promise<Creds> {
  if (!creds.refreshToken) throw new AdapterError('Access token Lazada hết hạn và chưa có refresh token.', true);
  const res = await call(AUTH, creds, '/auth/token/refresh', { refresh_token: creds.refreshToken }, false);
  if (!res.access_token) throw new AdapterError('Lazada không gia hạn được token.', true);
  return { ...creds, accessToken: res.access_token, refreshToken: res.refresh_token ?? creds.refreshToken };
}

async function withRefresh<T>(creds: Creds, fn: (c: Creds) => Promise<T>): Promise<{ value: T; creds?: Creds }> {
  try {
    return { value: await fn(creds) };
  } catch (e) {
    if (!(e instanceof AdapterError) || !e.auth || !creds.refreshToken) throw e;
    const next = await refresh(creds);
    return { value: await fn(next), creds: next };
  }
}

const iso = (sec: number) => new Date(sec * 1000).toISOString().replace(/\.\d{3}Z$/, '+00:00');

/** Ngày Lazada "2026-12-08 10:00:00 +0700" (hoặc ISO, hoặc mili giây) → ISO UTC. Không đọc được thì lấy giờ hiện tại. */
export function lazadaDate(v: unknown): string {
  const s = String(v ?? '').trim();
  if (/^\d{12,}$/.test(s)) return new Date(Number(s)).toISOString();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/);
  const d = m ? new Date(`${m[1]}T${m[2]}${!m[3] ? '+07:00' : m[3] === 'Z' ? 'Z' : m[3].replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2')}`) : new Date(s);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function toOrder(o: any, items: any[]): NormalizedOrder {
  const a = o.address_shipping ?? {};
  const st = String((o.statuses ?? [])[0] ?? '');
  return {
    channelId: 'lazada',
    extId: String(o.order_id),
    extStatus: st,
    status: STATUS[st.toLowerCase()] ?? 'cho-xac-nhan',
    customerName: [a.first_name, a.last_name].filter(Boolean).join(' ') || [o.customer_first_name, o.customer_last_name].filter(Boolean).join(' '),
    phone: String(a.phone ?? ''),
    address: [a.address1, a.address5, a.address4, a.address3].filter(Boolean).join(', '),
    province: String(a.address3 ?? a.city ?? ''),
    totalVnd: money(o.price) + money(o.shipping_fee) - money(o.voucher),
    shippingVnd: money(o.shipping_fee),
    discountVnd: money(o.voucher),
    paymentMethod: String(o.payment_method ?? ''),
    cod: /cod/i.test(String(o.payment_method ?? '')),
    note: String(o.remarks ?? ''),
    orderedAt: lazadaDate(o.created_at),
    items: groupUnits(
      items.map((it) => ({
        extSkuId: String(it.sku_id ?? it.shop_sku ?? ''),
        sellerSku: String(it.sku ?? ''),
        name: String(it.name ?? ''),
        variation: String(it.variation ?? ''),
        qty: 1,
        priceVnd: money(it.item_price ?? it.paid_price),
      })),
    ),
    raw: { order_id: o.order_id, statuses: o.statuses, updated_at: o.updated_at },
  };
}

export const lazadaAdapter: ChannelAdapter = {
  async test(creds) {
    need(creds, ['appKey', 'appSecret', 'accessToken']);
    const r = await withRefresh(creds, (c) => call(API, c, '/seller/get', {}));
    return { shopName: r.value?.data?.name, creds: r.creds };
  },
  async fetchOrders(creds, fromSec, toSec) {
    need(creds, ['appKey', 'appSecret', 'accessToken']);
    const r = await withRefresh(creds, async (c) => {
      const orders: any[] = [];
      for (let offset = 0; offset < 20000; offset += 100) {
        const res = await call(API, c, '/orders/get', { update_after: iso(fromSec), update_before: iso(toSec), sort_by: 'updated_at', sort_direction: 'ASC', offset: String(offset), limit: '100' });
        const page = res.data?.orders ?? [];
        orders.push(...page);
        if (page.length < 100) break;
      }
      const out: NormalizedOrder[] = [];
      for (let i = 0; i < orders.length; i += 50) {
        const chunk = orders.slice(i, i + 50);
        // Ghép tay từ chuỗi: mã đơn dài, đổi sang Number có thể bị làm tròn.
        const res = await call(API, c, '/orders/items/get', { order_ids: `[${chunk.map((o) => String(o.order_id).replace(/\D/g, '')).join(',')}]` });
        const byId = new Map<string, any[]>((res.data ?? []).map((d: any) => [String(d.order_id), d.order_items ?? []]));
        for (const o of chunk) out.push(toOrder(o, byId.get(String(o.order_id)) ?? []));
      }
      return out;
    });
    return { orders: r.value, ...(r.creds ? { creds: r.creds } : {}) };
  },
};
