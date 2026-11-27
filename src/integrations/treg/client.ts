/**
 * Treg REST client (https://treg.to): one org token reaches ~4,200 provider endpoints, billed per call
 * from the team's prepaid balance. This file only speaks HTTP; spend caps, the module allow-list and
 * the spend log live in service.ts.
 *
 * The token travels in the `X-Treg-Token` header only. No error message carries it, a URL, or a raw
 * treg body: treg's team-level refusals (402, 403 funds_required) contain the balance and a top-up
 * link, which must not reach a prompt.
 */
import { IntegrationApiError } from '../types.js';

export const TREG_BASE_URL = 'https://treg.to';
export const TREG_TIMEOUT_MS = 30_000;

export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export type TregErrorCode =
  | 'auth' // 401: token wrong or revoked
  | 'org_required' // 400 "choose an org": a personal token without X-Treg-Org
  | 'balance' // 402 insufficient_balance / 403 funds_required
  | 'max_cost' // 402 route_max_cost: the per-call ceiling we sent refused it, nothing charged
  | 'forbidden' // other 403 from treg
  | 'rate_limited' // 429 from treg or the provider
  | 'not_found' // 404: unknown endpoint id
  | 'bad_request' // 4xx relayed from the provider, or 422 from treg
  | 'upstream' // 5xx
  | 'timeout'
  | 'network'
  | 'bad_response'
  // raised by the service before any request is sent
  | 'not_connected'
  | 'not_allowed'
  | 'cap_day'
  | 'cap_month'
  | 'cap_call';

/** A failed Treg request. `message` is Vietnamese, safe to show the owner, and never holds the token. */
export class TregError extends IntegrationApiError {
  /** what treg charged for a failed call (a per_call endpoint bills a provider 4xx caused by bad input) */
  costMicro?: number;
  constructor(readonly code: TregErrorCode, message: string, status?: number, readonly callId?: string) {
    super(message, status);
    this.name = 'TregError';
  }
}

export interface TregClientOptions {
  token: string;
  /** team slug; only a personal (identity) token needs it */
  org?: string;
  baseUrl?: string;
  fetchImpl?: FetchImpl;
  timeoutMs?: number;
}

export interface TregRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** One catalog row, reduced to what a module needs to pick and price an endpoint. */
export interface TregEndpointSummary {
  id: string;
  name: string;
  summary: string;
  provider: string;
  method: string;
  platform?: string;
  /** routed (treg picks a provider), data, ... */
  kind?: string;
  price: TregPrice;
}

export interface TregPrice {
  /** the catalog's estimate per call in USD, or null when it shows none */
  usd: number | null;
  /** per_call, per_success, per_result, ... */
  type: string | null;
  unit: string | null;
  /** the catalog says the real charge can differ from `usd` (routed tools, per-row pricing) */
  varies: boolean;
}

export interface TregEndpointInfo extends TregEndpointSummary {
  /** input description as the catalog gives it (query/body parameters) */
  input: unknown;
  callTemplate?: string;
}

export interface TregHome {
  /** team (org) display name or slug, when the answer names one */
  team: string;
  /** prepaid balance in micro-USD, when the answer names one */
  balanceMicro: number | null;
}

export interface TregCallInput {
  method?: 'GET' | 'POST';
  body?: unknown;
  query?: Record<string, string | number | boolean>;
  /** `X-Treg-Route-Max-Cost`: treg refuses (402, nothing charged) a call whose reservation exceeds it */
  maxCostUsd?: number;
  /** `X-Treg-Meta`, up to 5 key=value pairs; values are cleaned to treg's allowed characters */
  meta?: Record<string, string>;
  idempotencyKey?: string;
}

