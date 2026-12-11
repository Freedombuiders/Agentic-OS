// Lịch chung Daily Ops: Google Calendar làm gốc, Telegram để nhập lịch và nhắc.
// - Lịch tạo ở Telegram/web ghi cục bộ trước (pending), vòng đồng bộ đẩy lên Google và mời người tham gia qua email.
// - Vòng đồng bộ đọc lại thay đổi trên Google (ai sửa thẳng trên Calendar vẫn được nhắc đúng).
// - Nhắc theo mốc từng loại lịch (còn 5/3/2/1 ngày, còn 2 giờ…) cho người tham gia, người phụ trách chuẩn bị và nhóm chung.
import crypto from 'node:crypto';
import type { DopsDelivery, DopsEvent, DopsEventCreate, DopsEventKind, DopsGoogleStatus, DopsResendResult, DopsSendLog } from '@aios/shared';
import type { Cipher } from '../crypto.js';
import { classifyKind } from './calendar-parse.js';
import { DopsCalendarStore, KIND_ICON, KIND_LABEL, type EventInput } from './calendar-store.js';
import { authUrl, emailFromIdToken, exchangeCode, GoogleCalendar, GoogleError, type GEvent } from './google.js';
import { esc } from './report.js';
import type { DopsStore, StaffFull } from './store.js';
import { TelegramError, type ReplyMarkup, type TgSender } from './telegram.js';
import { addDays, daysBetween, localNow, localToIso, toMinutes, viDate } from './time.js';

const COLOR: Record<DopsEventKind, string> = { tu_van: '9', zoom_thay: '3', pheu: '6', ho_tro: '7', dao_tao: '10', cong_ty: '11', rieng: '8', khac: '5' };
const PREP_MARK = '──── Chuẩn bị (Daily Ops) ────';
const DAY = 1440;
const SYNC_EVERY_MS = 3 * 60_000;

export interface CalendarDeps {
  cipher: () => Cipher;
  now: () => Date;
  sender: () => TgSender | null;
  log: (m: string) => void;
  fetchFn?: typeof fetch;
}

/** "Thứ Năm 15/12 · 14:00–15:00" hoặc "Thứ Năm 26/02 → Thứ Bảy 28/02 (cả ngày)". */
export function eventWhen(e: Pick<DopsEvent, 'start' | 'end' | 'allDay'>, tz: string): string {
  const s = localNow(new Date(e.start), tz);
  if (e.allDay) {
    const last = addDays(localNow(new Date(e.end), tz).date, -1);
    return last > s.date ? `${viDate(s.date)} → ${viDate(last)} (cả ngày)` : `${viDate(s.date)} (cả ngày)`;
  }
  const en = localNow(new Date(e.end), tz);
  return `${viDate(s.date)} · ${s.hhmm}${en.date === s.date ? `–${en.hhmm}` : ` → ${viDate(en.date)} ${en.hhmm}`}`;
}

/** Lỗi Telegram đổi sang lời dễ hiểu cho quản lý. */
export function tgErrorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/blocked by the user/i.test(m)) return 'đã chặn bot';
  if (/user is deactivated/i.test(m)) return 'tài khoản Telegram đã xoá';
  if (/chat not found/i.test(m)) return 'chưa mở chat với bot';
  if (e instanceof TelegramError && e.code === 429) return 'Telegram báo gửi quá nhanh';
  return m.slice(0, 120) || 'lỗi không rõ';
}

/** Mô tả thời gian còn lại: "còn 3 ngày", "còn 2 giờ", "còn 30 phút". */
function leftText(offsetMin: number): string {
  if (offsetMin === 0) return 'hôm nay';
  if (offsetMin % DAY === 0) return offsetMin === DAY ? 'ngày mai' : `còn ${offsetMin / DAY} ngày`;
  if (offsetMin % 60 === 0) return `còn ${offsetMin / 60} giờ`;
  return `còn ${offsetMin} phút`;
}

export class CalendarService {
  readonly cal: DopsCalendarStore;
  private gc: GoogleCalendar | null = null;
  private gcKey = '';
  private lastError: string | null = null;
  private syncing: Promise<{ pushed: number; pulled: number }> | null = null;
  private lastSyncRun = 0;
  private wantSync = false;
  private pendingAuth = new Map<string, { redirectUri: string; exp: number }>();

  constructor(private readonly store: DopsStore, db: ConstructorParameters<typeof DopsCalendarStore>[0], private readonly deps: CalendarDeps) {
    this.cal = new DopsCalendarStore(db, deps.now);
  }

  private tz = () => this.store.settings().tz;
  private fetchFn = () => this.deps.fetchFn ?? fetch;

