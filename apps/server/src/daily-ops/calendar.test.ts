// Lịch chung Daily Ops: đọc một dòng lịch, tạo lịch qua bot (thẻ xác nhận), việc chuẩn bị vào check-in, nhắc theo mốc,
// đồng bộ hai chiều với Google Calendar (bản giả), nhóm Telegram chung.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { openDb } from '../db.js';
import { DopsBot } from './bot.js';
import { parseEventText, parsePrepLine, staffAliases } from './calendar-parse.js';
import { CalendarService } from './calendar.js';
import { DopsStore } from './store.js';
import { TelegramError, type ReplyMarkup, type TgSender, type TgUpdate } from './telegram.js';

class FakeTg implements TgSender {
  sent: { chatId: string; text: string; markup?: ReplyMarkup; id: number }[] = [];
  edits: { chatId: string; messageId: number; text: string; markup?: ReplyMarkup }[] = [];
  /** Chat đã chặn bot: gửi vào là Telegram báo lỗi 403. */
  blocked = new Set<string>();
  private n = 100;
  async send(chatId: string, text: string, markup?: ReplyMarkup) {
    if (this.blocked.has(chatId)) throw new TelegramError('Forbidden: bot was blocked by the user', 403);
    const id = ++this.n;
    this.sent.push({ chatId, text, markup, id });
    return id;
  }
  async edit(chatId: string, messageId: number, text: string, markup?: ReplyMarkup) {
    this.edits.push({ chatId, messageId, text, markup });
  }
  async answer() {}
  to(chatId: string) {
    return this.sent.filter((s) => s.chatId === chatId);
  }
}

/** Google Calendar giả: lưu sự kiện trong bộ nhớ, trả đúng dạng API. */
class FakeGoogle {
  events = new Map<string, Record<string, unknown>>();
  calendars: string[] = [];
  acl: string[] = [];
  calls: string[] = [];
  private n = 0;
  fetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    this.calls.push(`${method} ${url.pathname}${url.search}`);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    if (url.hostname === 'oauth2.googleapis.com') {
      const body = new URLSearchParams(String(init?.body));
      if (body.get('grant_type') === 'authorization_code') {
        const idt = `x.${Buffer.from(JSON.stringify({ email: 'ops@freedom.vn' })).toString('base64url')}.y`;
        return json({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, id_token: idt });
      }
      return json({ access_token: 'at2', expires_in: 3600 });
    }
    const p = url.pathname.replace('/calendar/v3', '');
    if (method === 'POST' && p === '/calendars') {
      this.calendars.push('cal1');
      return json({ id: 'cal1', summary: 'Freedom – Lịch chung' });
    }
    if (method === 'GET' && p === '/calendars/cal1') return json({ id: 'cal1', summary: 'Freedom – Lịch chung' });
    if (method === 'POST' && p === '/calendars/cal1/acl') {
      this.acl.push((JSON.parse(String(init?.body)) as { scope: { value: string } }).scope.value);
      return json({ id: 'a' });
    }
    if (method === 'POST' && p === '/calendars/cal1/events') {
      const id = `g${++this.n}`;
      const ev = { ...(JSON.parse(String(init?.body)) as object), id, status: 'confirmed', htmlLink: `https://cal/${id}`, updated: new Date().toISOString() };
      this.events.set(id, ev);
      return json(ev);
    }
    const m = /^\/calendars\/cal1\/events\/(.+)$/.exec(p);
    if (m && method === 'PATCH') {
      const ev = { ...this.events.get(m[1]!), ...(JSON.parse(String(init?.body)) as object) };
      this.events.set(m[1]!, ev);
      return json(ev);
    }
    if (m && method === 'DELETE') {
      const ev = this.events.get(m[1]!);
      if (ev) ev.status = 'cancelled';
      return new Response(null, { status: 204 });
    }
    if (method === 'GET' && p === '/calendars/cal1/events') return json({ items: [...this.events.values()] });
    return json({ error: { message: `không có ${method} ${p}` } }, 404);
  };
}

