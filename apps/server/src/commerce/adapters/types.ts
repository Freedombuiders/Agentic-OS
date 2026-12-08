// [BW] Hợp đồng chung của bộ nối sàn. Mỗi sàn: ký request, lấy đơn theo khoảng thời gian cập nhật, tự gia hạn token.
import type { ComOrderStatus } from '@aios/shared';
import type { NormalizedOrder } from '../repo.js';

export type Creds = Record<string, string>;

export interface FetchResult {
  orders: NormalizedOrder[];
  /** Khoá mới sau khi gia hạn token (lưu lại thay khoá cũ). */
  creds?: Creds;
  /** Tên shop đọc được từ sàn (nếu có). */
  shopName?: string;
}

export interface ChannelAdapter {
  /** Gọi thử một API nhẹ để kiểm khoá; trả tên shop nếu đọc được. */
  test(creds: Creds): Promise<{ shopName?: string; creds?: Creds }>;
  /** Đơn được tạo hoặc cập nhật trong [fromSec, toSec). */
  fetchOrders(creds: Creds, fromSec: number, toSec: number): Promise<FetchResult>;
}

export class AdapterError extends Error {
  constructor(message: string, readonly auth = false) {
    super(message);
  }
}

export function need(creds: Creds, keys: string[]): void {
  const miss = keys.filter((k) => !creds[k]?.trim());
  if (miss.length) throw new AdapterError(`Thiếu ô: ${miss.join(', ')}.`, true);
}

export async function fetchJson(url: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new AdapterError(e instanceof Error && e.name === 'TimeoutError' ? 'Sàn không trả lời (quá thời gian chờ).' : 'Không kết nối được tới sàn.');
  }
  const text = await res.text();
  let body: any;
  try {
    body = text ? parseJsonSafe(text) : {};
  } catch {
    throw new AdapterError(`Sàn trả về không phải JSON (HTTP ${res.status}).`);
  }
  if (res.status === 401 || res.status === 403) throw new AdapterError(`Sàn từ chối khoá (HTTP ${res.status}).`, true);
  return body;
}

/** JSON.parse nhưng giữ số nguyên từ 16 chữ số trở lên dạng chuỗi: mã đơn/mã khách của sàn và Zalo vượt 2^53, parse thường sẽ bị làm tròn. */
export function parseJsonSafe(text: string): any {
  return JSON.parse(text.replace(/("(?:[^"\\]|\\.)*")|(-?\d{16,})(?=\s*[,}\]])/g, (m, str) => (str ? m : `"${m}"`)));
}

/** Số tiền dạng chuỗi của sàn ("699000", "699,000.00") → số nguyên VND. */
export function money(v: unknown): number {
  if (typeof v === 'number') return Math.round(v);
  const s = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (!s) return 0;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Math.round(Number(s.replace(/,/g, '')));
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  return Math.round(Number(s.replace(/,/g, '')) || 0);
}

/** Gom các dòng 1 đôi / dòng (TikTok, Lazada) thành dòng có số lượng. */
export function groupUnits(units: NormalizedOrder['items']): NormalizedOrder['items'] {
  const m = new Map<string, NormalizedOrder['items'][number]>();
  for (const u of units) {
    const k = `${u.extSkuId}|${u.sellerSku}|${u.variation}|${u.priceVnd}`;
    const prev = m.get(k);
    if (prev) prev.qty += u.qty;
    else m.set(k, { ...u });
  }
  return [...m.values()];
}

export type StatusMap = Record<string, ComOrderStatus>;
