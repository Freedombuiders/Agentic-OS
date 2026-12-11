// Phần lịch chung của bot Telegram: xem lịch, tạo lịch bằng một dòng chữ, thẻ xác nhận, việc chuẩn bị, huỷ lịch,
// gắn nhóm Telegram chung (/nhomlich). Lịch lưu và đồng bộ Google ở calendar.ts.
import { DOPS_EVENT_KINDS, type DopsEvent, type DopsEventKind } from '@aios/shared';
import { parseEventText, parsePrepLine } from './calendar-parse.js';
import { KIND_ICON, KIND_LABEL } from './calendar-store.js';
import { eventWhen, type CalendarService } from './calendar.js';
import { esc } from './report.js';
import type { DopsStore, StaffFull } from './store.js';
import type { InlineKeyboard, TgCallback, TgMessage, TgSender } from './telegram.js';
import { addDays, localNow, localToIso, viDate } from './time.js';

export const CAL_BTN = '🗓 Lịch';

interface CalDraft {
  title: string;
  date: string;
  endDate: string | null;
  startMin: number | null;
  endMin: number | null;
  kind: DopsEventKind;
  attendees: string[];
  guests: string[];
  location: string;
  msgId: number | null;
}

const short = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export const CAL_EXAMPLES = [
  'Zoom tư vấn DN An Phát 15/12 14h-15h với thầy Trọng, Doan',
  'Bootcamp tháng 2 26-28/2 cả công ty',
  'Kiểm máy khách anh Minh mai 20h, Cường',
  'Họp giao ban thứ 2 tuần sau 8h30',
];

export class CalendarBot {
  constructor(
    private readonly store: DopsStore,
    private readonly svc: CalendarService,
    private readonly tg: TgSender,
    private readonly now: () => Date,
  ) {}

  private tz = () => this.store.settings().tz;
  private today = () => localNow(this.now(), this.tz()).date;

  // ======================= xem lịch =======================
  async show(s: StaffFull, chat: string) {
    const today = this.today();
    const lines = [`🗓 <b>Lịch của ${esc(s.name)}: 7 ngày tới</b>`];
    const mine: DopsEvent[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const evs = this.svc.dayOf(s.id, d).filter((e) => !mine.some((m) => m.id === e.id));
      if (!evs.length) continue;
      lines.push('', `<b>${esc(viDate(d))}</b>`);
      for (const e of evs) lines.push(`• ${this.svc.line(e)}`);
      mine.push(...evs);
    }
    if (!mine.length) lines.push('', 'Chưa có lịch nào của bạn trong 7 ngày tới.');
    const rows: InlineKeyboard = mine.slice(0, 8).map((e) => [{ text: `🔎 ${short(`${localNow(new Date(e.start), this.tz()).date.slice(8, 10)}/${localNow(new Date(e.start), this.tz()).date.slice(5, 7)} ${e.title}`)}`, callback_data: `cal:v:${e.id}` }]);
    rows.push([{ text: '➕ Tạo lịch', callback_data: 'cal:new' }, { text: '🏢 Lịch cả đội', callback_data: 'cal:all' }]);
    await this.tg.send(chat, lines.join('\n'), { inline_keyboard: rows });
  }

  async showAll(chat: string) {
    const tz = this.tz();
    const today = this.today();
    const evs = this.svc.cal.between(localToIso(today, 0, tz), localToIso(addDays(today, 14), 0, tz));
    const lines = [`🏢 <b>Lịch cả đội: 14 ngày tới</b> (${evs.length})`];
    let cur = '';
    for (const e of evs) {
      const d = localNow(new Date(e.start), tz).date;
      const day = d < today ? today : d;
      if (day !== cur) {
        cur = day;
        lines.push('', `<b>${esc(viDate(day))}</b>`);
      }
      lines.push(`• ${this.svc.line(e)}`);
    }
    if (!evs.length) lines.push('', 'Chưa có lịch nào.');
    const rows: InlineKeyboard = evs.slice(0, 10).map((e) => [{ text: `🔎 ${short(`${localNow(new Date(e.start), tz).date.slice(8, 10)}/${localNow(new Date(e.start), tz).date.slice(5, 7)} ${e.title}`)}`, callback_data: `cal:v:${e.id}` }]);
    rows.push([{ text: '➕ Tạo lịch', callback_data: 'cal:new' }]);
    await this.tg.send(chat, lines.join('\n').slice(0, 3900), { inline_keyboard: rows });
  }

