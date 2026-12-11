import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { marketingBrandSchema, marketingPersonaSchema, videoBriefInputSchema, videoSelectionSchema, workspaceWriteSchema, workspaceIdSchema } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { BrainError } from '../../brain/errors.js';
import { afterFoldersChanged } from '../../brain/feature.js';
import { workspace, chooseStorage, saveBrand, deleteBrand, savePersona, resolveAsset, storageFolder } from './store.js';
import { createVideoBrief, getVideoBrief, listVideoBriefs, videoContext } from './video.js';
import { importTony, tonyVault } from './import-tony.js';
import { getVieneuKey, listWorkspaceVoices, previewVoice, setVieneuKey, VoiceError } from './voices.js';
import { voicePreviewSchema } from '@aios/shared';
import { contentCreateSchema } from '@aios/shared';
import { createContent, getContent } from '../../mcp/content.js';
import { defaultRunBot, suggest, voiceSample, type RunBot } from './ai.js';
import { BRAIN_PATHS } from '@aios/shared';

const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.mov': 'video/quicktime' };

export function marketingWorkspaceRoutes(ctx: ServerContext, deps: { runBot?: RunBot } = {}) {
  const runBot = deps.runBot ?? defaultRunBot(ctx);
  const r = new Hono();
  // Tải tài sản (ảnh, clip B-roll) lên Brain: tối đa 250 MB; các lệnh khác 16 MB.
  const small = bodyLimit({ maxSize: 16 * 1024 * 1024, onError: (c) => c.json({ error: 'Tệp hoặc nội dung vượt quá 16 MB.' }, 413) });
  const big = bodyLimit({ maxSize: 250 * 1024 * 1024, onError: (c) => c.json({ error: 'Tệp vượt quá 250 MB. Clip lớn hơn: khai báo thư mục B-roll thay vì tải lên.' }, 413) });
  r.use('*', (c, next) => (c.req.method === 'POST' && c.req.path.endsWith('/asset') ? big(c, next) : small(c, next)));
  r.use('*', async (c, next) => {
    const origin = c.req.header('origin');
    if (origin) {
      try { if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) return c.json({ error: 'Chỉ truy cập từ app local.' }, 403); }
      catch { return c.json({ error: 'Origin không hợp lệ.' }, 403); }
    }
    await next();
  });
  r.onError((e, c) => {
    if (e instanceof BrainError) return c.json({ error: e.message }, e.status);
    if (e instanceof z.ZodError) return c.json({ error: e.issues[0]?.message ?? 'Dữ liệu không hợp lệ.' }, 400);
    ctx.log(`marketing-workspace: ${e.message}`);
    return c.json({ error: 'Không xử lý được hồ sơ Marketing. Kiểm tra thư mục Brain.' }, 500);
  });
  const json = (c: { req: { json(): Promise<unknown> } }) => c.req.json().catch(() => null);
  const folder = (id: string | undefined) => workspaceIdSchema.parse(id || storageFolder(ctx));
  r.get('/', async (c) => c.json({ workspace: await workspace(ctx, folder(c.req.query('folderId'))), canImportTony: fs.existsSync(tonyVault()) }));
  r.get('/voices', async (c) => c.json(await listWorkspaceVoices(c.req.query('apiBaseUrl'), fetch, getVieneuKey(ctx))));
  // Khoá VieNeu Cloud: chỉ lưu mã hoá trong máy, không bao giờ trả lại bản rõ.
  r.put('/vieneu-key', async (c) => {
    const b = z.object({ apiKey: z.string().trim().max(300).nullable() }).parse(await json(c));
    try { setVieneuKey(ctx, b.apiKey || null); } catch (e) { if (e instanceof VoiceError) return c.json({ error: e.message }, e.status); throw e; }
    return c.json({ hasKey: !!getVieneuKey(ctx) });
  });
  r.post('/voices/preview', async (c) => {
    const b = voicePreviewSchema.parse(await json(c));
    try {
      const out = await previewVoice(b, getVieneuKey(ctx));
      return new Response(out.audio, { headers: { 'content-type': out.contentType, 'cache-control': 'no-store' } });
    } catch (e) {
      if (e instanceof VoiceError) return c.json({ error: e.message }, e.status);
      throw e;
    }
  });
  r.put('/storage', async (c) => {
    const b = z.object({ folderId: workspaceIdSchema }).parse(await json(c));
    return c.json({ workspace: await chooseStorage(ctx, b.folderId) });
  });
  r.post('/brands', async (c) => {
    const b = workspaceWriteSchema.extend({ brand: marketingBrandSchema }).parse(await json(c));
    return c.json({ workspace: await saveBrand(ctx, b.folderId, b.expectHash, b.brand, true) }, 201);
  });
  r.put('/brands/:id', async (c) => {
    const b = workspaceWriteSchema.extend({ brand: marketingBrandSchema }).parse(await json(c));
    if (b.brand.id !== c.req.param('id')) throw new BrainError('Không được đổi mã thương hiệu.');
    return c.json({ workspace: await saveBrand(ctx, b.folderId, b.expectHash, b.brand, false) });
  });
  r.delete('/brands/:id', async (c) => {
    const b = workspaceWriteSchema.parse(await json(c));
    const id = workspaceIdSchema.parse(c.req.param('id'));
    return c.json({ workspace: await deleteBrand(ctx, b.folderId, b.expectHash, id) });
  });
  r.post('/brands/:id/voice-sample', async (c) => {
    const b = z.object({ brand: marketingBrandSchema }).parse(await json(c));
    const res = await voiceSample(ctx, runBot, b.brand);
    return res.ok ? c.json(res.data) : c.json({ error: res.error }, res.status);
  });
  r.post('/brands/:id/suggest', async (c) => {
    const b = z.object({ folderId: workspaceIdSchema.optional(), brand: marketingBrandSchema }).parse(await json(c));
    const res = await suggest(ctx, runBot, b.folderId ?? folder(undefined), b.brand);
    return res.ok ? c.json(res.data) : c.json({ error: res.error }, res.status);
  });
  r.post('/personas', async (c) => {
    const b = workspaceWriteSchema.extend({ persona: marketingPersonaSchema }).parse(await json(c));
    return c.json({ workspace: await savePersona(ctx, b.folderId, b.expectHash, b.persona, true) }, 201);
  });
  r.put('/personas/:id', async (c) => {
    const b = workspaceWriteSchema.extend({ persona: marketingPersonaSchema }).parse(await json(c));
    if (b.persona.id !== c.req.param('id')) throw new BrainError('Không được đổi mã nhân vật.');
    return c.json({ workspace: await savePersona(ctx, b.folderId, b.expectHash, b.persona, false) });
  });
  r.post('/import-tony', async (c) => {
    const b = workspaceWriteSchema.parse(await json(c));
    const result = await importTony(ctx, b.folderId, b.expectHash);
    if (result.sourceAdded) await afterFoldersChanged(ctx);
    return c.json(result);
  });
  r.post('/video/context', async (c) => c.json({ context: await videoContext(ctx, videoSelectionSchema.parse(await json(c))) }));
  r.post('/video/briefs', async (c) => c.json({ item: await createVideoBrief(ctx, videoBriefInputSchema.parse(await json(c))) }, 201));
  r.get('/video/briefs', async (c) => c.json({ items: await listVideoBriefs(ctx, folder(c.req.query('folderId')), c.req.query('brandId')) }));
  r.get('/video/briefs/:id', async (c) => c.json({ item: await getVideoBrief(ctx, folder(c.req.query('folderId')), c.req.param('id')) }));
  r.post('/video/briefs/:id/content', async (c) => {
    const b = workspaceWriteSchema.parse(await json(c));
    const brief = await getVideoBrief(ctx, b.folderId, c.req.param('id'));
    if (brief.hash !== b.expectHash) throw new BrainError('Bản chuẩn bị đã thay đổi trong Brain. Mở lại bản mới trước khi đưa vào Kho nội dung.', 409);
    if (!brief.script.trim()) throw new BrainError('Bản chuẩn bị chưa có kịch bản.');
    const ref = `brain://${brief.folderId}/${brief.path}`;
    const existing = (await ctx.db.prepare("SELECT id FROM mkt_content WHERE json_extract(source_json, '$.ref') = ? LIMIT 1").get(ref)) as { id: string } | undefined;
    if (existing) return c.json({ item: await getContent(ctx, existing.id), created: false });
    const input = contentCreateSchema.parse({ title: brief.title, body: brief.script,
      intent: { format: brief.input.aspect === '9:16' ? 'video-ngan' : 'video', audience: brief.context.brand.audience.slice(0, 200), cta: brief.context.brand.cta.slice(0, 300), videoLengthS: brief.input.durationS },
      source: { kind: 'other', ref, note: `Nguồn video ${brief.brandName}` }, channels: brief.input.channelId ? [brief.input.channelId] : [], assets: [ref],
    });
    const saved = await createContent(ctx, input, 'owner');
    return c.json({ item: saved.item, created: true, note: saved.note }, 201);
  });
  r.get('/asset', (c) => {
    const rel = c.req.query('path') ?? '';
    const type = TYPES[path.extname(rel).toLowerCase()];
    if (!type) throw new BrainError('Chỉ xem ảnh, âm thanh và video được hỗ trợ.');
    const file = resolveAsset(ctx, folder(c.req.query('folderId')), rel);
    return new Response(fs.readFileSync(file), { headers: { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'" } });
  });
  r.post('/asset', async (c) => {
    const form = await c.req.formData();
    const folderId = folder(String(form.get('folderId') ?? ''));
    const file = form.get('file');
    if (!(file instanceof File) || !file.size) throw new BrainError('Chọn tệp ảnh, âm thanh hoặc video.');
    const ext = path.extname(file.name).toLowerCase();
    if (!TYPES[ext]) throw new BrainError('Chỉ nhận PNG, JPG, WebP, MP3, WAV, MP4 hoặc MOV.');
    const rel = `${BRAIN_PATHS.brandAssets}/${crypto.randomUUID()}${ext}`;
    let target = resolveAsset(ctx, folderId, rel, true);
    const bytes = Buffer.from(await file.arrayBuffer());
    fs.mkdirSync(path.dirname(target), { recursive: true });
    target = resolveAsset(ctx, folderId, rel, true);
    fs.writeFileSync(target, bytes, { flag: 'wx' });
    return c.json({ ref: { folderId, path: rel, label: file.name } }, 201);
  });
  return r;
}