  // ======================= Google: kết nối =======================
  status(): DopsGoogleStatus {
    const g = this.cal.google();
    return {
      configured: !!(g.clientId && g.secretCipher),
      clientId: g.clientId,
      connected: !!g.refreshCipher,
      email: g.email,
      calendarId: g.calendarId,
      calendarName: g.calendarName,
      lastSyncAt: g.lastSyncAt,
      lastError: this.lastError,
      sharedEmails: g.sharedEmails,
    };
  }

  saveClient(clientId: string, clientSecret: string) {
    const g = this.cal.google();
    // Đổi client thì token cũ không còn dùng được.
    if (g.clientId && g.clientId !== clientId) this.cal.clearGoogle(true);
    this.cal.saveGoogleClient(clientId, this.deps.cipher().encrypt(clientSecret));
    this.gc = null;
    return this.status();
  }

  /** Trả link đăng nhập Google. redirectUri phải trùng một "Authorized redirect URI" của OAuth client. */
  beginAuth(origin: string): { url: string; redirectUri: string } {
    const g = this.cal.google();
    if (!g.clientId || !g.secretCipher) throw new Error('Chưa nhập Client ID và Client secret của Google.');
    const redirectUri = `${origin.replace(/\/+$/, '')}/api/daily-ops/google/callback`;
    const state = crypto.randomBytes(16).toString('hex');
    const nowMs = this.deps.now().getTime();
    for (const [k, v] of this.pendingAuth) if (v.exp < nowMs) this.pendingAuth.delete(k);
    this.pendingAuth.set(state, { redirectUri, exp: nowMs + 15 * 60_000 });
    return { url: authUrl(g.clientId, redirectUri, state), redirectUri };
  }

  async finishAuth(state: string, code: string): Promise<void> {
    const p = this.pendingAuth.get(state);
    this.pendingAuth.delete(state);
    if (!p || p.exp < this.deps.now().getTime()) throw new Error('Phiên đăng nhập đã hết hạn. Bấm Kết nối Google lại.');
    const g = this.cal.google();
    if (!g.clientId || !g.secretCipher) throw new Error('Chưa có Client ID.');
    const secret = this.deps.cipher().decrypt(g.secretCipher);
    const tok = await exchangeCode({ clientId: g.clientId, clientSecret: secret, code, redirectUri: p.redirectUri }, this.fetchFn());
    if (!tok.refresh_token) throw new Error('Google không trả refresh token. Vào myaccount.google.com/permissions gỡ quyền của ứng dụng rồi kết nối lại.');
    const email = emailFromIdToken(tok.id_token);
    if (g.email && email && g.email !== email) this.cal.clearGoogle(true); // đổi tài khoản: tạo lịch mới trên tài khoản mới
    this.cal.saveGoogleAccount({ refreshCipher: this.deps.cipher().encrypt(tok.refresh_token), email });
    this.gc = null;
    this.lastError = null;
    await this.ensureCalendar();
    this.wantSync = true;
    void this.sync().catch(() => {});
  }

  disconnect() {
    this.cal.clearGoogle(true);
    this.gc = null;
    this.lastError = null;
    return this.status();
  }

  private client(): GoogleCalendar | null {
    const g = this.cal.google();
    if (!g.clientId || !g.secretCipher || !g.refreshCipher) return null;
    const key = `${g.clientId}|${g.refreshCipher}`;
    if (this.gc && this.gcKey === key) return this.gc;
    try {
      const c = this.deps.cipher();
      this.gc = new GoogleCalendar({ clientId: g.clientId, clientSecret: c.decrypt(g.secretCipher), refreshToken: c.decrypt(g.refreshCipher) }, this.fetchFn());
      this.gcKey = key;
      return this.gc;
    } catch {
      this.lastError = 'Không giải mã được khoá Google (AIOS_ENCRYPTION_KEY đã đổi?). Kết nối Google lại.';
      return null;
    }
  }

  /** Lịch chung riêng cho đội trên tài khoản Google đã nối (tạo một lần). */
  private async ensureCalendar(): Promise<string | null> {
    const c = this.client();
    if (!c) return null;
    const g = this.cal.google();
    if (g.calendarId) {
      try {
        await c.getCalendar(g.calendarId);
        return g.calendarId;
      } catch (e) {
        if (!(e instanceof GoogleError && e.status === 404)) throw e;
      }
    }
    const created = await c.createCalendar('Freedom – Lịch chung', this.tz());
    // Lịch mới: mọi lịch cục bộ còn hiệu lực sẽ được đẩy lên lại.
    this.cal.resetGoogleLinks();
    this.cal.saveGoogleCalendar(created.id, created.summary);
    return created.id;
  }

