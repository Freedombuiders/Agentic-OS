import type { Hono } from 'hono';
import { z } from 'zod';
import type { AppDeps } from '../../core/deps.js';
import { badRequest, notFound } from '../errors.js';
import { adminServices } from '../../shared/admin-services.js';
import { listDirs } from '../../shared/fs-browse.js';
import { DAY_RE, localDay } from '../../shared/brain-usage.js';
import { body, csv, limitParam, optInt } from '../util.js';

export function brainRoutes(app: Hono, deps: AppDeps): void {
  const folder = (id: string | undefined) => {
    if (!id) throw badRequest('Thiếu tham số folder.');
    if (!deps.brain.folders().some((f) => f.id === id)) throw notFound(`Không tìm thấy thư mục tri thức "${id}".`);
    return id;
  };

  const { brainAdmin } = adminServices(deps);
  const folderInput = z.object({ id: z.string().optional(), name: z.string().min(1).max(120), path: z.string().min(1), description: z.string().max(500).optional() });

  app.get('/api/brain/folders', (c) => c.json({ items: brainAdmin.list() }));

  app.post('/api/brain/folders', async (c) => {
    const input = await body(c, folderInput);
    const created = await brainAdmin.create(input);
    deps.audit.log({ actor: 'user', action: 'brain.folder.add', target: created.id });
    return c.json(created, 201);
  });

  app.put('/api/brain/folders/:id', async (c) => {
    const id = c.req.param('id');
    const patch = await body(c, folderInput.omit({ id: true }).partial());
    const updated = await brainAdmin.update(id, patch);
    deps.audit.log({ actor: 'user', action: 'brain.folder.update', target: id });
    return c.json(updated);
  });

  app.delete('/api/brain/folders/:id', (c) => {
    const id = c.req.param('id');
    const result = brainAdmin.remove(id);
    deps.audit.log({ actor: 'user', action: 'brain.folder.remove', target: id, detail: { agentsUpdated: result.agentsUpdated } });
    return c.json({ ok: true, ...result });
  });

  app.get('/api/fs/dirs', (c) => {
    try {
      return c.json(listDirs(c.req.query('path')));
    } catch (err) {
      throw badRequest(err instanceof Error ? err.message : String(err));
    }
  });

  app.get('/api/brain/tree', (c) => c.json({ items: deps.brain.tree(folder(c.req.query('folder')), { depth: optInt(c, 'depth') }) }));

  app.get('/api/brain/file', (c) => {
    const id = folder(c.req.query('folder'));
    const rel = c.req.query('path');
    if (!rel) throw badRequest('Thiếu tham số path.');
    try {
      return c.json(deps.brain.read(id, rel));
    } catch {
      throw notFound('Không đọc được tệp này.');
    }
  });

  // Whole-file save from the note editor. `vault`/`revision` are the names the web editor sends.
  // An existing note needs the version it was read at (expectMtimeMs / revision, or expectHash): else 400.
  const fileInput = z
    .object({
      folder: z.string().min(1).optional(),
      vault: z.string().min(1).optional(),
      path: z.string().min(1),
      content: z.string(),
      expectMtimeMs: z.number().nonnegative().optional(),
      expectHash: z.string().regex(/^[0-9a-f]{64}$/).optional(),
      revision: z.string().optional(),
    })
    .refine((v) => v.folder || v.vault, { message: 'Thiếu thư mục (folder).', path: ['folder'] });

  app.put('/api/brain/file', async (c) => {
    const input = await body(c, fileInput);
    const id = folder(input.folder ?? input.vault);
    let expect = input.expectMtimeMs;
    if (expect === undefined && input.revision !== undefined && input.revision !== '') {
      expect = Number(input.revision);
      if (!Number.isFinite(expect)) throw badRequest('revision không hợp lệ.');
    }
    const note = deps.notes.owner().write({ folderId: id, relPath: input.path }, input.content, {
      message: `Sửa ${input.path} trên web`,
      ...(expect !== undefined ? { expectMtimeMs: expect } : {}),
      ...(input.expectHash ? { expectHash: input.expectHash } : {}),
    });
    deps.audit.log({ actor: 'user', action: 'brain.write', target: `${id}:${note.relPath}`, detail: { bytes: Buffer.byteLength(input.content) } });
    return c.json({ folder: id, path: note.relPath, mtimeMs: note.mtimeMs, hash: note.hash, content: input.content, revision: String(note.mtimeMs) });
  });

  // ---- graph, usage, note info (T11). The API is the owner's: every note of the folder is shown.

  app.get('/api/brain/graph', (c) => c.json(deps.brain.graph(folder(c.req.query('folder')))));

  const dayParam = (v: string | undefined): string => {
    if (!v) return localDay();
    if (!DAY_RE.test(v)) throw badRequest('Ngày phải có dạng YYYY-MM-DD.');
    return v;
  };

  app.get('/api/brain/usage', (c) => {
    const day = dayParam(c.req.query('day'));
    const f = c.req.query('folder');
    return c.json({ day, items: deps.brain.usage.byNote({ day, ...(f ? { folderId: folder(f) } : {}) }) });
  });

  const notePath = (v: string | undefined): string => {
    if (!v) throw badRequest('Thiếu tham số path.');
    return v;
  };

  /** Right column of the Files screen: which bots use the note, who may write it, backlinks, history, open questions. */
  app.get('/api/brain/note-info', (c) => {
    const id = folder(c.req.query('folder'));
    const rel = notePath(c.req.query('path'));
    const ref = { folderId: id, relPath: rel };
    const owner = deps.notes.owner();
    const today = localDay();
    const usage = deps.brain.usage.byNote({ day: today, folderId: id, path: rel })[0];
    const hitsOf = new Map((usage?.agents ?? []).map((a) => [a.agentId, a]));
    const bots = deps.agents
      .list()
      .map((a) => {
        const read = deps.access.canReadPath(a.id, id, rel);
        const write = deps.access.canWritePath(a.id, id, rel);
        const u = hitsOf.get(a.id);
        return { id: a.id, name: a.name, enabled: a.enabled, read, write, hitsToday: u?.hits ?? 0, missesToday: u?.misses ?? 0 };
      })
      .filter((b) => b.read || b.write || b.hitsToday || b.missesToday)
      .sort((a, b) => b.hitsToday - a.hitsToday || Number(b.write) - Number(a.write) || a.name.localeCompare(b.name));
    let history: ReturnType<typeof owner.history> = [];
    try {
      history = owner.history(ref, 20);
    } catch {
      history = [];
    }
    const week = new Date();
    week.setDate(week.getDate() - 6);
    return c.json({
      folder: id,
      path: rel,
      backlinks: owner.backlinks(ref).map((r) => r.relPath),
      history,
      bots,
      questions: deps.brain.usage.questions(id, rel, { sinceDay: localDay(week), limit: 5 }),
    });
  });

  /** Undo one change from the history: the note goes back to how it was just before commit `hash` (a new commit). */
  app.post('/api/brain/revert', async (c) => {
    const input = await body(c, z.object({ folder: z.string().min(1), path: z.string().min(1), hash: z.string().regex(/^[0-9a-f]{7,64}$/i) }));
    const id = folder(input.folder);
    const note = deps.notes.owner().revert({ folderId: id, relPath: input.path }, input.hash, { message: `Hoàn tác ${input.path} về trước ${input.hash.slice(0, 7)} trên web` });
    deps.audit.log({ actor: 'user', action: 'brain.revert', target: `${id}:${note.relPath}`, detail: { hash: input.hash } });
    return c.json({ folder: id, path: note.relPath, mtimeMs: note.mtimeMs, hash: note.hash, revision: String(note.mtimeMs) });
  });

  app.get('/api/brain/search', (c) => {
    const q = c.req.query('q')?.trim();
    if (!q) throw badRequest('Thiếu từ khoá tìm kiếm (q).');
    return c.json({ items: deps.brain.search(q, { folders: csv(c, 'folders'), limit: limitParam(c, 10) }) });
  });

  app.post('/api/brain/reindex', async (c) => {
    const input = await body(c, z.object({ full: z.boolean().optional(), folderId: z.string().optional() }), { optional: true });
    if (input.folderId) folder(input.folderId);
    const result = await deps.brain.reindex(input);
    return c.json(result);
  });
}
