// [BW] Shopee Open Platform v2. Ký API cấp shop: HMAC-SHA256(partner_key, partner_id + path + timestamp + access_token + shop_id), hex.
// Lấy đơn: get_order_list (mỗi lần tối đa 15 ngày) rồi get_order_detail (50 mã/lần).
// Chưa chạy thử với shop thật: cần Partner ID/Key của ứng dụng Shopee Open Platform + token của shop Bluewind.
import crypto from 'node:crypto';
import { AdapterError, fetchJson, money, need, type ChannelAdapter, type Creds, type StatusMap } from './types.js';
import type { NormalizedOrder } from '../repo.js';

const HOST = 'https://partner.shopeemobile.com';

export function shopeeSign(partnerKey: string, base: string): string {
  return crypto.createHmac('sha256', partnerKey).update(base).digest('hex');
}

const STATUS: StatusMap = {
  UNPAID: 'cho-xac-nhan',
  READY_TO_SHIP: 'cho-lay-hang',
  PROCESSED: 'cho-lay-hang',
  RETRY_SHIP: 'cho-lay-hang',
  SHIPPED: 'dang-giao',
  TO_CONFIRM_RECEIVE: 'dang-giao',
  COMPLETED: 'da-giao',
  IN_CANCEL: 'huy',
  CANCELLED: 'huy',
  TO_RETURN: 'hoan-tra',
  INVOICE_PENDING: 'cho-xac-nhan',
};

async function shopCall(creds: Creds, path: string, params: Record<string, string>): Promise<any> {
  const ts = String(Math.floor(Date.now() / 1000));
  const sign = shopeeSign(creds.partnerKey!, `${creds.partnerId}${path}${ts}${creds.accessToken}${creds.shopId}`);
  const q = new URLSearchParams({ partner_id: creds.partnerId!, timestamp: ts, access_token: creds.accessToken!, shop_id: creds.shopId!, sign, ...params });
  const res = await fetchJson(`${HOST}${path}?${q}`);
  if (res.error) {
    const auth = /token|auth|permission|sign/i.test(`${res.error} ${res.message}`);
    throw new AdapterError(`Shopee: ${res.message || res.error}`, auth);
  }
  return res.response ?? res;
}

async function refresh(creds: Creds): Promise<Creds> {
  if (!creds.refreshToken) throw new AdapterError('Access token Shopee hết hạn và chưa có refresh token.', true);
  const path = '/api/v2/auth/access_token/get';
  const ts = String(Math.floor(Date.now() / 1000));
  const sign = shopeeSign(creds.partnerKey!, `${creds.partnerId}${path}${ts}`);
  const q = new URLSearchParams({ partner_id: creds.partnerId!, timestamp: ts, sign });
  const res = await fetchJson(`${HOST}${path}?${q}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ refresh_token: creds.refreshToken, partner_id: Number(creds.partnerId), shop_id: Number(creds.shopId) }),
  });
  if (res.error || !res.access_token) throw new AdapterError(`Shopee không gia hạn được token: ${res.message || res.error || 'lỗi'}`, true);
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

function toOrder(o: any): NormalizedOrder {
  const a = o.recipient_address ?? {};
  return {
    channelId: 'shopee',
    extId: String(o.order_sn),
    extStatus: String(o.order_status ?? ''),
    status: STATUS[String(o.order_status)] ?? 'cho-xac-nhan',
    customerName: String(a.name ?? o.buyer_username ?? ''),
    phone: String(a.phone ?? ''),
    address: String(a.full_address ?? ''),
    province: String(a.state ?? a.city ?? ''),
    totalVnd: money(o.total_amount),
    shippingVnd: money(o.actual_shipping_fee ?? o.estimated_shipping_fee),
    discountVnd: 0,
    paymentMethod: String(o.payment_method ?? ''),
    cod: !!o.cod,
    note: String(o.message_to_seller ?? ''),
    orderedAt: new Date(Number(o.create_time) * 1000).toISOString(),
    items: (o.item_list ?? []).map((it: any) => ({
      extSkuId: `${it.item_id ?? ''}:${it.model_id ?? 0}`,
      sellerSku: String(it.model_sku || it.item_sku || ''),
      name: String(it.item_name ?? ''),
      variation: String(it.model_name ?? ''),
      qty: Number(it.model_quantity_purchased ?? 1),
      // Hàng trong combo (bundle deal) có model_discounted_price = 0: lấy giá gốc.
      priceVnd: money(it.model_discounted_price) || money(it.model_original_price),
    })),
    raw: { order_sn: o.order_sn, order_status: o.order_status, update_time: o.update_time },
  };
}

// cod, message_to_seller, create_time, update_time Shopee trả sẵn, không xin thêm.
const DETAIL_FIELDS = 'buyer_username,recipient_address,item_list,total_amount,payment_method,estimated_shipping_fee,actual_shipping_fee';
const MAX_RANGE = 15 * 86400;

export const shopeeAdapter: ChannelAdapter = {
  async test(creds) {
    need(creds, ['partnerId', 'partnerKey', 'shopId', 'accessToken']);
    const r = await withRefresh(creds, (c) => shopCall(c, '/api/v2/shop/get_shop_info', {}));
    return { shopName: r.value?.shop_name, creds: r.creds };
  },
  async fetchOrders(creds, fromSec, toSec) {
    need(creds, ['partnerId', 'partnerKey', 'shopId', 'accessToken']);
    const r = await withRefresh(creds, async (c) => {
      const sns: string[] = [];
      for (let from = fromSec; from < toSec; from += MAX_RANGE) {
        const to = Math.min(toSec, from + MAX_RANGE);
        let cursor = '';
        for (let page = 0; page < 200; page++) {
          const res = await shopCall(c, '/api/v2/order/get_order_list', { time_range_field: 'update_time', time_from: String(from), time_to: String(to), page_size: '100', cursor });
          for (const o of res.order_list ?? []) sns.push(String(o.order_sn));
          if (!res.more) break;
          cursor = String(res.next_cursor ?? '');
        }
      }
      const out: NormalizedOrder[] = [];
      for (let i = 0; i < sns.length; i += 50) {
        const res = await shopCall(c, '/api/v2/order/get_order_detail', { order_sn_list: sns.slice(i, i + 50).join(','), response_optional_fields: DETAIL_FIELDS });
        for (const o of res.order_list ?? []) out.push(toOrder(o));
      }
      return out;
    });
    return { orders: r.value, ...(r.creds ? { creds: r.creds } : {}) };
  },
};