let ctx: ServerContext;
let store: DopsStore;
let tg: FakeTg;
let clock: Date;
let google: FakeGoogle;
let svc: CalendarService;
let bot: DopsBot;
let upd = 1;
let cb = 1;
// 10/12/2026 là thứ Năm. Giờ Việt Nam = UTC+7.
const at = (d: string, hhmm: string) => new Date(`${d}T${hhmm}:00+07:00`);
const msg = (uid: number, text: string, chat: { id: number; type: string; title?: string } = { id: uid, type: 'private' }): TgUpdate => ({
  update_id: upd++,
  message: { message_id: upd, from: { id: uid, first_name: `U${uid}` }, chat, text, date: 0 },
});
const press = (uid: number, data: string, messageId = 1): TgUpdate => ({
  update_id: upd++,
  callback_query: { id: `cb${cb++}`, from: { id: uid }, data, message: { message_id: messageId, chat: { id: uid, type: 'private' }, date: 0 } },
});
async function linkAs(id: string, uid: number) {
  await bot.handle(msg(uid, `/start ${store.getStaff(id)!.linkCode!}`));
}
const staffList = () => store.listStaff().map((s) => ({ id: s.id, name: s.name }));

beforeEach(() => {
  ctx = { db: openDb(':memory:'), dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'dops-cal-')), log: () => {} };
  clock = at('2026-12-10', '10:00');
  store = new DopsStore(ctx.db, () => clock);
  store.seedIfEmpty();
  tg = new FakeTg();
  google = new FakeGoogle();
  const cipher = createCipher('test-key');
  svc = new CalendarService(store, ctx.db, { cipher: () => cipher, now: () => clock, sender: () => tg, log: () => {}, fetchFn: google.fetch });
  bot = new DopsBot(store, tg, () => clock, svc);
});

describe('đọc dòng lịch', () => {
  const ctxP = () => ({ today: '2026-12-10', nowMin: 10 * 60, staff: staffList() });

  it('tư vấn có ngày, khoảng giờ, người, link', () => {
    const p = parseEventText('Zoom tư vấn DN An Phát 15/12 14h-15h30 với thầy Trọng, Doan https://zoom.us/j/123', ctxP());
    expect(p).toMatchObject({ date: '2026-12-15', startMin: 14 * 60, endMin: 15 * 60 + 30, kind: 'tu_van', location: 'https://zoom.us/j/123' });
    expect(p.attendees.sort()).toEqual(['doan', 'trong']);
    expect(p.title).toBe('Zoom tư vấn DN An Phát');
  });

  it('khoảng ngày cả ngày sang năm sau, cả công ty', () => {
    const p = parseEventText('Bootcamp tháng 2 26-28/2 cả công ty', ctxP());
    expect(p).toMatchObject({ date: '2027-02-26', endDate: '2027-02-28', startMin: null, kind: 'dao_tao' });
    expect(p.attendees.length).toBe(14);
    expect(p.title).toBe('Bootcamp tháng 2');
  });

  it('mai, giờ tối, tên một chữ', () => {
    const p = parseEventText('kiểm máy khách anh Minh mai 8h tối, Cường', ctxP());
    expect(p).toMatchObject({ date: '2026-12-11', startMin: 20 * 60, kind: 'ho_tro', attendees: ['cuong'] });
  });

  it('thứ trong tuần sau, giờ lẻ, lệnh /lich đầu dòng', () => {
    const p = parseEventText('/lich Họp giao ban thứ 2 tuần sau 8h30', ctxP());
    expect(p).toMatchObject({ date: '2026-12-14', startMin: 8 * 60 + 30, kind: 'cong_ty' });
    expect(p.title).toBe('Họp giao ban');
  });

  it('"2h" không kèm buổi hiểu là 14h; chỉ có giờ thì hôm nay nếu chưa qua', () => {
    expect(parseEventText('gọi khách 2h', ctxP())).toMatchObject({ date: '2026-12-10', startMin: 14 * 60 });
    expect(parseEventText('gọi khách 9h', ctxP())).toMatchObject({ date: '2026-12-11', startMin: 9 * 60 });
  });

  it('không nhầm "Anh Thư", "tôi", "tới" thành ngày giờ; tên trùng chữ cuối thì bỏ', () => {
    const p = parseEventText('Anh Thư quay video 16/12 15h', ctxP());
    expect(p).toMatchObject({ date: '2026-12-16', startMin: 15 * 60, attendees: ['thu'] });
    expect(staffAliases(staffList()).has('linh')).toBe(false); // Thảo Linh và Nguyễn Linh
    expect(parseEventText('khách hẹn 17/12 10h với Thảo Linh', ctxP()).attendees).toEqual(['thaolinh']);
  });

  it('không có ngày cũng không có giờ thì date null', () => {
    expect(parseEventText('họp marketing', ctxP()).date).toBeNull();
  });

  it('việc chuẩn bị kèm người phụ trách', () => {
    expect(parsePrepLine('Thuê hội trường - Chị Nương', staffList())).toEqual({ label: 'Thuê hội trường', ownerId: 'nuong' });
    expect(parsePrepLine('Doan: gửi link Zoom', staffList())).toEqual({ label: 'gửi link Zoom', ownerId: 'doan' });
    expect(parsePrepLine('In tài liệu', staffList())).toEqual({ label: 'In tài liệu', ownerId: null });
  });
});

