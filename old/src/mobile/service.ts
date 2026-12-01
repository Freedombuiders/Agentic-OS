// The phone feature as a whole (T23): off by default. Switching it on (Settings › Điện thoại, owner only):
//   1. asks the cloud who this machine is signed in as (GET /me),
//   2. makes the machine's Ed25519 key pair once (private half stored encrypted) and registers it (POST /machines),
//   3. opens the mobile gateway on 127.0.0.1:4382 (server.ts),
//   4. starts cloudflared (tunnel.ts) and reports each new address to the cloud, signed with the machine key; the
//      report is repeated every 10 minutes so the phone sees the machine as online.
// Switching it off stops the tunnel, closes the gateway and tells the cloud there is no address any more.
import os from 'node:os';
import type { DeviceScope } from '../../packages/api-types/src/index.js';
import type { Cipher } from '../core/crypto.js';
import type { DB } from '../core/db.js';
import type { Logger } from '../core/log.js';
import type { AttentionItem } from '../core/types.js';
import { createPushNotifier, type PushNotifier, type PushTimers } from './push.js';
import type { CareOwnerPort } from './routes/inbox.js';
import { createJwksCache, createMobileCloud, MobileCloudError, type CloudCredentials } from './cloud.js';
import { createDeviceStore, deviceJson, type DeviceRow, type DeviceStore } from './devices.js';
import { generateMachineKey } from './keys.js';
import type { MobileRouter } from './routes/index.js';
import { createMobileApp, listenMobileGateway, MOBILE_HOST, type MobileLimits, type MobileListener } from './server.js';
import { verifyPairTicket } from './tickets.js';
import { createTunnelRunner, type SpawnImpl, type TunnelRunner, type TunnelStatus } from './tunnel.js';
import type { FetchImpl } from '../integrations/media-http.js';

const STATE_KEY = 'mobile.state';
const HEARTBEAT_MS = 10 * 60_000;

interface StoredState {
  enabled: boolean;
  machineId?: string;
  machineLabel?: string;
  cloudUrl?: string;
  cloudUserId?: string;
  cloudEmail?: string;
  publicKey?: string;
  /** cipher.encrypt(PKCS#8 PEM) */
  privateKey?: string;
}

export interface MobileStatus {
  enabled: boolean;
  gateway: { listening: boolean; host: string; port: number };
  tunnel: TunnelStatus;
  cloud: { signedIn: boolean; account: string | null; machineId: string | null; machineLabel: string | null; lastReport: { ok: boolean; at: string; error: string | null } | null };
  devices: number;
}

export class MobileSetupError extends Error {
  constructor(message: string, readonly status: 400 | 409 | 412 | 502 = 412) {
    super(message);
    this.name = 'MobileSetupError';
  }
}

export interface MobileServiceOptions {
  db: DB;
  cipher: Cipher;
  log: Logger;
  attention: { list(): AttentionItem[]; raise?(item: Omit<AttentionItem, 'createdAt'> & { createdAt?: string }): unknown; resolve?(key: string): void };
  audit?: { log(entry: { actor: string; action: string; target?: string | null; detail?: Record<string, unknown> | null }): unknown };
  /** the agenticos-cloud integration's stored address and machine session token */
  cloudCredentials: () => CloudCredentials | null;
  port: number;
  cloudflaredPath?: string;
  fetchImpl?: FetchImpl;
  spawnImpl?: SpawnImpl;
  limits?: MobileLimits;
  now?: () => number;
  extraRoutes?: (r: MobileRouter) => void;
  /** T25: care's owner actions (the care module's `provides().ownerApi`), undefined while care is off */
  care?: () => CareOwnerPort | undefined;
  /** T25: Expo push service calls (tests: a fake); defaults to fetchImpl, then global fetch */
  pushFetchImpl?: FetchImpl;
  /** T25: Expo access token, only when the Expo project requires one for push */
  expoAccessToken?: () => string | undefined;
  pushTimers?: PushTimers;
}

