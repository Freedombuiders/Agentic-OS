import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import {
  brainBotAccessInputSchema,
  brainFileSaveSchema,
  brainFolderInputSchema,
  brainFolderPatchSchema,
  recordCreateSchema,
  recordSaveSchema,
  type BrainChanged,
  type BrainFolderView,
  type BrainNoteInfo,
  type BrainUsage,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { z } from 'zod';
import { botFolders, canBotRead, canBotWrite, listAccess, setAccess } from './access.js';
import { assetResponse, resolveAsset } from './assets.js';
import { BrainError } from './errors.js';
import { afterFoldersChanged } from './feature.js';
import { createFolder, ensureConfig, folderExists, folderView, getFolder, listDirs, loadFolders, removeFolder, updateFolder } from './folders.js';
import { backlinks, graph, reindex, search, tree } from './index.js';
import { noteHistory, readNote, revertNote, writeNote } from './notes.js';
import { createRecord, readRecord, saveRecord } from './records.js';
import { getBrainState } from './state.js';
import { DAY_RE, localDay } from './usage.js';
import { listBots } from '../bots/store.js';
import { seqMap } from "../lib/seq.js";

const revertSchema = z.object({ folder: z.string().min(1), path: z.string().min(1), hash: z.string().regex(/^[0-9a-f]{7,64}$/i, 'Mã commit không hợp lệ.') });
const reindexSchema = z.object({ folderId: z.string().optional(), full: z.boolean().optional() });

/** Mount tại /api/brain (xem app.ts). */
export function brainRoutes(ctx: ServerContext): Hono {
  const r = new Hono();

  r.onError((e, c) => {
    if (e instanceof BrainError) return c.json({ error: e.message }, e.status);
    ctx.log(`brain: ${e.message}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  async function body<T>(c: { req: { json(): Promise<unknown> } }, schema: z.ZodType<T>, optional = false): Promise<T> {
    const raw = await c.req.json().catch(() => (optional ? {} : null));
    const p = schema.safeParse(raw);
    if (!p.success) throw new BrainError(p.error.issues[0]?.message || 'Dữ liệu gửi lên không hợp lệ.');
    return p.data;
  }
  const need = (v: string | undefined, name: string): string => {
    if (!v) throw new BrainError(`Thiếu tham số ${name}.`);
    return v;
  };

  /** bot nào đọc / ghi mỗi thư mục, theo bảng quyền */
  async function folderViews(): Promise<BrainFolderView[]> {
    ensureConfig(ctx);
    const bots = await seqMap(listBots(ctx.db), async (b) => ({ id: b.id, ...await botFolders(ctx, b.id) }));
    return await seqMap(loadFolders(ctx), async (f) =>
              await folderView(ctx, f, {
                        readers: bots.filter((b) => b.read === null || b.read.has(f.id)).map((b) => b.id),
                        writers: bots.filter((b) => b.write.has(f.id)).map((b) => b.id),
                      }));
  }
  const viewOf = async (id: string) => (await folderViews()).find((v) => v.id === id)!;

  r.get('/folders', async (c) => c.json({ items: await folderViews() }));

  r.post('/folders', async (c) => {
    const f = createFolder(ctx, await body(c, brainFolderInputSchema));
    await afterFoldersChanged(ctx);
    return c.json(await viewOf(f.id), 201);
  });

  r.put('/folders/:id', async (c) => {
    const f = updateFolder(ctx, c.req.param('id'), await body(c, brainFolderPatchSchema));
    await afterFoldersChanged(ctx);
    return c.json(await viewOf(f.id));
  });

  r.delete('/folders/:id', async (c) => {
    await removeFolder(ctx, c.req.param('id'));
    await afterFoldersChanged(ctx);
    return c.json({ ok: true });
  });

  r.get('/dirs', (c) => c.json(listDirs(c.req.query('path'))));

  r.get('/tree', (c) => c.json({ items: tree(ctx, need(c.req.query('folder'), 'folder')) }));

  r.get('/file', async (c) => c.json(await readNote(ctx, need(c.req.query('folder'), 'folder'), need(c.req.query('path'), 'path'))));

  /** Hồ sơ có cấu trúc (BMC, VPC…): dữ liệu từ khối aios-data. Mặc định Kho chính. */
  r.get('/record', async (c) => c.json(await readRecord(ctx, c.req.query('folder') || 'chinh', need(c.req.query('path'), 'path'))));
  r.post('/record', async (c) => {
    const b = await body(c, recordCreateSchema);
    return c.json(await createRecord(ctx, b.folderId, b.path, b.kind, b.title, b.data), 201);
  });
  r.put('/record', async (c) => {
    const b = await body(c, recordSaveSchema);
    return c.json(await saveRecord(ctx, b.folderId, b.path, b.hash, b.data, b.state));
  });

  /** Ảnh/pdf/video đính kèm trong thư mục: `src` như viết trong ghi chú, giải theo `from`; hoặc `path` chính xác. */
  r.get('/asset', (c) => {
    const f = getFolder(ctx, need(c.req.query('folder'), 'folder'));
    if (!folderExists(f)) throw new BrainError('Không tìm thấy file đính kèm.', 404);
    const path = c.req.query('path');
    const hit = resolveAsset(f.absPath, path !== undefined ? { path } : { from: c.req.query('from') ?? '', src: need(c.req.query('src'), 'src') });
    return assetResponse(hit, c.req.header('range'));
  });

  r.put('/file', async (c) => {
    const b = await body(c, brainFileSaveSchema);
    return c.json(
      await writeNote(ctx, b.folder, b.path, b.content, {
                ...(b.expectHash ? { expectHash: b.expectHash } : {}),
                ...(b.expectMtimeMs !== undefined ? { expectMtimeMs: b.expectMtimeMs } : {}),
                message: `Sửa ${b.path} trên web`,
              }),
    );
  });

  r.get('/search', async (c) => {
    const q = c.req.query('q')?.trim();
    if (!q) throw new BrainError('Thiếu từ khoá tìm kiếm (q).');
    const folders = c.req.query('folders')?.split(',').map((s) => s.trim()).filter(Boolean);
    const limit = Math.max(1, Math.min(50, Number(c.req.query('limit')) || 10));
    return c.json({ items: await search(ctx, q, { ...(folders?.length ? { folders } : {}), limit }) });
  });

  r.get('/graph', async (c) => c.json(await graph(ctx, need(c.req.query('folder'), 'folder'))));

  r.get('/usage', async (c) => {
    const day = c.req.query('day') || localDay();
    if (!DAY_RE.test(day)) throw new BrainError('Ngày phải có dạng YYYY-MM-DD.');
    const folder = c.req.query('folder');
    if (folder) getFolder(ctx, folder);
    const s = getBrainState(ctx);
    s.usage.flush();
    const out: BrainUsage = { day, items: await s.usage.byNote({ day, ...(folder ? { folderId: folder } : {}) }) };
    return c.json(out);
  });

  /** Cột phải màn Ghi chú: backlink, lịch sử, bot nào dùng và ghi được, câu bot thiếu kiến thức. */
  r.get('/note-info', async (c) => {
    const folder = need(c.req.query('folder'), 'folder');
    const rel = need(c.req.query('path'), 'path');
    getFolder(ctx, folder);
    const s = getBrainState(ctx);
    s.usage.flush();
    const today = localDay();
    const use = (await s.usage.byNote({ day: today, folderId: folder, path: rel }))[0];
    const byBot = new Map((use?.bots ?? []).map((b) => [b.botId, b]));
    const bots = await seqMap(listBots(ctx.db), async (b) => ({
              id: b.id,
              name: b.name,
              paused: !!b.paused,
              read: await canBotRead(ctx, b.id, folder),
              write: await canBotWrite(ctx, b.id, folder, rel),
              hitsToday: byBot.get(b.id)?.hits ?? 0,
              missesToday: byBot.get(b.id)?.misses ?? 0,
            }));
    bots.sort((a, b) => b.hitsToday - a.hitsToday || Number(b.write) - Number(a.write) || a.name.localeCompare(b.name, 'vi'));
    let history: BrainNoteInfo['history'] = [];
    try {
      history = noteHistory(ctx, folder, rel, 20);
    } catch {
      history = [];
    }
    const week = new Date();
    week.setDate(week.getDate() - 6);
    const info: BrainNoteInfo = { folder, path: rel, backlinks: await backlinks(ctx, folder, rel), history, bots, questions: await s.usage.questions(folder, rel, { sinceDay: localDay(week), limit: 5 }) };
    return c.json(info);
  });

  r.post('/revert', async (c) => {
    const b = await body(c, revertSchema);
    return c.json(await revertNote(ctx, b.folder, b.path, b.hash));
  });

  r.post('/reindex', async (c) => {
    const b = await body(c, reindexSchema, true);
    const { indexed, removed } = await reindex(ctx, b);
    return c.json({ indexed, removed });
  });

  r.get('/access', async (c) => c.json({ items: await listAccess(ctx) }));

  r.put('/access/:botId', async (c) => c.json(await setAccess(ctx, c.req.param('botId'), await body(c, brainBotAccessInputSchema))));

  /** Ghi chú đổi (do app ghi hoặc sửa từ Obsidian): sự kiện `changed`, comment giữ kết nối mỗi 25 giây. */
  r.get('/events', (c) =>
    streamSSE(c, async (stream) => {
      const events = getBrainState(ctx).events;
      const onChanged = (e: BrainChanged) => void stream.writeSSE({ event: 'changed', data: JSON.stringify(e) }).catch(() => {});
      events.on('changed', onChanged);
      let open = true;
      stream.onAbort(() => {
        open = false;
        events.off('changed', onChanged);
      });
      await stream.write(': ok\n\n');
      while (open) {
        await stream.sleep(25_000);
        if (open) await stream.write(': keepalive\n\n').catch(() => (open = false));
      }
      events.off('changed', onChanged);
    }),
  );

  return r;
}
