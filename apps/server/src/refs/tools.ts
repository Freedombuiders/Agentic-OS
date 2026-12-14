// Công cụ MCP cho "@ tham chiếu": bot tách @ trong tin nhắn của chủ và lấy đúng thứ đã lưu trong AIOS.
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { refKinds, resolveRefs, searchRefs } from './registry.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

export const REF_TOOLS: Tool[] = [
  tool('ref_resolve',
    'Tin nhắn của chủ có @ (vd "@bella-a", "@[Thiều Vân Anh]", "@boi-canh/cop-xe-suv") thì GỌI TRƯỚC khi làm: truyền nguyên tin nhắn vào text. ' +
    'Trả resolved (mỗi thứ: loại, tên, data đầy đủ như ảnh đã duyệt, howTo = làm gì tiếp), unresolved (hỏi lại chủ, kèm candidates) và rule. ' +
    'Thứ được @ thắng mặc định trong SOUL/skill (vd chủ @ nhân vật khác thì không dùng nhân vật mặc định).',
    z.object({ text: z.string().min(1).max(20000).describe('Nguyên văn tin nhắn của chủ (hoặc chỉ các @)') }),
    async (ctx, a) => await resolveRefs(ctx, a.text)),

  tool('ref_search',
    'Tìm/liệt kê thứ chủ có thể @ (nhân vật, bối cảnh, …) để gợi ý mã @ đúng hoặc khi chủ nói tên mà không có @. q rỗng = tất cả; kinds lọc theo loại.',
    z.object({
      q: z.string().max(80).optional(),
      kinds: z.array(z.string().max(40)).max(10).optional().describe('Vd ["nhan-vat"], ["boi-canh"]'),
    }),
    async (ctx, a) => ({ items: await searchRefs(ctx, a.q ?? '', a.kinds), kinds: refKinds() })),
];