describe('tạo lịch qua bot', () => {
  it('Thảo Linh gõ một dòng, xác nhận, người tham gia nhận tin; người thường chỉ tạo lịch riêng', async () => {
    await linkAs('thaolinh', 6);
    await linkAs('doan', 9);
    await linkAs('trong', 3);
    tg.sent = [];
    await bot.handle(msg(6, '/lich Zoom tư vấn DN An Phát 15/12 14h với thầy Trọng, Doan'));
    const card = tg.to('6').at(-1)!;
    expect(card.text).toContain('Kiểm lại lịch');
    expect(card.text).toContain('Thứ Ba 15/12 · 14:00–15:00');
    await bot.handle(press(6, 'cal:ok', card.id));
    const ev = svc.cal.between(at('2026-12-15', '00:00').toISOString(), at('2026-12-16', '00:00').toISOString())[0]!;
    expect(ev).toMatchObject({ kind: 'tu_van', createdBy: 'thaolinh', pending: true, attendees: expect.arrayContaining(['doan', 'trong', 'thaolinh']) });
    expect(tg.to('9').some((m) => m.text.includes('Lịch mới') && m.text.includes('An Phát'))).toBe(true);
    expect(tg.to('3').some((m) => m.text.includes('Lịch mới'))).toBe(true);

    // Doan không được tạo lịch chung? Doan nằm trong danh sách mặc định nên được. Thư thì không.
    await linkAs('thu', 11);
    await bot.handle(msg(11, '/lich Tư vấn khách 16/12 9h'));
    const c2 = tg.to('11').at(-1)!;
    expect(c2.text).toContain('Lịch riêng');
    expect(c2.markup?.inline_keyboard?.flat().some((b) => b.callback_data === 'cal:k')).toBe(false);
  });

  it('việc chuẩn bị: giao người, vào check-in, tick ở Hôm nay thì lịch cập nhật', async () => {
    await linkAs('nuong', 5);
    await linkAs('cuong', 10);
    await bot.handle(msg(5, '/lich Bootcamp tháng 12 13/12 8h-17h cả công ty'));
    await bot.handle(press(5, 'cal:ok', tg.to('5').at(-1)!.id));
    const ev = svc.cal.between(at('2026-12-13', '00:00').toISOString(), at('2026-12-14', '00:00').toISOString())[0]!;
    await bot.handle(press(5, `cal:pa:${ev.id}`));
    await bot.handle(msg(5, 'Thuê hội trường - Chị Nương\nKiểm máy chiếu, âm thanh - Cường'));
    expect(svc.cal.getEvent(ev.id)!.prep.map((p) => p.ownerId)).toEqual(['nuong', 'cuong']);
    expect(tg.to('10').some((m) => m.text.includes('giao bạn chuẩn bị'))).toBe(true);

    // Cường check-in: việc chuẩn bị có sẵn trong danh sách.
    clock = at('2026-12-11', '08:40');
    await bot.handle(msg(10, '/checkin'));
    const kb = tg.to('10').at(-1)!.markup!.inline_keyboard!.flat();
    expect(kb.some((b) => b.text.includes('🧰 Kiểm máy chiếu'))).toBe(true);
    await bot.handle(press(10, 'ci:next'));
    const prioIdx = kb.findIndex((b) => b.text.includes('🧰'));
    await bot.handle(press(10, `ci:p:${prioIdx}`));
    await bot.handle(press(10, 'ci:pnext'));
    await bot.handle(press(10, 'ci:skip'));
    const day = store.getDay('cuong', '2026-12-11')!;
    const idx = day.plan.findIndex((i) => i.source === 'prep');
    expect(day.plan[idx]!.ref).toBeTypeOf('number');
    await bot.handle(press(10, `dy:d:${idx}`));
    expect(svc.cal.getEvent(ev.id)!.prep.find((p) => p.ownerId === 'cuong')!.done).toBe(true);
  });
});