  private canEdit(s: StaffFull, e: DopsEvent) {
    return this.svc.canSchedule(s) || e.createdBy === s.id;
  }

  private viewKb(s: StaffFull, e: DopsEvent): InlineKeyboard {
    const rows: InlineKeyboard = [];
    const edit = this.canEdit(s, e);
    for (const p of e.prep) {
      if (edit || p.ownerId === s.id) rows.push([{ text: `${p.done ? '✅' : '⬜'} ${short(p.label, 36)}`, callback_data: `cal:x:${p.id}` }]);
    }
    const act: InlineKeyboard[number] = [];
    if (edit && e.status === 'confirmed') act.push({ text: '➕ Việc chuẩn bị', callback_data: `cal:pa:${e.id}` });
    if (edit && e.status === 'confirmed') act.push({ text: '🗑 Huỷ lịch', callback_data: `cal:del:${e.id}` });
    if (act.length) rows.push(act);
    if (edit && e.status === 'confirmed' && Date.parse(e.end) > this.now().getTime()) rows.push([{ text: '🔔 Nhắc lại cho mọi người', callback_data: `cal:rs:${e.id}` }]);
    if (e.htmlLink) rows.push([{ text: '📅 Mở Google Calendar', url: e.htmlLink }]);
    return rows;
  }

  async view(s: StaffFull, chat: string, id: number, msgId: number | null = null) {
    const e = this.svc.cal.getEvent(id);
    if (!e) {
      await this.tg.send(chat, 'Không thấy lịch này (có thể đã bị xoá).');
      return;
    }
    const head = e.status === 'cancelled' ? '❌ <b>Lịch đã huỷ</b>' : undefined;
    const text = this.svc.card(e, head);
    if (msgId) await this.tg.edit(chat, msgId, text, { inline_keyboard: this.viewKb(s, e) });
    else await this.tg.send(chat, text, { inline_keyboard: this.viewKb(s, e) });
  }

  // ======================= tạo lịch =======================
  async startNew(s: StaffFull, chat: string, text = '') {
    if (text.trim().length > 3) return this.fromText(s, chat, text);
    this.store.setSession(s.tgUserId!, 'cal_text');
    const own = this.svc.canSchedule(s) ? '' : '\n<i>Bạn tạo được lịch riêng. Lịch chung (tư vấn, Zoom thầy, sự kiện) do quản lý và người được giao tạo.</i>';
    await this.tg.send(
      chat,
      `🗓 <b>Gõ lịch trong một dòng</b>: việc gì, ngày, giờ, ai tham gia, link (nếu có).\nVí dụ:\n${CAL_EXAMPLES.map((x) => `<i>${esc(x)}</i>`).join('\n')}${own}\nGõ /huy để thôi.`,
    );
  }

  /** Đọc dòng chữ thành bản nháp và hiện thẻ xác nhận. */
  async fromText(s: StaffFull, chat: string, text: string) {
    const l = localNow(this.now(), this.tz());
    const staff = this.store.listStaff({ activeOnly: true }).map((x) => ({ id: x.id, name: x.name }));
    const p = parseEventText(text, { today: l.date, nowMin: l.minutes, staff });
    if (!p.date) {
      this.store.setSession(s.tgUserId!, 'cal_text');
      await this.tg.send(chat, 'Chưa thấy <b>ngày</b> của lịch. Gõ lại cả dòng, có ngày (vd. <code>15/12</code>, <code>mai</code>, <code>thứ 5</code>) và giờ (vd. <code>14h</code>).');
      return;
    }
    const sched = this.svc.canSchedule(s);
    const d: CalDraft = {
      title: p.title,
      date: p.date,
      endDate: p.endDate,
      startMin: p.endDate ? null : p.startMin,
      endMin: p.endDate ? null : p.endMin,
      kind: sched ? p.kind : 'rieng',
      attendees: p.attendees.length ? p.attendees : [s.id],
      guests: p.guests,
      location: p.location,
      msgId: null,
    };
    if (!d.attendees.includes(s.id)) d.attendees.push(s.id); // người tạo cũng dự (bỏ chọn được ở nút Người tham gia)
    d.msgId = await this.tg.send(chat, this.draftText(d), { inline_keyboard: this.draftKb(s, d) });
    this.store.setSession(s.tgUserId!, 'cal_confirm', d);
  }

