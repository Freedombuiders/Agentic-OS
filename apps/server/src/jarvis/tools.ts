// Công cụ MCP "aios" cho bot Jarvis (gọi thoại). Mô tả là thứ duy nhất bot đọc để biết khi nào dùng.
import { z } from 'zod';
import { JARVIS_PAGES } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { AgentTaskError, dispatchAgentTask } from '../agent-tasks/service.js';
import { buildBrief, careDetail, contentDetail, salesDetail, tasksDetail } from './brief.js';
import { emitJarvis, jarvisSubscriberCount, requestScreen } from './events.js';
import { botById, listBots, usableBot } from '../bots/store.js';

type Run<A> = (ctx: ServerContext, a: A) => unknown | Promise<unknown>;

/** Chạy công cụ rồi đẩy một sự kiện 'tool' (nhãn + tóm tắt một dòng) cho giao diện. */
export function withEvent<A>(name: string, label: string, run: Run<A>, summarize: (r: unknown) => string): Run<A> {
  return async (ctx, a) => {
    try {
      const r = await run(ctx, a);
      emitJarvis({ type: 'tool', tool: name, label, summary: summarize(r), ok: true });
      return r;
    } catch (e) {
      emitJarvis({ type: 'tool', tool: name, label, summary: e instanceof Error ? e.message : 'Lỗi không rõ', ok: false });
      throw e;
    }
  };
}

const spokenOf = (r: unknown) => (r && typeof r === 'object' && typeof (r as { spoken?: unknown }).spoken === 'string' ? (r as { spoken: string }).spoken : 'Xong');

const mk = <S extends z.ZodType>(name: string, label: string, description: string, schema: S, run: Run<z.infer<S>>, summarize: (r: unknown) => string = spokenOf): Tool => ({
  name, description, schema, run: withEvent(name, label, run, summarize) as Tool['run'],
});

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

export function matchPage(query: string) {
  const q = fold(query);
  if (!q) return null;
  let best: { page: (typeof JARVIS_PAGES)[number]; score: number } | null = null;
  for (const page of JARVIS_PAGES) {
    const terms = [page.label, ...page.aliases].map(fold);
    let score = 0;
    for (const t of terms) {
      if (t === q) score = Math.max(score, 100 + t.length);
      else if (q.includes(t)) score = Math.max(score, 50 + t.length);
      else if (t.includes(q)) score = Math.max(score, 20 + q.length);
    }
    if (score && (!best || score > best.score)) best = { page, score };
  }
  return best?.page ?? null;
}

const NO_TAB = 'Chưa có tab AIOS nào đang mở để nhận lệnh. Anh mở AIOS trên trình duyệt rồi nói lại.';