describe('nhắc lịch', () => {
  it('nhắc theo ngày lúc 08:30 và theo giờ, mỗi mốc một lần, kèm nhóm chung', async () => {
    await linkAs('doan', 9);
    await linkAs('nuong', 5);
    // Gắn nhóm chung
    await bot.handle(msg(5, '/nhomlich@freedom_dailyops_bot', { id: -100, type: 'supergroup', title: 'Freedom team' }));
    expect(svc.cal.settings().groupChatId).toBe('-100');
    clock = at('2026-12-01', '09:00');
    await svc.create(
      { googleId: null, kind: 'pheu', title: 'Workshop AI', ...svc.timesOf({ date: '2026-12-12', allDay: false, startMin: 20 * 60, endMin: 22 * 60 }), location: '', description: '', attendees: ['doan'], guests: [], createdBy: 'nuong', source: 'web', status: 'confirmed', htmlLink: null },
      [],
      null,
    );
    tg.sent = [];
    // Còn 3 ngày: 09/12 lúc 08:30 (trước giờ thì chưa gửi)
    clock = at('2026-12-09', '08:00');
    expect(await svc.remind()).toBe(0);
    clock = at('2026-12-09', '08:31');
    expect(await svc.remind()).toBe(1);
    expect(await svc.remind()).toBe(0);
    expect(tg.to('9').at(-1)!.text).toContain('còn 3 ngày');
    expect(tg.to('-100').at(-1)!.text).toContain('Workshop AI');
    // Ngày mai, 2 giờ, 30 phút
    clock = at('2026-12-11', '12:00');
    await svc.remind();
    expect(tg.to('9').at(-1)!.text).toContain('ngày mai');
    clock = at('2026-12-12', '18:05');
    await svc.remind();
    expect(tg.to('9').at(-1)!.text).toContain('còn 2 giờ');
    clock = at('2026-12-12', '19:31');
    await svc.remind();
    expect(tg.to('9').at(-1)!.text).toContain('còn 30 phút');
    expect(tg.to('9').filter((m) => m.text.includes('Nhắc lịch')).length).toBe(4);
  });
});

