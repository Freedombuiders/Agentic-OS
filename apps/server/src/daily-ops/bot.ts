// Hội thoại của bot Telegram Daily Ops: liên kết tài khoản, check-in, việc trong ngày, bằng chứng, báo nghẽn, check-out.
// Mỗi người một trạng thái (bảng dops_sessions). Nút bấm dùng inline keyboard; số liệu gõ tay.
import type { DopsPlanItem } from '@aios/shared';
import { CAL_BTN, CalendarBot } from './bot-calendar.js';
import type { CalendarService } from './calendar.js';
import { esc, eveningText, isPeriodicDay, monthToDate, morningText } from './report.js';
import type { DopsStore, StaffFull } from './store.js';
import type { InlineKeyboard, ReplyMarkup, TgCallback, TgMessage, TgSender, TgUpdate } from './telegram.js';
import { splitMessage } from './telegram.js';
import { localNow, toMinutes, viDate, viTime, workDate } from './time.js';

const BTN = { in: '🟢 Check-in', out: '🔴 Check-out', today: '📋 Hôm nay', block: '⚠️ Báo nghẽn', report: '📊 Báo cáo đội', help: '❓ Hướng dẫn' };

const mainKeyboard = (s: StaffFull): ReplyMarkup => ({
  keyboard: [
    [{ text: BTN.in }, { text: BTN.out }],
    [{ text: BTN.today }, { text: BTN.block }],
    s.isManager ? [{ text: CAL_BTN }, { text: BTN.report }, { text: BTN.help }] : [{ text: CAL_BTN }, { text: BTN.help }],
  ],
  resize_keyboard: true,
  is_persistent: true,
});

const short = (s: string, n = 44) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const pid = () => Math.random().toString(36).slice(2, 10);