export function createMobileService(opts: MobileServiceOptions) {
  const { db, cipher, log } = opts;
  const now = opts.now ?? Date.now;
  const devices: DeviceStore = createDeviceStore({ db, now });
  const cloud = createMobileCloud({ credentials: opts.cloudCredentials, fetchImpl: opts.fetchImpl });
  const jwks = createJwksCache(() => cloud.jwks(), { now });

  let listener: MobileListener | null = null;
  let tunnel: TunnelRunner | null = null;
  let heartbeat: NodeJS.Timeout | null = null;
  let lastReport: MobileStatus['cloud']['lastReport'] = null;
  let busy: Promise<unknown> = Promise.resolve();

  const load = (): StoredState => {
    const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(STATE_KEY) as { value: string } | undefined;
    try {
      const parsed = row ? (JSON.parse(row.value) as StoredState) : null;
      return parsed && typeof parsed === 'object' ? parsed : { enabled: false };
    } catch {
      return { enabled: false };
    }
  };
  const save = (s: StoredState) => {
    db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(STATE_KEY, JSON.stringify(s));
  };

  /** One enable/disable at a time. */
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const next = busy.then(fn, fn);
    busy = next.catch(() => undefined);
    return next;
  };

  const identity = () => {
    const s = load();
    if (!s.enabled || !s.machineId || !s.cloudUserId) return null;
    return { machineId: s.machineId, machineLabel: s.machineLabel ?? 'AIOS-Lite', cloudUserId: s.cloudUserId };
  };

  const onPaired = (d: DeviceRow) => {
    opts.audit?.log({ actor: 'mobile', action: 'mobile.device_paired', target: d.id, detail: { label: d.label, scopes: d.scopes } });
    // the owner sees every new phone; a phone paired without them noticing is the thing to catch early
    opts.attention.raise?.({
      key: `mobile:paired:${d.id}`, kind: 'module', moduleId: 'mobile', severity: 'info',
      title: `Điện thoại mới đã ghép với máy: ${d.label}`,
      detail: 'Nếu không phải bạn, thu hồi ngay ở Cài đặt › Điện thoại.', link: '/settings',
    });
  };

  // T25: notifications go from this machine to Expo directly, only while the phone feature is on (push.ts)
  const push: PushNotifier = createPushNotifier({
    db,
    devices,
    enabled: () => identity() !== null,
    fetchImpl: opts.pushFetchImpl ?? opts.fetchImpl,
    accessToken: opts.expoAccessToken,
    now,
    timers: opts.pushTimers,
    log,
  });

  const mobile = createMobileApp({
    devices,
    attention: opts.attention,
    care: opts.care,
    push,
    audit: opts.audit ? (e) => void opts.audit!.log(e) : undefined,
    identity,
    verifyTicket: async (ticket) => {
      const me = identity();
      if (!me) throw new MobileCloudError('not enabled');
      return verifyPairTicket(ticket, { machineId: me.machineId, cloudUserId: me.cloudUserId, keyFor: (kid) => jwks.keyFor(kid), now });
    },
    onPaired,
    onUnpaired: (d) => opts.audit?.log({ actor: 'mobile', action: 'mobile.device_unpaired', target: d.id }),
    limits: opts.limits,
    now,
    extraRoutes: opts.extraRoutes,
  });

  async function report(url: string | null): Promise<void> {
    const s = load();
    if (!s.machineId || !s.privateKey) return;
    try {
      await cloud.reportTunnel(s.machineId, url, cipher.decrypt(s.privateKey), now());
      lastReport = { ok: true, at: new Date(now()).toISOString(), error: null };
    } catch (e) {
      const msg = e instanceof MobileCloudError ? e.message : 'lỗi không xác định';
      lastReport = { ok: false, at: new Date(now()).toISOString(), error: msg };
      log.warn({ err: msg }, 'Không báo được địa chỉ đường hầm cho cloud');
    }
  }

  async function startRunning(): Promise<void> {
    if (!listener) {
      try {
        listener = await listenMobileGateway(mobile.app, opts.port);
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        throw new MobileSetupError(code === 'EADDRINUSE' ? `Cổng ${opts.port} đang bị chương trình khác dùng. Đặt AIOS_MOBILE_PORT khác rồi thử lại.` : 'Không mở được cổng cho điện thoại.', 409);
      }
      log.info({ host: listener.host, port: listener.port }, 'Cổng di động đang nghe');
    }
    // switched on again after installing cloudflared: start a fresh runner instead of keeping the "missing" one
    const st = tunnel?.status().state;
    if (tunnel && (st === 'missing' || st === 'error')) {
      await tunnel.stop().catch(() => undefined);
      tunnel = null;
    }
    if (!tunnel) {
      tunnel = createTunnelRunner({
        binary: opts.cloudflaredPath ?? 'cloudflared',
        targetUrl: `http://${MOBILE_HOST}:${listener.port}`,
        spawnImpl: opts.spawnImpl,
        onUrl: (url) => void report(url),
        onStatus: (st) => { if (st.state === 'missing' || st.state === 'error') log.warn({ state: st.state }, st.error ?? 'cloudflared'); },
      });
      tunnel.start();
    }
    if (!heartbeat) {
      heartbeat = setInterval(() => {
        const url = tunnel?.status().url;
        if (url) void report(url);
      }, HEARTBEAT_MS);
      heartbeat.unref();
    }
  }

  async function stopRunning(): Promise<void> {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
    const t = tunnel;
    tunnel = null;
    await t?.stop().catch(() => undefined);
    const l = listener;
    listener = null;
    await l?.close().catch(() => undefined);
  }

  function status(): MobileStatus {
    const s = load();
    return {
      enabled: s.enabled,
      gateway: { listening: !!listener, host: MOBILE_HOST, port: listener?.port ?? opts.port },
      tunnel: tunnel?.status() ?? { state: 'off', url: null, error: null, restarts: 0 },
      cloud: {
        signedIn: !!opts.cloudCredentials()?.token,
        account: s.cloudEmail ?? null,
        machineId: s.machineId ?? null,
        machineLabel: s.machineLabel ?? null,
        lastReport,
      },
      devices: devices.countActive(),
    };
  }

  return {
    /** the gateway app (tests call it in memory) */
    app: mobile.app,
    routes: mobile.routes,
    devices,
    push,

    status,

    listDevices: () => devices.list().map((d) => ({ ...deviceJson(d), revokedAt: d.revokedAt === null ? null : new Date(d.revokedAt).toISOString() })),

    revokeDevice(id: string): boolean {
      const ok = devices.revoke(id);
      if (ok) opts.audit?.log({ actor: 'user', action: 'mobile.device_revoked', target: id });
      return ok;
    },

    setDeviceScopes(id: string, scopes: DeviceScope[]): boolean {
      const ok = devices.setScopes(id, scopes);
      if (ok) opts.audit?.log({ actor: 'user', action: 'mobile.device_scopes', target: id, detail: { scopes } });
      return ok;
    },

    /** Owner switched the feature on. Throws MobileSetupError with a message for the settings screen. */
    enable(label?: string): Promise<MobileStatus> {
      return serial(async () => {
        const creds = opts.cloudCredentials();
        if (!creds?.token) throw new MobileSetupError('Máy chưa đăng nhập AgenticOS Cloud. Đăng nhập cloud ở trang Kết nối hoặc Kho dữ liệu trước.');
        let me: { id: string; email: string };
        try {
          me = await cloud.me();
        } catch (e) {
          throw new MobileSetupError(e instanceof MobileCloudError ? e.message : 'Không hỏi được cloud.', 502);
        }
        const s = load();
        if (!s.publicKey || !s.privateKey) {
          const key = generateMachineKey();
          s.publicKey = key.publicKey;
          s.privateKey = cipher.encrypt(key.privateKeyPem);
        }
        // another cloud account or another cloud: phones paired before belong to the old one
        if ((s.cloudUserId && s.cloudUserId !== me.id) || (s.cloudUrl && s.cloudUrl !== creds.cloudUrl)) {
          const n = devices.revokeAll();
          if (n) opts.audit?.log({ actor: 'user', action: 'mobile.devices_revoked_account_change', detail: { count: n } });
          s.machineId = undefined;
        }
        const machineLabel = (label?.trim() || s.machineLabel || os.hostname() || 'AIOS-Lite').slice(0, 80);
        try {
          const machine = await cloud.registerMachine(machineLabel, s.publicKey);
          s.machineId = machine.id;
        } catch (e) {
          throw new MobileSetupError(e instanceof MobileCloudError ? e.message : 'Không đăng ký được máy với cloud.', 502);
        }
        Object.assign(s, { machineLabel, cloudUrl: creds.cloudUrl, cloudUserId: me.id, cloudEmail: me.email, enabled: true });
        jwks.clear();
        save(s);
        try {
          await startRunning();
        } catch (e) {
          save({ ...s, enabled: false });
          await stopRunning();
          throw e;
        }
        opts.audit?.log({ actor: 'user', action: 'mobile.enabled', target: s.machineId });
        return status();
      });
    },

    /** Owner switched it off: tunnel down, gateway closed, cloud told (best effort). Paired phones stay paired. */
    disable(): Promise<MobileStatus> {
      return serial(async () => {
        const s = load();
        save({ ...s, enabled: false });
        await stopRunning();
        if (s.machineId && opts.cloudCredentials()?.token) await report(null);
        opts.audit?.log({ actor: 'user', action: 'mobile.disabled', target: s.machineId ?? null });
        return status();
      });
    },

    /** At app start: bring the gateway and tunnel back if the owner left the feature on. Never throws. */
    async startIfEnabled(): Promise<void> {
      if (!identity()) return;
      await serial(() => startRunning()).catch((e) => log.warn({ err: e instanceof Error ? e.message : String(e) }, 'Không bật lại được cổng di động'));
    },

    /** At app shutdown: stop the tunnel and the gateway; the feature stays on for the next start. */
    stop: (): Promise<void> => {
      push.stop();
      return serial(() => stopRunning());
    },
  };
}

export type MobileService = ReturnType<typeof createMobileService>;