describe('Google Calendar', () => {
  it('kết nối, tạo lịch riêng của đội, đẩy lịch lên, mời email, đọc lịch tạo thẳng trên Google, huỷ', async () => {
    svc.saveClient('123-abc.apps.googleusercontent.com', 'secret-xyz-123');
    const { url } = svc.beginAuth('http://localhost:5273');
    const state = new URL(url).searchParams.get('state')!;
    expect(new URL(url).searchParams.get('redirect_uri')).toBe('http://localhost:5273/api/daily-ops/google/callback');
    store.patchStaff('doan', { config: { ...store.getStaff('doan')!.config, email: 'doan@freedom.vn' } }, 't');
    await linkAs('doan', 9);
    const ev = await svc.create(
      { googleId: null, kind: 'tu_van', title: 'Tư vấn An Phát', ...svc.timesOf({ date: '2026-12-15', allDay: false, startMin: 14 * 60, endMin: null }), location: '', description: '', attendees: ['doan', 'trong'], guests: ['khach@anphat.vn'], createdBy: null, source: 'web', status: 'confirmed', htmlLink: null },
      [{ label: 'Gửi link Zoom', ownerId: 'doan' }],
      null,
    );
    await svc.finishAuth(state, 'code-1');
    await svc.sync();
    const st = svc.status();
    expect(st).toMatchObject({ connected: true, email: 'ops@freedom.vn', calendarId: 'cal1' });
    const g = [...google.events.values()][0] as { attendees: { email: string }[]; colorId: string; description: string; start: { dateTime: string } };
    expect(g.attendees.map((a) => a.email).sort()).toEqual(['doan@freedom.vn', 'khach@anphat.vn']);
    expect(g.colorId).toBe('9');
    expect(g.description).toContain('☐ Gửi link Zoom (Doan)');
    expect(g.description).toContain('(chưa có email): Thầy Đỗ Trọng');
    expect(svc.cal.getEvent(ev.id)).toMatchObject({ pending: false, googleId: 'g1' });

    // Ai đó tạo lịch thẳng trên Google, mời Doan: AIOS đọc về và báo Doan.
    google.events.set('gx', { id: 'gx', status: 'confirmed', summary: 'Workshop AI cho chủ DN', start: { dateTime: '2026-12-18T13:00:00Z' }, end: { dateTime: '2026-12-18T15:00:00Z' }, attendees: [{ email: 'doan@freedom.vn' }] });
    tg.sent = [];
    clock = new Date(clock.getTime() + 5 * 60_000);
    await svc.sync();
    const gx = svc.cal.byGoogleId('gx')!;
    expect(gx).toMatchObject({ kind: 'pheu', attendees: ['doan'], source: 'google' });
    expect(tg.to('9').some((m) => m.text.includes('Lịch mới') && m.text.includes('trên Google Calendar'))).toBe(true);

    // Đổi tên lịch trên Google: đọc về vẫn giữ người chưa có email (thầy Trọng), không chỉ người có lời mời.
    (google.events.get('g1') as { summary: string }).summary = 'Tư vấn An Phát (đổi tên)';
    clock = new Date(clock.getTime() + 5 * 60_000);
    await svc.sync();
    expect(svc.cal.getEvent(ev.id)).toMatchObject({ title: 'Tư vấn An Phát (đổi tên)', attendees: ['doan', 'trong'] });

    // Huỷ ở AIOS: xoá trên Google.
    await svc.cancel(ev.id, null, 'Quản trị');
    await svc.sync();
    expect((google.events.get('g1') as { status: string }).status).toBe('cancelled');
    expect(svc.cal.getEvent(ev.id)).toMatchObject({ status: 'cancelled', pending: false });

    // Chia sẻ lịch cho người có email.
    const r = await svc.shareWithTeam();
    expect(r.added).toEqual(['doan@freedom.vn']);
    expect(await svc.shareWithTeam()).toEqual({ added: [], failed: [] });
  });
});

