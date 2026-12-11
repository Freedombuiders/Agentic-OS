import { Hono, type Context } from 'hono';
import {
kaneBulkSchema, kaneDispatchSchema, kaneFormatInputSchema, kaneFormatPatchSchema, kaneGsbInputSchema, kaneHypothesisInputSchema, kaneIdeaCreateSchema,
  kaneIdeaPatchSchema, kaneJobPatchSchema, kanePublicationInputSchema, kaneRemixSchema, KANE_PLATFORMS, KANE_TIERS, type KanePlatform, type KaneBoard, type KaneFormatDetail,
} from '@aios/shared';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { AgentTaskDeps } from '../agent-tasks/service.js';
import { listLatestAgentTasks } from '../agent-tasks/service.js';
import { resolveBot, ROLE_LABELS, type KaneRole } from './bots.js';
import { dispatchFormats } from './discover.js';
import { approveJob, bulkApprove, bulkDiscard, dispatchChannelIdeas, dispatchIdeas, dispatchJobs, getJob, listJobs, patchJob, publishJob, redoJob, setPublication } from './jobs.js';
import { getBundle } from './bundle.js';
import { kaneCalendar } from './calendar.js';
import { kaneGrowth, remixJob } from './growth.js';
import { brandOfChannels, safeCatalog } from '../channels/profiles.js';
import { startKaneVideo, needsFootage, FOOTAGE_WAIT } from './video.js';
import { saveUpload } from '../studio/uploads.js';
import { sendHypothesisToLessons } from './lessons.js';
import {
  addGsb, addGsbFromVideo, addHypothesis, createFormat, createIdeaChecked, deleteFormat, deleteGsb, deleteHypothesis, getFormat, getKaneSettings, getHypothesis, KaneError,
  listFormats, listGsb, listHypotheses, listIdeas, onlyPresent, patchFormat, patchGsb, patchHypothesis, patchIdea, recomputeFormat, setKaneSettings,
} from './store.js';

