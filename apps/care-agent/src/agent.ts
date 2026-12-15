// Một lượt của agent: đọc hội thoại, tra sản phẩm/mẫu/mục kiến thức, rồi kết thúc bằng đúng một công cụ
// gui_mau | tra_loi | chuyen_nguoi | bo_qua. Hàm này KHÔNG gửi gì: main.ts quyết định gửi thật, lưu nháp hay chỉ trả kết quả giả lập.
// Vòng lặp và chuyển người theo cách của Rocket chat (packages/ai: loop-control.ts, aiPolicies.handoff).
import { generateText, hasToolCall, isStepCount, tool, type LanguageModel, type ModelMessage, type ToolSet } from 'ai';
import { z } from 'zod';
import type { Knowledge } from './knowledge.js';
import { createModel, label, type ModelSpec } from './model.js';
import { describeHit, Policy, type PolicyHit } from './policy.js';

export interface ChatLine { from: 'customer' | 'staff' | 'bot'; text: string; kind?: string; name?: string | null; /** Phần AIOS đọc được từ ảnh khách gửi. */ imageNote?: string | null }
export interface TurnInput {
  shopName: string;
  messages: ChatLine[];
  customerName?: string | null;
  /** Công cụ thêm khi chạy trên hội thoại thật (tra kho/đơn Pancake…), nhận Guard để áp cùng chính sách. */
  extraTools?: (guard: Guard) => ToolSet;
  extraNotes?: string;
  /** Lời dặn của shop (hồ sơ trên AIOS). Trống: dùng defaultInstructions. */
  instructions?: string;
  /** Tra kho POS của page; dùng cho tim_san_pham khi không có catalog local. */
  posSearch?: PosSearch;
}
/** template: gửi nguyên một mẫu của shop (chữ + ảnh của mẫu); text là chữ sẽ gửi (đã sửa giá nếu cần). */
export type TurnAction = 'reply' | 'template' | 'handoff' | 'skip';
export interface TemplatePick { shortcut: string; id: number | null; images: number }
export interface TurnResult {
  action: TurnAction; text: string | null; reason: string; model: string; steps: number; toolsUsed: string[];
  /** Có: gặp nhóm hàng bot không tự chăm. Luôn đi với action 'handoff' và text null (không nhắn khách). */
  blocked?: PolicyHit;
  /** Có khi action 'template'. */
  template?: TemplatePick;
  /** Chi tiết để lưu lịch sử chạy: công cụ đã gọi (đầu vào, kết quả), token, các lần thử mô hình lỗi. */
  trace?: TurnTrace;
}
export interface TurnTrace {
  steps: { tool: string; input?: unknown; output?: unknown }[];
  usage?: { inputTokens?: number; outputTokens?: number };
  attempts: { model: string; error: string }[];
}

/** Trạng thái chặn dùng chung giữa các công cụ trong một lượt. */
export interface Guard { policy: Policy; hit: PolicyHit | null }

const MAX_STEPS = 8;
const TERMINAL = ['gui_mau', 'tra_loi', 'chuyen_nguoi', 'bo_qua'] as const;

