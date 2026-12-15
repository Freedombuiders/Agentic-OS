// Lấy bot thẳng từ GenBot và liên kết với AIOS: AIOS tự bật Bot API và giữ khoá (mã hoá), người dùng không chép mã hay dán khoá.
// Không bao giờ trả khoá ra ngoài và không ghi khoá vào log.
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';
import { DEFAULT_BASE_URL, newBotId, type BotRow } from '../bots/service.js';
import { detectGenbotUi } from './ui.js';

export interface GenbotBotInfo {
  id: string;
  name: string;
  title?: string;
  description: string;
  avatarUrl: string | null;
  color: string | null;
  section: string | null;
  model?: string;
  /** Bộ não / runtime GenBot gán cho bot (vd: claude, codex, grok, antigravity). */
  instanceId?: string;
  /** Loại driver của bộ não từ /api/instances (vd: claudeAgent, codex, grokAgent). */
  driverKind?: string;
  /** Tên hiển thị của bộ não từ /api/instances (nếu có). */
  providerName?: string;
  /** Tên hiển thị của model từ /api/instances (vd: Claude Sonnet 5.5, GPT-6.3-Astra). */
  modelLabel?: string;
  /** AIOS đã có khoá của bot này. */
  linked: boolean;
  /** id hàng bảng bots (dùng để ghép CSKH), null khi chưa liên kết. */
  linkedId: string | null;
  /** Bot API phía GenBot: bật, tắt, hay chưa biết. */
  botApi: 'on' | 'off' | 'unknown';
}

export type LinkErrorCode = 'GENBOT_DOWN' | 'NOT_FOUND' | 'UPGRADE' | 'KEY_EXISTS' | 'GENBOT_ERROR';

export class GenbotLinkError extends Error {
  constructor(
    readonly code: LinkErrorCode,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface GenbotDeps {
  fetch?: typeof fetch;
  cipher?: Cipher;
  /** Địa chỉ UI GenBot; bỏ trống thì dò bằng detectGenbotUi(). */
  ui?: string | null;
}

/** Đọc JSON chịu được ký tự điều khiển lọt vào trong chuỗi. */
export function parseLooseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // eslint-disable-next-line no-control-regex
    return JSON.parse(text.replace(/[\u0000-\u001F]/g, ''));
  }
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export async function resolveUi(deps: GenbotDeps): Promise<string> {
  const ui = deps.ui !== undefined ? deps.ui : await detectGenbotUi();
  if (!ui) throw new GenbotLinkError('GENBOT_DOWN', 'Chưa thấy GenBot đang chạy. Mở app GenBot rồi thử lại.', 503);
  return ui.replace(/\/+$/, '');
}

export async function call(deps: GenbotDeps, url: string, init?: RequestInit): Promise<{ status: number; data: unknown }> {
  const f = deps.fetch ?? fetch;
  let res: Response;
  try {
    res = await f(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(8000), headers: init?.body ? { 'Content-Type': 'application/json' } : undefined });
  } catch {
    throw new GenbotLinkError('GENBOT_DOWN', 'Không kết nối được GenBot. Mở app GenBot rồi thử lại.', 503);
  }
  let data: unknown = null;
  try {
    data = parseLooseJson(await res.text());
  } catch {
    data = null;
  }
  if (res.status === 403 && isObj(data) && data.upgrade) {
    throw new GenbotLinkError('UPGRADE', 'Gói GenBot hiện tại không có Bot API. Nâng gói GenBot để dùng.', 403);
  }
  return { status: res.status, data };
}

export async function fetchBots(deps: GenbotDeps, ui: string) {
  const { status, data } = await call(deps, `${ui}/api/bots`);
  if (status < 200 || status >= 300) throw new GenbotLinkError('GENBOT_ERROR', `GenBot trả lỗi ${status} khi lấy danh sách bot.`, 502);
  const arr = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.bots) ? data.bots : [];
  const out: {
    id: string;
    name: string;
    title?: string;
    model?: string;
    instanceId?: string;
    description: string;
    avatarUrl: string | null;
    color: string | null;
    section: string | null;
  }[] = [];
  for (const b of arr) {
    if (!isObj(b)) continue;
    const id = str(b.id);
    if (!id) continue;
    const sel = isObj(b.modelSelection) ? b.modelSelection : null;
    const model = sel ? str(sel.model) : null;
    const instanceId = sel ? str(sel.instanceId) : null;
    const title = str(b.title);
    out.push({
      id,
      ...(title ? { title } : {}),
      ...(model ? { model } : {}),
      ...(instanceId ? { instanceId } : {}),
      name: str(b.name) ?? id,
      description: str(b.description) ?? '',
      avatarUrl: str(b.avatarUrl),
      color: str(b.color),
      section: str(b.section),
    });
  }
  return out;
}

