/**
 * A small typed client for the computer at home: its phone gateway (/mobile/*,
 * src/mobile/ in the core app), reached through the computer's tunnel address.
 * The cloud only helped find it; nothing here goes through the cloud.
 *
 * - Every call carries the device token and a time limit, and turns failures
 *   into a MachineError the screens can switch on.
 * - The tunnel address changes whenever the computer restarts its tunnel. When a
 *   call cannot reach the computer, the client asks the cloud for the current
 *   address once (`refreshAddress`) and, if it changed, tries once more there.
 *   It never loops: still unreachable means "the computer is offline".
 * - 401 means the computer revoked this phone (or unpaired it): `onUnauthorized`
 *   runs once with the token that was rejected, and the caller forgets the pairing.
 *
 * T25 adds routes through `request` (e.g. approving a draft); the error handling
 * and the address refresh come with it. Nothing here logs. The token never
 * appears in an error.
 */
import type {
  MobileApproveRequest, MobileAttentionResponse, MobileBotMode, MobileConversationResponse, MobileDraftActionResponse,
  MobileDraftResponse, MobileInboxFilter, MobileInboxResponse, MobileMeResponse, MobileMessagesResponse, MobilePairRequest,
  MobilePairResponse, MobilePushRefResponse, MobilePushTokenRequest, MobileSendResponse, OkResponse,
} from '../../../packages/api-types/src/index';

export type MachineErrorKind =
  /** No computer paired on this phone. */
  | 'not_paired'
  /** The computer could not be reached (no network, tunnel gone, computer off), even at its latest address. */
  | 'offline'
  /** The computer no longer accepts this phone (revoked or unpaired): pair again. */
  | 'unauthorized'
  /** This phone's scopes do not cover the action. */
  | 'forbidden'
  /** The pair ticket was refused (expired, used, for another computer or account); `reason` says which. */
  | 'invalid_ticket'
  /** The computer's phone link is switched off. */
  | 'not_enabled'
  | 'too_many_devices'
  | 'rate_limited'
  | 'not_found'
  /** 409: the computer's state moved on (a draft was edited or already sent); `code` says which, e.g. stale_revision. */
  | 'conflict'
  | 'bad_request'
  | 'server'
  /** A 2xx whose body is not what the types promise. */
  | 'invalid_response';

export class MachineError extends Error {
  constructor(
    readonly kind: MachineErrorKind,
    readonly status?: number,
    /** The computer's error code, e.g. "invalid_ticket". */
    readonly code?: string,
    /** For `invalid_ticket`: expired, used, wrong_machine, wrong_user, bad_signature… */
    readonly reason?: string,
    /** The computer's message (Vietnamese). For logs and tests, not for the UI. */
    readonly serverMessage?: string,
  ) {
    super(`machine error: ${kind}${status ? ` (${status})` : ''}`);
    this.name = 'MachineError';
  }

  get retryable(): boolean {
    return this.kind === 'offline' || this.kind === 'server' || this.kind === 'rate_limited';
  }
}

export const isMachineError = (e: unknown): e is MachineError => e instanceof MachineError;

export interface MachineConnection {
  machineId: string;
  tunnelUrl: string;
  token: string;
}

export const DEFAULT_MACHINE_TIMEOUT_MS = 15_000;

/** https://host only; plain http only for a computer on this phone's own loopback in a dev build. */
export function isUsableTunnelUrl(raw: string | null | undefined, allowLocalHttp = false): raw is string {
  if (!raw) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.username || url.password || url.search || url.hash) return false;
  if (url.protocol === 'https:') return true;
  return allowLocalHttp && url.protocol === 'http:' && ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname);
}

interface RawOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
}

type Outcome<T> = { ok: true; value: T } | { ok: false; unreachable: true } | { ok: false; unreachable: false; error: MachineError };