  /** Chia sẻ quyền xem lịch chung cho mọi người có email (một lần mỗi email). Người tạo lịch chung được quyền sửa. */
  async shareWithTeam(): Promise<{ added: string[]; failed: string[] }> {
    const c = this.client();
    const calId = await this.ensureCalendar();
    if (!c || !calId) throw new Error('Chưa kết nối Google.');
    const g = this.cal.google();
    const done = new Set(g.sharedEmails);
    const cs = this.cal.settings();
    const added: string[] = [];
    const failed: string[] = [];
    for (const s of this.store.listStaff({ activeOnly: true })) {
      const email = s.config.email;
      if (!email || done.has(email) || email === g.email) continue;
      try {
        await c.shareWith(calId, email, s.isManager || cs.schedulers.includes(s.id) ? 'writer' : 'reader');
        done.add(email);
        added.push(email);
      } catch {
        failed.push(email);
      }
    }
    this.cal.saveShared([...done]);
    return { added, failed };
  }

  // ======================= tạo, sửa, huỷ =======================
  canSchedule(s: StaffFull | null): boolean {
    return !s || s.isManager || this.cal.settings().schedulers.includes(s.id);
  }

  /** Đổi dữ liệu form/bot sang mốc giờ. */
  timesOf(input: { date: string; endDate?: string | null; allDay: boolean; startMin: number | null; endMin: number | null }): { start: string; end: string; allDay: boolean } {
    const tz = this.tz();
    if (input.allDay || input.startMin === null) {
      const last = input.endDate && input.endDate >= input.date ? input.endDate : input.date;
      return { start: localToIso(input.date, 0, tz), end: localToIso(addDays(last, 1), 0, tz), allDay: true };
    }
    const start = localToIso(input.date, input.startMin, tz);
    const end = input.endMin !== null && input.endMin > input.startMin ? localToIso(input.date, input.endMin, tz) : new Date(Date.parse(start) + 60 * 60_000).toISOString();
    return { start, end, allDay: false };
  }

  async create(e: EventInput, prep: { label: string; ownerId: string | null }[], actor: StaffFull | null): Promise<DopsEvent> {
    const ev = this.cal.createEvent(e, prep);
    this.store.audit(actor?.name ?? 'Quản trị', 'event.create', `${ev.id}: ${ev.title}`);
    await this.notify(ev, 'new', actor);
    this.wantSync = true;
    void this.sync().catch(() => {});
    return ev;
  }

  async createFromForm(f: DopsEventCreate, actorName: string): Promise<DopsEvent> {
    const t = this.timesOf({ date: f.date, endDate: f.endDate, allDay: f.allDay, startMin: f.startTime ? toMinutes(f.startTime) : null, endMin: f.endTime ? toMinutes(f.endTime) : null });
    const ev = await this.create(
      { googleId: null, kind: f.kind, title: f.title, ...t, location: f.location, description: f.description, attendees: f.attendees, guests: f.guests, createdBy: null, source: 'web', status: 'confirmed', htmlLink: null },
      f.prep,
      null,
    );
    this.store.audit(actorName, 'event.create.web', String(ev.id));
    return ev;
  }

  async cancel(id: number, actor: StaffFull | null, actorName: string): Promise<DopsEvent | null> {
    const cur = this.cal.getEvent(id);
    if (!cur || cur.status === 'cancelled') return cur;
    const ev = this.cal.patchEvent(id, { status: 'cancelled' });
    this.store.audit(actorName, 'event.cancel', `${id}: ${cur.title}`);
    if (ev && Date.parse(ev.end) > this.deps.now().getTime()) await this.notify(ev, 'cancelled', actor);
    this.wantSync = true;
    void this.sync().catch(() => {});
    return ev;
  }

  addPrep(eventId: number, label: string, ownerId: string | null) {
    const p = this.cal.addPrep(eventId, label, ownerId);
    this.touch(eventId);
    return p;
  }
  setPrepDone(prepId: number, done: boolean) {
    const p = this.cal.setPrepDone(prepId, done);
    if (p) this.touch(p.eventId);
    return p;
  }
  /** Việc chuẩn bị đổi: cập nhật phần mô tả trên Google ở lần đồng bộ sau. */
  touch(eventId: number) {
    const e = this.cal.getEvent(eventId);
    if (e && e.googleId) this.cal.markQuietPush(eventId);
    this.wantSync = true;
  }

  // ======================= đồng bộ =======================
  private staffEmails(): Map<string, StaffFull> {
    const m = new Map<string, StaffFull>();
    for (const s of this.store.listStaff()) if (s.config.email) m.set(s.config.email.toLowerCase(), s);
    return m;
  }