interface InstanceMeta {
  driverKind: string | null;
  providerName: string | null;
  modelLabels: Map<string, string>;
}

/** Đọc /api/instances từ GenBot để biết driverKind, tên bộ não và nhãn model. Lỗi hoặc 404 thì bỏ qua. */
async function fetchInstanceMap(deps: GenbotDeps, ui: string): Promise<Map<string, InstanceMeta>> {
  const map = new Map<string, InstanceMeta>();
  try {
    const { status, data } = await call(deps, `${ui}/api/instances`);
    if (status < 200 || status >= 300 || !isObj(data) || !Array.isArray(data.instances)) return map;
    for (const raw of data.instances) {
      if (!isObj(raw)) continue;
      const instanceId = str(raw.instanceId);
      if (!instanceId) continue;
      const modelLabels = new Map<string, string>();
      const opts = isObj(raw.models) && Array.isArray(raw.models.options) ? raw.models.options : [];
      for (const opt of opts) {
        if (!isObj(opt)) continue;
        const id = str(opt.id);
        const label = str(opt.label);
        if (id && label) modelLabels.set(id, label);
      }
      map.set(instanceId, {
        driverKind: str(raw.driverKind),
        providerName: str(raw.displayName),
        modelLabels,
      });
    }
  } catch {
    /* bản GenBot cũ chưa có /api/instances */
  }
  return map;
}

const rowByGenbotId = (ctx: ServerContext, genbotId: string) =>
  ctx.db.prepare('SELECT * FROM bots WHERE bot_id = ? ORDER BY (key_cipher IS NULL), created_at, rowid').get(genbotId) as BotRow | undefined;

/** Danh sách bot GenBot kèm trạng thái liên kết của AIOS. Ném GenbotLinkError khi GenBot không chạy. */
export async function listGenbotBots(ctx: ServerContext, deps: GenbotDeps = {}): Promise<GenbotBotInfo[]> {
  const ui = await resolveUi(deps);
  const [bots, instances] = await Promise.all([fetchBots(deps, ui), fetchInstanceMap(deps, ui)]);
  return Promise.all(
    bots.map(async (b) => {
      const row = rowByGenbotId(ctx, b.id);
      let botApi: GenbotBotInfo['botApi'] = 'unknown';
      try {
        const r = await call(deps, `${ui}/api/bots/${encodeURIComponent(b.id)}/bot-api`);
        if (r.status >= 200 && r.status < 300 && isObj(r.data) && typeof r.data.enabled === 'boolean') botApi = r.data.enabled ? 'on' : 'off';
      } catch {
        /* giữ 'unknown' */
      }
      const linked = !!row?.key_cipher;
      const inst = b.instanceId ? instances.get(b.instanceId) : undefined;
      const driverKind = inst?.driverKind ?? null;
      const providerName = inst?.providerName ?? null;
      const modelLabel = b.model && inst ? inst.modelLabels.get(b.model) ?? null : null;
      return {
        ...b,
        ...(driverKind ? { driverKind } : {}),
        ...(providerName ? { providerName } : {}),
        ...(modelLabel ? { modelLabel } : {}),
        linked,
        linkedId: linked ? row!.id : null,
        botApi,
      };
    }),
  );
}

