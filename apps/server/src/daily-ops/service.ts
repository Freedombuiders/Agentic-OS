// Một service Daily Ops cho mỗi server: giữ token bot (mã hoá), vòng long-poll Telegram và lịch nhắc/báo cáo.
// Routes và feature dùng chung qua dailyOps(ctx).
import type { DopsTelegramStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { DopsBot, notifyResolved } from './bot.js';
import { CalendarService } from './calendar.js';
import { eveningText, isWorkday, morningText } from './report.js';
import { DopsStore } from './store.js';
import { TelegramApi, TelegramError, splitMessage, type TgSender } from './telegram.js';
import { localNow, toMinutes } from './time.js';

export interface DopsDeps {
  now?: () => Date;
  cipher?: Cipher;
  /** Test thay Telegram bằng bản giả. */
  makeApi?: (token: string) => TelegramApi;
  /** Test thay fetch gọi Google. */
  fetchFn?: typeof fetch;
}

export class DailyOpsService {
  readonly store: DopsStore;
  readonly calendar: CalendarService;
  private api: TelegramApi | null = null;
  private bot: DopsBot | null = null;
  private polling = false;
  private abort: AbortController | null = null;
  private tick: NodeJS.Timeout | null = null;
  private lastError: string | null = null;
  private lastUpdateAt: string | null = null;
  private cipher: Cipher | null = null;
  private readonly now: () => Date;

  constructor(private readonly ctx: ServerContext, private readonly deps: DopsDeps = {}) {
    this.now = deps.now ?? (() => new Date());
    this.store = new DopsStore(ctx.db, this.now);
    this.calendar = new CalendarService(this.store, ctx.db, {
      cipher: () => this.getCipher(),
      now: this.now,
      sender: () => this.api,
      log: (m) => ctx.log(m),
      fetchFn: deps.fetchFn,
    });
  }

  private getCipher(): Cipher {
    return (this.cipher ??= this.deps.cipher ?? createCipher());
  }

  private token(): string | null {
    const enc = this.store.tokenCipher();
    if (!enc) return null;
    try {
      return this.getCipher().decrypt(enc);
    } catch {
      this.lastError = 'Không giải mã được token bot (AIOS_ENCRYPTION_KEY đã đổi?). Nhập lại token.';
      return null;
    }
  }

  private makeApi(token: string) {
    return this.deps.makeApi ? this.deps.makeApi(token) : new TelegramApi(token);
  }

  /** Bản gửi tin đang dùng (null khi chưa có token). */
  sender(): TgSender | null {
    return this.api;
  }

  status(): DopsTelegramStatus {
    const enc = this.store.tokenCipher();
    let last4: string | null = null;
    if (enc) {
      try {
        last4 = this.getCipher().decrypt(enc).slice(-4);
      } catch {
        last4 = null;
      }
    }
    return { hasToken: !!enc, tokenLast4: last4, botUsername: this.store.botUsername(), polling: this.polling, lastError: this.lastError, lastUpdateAt: this.lastUpdateAt };
  }

  // ---------------- vòng đời ----------------
  start() {
    // [BW] Bluewind không nạp đội mặc định (danh sách nhân sự Freedom Builders); quản trị tự thêm người ở Daily Ops › Nhân sự.
    this.restartPolling();
    if (!this.tick) {
      this.tick = setInterval(() => void this.runSchedule().catch((e) => this.ctx.log(`daily-ops: lịch lỗi: ${(e as Error).message}`)), 30_000);
      this.tick.unref();
    }
  }

  stop() {
    this.stopPolling();
    if (this.tick) clearInterval(this.tick);
    this.tick = null;
  }

  private stopPolling() {
    this.polling = false;
    this.abort?.abort();
    this.abort = null;
  }

  restartPolling() {
    this.stopPolling();
    const token = this.token();
    if (!token) {
      this.api = null;
      this.bot = null;
      return;
    }
    this.api = this.makeApi(token);
    this.bot = new DopsBot(this.store, this.api, this.now, this.calendar);
    if (!this.store.settings().enabled) return;
    this.polling = true;
    const ctrl = new AbortController();
    this.abort = ctrl;
    void this.pollLoop(this.api, this.bot, ctrl.signal);
  }

  private async pollLoop(api: TelegramApi, bot: DopsBot, signal: AbortSignal) {
    let backoff = 2_000;
    while (!signal.aborted) {
      try {
        const updates = await api.getUpdates(this.store.offset(), 25, signal);
        backoff = 2_000;
        this.lastError = null;
        for (const u of updates) {
          this.store.saveOffset(u.update_id + 1);
          this.lastUpdateAt = this.now().toISOString();
          try {
            await bot.handle(u);
          } catch (e) {
            this.ctx.log(`daily-ops: xử lý tin lỗi: ${(e as Error).message}`);
          }
        }
      } catch (e) {
        if (signal.aborted) break;
        const msg = e instanceof Error ? e.message : String(e);
        this.lastError = e instanceof TelegramError && e.code === 401 ? 'Token bot không đúng hoặc đã bị thu hồi.' : e instanceof TelegramError && e.code === 409 ? 'Bot đang được một chương trình khác đọc tin (webhook hoặc máy khác). Tắt nơi đó rồi bật lại.' : `Lỗi kết nối Telegram: ${msg}`;
        await new Promise((r) => setTimeout(r, backoff));
        backoff = Math.min(backoff * 2, 60_000);
      }
    }
  }

  // ---------------- token ----------------
  async setToken(token: string, actor: string): Promise<DopsTelegramStatus> {
    const api = this.makeApi(token);
    const me = await api.getMe(); // sai token thì ném lỗi, không lưu
    this.store.saveTokenCipher(this.getCipher().encrypt(token), actor);
    this.store.saveBotUsername(me.username ?? null);
    this.store.saveOffset(0);
    this.lastError = null;
    this.restartPolling();
    return this.status();
  }

  clearToken(actor: string): DopsTelegramStatus {
    this.store.saveTokenCipher(null, actor);
    this.restartPolling();
    return this.status();
  }

  async testToken(): Promise<{ ok: boolean; username: string | null; error?: string }> {
    const token = this.token();
    if (!token) return { ok: false, username: null, error: 'Chưa có token bot.' };
    try {
      const me = await this.makeApi(token).getMe();
      this.store.saveBotUsername(me.username ?? null);
      return { ok: true, username: me.username ?? null };
    } catch (e) {
      return { ok: false, username: null, error: e instanceof Error ? e.message : String(e) };
    }
  }

  // ---------------- gửi báo cáo, xử lý nghẽn từ web ----------------
  async sendReport(kind: 'morning' | 'evening', date: string): Promise<number> {
    if (!this.api) throw new Error('Chưa nối bot Telegram.');
    const text = kind === 'morning' ? morningText(this.store, date, this.calendar.morningSection(date)) : eveningText(this.store, date);
    let n = 0;
    for (const m of this.store.managers()) {
      if (!m.tgChatId) continue;
      for (const part of splitMessage(text)) await this.api.send(m.tgChatId, part).catch(() => null);
      n++;
    }
    return n;
  }

  async resolveFromWeb(id: number, note: string, actor: string) {
    const b = this.store.resolveBlocker(id, actor, note);
    if (b && this.api) await notifyResolved(this.store, this.api, id, actor, this.store.settings().tz, this.now());
    return b;
  }

  // ---------------- lịch nhắc ----------------
  /** Chạy mỗi 30 giây. Mỗi việc chỉ gửi một lần mỗi ngày (bảng dops_sent). Public để test gọi trực tiếp. */
  async runSchedule(): Promise<void> {
    // Lịch chung chạy cả ngày nghỉ (sự kiện cuối tuần vẫn cần nhắc).
    await this.calendar.tick().catch((e) => this.ctx.log(`daily-ops: lịch chung lỗi: ${(e as Error).message}`));
    const s = this.store.settings();
    const api = this.api;
    if (!s.enabled || !api) return;
    const l = localNow(this.now(), s.tz);
    if (!isWorkday(s, l.date)) return;
    const within = (hhmm: string, windowMin: number) => l.minutes >= toMinutes(hhmm) && l.minutes < toMinutes(hhmm) + windowMin;
    const staff = this.store.listStaff({ activeOnly: true }).filter((x) => x.tgChatId);
    const days = this.store.daysOn(l.date);

    if (within(s.remindIn, 60)) {
      for (const p of staff) {
        const d = days.get(p.id);
        if (d?.checkinAt || d?.offReason) continue;
        if (!this.store.markSent(`remind-in:${l.date}:${p.id}`)) continue;
        await api
          .send(p.tgChatId!, `⏰ Nhắc check-in trước <b>${s.checkinBy}</b>: bấm 🟢 Check-in, chọn việc hôm nay và 1–3 ưu tiên. Nghỉ thì gõ <code>/nghi lý do</code>.`, {
            inline_keyboard: [[{ text: '🟢 Check-in', callback_data: 'go:ci' }]],
          })
          .catch(() => null);
      }
    }
    if (within(s.morningReport, 180) && this.store.markSent(`morning:${l.date}`)) await this.sendReport('morning', l.date).catch(() => 0);
    if (within(s.remindOut, 60)) {
      for (const p of staff) {
        const d = days.get(p.id);
        if (d?.checkoutAt || d?.offReason) continue;
        if (!this.store.markSent(`remind-out:${l.date}:${p.id}`)) continue;
        await api
          .send(p.tgChatId!, `⏰ Nhắc check-out trước <b>${s.checkoutBy}</b>: tick việc đã xong và điền số hôm nay. Mất khoảng 2 phút.`, {
            inline_keyboard: [[{ text: '🔴 Check-out', callback_data: 'go:co' }]],
          })
          .catch(() => null);
      }
    }
    if (l.minutes >= toMinutes(s.summaryAt) && this.store.markSent(`evening:${l.date}`)) await this.sendReport('evening', l.date).catch(() => 0);
  }
}

const registry = new WeakMap<ServerContext, DailyOpsService>();
/** Service dùng chung của một server (routes + feature + MCP). */
export function dailyOps(ctx: ServerContext, deps?: DopsDeps): DailyOpsService {
  let s = registry.get(ctx);
  if (!s) {
    s = new DailyOpsService(ctx, deps);
    registry.set(ctx, s);
  }
  return s;
}
