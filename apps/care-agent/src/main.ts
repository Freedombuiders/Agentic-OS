// Agent trực page cho hộp thư Chăm sóc AIOS (Vercel AI SDK). Chạy: npm run dev -w @aios/care-agent (cổng 8889).
// Một tiến trình chạy NHIỀU agent: mọi agent "có sẵn" tạo ở AIOS › Chăm sóc › Bot & phân công (mỗi fanpage một agent).
// Danh sách agent và khoá lấy từ AIOS (GET /api/hooks/runner/agents, mã bí mật ở data/.care-runner-secret), đọc lại mỗi 30 giây.
//   POST /a/:id/aios      webhook "message.created" (ký HMAC bằng khoá của agent đó): xử lý nền, trả 200 ngay.
//   POST /a/:id/simulate  tab Giả lập của AIOS: chạy một lượt trên hội thoại giả, không gửi gì.
//   POST /a/:id/defaults  bộ mặc định (lời dặn, nhóm chặn, sổ tay) để AIOS nạp vào hồ sơ agent.
//   GET  /health          các agent đang chạy (không lộ khoá).
// /aios, /simulate, /defaults (không có /a/:id) giữ cho agent dùng CARE_AGENT_KEY trong .env (cách cũ).
// Mỗi agent SDK đọc danh mục và mẫu riêng từ CARE_AGENT_DATA_DIR/agents/<id>. Thư mục gốc dành cho CARE_AGENT_KEY.
// Agent ưu tiên kho POS của page. Hồ sơ quản lý lời dặn, tài liệu và nhóm chặn.
// Hội thoại thật: page để "Bật" thì gửi thẳng; "Soạn nháp chờ duyệt" thì lưu nháp; nhóm hàng cấm thì im lặng, chuyển sale.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono, type Context } from 'hono';
import { serve } from '@hono/node-server';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { Aios, type AiosThread } from './aios.js';
import { defaultInstructions, runTurn, type ChatLine, type PosSearch, type TurnResult } from './agent.js';
import { Knowledge, type QuickReply } from './knowledge.js';
import { label, parseModels } from './model.js';
import { Policy } from './policy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
// Provider credentials scoped to this process, separate from the web server and other features.
const runnerEnv = path.join(ROOT, 'data', '.care-agent.env');
if (fs.existsSync(runnerEnv)) process.loadEnvFile(runnerEnv);
const env = process.env;
const cfg = {
  port: Number(env.CARE_AGENT_PORT ?? 8889),
  aiosUrl: env.CARE_AGENT_AIOS_URL ?? `http://127.0.0.1:${env.AIOS_PORT || 4580}`,
  key: (env.CARE_AGENT_KEY ?? '').trim(),
  dataDir: path.resolve(ROOT, env.CARE_AGENT_DATA_DIR?.trim() || 'data/care-agent'),
  policyFile: path.resolve(ROOT, env.CARE_AGENT_POLICY?.trim() || 'apps/care-agent/policies/default.json'),
  shopName: env.CARE_AGENT_SHOP_NAME?.trim() || null,
  secretFile: path.resolve(ROOT, env.CARE_AGENT_RUNNER_SECRET_FILE ?? 'data/.care-runner-secret'),
};
const models = parseModels(env.CARE_AGENT_MODELS);
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), '[care-agent]', ...a);

/** Bộ dữ liệu đóng gói (đã cào) cho agent có khoá CARE_AGENT_KEY. */
interface Bundle { knowledge: Knowledge; policy: Policy; groups: ReturnType<typeof Policy.readGroups> }
function loadBundle(dir: string): Bundle | null {
  if (!fs.existsSync(dir)) return null;
  const groups = fs.existsSync(cfg.policyFile) ? Policy.readGroups(cfg.policyFile) : [];
  return { knowledge: Knowledge.load(dir), policy: new Policy(groups), groups };
}
const bundle = cfg.key ? loadBundle(cfg.dataDir) : null;
function agentBundle(id: string, key: string): Bundle | null {
  if (cfg.key && key === cfg.key) return bundle;
  if (!/^ag_[a-f0-9]+$/.test(id)) return null;
  return loadBundle(path.join(cfg.dataDir, 'agents', id));
}
const EMPTY = new Knowledge('', { products: [], quickReplies: [], docs: [] });

