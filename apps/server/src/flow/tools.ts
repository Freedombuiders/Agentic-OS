// Công cụ MCP "aios" cho Google Flow: bot đọc bảng giọng nhân vật chủ đã đặt trong Flow Studio.
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { voiceGuide } from './voices.js';

export const FLOW_TOOLS: Tool[] = [
  {
    name: 'flow_voice_presets',
    description:
      'Giọng nhân vật cho video Google Flow (công cụ MCP "flow") do chủ đặt trong Video Studio › Flow Studio: 15 giọng gốc của Flow và các giọng custom theo ngữ cảnh (sếp nam, sếp nữ, nhân viên nữ, tư vấn viên, MC…), mỗi giọng custom = giọng gốc + prompt cách nói. Gọi TRƯỚC flow_character và trước khi viết cảnh có người nói hoặc flow_narrate, rồi làm theo howTo. query lọc theo tên/nhóm/cách nói.',
    schema: z.object({ query: z.string().max(60).optional().describe('Vd "sếp", "nữ", "bán hàng"') }),
    run: ((ctx: ServerContext, a: { query?: string }) => voiceGuide(ctx, a.query)) as Tool['run'],
  },
];