export interface TregCallResponse<T = unknown> {
  status: number;
  data: T;
  /** `X-Treg-Cost-Micro`; null when absent (the team's own key served it, not billed) */
  costMicro: number | null;
  /** `X-Treg-Call-Id` */
  callId: string | null;
  servedBy: string | null;
  cached: boolean;
  replayed: boolean;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

export function parsePrice(cost: unknown): TregPrice {
  const c = obj(cost);
  if (!c) return { usd: null, type: null, unit: null, varies: true };
  const usd = num(c.usd) ?? num(c.value);
  return { usd: usd !== null && usd >= 0 ? usd : null, type: str(c.type) || null, unit: str(c.unit) || null, varies: c.varies === true };
}

function parseEndpoint(row: unknown): TregEndpointSummary | null {
  const r = obj(row);
  const id = r && str(r.id);
  if (!r || !id) return null;
  return {
    id,
    name: str(r.name) || id,
    summary: str(r.summary),
    provider: str(r.provider_display) || str(r.provider),
    method: (str(r.method) || 'GET').toUpperCase(),
    ...(str(r.platform) ? { platform: str(r.platform) } : {}),
    ...(str(r.kind) ? { kind: str(r.kind) } : {}),
    price: parsePrice(r.cost),
  };
}

/** The answer of `GET /home` (bare `treg`): team and balance, wherever the answer puts them. */
export function parseHome(body: unknown): TregHome {
  const b = obj(body) ?? {};
  const team = obj(b.team) ?? obj(b.org);
  const balance = obj(b.balance);
  const balanceMicro = num(b.balance_micro) ?? num(balance?.balance_micro) ?? num(team?.balance_micro)
    ?? (num(b.balance_usd) !== null ? Math.round(num(b.balance_usd)! * 1e6) : null)
    ?? (num(balance?.balance_usd) !== null ? Math.round(num(balance!.balance_usd)! * 1e6) : null);
  return { team: str(team?.name) || str(team?.slug) || str(b.team) || str(b.org) || '', balanceMicro };
}

/** treg accepts letters, digits and `. _ - :` in meta values, at most 128 characters, 5 pairs. */
export function metaHeader(meta: Record<string, string>): string {
  return Object.entries(meta)
    .map(([k, v]) => [k.replace(/[^A-Za-z0-9_]/g, '').slice(0, 32), v.replace(/[^A-Za-z0-9._:-]/g, '-').slice(0, 128)] as const)
    .filter(([k, v]) => k && v)
    .slice(0, 5)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

function readJsonSafe(text: string): unknown {
  try { return JSON.parse(text); } catch { return text; }
}

function errorKey(body: unknown): string {
  const b = obj(body);
  if (!b) return '';
  const e = b.error;
  if (typeof e === 'string') return e;
  const d = b.detail;
  if (typeof d === 'string') return d;
  const de = obj(d);
  return str(de?.error) || str(obj(e)?.code) || '';
}

/** Maps one non-2xx answer to a Vietnamese error. Never includes the body of a team-level refusal. */
export function tregHttpError(status: number, body: unknown, tregOwn: boolean, callId?: string): TregError {
  const key = errorKey(body).toLowerCase();
  const id = callId || undefined;
  if (status === 401) return new TregError('auth', 'Token Treg sai hoặc đã bị thu hồi. Chủ cần nhập lại token ở Kết nối › Treg.', status, id);
  if (status === 402 && key.includes('route_max_cost')) {
    return new TregError('max_cost', 'Treg từ chối vì lượt gọi có thể vượt trần chi còn lại. Không bị trừ tiền.', status, id);
  }
  if (status === 402 || key.includes('funds_required') || key.includes('insufficient_balance')) {
    return new TregError('balance', 'Tài khoản Treg đã hết số dư. Chủ cần nạp thêm ở treg.to (Team › Billing). Không bị trừ tiền.', status, id);
  }
  if (status === 400 && key.includes('choose an org')) {
    return new TregError('org_required', 'Token này là token cá nhân: cần nhập tên team (org) ở Kết nối › Treg, hoặc tạo token của team bằng `treg org agent-new`.', status, id);
  }
  if (status === 403) {
    return new TregError('forbidden', tregOwn ? 'Treg không cho team này dùng công cụ đó (cần nạp tiền hoặc khoá riêng của nhà cung cấp).' : 'Nhà cung cấp từ chối quyền truy cập.', status, id);
  }
  if (status === 404) return new TregError('not_found', tregOwn ? 'Không có công cụ Treg với mã này.' : 'Nhà cung cấp không tìm thấy dữ liệu yêu cầu.', status, id);
  if (status === 429) {
    if (key.includes('member_spend_cap')) return new TregError('rate_limited', 'Đã chạm trần chi trong ngày đặt trên treg.to cho token này. Thử lại sau 0 giờ UTC.', status, id);
    return new TregError('rate_limited', 'Treg hoặc nhà cung cấp đang giới hạn tốc độ. Thử lại sau ít phút.', status, id);
  }
  if (status >= 500) return new TregError('upstream', tregOwn ? 'Treg đang bận hoặc lỗi. Thử lại sau.' : 'Nhà cung cấp đang lỗi (lượt lỗi không bị tính tiền). Thử lại sau.', status, id);
  return new TregError('bad_request', tregOwn ? `Treg từ chối yêu cầu (${status}). Kiểm tra lại tham số.` : `Nhà cung cấp từ chối yêu cầu (${status}). Kiểm tra lại tham số.`, status, id);
}

export function createTregClient(opts: TregClientOptions) {
  const base = (opts.baseUrl ?? TREG_BASE_URL).replace(/\/+$/, '');
  const fetchImpl: FetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const token = opts.token.trim();

  function headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      accept: 'application/json',
      'X-Treg-Token': token,
      ...(opts.org?.trim() ? { 'X-Treg-Org': opts.org.trim() } : {}),
      ...extra,
    };
  }

