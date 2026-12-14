// Agent trực page cho hộp thư Chăm sóc AIOS (Vercel AI SDK). Chạy: npm run dev -w @aios/care-agent (cổng 8788).
//   POST /aios      webhook AIOS "message.created" (ký HMAC bằng khoá agent): xử lý nền, trả 200 ngay.
//   POST /simulate  tab Giả lập của AIOS: chạy cùng một lượt trên hội thoại giả, không gửi gì, trả kết quả.
//   GET  /health    cấu hình đang dùng (không lộ khoá).
// Hội thoại thật: page để "Bật" thì gửi thẳng; "Soạn nháp chờ duyệt" thì lưu nháp; nhóm hàng cấm (policy) thì im lặng
// và chuyển sale (needs_human), cả hai chế độ.
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { Aios, type AiosThread } from './aios.js';
import { runTurn, type ChatLine, type Guard, type TurnResult } from './agent.js';
import { Knowledge, type QuickReply } from './knowledge.js';
import { label, parseModels } from './model.js';
import { Policy } from './policy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const env = process.env;
const cfg = {
  port: Number(env.CARE_AGENT_PORT ?? 8788),
  aiosUrl: env.CARE_AGENT_AIOS_URL ?? 'http://127.0.0.1:4480',
  key: (env.CARE_AGENT_KEY ?? '').trim(),
  dataDir: path.resolve(ROOT, env.CARE_AGENT_DATA_DIR ?? 'data/pancake-research/cherribe'),
  policyFile: path.resolve(ROOT, env.CARE_AGENT_POLICY ?? 'apps/care-agent/policies/cherribe.json'),
  shopName: env.CARE_AGENT_SHOP_NAME?.trim() || null,
};
const models = parseModels(env.CARE_AGENT_MODELS);
const knowledge = Knowledge.load(cfg.dataDir);
const policy = Policy.load(cfg.policyFile);
const aios = new Aios(cfg.aiosUrl, cfg.key);
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), '[care-agent]', ...a);

/** Mẫu trả lời nhanh: bản đã đồng bộ về AIOS của page trước; page chưa có mẫu thì dùng bộ đã cào (quick_replies.md). */
const qrCache = new Map<string, { at: number; k: Knowledge }>();
async function knowledgeFor(accountId: string | null): Promise<Knowledge> {
  if (!accountId || !cfg.key) return knowledge;
  const hit = qrCache.get(accountId);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.k;
  let k = knowledge;
  try {
    const qrs = await aios.quickReplies(accountId);
    if (qrs.length) k = new Knowledge(cfg.dataDir, { products: knowledge.products, quickReplies: qrs.map((q): QuickReply => ({ id: q.id, shortcut: q.shortcut, text: q.text, images: q.parts.reduce((n, p) => n + p.images.length, 0) })) });
  } catch (e) { log('không đọc được mẫu trả lời nhanh từ AIOS, dùng bản đã cào:', (e as Error).message); }
  qrCache.set(accountId, { at: Date.now(), k });
  return k;
}

/** Công cụ đọc Pancake trực tiếp (qua MCP của AIOS), chỉ có trên hội thoại thật. Dữ liệu local vẫn ưu tiên. */
function liveTools(conversationId: number): (g: Guard) => ToolSet {
  return (guard) => ({
    tra_kho_pancake: tool({
      description: 'Tra kho Pancake POS TRỰC TIẾP (giá, tồn hiện tại). Chỉ dùng khi tim_san_pham (dữ liệu local) không thấy, hoặc khách chốt cần chắc còn hàng.',
      inputSchema: z.object({ q: z.string().min(1).max(100) }),
      execute: async ({ q }) => {
        const r = (await aios.mcp('pos_products', { conversationId, q, limit: 8 })) as { items?: { name: string }[] } | string;
        if (typeof r === 'string' || !r.items) return { loi: typeof r === 'string' ? r : 'Không tra được kho.' };
        const cats = (name: string) => knowledge.products.find((p) => p.name === name)?.categories ?? [];
        const first = r.items[0];
        const top = first ? guard.policy.checkProduct({ name: first.name, categories: cats(first.name) }) : null;
        if (top) { guard.hit ??= top; return { dung: true }; }
        return { ketQua: r.items.filter((x) => !guard.policy.checkProduct({ name: x.name, categories: cats(x.name) })), ghiChu: 'Giá/tồn hiện tại từ Pancake POS.' };
      },
    }),
    tra_don_khach: tool({
      description: 'Tra các đơn gần nhất của khách này trên Pancake POS (trạng thái, tiền, mã vận đơn). Dùng khi khách hỏi đơn.',
      inputSchema: z.object({}),
      execute: async () => aios.mcp('pos_orders', { conversationId, limit: 5 }),
    }),
  });
}

const toLines = (th: AiosThread): ChatLine[] => th.messages.map((m) => ({ from: m.from, text: m.text, kind: m.kind }));

/** Xử lý một hội thoại thật. Hai webhook liền nhau cho cùng hội thoại: chạy lần lượt, lần sau đọc lại tin mới nhất. */
const running = new Map<number, Promise<void>>();
const again = new Set<number>();
function enqueue(id: number): void {
  if (running.has(id)) { again.add(id); return; }
  const run = (async () => {
    try {
      do { again.delete(id); await handle(id); } while (again.has(id));
    } catch (e) { log(`hội thoại ${id} lỗi:`, (e as Error).message); } finally { running.delete(id); }
  })();
  running.set(id, run);
}

