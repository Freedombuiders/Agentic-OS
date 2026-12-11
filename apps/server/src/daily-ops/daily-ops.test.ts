// Daily Ops: nạp đội, liên kết Telegram bằng mã, check-in 3 bước, tick việc, gắn bằng chứng, báo nghẽn + xử lý,
// check-out với số liệu (ngày thường và ngày kiểm), lịch nhắc/báo cáo không gửi trùng, tổng hợp dashboard, route, MCP.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { DopsOverview, DopsStaff, DopsWeek } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { openDb } from '../db.js';
import { DopsBot, parseNum } from './bot.js';
import { eveningText, overview, week } from './report.js';
import { dailyOpsRoutes } from './routes.js';
import { DailyOpsService } from './service.js';
import { DopsStore } from './store.js';
import type { ReplyMarkup, TgSender, TgUpdate, TelegramApi } from './telegram.js';
import { localNow, workDate, workdaysOfMonth } from './time.js';
import { DAILY_OPS_TOOLS } from './tools.js';

interface Sent {
  chatId: string;
  text: string;
  markup?: ReplyMarkup;
  id: number;
}

class FakeTg implements TgSender {
  sent: Sent[] = [];
  edits: { chatId: string; messageId: number; text: string; markup?: ReplyMarkup }[] = [];
  answers: { id: string; text?: string }[] = [];
  private n = 100;
  async send(chatId: string, text: string, markup?: ReplyMarkup) {
    const id = ++this.n;
    this.sent.push({ chatId, text, markup, id });
    return id;
  }
  async edit(chatId: string, messageId: number, text: string, markup?: ReplyMarkup) {
    this.edits.push({ chatId, messageId, text, markup });
  }
  async answer(id: string, text?: string) {
    this.answers.push({ id, text });
  }
  last(chatId?: string) {
    const list = chatId ? this.sent.filter((s) => s.chatId === chatId) : this.sent;
    return list[list.length - 1]!;
  }
  buttons(s: Sent = this.last()) {
    return (s.markup?.inline_keyboard ?? []).flat();
  }
}

let ctx: ServerContext;
let store: DopsStore;
let tg: FakeTg;
let clock: Date;
let bot: DopsBot;
let upd = 1;
let cb = 1;

// 08/12/2026 là thứ Ba. Giờ Việt Nam = UTC+7.
const at = (localDate: string, hhmm: string) => new Date(`${localDate}T${hhmm}:00+07:00`);

const msg = (uid: number, text: string): TgUpdate => ({
  update_id: upd++,
  message: { message_id: upd, from: { id: uid, first_name: `U${uid}`, username: `u${uid}` }, chat: { id: uid, type: 'private' }, text, date: 0 },
});
const press = (uid: number, data: string, messageId = 1): TgUpdate => ({
  update_id: upd++,
  callback_query: { id: `cb${cb++}`, from: { id: uid }, data, message: { message_id: messageId, chat: { id: uid, type: 'private' }, date: 0 } },
});

async function linkAs(staffId: string, uid: number) {
  const code = store.getStaff(staffId)!.linkCode!;
  await bot.handle(msg(uid, `/start ${code}`));
  expect(store.getStaff(staffId)!.tgUserId).toBe(String(uid));
}

beforeEach(() => {
  ctx = { db: openDb(':memory:'), dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'dops-')), log: () => {} };
  clock = at('2026-12-08', '08:50');
  store = new DopsStore(ctx.db, () => clock);
  store.seedIfEmpty();
  tg = new FakeTg();
  bot = new DopsBot(store, tg, () => clock);
});

describe('time', () => {
  it('ngày làm việc theo giờ VN, sau nửa đêm vẫn tính hôm trước', () => {
    expect(localNow(at('2026-12-08', '08:50'), 'Asia/Ho_Chi_Minh')).toMatchObject({ date: '2026-12-08', hhmm: '08:50', weekday: 2 });
    expect(workDate(at('2026-12-09', '00:30'), 'Asia/Ho_Chi_Minh')).toBe('2026-12-08');
    expect(workDaysCheck()).toEqual({ elapsed: 6, total: 23 });
  });
  function workDaysCheck() {
    return workdaysOfMonth('2026-12-08', [1, 2, 3, 4, 5]);
  }
  it('đọc số người gõ', () => {
    expect(parseNum('4')).toBe(4);
    expect(parseNum('12,5')).toBe(12.5);
    expect(parseNum('1.200.000')).toBe(1200000);
    expect(parseNum('85%')).toBe(85);
    expect(parseNum('abc')).toBeNull();
  });
});