export const JARVIS_TOOLS: Tool[] = [
  mk('jarvis_brief', 'Tổng quan', 'Tổng quan nhanh toàn hệ thống: khách Pancake và Zalo chờ, CRM, nội dung, việc giao bot, video. Gọi ĐẦU TIÊN mỗi cuộc gọi hoặc khi anh hỏi "có gì mới", "hôm nay thế nào". Trả về đoạn `spoken` để đọc lại gần nguyên văn.',
    z.object({}), async (ctx) => await buildBrief(ctx), (r) => (r as { spoken: string }).spoken),
  mk('jarvis_care', 'Đọc hộp thư', 'Chi tiết khách Pancake và Zalo đang chờ trả lời hoặc cần người thật. Gọi khi anh hỏi về tin nhắn, khách hỏi, chăm sóc. Số điện thoại đã che, không đọc ra.', z.object({}), async (ctx) => await careDetail(ctx)),
  mk('jarvis_sales', 'Đọc CRM', 'Chi tiết bán hàng: deal đang mở theo giai đoạn và giá trị, việc CRM tới hạn hôm nay, khoản thu trong 7 ngày tới. Gọi khi anh hỏi doanh số, deal, công nợ, việc cần làm với khách.', z.object({}), async (ctx) => await salesDetail(ctx)),
  mk('jarvis_content', 'Đọc nội dung', 'Chi tiết nội dung: bài đang làm, chờ anh duyệt, lịch đăng và đã đăng hôm nay. Gọi khi anh hỏi về bài, video đang sản xuất, lịch đăng.', z.object({}), async (ctx) => await contentDetail(ctx)),
  mk('jarvis_tasks', 'Đọc việc đã giao', 'Việc đã giao cho bot trong 48 giờ qua (đang chạy, chờ duyệt, lỗi) và video đang dựng ở Video Studio. Gọi khi anh hỏi "bot làm tới đâu rồi", "video xong chưa".', z.object({}), async (ctx) => await tasksDetail(ctx)),
  mk('jarvis_bots', 'Xem danh sách bot', 'Danh sách bot nhận việc được (đã liên kết, không tạm dừng). Gọi TRƯỚC jarvis_delegate để lấy botId đúng, và khi anh hỏi "có bot nào".',
    z.object({}),
    (ctx) => {
      const bots = listBots(ctx.db)
        .filter(usableBot)
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
        .map((b) => ({ id: b.id, name: b.name, role: b.role as string }));
      return { spoken: bots.length ? `Có ${bots.length} bot nhận việc được: ${bots.map((b) => b.name).join(', ')}.` : 'Chưa có bot nào sẵn sàng nhận việc.', bots };
    }),
  mk('jarvis_delegate', 'Giao việc cho bot', 'Giao một việc cho một bot trong đội. CHỈ gọi sau khi đã đọc lại việc cho anh nghe và anh nói rõ đồng ý. botId lấy từ jarvis_bots. task viết đầy đủ, tự đứng được (bot không nghe được cuộc gọi). Không dùng để gửi tin cho khách hay đăng bài.',
    z.object({ botId: z.string().min(1), task: z.string().trim().min(5).max(4000), why: z.string().trim().max(500).optional() }),
    async (ctx, a) => {
      const row = botById(ctx.db, a.botId) as { id: string; name: string } | undefined;
      if (!row) throw new AgentTaskError('Không có bot này. Gọi jarvis_bots để lấy danh sách rồi chọn lại.', 404);
      const message = `[Jarvis giao việc từ cuộc gọi của anh Hoàng]\n${a.task}${a.why ? `\n\nLý do: ${a.why}` : ''}`;
      const t = await dispatchAgentTask(ctx, { kind: 'jarvis', subjectId: `jarvis-${Date.now()}`, botId: row.id, note: a.why ?? a.task.slice(0, 120), message });
      return t.status === 'error'
        ? { ok: false, spoken: `Gửi cho ${row.name} bị lỗi: ${t.error ?? 'không rõ'}.`, taskId: t.id }
        : { ok: true, spoken: `Đã giao việc cho ${row.name}.`, taskId: t.id };
    }),
  mk('ui_open_page', 'Mở màn hình', 'Mở một trang AIOS trên máy anh. Gọi khi anh nói "mở CRM", "cho anh xem Zalo", "chuyển sang video". Truyền path (một trong các trang có sẵn) hoặc query là cách anh gọi trang đó.',
    z.object({ path: z.string().max(200).optional(), query: z.string().max(100).optional() }).refine((v) => v.path || v.query, 'Cần path hoặc query'),
    (_ctx, a) => {
      const page = a.path ? JARVIS_PAGES.find((p) => p.path === a.path) ?? null : matchPage(a.query ?? '');
      if (!page) throw new Error(`Không tìm thấy trang "${a.path ?? a.query}". Các trang: ${JARVIS_PAGES.map((p) => p.label).join(', ')}.`);
      emitJarvis({ type: 'navigate', path: page.path, label: page.label });
      const delivered = jarvisSubscriberCount();
      return { opened: page.label, path: page.path, delivered, spoken: delivered ? `Đã mở ${page.label}.` : NO_TAB, ...(delivered ? {} : { note: NO_TAB }) };
    }, (r) => `Mở ${(r as { opened: string }).opened}`),
  mk('ui_read_screen', 'Đọc màn hình',
    'Đọc trang AIOS anh đang mở trên trình duyệt: đường dẫn, tiêu đề, chữ đang hiện và `entities` (khách, đơn, thẻ… kèm id). ' +
      'Gọi TRƯỚC KHI trả lời mỗi khi câu hỏi chỉ vào thứ anh đang xem mà không nêu tên: "cái này", "ở đây", "trang này", "khách này", ' +
      '"đơn này", "số này là gì", "trên màn hình có gì", "sao lại thế này". Đọc ngay lúc gọi nên luôn là màn hình mới nhất. ' +
      'Dùng id trong `entities` khi gọi tiếp công cụ khác; không đoán id từ chữ.',
    z.object({}),
    async () => {
      const { screen: s, fresh } = await requestScreen();
      if (!s) return { spoken: 'Chưa có tab AIOS nào báo màn hình. Anh mở AIOS trên trình duyệt rồi hỏi lại.' };
      return {
        path: s.path,
        title: s.title,
        entities: s.entities,
        text: s.text,
        at: s.at,
        fresh,
        ...(fresh ? {} : { note: 'Không tab nào đang hiện trả lời kịp; đây là màn hình báo gần nhất, có thể đã cũ.' }),
      };
    }, (r) => ((r as { title?: string }).title ? `Đọc "${(r as { title: string }).title}"` : 'Chưa có màn hình')),
];