/** Lời dặn mặc định của shop (giọng, luật, khi nào chuyển người). Trên AIOS sửa được ở hồ sơ agent; phần cố định nằm ở buildSystem. */
export function defaultInstructions(k: Knowledge): string {
  // Shop không có bộ dữ liệu đã cào (agent mới tạo trên AIOS): lời dặn chung, chủ shop sửa tiếp ở Hồ sơ.
  if (!k.coreRules()) return genericInstructions();
  return [
    'Shop mẹ và bé ở Hà Nội, nhắn Messenger với khách.',
    '',
    'GIỌNG SHOP (học từ chat thật của nhân viên):',
    '- Xưng "em", gọi khách "chị" (hoặc "mom", "anh" nếu khách là nam). Mở bằng "Dạ", kết "ạ" vừa phải. Emoji 🌷💕🌹 thỉnh thoảng.',
    '- Tin ngắn 1–3 câu, một ý, tối đa một câu hỏi. Không gạch đầu dòng, không in đậm, không tiêu đề kiểu markdown.',
    '- Báo giá theo công thức shop: tên + xuất xứ → giá dạng "👉 Giá: …k" → bậc giá/DATE nếu có → vài dòng công dụng ✅ → câu chốt có số lượng ("Mình lấy cho bé mấy … em lên đơn ạ").',
    '- Không câu sáo ("Rất vui được hỗ trợ", "Câu hỏi hay"), không khan hiếm giả ("có khách khác cũng muốn mua"), không hứa "100%", không nói kiểu chữa bệnh.',
    '',
    'LUẬT SHOP (đã thấy trong chat, phải giữ):',
    k.coreRules(),
    '',
    'VIỆC NÀO TỰ LÀM, VIỆC NÀO CHUYỂN NGƯỜI:',
    k.autonomyTable(),
    '',
    'HÀNG VÀ GIÁ:',
    '- Tồn ÂM nghĩa là hàng order đang nhận đặt (khách đặt nhiều hơn hàng sẵn), KHÔNG phải hết hàng: báo giá, nói là hàng order, mức cọc và thời gian về theo mục kiến thức về order/cọc, rồi xin SĐT và địa chỉ. Tồn dương là hàng sẵn. Tồn đúng 0 thì chưa chắc: nói em kiểm lại rồi báo.',
    '- Giá và tồn trong dữ liệu là bản chụp ngày 13/12. Lên đơn thật, xác nhận tiền, gửi bù hay hoàn tiền là việc của người: không tự hứa. Khiếu nại thiếu/lỗi hàng thì xin video mở hàng và SĐT đơn, không hứa gửi bù.',
    '',
    'CHUYỂN NGƯỜI (chuyen_nguoi):',
    '- Khách đòi gặp người thật; khiếu nại, hàng lỗi, hoàn tiền, huỷ đơn đã cọc/CK; bill CK cần đối soát; khách bực, dùng từ "lừa đảo".',
    '- Sức khoẻ có dấu hiệu nguy hiểm (bé dưới 3 tháng ho/sốt, khó thở, sốt trên 38,5°C, đang dùng thuốc bác sĩ kê, mẹ bầu/cho con bú hỏi thuốc).',
    '- Cần tạo/sửa đơn thật trong POS, hoặc không tìm ra sản phẩm sau 2 lần tra.',
    '- Chào hỏi, hỏi giá, hỏi size thông thường thì KHÔNG chuyển người.',
  ].join('\n');
}

/** Lời dặn mặc định cho shop mới (chưa có sổ tay riêng). */
export function genericInstructions(): string {
  return [
    'Shop bán hàng online, nhắn Messenger với khách. (Sửa đoạn này: shop bán gì, ở đâu, khách là ai.)',
    '',
    'GIỌNG SHOP:',
    '- Xưng "em", gọi khách "chị"/"anh" theo cách khách xưng. Mở bằng "Dạ", kết "ạ" vừa phải, emoji thỉnh thoảng.',
    '- Tin ngắn 1–3 câu, một ý, tối đa một câu hỏi. Không gạch đầu dòng, không in đậm, không tiêu đề.',
    '- Báo giá: tên sản phẩm → "👉 Giá: …k" → vài ý chính → câu chốt có số lượng ("Mình lấy mấy … em lên đơn ạ").',
    '- Không câu sáo ("Rất vui được hỗ trợ"), không khan hiếm giả, không hứa "100%".',
    '',
    'LUẬT SHOP:',
    '- Giá, tồn kho lấy từ tim_san_pham (kho Pancake POS của page). Không thấy thì nói em kiểm tra lại rồi báo, không đoán.',
    '- Khách muốn mua: xin tên, SĐT, địa chỉ nhận hàng để lên đơn. Không tự xác nhận đã lên đơn hay đã nhận tiền.',
    '- Phí ship, thời gian giao, chính sách đổi trả: chỉ nói khi có trong mục kiến thức hoặc mẫu trả lời của shop.',
    '',
    'CHUYỂN NGƯỜI (chuyen_nguoi):',
    '- Khách đòi gặp người thật; khiếu nại, hàng lỗi, hoàn tiền, huỷ đơn đã chuyển khoản; bill chuyển khoản cần đối soát; khách bực.',
    '- Cần tạo/sửa đơn thật, hoặc không tìm ra sản phẩm sau 2 lần tra.',
    '- Chào hỏi, hỏi giá, hỏi size thông thường thì KHÔNG chuyển người.',
  ].join('\n');
}

/**
 * Lời dặn gửi mô hình = lời dặn của shop (sửa được trên AIOS) + phần cố định về cách dùng công cụ (không cho sửa,
 * để sửa lời dặn không làm hỏng vòng lặp).
 */
