// Nói chuyện với GenBot (loopback) để dựng bot Jarvis, nhập key Live call và đọc cuộc gọi đang chạy.
// Không bao giờ ghi log hay trả key.
import { DEFAULT_JARVIS_VOICE, type JarvisCall, type JarvisKeyState, type JarvisLiveUpdate, type JarvisStatus, type JarvisTranscriptLine, type LiveProvider } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { GenbotLinkError, parseLooseJson } from '../genbot/bots.js';
import { detectGenbotUi } from '../genbot/ui.js';
import { applyCeoScreenBlock, applyJarvisBlock, ceoSoulIsCurrent, soulIsCurrent } from './soul.js';

export interface JarvisGenbotDeps {
  fetch?: typeof fetch;
  ui?: string | null;
}

export const JARVIS_BOT_SETTING = 'jarvis.genbot_bot_id';
export const JARVIS_CEO_SETTING = 'jarvis.ceo_bot_id';
const BOT_TITLE = 'Trợ lý giọng nói của anh Hoàng';
const BOT_DESC = 'Gọi thoại realtime: số liệu AIOS, mở màn hình, giao việc cho đội bot.';

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

async function resolveUi(deps: JarvisGenbotDeps): Promise<string> {
  const ui = deps.ui !== undefined ? deps.ui : await detectGenbotUi();
  if (!ui) throw new GenbotLinkError('GENBOT_DOWN', 'Chưa thấy GenBot đang chạy. Mở app GenBot rồi thử lại.', 503);
  return ui.replace(/\/+$/, '');
}

async function call(deps: JarvisGenbotDeps, url: string, init?: RequestInit): Promise<{ status: number; data: unknown }> {
  const f = deps.fetch ?? fetch;
  let res: Response;
  try {
    res = await f(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: init?.body ? { 'Content-Type': 'application/json' } : undefined });
  } catch {
    throw new GenbotLinkError('GENBOT_DOWN', 'Chưa thấy GenBot đang chạy. Mở app GenBot rồi thử lại.', 503);
  }
  let data: unknown = null;
  try {
    data = parseLooseJson(await res.text());
  } catch {
    data = null;
  }
  return { status: res.status, data };
}
const ok = (s: number) => s >= 200 && s < 300;
const errMsg = (d: unknown) => (isObj(d) ? str(d.error) ?? str(d.message) : null);

const getSetting = (ctx: ServerContext, key: string) => (ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;
const setSetting = (ctx: ServerContext, key: string, value: string) =>
  void ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);

export const savedJarvisBotId = (ctx: ServerContext) => getSetting(ctx, JARVIS_BOT_SETTING);

async function listBots(deps: JarvisGenbotDeps, ui: string): Promise<{ id: string; name: string }[]> {
  const { status, data } = await call(deps, `${ui}/api/bots`);
  if (!ok(status)) throw new GenbotLinkError('GENBOT_ERROR', `GenBot trả lỗi ${status} khi lấy danh sách bot.`, 502);
  const arr = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.bots) ? data.bots : [];
  return arr.flatMap((b) => (isObj(b) && str(b.id) ? [{ id: str(b.id)!, name: str(b.name) ?? str(b.id)! }] : []));
}

async function readSoul(deps: JarvisGenbotDeps, ui: string, id: string): Promise<{ soul: string; revision: unknown } | null> {
  const { status, data } = await call(deps, `${ui}/api/bots/${encodeURIComponent(id)}/soul`);
  if (!ok(status) || !isObj(data)) return null;
  return { soul: typeof data.soul === 'string' ? data.soul : '', revision: data.revision };
}

const keyState = (v: unknown): JarvisKeyState => (isObj(v) ? { configured: v.configured === true, last4: str(v.last4) } : { configured: false, last4: null });

async function readConfig(deps: JarvisGenbotDeps, ui: string): Promise<Record<string, unknown>> {
  const { status, data } = await call(deps, `${ui}/api/config`);
  if (!ok(status) || !isObj(data)) throw new GenbotLinkError('GENBOT_ERROR', 'Không đọc được cấu hình GenBot.', 502);
  return data;
}