  private draftEvent(d: CalDraft) {
    const t = this.svc.timesOf({ date: d.date, endDate: d.endDate, allDay: d.startMin === null, startMin: d.startMin, endMin: d.endMin });
    return t;
  }

  private draftText(d: CalDraft): string {
    const names = new Map(this.store.listStaff().map((x) => [x.id, x.name]));
    const when = eventWhen(this.draftEvent(d), this.tz());
    const lines = [
      '🗓 <b>Kiểm lại lịch trước khi lưu</b>',
      `${KIND_ICON[d.kind]} <b>${esc(d.title)}</b>`,
      `🕒 ${esc(when)}${d.startMin !== null && d.endMin === null ? ' <i>(mặc định 1 giờ)</i>' : ''}`,
      `🏷 ${esc(KIND_LABEL[d.kind])}`,
      `👥 ${d.attendees.length ? d.attendees.map((id) => esc(names.get(id) ?? id)).join(', ') : '(chưa chọn)'}`,
    ];
    if (d.guests.length) lines.push(`✉️ ${d.guests.map(esc).join(', ')}`);
    if (d.location) lines.push(`📍 ${esc(d.location)}`);
    const noMail = d.attendees.filter((id) => !this.store.getStaff(id)?.config.email).map((id) => names.get(id) ?? id);
    if (noMail.length && this.svc.status().connected) lines.push(`<i>Chưa có email nên chỉ nhắc qua Telegram: ${noMail.map(esc).join(', ')}</i>`);
    lines.push('', '<i>Sai ngày giờ hoặc tên? Gõ lại cả dòng, bot đọc lại.</i>');
    return lines.join('\n');
  }

  private draftKb(s: StaffFull, d: CalDraft): InlineKeyboard {
    const rows: InlineKeyboard = [];
    if (this.svc.canSchedule(s)) rows.push([{ text: `🏷 Đổi loại: ${KIND_LABEL[d.kind]}`, callback_data: 'cal:k' }]);
    rows.push([{ text: `👥 Người tham gia (${d.attendees.length})`, callback_data: 'cal:p' }]);
    rows.push([{ text: '✅ Lưu lịch', callback_data: 'cal:ok' }, { text: '✖ Huỷ', callback_data: 'cal:no' }]);
    return rows;
  }

  private peopleKb(d: CalDraft): InlineKeyboard {
    const staff = this.store.listStaff({ activeOnly: true });
    const rows: InlineKeyboard = [];
    for (let i = 0; i < staff.length; i += 2)
      rows.push(staff.slice(i, i + 2).map((x) => ({ text: `${d.attendees.includes(x.id) ? '✅' : '⬜'} ${short(x.name, 18)}`, callback_data: `cal:pt:${x.id}` })));
    rows.push([{ text: '👥 Cả đội', callback_data: 'cal:pt:*' }, { text: 'Xong ➡️', callback_data: 'cal:pd' }]);
    return rows;
  }

  // ======================= tin chữ trong các bước lịch =======================
  async onText(s: StaffFull, chat: string, state: string, data: Record<string, unknown>, text: string): Promise<boolean> {
    if (state === 'cal_text' || state === 'cal_confirm') {
      await this.fromText(s, chat, text);
      return true;
    }
    if (state === 'cal_prep') {
      const eventId = Number(data.eventId);
      const e = this.svc.cal.getEvent(eventId);
      this.store.setSession(s.tgUserId!, 'idle');
      if (!e) return true;
      const staff = this.store.listStaff({ activeOnly: true }).map((x) => ({ id: x.id, name: x.name }));
      const lines = text.split('\n').map((x) => x.trim()).filter((x) => x.length > 1).slice(0, 10);
      const added = lines.map((line) => {
        const p = parsePrepLine(line, staff);
        return this.svc.addPrep(eventId, p.label.slice(0, 160), p.ownerId ?? s.id);
      });
      // Báo người được giao chuẩn bị (trừ chính người gõ).
      const tz = this.tz();
      for (const p of added) {
        const owner = p.ownerId ? this.store.getStaff(p.ownerId) : null;
        if (!owner?.tgChatId || owner.id === s.id) continue;
        await this.tg
          .send(owner.tgChatId, `🧰 <b>${esc(s.name)}</b> giao bạn chuẩn bị cho lịch <b>${esc(e.title)}</b> (${esc(eventWhen(e, tz))}):\n⬜ ${esc(p.label)}\nViệc này sẽ có sẵn trong check-in các ngày tới cho tới khi tick xong.`, {
            inline_keyboard: [[{ text: '🔎 Xem lịch', callback_data: `cal:v:${e.id}` }]],
          })
          .catch(() => null);
      }
      await this.tg.send(chat, `Đã thêm ${added.length} việc chuẩn bị.`);
      await this.view(s, chat, eventId);
      return true;
    }
    return false;
  }

