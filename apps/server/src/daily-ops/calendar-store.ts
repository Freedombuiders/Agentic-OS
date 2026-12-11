// Lịch chung của Daily Ops trong SQLite: bản sao cục bộ của Google Calendar (để nhắc, đưa vào check-in, báo cáo)
// và việc chuẩn bị của từng lịch. Không gọi Google, không gửi tin: phần đó ở calendar.ts.
import type Database from 'better-sqlite3';
import { dopsCalSettingsSchema, type DopsCalSettings, type DopsEvent, type DopsEventKind, type DopsPrepItem, type DopsSendLog, DOPS_EVENT_KINDS } from '@aios/shared';

const DAY = 1440;
export const DEFAULT_CAL_SETTINGS: DopsCalSettings = {
  reminders: {
    dao_tao: [5 * DAY, 3 * DAY, 2 * DAY, DAY, 120],
    cong_ty: [5 * DAY, 3 * DAY, 2 * DAY, DAY, 120],
    pheu: [3 * DAY, DAY, 120, 30],
    tu_van: [DAY, 60],
    zoom_thay: [DAY, 60],
    ho_tro: [DAY, 60],
    rieng: [60],
    khac: [DAY, 60],
  },
  dayRemindAt: '08:30',
  groupKinds: ['dao_tao', 'cong_ty', 'pheu'],
  schedulers: ['thaolinh', 'nuong', 'doan'],
  groupChatId: null,
  groupTitle: null,
};

export const KIND_LABEL: Record<DopsEventKind, string> = {
  tu_van: 'Zoom tư vấn khách',
  zoom_thay: 'Buổi của các thầy',
  pheu: 'Zoom phễu, workshop',
  ho_tro: 'Hỗ trợ khách',
  dao_tao: 'Bootcamp, đào tạo',
  cong_ty: 'Sự kiện công ty',
  rieng: 'Lịch riêng',
  khac: 'Khác',
};
export const KIND_ICON: Record<DopsEventKind, string> = {
  tu_van: '🤝', zoom_thay: '🎓', pheu: '📣', ho_tro: '🛠', dao_tao: '🏕', cong_ty: '🏢', rieng: '👤', khac: '📌',
};

const K_CAL = 'dailyOps.calendar';
const K_G_CLIENT = 'dailyOps.google.clientId';
const K_G_SECRET = 'dailyOps.google.clientSecret';
const K_G_REFRESH = 'dailyOps.google.refreshToken';
const K_G_EMAIL = 'dailyOps.google.email';
const K_G_CAL = 'dailyOps.google.calendarId';
const K_G_CALNAME = 'dailyOps.google.calendarName';
const K_G_SYNC = 'dailyOps.google.lastSyncAt';
const K_G_SHARED = 'dailyOps.google.sharedEmails';

interface EventRow {
  id: number;
  google_id: string | null;
  kind: string;
  title: string;
  start_at: string;
  end_at: string;
  all_day: number;
  location: string;
  description: string;
  attendees: string;
  guests: string;
  created_by: string | null;
  source: string;
  status: string;
  html_link: string | null;
  pending: number;
  created_at: string;
}
interface PrepRow {
  id: number;
  event_id: number;
  label: string;
  owner_id: string | null;
  owner_name: string | null;
  done: number;
  done_at: string | null;
}

const parse = <T>(s: string | null | undefined, fb: T): T => {
  if (!s) return fb;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fb;
  }
};
const asKind = (k: string): DopsEventKind => ((DOPS_EVENT_KINDS as readonly string[]).includes(k) ? (k as DopsEventKind) : 'khac');

/** Dữ liệu một lịch khi ghi (không có id, prep). */
export type EventInput = Omit<DopsEvent, 'id' | 'prep' | 'createdAt' | 'pending'>;

export class DopsCalendarStore {
  constructor(private readonly db: Database.Database, private readonly now: () => Date = () => new Date()) {}