function liveFrom(cfg: Record<string, unknown>): JarvisStatus['live'] & { geminiVoice: string; openaiVoice: string } {
  const live = isObj(cfg.live) ? cfg.live : {};
  const keys = isObj(cfg.savedKeys) ? cfg.savedKeys : {};
  const p = typeof live.provider === 'string' ? live.provider : 'openai';
  const provider: LiveProvider | 'other' = p === 'gemini' || p === 'openai' ? p : 'other';
  const geminiVoice = str(live.geminiVoice) ?? '';
  const voice = provider === 'gemini' ? geminiVoice : str(live.voice) ?? '';
  return { provider, configured: live.configured === true, voice, openaiKey: keyState(keys.openaiLiveKey), geminiKey: keyState(keys.geminiTtsKey), geminiVoice, openaiVoice: str(live.voice) ?? '' };
}

export function parseCall(data: unknown, jarvisBotId: string | null, botNames: Map<string, string> = new Map()): JarvisCall | null {
  const c = isObj(data) ? data.call : null;
  if (!isObj(c)) return null;
  const idv = c.callId ?? c.id;
  const botId = str(c.botId);
  const t = c.startedAt ?? c.createdAt ?? c.startAt;
  let startedAt: string | null = null;
  if (typeof t === 'number' && Number.isFinite(t)) startedAt = new Date(t).toISOString();
  else if (typeof t === 'string' && !Number.isNaN(Date.parse(t))) startedAt = new Date(t).toISOString();
  return {
    callId: idv == null ? null : String(idv),
    botId,
    isJarvis: !!botId && botId === jarvisBotId,
    startedAt,
    threadId: str(c.threadId),
    botName: botId ? botNames.get(botId) ?? null : null,
  };
}

// Tên bot đổi rất ít: nhớ 60 giây để vòng dò cuộc gọi (2 giây/lần) không phải gọi /api/bots mỗi lần.
let namesCache: { at: number; map: Map<string, string> } | null = null;
async function botNames(deps: JarvisGenbotDeps, ui: string): Promise<Map<string, string>> {
  if (namesCache && Date.now() - namesCache.at < 60_000 && !deps.fetch) return namesCache.map;
  try {
    const map = new Map((await listBots(deps, ui)).map((b) => [b.id, b.name] as const));
    if (!deps.fetch) namesCache = { at: Date.now(), map };
    return map;
  } catch {
    return namesCache?.map ?? new Map();
  }
}

export async function fetchLiveCall(ctx: ServerContext, deps: JarvisGenbotDeps = {}): Promise<JarvisCall | null> {
  const ui = await resolveUi(deps);
  const { status, data } = await call(deps, `${ui}/api/live/call`);
  if (!ok(status)) return null;
  const parsed = parseCall(data, savedJarvisBotId(ctx));
  if (parsed?.botId) parsed.botName = (await botNames(deps, ui)).get(parsed.botId) ?? null;
  return parsed;
}