  // ======================= nút bấm =======================
  async onCallback(q: TgCallback, s: StaffFull, chat: string, msgId: number | null, act: string, arg: string | undefined) {
    const uid = s.tgUserId!;
    if (act === 'new') {
      await this.tg.answer(q.id);
      return this.startNew(s, chat);
    }
    if (act === 'all') {
      await this.tg.answer(q.id);
      return this.showAll(chat);
    }
    if (act === 'me') {
      await this.tg.answer(q.id);
      return this.show(s, chat);
    }
    if (act === 'v') {
      await this.tg.answer(q.id);
      return this.view(s, chat, Number(arg));
    }
    if (act === 'x') {
      const prep = this.svc.cal.getPrep(Number(arg));
      const e = prep ? this.svc.cal.getEvent(prep.eventId) : null;
      if (!prep || !e || !(this.canEdit(s, e) || prep.ownerId === s.id)) {
        await this.tg.answer(q.id, 'Không đổi được việc này.');
        return;
      }
      this.svc.setPrepDone(prep.id, !prep.done);
      this.syncTodayPlan(prep.ownerId, prep.id, !prep.done);
      await this.tg.answer(q.id, !prep.done ? 'Đã đánh dấu xong' : 'Đã bỏ đánh dấu');
      return this.view(s, chat, e.id, msgId);
    }
    if (act === 'pa') {
      const e = this.svc.cal.getEvent(Number(arg));
      if (!e || !this.canEdit(s, e)) {
        await this.tg.answer(q.id, 'Bạn không sửa được lịch này.');
        return;
      }
      this.store.setSession(uid, 'cal_prep', { eventId: e.id });
      await this.tg.answer(q.id);
      await this.tg.send(chat, `🧰 Gõ <b>việc chuẩn bị</b> cho "${esc(e.title)}", mỗi dòng một việc, kèm người phụ trách sau dấu gạch:\n<i>Thuê hội trường - Chị Nương\nGửi link Zoom cho khách - Doan\nKiểm máy chiếu - Cường</i>\nKhông ghi người thì giao cho bạn.`);
      return;
    }
    if (act === 'rs') {
      const e = this.svc.cal.getEvent(Number(arg));
      if (!e || !this.canEdit(s, e)) {
        await this.tg.answer(q.id, 'Bạn không nhắc lại được lịch này.');
        return;
      }
      // Bấm nhiều lần liền: chỉ gửi một lần mỗi 2 phút.
      if (!this.store.markSent(`resend:${e.id}:${Math.floor(this.now().getTime() / 120_000)}`)) {
        await this.tg.answer(q.id, 'Vừa nhắc xong, đợi 2 phút rồi bấm lại.');
        return;
      }
      await this.tg.answer(q.id, 'Đang gửi…');
      try {
        const r = await this.svc.resend(e.id, { telegram: true, email: false }, s.name);
        const lines = [`🔔 Đã nhắc lại <b>${esc(e.title)}</b>: ${r.sent} người nhận.`];
        if (r.failed.length) lines.push(`❌ Lỗi: ${r.failed.map((f) => `${esc(f.name)} (${esc(f.error)})`).join(', ')}`);
        if (r.unlinked.length) lines.push(`⏳ Chưa nối bot nên chưa nhận: ${r.unlinked.map(esc).join(', ')}`);
        await this.tg.send(chat, lines.join('\n'));
      } catch (err) {
        await this.tg.send(chat, `Không nhắc lại được: ${esc((err as Error).message)}`);
      }
      return;
    }
    if (act === 'del') {
      const e = this.svc.cal.getEvent(Number(arg));
      if (!e || !this.canEdit(s, e)) {
        await this.tg.answer(q.id, 'Bạn không huỷ được lịch này.');
        return;
      }
      await this.tg.answer(q.id);
      await this.tg.send(chat, `Huỷ lịch <b>${esc(e.title)}</b> (${esc(eventWhen(e, this.tz()))})? Người tham gia sẽ được báo, lịch trên Google Calendar bị xoá.`, {
        inline_keyboard: [[{ text: '🗑 Huỷ lịch này', callback_data: `cal:dy:${e.id}` }, { text: 'Không', callback_data: 'cal:dn' }]],
      });
      return;
    }
    if (act === 'dy') {
      const e = this.svc.cal.getEvent(Number(arg));
      if (!e || !this.canEdit(s, e)) {
        await this.tg.answer(q.id, 'Bạn không huỷ được lịch này.');
        return;
      }
      await this.svc.cancel(e.id, s, s.name);
      await this.tg.answer(q.id, 'Đã huỷ lịch');
      if (msgId) await this.tg.edit(chat, msgId, `❌ Đã huỷ lịch <b>${esc(e.title)}</b>.`);
      return;
    }
    if (act === 'dn') {
      await this.tg.answer(q.id, 'Giữ nguyên lịch');
      return;
    }

    // --- các nút của thẻ xác nhận ---
    const sess = this.store.session<CalDraft>(uid);
    if (sess.state !== 'cal_confirm') {
      await this.tg.answer(q.id, 'Bản nháp này đã lưu hoặc đã huỷ.');
      return;
    }
    const d = sess.data;
    if (act === 'k' && this.svc.canSchedule(s)) {
      d.kind = DOPS_EVENT_KINDS[(DOPS_EVENT_KINDS.indexOf(d.kind) + 1) % DOPS_EVENT_KINDS.length]!;
      this.store.setSession(uid, 'cal_confirm', d);
      await this.tg.answer(q.id, KIND_LABEL[d.kind]);
      if (msgId) await this.tg.edit(chat, msgId, this.draftText(d), { inline_keyboard: this.draftKb(s, d) });
      return;
    }
    if (act === 'p') {
      await this.tg.answer(q.id);
      if (msgId) await this.tg.edit(chat, msgId, `${this.draftText(d)}\n\n<b>Chọn người tham gia:</b>`, { inline_keyboard: this.peopleKb(d) });
      return;
    }
    if (act === 'pt') {
      if (arg === '*') {
        const all = this.store.listStaff({ activeOnly: true }).map((x) => x.id);
        d.attendees = d.attendees.length === all.length ? [s.id] : all;
      } else if (arg) d.attendees = d.attendees.includes(arg) ? d.attendees.filter((x) => x !== arg) : [...d.attendees, arg];
      this.store.setSession(uid, 'cal_confirm', d);
      await this.tg.answer(q.id);
      if (msgId) await this.tg.edit(chat, msgId, `${this.draftText(d)}\n\n<b>Chọn người tham gia:</b>`, { inline_keyboard: this.peopleKb(d) });
      return;
    }
    if (act === 'pd') {
      await this.tg.answer(q.id);
      if (msgId) await this.tg.edit(chat, msgId, this.draftText(d), { inline_keyboard: this.draftKb(s, d) });
      return;
    }
    if (act === 'no') {
      this.store.setSession(uid, 'idle');
      await this.tg.answer(q.id, 'Đã huỷ');
      if (msgId) await this.tg.edit(chat, msgId, '✖ Đã huỷ bản nháp lịch.');
      return;
    }
    if (act === 'ok') {
      if (!d.attendees.length) {
        await this.tg.answer(q.id, 'Chọn ít nhất 1 người tham gia.');
        return;
      }
      this.store.setSession(uid, 'idle');
      await this.tg.answer(q.id, 'Đã lưu');
      const t = this.draftEvent(d);
      const e = await this.svc.create(
        { googleId: null, kind: this.svc.canSchedule(s) ? d.kind : 'rieng', title: d.title, ...t, location: d.location, description: '', attendees: d.attendees, guests: d.guests, createdBy: s.id, source: 'telegram', status: 'confirmed', htmlLink: null },
        [],
        s,
      );
      const g = this.svc.status();
      const where = g.connected ? 'Đã đưa lên Google Calendar và mời người có email.' : 'Google Calendar chưa nối: lịch lưu trên AIOS và vẫn nhắc qua Telegram.';
      if (msgId) await this.tg.edit(chat, msgId, this.svc.card(e, `✅ <b>Đã lưu lịch.</b> ${where}`));
      await this.tg.send(chat, 'Thêm việc cần chuẩn bị cho lịch này? Việc sẽ vào check-in của người phụ trách và được nhắc tới khi xong.', {
        inline_keyboard: [[{ text: '➕ Việc chuẩn bị', callback_data: `cal:pa:${e.id}` }, { text: 'Không cần', callback_data: 'cal:dn' }]],
      });
      return;
    }
    await this.tg.answer(q.id);
  }

