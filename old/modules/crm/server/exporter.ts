// Export: care's customers -> one note per customer at khach-hang/<slug>.md in the chosen brain folder.
//
// The database is the source of truth for everything but one key: `giai_doan`, which the owner may also change in the
// note (three-way decision in sync.ts, checked every time a note is about to be written). The exporter
//   1. on first run for a folder, writes every existing customer, page by page (one notes.batch = one commit per page),
//   2. then follows care's durable change feed from the cursor it saved, re-exporting each customer that changed,
//   3. then drains crm_export_queue (customers whose orders or rank changed, or whose note the owner edited).
//
// Idempotent: a note is rewritten only where the machine-owned content differs (patch/setBlock write nothing when the
// text would not change). Crash-safe: the cursor is saved after the notes and the index; after a crash the same
// changes are applied again, and a customer whose index row is missing is first looked up by its `id` in the folder
// before a note is created, so no second note appears.
import type Database from 'better-sqlite3';
import { readBlock } from '../../../src/shared/note-blocks.js';
import type { Note, NotesService } from '../../../src/shared/notes.js';
import type { CareCustomerView, CareCustomersApi } from '../../care/server/customers-service.js';
import { BLOCK_LOG, BLOCK_NEED, BLOCK_ORDERS, LOG_MAX, newNoteBody, NOTE_DIR, renderNote, STAGE_SLUG, type NoteExtras } from './note.js';
import { freeNotePath } from './slug.js';
import { decideStage, isStageSlug, stageOfSlug, SYNCED_FIELD, type ConflictRow, type FieldSync } from './sync.js';

export const BATCH_SIZE = 50;
const FEED_PAGE = 200;

export interface IndexRow {
  customer_id: string;
  folder_id: string;
  rel_path: string;
  content_hash: string | null;
  exported_at: number;
}

export interface SyncState {
  folder_id: string;
  feed_cursor: number;
  bootstrap_after: string | null;
  bootstrap_done: number;
  last_run_at: number | null;
  last_error: string | null;
}

export interface ExporterDeps {
  db: Database.Database;
  /** ctx.brain.notes (writes are signed module:crm) */
  notes: NotesService;
  /** care's customers service, or undefined while care is not enabled */
  care(): CareCustomersApi | undefined;
  /** the brain folder setting; undefined/empty = not configured */
  folderId(): string | undefined;
  attention: {
    raise(item: { key: string; title: string; detail?: string; link?: string; severity?: 'info' | 'warn' | 'error' }): void;
    resolve(key: string): void;
  };
  log: { warn(obj: unknown, msg?: string): void; info(obj: unknown, msg?: string): void };
  /** base values and conflicts of the note -> app sync of giai_doan */
  sync: FieldSync;
  /** crm's own data for the note (orders, rank); none when omitted */
  extras?(customerId: string): NoteExtras;
  now?: () => number;
  /** test seam: called right after a customer's note is written, before its index row is saved */
  afterNoteWrite?(customerId: string): void;
}

export type ExportStatus =
  | { state: 'chua-cau-hinh'; message: string }
  | { state: 'thieu-care'; message: string }
  | { state: 'dang-chay' | 'san-sang' | 'loi'; folderId: string; message: string };

export interface RunResult {
  /** customers whose note was created, changed or removed */
  written: number;
  /** customers looked at */
  seen: number;
  /** customers whose stage was taken from their note */
  imported: string[];
  /** customers with a giai_doan conflict raised or changed in this pass */
  conflicts: string[];
}

/** A write lost a race (care's revision moved under us): retried once with fresh data. */
class RetryableError extends Error {
  readonly code = 'conflict';
}

export class ConflictResolveError extends Error {
  constructor(
    readonly code: 'not_found' | 'conflict' | 'bad_request',
    message: string,
  ) {
    super(message);
    this.name = 'ConflictResolveError';
  }
}

const STAGE_VI: Record<string, string> = { moi: 'Mới', 'dang-tu-van': 'Đang tư vấn', 'da-bao-gia': 'Đã báo giá', 'dat-coc': 'Đặt cọc', 'da-chot': 'Đã chốt', mat: 'Mất' };
const stageVi = (slug: string | null) => (slug ? (STAGE_VI[slug] ?? slug) : '—');

