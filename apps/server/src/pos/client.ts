// Đọc Pancake POS (pos.pages.fm/api/v1/shops/{shop}/...). Hai cách xác thực:
// - 'user': token tài khoản Pancake (?access_token=), cùng token dùng cho page. Đọc đơn, khách, sản phẩm được.
// - 'api_key': key riêng của shop (POS › Cài đặt › Ứng dụng › API), cách chính thức.
// Đã thử thật (chỉ đọc): orders?search=<SĐT> lọc đúng khách; customers?search=<SĐT>; products/variations?search=.
// orders?conversation_id= và tìm theo psid/fb_id KHÔNG lọc được, nên khách được nối với hội thoại qua số điện thoại.
export const POS_API = 'https://pos.pages.fm/api/v1';

export interface PosAuth { mode: 'user' | 'api_key'; token: string }

export class PosError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** Trạng thái đơn POS (mã số -> chữ), theo tài liệu POS; mã lạ thì hiện "Mã N". */
export const POS_ORDER_STATUS: Record<number, string> = {
  0: 'Mới', 1: 'Đã xác nhận', 2: 'Đã gửi hàng', 3: 'Đã nhận', 4: 'Đang hoàn', 5: 'Đã hoàn', 6: 'Đã huỷ', 7: 'Đã xoá',
  8: 'Đang đóng hàng', 9: 'Chờ chuyển hàng', 11: 'Chờ hàng', 12: 'Chờ in', 13: 'Đã in', 15: 'Hoàn một phần', 16: 'Đã thu tiền',
  17: 'Chờ xác nhận', 20: 'Đã đặt hàng',
};

export interface PosOrderBrief {
  id: string;
  code: string;
  status: string;
  statusCode: number;
  createdAt: string | null;
  total: number;
  toCollect: number;
  shippingFee: number;
  items: { name: string; quantity: number; price: number }[];
  receiver: { name: string | null; phone: string | null; address: string | null };
  trackingCode: string | null;
  /** Trạng thái bên vận chuyển (partner_status). */
  shippingStatus: string | null;
  note: string | null;
  /** Tiền khách đã trả trước trên đơn: prepaid = tổng đã trả (gồm các khoản chuyển khoản), bank = từng tài khoản nhận. */
  paid: { prepaid: number; transfer: number; bank: { account: string; amount: number }[] };
  /** Hội thoại Facebook của đơn ("<page>_<psid>"), trùng peer_id của hội thoại Pancake trong AIOS. */
  conversationId: string | null;
}

/** Một giao dịch trong lịch sử tài khoản thanh toán (chỉ có khi shop nối sao kê ngân hàng vào Pancake). */
export interface PosPaymentHistory { amount: number; content: string | null; account: string | null; at: string | null; income: boolean }

export interface PosVariationBrief {
  id: string;
  sku: string | null;
  name: string;
  attributes: string;
  price: number;
  stock: number;
  image: string | null;
}

export interface PosCustomerBrief {
  id: string;
  name: string | null;
  phones: string[];
  orderCount: number | null;
  totalSpent: number | null;
  lastOrderAt: string | null;
  tags: string[];
}

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
export function briefOrder(o: any): PosOrderBrief {
  const ship = o.shipping_address ?? {};
  const partner = o.partner ?? {};
  return {
    id: String(o.id),
    code: String(o.display_id ?? o.id),
    statusCode: num(o.status),
    status: o.status_name || POS_ORDER_STATUS[num(o.status)] || `Mã ${o.status}`,
    createdAt: str(o.inserted_at),
    total: num(o.total_price),
    toCollect: num(o.money_to_collect ?? o.cod),
    shippingFee: num(o.shipping_fee),
    items: (Array.isArray(o.items) ? o.items : []).map((it: any) => ({
      name: str(it.variation_info?.name) ?? 'Sản phẩm',
      quantity: num(it.quantity),
      price: num(it.variation_info?.retail_price),
    })),
    receiver: { name: str(ship.full_name) ?? str(o.bill_full_name), phone: str(ship.phone_number) ?? str(o.bill_phone_number), address: str(ship.full_address) ?? str(ship.address) },
    trackingCode: str(partner.extend_code),
    shippingStatus: str(partner.partner_status),
    note: str(o.note),
    paid: {
      prepaid: num(o.prepaid),
      transfer: num(o.transfer_money),
      bank: o.bank_payments && typeof o.bank_payments === 'object' && !Array.isArray(o.bank_payments)
        ? Object.entries(o.bank_payments).map(([account, amount]) => ({ account, amount: num(amount) })).filter((b) => b.amount)
        : [],
    },
    conversationId: str(o.conversation_id),
  };
}

export function briefVariation(v: any): PosVariationBrief {
  const attrs = Array.isArray(v.fields) ? v.fields.map((f: any) => `${f.name}: ${f.value}`).join(', ') : '';
  return {
    id: String(v.id),
    sku: str(v.display_id != null ? String(v.display_id) : null) ?? str(v.barcode),
    name: str(v.product?.name) ?? str(v.name) ?? 'Sản phẩm',
    attributes: attrs,
    price: num(v.retail_price),
    stock: num(v.remain_quantity),
    image: Array.isArray(v.images) && v.images.length ? String(v.images[0]) : null,
  };
}

export function briefCustomer(c: any): PosCustomerBrief {
  return {
    id: String(c.id),
    name: str(c.name),
    phones: Array.isArray(c.phone_numbers) ? c.phone_numbers.map(String) : [],
    orderCount: c.order_count != null ? num(c.order_count) : null,
    totalSpent: c.purchased_amount != null ? num(c.purchased_amount) : null,
    lastOrderAt: str(c.last_order_at),
    tags: Array.isArray(c.tags) ? c.tags.map((t: any) => (typeof t === 'string' ? t : String(t?.name ?? ''))).filter(Boolean) : [],
  };
}

