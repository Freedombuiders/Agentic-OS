// Đọc/ghi dữ liệu Daily Ops trong SQLite. Không gửi tin, không gọi Telegram: phần đó ở bot.ts, scheduler.ts.
import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  dopsSettingsSchema,
  dopsStaffConfigSchema,
  type DopsBlocker,
  type DopsDay,
  type DopsPlanItem,
  type DopsSettings,
  type DopsStaff,
  type DopsStaffConfig,
  type DopsStaffCreate,
  type DopsStaffPatch,
  type DopsStatus,
} from '@aios/shared';
import { DOPS_SEED } from './seed.js';

export const DEFAULT_SETTINGS: DopsSettings = {
  enabled: true,
  checkinBy: '09:00',
  checkoutBy: '21:00',
  remindIn: '08:45',
  remindOut: '20:30',
  morningReport: '09:15',
  summaryAt: '21:15',
  workdays: [1, 2, 3, 4, 5],
  periodicDays: [1, 4],
  tz: 'Asia/Ho_Chi_Minh',
};

const K_SETTINGS = 'dailyOps.settings';
const K_TOKEN = 'dailyOps.telegramToken';
const K_BOT = 'dailyOps.botUsername';
const K_OFFSET = 'dailyOps.telegramOffset';
const K_SEEDED = 'dailyOps.seeded';

interface StaffRow {
  id: string;
  name: string;
  title: string;
  team: string;
  is_manager: number;
  active: number;
  sort: number;
  tg_user_id: string | null;
  tg_chat_id: string | null;
  tg_username: string | null;
  tg_name: string | null;
  link_code: string | null;
  config: string;
}
interface DayRow {
  staff_id: string;
  date: string;
  checkin_at: string | null;
  checkout_at: string | null;
  late_in: number;
  late_out: number;
  plan: string;
  expected: string;
  result: string;
  carry: string;
  metrics: string;
  off_reason: string | null;
}
interface BlockerRow {
  id: number;
  staff_id: string;
  date: string;
  text: string;
  helper_id: string | null;
  status: string;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
  resolved_note: string | null;
  notified: string;
  staff_name: string;
  helper_name: string | null;
}

/** Người kèm thông tin liên kết Telegram (dùng trong server, không trả ra web: có chat id). */
export interface StaffFull extends DopsStaff {
  tgUserId: string | null;
  tgChatId: string | null;
}

const parse = <T>(s: string | null | undefined, fb: T): T => {
  if (!s) return fb;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fb;
  }
};

const toStaff = (r: StaffRow): StaffFull => {
  const cfg = dopsStaffConfigSchema.safeParse(parse(r.config, {}));
  return {
    id: r.id,
    name: r.name,
    title: r.title,
    team: r.team,
    isManager: !!r.is_manager,
    active: !!r.active,
    sort: r.sort,
    telegram: { linked: !!r.tg_user_id, username: r.tg_username, name: r.tg_name },
    linkCode: r.tg_user_id ? null : r.link_code,
    config: cfg.success ? cfg.data : { email: '', tasks: [], metrics: [], kpis: [] },
    tgUserId: r.tg_user_id,
    tgChatId: r.tg_chat_id,
  };
};

export const publicStaff = (s: StaffFull): DopsStaff => {
  const { tgUserId: _u, tgChatId: _c, ...rest } = s;
  return rest;
};

const toDay = (r: DayRow, openBlockers: number): DopsDay => {
  const off = r.off_reason !== null;
  const status: DopsStatus = off ? 'off' : r.checkout_at ? 'done' : r.checkin_at ? (openBlockers > 0 ? 'blocked' : 'working') : 'none';
  return {
    staffId: r.staff_id,
    date: r.date,
    status,
    checkinAt: r.checkin_at,
    checkoutAt: r.checkout_at,
    lateIn: !!r.late_in,
    lateOut: !!r.late_out,
    plan: parse<DopsPlanItem[]>(r.plan, []),
    expected: r.expected,
    result: r.result,
    carry: parse<string[]>(r.carry, []),
    metrics: parse<Record<string, number>>(r.metrics, {}),
    offReason: r.off_reason,
  };
};

