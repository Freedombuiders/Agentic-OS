// T25: push notifications to paired phones, sent by this machine straight to Expo's push service.
//
// Why from the machine and not through AgenticOS Cloud: the cloud must not see shop data (assumptions G1/G2), and it
// has no reason to be in the path at all; the machine already knows each phone's Expo push token (devices.push_token)
// and can call Expo itself. No server of ours is involved.
//
// What leaves the machine is deliberately empty: Expo, Apple and Google all see the notification, so it carries no
// customer name, phone number, message text or even the kind of item. Title "Có việc cần bạn", a count, and an opaque
// random `ref`. The app turns the ref into a target (GET /mobile/push/:ref) over the tunnel, with its device token.
//
// - Off unless the phone feature is on AND at least one live phone registered a push token.
// - Batching: the first new item goes out at once; further items within the next 60 seconds are merged into one
//   notification with a count at the end of that window ("3 việc mới").
// - The same item is not pushed twice within 10 minutes (care re-raises its attention items on restart).
// - Quiet hours are set on the phone and stored here per device; during them that phone gets nothing (the items stay
//   in Cần bạn).
// - A token Expo reports as DeviceNotRegistered is removed from `devices`.
import crypto from 'node:crypto';
import type { DB } from '../core/db.js';
import type { FetchImpl } from '../integrations/media-http.js';
import type { DeviceRow, DeviceStore } from './devices.js';

export const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const PUSH_TITLE = 'Có việc cần bạn';
export const PUSH_WINDOW_MS = 60_000;
const REPEAT_KEY_MS = 10 * 60_000;
const REF_TTL_MS = 24 * 3600_000;
const MAX_REFS = 500;
const EXPO_BATCH = 100;
const PREFS_KEY = (deviceId: string) => `mobile.push.prefs.${deviceId}`;

const TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{8,200}\]$/;
export const isExpoPushToken = (s: unknown): s is string => typeof s === 'string' && TOKEN_RE.test(s);

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export interface QuietHours {
  start: string;
  end: string;
}
export interface PushPrefs {
  quietHours: QuietHours | null;
  /** the phone's offset from UTC in minutes (e.g. 420 for Vietnam), to read its quiet hours in its own time */
  utcOffsetMinutes: number;
}
export const DEFAULT_PREFS: PushPrefs = { quietHours: null, utcOffsetMinutes: 0 };
export const isHhmm = (s: unknown): s is string => typeof s === 'string' && HHMM.test(s);

const minutesOf = (hhmm: string): number => {
  const m = HHMM.exec(hhmm)!;
  return Number(m[1]) * 60 + Number(m[2]);
};

/** True when `nowMs` falls in the quiet window, read in the phone's local time. A window may cross midnight. */
export function inQuietHours(prefs: PushPrefs, nowMs: number): boolean {
  const q = prefs.quietHours;
  if (!q || !isHhmm(q.start) || !isHhmm(q.end)) return false;
  const start = minutesOf(q.start);
  const end = minutesOf(q.end);
  if (start === end) return false;
  const local = new Date(nowMs + prefs.utcOffsetMinutes * 60_000);
  const t = local.getUTCHours() * 60 + local.getUTCMinutes();
  return start < end ? t >= start && t < end : t >= start || t < end;
}

/** Exactly what goes to Expo for one phone. Kept here so a test can assert it carries nothing about customers. */
export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  data: { ref: string; count: number };
  sound: 'default';
  priority: 'high';
}

export function buildPushMessage(to: string, ref: string, count: number): ExpoMessage {
  return {
    to,
    title: PUSH_TITLE,
    body: count > 1 ? `${count} việc mới. Mở app để xem.` : 'Mở app để xem.',
    data: { ref, count },
    sound: 'default',
    priority: 'high',
  };
}

export interface PushTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface PushNotifierOptions {
  db: DB;
  devices: DeviceStore;
  /** the phone feature is on (paired phones can reach the machine) */
  enabled: () => boolean;
  fetchImpl?: FetchImpl;
  /** optional Expo access token, when "enhanced push security" is on for the Expo project; never logged */
  accessToken?: () => string | undefined;
  now?: () => number;
  timers?: PushTimers;
  log?: { warn(obj: Record<string, unknown>, msg: string): void };
}

export interface PushRef {
  keys: string[];
  at: number;
}

