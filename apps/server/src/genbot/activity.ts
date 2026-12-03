// Bot GenBot nào đang làm, đang chờ chủ duyệt, đang làm việc gì: đọc ảnh chụp GET /api/bots một lần rồi giữ
// luồng SSE GET /api/events (frame kind "bot") để cập nhật tức thì. Chỉ gọi từ server: GenBot từ chối mọi yêu cầu
// có dấu hiệu trình duyệt (Sec-Fetch-Site/Dest), nên trang web AIOS hỏi qua /api/genbot/activity.
import { parseLooseJson } from './bots.js';
import { detectGenbotUi } from './ui.js';

export type LiveStatus = 'working' | 'waiting' | 'idle';

export interface BotLive {
  id: string;
  status: LiveStatus;
  /** Luồng đang chạy / chờ duyệt; khi rảnh là luồng chính của bot (để mở chat). */
  threadId: string | null;
  /** Tên việc đang làm (tiêu đề luồng GenBot). */
  title: string | null;
  mainThreadId: string | null;
  /** Lượt đang chạy bắt đầu lúc nào (ms). */
  since: number | null;
  /** Lần cuối bot có hoạt động (ms), dùng để biết "xong hôm nay". */
  lastActiveAt: number | null;
}

export interface ActivitySnapshot {
  connected: boolean;
  bots: BotLive[];
}

interface WireTask {
  threadId: string;
  title?: string;
  busy?: boolean;
  activity?: string;
  turnStartedAt?: number;
  updatedAt?: number;
}
interface WireBot {
  id: string;
  busy?: boolean;
  activity?: string;
  threadId?: string;
  mainThreadId?: string;
  tasks?: WireTask[];
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Cùng luật với thanh bên của GenBot (SidebarBotActivity.sidebarBotStatus). */
export function liveOf(b: WireBot): BotLive {
  const tasks = b.tasks ?? [];
  const waitTask = tasks.find((t) => t.activity === 'waiting-on-you');
  const waiting = b.activity === 'waiting-on-you' || !!waitTask;
  const workTask = tasks.find((t) => t.busy || t.activity === 'working');
  const working = !waiting && (!!b.busy || !!workTask);
  const active = waiting ? waitTask : working ? workTask : undefined;
  const fallback = b.mainThreadId ?? b.threadId ?? null;
  const lastActiveAt = tasks.reduce<number | null>((m, t) => (t.updatedAt && (!m || t.updatedAt > m) ? t.updatedAt : m), null);
  return {
    id: b.id,
    status: waiting ? 'waiting' : working ? 'working' : 'idle',
    threadId: active?.threadId ?? (waiting || working ? (b.threadId ?? fallback) : fallback),
    title: active?.title?.trim() || null,
    mainThreadId: b.mainThreadId ?? null,
    since: active?.turnStartedAt ?? null,
    lastActiveAt,
  };
}

function toWireBot(v: unknown): WireBot | null {
  if (!isObj(v) || typeof v.id !== 'string') return null;
  const tasks = Array.isArray(v.tasks)
    ? v.tasks.filter(isObj).filter((t) => typeof t.threadId === 'string').map((t) => ({
        threadId: t.threadId as string,
        title: typeof t.title === 'string' ? t.title : undefined,
        busy: t.busy === true,
        activity: typeof t.activity === 'string' ? t.activity : undefined,
        turnStartedAt: typeof t.turnStartedAt === 'number' ? t.turnStartedAt : undefined,
        updatedAt: typeof t.updatedAt === 'number' ? t.updatedAt : undefined,
      }))
    : undefined;
  return {
    id: v.id,
    busy: v.busy === true,
    activity: typeof v.activity === 'string' ? v.activity : undefined,
    threadId: typeof v.threadId === 'string' ? v.threadId : undefined,
    mainThreadId: typeof v.mainThreadId === 'string' ? v.mainThreadId : undefined,
    tasks,
  };
}

export class GenbotActivity {
  private bots = new Map<string, WireBot>();
  private connected = false;
  private running = false;
  private lastAsk = 0;
  private abort: AbortController | null = null;

  constructor(private readonly opts: { fetch?: typeof fetch; ui?: () => Promise<string | null>; idleStopMs?: number } = {}) {}

  /** Ảnh chụp hiện tại; lần gọi đầu bật kết nối nền. Không ai hỏi trong idleStopMs thì tự đóng kết nối. */
  snapshot(): ActivitySnapshot {
    this.lastAsk = Date.now();
    if (!this.running) void this.loop();
    return { connected: this.connected, bots: [...this.bots.values()].map(liveOf) };
  }

  stop(): void {
    this.running = false;
    this.abort?.abort();
  }

  /** Gộp một frame "bot" của SSE (tasksPartial: chỉ gửi các luồng vừa đổi). */
  apply(frame: unknown): void {
    if (!isObj(frame)) return;
    if (frame.kind === 'bot.deleted' && typeof frame.botId === 'string') {
      this.bots.delete(frame.botId);
      return;
    }
    if (frame.kind !== 'bot') return;
    const next = toWireBot(frame.bot);
    if (!next) return;
    const prev = this.bots.get(next.id);
    if (frame.tasksPartial === true && prev?.tasks) {
      const merged = new Map(prev.tasks.map((t) => [t.threadId, t]));
      for (const t of next.tasks ?? []) merged.set(t.threadId, t);
      next.tasks = [...merged.values()];
    } else if (!next.tasks) next.tasks = prev?.tasks;
    this.bots.set(next.id, next);
  }

  private async loop(): Promise<void> {
    this.running = true;
    const f = this.opts.fetch ?? fetch;
    const idleStop = this.opts.idleStopMs ?? 120_000;
    while (this.running) {
      if (Date.now() - this.lastAsk > idleStop) break;
      try {
        const ui = (await (this.opts.ui ?? detectGenbotUi)())?.replace(/\/+$/, '');
        if (!ui) throw new Error('GenBot down');
        const res = await f(`${ui}/api/bots`, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
        const data = parseLooseJson(await res.text());
        const list = isObj(data) && Array.isArray(data.bots) ? data.bots : [];
        this.bots = new Map(list.map(toWireBot).filter((b): b is WireBot => !!b).map((b) => [b.id, b]));
        this.connected = true;
        await this.stream(f, ui, idleStop);
      } catch {
        // GenBot tắt hoặc rớt kết nối: thử lại sau.
      }
      this.connected = false;
      if (this.running) await new Promise((r) => setTimeout(r, 4000));
    }
    this.running = false;
    this.connected = false;
  }

  private async stream(f: typeof fetch, ui: string, idleStop: number): Promise<void> {
    this.abort = new AbortController();
    const res = await f(`${ui}/api/events?screens=off&frames=thread`, { redirect: 'manual', signal: this.abort.signal, headers: { accept: 'text/event-stream' } });
    if (!res.ok || !res.body) throw new Error(`events ${res.status}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    // Đóng luồng khi không còn ai xem Bot City.
    const guard = setInterval(() => { if (Date.now() - this.lastAsk > idleStop) this.abort?.abort() }, 10_000);
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
          if (!data) continue;
          try { this.apply(parseLooseJson(data)) } catch { /* frame hỏng: bỏ qua */ }
        }
      }
    } finally {
      clearInterval(guard);
    }
  }
}

export const genbotActivity = new GenbotActivity();