  private toGoogle(e: DopsEvent): Partial<GEvent> {
    const tz = this.tz();
    const staff = new Map(this.store.listStaff().map((s) => [s.id, s]));
    const owner = this.cal.google().email?.toLowerCase();
    const emails = new Set<string>();
    // Người không gửi được lời mời Google (chưa có email, hoặc chính là tài khoản chủ lịch) giữ trong extendedProperties,
    // để lần đọc về sau không làm rơi họ khỏi danh sách tham gia.
    const local: string[] = [];
    for (const id of e.attendees) {
      const em = staff.get(id)?.config.email;
      if (em && em !== owner) emails.add(em);
      else local.push(id);
    }
    for (const g of e.guests) if (g !== owner) emails.add(g);
    const time = (iso: string) => (e.allDay ? { date: localNow(new Date(iso), tz).date } : { dateTime: iso, timeZone: tz });
    const noEmail = e.attendees.map((id) => staff.get(id)).filter((s) => s && !s.config.email).map((s) => s!.name);
    const lines = [e.description];
    if (noEmail.length) lines.push(`Người tham gia (chưa có email): ${noEmail.join(', ')}`);
    if (e.prep.length) lines.push(PREP_MARK, ...e.prep.map((p) => `${p.done ? '☑' : '☐'} ${p.label}${p.ownerName ? ` (${p.ownerName})` : ''}`));
    return {
      summary: e.title,
      description: lines.filter(Boolean).join('\n'),
      location: e.location || undefined,
      start: time(e.start),
      end: time(e.end),
      attendees: [...emails].map((email) => ({ email })),
      colorId: COLOR[e.kind],
      extendedProperties: { private: { dopsKind: e.kind, dopsId: String(e.id), dopsLocal: local.join(',') } },
    };
  }

  private fromGoogle(g: GEvent, byEmail: Map<string, StaffFull>): (Omit<EventInput, 'googleId' | 'createdBy' | 'source'> & { createdBy: string | null }) | null {
    const tz = this.tz();
    if (!g.start || !g.end) return g.status === 'cancelled' ? { kind: 'khac', title: '', start: '', end: '', allDay: false, location: '', description: '', attendees: [], guests: [], status: 'cancelled', htmlLink: null, createdBy: null } : null;
    const allDay = !!g.start.date;
    const start = allDay ? localToIso(g.start.date!, 0, tz) : new Date(g.start.dateTime!).toISOString();
    const end = allDay ? localToIso(g.end.date!, 0, tz) : new Date(g.end.dateTime!).toISOString();
    const owner = this.cal.google().email?.toLowerCase();
    const calId = this.cal.google().calendarId?.toLowerCase();
    const attendees: string[] = [];
    const guests: string[] = [];
    for (const a of g.attendees ?? []) {
      const em = a.email.toLowerCase();
      if (em === owner || em === calId) continue;
      const s = byEmail.get(em);
      if (s) attendees.push(s.id);
      else guests.push(em);
    }
    for (const id of (g.extendedProperties?.private?.dopsLocal ?? '').split(',')) {
      if (id && !attendees.includes(id) && this.store.getStaff(id)) attendees.push(id);
    }
    const desc = (g.description ?? '').split(PREP_MARK)[0]!.replace(/\nNgười tham gia \(chưa có email\):.*$/m, '').trim();
    const k = g.extendedProperties?.private?.dopsKind as DopsEventKind | undefined;
    const title = g.summary?.trim() || '(không tiêu đề)';
    const creator = byEmail.get((g.creator?.email ?? '').toLowerCase());
    return {
      kind: k && k in KIND_LABEL ? k : classifyKind(title),
      title,
      start,
      end,
      allDay,
      location: g.location ?? g.hangoutLink ?? '',
      description: desc,
      attendees,
      guests,
      status: g.status === 'cancelled' ? 'cancelled' : 'confirmed',
      htmlLink: g.htmlLink ?? null,
      createdBy: creator?.id ?? null,
    };
  }

  /** Đẩy thay đổi cục bộ lên Google rồi đọc thay đổi từ Google. Gọi chồng thì chờ lượt đang chạy xong rồi chạy thêm một lượt. */
  async sync(): Promise<{ pushed: number; pulled: number }> {
    if (this.syncing) await this.syncing.catch(() => null);
    if (this.syncing) return this.syncing;
    const run = this.syncOnce();
    this.syncing = run;
    try {
      return await run;
    } finally {
      if (this.syncing === run) this.syncing = null;
    }
  }