describe('seed', () => {
  it('nạp 14 người một lần, mỗi người có việc, số liệu và KPI đủ 100%', () => {
    const all = store.listStaff();
    expect(all).toHaveLength(14);
    for (const s of all) {
      expect(s.config.tasks.length).toBeGreaterThan(2);
      expect(s.config.metrics.filter((m) => m.cadence === 'daily')).toHaveLength(1);
      expect(s.config.kpis.reduce((a, k) => a + k.weight, 0)).toBe(100);
      expect(s.linkCode).toMatch(/^[A-Z0-9]{6}$/);
    }
    expect(store.getStaff('thu')!.config.metrics[0]).toMatchObject({ key: 'bai_dang', target: 80 });
    expect(store.seedIfEmpty()).toBe(0);
  });
});

describe('bot', () => {
  it('chưa liên kết thì hỏi mã; mã sai bị đếm; mã đúng thì nối và xoá mã', async () => {
    await bot.handle(msg(7, 'xin chào'));
    expect(tg.last().text).toContain('mã liên kết');
    await bot.handle(msg(7, 'AAAAAA'));
    expect(tg.last().text).toContain('Mã không đúng');
    await linkAs('thu', 7);
    expect(store.getStaff('thu')!.linkCode).toBeNull();
    expect(tg.last().text).toContain('Đã liên kết với <b>Anh Thư</b>');
    expect(tg.last().markup?.keyboard?.flat().map((b) => b.text)).toContain('🟢 Check-in');
  });

  it('check-in 3 bước: bỏ bớt việc, thêm việc, chọn ưu tiên, kết quả dự kiến', async () => {
    await linkAs('thu', 7);
    await bot.handle(msg(7, '🟢 Check-in'));
    const tasks = store.getStaff('thu')!.config.tasks;
    expect(tg.buttons().filter((b) => b.callback_data?.startsWith('ci:t:'))).toHaveLength(tasks.length);
    await bot.handle(press(7, 'ci:t:3')); // bỏ "Case study khi có lịch"
    await bot.handle(press(7, 'ci:add'));
    await bot.handle(msg(7, '- Gọi lại khách anh Minh\n- Sửa landing 999k'));
    await bot.handle(press(7, 'ci:next'));
    await bot.handle(press(7, 'ci:pnext'));
    expect(tg.answers.at(-1)?.text).toContain('ít nhất 1 việc ưu tiên');
    await bot.handle(press(7, 'ci:p:0'));
    await bot.handle(press(7, 'ci:p:4'));
    await bot.handle(press(7, 'ci:pnext'));
    await bot.handle(msg(7, 'Đăng 4 bài, chốt lịch quay'));
    const day = store.getDay('thu', '2026-12-08')!;
    expect(day.checkinAt).not.toBeNull();
    expect(day.lateIn).toBe(false);
    expect(day.plan.map((i) => i.label)).toEqual([...tasks.slice(0, 3), 'Gọi lại khách anh Minh', 'Sửa landing 999k']);
    expect(day.plan.filter((i) => i.priority).map((i) => i.label)).toEqual([tasks[0], 'Gọi lại khách anh Minh']);
    expect(day.expected).toBe('Đăng 4 bài, chốt lịch quay');
    expect(tg.last().text).toContain('Đã check-in lúc <b>08:50</b>');
  });

  it('check-in sau 9h bị đánh dấu trễ; tối đa 3 ưu tiên', async () => {
    clock = at('2026-12-08', '09:20');
    await linkAs('quynh', 8);
    await bot.handle(msg(8, '/checkin'));
    await bot.handle(press(8, 'ci:next'));
    for (const i of [0, 1, 2, 3]) await bot.handle(press(8, `ci:p:${i}`));
    expect(tg.answers.at(-1)?.text).toContain('Tối đa 3');
    await bot.handle(press(8, 'ci:pnext'));
    await bot.handle(press(8, 'ci:skip'));
    const day = store.getDay('quynh', '2026-12-08')!;
    expect(day.lateIn).toBe(true);
    expect(day.plan.filter((i) => i.priority)).toHaveLength(3);
  });

  async function quickCheckin(staffId: string, uid: number) {
    await linkAs(staffId, uid);
    await bot.handle(msg(uid, '/checkin'));
    await bot.handle(press(uid, 'ci:next'));
    await bot.handle(press(uid, 'ci:p:0'));
    await bot.handle(press(uid, 'ci:pnext'));
    await bot.handle(press(uid, 'ci:skip'));
  }

  it('trong ngày: tick việc, dán link gắn bằng chứng, thêm việc phát sinh', async () => {
    await quickCheckin('thu', 7);
    await bot.handle(msg(7, '📋 Hôm nay'));
    expect(tg.last().text).toContain('xong 0/4');
    await bot.handle(press(7, 'dy:d:1', tg.last().id));
    expect(store.getDay('thu', '2026-12-08')!.plan[1]!.done).toBe(true);
    expect(tg.edits.at(-1)?.text).toContain('xong 1/4');
    await bot.handle(msg(7, 'bài đây https://facebook.com/post/1'));
    await bot.handle(press(7, 'ev:0'));
    const p = store.getDay('thu', '2026-12-08')!.plan[0]!;
    expect(p).toMatchObject({ done: true, evidence: 'https://facebook.com/post/1' });
    await bot.handle(msg(7, '/homnay'));
    await bot.handle(press(7, 'dy:add'));
    await bot.handle(msg(7, 'Họp nhanh với Nguyệt'));
    expect(store.getDay('thu', '2026-12-08')!.plan.at(-1)).toMatchObject({ label: 'Họp nhanh với Nguyệt', source: 'extra' });
  });

  it('báo nghẽn: báo người hỗ trợ và quản lý, người hỗ trợ bấm xử lý thì sửa tin và báo lại', async () => {
    await quickCheckin('nguyet', 9);
    await linkAs('cuong', 10);
    await linkAs('thang', 11);
    await bot.handle(msg(9, '⚠️ Báo nghẽn'));
    await bot.handle(msg(9, 'Form 999k không đổ lead về sheet'));
    expect(tg.buttons().map((b) => b.text)).toContain('Cường');
    await bot.handle(press(9, 'bl:h:cuong'));
    const b = store.listBlockers({ status: 'open' })[0]!;
    expect(b).toMatchObject({ staffId: 'nguyet', helperId: 'cuong', text: 'Form 999k không đổ lead về sheet' });
    expect(tg.sent.some((s) => s.chatId === '10' && s.text.includes('cần bạn hỗ trợ'))).toBe(true);
    expect(tg.sent.some((s) => s.chatId === '11' && s.text.includes('Nghẽn mới'))).toBe(true);
    expect(tg.sent.some((s) => s.chatId === '9' && s.text.includes('Đã báo: <b>Cường, Thầy Thắng</b>'))).toBe(true);
    expect(overview(store, '2026-12-08').rows.find((r) => r.staff.id === 'nguyet')!.status).toBe('blocked');
    await bot.handle(press(10, `bl:ok:${b.id}`));
    expect(store.getBlocker(b.id)).toMatchObject({ status: 'resolved', resolvedBy: 'Cường' });
    expect(tg.edits.filter((e) => e.text.includes('Đã xử lý')).length).toBeGreaterThanOrEqual(2);
    expect(tg.last('9').text).toContain('đã được <b>Cường</b> xử lý');
    await bot.handle(press(11, `bl:ok:${b.id}`));
    expect(tg.answers.at(-1)?.text).toContain('Đã được Cường');
  });

  it('báo nghẽn cho người chưa nối Telegram thì nói rõ, không báo nhầm là đã gửi', async () => {
    await quickCheckin('thang', 12);
    await bot.handle(msg(12, '⚠️ Báo nghẽn'));
    await bot.handle(msg(12, 'Chưa có số ads hôm qua'));
    await bot.handle(press(12, 'bl:h:nguyet'));
    const reply = tg.sent.filter((s) => s.chatId === '12').map((s) => s.text).find((t) => t.includes('Xử lý xong'))!;
    expect(reply).toContain('Đã lưu điểm nghẽn trên AIOS');
    expect(reply).toContain('Nguyệt chưa nối Telegram');
  });

  it('check-out ngày thường: tick xong, 1 số, ghi chú, chuyển việc; báo nhịp tháng', async () => {
    await quickCheckin('thu', 7);
    clock = at('2026-12-08', '20:40');
    await bot.handle(msg(7, '🔴 Check-out'));
    await bot.handle(press(7, 'co:d:0'));
    await bot.handle(press(7, 'co:d:1'));
    await bot.handle(press(7, 'co:next'));
    expect(tg.last().text).toContain('Số bài đã đăng');
    await bot.handle(msg(7, 'bốn'));
    expect(tg.last().text).toContain('Gõ một con số');
    await bot.handle(msg(7, '4'));
    expect(tg.last().text).toContain('Kết quả nổi bật');
    await bot.handle(msg(7, 'Reel thầy Thắng 12k view'));
    expect(tg.last().text).toContain('Chuyển sang ngày làm việc sau');
    await bot.handle(press(7, 'co:c:all'));
    const day = store.getDay('thu', '2026-12-08')!;
    expect(day).toMatchObject({ metrics: { bai_dang: 4 }, result: 'Reel thầy Thắng 12k view', lateOut: false });
    expect(day.checkoutAt).not.toBeNull();
    expect(tg.last().text).toContain('Việc xong 2/4');
    expect(tg.last().text).toContain('hôm nay 4, tháng 4/80');
  });

  it('ngày kiểm (thứ Năm) hỏi thêm số cộng dồn; check-out sau 21h là trễ; việc chuyển sang hôm sau', async () => {
    clock = at('2026-12-10', '08:30');
    await quickCheckin('thu', 7);
    clock = at('2026-12-10', '21:30');
    await bot.handle(msg(7, '/checkout'));
    await bot.handle(press(7, 'co:next'));
    await bot.handle(msg(7, '5'));
    expect(tg.last().text).toContain('Đăng ký Live/Week từ UTM');
    expect(tg.last().text).toContain('cộng dồn từ đầu tháng');
    await bot.handle(msg(7, '21'));
    await bot.handle(press(7, 'co:mskip'));
    await bot.handle(msg(7, '7'));
    await bot.handle(press(7, 'co:rskip'));
    await bot.handle(press(7, 'co:c:none'));
    const day = store.getDay('thu', '2026-12-10')!;
    expect(day.metrics).toEqual({ bai_dang: 5, dang_ky_utm: 21, lead_inbox: 7 });
    expect(day.lateOut).toBe(true);
    expect(day.carry).toEqual([]);
  });

  it('việc ngoài JD chưa xong được chuyển sang check-in hôm sau', async () => {
    await linkAs('thu', 7);
    await bot.handle(msg(7, '/checkin'));
    await bot.handle(press(7, 'ci:add'));
    await bot.handle(msg(7, 'Viết kịch bản case chị Lan'));
    await bot.handle(press(7, 'ci:next'));
    await bot.handle(press(7, 'ci:p:4'));
    await bot.handle(press(7, 'ci:pnext'));
    await bot.handle(press(7, 'ci:skip'));
    clock = at('2026-12-08', '20:00');
    await bot.handle(msg(7, '/checkout'));
    await bot.handle(press(7, 'co:next'));
    await bot.handle(press(7, 'co:mskip'));
    await bot.handle(press(7, 'co:rskip'));
    await bot.handle(press(7, 'co:c:all'));
    expect(store.getDay('thu', '2026-12-08')!.carry).toEqual(['Viết kịch bản case chị Lan']);
    clock = at('2026-12-09', '08:40');
    await bot.handle(msg(7, '/checkin'));
    expect(tg.buttons()[0]!.text).toContain('↪️ Viết kịch bản case chị Lan');
  });

  it('nút cũ sau khi đã xong bước thì báo bấm lại; /nghi ghi ngày nghỉ', async () => {
    await quickCheckin('doan', 12);
    await bot.handle(press(12, 'ci:next'));
    expect(tg.answers.at(-1)?.text).toContain('đã xong');
    await bot.handle(msg(12, '/nghi ốm'));
    expect(store.getDay('doan', '2026-12-08')!.offReason).toBe('ốm');
    expect(overview(store, '2026-12-08').rows.find((r) => r.staff.id === 'doan')!.status).toBe('off');
  });
});

