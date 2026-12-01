// Paired phones. A device token is 32 random bytes shown to the phone once; only its SHA-256 is stored, so reading the
// database does not give a usable token. Revoking sets revoked_at and the very next request with that token gets 401.
import crypto from 'node:crypto';
import type { DeviceScope, MobileDevice } from '../../packages/api-types/src/index.js';
import type { DB } from '../core/db.js';
import { protectValue } from '../core/redact.js';

export const DEVICE_SCOPES: readonly DeviceScope[] = ['read', 'approve', 'reply'];
export const MAX_ACTIVE_DEVICES = 10;
const TOKEN_PREFIX = 'aiosd_';
/** `last_seen_at` is written at most this often per device. */
const TOUCH_EVERY_MS = 60_000;
/** Burned ticket ids are kept well past the 5-minute ticket life, then dropped. */
const USED_TICKET_KEEP_MS = 24 * 3600_000;

export interface DeviceRow {
  id: string;
  label: string;
  scopes: DeviceScope[];
  cloudUserId: string;
  pushToken: string | null;
  createdAt: number;
  lastSeenAt: number | null;
  revokedAt: number | null;
}

interface RawRow {
  id: string; label: string; scopes: string; cloud_user_id: string; push_token: string | null;
  created_at: number; last_seen_at: number | null; revoked_at: number | null;
}

export class TicketUsedError extends Error {
  constructor() {
    super('pair ticket already used');
    this.name = 'TicketUsedError';
  }
}

export class TooManyDevicesError extends Error {
  constructor() {
    super('too many devices');
    this.name = 'TooManyDevicesError';
  }
}

export const hashDeviceToken = (token: string): string => crypto.createHash('sha256').update(token, 'utf8').digest('hex');

export function parseScopes(raw: string): DeviceScope[] {
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) ? DEVICE_SCOPES.filter((s) => list.includes(s)) : [];
  } catch {
    return [];
  }
}

const toRow = (r: RawRow): DeviceRow => ({
  id: r.id, label: r.label, scopes: parseScopes(r.scopes), cloudUserId: r.cloud_user_id, pushToken: r.push_token,
  createdAt: r.created_at, lastSeenAt: r.last_seen_at, revokedAt: r.revoked_at,
});

export function deviceJson(d: DeviceRow): MobileDevice {
  return {
    id: d.id,
    label: d.label,
    scopes: d.scopes,
    createdAt: new Date(d.createdAt).toISOString(),
    lastSeenAt: d.lastSeenAt === null ? null : new Date(d.lastSeenAt).toISOString(),
  };
}

export function createDeviceStore(opts: { db: DB; now?: () => number }) {
  const { db } = opts;
  const now = opts.now ?? Date.now;

  return {
    /**
     * Burns the ticket's jti and creates the device in one transaction: a ticket used twice (even concurrently)
     * yields one device. Returns the token, shown to the phone once.
     */
    pair(input: { jti: string; label: string; scopes: DeviceScope[]; cloudUserId: string }): { token: string; device: DeviceRow } {
      const t = now();
      const token = `${TOKEN_PREFIX}${crypto.randomBytes(32).toString('base64url')}`;
      protectValue(token);
      const device: DeviceRow = {
        id: `dev_${crypto.randomBytes(9).toString('base64url')}`,
        label: input.label,
        scopes: DEVICE_SCOPES.filter((s) => input.scopes.includes(s)),
        cloudUserId: input.cloudUserId,
        pushToken: null,
        createdAt: t,
        lastSeenAt: t,
        revokedAt: null,
      };
      db.transaction(() => {
        db.prepare('DELETE FROM used_pair_tickets WHERE used_at < ?').run(t - USED_TICKET_KEEP_MS);
        const burned = db.prepare('INSERT OR IGNORE INTO used_pair_tickets (jti, used_at) VALUES (?, ?)').run(input.jti, t);
        if (burned.changes === 0) throw new TicketUsedError();
        const active = db.prepare('SELECT COUNT(*) AS n FROM devices WHERE revoked_at IS NULL').get() as { n: number };
        if (active.n >= MAX_ACTIVE_DEVICES) throw new TooManyDevicesError();
        db.prepare(
          'INSERT INTO devices (id, label, token_hash, scopes, cloud_user_id, push_token, created_at, last_seen_at, revoked_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, NULL)',
        ).run(device.id, device.label, hashDeviceToken(token), JSON.stringify(device.scopes), device.cloudUserId, t, t);
      })();
      return { token, device };
    },

    /** The live device for a token; undefined when unknown or revoked. */
    findByToken(token: string): DeviceRow | undefined {
      if (!token || token.length > 200 || !token.startsWith(TOKEN_PREFIX)) return undefined;
      const r = db.prepare('SELECT * FROM devices WHERE token_hash = ? AND revoked_at IS NULL').get(hashDeviceToken(token)) as RawRow | undefined;
      if (!r) return undefined;
      const row = toRow(r);
      const t = now();
      if (row.lastSeenAt === null || t - row.lastSeenAt >= TOUCH_EVERY_MS) {
        db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(t, row.id);
        row.lastSeenAt = t;
      }
      return row;
    },

    get(id: string): DeviceRow | undefined {
      const r = db.prepare('SELECT * FROM devices WHERE id = ?').get(id) as RawRow | undefined;
      return r ? toRow(r) : undefined;
    },

    /** Active devices first, newest first. Revoked ones are kept for the record. */
    list(): DeviceRow[] {
      return (db.prepare('SELECT * FROM devices ORDER BY revoked_at IS NOT NULL, created_at DESC').all() as RawRow[]).map(toRow);
    },

    revoke(id: string): boolean {
      return db.prepare('UPDATE devices SET revoked_at = ?, push_token = NULL WHERE id = ? AND revoked_at IS NULL').run(now(), id).changes > 0;
    },

    revokeAll(): number {
      return db.prepare('UPDATE devices SET revoked_at = ?, push_token = NULL WHERE revoked_at IS NULL').run(now()).changes;
    },

    setScopes(id: string, scopes: DeviceScope[]): boolean {
      const clean = DEVICE_SCOPES.filter((s) => scopes.includes(s));
      return db.prepare('UPDATE devices SET scopes = ? WHERE id = ? AND revoked_at IS NULL').run(JSON.stringify(clean), id).changes > 0;
    },

    /** T25: the Expo push token the phone registered (null = no notifications). Only for a live device. */
    setPushToken(id: string, pushToken: string | null): boolean {
      return db.prepare('UPDATE devices SET push_token = ? WHERE id = ? AND revoked_at IS NULL').run(pushToken, id).changes > 0;
    },

    /** The push service said this token is no longer valid: forget it wherever it is stored. */
    clearPushToken(pushToken: string): number {
      return db.prepare('UPDATE devices SET push_token = NULL WHERE push_token = ?').run(pushToken).changes;
    },

    /** Live devices that registered for notifications. */
    listPushTargets(): DeviceRow[] {
      return (db.prepare('SELECT * FROM devices WHERE revoked_at IS NULL AND push_token IS NOT NULL ORDER BY created_at').all() as RawRow[]).map(toRow);
    },

    countActive(): number {
      return (db.prepare('SELECT COUNT(*) AS n FROM devices WHERE revoked_at IS NULL').get() as { n: number }).n;
    },
  };
}

export type DeviceStore = ReturnType<typeof createDeviceStore>;