  private async syncOnce(): Promise<{ pushed: number; pulled: number }> {
    const c = this.client();
    if (!c) return { pushed: 0, pulled: 0 };
    this.wantSync = false;
    this.lastSyncRun = this.deps.now().getTime();
    let pushed = 0;
    let pulled = 0;
    try {
      const calId = await this.ensureCalendar();
      if (!calId) return { pushed, pulled };
      for (const { event: e, quiet } of this.cal.pendingPush()) {
        try {
          if (e.status === 'cancelled') {
            if (e.googleId) await c.deleteEvent(calId, e.googleId).catch((err) => {
              if (!(err instanceof GoogleError && (err.status === 404 || err.status === 410))) throw err;
            });
            this.cal.markCancelledPushed(e.id);
          } else if (e.googleId) {
            const r = await c.patchEvent(calId, e.googleId, this.toGoogle(e), quiet ? 'none' : 'all').catch(async (err) => {
              if (err instanceof GoogleError && (err.status === 404 || err.status === 410)) return c.insertEvent(calId, this.toGoogle(e));
              throw err;
            });
            this.cal.markPushed(e.id, r.id, r.htmlLink ?? null);
          } else {
            const r = await c.insertEvent(calId, this.toGoogle(e));
            this.cal.markPushed(e.id, r.id, r.htmlLink ?? null);
          }
          pushed++;
        } catch (err) {
          if (err instanceof GoogleError && err.status >= 400 && err.status < 500 && err.status !== 401 && err.status !== 403 && err.status !== 429) {
            // Google từ chối dữ liệu lịch này (vd. email khách sai): ghi lỗi, bỏ khỏi hàng đợi để không chặn lịch khác.
            this.deps.log(`daily-ops: Google từ chối lịch ${e.id}: ${err.message}`);
            this.cal.markPushed(e.id, e.googleId, null);
            this.lastError = `Lịch "${e.title}": ${err.message}`;
            continue;
          }
          throw err;
        }
      }

      const startedAt = this.deps.now();
      const g = this.cal.google();
      const last = g.lastSyncAt ? Date.parse(g.lastSyncAt) : 0;
      const first = !last;
      const nowMs = startedAt.getTime();
      const updatedMin = last && nowMs - last < 20 * 86_400_000 ? new Date(last - 2 * 60_000).toISOString() : undefined;
      const items = await c.listEvents(calId, { timeMin: new Date(nowMs - 2 * 86_400_000).toISOString(), timeMax: new Date(nowMs + 200 * 86_400_000).toISOString(), updatedMin });
      const byEmail = this.staffEmails();
      for (const gi of items) {
        const before = this.cal.byGoogleId(gi.id);
        const data = this.fromGoogle(gi, byEmail);
        if (!data) continue;
        if (data.status === 'cancelled' && !before) continue;
        if (data.status === 'cancelled' && before) {
          if (before.status === 'cancelled' || before.pending) continue;
          const r = this.cal.upsertFromGoogle(gi.id, { ...before, status: 'cancelled' });
          pulled++;
          if (r && Date.parse(before.end) > nowMs) await this.notify(r.event, 'cancelled', null);
          continue;
        }
        const r = this.cal.upsertFromGoogle(gi.id, data);
        if (!r) continue;
        pulled++;
        if (first || Date.parse(r.event.start) < nowMs) continue;
        if (r.created) await this.notify(r.event, 'new', null);
        else if (before && !before.pending && (before.start !== r.event.start || before.end !== r.event.end)) await this.notify(r.event, 'moved', null);
      }
      this.cal.saveLastSync(startedAt.toISOString());
      if (this.lastError && !this.lastError.startsWith('Lịch "')) this.lastError = null;
      return { pushed, pulled };
    } catch (e) {
      this.lastError = e instanceof GoogleError ? `Google: ${e.message}` : `Không đồng bộ được Google Calendar: ${(e as Error).message}`;
      throw e;
    }
  }

  // ======================= tin nhắn =======================
  /** Người cần báo của một lịch: người tham gia, người chuẩn bị, người tạo (đang làm việc). */
  private targets(e: DopsEvent): StaffFull[] {
    const ids = new Set([...e.attendees, ...e.prep.map((p) => p.ownerId).filter((x): x is string => !!x), ...(e.createdBy ? [e.createdBy] : [])]);
    return this.store.listStaff({ activeOnly: true }).filter((s) => ids.has(s.id));
  }

  private recipients(e: DopsEvent, exceptId: string | null): StaffFull[] {
    return this.targets(e).filter((s) => s.id !== exceptId && s.tgChatId);
  }

