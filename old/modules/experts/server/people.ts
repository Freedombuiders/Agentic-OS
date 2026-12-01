// The people the owner follows and their accounts on GitHub, Reddit and X. Only the owner's pages add or remove them;
// agents have no action here.
import crypto from 'node:crypto';
import type { ModuleContext } from '../../../src/modules/sdk.js';

export type Platform = 'github' | 'reddit' | 'x';
export const PLATFORMS: readonly Platform[] = ['github', 'reddit', 'x'];
export const PLATFORM_LABEL: Record<Platform, string> = { github: 'GitHub', reddit: 'Reddit', x: 'X' };

export const MAX_PEOPLE = 100;

export type AccountStatus = 'active' | 'paused' | 'error';

export interface PersonRow {
  id: string;
  name: string;
  why: string | null;
  created_at: number;
}

export interface AccountRow {
  id: string;
  person_id: string;
  platform: Platform;
  handle: string;
  status: AccountStatus;
  source: string | null;
  last_error: string | null;
  fail_days: number;
  last_fail_day: string | null;
  last_scan_at: number | null;
  last_scan_day: string | null;
  median: number | null;
  created_at: number;
}

export class PeopleError extends Error {
  readonly code = 'bad_request';
  constructor(message: string) {
    super(message);
    this.name = 'PeopleError';
  }
}

export const newId = (prefix: string): string => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;

const HANDLE_RE: Record<Platform, RegExp> = {
  github: /^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/,
  reddit: /^[a-z0-9_-]{3,20}$/,
  x: /^[a-z0-9_]{1,15}$/,
};

const HOSTS: Record<Platform, RegExp> = {
  github: /^(?:www\.)?github\.com$/,
  reddit: /^(?:www\.|old\.|new\.)?reddit\.com$/,
  x: /^(?:www\.|mobile\.)?(?:x|twitter)\.com$/,
};

/**
 * "karpathy", "@karpathy", "https://github.com/karpathy" → "karpathy"; Reddit also takes "u/name" and
 * reddit.com/user/name. Lower-case. null when it is not a handle of that platform.
 */
export function parseHandle(platform: Platform, input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s) || HOSTS[platform].test(s.split('/')[0].toLowerCase())) {
    let u: URL;
    try {
      u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    } catch {
      return null;
    }
    if (!HOSTS[platform].test(u.hostname.toLowerCase())) return null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (platform === 'reddit') {
      if (!['u', 'user'].includes((parts[0] ?? '').toLowerCase())) return null;
      s = parts[1] ?? '';
    } else {
      s = parts[0] ?? '';
    }
  }
  s = s.replace(/^@/, '');
  if (platform === 'reddit') s = s.replace(/^\/?u\//i, '');
  s = s.toLowerCase();
  return HANDLE_RE[platform].test(s) ? s : null;
}

export function profileUrl(platform: Platform, handle: string): string {
  if (platform === 'github') return `https://github.com/${handle}`;
  if (platform === 'reddit') return `https://www.reddit.com/user/${handle}/`;
  return `https://x.com/${handle}`;
}

type Ctx = Pick<ModuleContext, 'db'>;

export const listPeople = (ctx: Ctx): PersonRow[] => ctx.db.prepare('SELECT * FROM experts_people ORDER BY name COLLATE NOCASE').all() as PersonRow[];
export const getPerson = (ctx: Ctx, id: string): PersonRow | undefined => ctx.db.prepare('SELECT * FROM experts_people WHERE id = ?').get(id) as PersonRow | undefined;
export const listAccounts = (ctx: Ctx, personId?: string): AccountRow[] =>
  (personId
    ? ctx.db.prepare('SELECT * FROM experts_accounts WHERE person_id = ? ORDER BY platform').all(personId)
    : ctx.db.prepare('SELECT * FROM experts_accounts ORDER BY platform, handle').all()) as AccountRow[];
export const getAccount = (ctx: Ctx, id: string): AccountRow | undefined => ctx.db.prepare('SELECT * FROM experts_accounts WHERE id = ?').get(id) as AccountRow | undefined;

export interface PersonInput {
  name?: unknown;
  why?: unknown;
  github?: unknown;
  reddit?: unknown;
  x?: unknown;
}