export function buildSystem(k: Knowledge, shopName: string, extraNotes?: string, instructions?: string, restricted: string[] = []): string {
  const docs = k.docs.map((d) => `- ${d.key}: ${d.title}`).join('\n');
  return [
    `Bạn là nhân viên trực page "${shopName}", nhắn tin với khách. Viết tiếng Việt.`,
    '',
    'LỜI DẶN CỦA SHOP:',
    (instructions ?? '').trim() || defaultInstructions(k),
    '',
    'CÁCH LÀM MỖI LƯỢT (cố định):',
    '1. Đọc tin cuối của khách. Hỏi sản phẩm, giá, size, còn hàng: gọi tim_san_pham trước khi trả lời. Không bịa giá, size, tồn kho, ngày hàng về.',
    '2. Có tình huống quen (xin địa chỉ, STK, cọc, nhắc CK, địa chỉ kho…): gọi tim_mau_tra_loi và dùng đúng văn mẫu của shop (giá trong mẫu có thể cũ: lấy giá từ tim_san_pham).',
    '3. Tình huống cần luật chi tiết: gọi doc_kien_thuc đúng mục, kèm từ khoá.',
    '4. Kết thúc lượt bằng đúng MỘT công cụ: gui_mau (gửi nguyên mẫu của shop), tra_loi (tự viết), chuyen_nguoi (cần người thật), hoặc bo_qua (khách chỉ "ok", "vâng", sticker… không cần đáp).',
    '   Shop trả lời bằng mẫu là chính: tình huống có mẫu khớp (STK/QR chuyển khoản, cọc, địa chỉ, bảng giá, bảng size, chính sách…) thì ưu tiên gui_mau với phím tắt. Mẫu gửi kèm ảnh của nó. Chỉ điền text khi phải sửa (giá mới từ tim_san_pham, thêm tên bé…), giữ nguyên giọng mẫu. Mẫu không khớp hẳn thì tự viết bằng tra_loi.',
    '5. Khi chuyển người vẫn viết một câu giữ khách trong "text" (ví dụ "Dạ chị chờ em xíu, em kiểm tra rồi báo mình ngay ạ").',
    '   Tin có [Ảnh khách gửi: …] là phần AIOS đọc từ ảnh khách gửi, dùng như lời khách. Ảnh chuyển khoản chỉ là ảnh khách gửi, chưa chắc tiền đã về: không tự khẳng định đã nhận tiền; ghi số tiền và nội dung chuyển khoản đọc được vào lý do khi chuyển người.',
    ...(restricted.length ? [
      `6. Nhóm hàng do sale tự chăm, agent KHÔNG nhắc tới: ${restricted.join('; ')}. Không liệt kê, không ví dụ, không so sánh các món này (câu có nhắc sẽ bị huỷ và chuyển sale). Khách hỏi chung (thời gian order, giá, cọc…) thì trả lời cho nhóm hàng khác hoặc hỏi khách đang quan tâm món nào.`,
    ] : []),
    '',
    docs ? `Mục kiến thức đọc được bằng doc_kien_thuc (truyền mã ở đầu dòng):\n${docs}` : 'Chưa có mục kiến thức nào.',
    extraNotes ? `\n${extraNotes}` : '',
  ].join('\n');
}

/** Hội thoại → tin cho mô hình: khách = user, shop/bot = assistant; tin đầu phải là của khách. */
export function toModelMessages(lines: ChatLine[]): ModelMessage[] {
  const out: ModelMessage[] = [];
  for (const m of lines) {
    const seen = m.imageNote ? `[Ảnh khách gửi: ${m.imageNote.replace(/\s*\n\s*/g, '; ')}]` : '';
    const text = [(m.text || '').trim(), seen].filter(Boolean).join(' ') || `[${m.kind && m.kind !== 'text' ? m.kind : 'tin không có chữ'}]`;
    const role = m.from === 'customer' ? 'user' : 'assistant';
    const prev = out.at(-1);
    if (prev && prev.role === role && typeof prev.content === 'string') prev.content = `${prev.content}\n${text}`;
    else out.push({ role, content: text } as ModelMessage);
  }
  if (out[0]?.role !== 'user') out.unshift({ role: 'user', content: '(khách mở hội thoại)' });
  return out;
}

