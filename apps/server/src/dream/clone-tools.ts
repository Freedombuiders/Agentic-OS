// Công cụ MCP "aios" cho Đề xuất clone (Dream 100): bot/Claude đọc danh sách đề xuất, đặt rule, bỏ qua hoặc giao bot clone.
import { z } from 'zod';
import { cloneRuleInputSchema, DREAM_CLONE_PICK_STATUSES } from '@aios/shared';
import type { Tool } from '../mcp/tools.js';
import { actOnClonePicks, createCloneRule, deleteCloneRule, listClonePicks, listCloneRules, previewCloneRule, runCloneRules, updateCloneRule } from './clone-picks.js';
import { DreamError, getDreamService } from './service.js';

const ruleFields = cloneRuleInputSchema.partial();

export const DREAM_CLONE_TOOLS: Tool[] = [
  {
    name: 'dream_clone_rules',
    description: 'Rule lọc video để ĐỀ XUẤT clone (Dream 100 › Đề xuất clone) của chủ: kênh, nền tảng, like/comment/lượt xem tối thiểu, hệ số vượt trội, tuổi video, từ khoá; pending = số video đang chờ chủ duyệt. Rule chỉ đề xuất, không tự giao bot.',
    schema: z.object({}),
    run: (async (ctx) => ({ ok: true, rules: await listCloneRules(ctx) })) as Tool['run'],
  },
  {
    name: 'dream_clone_rule_save',
    description: 'Tạo (bỏ id) hoặc sửa (có id) một rule đề xuất clone, chỉ khi chủ yêu cầu. Lưu xong AIOS chạy rule ngay trên video đã quét. dryRun=true: chỉ xem trước số video khớp, không lưu. Instagram/LinkedIn không có lượt xem: dùng minLikes/minComments thay minViews. channelIds lấy từ dream_clone_suggestions hoặc dream_outliers. action "delete" với id để xoá rule.',
    schema: ruleFields.extend({
      id: z.number().int().optional(),
      dryRun: z.boolean().default(false),
      action: z.enum(['save', 'delete']).default('save'),
    }),
    run: (async (ctx, a: z.infer<typeof ruleFields> & { id?: number; dryRun: boolean; action: 'save' | 'delete' }) => {
      const { id, dryRun, action, ...fields } = a;
      try {
        if (action === 'delete') {
          if (id === undefined) return { ok: false, error: 'Cần id rule để xoá.' };
          await deleteCloneRule(ctx, id);
          return { ok: true, deleted: id };
        }
        const base = id !== undefined ? (await listCloneRules(ctx)).find((r) => r.id === id) : undefined;
        if (id !== undefined && !base) return { ok: false, error: `Không có rule ${id}. Gọi dream_clone_rules.` };
        const input = { ...(base ?? {}), ...fields };
        if (dryRun) {
          const p = await previewCloneRule(ctx, input, 10);
          return { ok: true, matches: p.count, sample: p.videos.map((v) => ({ id: v.id, title: v.title, url: v.url, channel: v.channelName, likes: v.likes, comments: v.comments, views: v.views, ratio: v.ratio })) };
        }
        const r = id !== undefined ? await updateCloneRule(ctx, id, input) : await createCloneRule(ctx, input);
        return { ok: true, rule: r.rule, newSuggestions: r.added };
      } catch (e) {
        if (e instanceof DreamError) return { ok: false, error: e.message };
        if (e instanceof z.ZodError) return { ok: false, error: `Rule chưa hợp lệ: ${e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
        throw e;
      }
    }) as Tool['run'],
  },
  {
    name: 'dream_clone_suggestions',
    description: 'Danh sách video Dream 100 được rule đề xuất clone (status "suggested", mặc định), đã giao bot ("cloned") hoặc chủ đã bỏ qua ("dismissed"). Lọc theo channelIds hoặc ruleId. refresh=true: chạy lại mọi rule trước khi đọc. Mỗi video có id (dùng cho dream_clone_decide), link, kênh, like, comment, lượt xem, hệ số vượt trội, ngày đăng, rule đề xuất.',
    schema: z.object({
      status: z.enum(DREAM_CLONE_PICK_STATUSES).default('suggested'),
      channelIds: z.array(z.string().max(200)).max(100).optional(),
      ruleId: z.number().int().optional(),
      refresh: z.boolean().default(false),
      limit: z.number().int().min(1).max(200).default(50),
    }),
    run: (async (ctx, a: { status: 'suggested' | 'cloned' | 'dismissed'; channelIds?: string[]; ruleId?: number; refresh: boolean; limit: number }) => {
      const added = a.refresh ? await runCloneRules(ctx) : 0;
      const { picks, counts } = await listClonePicks(ctx, { status: a.status, channels: a.channelIds, ruleId: a.ruleId, limit: a.limit });
      const channels = (await getDreamService(ctx).listChannels()).map((c) => ({ id: c.id, name: c.name, platform: c.platform }));
      return {
        ok: true, counts, ...(a.refresh ? { newSuggestions: added } : {}),
        videos: picks.map((p) => ({
          id: p.video.id, title: p.video.title, url: p.video.url, channel: p.video.channelName, channelId: p.video.channelId, platform: p.video.platform,
          kind: p.video.kind, postedAt: p.video.postedAt, likes: p.video.likes, comments: p.video.comments, views: p.video.views, ratio: p.video.ratio,
          rule: p.ruleName, status: p.status, taskId: p.taskId,
        })),
        channels,
      };
    }) as Tool['run'],
  },
  {
    name: 'dream_clone_decide',
    description: 'Xử lý video trong danh sách đề xuất clone theo lời chủ: "dismiss" bỏ qua, "restore" đưa lại vào đề xuất, "add" tự thêm video Dream 100 vào danh sách, "clone" giao bot clone (bot đã chọn ở Dream 100 › Clone video; mỗi video một việc GenBot). Chỉ "clone" khi chủ đã duyệt rõ những video đó.',
    schema: z.object({
      ids: z.array(z.string().max(200)).min(1).max(100),
      action: z.enum(['dismiss', 'restore', 'add', 'clone']),
      note: z.string().max(2000).default('').describe('Yêu cầu thêm của chủ, gửi kèm việc clone'),
    }),
    run: (async (ctx, a: { ids: string[]; action: 'dismiss' | 'restore' | 'add' | 'clone'; note: string }) => ({ ok: true, ...(await actOnClonePicks(ctx, a)) })) as Tool['run'],
  },
];