  async function request(path: string, init: RequestInit, ro: TregRequestOptions): Promise<{ res: Response; body: unknown }> {
    const timeoutMs = ro.timeoutMs ?? opts.timeoutMs ?? TREG_TIMEOUT_MS;
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = ro.signal ? AbortSignal.any([ro.signal, timeout]) : timeout;
    let res: Response;
    try {
      res = await fetchImpl(`${base}${path}`, { ...init, signal });
    } catch {
      if (timeout.aborted) throw new TregError('timeout', `Treg không trả lời sau ${Math.round(timeoutMs / 1000)} giây.`);
      if (ro.signal?.aborted) throw new TregError('timeout', 'Lượt gọi Treg đã bị huỷ.');
      throw new TregError('network', 'Không kết nối được tới treg.to. Kiểm tra mạng của máy.');
    }
    let text: string;
    try {
      text = await res.text();
    } catch {
      throw new TregError(timeout.aborted ? 'timeout' : 'network', timeout.aborted ? `Treg không trả lời sau ${Math.round(timeoutMs / 1000)} giây.` : 'Mất kết nối khi đọc câu trả lời của Treg.');
    }
    return { res, body: readJsonSafe(text) };
  }

  const tregOwn = (res: Response) => res.headers.get('x-treg-error') === '1';

  return {
    /** `GET /home`: team and balance. Free; used by the connection test. */
    async home(ro: TregRequestOptions = {}): Promise<TregHome> {
      const { res, body } = await request('/home', { method: 'GET', headers: headers() }, ro);
      if (!res.ok) throw tregHttpError(res.status, body, true);
      return parseHome(body);
    },

    /** `GET /catalog/search?q=`: free, no charge. */
    async search(q: string, limit = 10, ro: TregRequestOptions = {}): Promise<TregEndpointSummary[]> {
      const qs = new URLSearchParams({ q, limit: String(Math.max(1, Math.min(50, Math.floor(limit)))) });
      const { res, body } = await request(`/catalog/search?${qs}`, { method: 'GET', headers: headers() }, ro);
      if (!res.ok) throw tregHttpError(res.status, body, true);
      const rows = obj(body)?.results;
      if (!Array.isArray(rows)) throw new TregError('bad_response', 'Treg trả danh mục không đúng định dạng.');
      return rows.map(parseEndpoint).filter((r): r is TregEndpointSummary => r !== null);
    },

    /** `GET /catalog/endpoints/<id>`: parameters and price of one endpoint. Free. */
    async endpoint(id: string, ro: TregRequestOptions = {}): Promise<TregEndpointInfo> {
      const { res, body } = await request(`/catalog/endpoints/${encodeURIComponent(id)}`, { method: 'GET', headers: headers() }, ro);
      if (!res.ok) throw tregHttpError(res.status, body, true);
      const b = obj(body);
      const row = parseEndpoint(obj(b?.endpoint) ?? b);
      if (!row) throw new TregError('bad_response', 'Treg trả thông tin công cụ không đúng định dạng.');
      const raw = obj(b?.endpoint) ?? b!;
      return { ...row, input: raw.input ?? raw.params ?? null, ...(str(raw.call_template) ? { callTemplate: str(raw.call_template) } : {}) };
    },

    /** `POST|GET /call/<endpointId>`: the paid call. Cost and call id come from the response headers. */
    async call<T = unknown>(endpointId: string, input: TregCallInput = {}, ro: TregRequestOptions = {}): Promise<TregCallResponse<T>> {
      const method = input.method ?? (input.body === undefined ? 'GET' : 'POST');
      const qs = input.query ? new URLSearchParams(Object.entries(input.query).map(([k, v]) => [k, String(v)])).toString() : '';
      const extra: Record<string, string> = {};
      if (input.body !== undefined) extra['content-type'] = 'application/json';
      if (input.maxCostUsd !== undefined) extra['X-Treg-Route-Max-Cost'] = input.maxCostUsd.toFixed(6);
      const meta = input.meta ? metaHeader(input.meta) : '';
      if (meta) extra['X-Treg-Meta'] = meta;
      if (input.idempotencyKey) extra['Idempotency-Key'] = input.idempotencyKey;
      const path = `/call/${endpointId.split('/').map(encodeURIComponent).join('/')}${qs ? `?${qs}` : ''}`;
      const { res, body } = await request(path, {
        method,
        headers: headers(extra),
        ...(input.body !== undefined && method !== 'GET' ? { body: JSON.stringify(input.body) } : {}),
      }, ro);
      const callId = res.headers.get('x-treg-call-id');
      const cost = num(res.headers.get('x-treg-cost-micro'));
      if (!res.ok) {
        const err = tregHttpError(res.status, body, tregOwn(res), callId ?? undefined);
        if (cost !== null && cost > 0) err.costMicro = Math.round(cost);
        throw err;
      }
      return {
        status: res.status,
        data: body as T,
        costMicro: cost === null ? null : Math.max(0, Math.round(cost)),
        callId,
        servedBy: res.headers.get('x-treg-served-by'),
        cached: res.headers.get('x-treg-cache') === 'hit',
        replayed: res.headers.get('x-treg-idempotent-replay') === 'true',
      };
    },
  };
}

export type TregClient = ReturnType<typeof createTregClient>;