/** Bỏ ký hiệu markdown và link để hiện thành phụ đề gọn. */
function plain(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Phụ đề của một cuộc gọi: lời anh nói, chữ bot trả lời, và các câu giọng nói đã đọc (khi cuộc gọi kết thúc). */
export async function fetchTranscript(threadId: string, sinceMs: number, deps: JarvisGenbotDeps = {}): Promise<JarvisTranscriptLine[]> {
  const ui = await resolveUi(deps);
  const { status, data } = await call(deps, `${ui}/api/threads/${encodeURIComponent(threadId)}/messages?limit=30`);
  if (!ok(status) || !isObj(data) || !Array.isArray(data.messages)) return [];
  const out: JarvisTranscriptLine[] = [];
  for (const m of data.messages) {
    if (!isObj(m)) continue;
    const at = typeof m.at === 'number' ? m.at : 0;
    if (at < sinceMs) continue;
    const id = str(m.id) ?? String(at);
    if (m.kind === 'text' && (m.role === 'user' || m.role === 'bot')) {
      const text = plain(typeof m.text === 'string' ? m.text : '');
      if (text) out.push({ id, role: m.role === 'user' ? 'user' : 'bot', text: text.slice(0, 600), at });
    } else if (m.kind === 'call' && isObj(m.call) && Array.isArray(m.call.spoken)) {
      m.call.spoken.forEach((sp: unknown, i: number) => {
        if (isObj(sp) && typeof sp.text === 'string' && sp.text.trim()) {
          out.push({ id: `${id}:${i}`, role: 'spoken', text: plain(sp.text).slice(0, 600), at: typeof sp.at === 'number' ? sp.at : at });
        }
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export async function jarvisStatus(ctx: ServerContext, deps: JarvisGenbotDeps = {}): Promise<JarvisStatus> {
  const empty: JarvisStatus = {
    genbot: { running: false, error: null },
    bot: { id: savedJarvisBotId(ctx), name: null, exists: false, soulOk: false },
    live: { provider: 'openai', configured: false, voice: '', openaiKey: { configured: false, last4: null }, geminiKey: { configured: false, last4: null } },
    call: null,
    ceo: { id: getSetting(ctx, JARVIS_CEO_SETTING), name: null, soulOk: false },
  };
  let ui: string;
  try {
    ui = await resolveUi(deps);
  } catch (e) {
    return { ...empty, genbot: { running: false, error: e instanceof Error ? e.message : 'GenBot không chạy.' } };
  }
  try {
    const out: JarvisStatus = { ...empty, genbot: { running: true, error: null } };
    const id = savedJarvisBotId(ctx);
    if (id) {
      const bots = await listBots(deps, ui);
      const b = bots.find((x) => x.id === id);
      if (b) {
        const s = await readSoul(deps, ui, id);
        out.bot = { id, name: b.name, exists: true, soulOk: !!s && soulIsCurrent(s.soul) };
      }
    }
    // Bot CEO: chủ đã chọn thì dùng, chưa chọn thì lấy bot có tên chứa "CEO".
    {
      const bots = await listBots(deps, ui);
      const chosen = getSetting(ctx, JARVIS_CEO_SETTING);
      const ceo = (chosen && bots.find((b) => b.id === chosen)) || bots.find((b) => /\bceo\b/i.test(b.name)) || null;
      const cs = ceo ? await readSoul(deps, ui, ceo.id) : null;
      out.ceo = { id: ceo?.id ?? null, name: ceo?.name ?? null, soulOk: !!cs && ceoSoulIsCurrent(cs.soul) };
    }
    const { geminiVoice: _g, openaiVoice: _o, ...live } = liveFrom(await readConfig(deps, ui));
    out.live = live;
    const lc = await call(deps, `${ui}/api/live/call`);
    out.call = ok(lc.status) ? parseCall(lc.data, id, await botNames(deps, ui)) : null;
    return out;
  } catch (e) {
    if (e instanceof GenbotLinkError && e.code === 'GENBOT_DOWN') return { ...empty, genbot: { running: false, error: e.message } };
    return { ...empty, genbot: { running: true, error: e instanceof Error ? e.message : 'GenBot trả lỗi.' } };
  }
}

/** Tạo (hoặc dùng lại) bot Jarvis trong GenBot và cập nhật khối SOUL. */
export async function ensureJarvisBot(ctx: ServerContext, deps: JarvisGenbotDeps = {}): Promise<JarvisStatus> {
  const ui = await resolveUi(deps);
  const bots = await listBots(deps, ui);
  let id = savedJarvisBotId(ctx);
  if (!id || !bots.some((b) => b.id === id)) {
    const base = { name: 'Jarvis', title: BOT_TITLE, description: BOT_DESC };
    let r = await call(deps, `${ui}/api/bots`, {
      method: 'POST',
      body: JSON.stringify({ ...base, modelSelection: { instanceId: 'claude', model: 'claude-sonnet-5-5' }, requireAvailableModel: true, useDefaults: false }),
    });
    if (!ok(r.status)) r = await call(deps, `${ui}/api/bots`, { method: 'POST', body: JSON.stringify({ ...base, useDefaults: false }) });
    const bot = isObj(r.data) && isObj(r.data.bot) ? r.data.bot : null;
    const newId = bot ? str(bot.id) : null;
    if (!ok(r.status) || !newId) throw new GenbotLinkError('GENBOT_ERROR', errMsg(r.data) ?? 'GenBot không tạo được bot Jarvis.', 502);
    id = newId;
    setSetting(ctx, JARVIS_BOT_SETTING, id);
  }
  const s = await readSoul(deps, ui, id);
  if (!s) throw new GenbotLinkError('GENBOT_ERROR', 'Không đọc được SOUL của bot Jarvis.', 502);
  if (!soulIsCurrent(s.soul)) {
    // PATCH /api/bots/:id {soul} là đường lưu SOUL của GenBot; /soul/apply-file chỉ áp bản SOUL.md đã sửa trên đĩa.
    const r = await call(deps, `${ui}/api/bots/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ soul: applyJarvisBlock(s.soul) }),
    });
    if (!ok(r.status)) throw new GenbotLinkError('GENBOT_ERROR', errMsg(r.data) ?? 'GenBot không ghi được SOUL của Jarvis.', 502);
  }
  return jarvisStatus(ctx, deps);
}

/** Nhập key / nhà cung cấp / giọng Live call. Lỗi từ GenBot (vd Gemini từ chối key) ném thành GenbotLinkError status 400. */
export async function updateLive(ctx: ServerContext, input: JarvisLiveUpdate, deps: JarvisGenbotDeps = {}): Promise<JarvisStatus> {
  const ui = await resolveUi(deps);
  const bad = (msg: string) => new GenbotLinkError('GENBOT_ERROR', msg, 400);
  if (input.openaiKey !== undefined) {
    const r = await call(deps, `${ui}/api/config`, { method: 'PUT', body: JSON.stringify({ live: { key: input.openaiKey } }) });
    if (!ok(r.status)) throw bad(errMsg(r.data) ?? 'GenBot không nhận key OpenAI.');
  }
  if (input.geminiKey !== undefined) {
    const r = await call(deps, `${ui}/api/config`, { method: 'PUT', body: JSON.stringify({ tts: { geminiKey: input.geminiKey } }) });
    if (!ok(r.status) || (isObj(r.data) && str(r.data.error))) throw bad(errMsg(r.data) ?? 'GenBot không nhận key Gemini.');
  }
  if (input.provider || input.voice) {
    const cfg = liveFrom(await readConfig(deps, ui));
    const provider: LiveProvider | null = input.provider ?? (cfg.provider === 'other' ? null : cfg.provider);
    const patch: Record<string, string> = {};
    if (input.provider) patch.provider = input.provider;
    if (provider) {
      const field = provider === 'gemini' ? 'geminiVoice' : 'voice';
      const current = provider === 'gemini' ? cfg.geminiVoice : cfg.openaiVoice;
      if (input.voice) patch[field] = input.voice;
      else if (input.provider && !current) patch[field] = DEFAULT_JARVIS_VOICE[provider];
    }
    if (Object.keys(patch).length) {
      const r = await call(deps, `${ui}/api/live/settings`, { method: 'PATCH', body: JSON.stringify(patch) });
      if (!ok(r.status)) throw bad(errMsg(r.data) ?? 'GenBot không đổi được cài đặt Live call.');
    }
  }
  return jarvisStatus(ctx, deps);
}

/** Chủ chọn bot chính cho tab Chat của Jarvis. */
export async function setCeoBot(ctx: ServerContext, botId: string, deps: JarvisGenbotDeps = {}): Promise<JarvisStatus> {
  const ui = await resolveUi(deps);
  if (!(await listBots(deps, ui)).some((b) => b.id === botId)) throw new GenbotLinkError('NOT_FOUND', 'GenBot không có bot này.', 404);
  setSetting(ctx, JARVIS_CEO_SETTING, botId);
  await ensureCeoScreenBlock(deps, ui, botId);
  return jarvisStatus(ctx, deps);
}

/** Chèn/cập nhật khối dặn đọc màn hình vào SOUL bot CEO (chỉ khối aios:begin screen, phần chủ viết giữ nguyên). */
async function ensureCeoScreenBlock(deps: JarvisGenbotDeps, ui: string, botId: string): Promise<void> {
  const s = await readSoul(deps, ui, botId);
  if (!s) throw new GenbotLinkError('GENBOT_ERROR', 'Không đọc được SOUL của bot CEO.', 502);
  if (ceoSoulIsCurrent(s.soul)) return;
  const r = await call(deps, `${ui}/api/bots/${encodeURIComponent(botId)}`, { method: 'PATCH', body: JSON.stringify({ soul: applyCeoScreenBlock(s.soul) }) });
  if (!ok(r.status)) throw new GenbotLinkError('GENBOT_ERROR', errMsg(r.data) ?? 'GenBot không ghi được SOUL của bot CEO.', 502);
}

// ─── Gọi Jarvis bằng nút của AIOS (không qua khung chat GenBot) ───────────────
// Trình duyệt tự tạo kết nối WebRTC (micro + loa) rồi gửi lời mời (SDP) qua đây; GenBot chuyển sang nhà cung cấp Live
// và trả lời mời. Bot làm việc (công cụ, duyệt) ở phía GenBot qua kênh riêng, trình duyệt chỉ lo âm thanh và phụ đề.
// Chỉ các nhà cung cấp chạy WebRTC (OpenAI, Azure, endpoint riêng). Gemini/Fish/ElevenLabs dùng khung chat GenBot.

export class JarvisCallError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 409 | 502 | 503,
    /** true: giao diện nên chuyển sang gọi trong khung chat GenBot. */
    readonly fallback = false,
  ) {
    super(message);
  }
}

const WEBRTC_PROVIDERS = new Set(['openai', 'azure', 'custom']);

export async function startJarvisCall(ctx: ServerContext, sdp: string, deps: JarvisGenbotDeps = {}): Promise<{ callId: string; sdp: string }> {
  let ui: string;
  try {
    ui = await resolveUi(deps);
  } catch {
    throw new JarvisCallError('GenBot is not running. Open the GenBot app and try again.', 503);
  }
  const botId = savedJarvisBotId(ctx);
  if (!botId) throw new JarvisCallError('The Jarvis bot is not set up yet. Open Jarvis settings to create it.', 409);

  const cfg = await readConfig(deps, ui);
  const live = isObj(cfg.live) ? cfg.live : {};
  const provider = typeof live.provider === 'string' ? live.provider : 'openai';
  if (!WEBRTC_PROVIDERS.has(provider)) {
    throw new JarvisCallError(`${provider === 'gemini' ? 'Gemini Live' : 'This voice service'} calls run inside the GenBot chat.`, 409, true);
  }
  if (live.configured !== true) throw new JarvisCallError('Add a Live call key in Jarvis settings first.', 409);

  const bots = await call(deps, `${ui}/api/bots`);
  const arr = Array.isArray(bots.data) ? bots.data : isObj(bots.data) && Array.isArray(bots.data.bots) ? bots.data.bots : [];
  const bot = arr.find((b: unknown) => isObj(b) && b.id === botId) as Record<string, unknown> | undefined;
  const threadId = bot ? str(bot.threadId) : null;
  if (!bot || !threadId) throw new JarvisCallError('The Jarvis bot is missing in GenBot. Open Jarvis settings to recreate it.', 409);

  const f = deps.fetch ?? fetch;
  let res: Response;
  try {
    res = await f(`${ui}/api/live/session`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ botId, threadId, sdp, client: 'web' }),
      signal: AbortSignal.timeout(35_000),
    });
  } catch {
    throw new JarvisCallError('Could not reach GenBot to start the call.', 503);
  }
  let data: unknown = null;
  try {
    data = parseLooseJson(await res.text());
  } catch {
    /* không phải JSON */
  }
  if (!ok(res.status)) throw new JarvisCallError(errMsg(data) ?? `GenBot could not start the call (HTTP ${res.status}).`, res.status === 409 ? 409 : 502);
  const c = isObj(data) && isObj(data.call) ? data.call : null;
  const t = isObj(data) && isObj(data.transport) ? data.transport : null;
  const callId = c ? str(c.callId) : null;
  const answer = t ? str(t.sdp) : null;
  if (!callId || !answer) {
    if (callId) await endJarvisCall(callId, deps).catch(() => {});
    throw new JarvisCallError('GenBot answered without an audio connection. Use the GenBot chat to call.', 502, true);
  }
  return { callId, sdp: answer };
}

export async function endJarvisCall(callId: string, deps: JarvisGenbotDeps = {}): Promise<void> {
  const ui = await resolveUi(deps);
  await call(deps, `${ui}/api/live/call/end`, { method: 'POST', body: JSON.stringify({ callId }) });
}
