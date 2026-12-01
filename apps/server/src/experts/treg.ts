// Máy khách Treg (treg.to, cổng trả tiền theo lượt gọi) tối thiểu cho "Theo dõi chuyên gia". Chỉ dùng làm nguồn dự phòng
// cho X và Reddit khi chủ đã nhập khoá VÀ đặt ngân sách tháng lớn hơn 0 (mặc định 0 = tắt).
//
// Tiền xử lý trước, không phải sau:
//   1. cổng: không có khoá hoặc ngân sách = 0 thì không gửi gì, không ghi gì.
//   2. giữ trước 0,01 USD (kèm trần X-Treg-Route-Max-Cost); từ chối khi chi tháng + khoản đang giữ + lượt này vượt ngân sách.
//   3. chốt: chi phí Treg báo, hoặc khoản giữ khi Treg không báo (không bao giờ 0); lượt Treg từ chối ghi 0;
//      lượt mất đường truyền ghi bằng khoản giữ.
// Endpoint ghim cứng ở đây, không tìm lúc quét, bot không chọn được. Token chỉ nằm trong header, không vào lỗi nào.
import type { Database } from 'better-sqlite3';

export const TREG_BASE_URL = 'https://treg.to';
export const TREG_TIMEOUT_MS = 30_000;
export const TREG_RESERVE_USD = 0.01;
export const TREG_ENDPOINTS = {
  x: 'crawl4ai.x.user.posts',
  reddit: 'crawl4ai.reddit.user.posts',
} as const;
export type TregEndpoint = (typeof TREG_ENDPOINTS)[keyof typeof TREG_ENDPOINTS];

/** Treg chưa dùng được: chưa có khoá hoặc ngân sách tháng bằng 0. Chưa giữ tiền, chưa gửi gì. */
export class TregUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TregUnavailableError';
  }
}

/** Hết ngân sách tháng. Chưa gửi gì. */
export class TregBudgetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TregBudgetError';
  }
}

/** Lượt gọi Treg lỗi. `stop`: lỗi của cả nguồn (khoá sai, hết số dư...), không phải của một tài khoản. `chargedUsd`: đã bị tính. */
export class TregCallError extends Error {
  constructor(message: string, readonly stop: boolean, readonly chargedUsd = 0, readonly known = true) {
    super(message);
    this.name = 'TregCallError';
  }
}

export interface TregResponse {
  data: unknown;
  chargedUsd: number;
  /** Treg không báo chi phí: đã tính bằng khoản giữ */
  costUnknown: boolean;
}

const VN_OFFSET_MS = 7 * 3_600_000;
/** YYYY-MM giờ Hà Nội. */
export const monthOf = (ms: number): string => new Date(ms + VN_OFFSET_MS).toISOString().slice(0, 7);

/** Đã chi trong tháng: các khoản đã chốt cộng các khoản đang giữ. */
export function monthSpent(db: Database, month: string): number {
  const r = db.prepare('SELECT COALESCE(SUM(COALESCE(charged_usd, reserved_usd)), 0) AS s FROM experts_treg_spend WHERE month = ?').get(month) as { s: number };
  return Math.round(r.s * 1e6) / 1e6;
}

