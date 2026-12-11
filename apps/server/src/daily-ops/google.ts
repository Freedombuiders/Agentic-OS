// Gọi Google OAuth + Calendar API v3 bằng fetch (https://developers.google.com/calendar/api/v3/reference).
// Chỉ các phương thức lịch chung cần: tạo lịch riêng cho đội, thêm/sửa/xoá sự kiện, đọc thay đổi, chia sẻ quyền xem.

export const GOOGLE_SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/calendar'];

export class GoogleError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type FetchFn = typeof fetch;

export interface GEventTime {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}
export interface GEvent {
  id: string;
  status?: 'confirmed' | 'tentative' | 'cancelled';
  summary?: string;
  description?: string;
  location?: string;
  start?: GEventTime;
  end?: GEventTime;
  attendees?: { email: string; responseStatus?: string; self?: boolean; organizer?: boolean }[];
  organizer?: { email?: string };
  creator?: { email?: string };
  colorId?: string;
  htmlLink?: string;
  extendedProperties?: { private?: Record<string, string>; shared?: Record<string, string> };
  hangoutLink?: string;
  conferenceData?: { entryPoints?: { uri?: string; entryPointType?: string }[] };
}

export function authUrl(clientId: string, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function readErr(res: Response): Promise<string> {
  const j = (await res.json().catch(() => null)) as { error?: string | { message?: string }; error_description?: string } | null;
  if (!j) return `HTTP ${res.status}`;
  if (typeof j.error === 'string') return j.error_description ? `${j.error}: ${j.error_description}` : j.error;
  return j.error?.message ?? `HTTP ${res.status}`;
}

export async function exchangeCode(p: { clientId: string; clientSecret: string; code: string; redirectUri: string }, fetchFn: FetchFn = fetch) {
  const res = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: p.clientId, client_secret: p.clientSecret, code: p.code, redirect_uri: p.redirectUri, grant_type: 'authorization_code' }),
  });
  if (!res.ok) throw new GoogleError(await readErr(res), res.status);
  return (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number; id_token?: string };
}

/** Email trong id_token (JWT) Google trả về: chỉ đọc phần thân, không cần kiểm chữ ký vì nhận thẳng từ Google qua HTTPS. */
export function emailFromIdToken(idToken: string | undefined): string | null {
  const body = idToken?.split('.')[1];
  if (!body) return null;
  try {
    const j = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { email?: string };
    return j.email ?? null;
  } catch {
    return null;
  }
}

/** Client Calendar với refresh token: tự xin access token mới khi hết hạn. */
export class GoogleCalendar {
  private access: { token: string; exp: number } | null = null;

  constructor(
    private readonly creds: { clientId: string; clientSecret: string; refreshToken: string },
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  private async token(): Promise<string> {
    if (this.access && this.access.exp > Date.now() + 60_000) return this.access.token;
    const res = await this.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: this.creds.clientId, client_secret: this.creds.clientSecret, refresh_token: this.creds.refreshToken, grant_type: 'refresh_token' }),
    });
    if (!res.ok) {
      const msg = await readErr(res);
      throw new GoogleError(/invalid_grant/.test(msg) ? 'Phiên Google đã hết hạn hoặc bị thu hồi. Bấm Kết nối Google lại.' : msg, res.status);
    }
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.access = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  private async call<T>(method: string, path: string, opts: { query?: Record<string, string | undefined>; body?: unknown } = {}): Promise<T> {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined) q.set(k, v);
    const url = `https://www.googleapis.com/calendar/v3${path}${q.size ? `?${q}` : ''}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const res = await this.fetchFn(url, {
        method,
        headers: { Authorization: `Bearer ${await this.token()}`, ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: ctrl.signal,
      });
      if (res.status === 204) return undefined as T;
      if (!res.ok) throw new GoogleError(await readErr(res), res.status);
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  createCalendar(summary: string, timeZone: string) {
    return this.call<{ id: string; summary: string }>('POST', '/calendars', { body: { summary, timeZone, description: 'Lịch chung của đội: tạo và nhắc qua bot Daily Ops (AIOS).' } });
  }
  getCalendar(id: string) {
    return this.call<{ id: string; summary: string }>('GET', `/calendars/${encodeURIComponent(id)}`);
  }
  insertEvent(calId: string, ev: Partial<GEvent>) {
    return this.call<GEvent>('POST', `/calendars/${encodeURIComponent(calId)}/events`, { query: { sendUpdates: 'all' }, body: ev });
  }
  /** sendUpdates = 'none' khi chỉ đổi phần chuẩn bị: không gửi thư "lời mời đã cập nhật" cho khách mời. */
  patchEvent(calId: string, id: string, ev: Partial<GEvent>, sendUpdates: 'all' | 'none' = 'all') {
    return this.call<GEvent>('PATCH', `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(id)}`, { query: { sendUpdates }, body: ev });
  }
  deleteEvent(calId: string, id: string) {
    return this.call<void>('DELETE', `/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(id)}`, { query: { sendUpdates: 'all' } });
  }
  /** Sự kiện trong khoảng thời gian, lặp lại đã bung ra từng lần; updatedMin để chỉ lấy phần đổi từ lần đọc trước. */
  async listEvents(calId: string, p: { timeMin: string; timeMax: string; updatedMin?: string }): Promise<GEvent[]> {
    const out: GEvent[] = [];
    let pageToken: string | undefined;
    for (let i = 0; i < 20; i++) {
      const r = await this.call<{ items?: GEvent[]; nextPageToken?: string }>('GET', `/calendars/${encodeURIComponent(calId)}/events`, {
        query: { timeMin: p.timeMin, timeMax: p.timeMax, updatedMin: p.updatedMin, singleEvents: 'true', showDeleted: 'true', maxResults: '250', pageToken },
      });
      out.push(...(r.items ?? []));
      pageToken = r.nextPageToken;
      if (!pageToken) break;
    }
    return out;
  }
  shareWith(calId: string, email: string, role: 'reader' | 'writer' = 'reader') {
    return this.call<{ id: string }>('POST', `/calendars/${encodeURIComponent(calId)}/acl`, { query: { sendNotifications: 'true' }, body: { role, scope: { type: 'user', value: email } } });
  }
}