  /** Tick việc chuẩn bị từ thẻ lịch: cập nhật luôn việc tương ứng trong "Hôm nay" của người phụ trách. */
  private syncTodayPlan(ownerId: string | null, prepId: number, done: boolean) {
    if (!ownerId) return;
    const date = this.today();
    const day = this.store.getDay(ownerId, date);
    if (!day?.plan.some((i) => i.ref === prepId)) return;
    this.store.saveDay(ownerId, date, { plan: day.plan.map((i) => (i.ref === prepId ? { ...i, done } : i)) });
  }

  // ======================= nhóm Telegram chung =======================
  /** Tin trong nhóm: chỉ nhận /nhomlich và /bonhomlich từ người đã liên kết và được tạo lịch chung. */
  async onGroup(m: TgMessage) {
    const cmd = (m.text ?? '').trim().split(/\s+/)[0]?.toLowerCase().replace(/@.*$/, '') ?? '';
    if (cmd !== '/nhomlich' && cmd !== '/bonhomlich') return;
    const s = m.from ? this.store.staffByTelegram(String(m.from.id)) : null;
    const chat = String(m.chat.id);
    if (!s || !this.svc.canSchedule(s)) {
      await this.tg.send(chat, 'Chỉ quản lý hoặc người được giao tạo lịch chung (đã liên kết bot) mới gắn được nhóm.').catch(() => null);
      return;
    }
    if (cmd === '/bonhomlich') {
      this.svc.cal.setGroup(null, null);
      this.store.audit(s.name, 'calendar.group.clear', chat);
      await this.tg.send(chat, 'Đã bỏ gắn nhóm này. Lịch chung sẽ không đăng vào đây nữa.').catch(() => null);
      return;
    }
    this.svc.cal.setGroup(chat, m.chat.title ?? null);
    this.store.audit(s.name, 'calendar.group.set', `${chat} ${m.chat.title ?? ''}`);
    const kinds = this.svc.cal.settings().groupKinds.map((k) => KIND_LABEL[k]).join(', ');
    await this.tg.send(chat, `✅ Nhóm này sẽ nhận lịch chung: lịch mới, đổi giờ, huỷ và các mốc nhắc của: ${esc(kinds)}.\nĐổi loại lịch đăng nhóm ở AIOS › Daily Ops › Cài đặt.`).catch(() => null);
  }

  // ======================= cho check-in =======================
  /** Việc chuẩn bị chưa xong của người này cho các lịch trong 7 ngày tới (kể cả hôm nay). */
  prepItems(s: StaffFull): { label: string; ref: number }[] {
    const tz = this.tz();
    const nowIso = this.now().toISOString();
    const to = localToIso(addDays(this.today(), 8), 0, tz);
    return this.svc.cal.openPrepFor(s.id, nowIso, to).map(({ prep, event }) => {
      const d = localNow(new Date(event.start), tz).date;
      return { label: `🧰 ${prep.label} · ${short(event.title, 30)} ${d.slice(8, 10)}/${d.slice(5, 7)}`.slice(0, 160), ref: prep.id };
    });
  }

  morningSection(date: string): string[] {
    return this.svc.morningSection(date);
  }

  /** Dòng "Lịch hôm nay" cho tin check-in. */
  todayLines(s: StaffFull, date: string): string[] {
    const evs = this.svc.dayOf(s.id, date);
    if (!evs.length) return [];
    return ['', '🗓 <b>Lịch hôm nay</b>', ...evs.map((e) => `• ${this.svc.line(e)}`)];
  }
}