export interface TregOptions {
  db: Database;
  /** khoá Treg đã giải mã; null = chưa nhập */
  key: () => string | null;
  /** ngân sách tháng (USD); 0 = tắt */
  budgetUsd: () => number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

export interface TregClient {
  /** Có thể gọi lúc này không (chưa chi gì). */
  available(): { ok: true } | { ok: false; reason: string };
  call(endpoint: TregEndpoint, purpose: string, body: unknown, signal?: AbortSignal): Promise<TregResponse>;
}

const num = (v: string | null): number | null => {
  if (v === null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function httpError(status: number, charged: number): TregCallError {
  if (status === 401) return new TregCallError('Khoá Treg sai hoặc đã bị thu hồi. Nhập lại khoá Treg trong tab Cài đặt.', true, charged);
  if (status === 402) return new TregCallError('Tài khoản Treg hết số dư hoặc vượt trần chi. Nạp thêm ở treg.to. Không bị trừ tiền.', true, charged);
  if (status === 403) return new TregCallError('Treg không cho khoá này dùng công cụ đó (cần nạp tiền hoặc quyền).', true, charged);
  if (status === 429) return new TregCallError('Treg hoặc nhà cung cấp đang giới hạn tốc độ. Thử lại sau ít phút.', true, charged);
  if (status === 404) return new TregCallError('Treg không tìm thấy tài khoản hay công cụ yêu cầu.', false, charged);
  if (status >= 500) return new TregCallError('Treg hoặc nhà cung cấp đang lỗi. Thử lại sau.', false, charged);
  return new TregCallError(`Treg từ chối yêu cầu (${status}).`, false, charged);
}

export function createTregClient(o: TregOptions): TregClient {
  const now = o.now ?? Date.now;
  const doFetch = o.fetchImpl ?? fetch;

  const available: TregClient['available'] = () => {
    if (!o.key()) return { ok: false, reason: 'Chưa nhập khoá Treg trong tab Cài đặt.' };
    if (o.budgetUsd() <= 0) return { ok: false, reason: 'Ngân sách Treg mỗi tháng đang là 0 nên Treg đang tắt.' };
    return { ok: true };
  };

  return {
    available,
    async call(endpoint, purpose, body, signal) {
      if (!(Object.values(TREG_ENDPOINTS) as string[]).includes(endpoint)) throw new TregUnavailableError('Endpoint Treg không nằm trong danh sách ghim.');
      const a = available();
      if (!a.ok) throw new TregUnavailableError(a.reason);
      const token = o.key()!;
      const budget = o.budgetUsd();
      const t0 = now();
      const month = monthOf(t0);

      // giữ trước trong một giao dịch để kiểm ngân sách và ghi khoản giữ không bị xen
      const rowId = o.db.transaction((): number => {
        const spent = monthSpent(o.db, month);
        if (spent + TREG_RESERVE_USD > budget + 1e-9) {
          throw new TregBudgetError(`Ngân sách Treg tháng này (${budget} USD) đã dùng hết hoặc không đủ cho lượt tiếp theo (đã chi ${spent} USD).`);
        }
        return Number(o.db.prepare(
          "INSERT INTO experts_treg_spend (month, endpoint, purpose, reserved_usd, status, created_at) VALUES (?,?,?,?,'reserved',?)",
        ).run(month, endpoint, purpose.slice(0, 120), TREG_RESERVE_USD, t0).lastInsertRowid);
      })();

      const settle = (status: 'done' | 'refused' | 'lost', charged: number, callId: string | null) =>
        o.db.prepare('UPDATE experts_treg_spend SET status=?, charged_usd=?, call_id=?, finished_at=? WHERE id=?').run(status, Math.round(charged * 1e6) / 1e6, callId, now(), rowId);

      const timeout = AbortSignal.timeout(TREG_TIMEOUT_MS);
      let res: Response;
      let text: string;
      try {
        res = await doFetch(`${TREG_BASE_URL}/call/${endpoint}`, {
          method: 'POST',
          headers: {
            accept: 'application/json',
            'content-type': 'application/json',
            'X-Treg-Token': token,
            'X-Treg-Route-Max-Cost': TREG_RESERVE_USD.toFixed(6),
          },
          body: JSON.stringify(body),
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
        text = await res.text();
      } catch {
        // không biết Treg đã nhận hay chưa: tính bằng khoản giữ
        settle('lost', TREG_RESERVE_USD, null);
        throw new TregCallError(timeout.aborted ? 'Treg không trả lời sau 30 giây.' : 'Không kết nối được tới treg.to.', false, TREG_RESERVE_USD, false);
      }
      const callId = res.headers.get('x-treg-call-id');
      const costMicro = num(res.headers.get('x-treg-cost-micro'));
      if (!res.ok) {
        const charged = costMicro !== null && costMicro > 0 ? costMicro / 1e6 : 0;
        settle('refused', charged, callId);
        throw httpError(res.status, charged);
      }
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      const known = costMicro !== null;
      const charged = known ? Math.max(0, costMicro) / 1e6 : TREG_RESERVE_USD;
      settle('done', charged, callId);
      return { data, chargedUsd: charged, costUnknown: !known };
    },
  };
}
