// /api/growth: 10X Growth OS — CRM + WHO 10X Engine, dữ liệu là tệp .md trong vault Obsidian (xem store.ts).
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import {
  GROWTH_REGISTRY,
  isGrowthKind,
  type GrowthBackupFile,
  type GrowthCreateRequest,
  type GrowthKind,
  type GrowthRecord,
  type GrowthSaveRequest,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { GrowthError, getStore, parseBackup, readSettings, writeSettings, type StoredSettings } from './store.js';

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
  bmp: 'image/bmp', avif: 'image/avif', heic: 'image/heic', pdf: 'application/pdf', md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8', json: 'application/json', csv: 'text/csv; charset=utf-8', mp3: 'audio/mpeg', m4a: 'audio/mp4',
  mp4: 'video/mp4', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const MAX_UPLOAD = 25 * 1024 * 1024;

function kindParam(k: string): GrowthKind {
  if (!isGrowthKind(k)) throw new GrowthError('Loại bản ghi không hợp lệ.', 404);
  return k;
}

type BatchOp =
  | { op: 'create'; kind: GrowthKind; data?: Record<string, unknown>; isDemo?: boolean; origin?: string; id?: string; ref?: string }
  | { op: 'save'; kind: GrowthKind; record: GrowthRecord; force?: boolean }
  | { op: 'delete'; kind: GrowthKind; id: string; reason?: string }
  | { op: 'restore'; kind: GrowthKind; id: string }
  | { op: 'purge'; kind: GrowthKind; id: string };

export function growthRoutes(ctx: ServerContext): Hono {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof GrowthError) return c.json({ error: err.message, ...err.extra }, err.status);
    ctx.log(`[growth] lỗi: ${err instanceof Error ? err.message : 'không rõ'}`);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });

  const store = () => getStore(ctx);
  const actorOf = (a?: string) => a?.trim() || readSettings(ctx).userName || 'user';

  // Toàn bộ dữ liệu (giống plugin nạp hết vào bộ nhớ). Có kèm cảnh báo tệp hỏng/trùng mã.
  app.get('/all', (c) => c.json(store().all()));

  app.post('/init', (c) => {
    store().ensureFolders();
    return c.json(store().all());
  });

  app.post('/records/:kind', async (c) => {
    const kind = kindParam(c.req.param('kind'));
    const body = ((await c.req.json().catch(() => ({}))) ?? {}) as GrowthCreateRequest;
    const s = store();
    s.ensureFolders();
    const rec = s.create(kind, body.data ?? {}, { isDemo: body.isDemo, origin: body.origin, id: body.id });
    s.audit({
      action: 'tao', kind, recordId: rec.id, summary: body.summary || `Tạo ${GROWTH_REGISTRY[kind].label.toLowerCase()}`,
      actor: actorOf(body.actor), isDemo: rec.isDemo,
    });
    return c.json({ record: rec }, 201);
  });

  app.put('/records/:kind/:id', async (c) => {
    const kind = kindParam(c.req.param('kind'));
    const body = (await c.req.json().catch(() => null)) as GrowthSaveRequest | null;
    if (!body?.record || body.record.id !== c.req.param('id')) throw new GrowthError('Thiếu bản ghi hoặc sai mã.');
    const s = store();
    const rec = s.save(kind, body.record, { force: body.force });
    if (body.summary) s.audit({ action: body.action || 'sua', kind, recordId: rec.id, summary: body.summary, actor: actorOf(body.actor), isDemo: rec.isDemo });
    return c.json({ record: rec });
  });

  // Xoá mềm (vào Thùng rác trong Cài đặt).
  app.post('/records/:kind/:id/delete', async (c) => {
    const kind = kindParam(c.req.param('kind'));
    const body = ((await c.req.json().catch(() => ({}))) ?? {}) as { reason?: string; actor?: string };
    const s = store();
    const rec = s.setDeleted(kind, c.req.param('id'), true, body.reason ?? '');
    s.audit({ action: 'xoa-mem', kind, recordId: rec.id, summary: body.reason ? `Xoá mềm: ${body.reason}` : 'Xoá mềm', actor: actorOf(body.actor), isDemo: rec.isDemo });
    return c.json({ record: rec });
  });

  app.post('/records/:kind/:id/restore', (c) => {
    const kind = kindParam(c.req.param('kind'));
    const s = store();
    const rec = s.setDeleted(kind, c.req.param('id'), false);
    s.audit({ action: 'khoi-phuc', kind, recordId: rec.id, summary: 'Khôi phục từ thùng rác', actor: actorOf(), isDemo: rec.isDemo });
    return c.json({ record: rec });
  });

  // Xoá hẳn: tệp chuyển vào <vault>/.trash.
  app.delete('/records/:kind/:id', (c) => {
    const kind = kindParam(c.req.param('kind'));
    const s = store();
    const cur = s.get(kind, c.req.param('id'));
    if (!cur) throw new GrowthError('Không tìm thấy bản ghi.', 404);
    s.purge(kind, cur.id);
    s.audit({ action: 'xoa-han', kind, recordId: cur.id, summary: 'Xoá hẳn (chuyển vào .trash của vault)', actor: actorOf(), isDemo: cur.isDemo });
    return c.json({ ok: true });
  });

  // Nhiều thao tác một lượt (chuyển lead → khách, nhập dữ liệu, tạo demo…). Dừng ở lỗi đầu tiên, trả kết quả các bước đã xong.
  // Trong data của bước sau có thể dùng "$ref:<ref>" để lấy mã bản ghi do bước create trước đó (có ref) tạo ra.
  app.post('/batch', async (c) => {
    const body = (await c.req.json().catch(() => null)) as { ops?: BatchOp[]; summary?: string; actor?: string } | null;
    if (!body || !Array.isArray(body.ops) || body.ops.length === 0) throw new GrowthError('Thiếu danh sách thao tác.');
    if (body.ops.length > 2000) throw new GrowthError('Tối đa 2000 thao tác một lượt.');
    const s = store();
    s.ensureFolders();
    const refs = new Map<string, string>();
    const sub = (v: unknown): unknown => {
      if (typeof v === 'string' && v.startsWith('$ref:')) return refs.get(v.slice(5)) ?? v;
      if (Array.isArray(v)) return v.map(sub);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sub(x)]));
      return v;
    };
    const results: { op: string; kind: GrowthKind; record?: GrowthRecord; id?: string }[] = [];
    for (const raw of body.ops) {
      const op = sub(raw) as BatchOp;
      const kind = kindParam(op.kind);
      if (op.op === 'create') {
        const rec = s.create(kind, op.data ?? {}, { isDemo: op.isDemo, origin: op.origin, id: op.id });
        if (op.ref) refs.set(op.ref, rec.id);
        results.push({ op: op.op, kind, record: rec });
      } else if (op.op === 'save') {
        results.push({ op: op.op, kind, record: s.save(kind, op.record, { force: op.force }) });
      } else if (op.op === 'delete') {
        results.push({ op: op.op, kind, record: s.setDeleted(kind, op.id, true, op.reason ?? '') });
      } else if (op.op === 'restore') {
        results.push({ op: op.op, kind, record: s.setDeleted(kind, op.id, false) });
      } else if (op.op === 'purge') {
        s.purge(kind, op.id);
        results.push({ op: op.op, kind, id: op.id });
      } else {
        throw new GrowthError('Thao tác không hợp lệ.');
      }
    }
    if (body.summary) {
      const first = results.find((r) => r.record)?.record;
      s.audit({ action: 'lo', kind: results[0]!.kind, recordId: first?.id, summary: body.summary, actor: actorOf(body.actor), isDemo: !!first?.isDemo });
    }
    return c.json({ results });
  });

  app.get('/audit', (c) => {
    const days = Math.min(365, Math.max(1, Number(c.req.query('days') ?? 14) || 14));
    return c.json({ events: store().readAudit(days) });
  });

  app.post('/audit', async (c) => {
    const b = ((await c.req.json().catch(() => ({}))) ?? {}) as { action?: string; kind?: string; recordId?: string; summary?: string; actor?: string; isDemo?: boolean };
    if (!b.summary) throw new GrowthError('Thiếu nội dung nhật ký.');
    store().audit({ action: b.action || 'ghi', kind: b.kind || 'system', recordId: b.recordId, summary: b.summary, actor: actorOf(b.actor), isDemo: !!b.isDemo });
    return c.json({ ok: true });
  });

  app.get('/settings', (c) => {
    const s = store();
    return c.json({ settings: readSettings(ctx), root: s.root, vaultRoot: s.vaultRoot });
  });

  app.put('/settings', async (c) => {
    const b = ((await c.req.json().catch(() => ({}))) ?? {}) as Partial<StoredSettings>;
    const patch: Partial<StoredSettings> = {};
    if (typeof b.userName === 'string') patch.userName = b.userName.slice(0, 80);
    if (typeof b.demoMode === 'boolean') patch.demoMode = b.demoMode;
    if (typeof b.smallSampleThreshold === 'number') patch.smallSampleThreshold = Math.max(1, Math.min(100, Math.round(b.smallSampleThreshold)));
    if (b.defaultRevenueBasis === 'recognized' || b.defaultRevenueBasis === 'collected' || b.defaultRevenueBasis === 'signed-net') patch.defaultRevenueBasis = b.defaultRevenueBasis;
    if (typeof b.rootDir === 'string') {
      const d = b.rootDir.trim();
      if (d && !path.isAbsolute(d) && !d.startsWith('~')) throw new GrowthError('Thư mục dữ liệu phải là đường dẫn tuyệt đối.');
      patch.rootDir = d;
    }
    const settings = writeSettings(ctx, patch);
    const s = store();
    return c.json({ settings, root: s.root, vaultRoot: s.vaultRoot });
  });

  // Đọc tệp trong vault (ảnh đính kèm…): ?path=<đường dẫn vault như trong bản ghi>.
  app.get('/file', (c) => {
    const p = c.req.query('path');
    if (!p) throw new GrowthError('Thiếu path.');
    const abs = store().vaultToAbs(p);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) throw new GrowthError('Không tìm thấy tệp.', 404);
    const ext = path.extname(abs).slice(1).toLowerCase();
    return new Response(new Uint8Array(fs.readFileSync(abs)), {
      headers: { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': 'private, max-age=300' },
    });
  });

  // Tải tệp lên (multipart): file, recordId, prefix? → { path } (đường dẫn vault, ghi vào trường files của bản ghi).
  app.post('/files', async (c) => {
    const body = await c.req.parseBody().catch(() => null);
    const file = body?.file;
    if (!body || !(file instanceof File)) throw new GrowthError('Thiếu tệp.');
    if (file.size > MAX_UPLOAD) throw new GrowthError('Tệp quá 25 MB.');
    const recordId = typeof body.recordId === 'string' ? body.recordId : '';
    const prefix = typeof body.prefix === 'string' ? body.prefix : 'tep';
    const p = store().saveAttachment(recordId, prefix, file.name, new Uint8Array(await file.arrayBuffer()));
    return c.json({ path: p }, 201);
  });

  // Ghi tệp xuất/báo cáo vào vault: { path: "Exports/...", content, base64? }.
  app.post('/output', async (c) => {
    const b = (await c.req.json().catch(() => null)) as { path?: string; content?: string; base64?: boolean } | null;
    if (!b?.path || typeof b.content !== 'string') throw new GrowthError('Thiếu path hoặc content.');
    const data = b.base64 ? new Uint8Array(Buffer.from(b.content, 'base64')) : b.content;
    return c.json({ path: store().writeOutput(b.path, data) }, 201);
  });

  app.get('/snapshot', (c) => c.json(store().snapshot(c.req.query('reason') || 'Xuất JSON')));

  app.get('/backups', (c) => c.json({ backups: store().listBackups() }));

  app.post('/backups', async (c) => {
    const b = ((await c.req.json().catch(() => ({}))) ?? {}) as { reason?: string };
    const s = store();
    s.ensureFolders();
    const p = s.backup(b.reason?.trim() || 'Thủ công');
    s.audit({ action: 'sao-luu', kind: 'system', summary: `Sao lưu: ${p}`, actor: actorOf(), isDemo: false });
    return c.json({ path: p }, 201);
  });

  app.get('/backups/:name', (c) => c.json(store().readBackup(c.req.param('name'))));

  // Khôi phục: { backup | name, mode: 'merge' | 'replace', demo?: boolean (replace chỉ trong phạm vi demo/thật) }.
  // Luôn tự sao lưu trước khi khôi phục.
  app.post('/restore', async (c) => {
    const b = (await c.req.json().catch(() => null)) as { backup?: GrowthBackupFile | string; name?: string; mode?: string; demo?: boolean } | null;
    if (!b) throw new GrowthError('Thiếu dữ liệu.');
    const s = store();
    const file = b.name ? s.readBackup(b.name) : typeof b.backup === 'string' ? parseBackup(b.backup) : parseBackup(JSON.stringify(b.backup));
    const mode = b.mode === 'replace' ? 'replace' : 'merge';
    s.ensureFolders();
    const before = s.backup('Truoc khi khoi phuc');
    const scope = typeof b.demo === 'boolean' ? (r: GrowthRecord) => r.isDemo === b.demo : undefined;
    // Có demo → chỉ khôi phục đúng loại dữ liệu đó (thật/demo), cả khi gộp lẫn thay thế. meta luôn giữ.
    const records = scope ? file.records.filter((x) => x.kind === 'meta' || scope(x.record)) : file.records;
    const result = s.restore(records, mode, scope);
    s.audit({
      action: 'khoi-phuc', kind: 'system',
      summary: `Khôi phục ${mode === 'replace' ? 'thay thế' : 'gộp'}: tạo ${result.created}, cập nhật ${result.updated}, xoá mềm ${result.softDeleted} (bản trước: ${before})`,
      actor: actorOf(), isDemo: false,
    });
    return c.json({ ...result, backupBefore: before });
  });

  // Mở bản ghi/thư mục trong Obsidian (macOS).
  app.post('/open', async (c) => {
    if (process.platform !== 'darwin') return c.json({ ok: false, error: 'Chỉ mở tự động được trên macOS.' }, 400);
    const b = ((await c.req.json().catch(() => ({}))) ?? {}) as { path?: string; folder?: boolean };
    const s = store();
    const abs = b.path ? s.vaultToAbs(b.path) : s.root;
    const args = b.folder || !b.path ? [abs] : [`obsidian://open?path=${encodeURIComponent(abs)}`];
    const ok = await new Promise<boolean>((done) => execFile('open', args, { timeout: 10_000 }, (err) => done(!err)));
    return ok ? c.json({ ok: true }) : c.json({ ok: false, error: 'Không mở được.' }, 500);
  });

  return app;
}