/** Đọc số người gõ: 4 · 12,5 · 1.200.000 · 85% · 1tr2 không nhận. Trả null nếu không phải số. */
export function parseNum(raw: string): number | null {
  let t = raw.trim().replace(/\s+/g, '').replace(/%$/, '');
  if (!t) return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // 1.200.000
  else if (/^-?\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, ''); // 1,200,000
  t = t.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

interface CiDraft {
  date: string;
  items: { label: string; source: DopsPlanItem['source']; sel: boolean; prio: boolean; ref?: number }[];
  msgId: number | null;
  edit: boolean;
}
interface CoDraft {
  date: string;
  plan: DopsPlanItem[];
  metrics: Record<string, number>;
  mkeys: string[];
  mIdx: number;
  result: string;
  msgId: number | null;
}

export class DopsBot {
  private codeTries = new Map<string, { n: number; at: number }>();
  /** Phần lịch chung (null khi chạy không có lịch, vd. test cũ). */
  readonly cal: CalendarBot | null;

  constructor(
    private readonly store: DopsStore,
    private readonly tg: TgSender,
    private readonly now: () => Date = () => new Date(),
    calSvc: CalendarService | null = null,
  ) {
    this.cal = calSvc ? new CalendarBot(store, calSvc, tg, now) : null;
  }

  private tz = () => this.store.settings().tz;
  private today = () => workDate(this.now(), this.tz());

  async handle(u: TgUpdate): Promise<void> {
    if (u.callback_query) return this.onCallback(u.callback_query);
    if (u.message) return this.onMessage(u.message);
  }

  // ======================= tin nhắn =======================
  private async onMessage(m: TgMessage): Promise<void> {
    if (!m.from || m.from.is_bot) return;
    if (m.chat.type === 'group' || m.chat.type === 'supergroup') return this.cal?.onGroup(m);
    if (m.chat.type !== 'private') return;
    const uid = String(m.from.id);
    const chat = String(m.chat.id);
    const text = (m.text ?? '').trim();
    const staff = this.store.staffByTelegram(uid);

    if (!staff) return this.onUnlinked(m, uid, chat, text);
    if (!staff.active) {
      await this.tg.send(chat, 'Tài khoản của bạn đang tạm ngừng trong Daily Ops. Liên hệ quản lý nếu cần mở lại.');
      return;
    }
    // Chat id có thể đổi (xoá chat rồi mở lại): giữ bản mới nhất.
    if (staff.tgChatId !== chat) this.store.link(staff.id, { userId: uid, chatId: chat, username: m.from.username ?? null, name: this.fullName(m.from) });

    const cmd = text.split(/\s+/)[0]?.toLowerCase() ?? '';
    if (cmd === '/start' || cmd === '/menu') return this.welcome(staff, chat);
    if (cmd === '/huy' || cmd === '/cancel') {
      this.store.setSession(uid, 'idle');
      await this.tg.send(chat, 'Đã huỷ thao tác đang làm.', mainKeyboard(staff));
      return;
    }
    if (cmd === '/checkin' || text === BTN.in) return this.startCheckin(staff, chat);
    if (cmd === '/checkout' || text === BTN.out) return this.startCheckout(staff, chat);
    if (cmd === '/homnay' || text === BTN.today) return this.showToday(staff, chat);
    if (cmd === '/nghen' || text === BTN.block) return this.startBlocker(staff, chat);
    if (cmd === '/huongdan' || cmd === '/help' || text === BTN.help) return this.help(staff, chat);
    if (cmd === '/nghi') return this.markOff(staff, chat, text.slice(5).trim());
    if ((cmd === '/baocao' || text === BTN.report) && staff.isManager) return this.sendReport(chat, 'evening');
    if (cmd === '/sang' && staff.isManager) return this.sendReport(chat, 'morning');
    if (this.cal && (cmd === '/lich' || cmd === '/taolich')) {
      const rest = text.slice(cmd.length).trim();
      return rest || cmd === '/taolich' ? this.cal.startNew(staff, chat, rest) : this.cal.show(staff, chat);
    }
    if (this.cal && text === CAL_BTN) return this.cal.show(staff, chat);

    const sess = this.store.session<Record<string, unknown>>(uid);
    switch (sess.state) {
      case 'ci_add':
        return this.ciAddText(staff, chat, text, sess.data as unknown as CiDraft);
      case 'ci_expect':
        return this.ciFinish(staff, chat, sess.data as unknown as CiDraft, text);
      case 'dy_add':
        return this.dyAddText(staff, chat, text);
      case 'co_metric':
        return this.coMetricText(staff, chat, text, sess.data as unknown as CoDraft);
      case 'co_result':
        return this.coResultText(staff, chat, text, sess.data as unknown as CoDraft);
      case 'bl_text':
        return this.blText(staff, chat, text);
      case 'cal_text':
      case 'cal_confirm':
      case 'cal_prep':
        if (this.cal && (await this.cal.onText(staff, chat, sess.state, sess.data, text))) return;
        break;
    }
    const url = text.match(/https?:\/\/\S+/)?.[0];
    if (url) return this.evidenceAsk(staff, chat, url);
    await this.tg.send(chat, 'Chọn một nút bên dưới: Check-in, Check-out, Hôm nay hoặc Báo nghẽn. Dán link vào đây để gắn bằng chứng cho một việc.', mainKeyboard(staff));
  }

  private fullName(u: { first_name?: string; last_name?: string; username?: string }) {
    return [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || 'Telegram';
  }

  private async onUnlinked(m: TgMessage, uid: string, chat: string, text: string) {
    const code = (text.startsWith('/start') ? text.slice(6) : text).trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      await this.tg.send(chat, 'Chào bạn. Để dùng Daily Ops, gửi <b>mã liên kết 6 ký tự</b> quản lý đưa cho bạn (ví dụ <code>K7P2QX</code>).');
      return;
    }
    const t = this.codeTries.get(uid);
    const nowMs = this.now().getTime();
    if (t && nowMs - t.at < 15 * 60_000 && t.n >= 5) {
      await this.tg.send(chat, 'Bạn nhập sai mã nhiều lần. Thử lại sau 15 phút hoặc xin quản lý mã mới.');
      return;
    }
    const staff = this.store.staffByCode(code);
    if (!staff) {
      this.codeTries.set(uid, { n: (t && nowMs - t.at < 15 * 60_000 ? t.n : 0) + 1, at: nowMs });
      await this.tg.send(chat, 'Mã không đúng hoặc đã dùng. Kiểm tra lại, hoặc xin quản lý mã mới ở AIOS › Daily Ops › Nhân sự.');
      return;
    }
    this.codeTries.delete(uid);
    const linked = this.store.link(staff.id, { userId: uid, chatId: chat, username: m.from?.username ?? null, name: this.fullName(m.from ?? {}) });
    await this.welcome(linked, chat, true);
  }

  private async welcome(s: StaffFull, chat: string, first = false) {
    const st = this.store.settings();
    const lines = [
      first ? `✅ Đã liên kết với <b>${esc(s.name)}</b> (${esc(s.title)}).` : `Chào <b>${esc(s.name)}</b>.`,
      '',
      `• Sáng trước <b>${st.checkinBy}</b>: bấm ${BTN.in}, chọn việc hôm nay và 1–3 việc ưu tiên.`,
      `• Trong ngày: bấm ${BTN.today} để tick việc xong; dán link vào đây để gắn bằng chứng; kẹt thì bấm ${BTN.block}.`,
      `• Tối trước <b>${st.checkoutBy}</b>: bấm ${BTN.out}, tick việc xong và điền ${s.config.metrics.filter((x) => x.cadence === 'daily').length || 1} con số.`,
      `• Nghỉ: gõ <code>/nghi lý do</code>. Huỷ thao tác đang làm: <code>/huy</code>.`,
      `• Lịch: bấm ${CAL_BTN} xem lịch của bạn và cả đội; tạo lịch bằng cách gõ <code>/lich</code> kèm một dòng, vd. <i>/lich Zoom tư vấn khách An Phát 15/12 14h với Doan</i>.`,
    ];
    await this.tg.send(chat, lines.join('\n'), mainKeyboard(s));
  }

  private async help(s: StaffFull, chat: string) {
    const st = this.store.settings();
    const daily = s.config.metrics.filter((x) => x.cadence === 'daily').map((x) => `• ${esc(x.label)}`);
    const periodic = s.config.metrics.filter((x) => x.cadence === 'periodic').map((x) => `• ${esc(x.label)}`);
    const wd = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const lines = [
      `<b>Việc hằng ngày của ${esc(s.name)}</b>`,
      ...s.config.tasks.map((t) => `• ${esc(t)}`),
      '',
      '<b>Số điền lúc check-out</b>',
      ...(daily.length ? daily : ['• (không có)']),
    ];
    if (periodic.length) lines.push('', `<b>Thêm vào các ngày ${st.periodicDays.map((d) => wd[d]).join(', ')}</b> (cộng dồn từ đầu tháng)`, ...periodic);
    if (s.config.kpis.length) lines.push('', '<b>KPI tháng</b>', ...s.config.kpis.map((k) => `• ${esc(k.label)}: ${esc(k.target)} (${k.weight}%${k.critical ? ', trọng yếu' : ''})`));
    lines.push('', `Chốt check-in ${st.checkinBy}, check-out ${st.checkoutBy}.`);
    await this.tg.send(chat, lines.join('\n'), mainKeyboard(s));
  }

  private async sendReport(chat: string, kind: 'morning' | 'evening') {
    const date = this.today();
    const text = kind === 'morning' ? morningText(this.store, date, this.cal?.morningSection(date) ?? []) : eveningText(this.store, date);
    for (const part of splitMessage(text)) await this.tg.send(chat, part);
  }

  private async markOff(s: StaffFull, chat: string, reason: string) {
    const date = this.today();
    this.store.saveDay(s.id, date, { offReason: reason || 'nghỉ' });
    this.store.setSession(s.tgUserId!, 'idle');
    await this.tg.send(chat, `Đã ghi ${esc(viDate(date))} là ngày nghỉ${reason ? ` (${esc(reason)})` : ''}. Bot sẽ không nhắc hôm nay. Đổi ý thì bấm ${BTN.in}.`, mainKeyboard(s));
  }

  // ======================= nút bấm =======================
  private async onCallback(q: TgCallback): Promise<void> {
    const uid = String(q.from.id);
    const staff = this.store.staffByTelegram(uid);
    const chat = q.message ? String(q.message.chat.id) : staff?.tgChatId ?? '';
    const data = q.data ?? '';
    if (!staff) {
      await this.tg.answer(q.id, 'Chưa liên kết tài khoản.');
      return;
    }
    const msgId = q.message?.message_id ?? null;
    const [ns, act, arg] = data.split(':');
    const sess = this.store.session<Record<string, unknown>>(uid);

    if (ns === 'go') {
      await this.tg.answer(q.id);
      if (act === 'ci') return this.startCheckin(staff, chat);
      if (act === 'co') return this.startCheckout(staff, chat);
      return;
    }
    if (ns === 'bl' && act === 'ok') return this.blResolve(q, staff, Number(arg));
    if (ns === 'dy') return this.dyCallback(q, staff, chat, msgId, act ?? '', arg);
    if (ns === 'ev') return this.evidencePick(q, staff, chat, act ?? '');
    if (ns === 'cal') {
      if (this.cal) return this.cal.onCallback(q, staff, chat, msgId, act ?? '', arg);
      await this.tg.answer(q.id);
      return;
    }

    const expect: Record<string, string[]> = { ci: ['ci_plan', 'ci_add', 'ci_prio', 'ci_expect'], co: ['co_done', 'co_metric', 'co_result', 'co_carry'], bl: ['bl_helper', 'bl_text'] };
    if (!expect[ns ?? '']?.includes(sess.state)) {
      await this.tg.answer(q.id, 'Bước này đã xong hoặc đã huỷ. Bấm lại nút ở menu bên dưới.');
      return;
    }
    if (ns === 'ci') return this.ciCallback(q, staff, chat, msgId, act ?? '', arg, sess.data as unknown as CiDraft, sess.state);
    if (ns === 'co') return this.coCallback(q, staff, chat, act ?? '', arg, sess.data as unknown as CoDraft, sess.state);
    if (ns === 'bl') return this.blHelper(q, staff, chat, act === 'h' ? (arg ?? '-') : '-');
  }

  // ======================= check-in =======================
  private async startCheckin(s: StaffFull, chat: string) {
    const date = this.today();
    const day = this.store.getDay(s.id, date);
    if (day?.offReason) this.store.saveDay(s.id, date, { offReason: null });
    let items: CiDraft['items'];
    if (day?.plan.length) {
      items = day.plan.map((i) => ({ label: i.label, source: i.source, sel: true, prio: i.priority }));
      for (const t of s.config.tasks) if (!items.some((i) => i.label === t)) items.push({ label: t, source: 'jd', sel: false, prio: false });
    } else {
      const prev = this.store.previousDay(s.id, date);
      const carry = (prev?.carry ?? []).filter((c) => !s.config.tasks.includes(c));
      items = [...carry.map((label) => ({ label, source: 'carry' as const, sel: true, prio: false })), ...s.config.tasks.map((label) => ({ label, source: 'jd' as const, sel: true, prio: false }))];
    }
    // Việc chuẩn bị cho lịch 7 ngày tới: tự vào danh sách (bản sửa lại thì để người dùng chọn).
    for (const p of this.cal?.prepItems(s) ?? []) {
      if (!items.some((i) => i.ref === p.ref)) items.push({ label: p.label, source: 'prep', sel: !day?.plan.length, prio: false, ref: p.ref });
    }
    const edit = !!day?.checkinAt;
    const draft: CiDraft = { date, items, msgId: null, edit };
    const head = edit
      ? `Bạn đã check-in lúc ${viTime(day!.checkinAt, this.tz())}. Sửa lại việc hôm nay:`
      : `🟢 <b>Check-in ${esc(viDate(date))}</b>\nBước 1/3: bỏ chọn việc không làm hôm nay, thêm việc khác nếu có.`;
    draft.msgId = await this.tg.send(chat, head, { inline_keyboard: this.ciPlanKb(draft) });
    this.store.setSession(s.tgUserId!, 'ci_plan', draft);
  }

  private ciPlanKb(d: CiDraft): InlineKeyboard {
    const rows: InlineKeyboard = d.items.map((it, i) => [{ text: `${it.sel ? '✅' : '⬜'} ${it.source === 'carry' ? '↪️ ' : ''}${short(it.label)}`, callback_data: `ci:t:${i}` }]);
    rows.push([{ text: '➕ Thêm việc', callback_data: 'ci:add' }, { text: 'Tiếp ➡️', callback_data: 'ci:next' }]);
    return rows;
  }
  private ciPrioKb(d: CiDraft): InlineKeyboard {
    const rows: InlineKeyboard = [];
    d.items.forEach((it, i) => {
      if (it.sel) rows.push([{ text: `${it.prio ? '⭐' : '▫️'} ${short(it.label)}`, callback_data: `ci:p:${i}` }]);
    });
    rows.push([{ text: 'Tiếp ➡️', callback_data: 'ci:pnext' }]);
    return rows;
  }

  private async ciCallback(q: TgCallback, s: StaffFull, chat: string, msgId: number | null, act: string, arg: string | undefined, d: CiDraft, state: string) {
    const uid = s.tgUserId!;
    const idx = Number(arg);
    if (act === 't' && state === 'ci_plan' && d.items[idx]) {
      d.items[idx]!.sel = !d.items[idx]!.sel;
      if (!d.items[idx]!.sel) d.items[idx]!.prio = false;
      this.store.setSession(uid, 'ci_plan', d);
      await this.tg.answer(q.id);
      if (msgId) await this.tg.edit(chat, msgId, `🟢 <b>Check-in ${esc(viDate(d.date))}</b>\nBước 1/3: bỏ chọn việc không làm hôm nay, thêm việc khác nếu có.`, { inline_keyboard: this.ciPlanKb(d) });
      return;
    }
    if (act === 'add' && state === 'ci_plan') {
      this.store.setSession(uid, 'ci_add', d);
      await this.tg.answer(q.id);
      await this.tg.send(chat, 'Gõ việc thêm, mỗi dòng một việc. Ví dụ:\n<i>Gọi lại khách anh Minh\nSửa landing gói 999k</i>');
      return;
    }
    if (act === 'next' && state === 'ci_plan') {
      if (!d.items.some((i) => i.sel)) {
        await this.tg.answer(q.id, 'Chọn ít nhất 1 việc.');
        return;
      }
      this.store.setSession(uid, 'ci_prio', d);
      await this.tg.answer(q.id);
      d.msgId = await this.tg.send(chat, 'Bước 2/3: chọn <b>1–3 việc ưu tiên</b> nhất hôm nay ⭐', { inline_keyboard: this.ciPrioKb(d) });
      this.store.setSession(uid, 'ci_prio', d);
      return;
    }
    if (act === 'p' && state === 'ci_prio' && d.items[idx]) {
      const it = d.items[idx]!;
      if (!it.prio && d.items.filter((i) => i.prio).length >= 3) {
        await this.tg.answer(q.id, 'Tối đa 3 việc ưu tiên.');
        return;
      }
      it.prio = !it.prio;
      this.store.setSession(uid, 'ci_prio', d);
      await this.tg.answer(q.id);
      if (msgId) await this.tg.edit(chat, msgId, 'Bước 2/3: chọn <b>1–3 việc ưu tiên</b> nhất hôm nay ⭐', { inline_keyboard: this.ciPrioKb(d) });
      return;
    }
    if (act === 'pnext' && state === 'ci_prio') {
      if (!d.items.some((i) => i.prio)) {
        await this.tg.answer(q.id, 'Chọn ít nhất 1 việc ưu tiên.');
        return;
      }
      this.store.setSession(uid, 'ci_expect', d);
      await this.tg.answer(q.id);
      await this.tg.send(chat, 'Bước 3/3: <b>kết quả dự kiến</b> hôm nay? Gõ 1 dòng.\n<i>Ví dụ: Đăng 4 bài, chốt lịch quay thứ Năm với thầy Trọng</i>', { inline_keyboard: [[{ text: 'Bỏ qua', callback_data: 'ci:skip' }]] });
      return;
    }
    if (act === 'skip' && state === 'ci_expect') {
      await this.tg.answer(q.id);
      return this.ciFinish(s, chat, d, '');
    }
    await this.tg.answer(q.id);
  }

  private async ciAddText(s: StaffFull, chat: string, text: string, d: CiDraft) {
    const add = text.split('\n').map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter((l) => l.length > 1).slice(0, 8);
    for (const label of add) if (!d.items.some((i) => i.label === label)) d.items.push({ label: label.slice(0, 160), source: 'extra', sel: true, prio: false });
    d.msgId = await this.tg.send(chat, `Đã thêm ${add.length} việc. Bước 1/3: kiểm lại danh sách rồi bấm Tiếp.`, { inline_keyboard: this.ciPlanKb(d) });
    this.store.setSession(s.tgUserId!, 'ci_plan', d);
  }

  private async ciFinish(s: StaffFull, chat: string, d: CiDraft, expected: string) {
    const st = this.store.settings();
    const old = this.store.getDay(s.id, d.date);
    const keep = new Map((old?.plan ?? []).map((i) => [i.label, i]));
    const plan: DopsPlanItem[] = d.items
      .filter((i) => i.sel)
      .map((i) => {
        const k = keep.get(i.label);
        return { id: k?.id ?? pid(), label: i.label, source: i.source, priority: i.prio, done: k?.done ?? false, evidence: k?.evidence ?? null, ...(i.ref !== undefined ? { ref: i.ref } : {}) };
      });
    const nowIso = this.now().toISOString();
    const l = localNow(this.now(), st.tz);
    const first = !old?.checkinAt;
    const lateIn = first ? l.date === d.date && l.minutes > toMinutes(st.checkinBy) : !!old?.lateIn;
    const day = this.store.saveDay(s.id, d.date, {
      plan,
      expected: expected.slice(0, 300) || old?.expected || '',
      ...(first ? { checkinAt: nowIso, lateIn } : {}),
      offReason: null,
    });
    this.store.setSession(s.tgUserId!, 'idle');
    const pr = plan.filter((i) => i.priority);
    const lines = [
      first ? `✅ Đã check-in lúc <b>${l.hhmm}</b>${lateIn ? ` (sau ${st.checkinBy})` : ''}.` : '✅ Đã cập nhật việc hôm nay.',
      `Hôm nay ${plan.length} việc. Ưu tiên:`,
      ...pr.map((i) => `⭐ ${esc(i.label)}`),
    ];
    if (day.expected) lines.push(`🎯 ${esc(day.expected)}`);
    lines.push(...(this.cal?.todayLines(s, d.date) ?? []));
    lines.push('', `Xong việc nào thì bấm ${BTN.today} để tick. Kẹt thì bấm ${BTN.block}.`);
    await this.tg.send(chat, lines.join('\n'), mainKeyboard(s));
  }

  // ======================= hôm nay =======================
  private todayKb(plan: DopsPlanItem[]): InlineKeyboard {
    const rows: InlineKeyboard = plan.map((it, i) => [{ text: `${it.done ? '✅' : '⬜'} ${it.priority ? '⭐ ' : ''}${it.evidence ? '🔗 ' : ''}${short(it.label, 40)}`, callback_data: `dy:d:${i}` }]);
    rows.push([{ text: '➕ Thêm việc', callback_data: 'dy:add' }]);
    return rows;
  }
  private todayHead(s: StaffFull, plan: DopsPlanItem[], date: string) {
    const done = plan.filter((i) => i.done).length;
    return `📋 <b>${esc(viDate(date))}</b> · ${esc(s.name)} · xong ${done}/${plan.length}\nBấm vào việc để đánh dấu xong hoặc bỏ đánh dấu.`;
  }

  private async showToday(s: StaffFull, chat: string) {
    const date = this.today();
    const day = this.store.getDay(s.id, date);
    if (!day?.checkinAt || !day.plan.length) {
      await this.tg.send(chat, `Hôm nay (${esc(viDate(date))}) bạn chưa check-in.`, { inline_keyboard: [[{ text: BTN.in, callback_data: 'go:ci' }]] });
      return;
    }
    await this.tg.send(chat, this.todayHead(s, day.plan, date), { inline_keyboard: this.todayKb(day.plan) });
  }

  private async dyCallback(q: TgCallback, s: StaffFull, chat: string, msgId: number | null, act: string, arg: string | undefined) {
    const date = this.today();
    const day = this.store.getDay(s.id, date);
    if (!day?.plan.length) {
      await this.tg.answer(q.id, 'Chưa có việc hôm nay.');
      return;
    }
    if (act === 'add') {
      this.store.setSession(s.tgUserId!, 'dy_add');
      await this.tg.answer(q.id);
      await this.tg.send(chat, 'Gõ việc phát sinh, mỗi dòng một việc.');
      return;
    }
    const i = Number(arg);
    const it = day.plan[i];
    if (act === 'd' && it) {
      it.done = !it.done;
      this.store.saveDay(s.id, date, { plan: day.plan });
      await this.tg.answer(q.id, it.done ? 'Đã đánh dấu xong' : 'Đã bỏ đánh dấu');
      if (msgId) await this.tg.edit(chat, msgId, this.todayHead(s, day.plan, date), { inline_keyboard: this.todayKb(day.plan) });
      return;
    }
    await this.tg.answer(q.id);
  }

  private async dyAddText(s: StaffFull, chat: string, text: string) {
    const date = this.today();
    const day = this.store.getDay(s.id, date);
    this.store.setSession(s.tgUserId!, 'idle');
    const add = text.split('\n').map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter((l) => l.length > 1).slice(0, 8);
    const plan = [...(day?.plan ?? []), ...add.map((label) => ({ id: pid(), label: label.slice(0, 160), source: 'extra' as const, priority: false, done: false, evidence: null }))];
    this.store.saveDay(s.id, date, { plan });
    await this.tg.send(chat, this.todayHead(s, plan, date), { inline_keyboard: this.todayKb(plan) });
  }

  // ======================= bằng chứng =======================
  private async evidenceAsk(s: StaffFull, chat: string, url: string) {
    const date = this.today();
    const day = this.store.getDay(s.id, date);
    if (!day?.plan.length) {
      await this.tg.send(chat, 'Check-in trước rồi dán link để gắn bằng chứng cho việc.', mainKeyboard(s));
      return;
    }
    this.store.setSession(s.tgUserId!, 'ev_pick', { url: url.slice(0, 500) });
    const rows: InlineKeyboard = day.plan.map((it, i) => [{ text: `${it.done ? '✅' : '⬜'} ${short(it.label, 40)}`, callback_data: `ev:${i}` }]);
    rows.push([{ text: 'Không gắn', callback_data: 'ev:x' }]);
    await this.tg.send(chat, '🔗 Gắn link này làm bằng chứng cho việc nào? (việc sẽ được đánh dấu xong)', { inline_keyboard: rows });
  }

  private async evidencePick(q: TgCallback, s: StaffFull, chat: string, act: string) {
    const sess = this.store.session<{ url?: string }>(s.tgUserId!);
    this.store.setSession(s.tgUserId!, 'idle');
    if (sess.state !== 'ev_pick' || !sess.data.url || act === 'x') {
      await this.tg.answer(q.id, act === 'x' ? 'Đã bỏ qua' : 'Link này đã xử lý.');
      return;
    }
    const date = this.today();
    const day = this.store.getDay(s.id, date);
    const it = day?.plan[Number(act)];
    if (!day || !it) {
      await this.tg.answer(q.id, 'Không thấy việc này.');
      return;
    }
    it.evidence = sess.data.url;
    it.done = true;
    this.store.saveDay(s.id, date, { plan: day.plan });
    await this.tg.answer(q.id, 'Đã gắn bằng chứng');
    await this.tg.send(chat, `✅ Đã gắn bằng chứng và đánh dấu xong: <b>${esc(it.label)}</b>`, mainKeyboard(s));
  }

  // ======================= báo nghẽn =======================
  private async startBlocker(s: StaffFull, chat: string) {
    this.store.setSession(s.tgUserId!, 'bl_text');
    await this.tg.send(chat, '⚠️ <b>Đang kẹt việc gì?</b> Gõ 1–2 câu: kẹt ở đâu, cần gì, cần trước mấy giờ.\n<i>Ví dụ: Form landing 999k không đổ lead về sheet từ 14h, cần sửa trước 17h</i>\nGõ /huy nếu không báo nữa.');
  }

  private async blText(s: StaffFull, chat: string, text: string) {
    if (text.length < 4) {
      await this.tg.send(chat, 'Gõ rõ hơn một chút: kẹt ở đâu, cần gì.');
      return;
    }
    this.store.setSession(s.tgUserId!, 'bl_helper', { text: text.slice(0, 500) });
    const others = this.store.listStaff({ activeOnly: true }).filter((x) => x.id !== s.id).sort((a, b) => Number(b.isManager) - Number(a.isManager) || a.sort - b.sort);
    const rows: InlineKeyboard = [];
    for (let i = 0; i < others.length; i += 2) rows.push(others.slice(i, i + 2).map((o) => ({ text: o.name, callback_data: `bl:h:${o.id}` })));
    rows.push([{ text: 'Chỉ báo quản lý', callback_data: 'bl:h:-' }]);
    await this.tg.send(chat, 'Cần ai hỗ trợ?', { inline_keyboard: rows });
  }

  private async blHelper(q: TgCallback, s: StaffFull, chat: string, helperId: string) {
    const sess = this.store.session<{ text?: string }>(s.tgUserId!);
    if (sess.state !== 'bl_helper' || !sess.data.text) {
      await this.tg.answer(q.id, 'Bước này đã xong.');
      return;
    }
    const helper = helperId !== '-' ? this.store.getStaff(helperId) : null;
    const date = this.today();
    const b = this.store.addBlocker(s.id, date, sess.data.text, helper?.id ?? null);
    this.store.setSession(s.tgUserId!, 'idle');
    await this.tg.answer(q.id, 'Đã báo');
    const kb: ReplyMarkup = { inline_keyboard: [[{ text: '✅ Đã xử lý', callback_data: `bl:ok:${b.id}` }]] };
    const notified: { chatId: string; messageId: number }[] = [];
    const sendTo = async (target: StaffFull, text: string) => {
      if (!target.tgChatId || target.id === s.id || notified.some((n) => n.chatId === target.tgChatId)) return;
      try {
        const id = await this.tg.send(target.tgChatId, text, kb);
        if (id) notified.push({ chatId: target.tgChatId, messageId: id });
      } catch {
        /* người nhận chặn bot: vẫn lưu nghẽn trên AIOS */
      }
    };
    // Ghi lại ai thật sự nhận được tin, để báo đúng cho người gửi (người chưa nối Telegram thì không nhận được).
    const reached: string[] = [];
    let helperReached = false;
    if (helper) {
      const before = notified.length;
      await sendTo(helper, `⚠️ <b>${esc(s.name)}</b> cần bạn hỗ trợ:\n${esc(b.text)}`);
      helperReached = notified.length > before;
      if (helperReached) reached.push(helper.name);
    }
    for (const m of this.store.managers()) {
      const before = notified.length;
      await sendTo(m, `⚠️ Nghẽn mới · <b>${esc(s.name)}</b>${helper ? ` → ${esc(helper.name)}` : ''}:\n${esc(b.text)}`);
      if (notified.length > before) reached.push(m.name);
    }
    const lines = [reached.length ? `Đã báo: <b>${reached.map(esc).join(', ')}</b>.` : 'Đã lưu điểm nghẽn trên AIOS.'];
    if (helper && !helperReached && helper.id !== s.id) lines.push(`${esc(helper.name)} chưa nối Telegram nên chưa nhận được tin, nhắc trực tiếp giúp nhé.`);
    lines.push('Xử lý xong thì bấm nút dưới đây.');
    const own = await this.tg.send(chat, lines.join('\n'), kb);
    if (own) notified.push({ chatId: chat, messageId: own });
    this.store.saveBlockerNotified(b.id, notified);
    await this.tg.send(chat, 'Tiếp tục công việc nhé.', mainKeyboard(s));
  }

  private async blResolve(q: TgCallback, s: StaffFull, id: number) {
    const before = this.store.getBlocker(id);
    if (!before) {
      await this.tg.answer(q.id, 'Không thấy điểm nghẽn này.');
      return;
    }
    if (before.status === 'resolved') {
      await this.tg.answer(q.id, `Đã được ${before.resolvedBy ?? ''} xử lý trước đó.`);
      return;
    }
    const b = this.store.resolveBlocker(id, s.name, '')!;
    await this.tg.answer(q.id, 'Đã đánh dấu xử lý');
    await notifyResolved(this.store, this.tg, b.id, s.name, this.tz(), this.now());
  }

  // ======================= check-out =======================
  private async startCheckout(s: StaffFull, chat: string) {
    const date = this.today();
    const day = this.store.getDay(s.id, date);
    const plan: DopsPlanItem[] = day?.plan.length
      ? day.plan
      : s.config.tasks.map((label) => ({ id: pid(), label, source: 'jd' as const, priority: false, done: false, evidence: null }));
    const st = this.store.settings();
    const mkeys = s.config.metrics.filter((m) => m.cadence === 'daily' || isPeriodicDay(st, date)).map((m) => m.key);
    const d: CoDraft = { date, plan, metrics: { ...(day?.metrics ?? {}) }, mkeys, mIdx: 0, result: day?.result ?? '', msgId: null };
    const head = [
      `🔴 <b>Check-out ${esc(viDate(date))}</b>${day?.checkoutAt ? ` (sửa lại, lần trước ${viTime(day.checkoutAt, st.tz)})` : ''}`,
      day?.checkinAt ? '' : '<i>Hôm nay bạn chưa check-in. Vẫn check-out bình thường.</i>',
      'Bước 1: tick các việc <b>đã xong</b> hôm nay.',
    ].filter(Boolean);
    d.msgId = await this.tg.send(chat, head.join('\n'), { inline_keyboard: this.coDoneKb(d) });
    this.store.setSession(s.tgUserId!, 'co_done', d);
  }

  private coDoneKb(d: CoDraft): InlineKeyboard {
    const rows: InlineKeyboard = d.plan.map((it, i) => [{ text: `${it.done ? '✅' : '⬜'} ${it.priority ? '⭐ ' : ''}${short(it.label, 40)}`, callback_data: `co:d:${i}` }]);
    rows.push([{ text: 'Tiếp ➡️', callback_data: 'co:next' }]);
    return rows;
  }

  private async coCallback(q: TgCallback, s: StaffFull, chat: string, act: string, arg: string | undefined, d: CoDraft, state: string) {
    const uid = s.tgUserId!;
    if (act === 'd' && state === 'co_done') {
      const it = d.plan[Number(arg)];
      if (it) it.done = !it.done;
      this.store.setSession(uid, 'co_done', d);
      await this.tg.answer(q.id);
      if (d.msgId) await this.tg.edit(chat, d.msgId, `🔴 <b>Check-out ${esc(viDate(d.date))}</b>\nBước 1: tick các việc <b>đã xong</b> hôm nay.`, { inline_keyboard: this.coDoneKb(d) });
      return;
    }
    if (act === 'next' && state === 'co_done') {
      await this.tg.answer(q.id);
      d.mIdx = 0;
      return this.coAskMetric(s, chat, d);
    }
    if (act === 'mskip' && state === 'co_metric') {
      await this.tg.answer(q.id);
      d.mIdx++;
      return this.coAskMetric(s, chat, d);
    }
    if (act === 'rskip' && state === 'co_result') {
      await this.tg.answer(q.id);
      return this.coAskCarry(s, chat, d);
    }
    if (act === 'c' && state === 'co_carry') {
      await this.tg.answer(q.id);
      // Việc chuẩn bị chưa xong tự quay lại ở check-in sau, không cần chuyển.
      const carry = arg === 'all' ? d.plan.filter((i) => !i.done && i.source !== 'prep').map((i) => i.label) : [];
      return this.coFinish(s, chat, d, carry);
    }
    await this.tg.answer(q.id);
  }

  private async coAskMetric(s: StaffFull, chat: string, d: CoDraft) {
    const key = d.mkeys[d.mIdx];
    if (!key) {
      this.store.setSession(s.tgUserId!, 'co_result', d);
      await this.tg.send(chat, '📝 <b>Kết quả nổi bật hoặc ghi chú</b> hôm nay? 1–2 dòng.\n<i>Ví dụ: Bài reel thầy Thắng 12k view sau 3 giờ; khách chị Lan hẹn ký thứ Sáu</i>', {
        inline_keyboard: [[{ text: 'Bỏ qua', callback_data: 'co:rskip' }]],
      });
      return;
    }
    const m = s.config.metrics.find((x) => x.key === key)!;
    this.store.setSession(s.tgUserId!, 'co_metric', d);
    const cur = d.metrics[key];
    const hint =
      m.cadence === 'periodic'
        ? `\n<i>Tính cộng dồn từ đầu tháng tới hôm nay.${m.target !== null ? ` Mục tiêu tháng: ${m.target.toLocaleString('vi-VN')}.` : ''}</i>`
        : m.target !== null
          ? `\n<i>Mục tiêu tháng: ${m.target.toLocaleString('vi-VN')}.</i>`
          : '';
    await this.tg.send(chat, `📈 <b>${esc(m.label)}</b>${m.unit ? ` (${esc(m.unit)})` : ''}? Gõ một con số.${cur !== undefined ? ` Đã ghi: ${cur}.` : ''}${hint}`, {
      inline_keyboard: [[{ text: 'Bỏ qua', callback_data: 'co:mskip' }]],
    });
  }

  private async coMetricText(s: StaffFull, chat: string, text: string, d: CoDraft) {
    const n = parseNum(text);
    if (n === null) {
      await this.tg.send(chat, 'Gõ một con số, ví dụ <code>4</code> hoặc <code>1.200.000</code>. Không có thì bấm Bỏ qua.');
      return;
    }
    const key = d.mkeys[d.mIdx];
    if (key) d.metrics[key] = n;
    d.mIdx++;
    return this.coAskMetric(s, chat, d);
  }

  private async coResultText(s: StaffFull, chat: string, text: string, d: CoDraft) {
    d.result = text.slice(0, 500);
    return this.coAskCarry(s, chat, d);
  }

  private async coAskCarry(s: StaffFull, chat: string, d: CoDraft) {
    const left = d.plan.filter((i) => !i.done && i.source !== 'jd');
    const leftAll = d.plan.filter((i) => !i.done);
    if (!leftAll.length) return this.coFinish(s, chat, d, []);
    this.store.setSession(s.tgUserId!, 'co_carry', d);
    await this.tg.send(chat, `Còn <b>${leftAll.length}</b> việc chưa xong${left.length ? ` (${left.length} việc ngoài JD)` : ''}. Chuyển sang ngày làm việc sau?`, {
      inline_keyboard: [[{ text: '↪️ Chuyển hết', callback_data: 'co:c:all' }, { text: 'Không chuyển', callback_data: 'co:c:none' }]],
    });
  }

  private async coFinish(s: StaffFull, chat: string, d: CoDraft, carry: string[]) {
    const st = this.store.settings();
    const old = this.store.getDay(s.id, d.date);
    const l = localNow(this.now(), st.tz);
    const lateOut = l.date !== d.date || l.minutes > toMinutes(st.checkoutBy);
    this.store.saveDay(s.id, d.date, {
      plan: d.plan,
      metrics: d.metrics,
      result: d.result,
      carry: carry.filter((c) => !s.config.tasks.includes(c)),
      checkoutAt: this.now().toISOString(),
      lateOut: old?.checkoutAt ? old.lateOut : lateOut,
    });
    this.store.setSession(s.tgUserId!, 'idle');
    const done = d.plan.filter((i) => i.done).length;
    const pr = d.plan.filter((i) => i.priority);
    const lines = [`✅ Đã check-out lúc <b>${l.hhmm}</b>${lateOut ? ` (sau ${st.checkoutBy})` : ''}.`, `Việc xong ${done}/${d.plan.length}${pr.length ? ` · ⭐ ${pr.filter((i) => i.done).length}/${pr.length}` : ''}.`];
    const mtd = monthToDate(this.store, st, s, d.date);
    for (const m of mtd) {
      if (m.value === null) continue;
      let t = `📈 ${esc(m.label.replace(/ \(cộng dồn tháng\)/, ''))}: `;
      t += m.cadence === 'daily' && m.today !== null ? `hôm nay ${m.today.toLocaleString('vi-VN')}, tháng ${m.value.toLocaleString('vi-VN')}` : `${m.value.toLocaleString('vi-VN')}`;
      if (m.target !== null) t += `/${m.target.toLocaleString('vi-VN')}`;
      if (m.expected !== null) t += m.value >= m.expected ? ' ✅ đúng nhịp' : ` (nhịp cần ${m.expected.toLocaleString('vi-VN')})`;
      lines.push(t);
    }
    if (carry.length) lines.push(`↪️ Chuyển ${carry.length} việc sang ngày làm việc sau.`);
    lines.push('', 'Cảm ơn bạn, nghỉ ngơi nhé.');
    await this.tg.send(chat, lines.join('\n'), mainKeyboard(s));
  }
}

/** Sửa các tin đã báo nghẽn thành "đã xử lý", báo người gặp nghẽn. Dùng chung cho bot và nút trên web. */
export async function notifyResolved(store: DopsStore, tg: TgSender, blockerId: number, by: string, tz: string, now: Date) {
  const b = store.getBlocker(blockerId);
  if (!b) return;
  const stamp = `\n\n✅ <b>Đã xử lý</b> bởi ${esc(by)} lúc ${localNow(now, tz).hhmm}${b.resolvedNote ? `: ${esc(b.resolvedNote)}` : ''}`;
  for (const n of store.blockerNotified(blockerId)) {
    await tg.edit(n.chatId, n.messageId, `⚠️ <b>${esc(b.staffName)}</b>${b.helperName ? ` → ${esc(b.helperName)}` : ''}:\n${esc(b.text)}${stamp}`).catch(() => {});
  }
  const reporter = store.getStaff(b.staffId);
  if (reporter?.tgChatId && reporter.name !== by) {
    await tg.send(reporter.tgChatId, `✅ Điểm nghẽn của bạn đã được <b>${esc(by)}</b> xử lý:\n<i>${esc(b.text)}</i>${b.resolvedNote ? `\nGhi chú: ${esc(b.resolvedNote)}` : ''}`).catch(() => {});
  }
}