describe('report + schedule', () => {
  it('tổng hợp ngày, tuần và tin báo cáo tối', async () => {
    const tg2 = tg;
    await (async () => {
      const code = store.getStaff('thu')!.linkCode!;
      await bot.handle(msg(7, code));
      await bot.handle(msg(7, '/checkin'));
      await bot.handle(press(7, 'ci:next'));
      await bot.handle(press(7, 'ci:p:0'));
      await bot.handle(press(7, 'ci:pnext'));
      await bot.handle(press(7, 'ci:skip'));
    })();
    const o: DopsOverview = overview(store, '2026-12-08');
    expect(o.counts).toMatchObject({ active: 14, linked: 1, checkedIn: 1, onTime: 1, checkedOut: 0 });
    const w: DopsWeek = week(store, '2026-12-08', '2026-12-08');
    expect(w.dates[0]).toBe('2026-12-07');
    expect(w.rows.find((r) => r.staffId === 'thu')!.cells[1]!.status).toBe('working');
    const t = eveningText(store, '2026-12-08');
    expect(t).toContain('Check-in 1/14');
    expect(t).toContain('⛔ Quỳnh: chưa check-in');
    expect(tg2.sent.length).toBeGreaterThan(0);
  });

  it('lịch: nhắc check-in một lần, báo sáng cho quản lý, nhắc check-out, báo tối; cuối tuần không gửi', async () => {
    const fake = new FakeTg();
    const svc = new DailyOpsService(ctx, {
      now: () => clock,
      cipher: createCipher('test-key'),
      makeApi: () => ({ ...fake, send: fake.send.bind(fake), edit: fake.edit.bind(fake), answer: fake.answer.bind(fake), getMe: async () => ({ id: 1, username: 'freedom_ops_bot' }), getUpdates: () => new Promise(() => {}) }) as unknown as TelegramApi,
    });
    await svc.setToken('123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'test');
    expect(svc.status()).toMatchObject({ hasToken: true, botUsername: 'freedom_ops_bot', tokenLast4: 'AAAA' });
    svc.store.link('thu', { userId: '7', chatId: '7', username: 'thu', name: 'Thư' });
    svc.store.link('thang', { userId: '11', chatId: '11', username: 'thang', name: 'Thắng' });

    clock = at('2026-12-08', '08:46');
    await svc.runSchedule();
    await svc.runSchedule();
    expect(fake.sent.filter((s) => s.text.includes('Nhắc check-in'))).toHaveLength(2);
    clock = at('2026-12-08', '09:16');
    await svc.runSchedule();
    expect(fake.sent.filter((s) => s.chatId === '11' && s.text.includes('☀️'))).toHaveLength(1);
    expect(fake.sent.some((s) => s.chatId === '7' && s.text.includes('☀️'))).toBe(false);
    clock = at('2026-12-08', '20:31');
    await svc.runSchedule();
    expect(fake.sent.filter((s) => s.text.includes('Nhắc check-out'))).toHaveLength(2);
    clock = at('2026-12-08', '21:20');
    await svc.runSchedule();
    await svc.runSchedule();
    expect(fake.sent.filter((s) => s.text.includes('📊'))).toHaveLength(1);
    const before = fake.sent.length;
    clock = at('2026-12-12', '08:50'); // thứ Bảy
    await svc.runSchedule();
    expect(fake.sent.length).toBe(before);
    svc.stop();
  });
});

describe('routes + MCP', () => {
  it('route nhân sự, cài đặt, tổng quan; MCP đọc được', async () => {
    const app = dailyOpsRoutes(ctx);
    const staff = (await (await app.request('/staff')).json()) as DopsStaff[];
    expect(staff).toHaveLength(14);
    expect(JSON.stringify(staff)).not.toContain('tgChatId');
    const patch = await app.request('/staff/thu', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Content lead' }) });
    expect(((await patch.json()) as DopsStaff).title).toBe('Content lead');
    const code = await app.request('/staff/thu/link-code', { method: 'POST' });
    expect(((await code.json()) as DopsStaff).linkCode).toMatch(/^[A-Z0-9]{6}$/);
    const bad = await app.request('/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ checkinBy: '9h' }) });
    expect(bad.status).toBe(400);
    const s = (await (await app.request('/settings')).json()) as { checkoutBy: string };
    expect(s.checkoutBy).toBe('21:00');
    const o = (await (await app.request('/overview?date=2026-12-08')).json()) as DopsOverview;
    expect(o.rows).toHaveLength(14);
    const created = await app.request('/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'duy', name: 'Duy', team: 'Marketing' }) });
    expect(created.status).toBe(200);
    const tool = DAILY_OPS_TOOLS.find((t) => t.name === 'daily_ops_hom_nay')!;
    const r = (await tool.run(ctx, { date: '2026-12-08' } as never)) as DopsOverview;
    expect(r.counts.active).toBe(15);
  });
});