export function createPushNotifier(opts: PushNotifierOptions) {
  const now = opts.now ?? Date.now;
  const fetchImpl: FetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const timers: PushTimers = opts.timers ?? {
    set: (fn, ms) => {
      const t = setTimeout(fn, ms);
      t.unref?.();
      return t;
    },
    clear: (h) => clearTimeout(h as NodeJS.Timeout),
  };

  const refs = new Map<string, PushRef>();
  const lastPushed = new Map<string, number>();
  let pending: string[] = [];
  let windowTimer: unknown = null;
  let inflight: Promise<void> = Promise.resolve();

  const getPrefs = (deviceId: string): PushPrefs => {
    const row = opts.db.prepare('SELECT value FROM kv WHERE key = ?').get(PREFS_KEY(deviceId)) as { value: string } | undefined;
    if (!row) return { ...DEFAULT_PREFS };
    try {
      const p = JSON.parse(row.value) as Partial<PushPrefs>;
      const q = p.quietHours && isHhmm(p.quietHours.start) && isHhmm(p.quietHours.end) ? { start: p.quietHours.start, end: p.quietHours.end } : null;
      const off = Number(p.utcOffsetMinutes);
      return { quietHours: q, utcOffsetMinutes: Number.isInteger(off) && Math.abs(off) <= 14 * 60 ? off : 0 };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  };

  const setPrefs = (deviceId: string, prefs: PushPrefs): void => {
    opts.db
      .prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(PREFS_KEY(deviceId), JSON.stringify(prefs));
  };

  const remember = (keys: string[]): string => {
    const t = now();
    for (const [k, v] of refs) if (t - v.at > REF_TTL_MS) refs.delete(k);
    while (refs.size >= MAX_REFS) refs.delete(refs.keys().next().value as string);
    const ref = crypto.randomBytes(12).toString('base64url');
    refs.set(ref, { keys, at: t });
    return ref;
  };

  async function send(keys: string[]): Promise<void> {
    if (keys.length === 0 || !opts.enabled()) return;
    const t = now();
    const targets: DeviceRow[] = opts.devices.listPushTargets().filter((d) => isExpoPushToken(d.pushToken) && !inQuietHours(getPrefs(d.id), t));
    if (targets.length === 0) return;
    const ref = remember(keys);
    for (const k of keys) lastPushed.set(k, t);
    const messages = targets.map((d) => buildPushMessage(d.pushToken!, ref, keys.length));
    for (let i = 0; i < messages.length; i += EXPO_BATCH) {
      const batch = messages.slice(i, i + EXPO_BATCH);
      const headers: Record<string, string> = { accept: 'application/json', 'content-type': 'application/json' };
      const access = opts.accessToken?.();
      if (access) headers.authorization = `Bearer ${access}`;
      let res: Response;
      try {
        res = await fetchImpl(EXPO_PUSH_URL, { method: 'POST', headers, body: JSON.stringify(batch), signal: AbortSignal.timeout(15_000) });
      } catch {
        opts.log?.warn({ count: batch.length }, 'Không gửi được thông báo tới điện thoại (không tới được dịch vụ Expo)');
        continue;
      }
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = null;
      }
      if (!res.ok) {
        opts.log?.warn({ status: res.status }, 'Dịch vụ thông báo Expo từ chối yêu cầu');
        continue;
      }
      // tickets come back in the order of the messages
      const tickets = (body as { data?: unknown } | null)?.data;
      if (!Array.isArray(tickets)) continue;
      tickets.forEach((ticket, idx) => {
        const tk = ticket as { status?: string; details?: { error?: string } } | null;
        if (tk?.status === 'error' && tk.details?.error === 'DeviceNotRegistered') {
          const to = batch[idx]?.to;
          if (to) opts.devices.clearPushToken(to);
        }
      });
    }
  }

  const queue = (keys: string[]) => {
    inflight = inflight.then(() => send(keys)).catch(() => undefined);
  };

  const closeWindow = () => {
    windowTimer = null;
    if (pending.length === 0) return;
    const batch = pending;
    pending = [];
    queue(batch);
    // keep merging while items keep coming: at most one notification a minute
    windowTimer = timers.set(closeWindow, PUSH_WINDOW_MS);
  };

  return {
    /** A new "Cần bạn" item was raised. */
    notify(key: string): void {
      if (!opts.enabled()) return;
      if (opts.devices.listPushTargets().length === 0) return;
      const last = lastPushed.get(key);
      if (last !== undefined && now() - last < REPEAT_KEY_MS) return;
      if (pending.includes(key)) return;
      if (windowTimer === null) {
        lastPushed.set(key, now());
        queue([key]);
        windowTimer = timers.set(closeWindow, PUSH_WINDOW_MS);
      } else {
        pending.push(key);
      }
    },

    /** What a notification's ref stood for; null when unknown or older than a day (the app then opens Cần bạn). */
    resolveRef(ref: string): PushRef | null {
      const r = refs.get(ref);
      if (!r || now() - r.at > REF_TTL_MS) return null;
      return r;
    },

    getPrefs,
    setPrefs,

    /** tests: wait for queued sends */
    flush: (): Promise<void> => inflight,

    stop(): void {
      if (windowTimer !== null) timers.clear(windowTimer);
      windowTimer = null;
      pending = [];
    },
  };
}

export type PushNotifier = ReturnType<typeof createPushNotifier>;