interface Active { source: 'aios' | 'file' | 'empty'; instructions?: string; policy: Policy; base: Knowledge; at: number }

/** Một agent đang chạy: khoá, hồ sơ (lưu đệm 1 phút), mẫu trả lời theo page (10 phút), hàng đợi hội thoại. */
class AgentRuntime {
  readonly aios: Aios;
  private active: Active;
  private readonly qrCache = new Map<string, { at: number; qrs: QuickReply[] }>();
  private readonly running = new Map<number, Promise<void>>();
  private readonly again = new Set<number>();

  constructor(readonly id: string, public name: string, readonly key: string, readonly bundle: Bundle | null) {
    this.aios = new Aios(cfg.aiosUrl, key);
    this.active = bundle
      ? { source: 'file', policy: bundle.policy, base: bundle.knowledge, at: 0 }
      : { source: 'empty', policy: Policy.empty(), base: EMPTY, at: 0 };
  }

  private get fallback(): Knowledge { return this.bundle?.knowledge ?? EMPTY; }

  verify(raw: string, sig: string | undefined): boolean {
    const want = `sha256=${crypto.createHmac('sha256', this.key).update(raw).digest('hex')}`;
    return !!sig && sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want));
  }

  /** Hồ sơ sửa trên AIOS nếu có, không thì bộ mặc định. Sửa trên AIOS có hiệu lực sau ≤ 1 phút. */
  async profile(): Promise<Active> {
    if (Date.now() - this.active.at < 60_000) return this.active;
    try {
      const p = await this.aios.profile();
      this.active = p
        ? { source: 'aios', instructions: p.instructions, policy: new Policy(p.restricted), base: this.fallback.with({ docs: p.docs.map((d) => ({ key: String(d.id), title: d.title, body: d.body })) }), at: Date.now() }
        : this.bundle
          ? { source: 'file', policy: this.bundle.policy, base: this.bundle.knowledge, at: Date.now() }
          : { source: 'empty', policy: Policy.empty(), base: EMPTY, at: Date.now() };
    } catch (e) {
      log(`[${this.name}] không đọc được hồ sơ từ AIOS, giữ bản đang dùng:`, (e as Error).message);
      this.active = { ...this.active, at: Date.now() };
    }
    return this.active;
  }
  get status() { return { source: this.active.source, docs: this.active.base.docs.length, products: this.active.base.products.length, quickReplies: this.active.base.quickReplies.length, restricted: this.active.policy.labels }; }

  /** Mẫu trả lời: bản của page trên AIOS trước; page chưa có mẫu thì dùng bộ đã cào (nếu agent có bộ dữ liệu). */
  async knowledgeFor(accountId: string | null): Promise<Knowledge> {
    const base = (await this.profile()).base;
    if (!accountId) return base;
    const hit = this.qrCache.get(accountId);
    let qrs: QuickReply[] | null = hit && Date.now() - hit.at < 10 * 60_000 ? hit.qrs : null;
    if (!qrs) {
      try {
        const list = await this.aios.quickReplies(accountId);
        qrs = list.map((q): QuickReply => ({ id: q.id, shortcut: q.shortcut, text: q.text, images: q.parts.reduce((n, p) => n + p.images.length, 0) }));
      } catch (e) { log(`[${this.name}] không đọc được mẫu trả lời từ AIOS:`, (e as Error).message); qrs = []; }
      this.qrCache.set(accountId, { at: Date.now(), qrs });
    }
    return qrs.length ? base.with({ quickReplies: qrs }) : base;
  }

  /** Tra kho POS của page (qua AIOS), ưu tiên giá và tồn kho hiện tại. */
  posSearch(accountId: string | null): PosSearch | undefined {
    if (!accountId) return undefined;
    return async (q) => {
      try { return await this.aios.products(accountId, q, 30); } catch (e) { return { error: (e as Error).message }; }
    };
  }

  /** Công cụ đọc Pancake trực tiếp, chỉ có trên hội thoại thật. */
  liveTools(conversationId: number): () => ToolSet {
    return () => ({
      tra_don_khach: tool({
        description: 'Tra các đơn gần nhất của khách này trên Pancake POS (trạng thái, tiền, mã vận đơn). Dùng khi khách hỏi đơn.',
        inputSchema: z.object({}),
        execute: async () => this.aios.mcp('pos_orders', { conversationId, limit: 5 }),
      }),
      kiem_tra_coc: tool({
        description: 'Khách báo đã chuyển khoản/cọc (thường kèm [Ảnh khách gửi: bill …]): tra Pancake POS xem tiền đã được ghi vào đơn chưa. soTien = số tiền trên bill. Chỉ khi verdict là recorded hoặc bank_received mới được nói shop đã nhận tiền; còn lại báo khách shop đang kiểm tra, hoặc chuyển người kèm kết quả tra.',
        inputSchema: z.object({ soTien: z.number().int().positive().optional() }),
        execute: async ({ soTien }) => this.aios.mcp('pos_payment', { conversationId, ...(soTien ? { amount: soTien } : {}) }),
      }),
    });
  }

  /** Hai webhook liền nhau cho cùng hội thoại: chạy lần lượt, lần sau đọc lại tin mới nhất. */
  enqueue(id: number): void {
    if (this.running.has(id)) { this.again.add(id); return; }
    const run = (async () => {
      try {
        do { this.again.delete(id); await this.handle(id); } while (this.again.has(id));
      } catch (e) { log(`[${this.name}] hội thoại ${id} lỗi:`, (e as Error).message); } finally { this.running.delete(id); }
    })();
    this.running.set(id, run);
  }

  private async handle(id: number): Promise<void> {
    const th = await this.aios.thread(id, 30);
    if (th.kind !== 'dm' || th.needsHuman || th.handledBy !== 'sdk' || th.builtinBot.mode === 'off') return;
    if (th.messages.at(-1)?.from !== 'customer') return;
    const k = await this.knowledgeFor(th.accountId);
    const pr = await this.profile();
    const lines = toLines(th);
    const t0 = Date.now();
    let r: TurnResult | null = null;
    let outcome = '';
    let error: string | null = null;
    try {
      r = await runTurn(k, models, {
        shopName: this.shopName(th.accountLabel), messages: lines, customerName: th.customer.name, instructions: pr.instructions,
        allowEmail: th.builtinBot.mode === 'on' && !!th.email,
        posSearch: th.posAccess ? this.posSearch(th.accountId) : undefined,
        extraTools: th.posAccess === 'extended' ? this.liveTools(id) : undefined,
        extraNotes: `Mã hội thoại: ${id}. Khách: ${th.customer.name ?? 'chưa rõ tên'}${th.customer.phone ? ', đã có SĐT' : ''}.`,
      }, { policy: pr.policy });
      outcome = await this.apply(th, r);
    } catch (e) {
      error = (e as Error).message;
      throw e;
    } finally {
      this.saveRun('live', { conversationId: id, accountId: th.accountId }, lines, r, outcome, Date.now() - t0, error);
    }
  }

  private shopName(pageLabel: string | null | undefined): string {
    return (this.bundle ? cfg.shopName : null) ?? pageLabel ?? this.name;
  }

  /** Ghi lịch sử lượt chạy về AIOS (không chặn). Lưu 12 tin cuối agent đã đọc. */
  saveRun(kind: 'live' | 'simulate', at: { conversationId?: number | null; accountId?: string | null }, lines: ChatLine[], r: TurnResult | null, outcome: string, durationMs: number, error: string | null): void {
    const tr = r?.trace;
    const attemptErr = tr?.attempts.length ? tr.attempts.map((a) => `${a.model}: ${a.error}`).join(' | ') : null;
    void this.aios.logRun({
      kind, conversationId: at.conversationId ?? null, accountId: at.accountId ?? null,
      action: r?.action ?? 'error', outcome, model: r?.model ?? '', reason: r?.reason ?? '', replyText: r?.text ?? null,
      blocked: r?.blocked ? { label: r.blocked.label, via: r.blocked.via, match: r.blocked.match } : null,
      template: r?.template ?? null,
      input: lines.slice(-12).map((m) => ({ from: m.from, text: (m.text || `[${m.kind ?? 'không chữ'}]`).slice(0, 4000) })),
      steps: (tr?.steps ?? []).slice(0, 40), usage: tr?.usage ?? null, durationMs,
      error: [error, attemptErr].filter(Boolean).join(' · ').slice(0, 2000) || null,
    }).catch((e) => log(`[${this.name}] không ghi được lịch sử chạy:`, (e as Error).message));
  }

  /** Làm theo kết quả lượt; trả việc đã làm để ghi lịch sử. */
  private async apply(th: AiosThread, r: TurnResult): Promise<string> {
    const a = this.aios;
    const draft = th.builtinBot.mode === 'draft';
    const tag = `${r.model}${r.toolsUsed.length ? ` · tra ${r.toolsUsed.join(', ')}` : ''}`;
    log(`[${this.name}] #${th.id} ${r.action}${r.blocked ? ' (CHẶN)' : ''}: ${r.text?.slice(0, 80) ?? '-'} | ${r.reason} | ${tag}`);
    if (r.blocked) { await a.toHuman(th.id, r.reason); return 'chặn, chuyển sale (im lặng)'; }
    if (r.action === 'skip') return 'không trả lời';
    if (r.action === 'email') {
      if (draft || !th.email || !r.email) throw new Error('Lượt này không được phép gửi email.');
      const sent = await a.sendEmail(th.id, th.email, r.email);
      if (!sent.ok) throw new Error('Chưa xác nhận được kết quả gửi email.');
      if (sent.duplicate) return 'email đã gửi từ lượt trước';
      try { await a.send(th.id, 'Dạ em đã gửi email theo yêu cầu. Mình kiểm tra hộp thư giúp em nhé ạ.'); }
      catch { return 'đã gửi email, không gửi được tin báo khách'; }
      return 'gửi email và báo khách';
    }
    if (r.action === 'template' && r.text) {
      const qid = r.template?.id ?? null;
      // Mẫu chỉ có ở bộ đã cào (chưa đồng bộ về AIOS): không có ảnh để gửi, gửi phần chữ.
      if (draft) { await a.draft(th.id, r.text, r.reason, qid ?? undefined); return `lưu nháp mẫu /${r.template?.shortcut}`; }
      if (qid) { await a.sendTemplate(th.id, qid, r.text); return `gửi mẫu /${r.template?.shortcut}`; }
      await a.send(th.id, r.text);
      return `gửi chữ của mẫu /${r.template?.shortcut}`;
    }
    if (r.action === 'reply' && r.text) {
      if (draft) { await a.draft(th.id, r.text, r.reason); return 'lưu nháp'; }
      await a.send(th.id, r.text);
      return 'gửi';
    }
    // handoff thường: nhắn một câu giữ khách (hoặc lưu nháp câu đó), rồi chuyển người.
    if (r.text) { if (draft) await a.draft(th.id, r.text, r.reason); else await a.send(th.id, r.text); }
    await a.toHuman(th.id, r.reason);
    return r.text ? (draft ? 'nháp câu giữ khách, chuyển người' : 'nhắn giữ khách, chuyển người') : 'chuyển người';
  }

  async simulate(data: z.infer<typeof SimSchema>) {
    const k = await this.knowledgeFor(data.accountId ?? null);
    const pr = await this.profile();
    const t0 = Date.now();
    let r: TurnResult;
    try {
      r = await runTurn(k, models, {
        shopName: this.shopName(data.accountLabel), messages: data.messages, instructions: pr.instructions, posSearch: this.posSearch(data.accountId ?? null),
      }, { policy: pr.policy });
    } catch (e) {
      this.saveRun('simulate', { accountId: data.accountId }, data.messages, null, '', Date.now() - t0, (e as Error).message);
      throw e;
    }
    this.saveRun('simulate', { accountId: data.accountId }, data.messages, r, 'giả lập, không gửi', Date.now() - t0, null);
    const extra = [r.toolsUsed.length ? `tra ${r.toolsUsed.join(', ')}` : null].filter(Boolean).join(' · ');
    const tpl = r.template;
    const images = tpl?.id ? Array.from({ length: Math.min(tpl.images, 10) }, (_, n) => ({ slug: `qr:${tpl.id}:${n}`, name: `/${tpl.shortcut} · ảnh ${n + 1}`, url: `/api/care/quick-replies/${tpl.id}/images/${n}` })) : [];
    const head = tpl ? `Gửi mẫu /${tpl.shortcut}${tpl.images ? ` (+${tpl.images} ảnh${tpl.id ? '' : ', chưa đồng bộ nên chỉ gửi chữ'})` : ''}. ` : '';
    return { model: r.steps ? r.model : undefined, action: r.action === 'template' ? 'reply' : r.action, text: r.text, images, reason: `${head}${r.reason}${extra ? ` (${extra})` : ''}` };
  }

  /** Bộ mặc định để AIOS nạp vào hồ sơ: bộ đã cào nếu có, không thì lời dặn chung, chưa có mục kiến thức hay nhóm chặn. */
  defaults() {
    const k = this.fallback;
    return {
      instructions: defaultInstructions(k),
      restricted: this.bundle?.groups ?? [],
      docs: k.docs.map((d) => ({ title: `${d.key} · ${d.title}`, body: d.body })),
    };
  }
}