/** One HTTP call to one address. `unreachable` = no answer from the computer (network, timeout, tunnel gone). */
async function rawCall<T>(doFetch: typeof fetch, timeoutMs: number, base: string, path: string, o: RawOptions): Promise<Outcome<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onCallerAbort = () => controller.abort();
  if (o.signal) {
    if (o.signal.aborted) controller.abort();
    else o.signal.addEventListener('abort', onCallerAbort, { once: true });
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  if (o.token) headers.Authorization = `Bearer ${o.token}`;
  let res: Response;
  try {
    res = await doFetch(`${base.replace(/\/+$/, '')}${path}`, {
      method: o.method ?? 'GET',
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
      signal: controller.signal,
    });
  } catch {
    if (o.signal?.aborted) return { ok: false, unreachable: false, error: new MachineError('offline') };
    return { ok: false, unreachable: true };
  } finally {
    clearTimeout(timer);
    o.signal?.removeEventListener('abort', onCallerAbort);
  }

  let json: unknown;
  try {
    const text = await res.text();
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  const errBody = (json as { error?: { code?: unknown; message?: unknown; reason?: unknown } } | undefined)?.error;
  // The tunnel's edge answers for a computer that is gone (530, or a 502/503/504 page that is not our JSON).
  if (!errBody && (res.status === 530 || res.status === 502 || res.status === 503 || res.status === 504)) return { ok: false, unreachable: true };
  if (res.ok) {
    if (json === undefined || json === null || typeof json !== 'object' || Array.isArray(json)) {
      return { ok: false, unreachable: false, error: new MachineError('invalid_response', res.status) };
    }
    return { ok: true, value: json as T };
  }
  const code = typeof errBody?.code === 'string' ? errBody.code : undefined;
  const reason = typeof errBody?.reason === 'string' ? errBody.reason : undefined;
  const message = typeof errBody?.message === 'string' ? errBody.message : undefined;
  const make = (kind: MachineErrorKind) => ({ ok: false as const, unreachable: false as const, error: new MachineError(kind, res.status, code, reason, message) });
  if (res.status === 401) return make(code === 'invalid_ticket' ? 'invalid_ticket' : 'unauthorized');
  if (res.status === 403) return make('forbidden');
  if (res.status === 404) return make('not_found');
  if (res.status === 409 && code === 'too_many_devices') return make('too_many_devices');
  if (res.status === 409) return make('conflict');
  if (res.status === 429) return make('rate_limited');
  if (res.status === 503 && code === 'not_enabled') return make('not_enabled');
  if (res.status >= 400 && res.status < 500) return make('bad_request');
  return make('server');
}

/**
 * POST /mobile/pair at a tunnel address, with the cloud's ticket. No token yet, no address refresh: the address came
 * with the ticket a moment ago.
 */
export async function pairWithMachine(
  tunnelUrl: string,
  body: MobilePairRequest,
  opts: { fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<MobilePairResponse> {
  const doFetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const out = await rawCall<MobilePairResponse>(doFetch, opts.timeoutMs ?? DEFAULT_MACHINE_TIMEOUT_MS, tunnelUrl, '/mobile/pair', { method: 'POST', body });
  if (out.ok) {
    if (typeof out.value.token !== 'string' || !out.value.token || typeof out.value.device?.id !== 'string') throw new MachineError('invalid_response', 200);
    return out.value;
  }
  if (out.unreachable) throw new MachineError('offline');
  throw out.error;
}

/** What the screens use once paired. Tests supply a fake. */
export interface MachineApi {
  me(signal?: AbortSignal): Promise<MobileMeResponse>;
  attention(signal?: AbortSignal): Promise<MobileAttentionResponse>;
  /** DELETE /mobile/me: the computer forgets this phone. */
  unpair(): Promise<OkResponse>;
  /** Any /mobile route. */
  request<T>(path: string, o?: { method?: RawOptions['method']; body?: unknown; signal?: AbortSignal }): Promise<T>;

  // T25
  resolveAttention(key: string): Promise<OkResponse>;
  inbox(filter: MobileInboxFilter, cursor?: string | null, signal?: AbortSignal): Promise<MobileInboxResponse>;
  conversation(id: string, signal?: AbortSignal): Promise<MobileConversationResponse>;
  /** 40 at a time, oldest first. `before` loads older ones, `after` polls for newer ones. */
  messages(id: string, page?: { before?: string; after?: string }, signal?: AbortSignal): Promise<MobileMessagesResponse>;
  draft(conversationId: string, signal?: AbortSignal): Promise<MobileDraftResponse>;
  approveDraft(draftId: string, body: MobileApproveRequest): Promise<MobileDraftActionResponse>;
  discardDraft(draftId: string): Promise<MobileDraftActionResponse>;
  /** `clientRequestId` comes from the caller and stays the same across retries of one message. */
  send(conversationId: string, clientRequestId: string, text: string): Promise<MobileSendResponse>;
  setMode(conversationId: string, mode: MobileBotMode): Promise<MobileConversationResponse>;
  registerPush(body: MobilePushTokenRequest): Promise<OkResponse>;
  pushRef(ref: string): Promise<MobilePushRefResponse>;
}

export interface MachineClientOptions {
  getConnection: () => MachineConnection | null;
  /** Asks the cloud for the computer's current tunnel address; resolves null when it has none. Called at most once per call. */
  refreshAddress: (machineId: string) => Promise<string | null>;
  /** Called with the rejected token when the computer answers 401. */
  onUnauthorized: (rejectedToken: string) => void;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const enc = encodeURIComponent;
const query = (q: Record<string, string | undefined>): string =>
  Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${enc(v!)}`).join('&');

export function createMachineClient(opts: MachineClientOptions): MachineApi {
  const doFetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const timeoutMs = opts.timeoutMs ?? DEFAULT_MACHINE_TIMEOUT_MS;

  async function request<T>(path: string, o: { method?: RawOptions['method']; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
    const conn = opts.getConnection();
    if (!conn) throw new MachineError('not_paired');
    const call = (base: string) => rawCall<T>(doFetch, timeoutMs, base, path, { ...o, token: conn.token });

    let out = await call(conn.tunnelUrl);
    if (!out.ok && out.unreachable && !o.signal?.aborted) {
      // The computer may have a new address: ask the cloud once, and try once more only if it changed.
      let fresh: string | null = null;
      try { fresh = await opts.refreshAddress(conn.machineId); } catch { fresh = null; }
      if (fresh && fresh !== conn.tunnelUrl) out = await call(fresh);
    }
    if (out.ok) return out.value;
    if (out.unreachable) throw new MachineError('offline');
    if (out.error.kind === 'unauthorized') opts.onUnauthorized(conn.token);
    throw out.error;
  }

  return {
    me: (signal) => request<MobileMeResponse>('/mobile/me', { signal }),
    attention: (signal) => request<MobileAttentionResponse>('/mobile/attention', { signal }),
    unpair: () => request<OkResponse>('/mobile/me', { method: 'DELETE' }),
    request,
    resolveAttention: (key) => request<OkResponse>(`/mobile/attention/${enc(key)}/resolve`, { method: 'POST', body: {} }),
    inbox: (filter, cursor, signal) => request<MobileInboxResponse>(`/mobile/inbox?${query({ filter, cursor: cursor ?? undefined })}`, { signal }),
    conversation: (id, signal) => request<MobileConversationResponse>(`/mobile/inbox/${enc(id)}`, { signal }),
    messages: (id, page = {}, signal) => {
      const q = query({ before: page.before, after: page.after });
      return request<MobileMessagesResponse>(`/mobile/inbox/${enc(id)}/messages${q ? `?${q}` : ''}`, { signal });
    },
    draft: (id, signal) => request<MobileDraftResponse>(`/mobile/inbox/${enc(id)}/draft`, { signal }),
    approveDraft: (id, body) => request<MobileDraftActionResponse>(`/mobile/drafts/${enc(id)}/approve`, { method: 'POST', body }),
    discardDraft: (id) => request<MobileDraftActionResponse>(`/mobile/drafts/${enc(id)}/discard`, { method: 'POST', body: {} }),
    send: (id, clientRequestId, text) => request<MobileSendResponse>(`/mobile/inbox/${enc(id)}/send`, { method: 'POST', body: { clientRequestId, text } }),
    setMode: (id, mode) => request<MobileConversationResponse>(`/mobile/inbox/${enc(id)}/mode`, { method: 'PUT', body: { mode } }),
    registerPush: (body) => request<OkResponse>('/mobile/push-token', { method: 'PUT', body }),
    pushRef: (ref) => request<MobilePushRefResponse>(`/mobile/push/${enc(ref)}`),
  };
}
