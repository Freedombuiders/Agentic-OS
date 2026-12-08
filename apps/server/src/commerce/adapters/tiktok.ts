// [BW] TikTok Shop Partner API (bản 202309). Ký: HMAC-SHA256(app_secret, app_secret + path + các tham số query
// (trừ sign, access_token) xếp theo tên ghép key+value + body JSON + app_secret), hex thường.
// Chưa chạy thử với shop thật: cần app_key/app_secret của ứng dụng đã được TikTok duyệt + token của shop Bluewind.
import crypto from 'node:crypto';
import { AdapterError, fetchJson, groupUnits, money, need, type ChannelAdapter, type Creds, type StatusMap } from './types.js';
import type { NormalizedOrder } from '../repo.js';

const API = 'https://open-api.tiktokglobalshop.com';
const AUTH = 'https://auth.tiktok-shops.com';

export function tiktokSign(path: string, query: Record<string, string>, body: string, secret: string): string {
  const keys = Object.keys(query).filter((k) => k !== 'sign' && k !== 'access_token').sort();
  const base = secret + path + keys.map((k) => k + query[k]).join('') + body + secret;
  return crypto.createHmac('sha256', secret).update(base).digest('hex');
}

const STATUS: StatusMap = {
  UNPAID: 'cho-xac-nhan',
  ON_HOLD: 'cho-xac-nhan',
  AWAITING_SHIPMENT: 'cho-lay-hang',
  PARTIALLY_SHIPPING: 'cho-lay-hang',
  AWAITING_COLLECTION: 'cho-lay-hang',
  IN_TRANSIT: 'dang-giao',
  DELIVERED: 'da-giao',
  COMPLETED: 'da-giao',
  CANCELLED: 'huy',
};

async function call(creds: Creds, method: 'GET' | 'POST', path: string, params: Record<string, string>, body?: unknown): Promise<any> {
  const query: Record<string, string> = { app_key: creds.appKey!, timestamp: String(Math.floor(Date.now() / 1000)), ...params };
  if (creds.shopCipher && !path.startsWith('/authorization/')) query.shop_cipher = creds.shopCipher;
  const bodyStr = body === undefined ? '' : JSON.stringify(body);
  query.sign = tiktokSign(path, query, bodyStr, creds.appSecret!);
  const url = `${API}${path}?${new URLSearchParams(query)}`;
  const res = await fetchJson(url, { method, headers: { 'content-type': 'application/json', 'x-tts-access-token': creds.accessToken! }, ...(bodyStr ? { body: bodyStr } : {}) });
  if (res.code !== 0) {
    const auth = [105001, 105002, 105005, 36004004].includes(Number(res.code)) || /token|auth/i.test(String(res.message));
    throw new AdapterError(`TikTok Shop: ${res.message ?? 'lỗi'} (mã ${res.code})`, auth);
  }
  return res.data ?? {};
}

async function refresh(creds: Creds): Promise<Creds> {
  if (!creds.refreshToken) throw new AdapterError('Access token TikTok Shop hết hạn và chưa có refresh token.', true);
  const q = new URLSearchParams({ app_key: creds.appKey!, app_secret: creds.appSecret!, refresh_token: creds.refreshToken, grant_type: 'refresh_token' });
  const res = await fetchJson(`${AUTH}/api/v2/token/refresh?${q}`);
  if (res.code !== 0 || !res.data?.access_token) throw new AdapterError(`TikTok Shop không gia hạn được token: ${res.message ?? 'lỗi'}`, true);
  return { ...creds, accessToken: res.data.access_token, refreshToken: res.data.refresh_token ?? creds.refreshToken };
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

async function ensureCipher(creds: Creds): Promise<{ creds: Creds; shopName?: string }> {
  if (creds.shopCipher) return { creds };
  const data = await call(creds, 'GET', '/authorization/202309/shops', {});
  const shop = (data.shops ?? []).find((s: any) => s.region === 'VN') ?? data.shops?.[0];
  if (!shop?.cipher) throw new AdapterError('Tài khoản chưa uỷ quyền shop nào cho ứng dụng.', true);
  return { creds: { ...creds, shopCipher: shop.cipher }, shopName: shop.name };
}

function toOrder(o: any): NormalizedOrder {
  const addr = o.recipient_address ?? {};
  const district = (addr.district_info ?? []) as Array<{ address_level_name?: string; address_name?: string }>;
  const province = district.find((d) => /province|city|l1/i.test(d.address_level_name ?? ''))?.address_name ?? district[1]?.address_name ?? '';
  const units = (o.line_items ?? []).map((li: any) => ({
    extSkuId: String(li.sku_id ?? ''),
    sellerSku: String(li.seller_sku ?? ''),
    name: String(li.product_name ?? ''),
    variation: String(li.sku_name ?? ''),
    qty: 1,
    priceVnd: money(li.sale_price ?? li.original_price),
  }));
  const pay = o.payment ?? {};
  return {
    channelId: 'tiktokshop',
    extId: String(o.id),
    extStatus: String(o.status ?? ''),
    status: STATUS[String(o.status)] ?? 'cho-xac-nhan',
    customerName: String(addr.name ?? ''),
    phone: String(addr.phone_number ?? ''),
    address: String(addr.full_address ?? ''),
    province,
    totalVnd: money(pay.total_amount),
    shippingVnd: money(pay.shipping_fee),
    discountVnd: money(pay.seller_discount) + money(pay.platform_discount),
    paymentMethod: String(o.payment_method_name ?? ''),
    cod: !!o.is_cod,
    note: String(o.buyer_message ?? ''),
    orderedAt: new Date(Number(o.create_time) * 1000).toISOString(),
    items: groupUnits(units),
    raw: { id: o.id, status: o.status, update_time: o.update_time },
  };
}

export const tiktokAdapter: ChannelAdapter = {
  async test(creds) {
    need(creds, ['appKey', 'appSecret', 'accessToken']);
    const r = await withRefresh(creds, async (c) => {
      const data = await call(c, 'GET', '/authorization/202309/shops', {});
      const shop = (data.shops ?? []).find((s: any) => s.region === 'VN') ?? data.shops?.[0];
      return { shopName: shop?.name as string | undefined, cipher: shop?.cipher as string | undefined };
    });
    const base = r.creds ?? creds;
    return { shopName: r.value.shopName, creds: r.value.cipher && !creds.shopCipher ? { ...base, shopCipher: r.value.cipher } : r.creds };
  },
  async fetchOrders(creds, fromSec, toSec) {
    need(creds, ['appKey', 'appSecret', 'accessToken']);
    const r = await withRefresh(creds, async (c0) => {
      const { creds: c, shopName } = await ensureCipher(c0);
      const out: NormalizedOrder[] = [];
      let token = '';
      for (let page = 0; page < 200; page++) {
        const params: Record<string, string> = { page_size: '50', sort_field: 'update_time', sort_order: 'ASC' };
        if (token) params.page_token = token;
        const data = await call(c, 'POST', '/order/202309/orders/search', params, { update_time_ge: fromSec, update_time_lt: toSec });
        for (const o of data.orders ?? []) out.push(toOrder(o));
        token = data.next_page_token ?? '';
        if (!token) break;
      }
      return { orders: out, cipherCreds: c !== c0 ? c : undefined, shopName };
    });
    const creds2 = r.value.cipherCreds ?? r.creds;
    return { orders: r.value.orders, ...(creds2 ? { creds: creds2 } : {}), ...(r.value.shopName ? { shopName: r.value.shopName } : {}) };
  },
};