/** Tra sản phẩm ở kho Pancake POS của page (qua AIOS). */
export type PosSearch = (q: string) => Promise<{ items: { name: string; [k: string]: unknown }[] } | { error: string }>;

export function knowledgeTools(k: Knowledge, guard: Guard, posSearch?: PosSearch): ToolSet {
  // Shop không có catalog local: tim_san_pham tra thẳng kho POS của page.
  const fromPos = !k.products.length && posSearch;
  return {
    tim_san_pham: fromPos ? tool({
      description: 'Tìm sản phẩm của shop trong kho Pancake POS của page (tên, mã, thuộc tính). Trả giá bán, biến thể, tồn hiện tại.',
      inputSchema: z.object({ q: z.string().min(1).max(100).describe('Từ khoá, ví dụ "áo thun trắng", mã sản phẩm') }),
      execute: async ({ q }) => {
        const r = await posSearch(q);
        if ('error' in r) return { ketQua: [], loi: r.error };
        const top = r.items[0] ? guard.policy.checkProduct({ name: r.items[0].name, categories: [] }) : null;
        if (top) { guard.hit ??= top; return { dung: true }; }
        const hits = r.items.filter((x) => !guard.policy.checkProduct({ name: x.name, categories: [] })).slice(0, 8);
        return hits.length ? { ketQua: hits, ghiChu: 'Giá/tồn hiện tại từ Pancake POS.' } : { ketQua: [], ghiChu: 'Không thấy trong kho. Thử từ khoá khác hoặc hỏi khách ảnh/tên sản phẩm.' };
      },
    }) : tool({
      description: 'Tìm sản phẩm của shop theo tên, mã, dòng, thuộc tính (bỏ dấu được). Trả giá, các lựa chọn (size/màu/mẫu), biến thể còn hàng, ảnh.',
      inputSchema: z.object({ q: z.string().min(1).max(120).describe('Từ khoá, ví dụ "áo dài bé gái", "kidsten", "xịt mũi zarbee"') }),
      execute: async ({ q }) => {
        const all = k.searchProducts(q, 6);
        // Chốt 2: sản phẩm đứng đầu thuộc nhóm cấm → dừng lượt (stopWhen), không đưa dữ liệu cho mô hình.
        const top = all[0] ? guard.policy.checkProduct(all[0]) : null;
        if (top) { guard.hit ??= top; return { dung: true }; }
        const hits = all.filter((p) => !guard.policy.checkProduct(p)).map(({ categories: _c, ...p }) => p);
        return hits.length ? { ketQua: hits, ghiChu: 'Giá/tồn chụp ngày 13/12 (dữ liệu local).' } : { ketQua: [], ghiChu: 'Không thấy trong dữ liệu local. Thử từ khoá khác, tra kho Pancake nếu có công cụ, hoặc hỏi khách ảnh/tên sản phẩm.' };
      },
    }),
    tim_mau_tra_loi: tool({
      description: 'Tìm mẫu trả lời nhanh của shop theo phím tắt (dchi, cty, coc, kho, ck, kmoi…) hoặc từ khoá. Dùng đúng văn mẫu; giá trong mẫu có thể cũ.',
      inputSchema: z.object({ q: z.string().min(1).max(80) }),
      execute: async ({ q }) => ({ mau: k.searchQuickReplies(q, 5).map((r) => ({ phimTat: r.shortcut || null, noiDung: r.text.slice(0, 1500), anh: r.images ?? 0 })) }),
    }),
    doc_kien_thuc: tool({
      description: 'Đọc một mục kiến thức của shop (sổ tay, chính sách, quy trình). muc là mã ở đầu dòng trong danh sách mục kiến thức. Kèm tuKhoa để chỉ lấy đoạn liên quan.',
      inputSchema: z.object({ muc: z.string().min(1).max(60), tuKhoa: z.string().max(120).optional() }),
      execute: async ({ muc, tuKhoa }) => ({ noiDung: k.doc(muc, tuKhoa, 10_000) }),
    }),
  };
}