  card(e: DopsEvent, head?: string): string {
    const tz = this.tz();
    const staff = new Map(this.store.listStaff().map((s) => [s.id, s.name]));
    const lines = [
      head ?? '',
      `${KIND_ICON[e.kind]} <b>${esc(e.title)}</b>`,
      `🕒 ${esc(eventWhen(e, tz))}`,
      `🏷 ${esc(KIND_LABEL[e.kind])}`,
    ].filter(Boolean);
    if (e.attendees.length) lines.push(`👥 ${e.attendees.map((id) => esc(staff.get(id) ?? id)).join(', ')}`);
    if (e.guests.length) lines.push(`✉️ ${e.guests.map(esc).join(', ')}`);
    if (e.location) lines.push(`📍 ${esc(e.location)}`);
    if (e.description) lines.push(`📝 ${esc(e.description.slice(0, 300))}`);
    if (e.prep.length) {
      lines.push(`🧰 Chuẩn bị ${e.prep.filter((p) => p.done).length}/${e.prep.length}:`);
      for (const p of e.prep) lines.push(`${p.done ? '✅' : '⬜'} ${esc(p.label)}${p.ownerName ? ` · ${esc(p.ownerName)}` : ''}`);
    }
    return lines.join('\n');
  }

  /** Gửi riêng từng người, ghi nhật ký từng tin; ai gửi lỗi thì báo quản lý (một lần mỗi người, mỗi lịch). */
  private async sendTo(e: DopsEvent, what: DopsSendLog['what'], label: string, targets: StaffFull[], text: string, markup?: ReplyMarkup) {
    const tg = this.deps.sender();
    const res = { sent: 0, failed: [] as { name: string; error: string }[] };
    if (!tg) return res;
    for (const s of targets) {
      try {
        await tg.send(s.tgChatId!, text, markup);
        this.cal.logSend({ eventId: e.id, what, label, staffId: s.id, target: s.name, ok: true, error: null });
        res.sent++;
      } catch (err) {
        const error = tgErrorText(err);
        this.cal.logSend({ eventId: e.id, what, label, staffId: s.id, target: s.name, ok: false, error });
        res.failed.push({ name: s.name, error });
      }
    }
    const fresh = res.failed.filter((f) => this.store.markSent(`fail:${e.id}:${f.name}:${f.error}`));
    if (fresh.length) {
      const failedNames = new Set(res.failed.map((f) => f.name));
      const managers = this.store.listStaff({ activeOnly: true }).filter((s) => s.isManager && s.tgChatId && !failedNames.has(s.name));
      const msg = `⚠️ Bot không gửi được tin lịch <b>${esc(e.title)}</b> cho:\n${fresh.map((f) => `• ${esc(f.name)}: ${esc(f.error)}`).join('\n')}\nNhắn họ mở lại chat với bot (bấm Start), rồi bấm 🔔 Nhắc lại trên lịch.`;
      for (const m of managers) await tg.send(m.tgChatId!, msg).catch(() => null);
    }
    return res;
  }

  private async toGroup(e: DopsEvent, what: DopsSendLog['what'], label: string, text: string) {
    const cs = this.cal.settings();
    const tg = this.deps.sender();
    if (!tg || !cs.groupChatId || !cs.groupKinds.includes(e.kind)) return;
    const target = `Nhóm ${cs.groupTitle ?? cs.groupChatId}`;
    try {
      await tg.send(cs.groupChatId, text);
      this.cal.logSend({ eventId: e.id, what, label, staffId: null, target, ok: true, error: null });
    } catch (err) {
      this.cal.logSend({ eventId: e.id, what, label, staffId: null, target, ok: false, error: tgErrorText(err) });
      this.deps.log(`daily-ops: gửi nhóm lỗi: ${(err as Error).message}`);
    }
  }

  async notify(e: DopsEvent, what: 'new' | 'moved' | 'cancelled', actor: StaffFull | null) {
    const by = actor ? ` · ${esc(actor.name)}` : e.source === 'google' ? ' · trên Google Calendar' : '';
    const head = what === 'new' ? `🗓 <b>Lịch mới</b>${by}` : what === 'moved' ? `🔁 <b>Lịch đổi giờ</b>${by}` : `❌ <b>Lịch đã huỷ</b>${by}`;
    const text = this.card(e, head);
    const kb: ReplyMarkup | undefined = what === 'cancelled' ? undefined : { inline_keyboard: [[{ text: '🔎 Xem, chuẩn bị', callback_data: `cal:v:${e.id}` }]] };
    await this.sendTo(e, what, '', this.recipients(e, actor?.id ?? null), text, kb);
    await this.toGroup(e, what, '', text);
  }