/** Errors that belong to one note (the person broke its YAML or markers, edited it mid-write, a bad path…). */
function isNoteError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: unknown }).code;
  return (
    code === 'conflict' || code === 'bad_request' || code === 'forbidden' || code === 'not_found' ||
    err.name === 'NoteBlockError' || err.name === 'YAMLParseError' || err.name === 'YAMLException'
  );
}

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300);

export function createExporter(deps: ExporterDeps) {
  const { db, sync } = deps;
  const now = deps.now ?? Date.now;
  const extras = deps.extras ?? (() => ({ orders: [], rank: null }));
  let running: Promise<RunResult> | undefined;
  let again = false;
  let stopped = false;

  const q = {
    row: db.prepare('SELECT * FROM crm_note_index WHERE customer_id = ?'),
    pathTaken: db.prepare('SELECT 1 FROM crm_note_index WHERE folder_id = ? AND rel_path = ? AND customer_id <> ?'),
    upsert: db.prepare(
      `INSERT INTO crm_note_index (customer_id, folder_id, rel_path, content_hash, exported_at) VALUES (@customer_id, @folder_id, @rel_path, @content_hash, @exported_at)
       ON CONFLICT(customer_id) DO UPDATE SET folder_id = excluded.folder_id, rel_path = excluded.rel_path,
         content_hash = excluded.content_hash, exported_at = excluded.exported_at`,
    ),
    delete: db.prepare('DELETE FROM crm_note_index WHERE customer_id = ?'),
    byPath: db.prepare('SELECT customer_id FROM crm_note_index WHERE folder_id = ? AND rel_path = ?'),
    queued: db.prepare('SELECT customer_id, queued_at FROM crm_export_queue ORDER BY queued_at, customer_id LIMIT ?'),
    unqueue: db.prepare('DELETE FROM crm_export_queue WHERE customer_id = ? AND queued_at = ?'),
    queue: db.prepare(
      'INSERT INTO crm_export_queue (customer_id, queued_at) VALUES (?, ?) ON CONFLICT(customer_id) DO UPDATE SET queued_at = excluded.queued_at',
    ),
    state: db.prepare('SELECT * FROM crm_sync_state WHERE folder_id = ?'),
    initState: db.prepare('INSERT OR IGNORE INTO crm_sync_state (folder_id, feed_cursor, bootstrap_after, bootstrap_done) VALUES (?, ?, NULL, 0)'),
    saveState: db.prepare(
      'UPDATE crm_sync_state SET feed_cursor = @feed_cursor, bootstrap_after = @bootstrap_after, bootstrap_done = @bootstrap_done, last_run_at = @last_run_at, last_error = @last_error WHERE folder_id = @folder_id',
    ),
  };

  /** customer id -> rel path of the notes in the folder that carry that id (built once per run, on first need) */
  class FolderScan {
    private map?: Map<string, string>;
    constructor(private readonly folderId: string) {}
    private build(): Map<string, string> {
      const m = new Map<string, string>();
      for (const n of deps.notes.list(this.folderId, NOTE_DIR, { loai: 'khach-hang' })) {
        const id = n.data.id;
        if ((typeof id === 'string' || typeof id === 'number') && !m.has(String(id))) m.set(String(id), n.relPath);
      }
      return m;
    }
    find(id: string): string | undefined {
      this.map ??= this.build();
      return this.map.get(id);
    }
    set(id: string, rel: string) {
      this.map?.set(id, rel);
    }
    forget(id: string) {
      this.map?.delete(id);
    }
  }

  const keyRecreated = (id: string) => `note-recreated:${id}`;
  const keyError = (id: string) => `note-error:${id}`;
  const keyConflict = (id: string) => `stage-conflict:${id}`;
  const keyInvalid = (id: string) => `stage-invalid:${id}`;

  function removeNote(n: NotesService, folderId: string, customerId: string, row: IndexRow | undefined, scan: FolderScan): boolean {
    let wrote = false;
    const rel = row && row.folder_id === folderId ? row.rel_path : scan.find(customerId);
    if (rel) {
      const ref = { folderId, relPath: rel };
      const note = n.read(ref);
      // only a note that still carries this customer's id is removed
      if (note && String(note.data.id) === customerId) {
        n.remove(ref, { message: `CRM: xoá ghi chú của khách đã xoá (${rel})`, expectHash: note.hash });
        wrote = true;
      }
    }
    q.delete.run(customerId);
    sync.forget(customerId);
    scan.forget(customerId);
    for (const k of [keyRecreated, keyError, keyConflict, keyInvalid]) deps.attention.resolve(k(customerId));
    return wrote;
  }

  /**
   * The giai_doan step for a note that exists (sync.ts). May change care's stage (import). Returns the view to export,
   * whether to leave the note's giai_doan alone (conflict), and the new base value.
   */
  function reconcileStage(folderId: string, rel: string, note: Note, v: CareCustomerView, result: RunResult): { view: CareCustomerView; keepNote: boolean; base: string | null } {
    const care = deps.care()!;
    const app = STAGE_SLUG[v.stage];
    const base = sync.base(folderId, rel);
    const d = decideStage(note.data[SYNCED_FIELD], app, sync.hasBase(folderId, rel) ? base : undefined);
    if (d.kind === 'conflict') {
      const before = sync.openConflict(folderId, rel);
      const { conflict } = sync.raise({ folder_id: folderId, rel_path: rel, customer_id: v.id, note_value: d.note, db_value: app, base_value: base });
      if (!before || before.note_value !== conflict.note_value || before.db_value !== conflict.db_value) result.conflicts.push(v.id);
      deps.attention.raise({
        key: keyConflict(v.id),
        title: `Giai đoạn của "${v.displayName}" khác nhau giữa app và ghi chú`,
        detail: `App: ${stageVi(app)}. Ghi chú ${rel}: ${stageVi(d.note)}. Cả hai bên đều đổi kể từ lần đồng bộ trước (lúc đó là ${stageVi(base)}). App giữ giá trị của mình cho tới khi bạn chọn.`,
        link: `/m/crm/customer/${encodeURIComponent(v.id)}`,
        severity: 'warn',
      });
      return { view: v, keepNote: true, base };
    }
    const open = sync.openConflict(folderId, rel);
    if (open) {
      sync.resolve(open.id, 'auto');
      result.conflicts.push(v.id);
    }
    deps.attention.resolve(keyConflict(v.id));
    deps.attention.resolve(keyInvalid(v.id));
    if (d.kind === 'import') {
      let next: CareCustomerView;
      try {
        next = care.setStage(v.id, stageOfSlug(d.value), v.revision);
      } catch (err) {
        if ((err as { code?: string }).code === 'STALE_REVISION') throw new RetryableError('Khách vừa đổi trong app.');
        throw err;
      }
      result.imported.push(v.id);
      deps.log.info({ customerId: v.id, from: app, to: d.value }, 'crm: lấy giai đoạn từ ghi chú');
      return { view: next, keepNote: false, base: d.value };
    }
    if (d.kind === 'export' && d.invalid !== undefined) {
      deps.attention.raise({
        key: keyInvalid(v.id),
        title: `Giai đoạn trong ghi chú của "${v.displayName}" không hợp lệ`,
        detail: `${folderId}/${rel} ghi giai_doan: ${d.invalid.slice(0, 60)}. Giá trị hợp lệ: ${Object.keys(STAGE_VI).join(', ')}. App không đổi; máy đã ghi lại giá trị của app (${app}) vào ghi chú.`,
        link: `/m/crm/customer/${encodeURIComponent(v.id)}`,
        severity: 'warn',
      });
    }
    return { view: v, keepNote: false, base: app };
  }

  /** Bring one customer's note in line with the database. Returns true when a file was written or removed. */
  function exportCustomer(n: NotesService, folderId: string, customerId: string, scan: FolderScan, result: RunResult, given?: CareCustomerView): boolean {
    const care = deps.care()!;
    const row = q.row.get(customerId) as IndexRow | undefined;
    let v = given ?? care.get(customerId);
    if (!v) return removeNote(n, folderId, customerId, row, scan);
    const message = `CRM: cập nhật ghi chú khách ${v.displayName}`;

    let rel = row && row.folder_id === folderId ? row.rel_path : undefined;
    let note = rel ? n.read({ folderId, relPath: rel }) : undefined;
    let recreate = false;
    if (!note) {
      // no index row (first export, or a crash before the row was saved), or the file is gone: is the note elsewhere?
      const found = scan.find(customerId);
      const foundNote = found ? n.read({ folderId, relPath: found }) : undefined;
      if (found && foundNote && String(foundNote.data.id) === customerId) {
        rel = found;
        note = foundNote;
      } else if (rel) recreate = true; // the person deleted it: write it again, at the same path when still free
    }
    const taken = (p: string) => !!q.pathTaken.get(folderId, p, customerId) || !!n.read({ folderId, relPath: p });
    if (!note && (!rel || taken(rel))) rel = freeNotePath(NOTE_DIR, v.displayName, taken);
    const ref = { folderId, relPath: rel! };
    // the note was found under another path (the owner moved it): its sync base and open conflict follow
    if (note && row && row.folder_id === folderId && row.rel_path !== ref.relPath) sync.move(folderId, row.rel_path, ref.relPath);

    let keepNoteStage = false;
    let base: string | null = STAGE_SLUG[v.stage];
    if (note) ({ view: v, keepNote: keepNoteStage, base } = reconcileStage(folderId, ref.relPath, note, v, result));
    const ex = extras(customerId);
    const r = renderNote(v, care.history(customerId, LOG_MAX), ex);
    const frontmatter: Record<string, unknown> = { ...r.frontmatter };
    if (keepNoteStage) delete frontmatter[SYNCED_FIELD];

    let wrote = false;
    let cur = note;
    if (!cur) {
      cur = n.create(ref, frontmatter, newNoteBody(v), { message });
      wrote = true;
    } else {
      const next = n.patch(ref, frontmatter, { message, expectHash: cur.hash });
      wrote ||= next.hash !== cur.hash;
      cur = next;
    }
    const blocks: Array<readonly [string, string]> = [
      [BLOCK_NEED, r.need],
      [BLOCK_LOG, r.log],
    ];
    // the order block appears with the first order, and stays (saying "no order") once it is there
    if (ex.orders.length || readBlock(cur.body, BLOCK_ORDERS) !== undefined) blocks.push([BLOCK_ORDERS, r.orders]);
    for (const [block, text] of blocks) {
      const next = n.setBlock(ref, block, text, { message, expectHash: cur.hash });
      wrote ||= next.hash !== cur.hash;
      cur = next;
    }
    deps.afterNoteWrite?.(customerId);
    q.upsert.run({ customer_id: customerId, folder_id: folderId, rel_path: ref.relPath, content_hash: r.contentHash, exported_at: now() });
    if (!keepNoteStage) sync.setBase(folderId, ref.relPath, customerId, base);
    scan.set(customerId, ref.relPath);
    deps.attention.resolve(keyError(customerId));
    if (recreate) {
      deps.attention.raise({
        key: keyRecreated(customerId),
        title: `Ghi chú khách "${v.displayName}" đã bị xoá nên máy tạo lại`,
        detail: `${folderId}/${ref.relPath}. Khách vẫn còn trong Chăm sóc khách hàng; muốn bỏ khách thì xoá ở đó.`,
        severity: 'info',
      });
    }
    return wrote;
  }

  /** exportCustomer with one retry on a write conflict; a note-level error is reported and skipped. */
  function exportSafely(n: NotesService, folderId: string, customerId: string, scan: FolderScan, result: RunResult, view?: CareCustomerView): boolean {
    for (let attempt = 0; ; attempt++) {
      try {
        return exportCustomer(n, folderId, customerId, scan, result, attempt ? undefined : view);
      } catch (err) {
        if (!isNoteError(err)) throw err; // unexpected: abort the run, the cursor is not moved, the next run retries
        if ((err as { code?: string }).code === 'conflict' && attempt === 0) continue;
        deps.log.warn({ customerId, err: errText(err) }, 'crm: không cập nhật được ghi chú khách');
        deps.attention.raise({
          key: keyError(customerId),
          title: 'Không cập nhật được một ghi chú khách',
          detail: `${errText(err)} Máy thử lại ở lần khách này thay đổi tiếp theo.`,
          severity: 'warn',
        });
        return false;
      }
    }
  }

  function loadState(folderId: string, care: CareCustomersApi): SyncState {
    // first run for this folder: the full export covers everything up to now, the feed takes over from here
    q.initState.run(folderId, care.latestCursor());
    return q.state.get(folderId) as SyncState;
  }

  const saveState = (s: SyncState) => q.saveState.run(s);
  const yieldLoop = () => new Promise<void>((resolve) => setImmediate(resolve));

  async function runInner(result: RunResult): Promise<void> {
    const folderId = deps.folderId()?.trim();
    const care = deps.care();
    if (!folderId || !care) return;
    const state = loadState(folderId, care);
    const scan = new FolderScan(folderId);
    try {
      while (!state.bootstrap_done && !stopped) {
        const page = care.list({ after: state.bootstrap_after, limit: BATCH_SIZE });
        await deps.notes.batch(`CRM: xuất ghi chú cho ${page.items.length} khách`, (n) => {
          for (const c of page.items) {
            result.seen++;
            if (exportSafely(n, folderId, c.id, scan, result, c)) result.written++;
          }
        });
        state.bootstrap_after = page.next;
        state.bootstrap_done = page.next ? 0 : 1;
        saveState(state);
        await yieldLoop();
      }
      while (!stopped) {
        const { changes, cursor } = care.changesSince(state.feed_cursor, FEED_PAGE);
        if (!changes.length) break;
        const ids = [...new Set(changes.map((c) => c.customerId))];
        await deps.notes.batch(`CRM: cập nhật ghi chú của ${ids.length} khách`, (n) => {
          for (const id of ids) {
            result.seen++;
            if (exportSafely(n, folderId, id, scan, result)) result.written++;
          }
        });
        state.feed_cursor = cursor;
        saveState(state);
        await yieldLoop();
      }
      // orders, ranks and notes the owner edited: crm's own queue
      while (!stopped) {
        const rows = q.queued.all(FEED_PAGE) as Array<{ customer_id: string; queued_at: number }>;
        if (!rows.length) break;
        await deps.notes.batch(`CRM: cập nhật ghi chú của ${rows.length} khách`, (n) => {
          for (const r of rows) {
            result.seen++;
            if (exportSafely(n, folderId, r.customer_id, scan, result)) result.written++;
          }
        });
        // a customer queued again meanwhile keeps its row (newer queued_at) for the next loop
        for (const r of rows) q.unqueue.run(r.customer_id, r.queued_at);
        await yieldLoop();
      }
      state.last_error = null;
    } catch (err) {
      state.last_error = errText(err);
      deps.log.warn({ err: state.last_error }, 'crm: lượt xuất ghi chú dừng giữa chừng, sẽ chạy lại');
      throw err;
    } finally {
      state.last_run_at = now();
      // only the bookkeeping columns: the cursor fields hold what was saved after the last completed batch
      db.prepare('UPDATE crm_sync_state SET last_run_at = ?, last_error = ? WHERE folder_id = ?').run(state.last_run_at, state.last_error, folderId);
    }
  }

  /** customer ids of the customer notes among `paths` that still exist (a deleted note waits for a change of its customer) */
  function customersOf(folderId: string, paths: string[]): string[] {
    const ids = new Set<string>();
    for (const p of paths) {
      const rel = p.replace(/\\/g, '/');
      if (!rel.startsWith(`${NOTE_DIR}/`) || !rel.toLowerCase().endsWith('.md') || rel.split('/').pop()!.startsWith('_')) continue;
      let note: Note | undefined;
      try {
        note = deps.notes.read({ folderId, relPath: rel });
      } catch {
        continue;
      }
      if (!note) continue;
      const known = (q.byPath.get(folderId, rel) as { customer_id: string } | undefined)?.customer_id;
      const id = known ?? (typeof note.data.id === 'string' || typeof note.data.id === 'number' ? String(note.data.id) : undefined);
      if (id) ids.add(id);
    }
    return [...ids];
  }

  /**
   * One pass: first-run export if needed, then the change feed to its end, then crm's queue. Concurrent calls share
   * the pass; a call made while it runs makes it go round once more.
   */
  function run(): Promise<RunResult> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      const result: RunResult = { written: 0, seen: 0, imported: [], conflicts: [] };
      do {
        again = false;
        await runInner(result);
      } while (again && !stopped);
      return result;
    })().finally(() => {
      running = undefined;
    });
    return running;
  }

  /** have these customers' notes written at the next pass */
  function queue(customerIds: string[]): void {
    const at = now();
    for (const id of customerIds) q.queue.run(id, at);
  }

  return {
    run,
    queue,

    /**
     * Customer notes changed on disk (brain:changed from the file watcher, or a write by another principal): queue
     * their customers and run, so a giai_doan edit reaches the app within about a second.
     */
    notesChanged(folderId: string, paths: string[]): Promise<RunResult> | undefined {
      if (stopped || folderId !== deps.folderId()?.trim() || !deps.care()) return undefined;
      const ids = customersOf(folderId, paths);
      if (!ids.length) return undefined;
      queue(ids);
      return run();
    },

    conflicts: (): ConflictRow[] => sync.openAll(),
    conflictsOf: (customerId: string): ConflictRow[] => sync.openFor(customerId),

    /**
     * The owner settles a giai_doan conflict. keep 'app': the note gets the app's value. keep 'note': care's stage
     * takes the note's current value. Either way the note is brought in line in the same call.
     */
    async resolveConflict(id: number, keep: 'app' | 'note'): Promise<ConflictRow> {
      const c = sync.get(id);
      if (!c) throw new ConflictResolveError('not_found', 'Không tìm thấy mục khác nhau này.');
      if (c.resolved_at !== null) throw new ConflictResolveError('conflict', 'Mục này đã được xử lý.');
      const care = deps.care();
      if (!care) throw new ConflictResolveError('conflict', 'Module Chăm sóc khách hàng chưa bật.');
      const v = care.get(c.customer_id);
      if (!v) {
        sync.resolve(id, 'auto');
        return sync.get(id)!;
      }
      const note = deps.notes.read({ folderId: c.folder_id, relPath: c.rel_path });
      const noteValue = note?.data[SYNCED_FIELD];
      if (keep === 'note') {
        if (!isStageSlug(noteValue)) throw new ConflictResolveError('bad_request', 'Ghi chú không còn giá trị giai đoạn hợp lệ. Sửa ghi chú hoặc chọn giữ giá trị của app.');
        if (STAGE_SLUG[v.stage] !== noteValue) care.setStage(v.id, stageOfSlug(noteValue), v.revision);
        sync.setBase(c.folder_id, c.rel_path, c.customer_id, noteValue);
      } else {
        // base := what the note says now, so the next pass sees "the app changed" and writes the app's value
        sync.setBase(c.folder_id, c.rel_path, c.customer_id, isStageSlug(noteValue) ? noteValue : null);
      }
      sync.resolve(id, keep);
      deps.attention.resolve(keyConflict(c.customer_id));
      queue([c.customer_id]);
      await run();
      return sync.get(id)!;
    },

    stop(): Promise<unknown> {
      stopped = true;
      return running?.catch(() => undefined) ?? Promise.resolve();
    },

    status(): ExportStatus & { running: boolean; cursor?: number; latest?: number; bootstrapDone?: boolean; lastRunAt?: number | null; exported?: number; conflicts?: number } {
      const folderId = deps.folderId()?.trim();
      if (!folderId) {
        return { state: 'chua-cau-hinh', message: 'Chưa chọn thư mục Second Brain cho ghi chú khách. Vào cài đặt module CRM, điền mã thư mục.', running: false };
      }
      const care = deps.care();
      if (!care) return { state: 'thieu-care', message: 'Module Chăm sóc khách hàng chưa bật nên chưa có khách để xuất.', running: false };
      const s = q.state.get(folderId) as SyncState | undefined;
      const exported = (db.prepare('SELECT COUNT(*) AS n FROM crm_note_index WHERE folder_id = ?').get(folderId) as { n: number }).n;
      const latest = care.latestCursor();
      const base = {
        folderId, running: !!running, cursor: s?.feed_cursor ?? 0, latest, bootstrapDone: s?.bootstrap_done === 1, lastRunAt: s?.last_run_at ?? null, exported,
        conflicts: sync.openAll().length,
      };
      if (s?.last_error) return { ...base, state: 'loi', message: `Lần xuất gần nhất lỗi: ${s.last_error}` };
      if (!s || !s.bootstrap_done) return { ...base, state: 'dang-chay', message: 'Đang tạo ghi chú cho các khách hiện có.' };
      if (s.feed_cursor < latest) return { ...base, state: 'dang-chay', message: 'Đang cập nhật ghi chú theo thay đổi mới.' };
      return { ...base, state: 'san-sang', message: 'Ghi chú khách đã khớp với dữ liệu.' };
    },

    indexRow: (customerId: string) => q.row.get(customerId) as IndexRow | undefined,
  };
}

export type CrmExporter = ReturnType<typeof createExporter>;