const toLines = (th: AiosThread): ChatLine[] => th.messages.map((m) => ({ from: m.from, text: m.text, kind: m.kind, imageNote: m.imageNote ?? null }));

// ---------- Danh sách agent (từ AIOS) ----------

const agents = new Map<string, AgentRuntime>();
let lastSync = { at: 0, error: null as string | null };

function readSecret(): string | null {
  try { const s = fs.readFileSync(cfg.secretFile, 'utf8').trim(); return s.length >= 32 ? s : null; } catch { return null; }
}

/** Đồng bộ danh sách agent "có sẵn" từ AIOS. Agent có khoá CARE_AGENT_KEY được gắn bộ dữ liệu đã cào. */
async function syncAgents(): Promise<void> {
  const secret = readSecret();
  if (!secret) { lastSync = { at: Date.now(), error: `Chưa có ${path.relative(ROOT, cfg.secretFile)} (mở AIOS › Chăm sóc › Bot & phân công một lần để AIOS tạo).` }; return; }
  try {
    const res = await fetch(`${cfg.aiosUrl.replace(/\/+$/, '')}/api/hooks/runner/agents`, { headers: { authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`AIOS ${res.status}`);
    const list = ((await res.json()) as { agents: { id: string; name: string; key: string }[] }).agents;
    const seen = new Set<string>();
    for (const a of list) {
      seen.add(a.id);
      const cur = agents.get(a.id);
      if (cur && cur.key === a.key) { cur.name = a.name; continue; }
      agents.set(a.id, new AgentRuntime(a.id, a.name, a.key, agentBundle(a.id, a.key)));
      if (!cur) log(`nhận agent "${a.name}" (${a.id})${cfg.key && a.key === cfg.key ? ' · dùng bộ dữ liệu đã cào' : ''}`);
    }
    for (const id of [...agents.keys()]) if (!seen.has(id) && id !== LEGACY) { agents.delete(id); log(`bỏ agent ${id} (đã xoá, tắt hoặc không còn chạy bằng agent có sẵn)`); }
    lastSync = { at: Date.now(), error: null };
  } catch (e) {
    lastSync = { at: Date.now(), error: (e as Error).message };
  }
}

/** Agent dùng CARE_AGENT_KEY qua đường cũ (/aios…), khi nó không nằm trong danh sách agent có sẵn. */
const LEGACY = '__env__';
const legacy = cfg.key ? new AgentRuntime(LEGACY, cfg.shopName ?? 'Agent .env', cfg.key, bundle) : null;
const byKey = (key: string) => [...agents.values()].find((a) => a.key === key);

async function runtimeOf(id: string | null): Promise<AgentRuntime | null> {
  if (id === null) return legacy ? byKey(legacy.key) ?? legacy : null;
  if (!agents.has(id) && Date.now() - lastSync.at > 2_000) await syncAgents(); // agent vừa tạo: đọc lại ngay
  return agents.get(id) ?? null;
}

// ---------- HTTP ----------

const SimSchema = z.object({
  accountId: z.string().nullable().optional(), accountLabel: z.string().nullable().optional(), kind: z.enum(['dm', 'group']).default('dm'),
  messages: z.array(z.object({ from: z.enum(['customer', 'staff', 'bot']), text: z.string(), name: z.string().nullable().optional() })).min(1).max(60),
});

export const app = new Hono();
app.get('/health', (c) => c.json({
  ok: true, models: models.map(label), aios: cfg.aiosUrl, sync: lastSync,
  agents: [...agents.values()].map((a) => ({ id: a.id, name: a.name, ...a.status })),
  bundle: bundle ? { dataDir: cfg.dataDir, products: bundle.knowledge.products.length, quickReplies: bundle.knowledge.quickReplies.length } : null,
}));

/** Đọc thân, tìm agent, kiểm chữ ký. */
async function signed(c: Context, id: string | null): Promise<{ rt: AgentRuntime; raw: string } | Response> {
  const raw = await c.req.text();
  const rt = await runtimeOf(id);
  if (!rt) return c.json({ error: 'Không có agent này ở agent có sẵn (chưa tạo, đã tắt, hoặc webhook không trỏ về đây).' }, 404);
  if (!rt.verify(raw, c.req.header('x-aios-signature'))) return c.json({ error: 'bad signature' }, 401);
  return { rt, raw };
}

const onAios = async (c: Context, id: string | null) => {
  const s = await signed(c, id);
  if (s instanceof Response) return s;
  const ev = JSON.parse(s.raw) as { event?: string; conversation?: { id?: number } };
  if (ev.event === 'message.created' && ev.conversation?.id) s.rt.enqueue(Number(ev.conversation.id));
  return c.json({ ok: true });
};
const onSimulate = async (c: Context, id: string | null) => {
  const s = await signed(c, id);
  if (s instanceof Response) return s;
  const p = SimSchema.safeParse(JSON.parse(s.raw));
  if (!p.success) return c.json({ error: 'Dữ liệu giả lập không hợp lệ.' }, 400);
  if (p.data.kind === 'group') return c.json({ action: 'skip', text: null, reason: 'Agent này chỉ trực chat 1-1.' });
  try { return c.json(await s.rt.simulate(p.data)); } catch (e) { return c.json({ error: (e as Error).message }, 502); }
};
const onDefaults = async (c: Context, id: string | null) => {
  const s = await signed(c, id);
  return s instanceof Response ? s : c.json(s.rt.defaults());
};

app.post('/a/:id/aios', (c) => onAios(c, c.req.param('id')));
app.post('/a/:id/simulate', (c) => onSimulate(c, c.req.param('id')));
app.post('/a/:id/defaults', (c) => onDefaults(c, c.req.param('id')));
app.post('/aios', (c) => onAios(c, null));
app.post('/simulate', (c) => onSimulate(c, null));
app.post('/defaults', (c) => onDefaults(c, null));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!models.length) log('CHƯA có mô hình: đặt ANTHROPIC_API_KEY hoặc OPENROUTER_API_KEY trong .env.');
  serve({ fetch: app.fetch, port: cfg.port, hostname: '127.0.0.1' }, () => log(`chạy ở :${cfg.port} · mô hình ${models.map(label).join(' → ') || '(chưa có)'}${bundle ? ` · bộ dữ liệu ${bundle.knowledge.products.length} sản phẩm` : ''}`));
  void syncAgents().then(() => log(`agent có sẵn: ${agents.size}${lastSync.error ? ` (lỗi: ${lastSync.error})` : ''}`));
  setInterval(() => void syncAgents(), 30_000).unref();
}