const terminalTools = {
  gui_mau: tool({
    description: 'Kết thúc lượt: gửi nguyên một mẫu trả lời nhanh của shop (chữ rồi ảnh của mẫu). phimTat lấy từ tim_mau_tra_loi. text: chỉ điền khi phải sửa chữ của mẫu (giá, tên…); bỏ trống = gửi nguyên văn.',
    inputSchema: z.object({ phimTat: z.string().min(1).max(40), text: z.string().max(2000).optional(), lyDo: z.string().max(300).describe('Lý do ngắn cho nhân viên đọc') }),
  }),
  tra_loi: tool({
    description: 'Kết thúc lượt: gửi tin cho khách. text là đúng nội dung khách sẽ đọc (có thể nhiều dòng).',
    inputSchema: z.object({ text: z.string().min(1).max(2000), lyDo: z.string().max(300).describe('Lý do ngắn cho nhân viên đọc') }),
  }),
  chuyen_nguoi: tool({
    description: 'Kết thúc lượt: chuyển hội thoại cho nhân viên thật. text = một câu giữ khách (để trống nếu không cần nhắn).',
    inputSchema: z.object({ lyDo: z.string().min(1).max(300), text: z.string().max(500).optional() }),
  }),
  bo_qua: tool({
    description: 'Kết thúc lượt: không cần trả lời (khách chỉ "ok", "vâng", cảm ơn đã đủ, sticker…).',
    inputSchema: z.object({ lyDo: z.string().min(1).max(300) }),
  }),
};

export interface RunDeps { generate?: typeof generateText; createModel?: (s: ModelSpec) => LanguageModel; policy?: Policy }

/** Tin khách kể từ tin cuối của shop/bot: phần agent đang phải trả lời. */
export function pendingCustomer(lines: ChatLine[]): ChatLine[] {
  let i = lines.length;
  while (i > 0 && lines[i - 1]!.from === 'customer') i--;
  return lines.slice(i);
}

const blockedResult = (hit: PolicyHit, model: string, steps: number, toolsUsed: string[]): TurnResult =>
  ({ action: 'handoff', text: null, reason: describeHit(hit), model, steps, toolsUsed, blocked: hit });