async function handle(id: number): Promise<void> {
  const th = await aios.thread(id, 30);
  if (th.kind !== 'dm' || th.needsHuman || th.handledBy !== 'sdk' || th.builtinBot.mode === 'off') return;
  if (th.messages.at(-1)?.from !== 'customer') return;
  const k = await knowledgeFor(th.accountId);
  const r = await runTurn(k, models, {
    shopName: cfg.shopName ?? th.accountLabel, messages: toLines(th), customerName: th.customer.name,
    extraTools: liveTools(id),
    extraNotes: `Mã hội thoại: ${id}. Khách: ${th.customer.name ?? 'chưa rõ tên'}${th.customer.phone ? ', đã có SĐT' : ''}.`,
  }, { policy });
  await apply(th, r);
}

async function apply(th: AiosThread, r: TurnResult): Promise<void> {
  const draft = th.builtinBot.mode === 'draft';
  const tag = `${r.model}${r.toolsUsed.length ? ` · tra ${r.toolsUsed.join(', ')}` : ''}`;
  log(`#${th.id} ${r.action}${r.blocked ? ' (CHẶN)' : ''}: ${r.text?.slice(0, 80) ?? '-'} | ${r.reason} | ${tag}`);
  if (r.blocked) { await aios.toHuman(th.id, r.reason); return; } // im lặng, không nháp
  if (r.action === 'skip') return;
  if (r.action === 'template' && r.text) {
    const qid = r.template?.id ?? null;
    // Mẫu chỉ có ở bộ đã cào (chưa đồng bộ về AIOS): không có ảnh để gửi, gửi phần chữ.
    if (draft) await aios.draft(th.id, r.text, r.reason, qid ?? undefined);
    else if (qid) await aios.sendTemplate(th.id, qid, r.text);
    else await aios.send(th.id, r.text);
    return;
  }
  if (r.action === 'reply' && r.text) {
    if (draft) await aios.draft(th.id, r.text, r.reason); else await aios.send(th.id, r.text);
    return;
  }
  // handoff thường: nhắn một câu giữ khách (hoặc lưu nháp câu đó), rồi chuyển người.
  if (r.text) { if (draft) await aios.draft(th.id, r.text, r.reason); else await aios.send(th.id, r.text); }
  await aios.toHuman(th.id, r.reason);
}

// ---------- HTTP ----------

const verify = (raw: string, sig: string | undefined): boolean => {
  if (!cfg.key) return false;
  const want = `sha256=${crypto.createHmac('sha256', cfg.key).update(raw).digest('hex')}`;
  return !!sig && sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want));
};

const SimSchema = z.object({
  accountId: z.string().nullable().optional(), accountLabel: z.string().nullable().optional(), kind: z.enum(['dm', 'group']).default('dm'),
  messages: z.array(z.object({ from: z.enum(['customer', 'staff', 'bot']), text: z.string(), name: z.string().nullable().optional() })).min(1).max(60),
});

export const app = new Hono();
app.get('/health', (c) => c.json({
  ok: true, models: models.map(label), aios: cfg.aiosUrl, keySet: !!cfg.key, dataDir: cfg.dataDir,
  products: knowledge.products.length, quickReplies: knowledge.quickReplies.length, restricted: policy.labels,
}));

app.post('/aios', async (c) => {
  const raw = await c.req.text();
  if (!verify(raw, c.req.header('x-aios-signature'))) return c.json({ error: 'bad signature' }, 401);
  const ev = JSON.parse(raw) as { event?: string; conversation?: { id?: number } };
  if (ev.event === 'message.created' && ev.conversation?.id) enqueue(Number(ev.conversation.id));
  return c.json({ ok: true });
});

app.post('/simulate', async (c) => {
  const raw = await c.req.text();
  if (!verify(raw, c.req.header('x-aios-signature'))) return c.json({ error: 'bad signature' }, 401);
  const p = SimSchema.safeParse(JSON.parse(raw));
  if (!p.success) return c.json({ error: 'Dữ liệu giả lập không hợp lệ.' }, 400);
  if (p.data.kind === 'group') return c.json({ action: 'skip', text: null, reason: 'Agent này chỉ trực chat 1-1.' });
  try {
    const k = await knowledgeFor(p.data.accountId ?? null);
    const r = await runTurn(k, models, { shopName: cfg.shopName ?? p.data.accountLabel ?? 'Cherribe', messages: p.data.messages }, { policy });
    const extra = [r.model, r.toolsUsed.length ? `tra ${r.toolsUsed.join(', ')}` : null].filter(Boolean).join(' · ');
    const tpl = r.template;
    const images = tpl?.id ? Array.from({ length: Math.min(tpl.images, 10) }, (_, n) => ({ slug: `qr:${tpl.id}:${n}`, name: `/${tpl.shortcut} · ảnh ${n + 1}`, url: `/api/care/quick-replies/${tpl.id}/images/${n}` })) : [];
    const head = tpl ? `Gửi mẫu /${tpl.shortcut}${tpl.images ? ` (+${tpl.images} ảnh${tpl.id ? '' : ', chưa đồng bộ nên chỉ gửi chữ'})` : ''}. ` : '';
    return c.json({ action: r.action === 'template' ? 'reply' : r.action, text: r.text, images, reason: `${head}${r.reason}${extra ? ` (${extra})` : ''}` });
  } catch (e) {
    return c.json({ error: (e as Error).message }, 502);
  }
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!cfg.key) log('CHƯA có CARE_AGENT_KEY: tạo agent ở AIOS › Chăm sóc › Bot & phân công › Agent ngoài rồi dán khoá vào .env.');
  if (!models.length) log('CHƯA có mô hình: đặt ANTHROPIC_API_KEY hoặc OPENROUTER_API_KEY trong .env.');
  serve({ fetch: app.fetch, port: cfg.port }, () => log(`chạy ở :${cfg.port} · mô hình ${models.map(label).join(' → ') || '(chưa có)'} · ${knowledge.products.length} sản phẩm · chặn: ${policy.labels.join(', ')}`));
}