/** Mount tại /api/kane (xem app.ts). deps chỉ để test thay fetch/cipher khi gọi GenBot. */
export function kaneRoutes(ctx: ServerContext, deps: AgentTaskDeps = {}): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof KaneError) return c.json({ error: e.message }, e.status);
    ctx.log(`kane: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  /** Người đang đăng nhập (do middleware auth gắn vào ngữ cảnh); không có thì "owner". */
  const actor = (c: Context): string => {
    const p = (c as unknown as { get: (k: string) => { email?: string | null; name?: string | null } | undefined }).get('principal');
    return p?.email || p?.name || 'owner';
  };
  const raw = (c: Context) => c.req.json().catch(() => null) as Promise<unknown>;
  const parse = <S extends z.ZodType>(schema: S, value: unknown, msg: string): z.infer<S> => {
    const p = schema.safeParse(value);
    if (!p.success) throw new KaneError(`${msg}${p.error.issues[0]?.message ? ` (${p.error.issues[0].message})` : ''}`);
    return p.data;
  };

  // ── Format ──
  r.get('/formats', async (c) => c.json(await listFormats(ctx)));
  r.post('/formats', async (c) => c.json(await createFormat(ctx, parse(kaneFormatInputSchema, await raw(c), 'Thông tin format không hợp lệ.')), 201));
  r.get('/formats/:id', async (c) => {
    const id = c.req.param('id');
    const body: KaneFormatDetail = { format: await getFormat(ctx, id), gsb: await listGsb(ctx, id), hypotheses: await listHypotheses(ctx, id) };
    return c.json(body);
  });
  r.patch('/formats/:id', async (c) => {
    const body = await raw(c);
    return c.json(await patchFormat(ctx, c.req.param('id'), onlyPresent(parse(kaneFormatPatchSchema, body, 'Thông tin format không hợp lệ.'), body)));
  });
  r.delete('/formats/:id', async (c) => {
    await deleteFormat(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });
  r.post('/formats/:id/recompute', async (c) => c.json(await recomputeFormat(ctx, c.req.param('id'))));

  // ── Gold / Silver / Bronze ──
  r.post('/formats/:id/gsb', async (c) => c.json(await addGsb(ctx, c.req.param('id'), parse(kaneGsbInputSchema, await raw(c), 'Dòng Gold/Silver/Bronze không hợp lệ.')), 201));
  r.post('/gsb/from-video', async (c) => {
    const b = parse(z.object({ videoId: z.string().min(1).max(200), formatId: z.string().min(1).max(100), tier: z.enum(KANE_TIERS).optional() }), await raw(c), 'Chọn video và format.');
    return c.json(await addGsbFromVideo(ctx, b.videoId, b.formatId, b.tier), 201);
  });
  r.patch('/gsb/:rowId', async (c) => {
    const body = await raw(c);
    return c.json(await patchGsb(ctx, c.req.param('rowId'), onlyPresent(parse(kaneGsbInputSchema.partial(), body, 'Dòng Gold/Silver/Bronze không hợp lệ.'), body)));
  });
  r.delete('/gsb/:rowId', async (c) => {
    await deleteGsb(ctx, c.req.param('rowId'));
    return c.json({ ok: true });
  });

  // ── Giả thuyết ──
  r.post('/formats/:id/hypotheses', async (c) => c.json(await addHypothesis(ctx, c.req.param('id'), parse(kaneHypothesisInputSchema, await raw(c), 'Giả thuyết không hợp lệ.')), 201));
  r.patch('/hypotheses/:id', async (c) => {
    const body = await raw(c);
    return c.json(await patchHypothesis(ctx, c.req.param('id'), onlyPresent(parse(kaneHypothesisInputSchema.partial(), body, 'Giả thuyết không hợp lệ.'), body)));
  });
  r.delete('/hypotheses/:id', async (c) => {
    await deleteHypothesis(ctx, c.req.param('id'));
    return c.json({ ok: true });
  });
  r.post('/hypotheses/:id/send-to-lessons', async (c) => {
    await getHypothesis(ctx, c.req.param('id'));
    return c.json(await sendHypothesisToLessons(ctx, c.req.param('id')));
  });

  // ── Bot tìm format + tiến độ việc giao bot ──
  r.post('/formats/discover', async (c) => {
    const b = parse(z.object({ videoIds: z.array(z.string().min(1).max(200)).max(50).optional(), minRatio: z.number().min(0).max(1000).optional(), limit: z.number().int().min(1).max(50).optional() }),
      (await raw(c)) ?? {}, 'Thông tin tìm format không hợp lệ.');
    return c.json(await dispatchFormats(ctx, b, deps));
  });
  r.get('/tasks', async (c) => {
    const kind = c.req.query('kind');
    if (kind !== 'kane-formats' && kind !== 'kane-ideas') throw new KaneError('kind phải là kane-formats hoặc kane-ideas.');
    return c.json(await listLatestAgentTasks(ctx, kind));
  });
  r.get('/health', (c) => {
    const roles = {} as Record<KaneRole, { ok: boolean; error?: string; botId?: string }>;
    const chosen = getKaneSettings(ctx).bots;
    for (const role of Object.keys(ROLE_LABELS) as KaneRole[]) {
      // Kiểm duyệt không bắt buộc: để trống thì bot viết tự chấm (separateReviewerId chỉ dùng bot đã chọn).
      if (role === 'reviewer' && !chosen.reviewer) { roles[role] = { ok: true }; continue; }
      const b = resolveBot(ctx, role);
      roles[role] = 'error' in b ? { ok: false, error: b.error } : { ok: true, botId: b.id };
    }
    return c.json({ roles });
  });

  // ── Ý tưởng ──
  r.post('/formats/:id/ideas', async (c) => c.json(await dispatchIdeas(ctx, c.req.param('id'), deps)));
  // Có kênh hoặc brand thì đề xuất cho đúng các kênh đó (mỗi kênh `count` ý tưởng, mặc định 3); không thì đề xuất chung theo format.
  r.post('/ideas/generate', async (c) => {
    const b = parse(z.object({ brandId: z.string().min(1).max(100).optional(), channelIds: z.array(z.string().min(1).max(200)).max(20).optional(), count: z.number().int().min(1).max(30).optional() }),
      (await raw(c)) ?? {}, 'Thông tin đề xuất ý tưởng không hợp lệ.');
    let channelIds = b.channelIds ?? [];
    if (!channelIds.length && b.brandId) {
      const brand = await brandOfChannels(ctx, (await safeCatalog(ctx)).catalog);
      channelIds = [...brand.entries()].filter(([, br]) => br.id === b.brandId).map(([id]) => id);
      if (!channelIds.length) throw new KaneError('Thương hiệu này chưa có kênh nào.', 409);
    }
    return c.json(channelIds.length ? await dispatchChannelIdeas(ctx, channelIds, b.count ?? 3, deps) : await dispatchIdeas(ctx, null, deps));
  });
  r.get('/ideas', async (c) => c.json(await listIdeas(ctx, { status: c.req.query('status') || undefined, formatId: c.req.query('formatId') || undefined, brandId: c.req.query('brandId') || undefined, channelId: c.req.query('channelId') || undefined })));
  r.post('/ideas', async (c) => {
    const { idea, warning } = await createIdeaChecked(ctx, parse(kaneIdeaCreateSchema, await raw(c), 'Ý tưởng không hợp lệ.'), 'manual');
    return c.json(warning ? { ...idea, warning } : idea, 201);
  });
  r.patch('/ideas/:id', async (c) => {
    const body = await raw(c);
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id)) throw new KaneError('Mã ý tưởng không hợp lệ.');
    return c.json(await patchIdea(ctx, id, onlyPresent(parse(kaneIdeaPatchSchema, body, 'Thông tin ý tưởng không hợp lệ.'), body)));
  });

  // ── Sản xuất ──
  r.get('/board', async (c) => {
    const body: KaneBoard = { jobs: await listJobs(ctx), settings: getKaneSettings(ctx) };
    return c.json(body);
  });
  r.post('/jobs/dispatch', async (c) => c.json(await dispatchJobs(ctx, parse(kaneDispatchSchema, await raw(c), 'Lệnh giao việc không hợp lệ.'), deps)));
  r.post('/jobs/bulk-approve', async (c) => c.json(await bulkApprove(ctx, parse(kaneBulkSchema, await raw(c), 'Chọn các việc cần duyệt.').ids, actor(c))));
  r.post('/jobs/bulk-discard', async (c) => c.json(await bulkDiscard(ctx, parse(kaneBulkSchema, await raw(c), 'Chọn các việc cần bỏ.').ids, actor(c))));
  r.get('/jobs/:id', async (c) => c.json(await getJob(ctx, c.req.param('id'))));
  r.get('/jobs/:id/bundle', async (c) => c.json(await getBundle(ctx, await getJob(ctx, c.req.param('id')))));
  r.patch('/jobs/:id', async (c) => {
    const body = await raw(c);
    return c.json(await patchJob(ctx, c.req.param('id'), onlyPresent(parse(kaneJobPatchSchema, body, 'Thông tin việc không hợp lệ.'), body), actor(c)));
  });
  r.post('/jobs/:id/approve', async (c) => c.json(await approveJob(ctx, c.req.param('id'), actor(c))));
  r.post('/jobs/:id/remix', async (c) => c.json(await remixJob(ctx, c.req.param('id'), parse(kaneRemixSchema, await raw(c), 'Chọn kênh cần nhân bài.'))));
  r.post('/jobs/:id/redo', async (c) => c.json(await redoJob(ctx, c.req.param('id'), parse(z.object({ message: z.string().trim().min(1, 'Nhập yêu cầu sửa').max(2000) }), await raw(c), 'Nhập yêu cầu sửa.').message, deps)));
  // Dựng / dựng lại video bằng Video Studio (kind, mẫu tuỳ chọn). Chế độ tự quay/ghost cần footage đã tải lên trước (xem /footage).
  r.post('/jobs/:id/video', async (c) => {
    const b = parse(z.object({ kind: z.enum(['motion', 'edit', 'ghost', 'flow', 'viral']).optional(), templateRef: z.string().trim().min(1).max(200).optional() }), (await raw(c)) ?? {}, 'Thông tin dựng video không hợp lệ.');
    const id = c.req.param('id');
    const job = await getJob(ctx, id);
    if (job.videoMode === 'none') throw new KaneError('Việc này không làm video.', 409);
    if ((b.kind ?? (needsFootage(job.videoMode) ? 'ghost' : null)) === 'ghost') throw new KaneError('Talking Head Editor cần footage: tải footage lên ở thẻ Video.', 409);
    await startKaneVideo(ctx, id, b, deps);
    return c.json(await getJob(ctx, id));
  });
  // Tải footage tự quay (body là file thô, ?name=tên.mp4 như /api/studio/uploads) → tạo việc Talking Head Editor.
  r.post('/jobs/:id/footage', async (c) => {
    const id = c.req.param('id');
    const job = await getJob(ctx, id);
    if (job.videoMode === 'none') throw new KaneError('Việc này không làm video.', 409);
    let up;
    try {
      up = await saveUpload(ctx.dataDir, c.req.query('name') ?? '', c.req.raw.body);
    } catch (e) {
      throw new KaneError(e instanceof Error ? e.message : 'Tải footage không được.');
    }
    await startKaneVideo(ctx, id, { kind: 'ghost', templateRef: c.req.query('templateRef') || undefined, sourcePath: up.path }, deps);
    return c.json(await getJob(ctx, id));
  });
  r.post('/jobs/:id/publish', async (c) => c.json(await publishJob(ctx, c.req.param('id'), deps)));
  r.put('/jobs/:id/publications/:platform', async (c) => {
    const platform = c.req.param('platform') as KanePlatform;
    if (!(KANE_PLATFORMS as readonly string[]).includes(platform)) throw new KaneError('Nền tảng không hợp lệ.');
    return c.json(await setPublication(ctx, c.req.param('id'), platform, parse(kanePublicationInputSchema, await raw(c), 'Thông tin bài đăng không hợp lệ.'), false));
  });
  r.put('/jobs/:id/channels/:channelId', async (c) => c.json(await setPublication(ctx, c.req.param('id'), c.req.param('channelId'), parse(kanePublicationInputSchema, await raw(c), 'Thông tin bài đăng không hợp lệ.'), false)));

  // ── Lịch theo kênh, tăng trưởng ──
  r.get('/calendar', async (c) => c.json(await kaneCalendar(ctx, { from: c.req.query('from') || undefined, to: c.req.query('to') || undefined, brandId: c.req.query('brandId') || undefined, ownerId: c.req.query('ownerId') || undefined })));
  r.get('/growth', async (c) => {
    const days = c.req.query('days');
    return c.json(await kaneGrowth(ctx, { brandId: c.req.query('brandId') || undefined, channelId: c.req.query('channelId') || undefined, days: days ? Number(days) : undefined }));
  });

  // ── Cài đặt ──
  r.get('/settings', (c) => c.json(getKaneSettings(ctx)));
  r.put('/settings', async (c) => c.json(setKaneSettings(ctx, await raw(c))));

  return r;
}