/** Chạy một lượt, thử lần lượt các mô hình (chỉ đổi mô hình khi chưa chạy được bước nào). */
export async function runTurn(k: Knowledge, models: ModelSpec[], input: TurnInput, deps: RunDeps = {}): Promise<TurnResult> {
  const generate = deps.generate ?? generateText;
  const make = deps.createModel ?? ((s: ModelSpec) => createModel(s));
  const messages = toModelMessages(input.messages);
  const policy = deps.policy ?? Policy.empty();
  const system = buildSystem(k, input.shopName, input.extraNotes, input.instructions, policy.labels);
  // Chốt 1: tin khách chưa được trả lời có từ khoá nhóm cấm → chuyển sale ngay, không gọi mô hình.
  for (const m of pendingCustomer(input.messages)) {
    const hit = policy.checkMessage([m.text, m.imageNote ?? ''].join(' ')); // ảnh sản phẩm sức khoẻ cũng chặn
    if (hit) return blockedResult(hit, 'không gọi mô hình', 0, []);
  }
  // Sau chốt 1: ca bị chặn không cần mô hình, chạy được cả khi chưa có key.
  if (!models.length) throw new Error('Chưa cấu hình mô hình: đặt ANTHROPIC_API_KEY hoặc OPENROUTER_API_KEY (hoặc CARE_AGENT_MODELS) trong .env.');
  let lastErr: unknown = null;
  const attempts: TurnTrace['attempts'] = [];
  for (const spec of models) {
    const guard: Guard = { policy, hit: null };
    const tools = { ...knowledgeTools(k, guard, input.posSearch), ...(input.extraTools?.(guard) ?? {}), ...terminalTools };
    const lookups = Object.keys(tools).filter((n) => !(TERMINAL as readonly string[]).includes(n));
    let model: LanguageModel;
    try { model = make(spec); } catch (e) { lastErr = e; attempts.push({ model: label(spec), error: e instanceof Error ? e.message : String(e) }); continue; }
    try {
      const res = await generate({
        model, system, messages, tools,
        toolChoice: 'required',
        stopWhen: [hasToolCall(...TERMINAL), isStepCount(MAX_STEPS), () => guard.hit !== null],
        // Hai bước cuối chỉ còn công cụ kết thúc: không để agent tra mãi mà không trả lời.
        prepareStep: ({ stepNumber }) => (stepNumber >= MAX_STEPS - 2 ? { activeTools: [...TERMINAL] } : { activeTools: [...lookups, ...TERMINAL] }),
        maxRetries: 1,
        timeout: { totalMs: 150_000 },
      } as Parameters<typeof generateText>[0]);
      const trace: TurnTrace = { ...traceOf(res), attempts };
      const out = { ...toResult(res, label(spec), k), trace };
      if (guard.hit) return { ...blockedResult(guard.hit, out.model, out.steps, out.toolsUsed), trace };
      // Chốt 3: câu sắp gửi nhắc nhóm cấm → bỏ câu, chuyển sale.
      const late = out.text ? policy.checkReply(out.text) : null;
      if (late) return { ...blockedResult(late, out.model, out.steps, out.toolsUsed), trace };
      return out;
    } catch (e) {
      lastErr = e;
      attempts.push({ model: label(spec), error: e instanceof Error ? e.message : String(e) });
      // Lỗi giữa chừng sau khi đã chạy công cụ: công cụ tra cứu không có tác dụng phụ nên thử mô hình sau vẫn an toàn.
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

type GenResult = {
  steps: { toolCalls: { toolName: string; input: unknown; toolCallId?: string }[]; toolResults?: { toolName: string; output?: unknown; toolCallId?: string }[] }[];
  text: string;
  totalUsage?: { inputTokens?: number; outputTokens?: number };
  usage?: { inputTokens?: number; outputTokens?: number };
};

/** Các công cụ đã gọi theo thứ tự, ghép với kết quả (theo toolCallId, không có thì theo tên). */
export function traceOf(res: GenResult): Omit<TurnTrace, 'attempts'> {
  const steps: TurnTrace['steps'] = [];
  for (const st of res.steps) {
    const results = [...(st.toolResults ?? [])];
    for (const call of st.toolCalls) {
      const i = results.findIndex((r) => (call.toolCallId && r.toolCallId ? r.toolCallId === call.toolCallId : r.toolName === call.toolName));
      const out = i >= 0 ? results.splice(i, 1)[0]!.output : undefined;
      steps.push({ tool: call.toolName, input: call.input, ...(out !== undefined ? { output: out } : {}) });
    }
  }
  const u = res.totalUsage ?? res.usage;
  return { steps, ...(u ? { usage: { inputTokens: u.inputTokens, outputTokens: u.outputTokens } } : {}) };
}

export function toResult(res: GenResult, model: string, k?: Knowledge): TurnResult {
  const calls = res.steps.flatMap((s) => s.toolCalls);
  const toolsUsed = calls.map((c) => c.toolName).filter((n) => !(TERMINAL as readonly string[]).includes(n));
  const end = [...calls].reverse().find((c) => (TERMINAL as readonly string[]).includes(c.toolName));
  const base = { model, steps: res.steps.length, toolsUsed };
  if (!end) {
    const text = res.text.trim();
    return text ? { ...base, action: 'reply', text, reason: 'Mô hình trả lời bằng chữ, không gọi công cụ kết thúc.' }
      : { ...base, action: 'handoff', text: null, reason: 'Agent không đưa ra câu trả lời sau khi tra cứu.' };
  }
  const i = (end.input ?? {}) as { text?: string; lyDo?: string; phimTat?: string };
  if (end.toolName === 'gui_mau') {
    const qr = k?.findQuickReply(i.phimTat ?? '') ?? null;
    const edited = (i.text ?? '').trim();
    if (!qr) return edited ? { ...base, action: 'reply', text: edited, reason: `${i.lyDo ?? ''} (không thấy mẫu /${i.phimTat}, gửi chữ)`.trim() }
      : { ...base, action: 'handoff', text: null, reason: `Agent chọn mẫu /${i.phimTat} nhưng shop không có mẫu này.` };
    return { ...base, action: 'template', text: edited || qr.text, reason: i.lyDo ?? '', template: { shortcut: qr.shortcut, id: qr.id ?? null, images: qr.images ?? 0 } };
  }
  if (end.toolName === 'tra_loi') return { ...base, action: 'reply', text: (i.text ?? '').trim() || null, reason: i.lyDo ?? '' };
  if (end.toolName === 'chuyen_nguoi') return { ...base, action: 'handoff', text: (i.text ?? '').trim() || null, reason: i.lyDo ?? 'Cần người thật' };
  return { ...base, action: 'skip', text: null, reason: i.lyDo ?? 'Không cần trả lời' };
}