  /** Còn bao lâu tới lịch, cho tin nhắc lại: "còn 6 giờ 40 phút", "còn 3 ngày", "đang diễn ra". */
  private untilText(e: DopsEvent): string {
    const tz = this.tz();
    const now = this.deps.now();
    const ms = Date.parse(e.start) - now.getTime();
    if (ms <= 0) return Date.parse(e.end) > now.getTime() ? 'đang diễn ra' : 'đã qua';
    const days = daysBetween(localNow(now, tz).date, localNow(new Date(e.start), tz).date);
    if (days >= 2) return `còn ${days} ngày`;
    if (days === 1 && ms > 12 * 3_600_000) return 'ngày mai';
    const min = Math.round(ms / 60_000);
    return min >= 60 ? `còn ${Math.floor(min / 60)} giờ${min % 60 ? ` ${min % 60} phút` : ''}` : `còn ${min} phút`;
  }

  /**
   * Nút "Nhắc lại": gửi ngay tin nhắc cho mọi người cần báo (và nhóm chung nếu loại lịch có báo nhóm),
   * và/hoặc đẩy lại lên Google để Google gửi thư cập nhật cho người có email.
   */
  async resend(id: number, opts: { telegram: boolean; email: boolean }, actorName: string): Promise<DopsResendResult> {
    const e = this.cal.getEvent(id);
    if (!e || e.status !== 'confirmed') throw new Error('Không thấy lịch, hoặc lịch đã huỷ.');
    if (Date.parse(e.end) <= this.deps.now().getTime()) throw new Error('Lịch đã qua, không nhắc lại.');
    const targets = this.targets(e);
    const out: DopsResendResult = { sent: 0, failed: [], unlinked: targets.filter((s) => !s.tgChatId).map((s) => s.name), email: 'skipped' };
    if (opts.telegram) {
      if (!this.deps.sender()) throw new Error('Bot Telegram chưa chạy.');
      const label = this.untilText(e);
      const text = this.card(e, `🔔 <b>Nhắc lịch: ${esc(label)}</b> · ${esc(actorName)}`);
      const openPrep = e.prep.filter((p) => !p.done).length;
      const kb: ReplyMarkup = { inline_keyboard: [[{ text: openPrep ? `🧰 Chuẩn bị (${openPrep} việc chưa xong)` : '🔎 Xem lịch', callback_data: `cal:v:${e.id}` }]] };
      const r = await this.sendTo(e, 'manual', label, targets.filter((s) => s.tgChatId), text, kb);
      await this.toGroup(e, 'manual', label, text);
      out.sent = r.sent;
      out.failed = r.failed;
    }
    if (opts.email) {
      if (this.client() && e.googleId) {
        this.cal.markLoudPush(e.id);
        this.wantSync = true;
        void this.sync().catch(() => {});
        out.email = 'queued';
      } else out.email = 'no-google';
    }
    this.store.audit(actorName, 'event.resend', `${id}: tg=${opts.telegram ? out.sent : '-'} email=${out.email}`);
    return out;
  }

  /** Tóm tắt ai đã nhận tin của từng lịch, cho danh sách lịch trên web. */
  withDelivery(evs: DopsEvent[]): DopsEvent[] {
    const state = this.cal.sendState(evs.map((e) => e.id));
    return evs.map((e) => {
      const st = state.get(e.id) ?? new Map();
      const d: DopsDelivery = { total: 0, reached: [], unlinked: [], failed: [], lastAt: null };
      for (const s of this.targets(e)) {
        d.total++;
        const x = st.get(s.id);
        if (x?.reached) d.reached.push(s.name);
        if (x?.lastError) d.failed.push({ name: s.name, error: x.lastError });
        else if (!x?.reached && !s.tgChatId) d.unlinked.push(s.name);
        if (x && (!d.lastAt || x.lastAt > d.lastAt)) d.lastAt = x.lastAt;
      }
      return { ...e, delivery: d };
    });
  }

  // ======================= nhắc =======================
  /** Chạy mỗi 30 giây (service): nhắc theo mốc, đồng bộ Google mỗi 3 phút hoặc ngay khi có thay đổi. */
  async tick(): Promise<void> {
    const nowMs = this.deps.now().getTime();
    if (this.client() && (this.wantSync || nowMs - this.lastSyncRun >= SYNC_EVERY_MS)) await this.sync().catch((e) => this.deps.log(`daily-ops: đồng bộ lịch lỗi: ${(e as Error).message}`));
    await this.remind();
  }