const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Handles given in the input, checked. Throws on a malformed or already-followed one. */
function handlesOf(ctx: Ctx, input: PersonInput, exceptPerson?: string): { platform: Platform; handle: string }[] {
  const out: { platform: Platform; handle: string }[] = [];
  for (const p of PLATFORMS) {
    const raw = text(input[p], 300);
    if (!raw) continue;
    const handle = parseHandle(p, raw);
    if (!handle) throw new PeopleError(`${PLATFORM_LABEL[p]}: "${raw.slice(0, 60)}" không phải tên tài khoản hay link hồ sơ hợp lệ.`);
    const dup = ctx.db.prepare('SELECT person_id FROM experts_accounts WHERE platform = ? AND handle = ?').get(p, handle) as { person_id: string } | undefined;
    if (dup && dup.person_id !== exceptPerson) throw new PeopleError(`${PLATFORM_LABEL[p]} ${handle} đã có trong danh sách.`);
    out.push({ platform: p, handle });
  }
  return out;
}

export function addPerson(ctx: Ctx, input: PersonInput, now = Date.now()): PersonRow {
  const name = text(input.name, 80);
  if (!name) throw new PeopleError('Cần tên chuyên gia.');
  const count = (ctx.db.prepare('SELECT COUNT(*) AS n FROM experts_people').get() as { n: number }).n;
  if (count >= MAX_PEOPLE) throw new PeopleError(`Tối đa ${MAX_PEOPLE} chuyên gia.`);
  const handles = handlesOf(ctx, input);
  if (!handles.length) throw new PeopleError('Cần ít nhất một tài khoản GitHub, Reddit hoặc X.');
  const id = newId('ep');
  const tx = ctx.db.transaction(() => {
    ctx.db.prepare('INSERT INTO experts_people (id, name, why, created_at) VALUES (?, ?, ?, ?)').run(id, name, text(input.why, 300), now);
    for (const h of handles) {
      ctx.db.prepare('INSERT INTO experts_accounts (id, person_id, platform, handle, created_at) VALUES (?, ?, ?, ?, ?)').run(newId('ea'), id, h.platform, h.handle, now);
    }
  });
  tx();
  return getPerson(ctx, id)!;
}

/**
 * Change name, note and handles. A platform left empty removes that account (and its posts); a changed handle is a
 * new account (the old one's posts go, since its median no longer applies).
 */
export function updatePerson(ctx: Ctx, id: string, input: PersonInput, now = Date.now()): PersonRow {
  const person = getPerson(ctx, id);
  if (!person) throw new PeopleError('Không tìm thấy chuyên gia.');
  const name = input.name === undefined ? person.name : text(input.name, 80);
  if (!name) throw new PeopleError('Cần tên chuyên gia.');
  const handles = handlesOf(ctx, input, id);
  if (!handles.length) throw new PeopleError('Cần ít nhất một tài khoản GitHub, Reddit hoặc X.');
  const current = listAccounts(ctx, id);
  const tx = ctx.db.transaction(() => {
    ctx.db.prepare('UPDATE experts_people SET name = ?, why = ? WHERE id = ?').run(name, input.why === undefined ? person.why : text(input.why, 300), id);
    for (const p of PLATFORMS) {
      const want = handles.find((h) => h.platform === p);
      const have = current.find((a) => a.platform === p);
      if (have && have.handle === want?.handle) continue;
      if (have) removeAccount(ctx, have.id);
      if (want) ctx.db.prepare('INSERT INTO experts_accounts (id, person_id, platform, handle, created_at) VALUES (?, ?, ?, ?, ?)').run(newId('ea'), id, p, want.handle, now);
    }
  });
  tx();
  return getPerson(ctx, id)!;
}

function removeAccount(ctx: Ctx, accountId: string): void {
  ctx.db.prepare('DELETE FROM experts_posts WHERE account_id = ?').run(accountId);
  ctx.db.prepare('DELETE FROM experts_accounts WHERE id = ?').run(accountId);
}

export function removePerson(ctx: Ctx, id: string): void {
  if (!getPerson(ctx, id)) throw new PeopleError('Không tìm thấy chuyên gia.');
  const tx = ctx.db.transaction(() => {
    for (const a of listAccounts(ctx, id)) removeAccount(ctx, a.id);
    ctx.db.prepare('DELETE FROM experts_people WHERE id = ?').run(id);
  });
  tx();
}

/** Turn an account back on after errors, or pause it. */
export function setAccountStatus(ctx: Ctx, id: string, status: 'active' | 'paused'): AccountRow {
  if (!getAccount(ctx, id)) throw new PeopleError('Không tìm thấy tài khoản.');
  ctx.db.prepare('UPDATE experts_accounts SET status = ?, fail_days = 0, last_error = CASE WHEN ? = \'active\' THEN NULL ELSE last_error END WHERE id = ?').run(status, status, id);
  return getAccount(ctx, id)!;
}