export class PosClient {
  constructor(private readonly fetchFn: typeof fetch = fetch, private readonly base = POS_API) {}

  private async get(shopId: string, auth: PosAuth, path: string, q: Record<string, string | number> = {}): Promise<any> {
    const u = new URL(`${this.base}/shops/${encodeURIComponent(shopId)}${path}`);
    for (const [k, v] of Object.entries(q)) u.searchParams.set(k, String(v));
    u.searchParams.set(auth.mode === 'api_key' ? 'api_key' : 'access_token', auth.token);
    let res: Response;
    try {
      res = await this.fetchFn(u, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    } catch (e) {
      throw new PosError(`Không gọi được Pancake POS: ${e instanceof Error ? e.message : String(e)}`, 502);
    }
    const text = await res.text();
    let body: any;
    try { body = JSON.parse(text); } catch { throw new PosError(`Pancake POS trả về không phải JSON (HTTP ${res.status}).`, res.status === 200 ? 502 : res.status); }
    if (!res.ok || body?.success === false) {
      const msg = str(body?.message) ?? str(body?.error) ?? `HTTP ${res.status}`;
      throw new PosError(`Pancake POS: ${msg}`, res.status === 200 ? 400 : res.status);
    }
    return body;
  }

  /** Các shop token tài khoản đọc được (GET /shops). */
  async shops(auth: PosAuth): Promise<{ id: string; name: string }[]> {
    const u = new URL(`${this.base}/shops`);
    u.searchParams.set(auth.mode === 'api_key' ? 'api_key' : 'access_token', auth.token);
    let res: Response;
    try { res = await this.fetchFn(u, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) }); } catch (e) { throw new PosError(`Không gọi được Pancake POS: ${e instanceof Error ? e.message : String(e)}`, 502); }
    const body: any = await res.json().catch(() => null);
    if (!res.ok || !body || body.success === false) throw new PosError(`Pancake POS: ${str(body?.message) ?? `HTTP ${res.status}`}`, res.ok ? 400 : res.status);
    return (Array.isArray(body.shops) ? body.shops : []).map((s: any) => ({ id: String(s.id), name: str(s.name) ?? `Shop ${s.id}` }));
  }

  async shop(shopId: string, auth: PosAuth): Promise<{ id: string; name: string }> {
    const b = await this.get(shopId, auth, '');
    const s = b.shop ?? b.data ?? b;
    return { id: String(s.id ?? shopId), name: str(s.name) ?? `Shop ${shopId}` };
  }

  async ordersByPhone(shopId: string, auth: PosAuth, phone: string, limit = 5): Promise<PosOrderBrief[]> {
    const b = await this.get(shopId, auth, '/orders', { search: phone, page_size: limit, page_number: 1 });
    return (Array.isArray(b.data) ? b.data : []).map(briefOrder);
  }

  /** Tìm đơn theo chữ (SĐT, tên khách, ghi chú…), mới nhất trước. */
  async ordersSearch(shopId: string, auth: PosAuth, search: string, limit = 10): Promise<PosOrderBrief[]> {
    const b = await this.get(shopId, auth, '/orders', { search, page_size: limit, page_number: 1, option_sort: 'inserted_at_desc' });
    return (Array.isArray(b.data) ? b.data : []).map(briefOrder);
  }

  /**
   * Lịch sử giao dịch các tài khoản thanh toán của shop. Đã thử thật: shop chưa nối sao kê thì trả { success:false, data:[] }
   * (coi là chưa có, trả null). Sổ thu chi (/transactions) cần quyền "QL thu chi" nên không dùng.
   */
  async paymentHistories(shopId: string, auth: PosAuth): Promise<PosPaymentHistory[] | null> {
    let b: any;
    try { b = await this.get(shopId, auth, '/payment_accounts/get_payment_histories'); } catch (e) { if (e instanceof PosError && e.status < 500) return null; throw e; }
    const rows = Array.isArray(b?.data) ? b.data : [];
    if (!rows.length) return null;
    return rows.map((h: any) => ({
      amount: num(h.amount ?? h.money ?? h.transfer_amount),
      content: str(h.content) ?? str(h.description) ?? str(h.note),
      account: str(h.account_number) ?? str(h.bank_account) ?? str(h.payment_account_id),
      at: str(h.transaction_date) ?? str(h.inserted_at) ?? str(h.created_at),
      income: h.is_income !== false && num(h.amount ?? h.money ?? 0) >= 0,
    }));
  }

  async order(shopId: string, auth: PosAuth, orderId: string): Promise<any> {
    const b = await this.get(shopId, auth, `/orders/${encodeURIComponent(orderId)}`);
    return b.data ?? null;
  }

  async customersByPhone(shopId: string, auth: PosAuth, phone: string): Promise<PosCustomerBrief[]> {
    const b = await this.get(shopId, auth, '/customers', { search: phone, page_size: 3, page_number: 1 });
    return (Array.isArray(b.data) ? b.data : []).map(briefCustomer);
  }

  async variations(shopId: string, auth: PosAuth, q: string, limit = 10): Promise<PosVariationBrief[]> {
    const b = await this.get(shopId, auth, '/products/variations', { search: q, page_size: limit, page_number: 1 });
    return (Array.isArray(b.data) ? b.data : []).map(briefVariation);
  }
}
