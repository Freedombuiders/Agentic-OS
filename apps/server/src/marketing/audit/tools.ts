// Công cụ MCP "aios" cho audit nội dung (chỉ đọc).
import { AUDIT_DIMENSIONS } from '@aios/shared';
import { z } from 'zod';
import type { Tool } from '../../mcp/tools.js';
import { shownBuckets } from './narrative.js';
import { latestAudit } from './store.js';

export const AUDIT_TOOLS: Tool[] = [{
  name: 'content_audit_get',
  description: 'Audit nội dung kênh của mình (chỉ đọc): công thức thắng (chủ đề × format kể chuyện × kiểu hook), nhóm thắng/thua mỗi chiều kèm hệ số lift (1 = bằng mức nền của kênh) và số bài n, cùng việc nên giữ/bỏ/xem lại từ audit mới nhất. Gọi khi đề xuất ý tưởng hoặc chọn hướng nội dung cho kênh của chủ. scope = "mine" (mặc định, mọi kênh thuộc một brand của chủ), "brand:<id>" (kênh của một brand), "all" (mọi kênh) hoặc mã kênh.',
  schema: z.object({ scope: z.string().max(120).optional() }),
  run: (async (ctx, a: { scope?: string }) => {
    const au = await latestAudit(ctx, a.scope || 'mine', true);
    if (!au) return { available: false, note: 'Chưa có audit nào hoàn tất. Chủ chạy ở Kho nội dung › Kết quả.' };
    const shown = shownBuckets(au.buckets);
    const r1 = (x: number) => Math.round(x * 100) / 100;
    return {
      available: true, createdAt: au.createdAt, scope: au.scope, basis: au.basis,
      dimensions: Object.fromEntries(AUDIT_DIMENSIONS.map((d) => [d, shown[d].map((b) => ({ key: b.key, label: b.label, lift: r1(b.lift), n: b.n, verdict: b.verdict }))])),
      recipe: au.recipe ? { parts: au.recipe.parts.map((p) => ({ dimension: p.dimension, key: p.key, label: p.label, upliftPct: Math.round(p.upliftPct) })), predicted: au.recipe.predicted === null ? null : r1(au.recipe.predicted), why: au.recipeWhy } : null,
      execution: au.execution.map((e) => ({ kind: e.kind, text: e.text })),
    };
  }) as Tool['run'],
}];