describe('nhật ký gửi, nhắc lại', () => {
  it('ghi ai nhận, ai lỗi, ai chưa nối; báo quản lý một lần; nút Nhắc lại gửi Telegram và nhờ Google gửi lại thư', async () => {
    await linkAs('thaolinh', 6); // quản lý
    await linkAs('doan', 9);
    await linkAs('cuong', 10);
    tg.blocked.add('10'); // Cường đã chặn bot
    tg.sent = [];
    const ev = await svc.create(
      { googleId: null, kind: 'pheu', title: 'Zoom Thắng: AI bán hàng', ...svc.timesOf({ date: '2026-12-10', allDay: false, startMin: 20 * 60, endMin: 22 * 60 }), location: '', description: '', attendees: ['doan', 'cuong', 'quynh'], guests: [], createdBy: null, source: 'web', status: 'confirmed', htmlLink: null },
      [{ label: 'Kịch bản chốt', ownerId: 'thaolinh' }],
      null,
    );
    expect(tg.to('9').some((m) => m.text.includes('Lịch mới'))).toBe(true);
    const warn = tg.to('6').filter((m) => m.text.includes('Bot không gửi được'));
    expect(warn).toHaveLength(1);
    expect(warn[0]!.text).toContain('Cường: đã chặn bot');

    const d = svc.withDelivery([svc.cal.getEvent(ev.id)!])[0]!.delivery!;
    expect(d.total).toBe(4);
    expect(d.reached.sort()).toEqual(['Doan', 'Thảo Linh']);
    expect(d.failed).toEqual([{ name: 'Cường', error: 'đã chặn bot' }]);
    expect(d.unlinked).toEqual(['Quỳnh']);

    // Nhắc lại bằng tay: gửi lại cho người đã nối, Cường vẫn lỗi nhưng không báo quản lý lần nữa.
    clock = at('2026-12-10', '13:20');
    const r = await svc.resend(ev.id, { telegram: true, email: false }, 'Thầy Thắng');
    expect(r).toMatchObject({ sent: 2, unlinked: ['Quỳnh'], email: 'skipped' });
    expect(r.failed).toEqual([{ name: 'Cường', error: 'đã chặn bot' }]);
    expect(tg.to('9').at(-1)!.text).toContain('Nhắc lịch: còn 6 giờ 40 phút');
    expect(tg.to('6').filter((m) => m.text.includes('Bot không gửi được'))).toHaveLength(1);
    const log = svc.cal.sendLog(ev.id);
    expect(log.filter((l) => l.what === 'manual')).toHaveLength(3);
    expect(log.find((l) => l.what === 'manual' && !l.ok)).toMatchObject({ target: 'Cường', error: 'đã chặn bot', label: 'còn 6 giờ 40 phút' });

    // Cường mở lại bot: lần nhắc sau nhận được, hết lỗi trên tóm tắt.
    tg.blocked.clear();
    await svc.resend(ev.id, { telegram: true, email: false }, 'Thầy Thắng');
    expect(svc.withDelivery([svc.cal.getEvent(ev.id)!])[0]!.delivery!.failed).toEqual([]);

    // Bot: nút Nhắc lại trên thẻ lịch, bấm liền hai lần chỉ gửi một lần.
    tg.sent = [];
    await bot.handle(press(6, `cal:rs:${ev.id}`));
    await bot.handle(press(6, `cal:rs:${ev.id}`));
    expect(tg.to('9').filter((m) => m.text.includes('Nhắc lịch'))).toHaveLength(1);
    expect(tg.to('6').at(-1)!.text).toContain('Chưa nối bot nên chưa nhận: Quỳnh');
  });

  it('tick việc chuẩn bị đẩy lên Google không gửi thư; Nhắc lại có email thì Google gửi thư cập nhật', async () => {
    svc.saveClient('123-abc.apps.googleusercontent.com', 'secret-xyz-123');
    const state = new URL(svc.beginAuth('http://localhost:4480').url).searchParams.get('state')!;
    await svc.finishAuth(state, 'code-1');
    const ev = await svc.create(
      { googleId: null, kind: 'tu_van', title: 'Tư vấn An Phát', ...svc.timesOf({ date: '2026-12-15', allDay: false, startMin: 14 * 60, endMin: null }), location: '', description: '', attendees: ['doan'], guests: ['khach@anphat.vn'], createdBy: null, source: 'web', status: 'confirmed', htmlLink: null },
      [{ label: 'Gửi link Zoom', ownerId: 'doan' }],
      null,
    );
    await svc.sync();
    google.calls = [];
    svc.setPrepDone(svc.cal.getEvent(ev.id)!.prep[0]!.id, true);
    await svc.sync();
    expect(google.calls.filter((c) => c.startsWith('PATCH'))).toEqual([expect.stringContaining('sendUpdates=none')]);
    expect((google.events.get('g1') as { description: string }).description).toContain('☑ Gửi link Zoom');

    google.calls = [];
    const r = await svc.resend(ev.id, { telegram: false, email: true }, 'Quản trị');
    expect(r.email).toBe('queued');
    await svc.sync();
    expect(google.calls.filter((c) => c.startsWith('PATCH'))).toEqual([expect.stringContaining('sendUpdates=all')]);
  });
});