/** Liên kết bot GenBot với AIOS. Trả id hàng bảng bots. Gọi lại khi đã có khoá thì không làm gì. */
export async function linkGenbotBot(
  ctx: ServerContext,
  genbotId: string,
  opts: { replaceKey?: boolean } = {},
  deps: GenbotDeps = {},
): Promise<{ id: string; name: string; created: boolean }> {
  const existing = rowByGenbotId(ctx, genbotId);
  if (existing?.key_cipher) return { id: existing.id, name: existing.name, created: false };

  const ui = await resolveUi(deps);
  const bot = (await fetchBots(deps, ui)).find((b) => b.id === genbotId);
  if (!bot) throw new GenbotLinkError('NOT_FOUND', 'GenBot không có bot này (có thể đã bị xoá).', 404);

  const base = `${ui}/api/bots/${encodeURIComponent(genbotId)}/bot-api`;
  const st = await call(deps, base);
  if (st.status < 200 || st.status >= 300 || !isObj(st.data)) throw new GenbotLinkError('GENBOT_ERROR', `GenBot trả lỗi ${st.status} khi đọc Bot API.`, 502);
  const enabled = st.data.enabled === true;
  const apiUrl = str(st.data.url);

  let key: string | null = null;
  if (!enabled) {
    const r = await call(deps, base, { method: 'POST', body: JSON.stringify({ enabled: true }) });
    if (r.status < 200 || r.status >= 300) throw new GenbotLinkError('GENBOT_ERROR', `GenBot không bật được Bot API (lỗi ${r.status}).`, 502);
    key = isObj(r.data) ? str(r.data.key) : null;
  }
  if (!key) {
    // Bot API đã bật sẵn (hoặc bật xong mà không có khoá): chỉ tạo khoá mới khi chủ đồng ý, vì khoá cũ sẽ ngừng chạy.
    if (!opts.replaceKey) {
      throw new GenbotLinkError('KEY_EXISTS', 'Bot này đã bật Bot API cho app khác. Tạo khoá mới cho AIOS sẽ làm khoá cũ ngừng chạy.', 409);
    }
    const r = await call(deps, `${base}/new-key`, { method: 'POST', body: JSON.stringify({}) });
    key = r.status >= 200 && r.status < 300 && isObj(r.data) ? str(r.data.key) : null;
    if (!key) throw new GenbotLinkError('GENBOT_ERROR', `GenBot không tạo được khoá mới (lỗi ${r.status}).`, 502);
  }

  let cipher: string;
  try {
    cipher = (deps.cipher ?? createCipher()).encrypt(key);
  } catch (e) {
    throw new GenbotLinkError('GENBOT_ERROR', (e as Error).message, 500);
  }
  let baseUrl = DEFAULT_BASE_URL;
  try {
    if (apiUrl) baseUrl = new URL(apiUrl).origin;
  } catch {
    /* dùng mặc định */
  }
  if (existing) {
    ctx.db.prepare('UPDATE bots SET name = ?, base_url = ?, key_cipher = ?, key_last4 = ? WHERE id = ?').run(bot.name, baseUrl, cipher, key.slice(-4), existing.id);
    return { id: existing.id, name: bot.name, created: false };
  }
  const id = newBotId();
  ctx.db
    .prepare("INSERT INTO bots (id, name, role, bot_id, base_url, key_cipher, key_last4) VALUES (?, ?, 'cskh', ?, ?, ?, ?)")
    .run(id, bot.name, genbotId, baseUrl, cipher, key.slice(-4));
  return { id, name: bot.name, created: true };
}

export interface GenbotBotProfile {
  id: string;
  name: string;
  title: string | null;
  description: string;
  model: string | null;
  skills: { enabled: number; total: number; items: { name: string; description: string }[] };
  /** Kết nối MCP đang bật trong GenBot (dùng chung cho cả đội bot). */
  mcp: { name: string; type: string }[];
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Hồ sơ ngắn của một bot cho thẻ hover trên sơ đồ: làm gì, skills đang bật, kết nối MCP. */
export async function getGenbotBotProfile(id: string, deps: GenbotDeps = {}): Promise<GenbotBotProfile> {
  const ui = await resolveUi(deps);
  const enc = encodeURIComponent(id);
  const [botR, skillR, mcpR] = await Promise.all([
    call(deps, `${ui}/api/bots/${enc}`),
    call(deps, `${ui}/api/bots/${enc}/skills`),
    call(deps, `${ui}/api/mcp/servers`),
  ]);
  if (botR.status === 404) throw new GenbotLinkError('NOT_FOUND', 'Không thấy bot này trong GenBot.', 404);
  const bot = isObj(botR.data) && isObj(botR.data.bot) ? botR.data.bot : isObj(botR.data) ? botR.data : {};
  const sel = isObj(bot.modelSelection) ? bot.modelSelection : {};
  const skills = isObj(skillR.data) && Array.isArray(skillR.data.skills) ? skillR.data.skills.filter(isObj) : [];
  const on = skills.filter((s) => s.enabled === true && s.sourceGone !== true);
  // Skill được ghim (listed) lên trước, rồi theo tên.
  on.sort((a, b) => Number(b.listed === true) - Number(a.listed === true) || String(a.name).localeCompare(String(b.name)));
  const servers = isObj(mcpR.data) && Array.isArray(mcpR.data.servers) ? mcpR.data.servers.filter(isObj) : [];
  return {
    id,
    name: str(bot.name) ?? id,
    title: str(bot.title),
    description: str(bot.description) ?? '',
    model: str(sel.model),
    skills: {
      enabled: on.length,
      total: skills.length,
      items: on.slice(0, 12).map((s) => ({ name: str(s.name) ?? '?', description: short(str(s.description) ?? '', 110) })),
    },
    mcp: servers.filter((s) => s.enabled !== false).map((s) => ({ name: str(s.name) ?? '?', type: str(s.type) ?? 'stdio' })),
  };
}