  /** Gửi các nhắc đến hạn. Nhắc theo ngày gửi từ giờ dayRemindAt tới 21:00; nhắc theo giờ gửi trong khoảng từ mốc tới giờ bắt đầu. */
  async remind(): Promise<number> {
    if (!this.deps.sender() || !this.store.settings().enabled) return 0;
    const tz = this.tz();
    const now = this.deps.now();
    const nowMs = now.getTime();
    const l = localNow(now, tz);
    const cs = this.cal.settings();
    const evs = this.cal.between(now.toISOString(), new Date(nowMs + 31 * 86_400_000).toISOString());
    let sent = 0;
    for (const e of evs) {
      const startMs = Date.parse(e.start);
      if (startMs <= nowMs) continue;
      // Vừa tạo trong 2 giờ: mọi người đã nhận tin "Lịch mới", không nhắc chồng (trừ mốc giờ sát).
      const fresh = nowMs - Date.parse(e.createdAt) < 2 * 3_600_000;
      const startDate = localNow(new Date(e.start), tz).date;
      for (const off of this.cal.remindersFor(e.kind)) {
        let due = false;
        let label = leftText(off);
        if (off % DAY === 0 || e.allDay) {
          const days = e.allDay ? Math.max(0, Math.round(off / DAY)) : off / DAY;
          if (e.allDay && off % DAY !== 0) label = 'hôm nay';
          due = daysBetween(l.date, startDate) === days && l.minutes >= toMinutes(cs.dayRemindAt) && l.minutes < 21 * 60 && !fresh;
          if (days === 0) label = 'hôm nay';
        } else {
          due = nowMs >= startMs - off * 60_000 && (!fresh || off <= 60);
        }
        if (!due) continue;
        if (!this.store.markSent(`ev:${e.id}:${e.start}:${e.allDay && off % DAY !== 0 ? 0 : off}`)) continue;
        sent++;
        const head = `⏰ <b>Nhắc lịch: ${esc(label)}</b>`;
        const text = this.card(e, head);
        const openPrep = e.prep.filter((p) => !p.done).length;
        const kb: ReplyMarkup = { inline_keyboard: [[{ text: openPrep ? `🧰 Chuẩn bị (${openPrep} việc chưa xong)` : '🔎 Xem lịch', callback_data: `cal:v:${e.id}` }]] };
        await this.sendTo(e, 'remind', label, this.recipients(e, null), text, kb);
        await this.toGroup(e, 'remind', label, text);
      }
    }
    return sent;
  }

  // ======================= cho báo cáo, check-in =======================
  /** Lịch của một người (là người tham gia, người chuẩn bị hoặc người tạo) trong ngày date. */
  dayOf(staffId: string | null, date: string): DopsEvent[] {
    const tz = this.tz();
    const evs = this.cal.between(localToIso(date, 0, tz), localToIso(addDays(date, 1), 0, tz));
    if (!staffId) return evs;
    return evs.filter((e) => e.attendees.includes(staffId) || e.createdBy === staffId || e.prep.some((p) => p.ownerId === staffId));
  }

  /** Dòng ngắn: "14:00 🤝 Zoom tư vấn An Phát (Doan, Thầy Đỗ Trọng) · chuẩn bị 1/3". */
  line(e: DopsEvent, withDate = false): string {
    const tz = this.tz();
    const s = localNow(new Date(e.start), tz);
    const staff = new Map(this.store.listStaff().map((x) => [x.id, x.name]));
    const when = e.allDay ? (withDate ? `${viDate(s.date)} cả ngày` : 'Cả ngày') : withDate ? `${viDate(s.date)} ${s.hhmm}` : s.hhmm;
    const who = e.attendees.length && e.attendees.length <= 4 ? ` (${e.attendees.map((id) => esc(staff.get(id) ?? id)).join(', ')})` : e.attendees.length ? ` (${e.attendees.length} người)` : '';
    const prep = e.prep.length ? ` · chuẩn bị ${e.prep.filter((p) => p.done).length}/${e.prep.length}` : '';
    return `${when} ${KIND_ICON[e.kind]} ${esc(e.title)}${who}${prep}`;
  }

  /** Phần lịch trong báo cáo sáng: hôm nay và 3 ngày tới, lịch chưa chuẩn bị xong. */
  morningSection(date: string): string[] {
    const tz = this.tz();
    const today = this.dayOf(null, date);
    const soon = this.cal.between(localToIso(addDays(date, 1), 0, tz), localToIso(addDays(date, 4), 0, tz));
    if (!today.length && !soon.length) return [];
    const out = ['', `🗓 <b>Lịch hôm nay (${today.length})</b>`];
    for (const e of today) out.push(`• ${this.line(e)}`);
    if (!today.length) out.push('• (không có)');
    if (soon.length) {
      out.push('', '<b>3 ngày tới</b>');
      for (const e of soon.slice(0, 12)) out.push(`• ${this.line(e, true)}`);
    }
    return out;
  }
}
