/**
 * Push notifications (T25), the phone side.
 *
 * The computer at home sends notifications straight to Expo's push service with the token this phone registers
 * (PUT /mobile/push-token over the tunnel). The cloud is not involved. A notification only ever says "Có việc cần
 * bạn" with a count and an opaque `ref`; tapping it asks the computer what the ref means (GET /mobile/push/:ref) and
 * opens that chat, or Cần bạn.
 *
 * Quiet hours are chosen here and sent to the computer with the token, because a notification that arrives while the
 * app is closed is shown by the OS without asking the app: only the sender can hold it back.
 *
 * Native calls go through a NotificationsAdapter (expo.ts in the app, a fake in tests). Settings are kept in secure
 * storage: on/off and the quiet hours, never the token itself (it is asked from the OS each time).
 */
import type { MachineApi } from '@/api/machine';
import type { MobilePushTokenRequest } from '../../../packages/api-types/src/index';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined';

export interface NotificationsAdapter {
  /** False in a simulator, Expo Go without a project id, or on the web: no push token can be had. */
  readonly supported: boolean;
  getPermission(): Promise<PermissionStatus>;
  requestPermission(): Promise<PermissionStatus>;
  /** The Expo push token, "ExponentPushToken[…]". */
  getToken(): Promise<string>;
  /** Calls `handler` with the data of a notification the user tapped; returns an unsubscribe. */
  onTap(handler: (data: Record<string, unknown>) => void): () => void;
  /** The notification that opened the app from closed, if any. */
  lastTap(): Promise<Record<string, unknown> | null>;
}

export interface QuietHours {
  start: string;
  end: string;
}

export interface PushPrefs {
  enabled: boolean;
  quietHours: QuietHours | null;
}

export interface PrefsStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

const PREFS_KEY = 'agenticos.push.prefs';
export const DEFAULT_PUSH_PREFS: PushPrefs = { enabled: false, quietHours: null };
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "7:5" → null, "07:05" → "07:05", "7:05" → "07:05". */
export function normaliseTime(raw: string): string | null {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(raw);
  if (!m) return null;
  const out = `${m[1]!.padStart(2, '0')}:${m[2]}`;
  return HHMM.test(out) ? out : null;
}

export async function loadPushPrefs(storage: PrefsStorage): Promise<PushPrefs> {
  try {
    const raw = await storage.get(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PUSH_PREFS };
    const p = JSON.parse(raw) as Partial<PushPrefs>;
    const q = p.quietHours && HHMM.test(p.quietHours.start) && HHMM.test(p.quietHours.end) ? { start: p.quietHours.start, end: p.quietHours.end } : null;
    return { enabled: p.enabled === true, quietHours: q };
  } catch {
    return { ...DEFAULT_PUSH_PREFS };
  }
}

export const savePushPrefs = (storage: PrefsStorage, prefs: PushPrefs): Promise<void> => storage.set(PREFS_KEY, JSON.stringify(prefs));

/** This phone's offset from UTC in minutes (Vietnam: 420), for the computer to read the quiet hours in local time. */
export const utcOffsetMinutes = (now = new Date()): number => -now.getTimezoneOffset();

export type EnableResult = 'on' | 'denied' | 'unsupported';

export interface PushDeps {
  adapter: NotificationsAdapter;
  machine: MachineApi;
  storage: PrefsStorage;
  now?: () => Date;
}

function registration(token: string | null, prefs: PushPrefs, now: Date): MobilePushTokenRequest {
  return { token, quietHours: prefs.quietHours, utcOffsetMinutes: utcOffsetMinutes(now) };
}

/** Asks the OS for permission (once), gets the token and hands it to the computer. Throws MachineError when the computer refuses. */
export async function enablePush(d: PushDeps): Promise<EnableResult> {
  if (!d.adapter.supported) return 'unsupported';
  let status = await d.adapter.getPermission();
  if (status !== 'granted') status = await d.adapter.requestPermission();
  if (status !== 'granted') return 'denied';
  const token = await d.adapter.getToken();
  const prefs = { ...(await loadPushPrefs(d.storage)), enabled: true };
  await d.machine.registerPush(registration(token, prefs, d.now?.() ?? new Date()));
  await savePushPrefs(d.storage, prefs);
  return 'on';
}

/** Tells the computer to stop. The setting is saved off even if the computer cannot be reached. */
export async function disablePush(d: Omit<PushDeps, 'adapter'>): Promise<void> {
  const prefs = { ...(await loadPushPrefs(d.storage)), enabled: false };
  await savePushPrefs(d.storage, prefs);
  await d.machine.registerPush(registration(null, prefs, d.now?.() ?? new Date()));
}

/** Saves the quiet hours and, while notifications are on, sends them to the computer. */
export async function saveQuietHours(d: PushDeps, quietHours: QuietHours | null): Promise<void> {
  const prefs = { ...(await loadPushPrefs(d.storage)), quietHours };
  if (prefs.enabled && d.adapter.supported) {
    const token = await d.adapter.getToken();
    await d.machine.registerPush(registration(token, prefs, d.now?.() ?? new Date()));
  }
  await savePushPrefs(d.storage, prefs);
}

/** At app start while paired: the token can change (reinstall, OS refresh), so send the current one again. Never throws. */
export async function refreshPushRegistration(d: PushDeps): Promise<void> {
  try {
    const prefs = await loadPushPrefs(d.storage);
    if (!prefs.enabled || !d.adapter.supported || (await d.adapter.getPermission()) !== 'granted') return;
    await d.machine.registerPush(registration(await d.adapter.getToken(), prefs, d.now?.() ?? new Date()));
  } catch {
    // offline or revoked: the next start tries again
  }
}

/** Where a tapped notification leads. Unknown or old refs, or no answer from the computer: Cần bạn. */
export async function routeForTap(machine: MachineApi, data: Record<string, unknown>): Promise<string> {
  const ref = typeof data.ref === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(data.ref) ? data.ref : null;
  if (!ref) return '/';
  try {
    const { target } = await machine.pushRef(ref);
    return target.type === 'conversation' ? `/inbox/${encodeURIComponent(target.conversationId)}` : '/';
  } catch {
    return '/';
  }
}
