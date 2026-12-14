// Công cụ MCP "aios" cho thư viện nhân vật: bot đọc nhân vật chủ đã duyệt (ảnh + giọng) và lưu nhân vật mới. Không tạo trên Flow.
import { z } from 'zod';
import { castInputSchema } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { CAST_HOW_TO, castForBot, createCast, findCast, importCastImage, listCast, updateCast } from './service.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, a: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

export const CAST_TOOLS: Tool[] = [
  tool('cast_list',
    'Thư viện nhân vật (Video Studio › Characters): nhân vật dùng lại giữa các video AI do chủ tạo và duyệt trong Founder OS. Mỗi nhân vật có ảnh tham chiếu (image = đường dẫn trên máy), ngoại hình tiếng Anh (look), giọng Flow (voice.base + voice.style) và voiceBlock chép thẳng vào prompt. Gọi TRƯỚC khi viết cảnh có người, rồi làm theo howTo (không tạo nhân vật trên Google Flow). query lọc theo tên/vai/ghi chú.',
    z.object({ query: z.string().max(60).optional().describe('Vd "con gái", "bố", "Ngọc Anh"') }),
    async (ctx, a) => {
      const q = a.query?.trim().toLowerCase();
      const items = (await listCast(ctx)).filter((c) => !q || `${c.name} ${c.role} ${c.notes} ${c.personality}`.toLowerCase().includes(q));
      return { characters: items.map((c) => castForBot(c)), howTo: CAST_HOW_TO };
    }),

  tool('cast_save',
    'Lưu nhân vật mới vào thư viện (hoặc sửa nhân vật có sẵn cùng tên) khi chủ duyệt một nhân vật bot vừa thiết kế: tên, vai, ngoại hình tiếng Anh, tính cách, giọng gốc Flow + mô tả giọng tiếng Anh, và image = đường dẫn tuyệt đối ảnh tham chiếu (ảnh Codex vẽ…). Chỉ lưu khi chủ đồng ý dùng lại nhân vật đó.',
    castInputSchema.partial().extend({ name: z.string().trim().min(1).max(60), image: z.string().optional().describe('Đường dẫn tuyệt đối tới ảnh JPG/PNG/WEBP') }),
    async (ctx, a) => {
      const { image, ...fields } = a;
      let found: Awaited<ReturnType<typeof findCast>> | null = null;
      try { found = await findCast(ctx, a.name); } catch { found = null; }
      let c = found ? await updateCast(ctx, found.id, fields) : await createCast(ctx, fields);
      if (image) c = await importCastImage(ctx, c.id, image);
      return { saved: found ? 'updated' : 'created', character: castForBot(c) };
    }),
];