  private iso = () => this.now().toISOString();
  private get(k: string): string | undefined {
    return (this.db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as { value: string } | undefined)?.value;
  }
  private put(k: string, v: string | null) {
    if (v === null) this.db.prepare('DELETE FROM settings WHERE key = ?').run(k);
    else this.db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);
  }

  // ---------- cài đặt lịch ----------
  settings(): DopsCalSettings {
    const saved = parse<Partial<DopsCalSettings>>(this.get(K_CAL), {});
    const merged = { ...DEFAULT_CAL_SETTINGS, ...saved, reminders: { ...DEFAULT_CAL_SETTINGS.reminders, ...(saved.reminders ?? {}) } };
    const r = dopsCalSettingsSchema.safeParse(merged);
    return r.success ? r.data : DEFAULT_CAL_SETTINGS;
  }
  saveSettings(s: DopsCalSettings): DopsCalSettings {
    this.put(K_CAL, JSON.stringify(s));
    return this.settings();
  }
  setGroup(chatId: string | null, title: string | null): DopsCalSettings {
    return this.saveSettings({ ...this.settings(), groupChatId: chatId, groupTitle: title });
  }
  remindersFor(kind: DopsEventKind): number[] {
    return this.settings().reminders[kind] ?? DEFAULT_CAL_SETTINGS.reminders[kind] ?? [];
  }

  // ---------- Google (bí mật đã mã hoá do service truyền vào) ----------
  google() {
    return {
      clientId: this.get(K_G_CLIENT) ?? null,
      secretCipher: this.get(K_G_SECRET) ?? null,
      refreshCipher: this.get(K_G_REFRESH) ?? null,
      email: this.get(K_G_EMAIL) ?? null,
      calendarId: this.get(K_G_CAL) ?? null,
      calendarName: this.get(K_G_CALNAME) ?? null,
      lastSyncAt: this.get(K_G_SYNC) ?? null,
      sharedEmails: parse<string[]>(this.get(K_G_SHARED), []),
    };
  }
  saveGoogleClient(clientId: string, secretCipher: string) {
    this.put(K_G_CLIENT, clientId);
    this.put(K_G_SECRET, secretCipher);
  }
  saveGoogleAccount(p: { refreshCipher: string; email: string | null }) {
    this.put(K_G_REFRESH, p.refreshCipher);
    this.put(K_G_EMAIL, p.email);
  }
  saveGoogleCalendar(id: string | null, name: string | null) {
    this.put(K_G_CAL, id);
    this.put(K_G_CALNAME, name);
    this.put(K_G_SYNC, null);
    this.put(K_G_SHARED, null);
  }
  saveLastSync(iso: string | null) {
    this.put(K_G_SYNC, iso);
  }
  saveShared(emails: string[]) {
    this.put(K_G_SHARED, JSON.stringify([...new Set(emails)]));
  }
  /** Ngắt Google: xoá token và lịch đang gắn; mọi lịch cục bộ thành "chưa đẩy" để khi nối lại sẽ đẩy lên lịch mới. */
  clearGoogle(keepClient: boolean) {
    for (const k of [K_G_REFRESH, K_G_EMAIL, K_G_CAL, K_G_CALNAME, K_G_SYNC, K_G_SHARED]) this.put(k, null);
    if (!keepClient) {
      this.put(K_G_CLIENT, null);
      this.put(K_G_SECRET, null);
    }
    this.resetGoogleLinks();
  }
  /** Bỏ liên kết với sự kiện trên Google (đổi lịch, đổi tài khoản): lịch còn hiệu lực thành "chưa đẩy". */
  resetGoogleLinks() {
    this.db.prepare("UPDATE dops_events SET google_id = NULL, html_link = NULL, pending = 1 WHERE status = 'confirmed'").run();
    this.db.prepare("DELETE FROM dops_events WHERE status = 'cancelled' AND google_id IS NULL").run();
  }

  // ---------- lịch ----------
  private prepSql = `SELECT p.*, s.name AS owner_name FROM dops_event_prep p LEFT JOIN dops_staff s ON s.id = p.owner_id`;

  private toEvent = (r: EventRow, prep: DopsPrepItem[]): DopsEvent => ({
    id: r.id,
    googleId: r.google_id,
    kind: asKind(r.kind),
    title: r.title,
    start: r.start_at,
    end: r.end_at,
    allDay: !!r.all_day,
    location: r.location,
    description: r.description,
    attendees: parse<string[]>(r.attendees, []),
    guests: parse<string[]>(r.guests, []),
    createdBy: r.created_by,
    source: r.source === 'web' || r.source === 'google' ? r.source : 'telegram',
    status: r.status === 'cancelled' ? 'cancelled' : 'confirmed',
    htmlLink: r.html_link,
    pending: !!r.pending,
    createdAt: r.created_at,
    prep,
  });

  private withPrep(rows: EventRow[]): DopsEvent[] {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const preps = this.db.prepare(`${this.prepSql} WHERE p.event_id IN (${ids.map(() => '?').join(',')}) ORDER BY p.sort, p.id`).all(...ids) as PrepRow[];
    const by = new Map<number, DopsPrepItem[]>();
    for (const p of preps) by.set(p.event_id, [...(by.get(p.event_id) ?? []), toPrep(p)]);
    return rows.map((r) => this.toEvent(r, by.get(r.id) ?? []));
  }

  getEvent(id: number): DopsEvent | null {
    const r = this.db.prepare('SELECT * FROM dops_events WHERE id = ?').get(id) as EventRow | undefined;
    return r ? this.withPrep([r])[0]! : null;
  }
  byGoogleId(gid: string): DopsEvent | null {
    const r = this.db.prepare('SELECT * FROM dops_events WHERE google_id = ?').get(gid) as EventRow | undefined;
    return r ? this.withPrep([r])[0]! : null;
  }

  /** Lịch đang hiệu lực giao với khoảng [fromIso, toIso). */
  between(fromIso: string, toIso: string, opts: { includeCancelled?: boolean } = {}): DopsEvent[] {
    const rows = this.db
      .prepare(`SELECT * FROM dops_events WHERE end_at > ? AND start_at < ? ${opts.includeCancelled ? '' : "AND status = 'confirmed'"} ORDER BY start_at, id`)
      .all(fromIso, toIso) as EventRow[];
    return this.withPrep(rows);
  }

  /** Lịch cần đẩy lên Google. quiet = chỉ đổi phần chuẩn bị: đẩy mà không gửi thư cập nhật cho khách mời. */
  pendingPush(): { event: DopsEvent; quiet: boolean }[] {
    const rows = this.db.prepare('SELECT * FROM dops_events WHERE pending >= 1 ORDER BY id LIMIT 50').all() as EventRow[];
    const quiet = new Map(rows.map((r) => [r.id, r.pending === 2]));
    return this.withPrep(rows).map((event) => ({ event, quiet: quiet.get(event.id) ?? false }));
  }

  /** Đánh dấu đẩy lại lên Google không gửi thư (không hạ mức nếu đang chờ đẩy có gửi thư). */
  markQuietPush(id: number) {
    this.db.prepare('UPDATE dops_events SET pending = CASE WHEN pending = 1 THEN 1 ELSE 2 END WHERE id = ?').run(id);
  }

  /** Đánh dấu đẩy lại lên Google có gửi thư cập nhật cho khách mời (nút Nhắc lại). */
  markLoudPush(id: number) {
    this.db.prepare('UPDATE dops_events SET pending = 1 WHERE id = ?').run(id);
  }

  // ---------- nhật ký tin Telegram ----------
  logSend(l: Omit<DopsSendLog, 'id' | 'at'>) {
    this.db
      .prepare('INSERT INTO dops_event_log (event_id, what, label, staff_id, target, ok, error, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(l.eventId, l.what, l.label, l.staffId, l.target.slice(0, 120), l.ok ? 1 : 0, l.error?.slice(0, 300) ?? null, this.iso());
  }

  sendLog(eventId: number, limit = 200): DopsSendLog[] {
    const rows = this.db.prepare('SELECT * FROM dops_event_log WHERE event_id = ? ORDER BY id DESC LIMIT ?').all(eventId, limit) as {
      id: number; event_id: number; what: DopsSendLog['what']; label: string; staff_id: string | null; target: string; ok: number; error: string | null; at: string;
    }[];
    return rows.map((r) => ({ id: r.id, eventId: r.event_id, what: r.what, label: r.label, staffId: r.staff_id, target: r.target, ok: !!r.ok, error: r.error, at: r.at }));
  }

  /** Lần gửi gần nhất cho từng người của các lịch: eventId → staffId → {đã từng nhận, lần cuối lỗi gì}. */
  sendState(eventIds: number[]): Map<number, Map<string, { reached: boolean; lastError: string | null; lastAt: string }>> {
    const out = new Map<number, Map<string, { reached: boolean; lastError: string | null; lastAt: string }>>();
    if (!eventIds.length) return out;
    const rows = this.db
      .prepare(`SELECT event_id, staff_id, ok, error, at FROM dops_event_log WHERE staff_id IS NOT NULL AND event_id IN (${eventIds.map(() => '?').join(',')}) ORDER BY id`)
      .all(...eventIds) as { event_id: number; staff_id: string; ok: number; error: string | null; at: string }[];
    for (const r of rows) {
      const m = out.get(r.event_id) ?? new Map();
      const cur = m.get(r.staff_id);
      m.set(r.staff_id, { reached: (cur?.reached ?? false) || !!r.ok, lastError: r.ok ? null : r.error ?? 'lỗi', lastAt: r.at });
      out.set(r.event_id, m);
    }
    return out;
  }

  /** Lịch tạo mới ở AIOS (Telegram, web): pending = 1, vòng đồng bộ đẩy lên Google. */
  createEvent(e: EventInput, prep: { label: string; ownerId: string | null }[] = []): DopsEvent {
    const at = this.iso();
    const id = this.db.transaction(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO dops_events (google_id, kind, title, start_at, end_at, all_day, location, description, attendees, guests, created_by, source, status, html_link, pending, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(e.googleId, e.kind, e.title, e.start, e.end, e.allDay ? 1 : 0, e.location, e.description, JSON.stringify(e.attendees), JSON.stringify(e.guests), e.createdBy, e.source, e.status, e.htmlLink, e.googleId ? 0 : 1, at, at).lastInsertRowid,
      );
      prep.forEach((p, i) => this.db.prepare('INSERT INTO dops_event_prep (event_id, label, owner_id, sort) VALUES (?, ?, ?, ?)').run(id, p.label, p.ownerId, i));
      return id;
    })();
    return this.getEvent(id)!;
  }

  /** Sửa lịch ở AIOS: đánh dấu pending để đẩy lên Google. */
  patchEvent(id: number, p: Partial<Pick<DopsEvent, 'kind' | 'title' | 'start' | 'end' | 'allDay' | 'location' | 'description' | 'attendees' | 'guests' | 'status'>>): DopsEvent | null {
    const cur = this.getEvent(id);
    if (!cur) return null;
    const n = { ...cur, ...p };
    this.db
      .prepare('UPDATE dops_events SET kind = ?, title = ?, start_at = ?, end_at = ?, all_day = ?, location = ?, description = ?, attendees = ?, guests = ?, status = ?, pending = 1, updated_at = ? WHERE id = ?')
      .run(n.kind, n.title, n.start, n.end, n.allDay ? 1 : 0, n.location, n.description, JSON.stringify(n.attendees), JSON.stringify(n.guests), n.status, this.iso(), id);
    return this.getEvent(id);
  }

  /** Đã đẩy lên Google xong. */
  markPushed(id: number, googleId: string | null, htmlLink: string | null) {
    this.db.prepare('UPDATE dops_events SET google_id = ?, html_link = COALESCE(?, html_link), pending = 0 WHERE id = ?').run(googleId, htmlLink, id);
  }
  /** Lịch đã huỷ và đã xoá trên Google: bỏ hẳn khỏi hàng đợi. */
  markCancelledPushed(id: number) {
    this.db.prepare('UPDATE dops_events SET pending = 0 WHERE id = ?').run(id);
  }

  /** Nhận thay đổi từ Google. Lịch đang có sửa đổi chưa đẩy (pending) thì giữ bản AIOS. Trả về lịch sau khi ghi và có phải lịch mới. */
  upsertFromGoogle(gid: string, e: Omit<EventInput, 'googleId' | 'createdBy' | 'source'> & { createdBy?: string | null }): { event: DopsEvent; created: boolean } | null {
    const cur = this.byGoogleId(gid);
    const at = this.iso();
    if (cur) {
      if (cur.pending) return { event: cur, created: false };
      this.db
        .prepare('UPDATE dops_events SET kind = ?, title = ?, start_at = ?, end_at = ?, all_day = ?, location = ?, description = ?, attendees = ?, guests = ?, status = ?, html_link = ?, updated_at = ? WHERE id = ?')
        .run(e.kind, e.title, e.start, e.end, e.allDay ? 1 : 0, e.location, e.description, JSON.stringify(e.attendees), JSON.stringify(e.guests), e.status, e.htmlLink, at, cur.id);
      return { event: this.getEvent(cur.id)!, created: false };
    }
    if (e.status === 'cancelled') return null;
    const id = Number(
      this.db
        .prepare(
          `INSERT INTO dops_events (google_id, kind, title, start_at, end_at, all_day, location, description, attendees, guests, created_by, source, status, html_link, pending, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'google', ?, ?, 0, ?, ?)`,
        )
        .run(gid, e.kind, e.title, e.start, e.end, e.allDay ? 1 : 0, e.location, e.description, JSON.stringify(e.attendees), JSON.stringify(e.guests), e.createdBy ?? null, e.status, e.htmlLink, at, at).lastInsertRowid,
    );
    return { event: this.getEvent(id)!, created: true };
  }

  // ---------- việc chuẩn bị ----------
  addPrep(eventId: number, label: string, ownerId: string | null): DopsPrepItem {
    const sort = ((this.db.prepare('SELECT MAX(sort) AS m FROM dops_event_prep WHERE event_id = ?').get(eventId) as { m: number | null }).m ?? -1) + 1;
    const id = Number(this.db.prepare('INSERT INTO dops_event_prep (event_id, label, owner_id, sort) VALUES (?, ?, ?, ?)').run(eventId, label, ownerId, sort).lastInsertRowid);
    return this.getPrep(id)!;
  }
  getPrep(id: number): DopsPrepItem | null {
    const r = this.db.prepare(`${this.prepSql} WHERE p.id = ?`).get(id) as PrepRow | undefined;
    return r ? toPrep(r) : null;
  }
  setPrepDone(id: number, done: boolean): DopsPrepItem | null {
    this.db.prepare('UPDATE dops_event_prep SET done = ?, done_at = ? WHERE id = ?').run(done ? 1 : 0, done ? this.iso() : null, id);
    return this.getPrep(id);
  }
  deletePrep(id: number) {
    this.db.prepare('DELETE FROM dops_event_prep WHERE id = ?').run(id);
  }
  /** Việc chuẩn bị chưa xong của một người, cho các lịch bắt đầu trong khoảng [fromIso, toIso). */
  openPrepFor(staffId: string, fromIso: string, toIso: string): { prep: DopsPrepItem; event: DopsEvent }[] {
    const evs = this.between(fromIso, toIso);
    const out: { prep: DopsPrepItem; event: DopsEvent }[] = [];
    for (const e of evs) for (const p of e.prep) if (p.ownerId === staffId && !p.done) out.push({ prep: p, event: e });
    return out;
  }
}

const toPrep = (p: PrepRow): DopsPrepItem => ({ id: p.id, eventId: p.event_id, label: p.label, ownerId: p.owner_id, ownerName: p.owner_name, done: !!p.done, doneAt: p.done_at });