const toBlocker = (r: BlockerRow): DopsBlocker => ({
  id: r.id,
  staffId: r.staff_id,
  staffName: r.staff_name,
  date: r.date,
  text: r.text,
  helperId: r.helper_id,
  helperName: r.helper_name,
  status: r.status === 'resolved' ? 'resolved' : 'open',
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
  resolvedBy: r.resolved_by,
  resolvedNote: r.resolved_note,
});

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

export class DopsStore {
  constructor(private readonly db: Database.Database, private readonly now: () => Date = () => new Date()) {}

  private iso = () => this.now().toISOString();

  // ---------- cài đặt ----------
  private getSetting(k: string): string | undefined {
    return (this.db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as { value: string } | undefined)?.value;
  }
  private putSetting(k: string, v: string) {
    this.db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  }
  private delSetting(k: string) {
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(k);
  }

  settings(): DopsSettings {
    const r = dopsSettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...parse<object>(this.getSetting(K_SETTINGS), {}) });
    return r.success ? r.data : DEFAULT_SETTINGS;
  }
  saveSettings(s: DopsSettings, actor: string): DopsSettings {
    this.putSetting(K_SETTINGS, JSON.stringify(s));
    this.audit(actor, 'settings', JSON.stringify(s));
    return this.settings();
  }

  /** Token bot đã mã hoá (cipher do service truyền vào). */
  tokenCipher(): string | null {
    return this.getSetting(K_TOKEN) ?? null;
  }
  saveTokenCipher(enc: string | null, actor: string) {
    if (enc) this.putSetting(K_TOKEN, enc);
    else {
      this.delSetting(K_TOKEN);
      this.delSetting(K_BOT);
      this.delSetting(K_OFFSET);
    }
    this.audit(actor, enc ? 'token.set' : 'token.clear', '');
  }
  botUsername(): string | null {
    return this.getSetting(K_BOT) ?? null;
  }
  saveBotUsername(u: string | null) {
    if (u) this.putSetting(K_BOT, u);
    else this.delSetting(K_BOT);
  }
  offset(): number {
    return Number(this.getSetting(K_OFFSET) ?? 0) || 0;
  }
  saveOffset(n: number) {
    this.putSetting(K_OFFSET, String(n));
  }

  // ---------- nhân sự ----------
  /** Nạp đội mặc định một lần (bảng trống và chưa từng nạp). */
  seedIfEmpty(): number {
    if (this.getSetting(K_SEEDED)) return 0;
    const n = (this.db.prepare('SELECT COUNT(*) AS n FROM dops_staff').get() as { n: number }).n;
    if (n === 0) {
      const ins = this.db.prepare('INSERT INTO dops_staff (id, name, title, team, is_manager, sort, link_code, config) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      this.db.transaction(() => {
        for (const s of DOPS_SEED) ins.run(s.id, s.name, s.title, s.team, s.isManager ? 1 : 0, s.sort, newCode(), JSON.stringify(s.config));
      })();
    }
    this.putSetting(K_SEEDED, this.iso());
    return n === 0 ? DOPS_SEED.length : 0;
  }

  listStaff(opts: { activeOnly?: boolean } = {}): StaffFull[] {
    const rows = this.db.prepare(`SELECT * FROM dops_staff ${opts.activeOnly ? 'WHERE active = 1' : ''} ORDER BY sort, name`).all() as StaffRow[];
    return rows.map(toStaff);
  }
  getStaff(id: string): StaffFull | null {
    const r = this.db.prepare('SELECT * FROM dops_staff WHERE id = ?').get(id) as StaffRow | undefined;
    return r ? toStaff(r) : null;
  }
  staffByTelegram(tgUserId: string): StaffFull | null {
    const r = this.db.prepare('SELECT * FROM dops_staff WHERE tg_user_id = ?').get(tgUserId) as StaffRow | undefined;
    return r ? toStaff(r) : null;
  }
  staffByCode(code: string): StaffFull | null {
    const r = this.db.prepare('SELECT * FROM dops_staff WHERE link_code = ? AND tg_user_id IS NULL AND active = 1').get(code.trim().toUpperCase()) as StaffRow | undefined;
    return r ? toStaff(r) : null;
  }
  managers(): StaffFull[] {
    return this.listStaff({ activeOnly: true }).filter((s) => s.isManager);
  }

  createStaff(input: DopsStaffCreate, actor: string): StaffFull {
    if (this.getStaff(input.id)) throw new Error(`Mã người "${input.id}" đã có.`);
    const sort = ((this.db.prepare('SELECT MAX(sort) AS m FROM dops_staff').get() as { m: number | null }).m ?? 0) + 10;
    this.db
      .prepare('INSERT INTO dops_staff (id, name, title, team, is_manager, sort, link_code, config) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(input.id, input.name, input.title, input.team, input.isManager ? 1 : 0, sort, newCode(), JSON.stringify(input.config));
    this.audit(actor, 'staff.create', input.id);
    return this.getStaff(input.id)!;
  }

  patchStaff(id: string, p: DopsStaffPatch, actor: string): StaffFull {
    const cur = this.getStaff(id);
    if (!cur) throw new Error('Không thấy người này.');
    const next = {
      name: p.name ?? cur.name,
      title: p.title ?? cur.title,
      team: p.team ?? cur.team,
      is_manager: (p.isManager ?? cur.isManager) ? 1 : 0,
      active: (p.active ?? cur.active) ? 1 : 0,
      sort: p.sort ?? cur.sort,
      config: JSON.stringify(p.config ?? cur.config),
    };
    this.db
      .prepare("UPDATE dops_staff SET name = ?, title = ?, team = ?, is_manager = ?, active = ?, sort = ?, config = ?, updated_at = datetime('now') WHERE id = ?")
      .run(next.name, next.title, next.team, next.is_manager, next.active, next.sort, next.config, id);
    this.audit(actor, 'staff.update', `${id}: ${Object.keys(p).join(', ')}`);
    return this.getStaff(id)!;
  }

  newLinkCode(id: string, actor: string): StaffFull {
    this.db.prepare("UPDATE dops_staff SET link_code = ?, updated_at = datetime('now') WHERE id = ?").run(newCode(), id);
    this.audit(actor, 'staff.code', id);
    return this.getStaff(id)!;
  }

  link(id: string, tg: { userId: string; chatId: string; username: string | null; name: string }): StaffFull {
    this.db.transaction(() => {
      // Một tài khoản Telegram chỉ gắn một người.
      this.db.prepare('UPDATE dops_staff SET tg_user_id = NULL, tg_chat_id = NULL, tg_username = NULL, tg_name = NULL WHERE tg_user_id = ?').run(tg.userId);
      this.db
        .prepare("UPDATE dops_staff SET tg_user_id = ?, tg_chat_id = ?, tg_username = ?, tg_name = ?, link_code = NULL, updated_at = datetime('now') WHERE id = ?")
        .run(tg.userId, tg.chatId, tg.username, tg.name, id);
    })();
    this.audit(`telegram:${tg.userId}`, 'staff.link', id);
    return this.getStaff(id)!;
  }

  unlink(id: string, actor: string): StaffFull {
    this.db
      .prepare("UPDATE dops_staff SET tg_user_id = NULL, tg_chat_id = NULL, tg_username = NULL, tg_name = NULL, link_code = ?, updated_at = datetime('now') WHERE id = ?")
      .run(newCode(), id);
    this.audit(actor, 'staff.unlink', id);
    return this.getStaff(id)!;
  }

  // ---------- ngày ----------
  private openBlockerCount(staffId: string, date: string): number {
    return (this.db.prepare("SELECT COUNT(*) AS n FROM dops_blockers WHERE staff_id = ? AND date <= ? AND status = 'open'").get(staffId, date) as { n: number }).n;
  }

  getDay(staffId: string, date: string): DopsDay | null {
    const r = this.db.prepare('SELECT * FROM dops_days WHERE staff_id = ? AND date = ?').get(staffId, date) as DayRow | undefined;
    return r ? toDay(r, this.openBlockerCount(staffId, date)) : null;
  }

  daysOn(date: string): Map<string, DopsDay> {
    const rows = this.db.prepare('SELECT * FROM dops_days WHERE date = ?').all(date) as DayRow[];
    const open = new Map(
      (this.db.prepare("SELECT staff_id, COUNT(*) AS n FROM dops_blockers WHERE date <= ? AND status = 'open' GROUP BY staff_id").all(date) as { staff_id: string; n: number }[]).map((r) => [r.staff_id, r.n]),
    );
    return new Map(rows.map((r) => [r.staff_id, toDay(r, open.get(r.staff_id) ?? 0)]));
  }

  daysBetween(from: string, to: string): DopsDay[] {
    const rows = this.db.prepare('SELECT * FROM dops_days WHERE date >= ? AND date <= ? ORDER BY date').all(from, to) as DayRow[];
    return rows.map((r) => toDay(r, 0));
  }

  /** Lần gần nhất trước ngày này người đó có ghi ngày (để lấy việc chuyển sang). */
  previousDay(staffId: string, date: string): DopsDay | null {
    const r = this.db.prepare('SELECT * FROM dops_days WHERE staff_id = ? AND date < ? ORDER BY date DESC LIMIT 1').get(staffId, date) as DayRow | undefined;
    return r ? toDay(r, 0) : null;
  }

  /** Tạo dòng ngày nếu chưa có rồi ghi đè các trường truyền vào. */
  saveDay(staffId: string, date: string, p: Partial<Omit<DopsDay, 'staffId' | 'date' | 'status'>>): DopsDay {
    this.db.prepare('INSERT OR IGNORE INTO dops_days (staff_id, date) VALUES (?, ?)').run(staffId, date);
    const sets: string[] = [];
    const vals: unknown[] = [];
    const set = (col: string, v: unknown) => {
      sets.push(`${col} = ?`);
      vals.push(v);
    };
    if (p.checkinAt !== undefined) set('checkin_at', p.checkinAt);
    if (p.checkoutAt !== undefined) set('checkout_at', p.checkoutAt);
    if (p.lateIn !== undefined) set('late_in', p.lateIn ? 1 : 0);
    if (p.lateOut !== undefined) set('late_out', p.lateOut ? 1 : 0);
    if (p.plan !== undefined) set('plan', JSON.stringify(p.plan));
    if (p.expected !== undefined) set('expected', p.expected);
    if (p.result !== undefined) set('result', p.result);
    if (p.carry !== undefined) set('carry', JSON.stringify(p.carry));
    if (p.metrics !== undefined) set('metrics', JSON.stringify(p.metrics));
    if (p.offReason !== undefined) set('off_reason', p.offReason);
    if (sets.length) {
      sets.push("updated_at = datetime('now')");
      this.db.prepare(`UPDATE dops_days SET ${sets.join(', ')} WHERE staff_id = ? AND date = ?`).run(...vals, staffId, date);
    }
    // Việc chuẩn bị cho lịch (source = prep): tick ở check-in/hôm nay/check-out thì lịch cập nhật theo.
    for (const it of p.plan ?? []) {
      if (it.source !== 'prep' || typeof it.ref !== 'number') continue;
      this.db.prepare('UPDATE dops_event_prep SET done = ?, done_at = ? WHERE id = ? AND done != ?').run(it.done ? 1 : 0, it.done ? this.iso() : null, it.ref, it.done ? 1 : 0);
    }
    return this.getDay(staffId, date)!;
  }

  /** Số liệu các ngày trong tháng (tới hết ngày date) của một người, theo thứ tự ngày. */
  monthMetrics(staffId: string, date: string): { date: string; metrics: Record<string, number> }[] {
    const rows = this.db
      .prepare('SELECT date, metrics FROM dops_days WHERE staff_id = ? AND date >= ? AND date <= ? ORDER BY date')
      .all(staffId, `${date.slice(0, 7)}-01`, date) as { date: string; metrics: string }[];
    return rows.map((r) => ({ date: r.date, metrics: parse<Record<string, number>>(r.metrics, {}) }));
  }

  // ---------- điểm nghẽn ----------
  private blockerSql = `SELECT b.*, s.name AS staff_name, h.name AS helper_name FROM dops_blockers b
    JOIN dops_staff s ON s.id = b.staff_id LEFT JOIN dops_staff h ON h.id = b.helper_id`;

  addBlocker(staffId: string, date: string, text: string, helperId: string | null): DopsBlocker {
    const id = Number(
      this.db.prepare('INSERT INTO dops_blockers (staff_id, date, text, helper_id, created_at) VALUES (?, ?, ?, ?, ?)').run(staffId, date, text, helperId, this.iso()).lastInsertRowid,
    );
    return this.getBlocker(id)!;
  }
  getBlocker(id: number): DopsBlocker | null {
    const r = this.db.prepare(`${this.blockerSql} WHERE b.id = ?`).get(id) as BlockerRow | undefined;
    return r ? toBlocker(r) : null;
  }
  blockerNotified(id: number): { chatId: string; messageId: number }[] {
    const r = this.db.prepare('SELECT notified FROM dops_blockers WHERE id = ?').get(id) as { notified: string } | undefined;
    return parse(r?.notified, []);
  }
  saveBlockerNotified(id: number, list: { chatId: string; messageId: number }[]) {
    this.db.prepare('UPDATE dops_blockers SET notified = ? WHERE id = ?').run(JSON.stringify(list), id);
  }
  listBlockers(opts: { status?: 'open' | 'resolved'; limit?: number } = {}): DopsBlocker[] {
    const where = opts.status ? 'WHERE b.status = ?' : '';
    const args: unknown[] = opts.status ? [opts.status] : [];
    const rows = this.db.prepare(`${this.blockerSql} ${where} ORDER BY b.status = 'open' DESC, b.created_at DESC LIMIT ?`).all(...args, opts.limit ?? 200) as BlockerRow[];
    return rows.map(toBlocker);
  }
  resolveBlocker(id: number, by: string, note: string): DopsBlocker | null {
    const cur = this.getBlocker(id);
    if (!cur) return null;
    if (cur.status === 'resolved') return cur;
    this.db.prepare("UPDATE dops_blockers SET status = 'resolved', resolved_at = ?, resolved_by = ?, resolved_note = ? WHERE id = ?").run(this.iso(), by, note || null, id);
    this.audit(by, 'blocker.resolve', String(id));
    return this.getBlocker(id);
  }

  // ---------- hội thoại ----------
  session<T = Record<string, unknown>>(tgUserId: string): { state: string; data: T } {
    const r = this.db.prepare('SELECT state, data FROM dops_sessions WHERE tg_user_id = ?').get(tgUserId) as { state: string; data: string } | undefined;
    return r ? { state: r.state, data: parse<T>(r.data, {} as T) } : { state: 'idle', data: {} as T };
  }
  setSession(tgUserId: string, state: string, data: unknown = {}) {
    this.db
      .prepare('INSERT INTO dops_sessions (tg_user_id, state, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(tg_user_id) DO UPDATE SET state = excluded.state, data = excluded.data, updated_at = excluded.updated_at')
      .run(tgUserId, state, JSON.stringify(data), this.iso());
  }

  // ---------- chống gửi trùng, nhật ký ----------
  /** true nếu đây là lần đầu đánh dấu khoá này (nghĩa là được phép gửi). */
  markSent(key: string): boolean {
    return this.db.prepare('INSERT OR IGNORE INTO dops_sent (key, at) VALUES (?, ?)').run(key, this.iso()).changes > 0;
  }
  audit(actor: string, action: string, detail: string) {
    this.db.prepare('INSERT INTO dops_audit (at, actor, action, detail) VALUES (?, ?, ?, ?)').run(this.iso(), actor, action, detail.slice(0, 2000));
  }
}

export type { DopsStaffConfig };
