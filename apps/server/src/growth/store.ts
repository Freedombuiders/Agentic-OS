// Kho bản ghi 10X Growth OS trên đĩa (vault Obsidian). Mọi thao tác dùng fs đồng bộ nên không có ghi chen ngang
// trong cùng tiến trình; ghi chen với plugin Obsidian được bắt bằng revision (giống plugin).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  GROWTH_KINDS,
  GROWTH_REGISTRY,
  GROWTH_SETTINGS_DEFAULT,
  growthId,
  isGrowthKind,
  newGrowthRecord,
  parseGrowthId,
  type GrowthAllResponse,
  type GrowthAuditEvent,
  type GrowthBackupFile,
  type GrowthFields,
  type GrowthKind,
  type GrowthLoadIssue,
  type GrowthRecord,
  type GrowthRecordsByKind,
  type GrowthRestoreResult,
  type GrowthSettings,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { brainDir } from '../products/brain.js';
import { RecordFormatError, auditFileHeader, migrateRecord, normVaultPath, parseRecordFile, serializeRecord } from './format.js';

export const GROWTH_FOLDER_IN_BRAIN = path.join('95 BUSINESS', '10X Tony Business Growth OS');
export const APP_VERSION = 'aios-0.2.0';

/** Thư mục plugin tạo sẵn (ensureFolders). */
const BASE_FOLDERS = [
  'Customers', 'Contracts', 'Surveys', 'Interviews', 'Evidence', 'Ranking', 'Features', 'WHO Hypotheses', 'Campaigns',
  'Leads', 'Consultations', 'Offers', 'Reports', 'Exports', 'Backups',
];

export class GrowthError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 | 500 = 400,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export class ConflictError extends GrowthError {
  constructor(
    public expected: number,
    public found: number,
  ) {
    super(`Bản ghi đã bị sửa ở nơi khác (bản trên đĩa: lần lưu ${found}, bản đang mở: lần lưu ${expected}).`, 409, {
      conflict: true,
      expected,
      found,
    });
  }
}

const expandHome = (p: string) => (p === '~' ? os.homedir() : p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p);
const nowIso = () => new Date().toISOString();
const rid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// ---------- cài đặt (nằm trong data/, không nằm trong vault) ----------

export interface StoredSettings extends GrowthSettings {
  /** Ghi đè thư mục dữ liệu (tuyệt đối). Trống = AIOS_GROWTH_DIR hoặc <brain>/95 BUSINESS/10X Tony Business Growth OS. */
  rootDir: string;
}

function settingsPath(ctx: ServerContext): string {
  return path.join(ctx.dataDir, 'growth', 'settings.json');
}

export function readSettings(ctx: ServerContext): StoredSettings {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsPath(ctx), 'utf8')) as Partial<StoredSettings>;
    return { ...GROWTH_SETTINGS_DEFAULT, rootDir: '', ...raw };
  } catch {
    return { ...GROWTH_SETTINGS_DEFAULT, rootDir: '' };
  }
}

export function writeSettings(ctx: ServerContext, patch: Partial<StoredSettings>): StoredSettings {
  const next = { ...readSettings(ctx), ...patch };
  fs.mkdirSync(path.dirname(settingsPath(ctx)), { recursive: true });
  fs.writeFileSync(settingsPath(ctx), JSON.stringify(next, null, 2));
  return next;
}

export function growthRoot(ctx: ServerContext): string {
  const s = readSettings(ctx).rootDir.trim();
  if (s) return path.resolve(expandHome(s));
  const env = process.env.AIOS_GROWTH_DIR?.trim();
  if (env) return path.resolve(expandHome(env));
  return path.join(brainDir(ctx), GROWTH_FOLDER_IN_BRAIN);
}

/** Gốc vault: AIOS_GROWTH_VAULT, hoặc thư mục cha gần nhất có .obsidian, hoặc thư mục brain. */
export function vaultRootFor(ctx: ServerContext, root: string): string {
  const env = process.env.AIOS_GROWTH_VAULT?.trim();
  if (env) return path.resolve(expandHome(env));
  let dir = root;
  for (;;) {
    if (fs.existsSync(path.join(dir, '.obsidian'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  const brain = brainDir(ctx);
  return root.startsWith(brain + path.sep) ? brain : path.dirname(root);
}

// ---------- kho ----------

interface Cached {
  mtimeMs: number;
  size: number;
  kind: GrowthKind;
  record: GrowthRecord;
  readOnly: boolean;
  issue?: GrowthLoadIssue;
}

interface Loaded {
  byKind: Map<GrowthKind, Map<string, GrowthRecord>>;
  pathById: Map<string, string>;
  readOnlyIds: Set<string>;
  issues: GrowthLoadIssue[];
}

export class GrowthStore {
  private cache = new Map<string, Cached | { mtimeMs: number; size: number; error: GrowthLoadIssue }>();

  constructor(
    readonly root: string,
    readonly vaultRoot: string,
  ) {}

  get rootInVault(): string {
    const rel = path.relative(this.vaultRoot, this.root);
    return rel.startsWith('..') ? '' : normVaultPath(rel.split(path.sep).join('/'));
  }

  folderOf(kind: GrowthKind): string {
    return path.join(this.root, ...GROWTH_REGISTRY[kind].folder.split('/'));
  }

  /** Đường dẫn vault (dùng trong bản ghi) → tuyệt đối, chặn thoát khỏi vault. */
  vaultToAbs(vaultPath: string): string {
    const abs = path.resolve(this.vaultRoot, normVaultPath(vaultPath));
    if (abs !== this.vaultRoot && !abs.startsWith(this.vaultRoot + path.sep)) throw new GrowthError('Đường dẫn nằm ngoài vault.', 403);
    return abs;
  }

  absToVault(abs: string): string {
    return normVaultPath(path.relative(this.vaultRoot, abs).split(path.sep).join('/'));
  }

  ensureFolders(): void {
    fs.mkdirSync(this.root, { recursive: true });
    for (const f of BASE_FOLDERS) fs.mkdirSync(path.join(this.root, f), { recursive: true });
  }

  /** Đọc toàn bộ (tệp không đổi thì lấy từ bộ nhớ đệm theo mtime+size). */
  load(): Loaded {
    const byKind = new Map<GrowthKind, Map<string, GrowthRecord>>(GROWTH_KINDS.map((k) => [k, new Map()]));
    const pathById = new Map<string, string>();
    const readOnlyIds = new Set<string>();
    const issues: GrowthLoadIssue[] = [];
    const seenFolders = new Set<string>();
    const seenFiles = new Set<string>();
    for (const kind of GROWTH_KINDS) {
      const dir = this.folderOf(kind);
      if (seenFolders.has(dir)) continue;
      seenFolders.add(dir);
      let names: string[];
      try {
        names = fs.readdirSync(dir).filter((n) => n.endsWith('.md') && !n.startsWith('.'));
      } catch {
        continue;
      }
      for (const name of names.sort()) {
        const file = path.join(dir, name);
        seenFiles.add(file);
        let st: fs.Stats;
        try {
          st = fs.statSync(file);
          if (!st.isFile()) continue;
        } catch {
          continue;
        }
        let entry = this.cache.get(file);
        if (!entry || entry.mtimeMs !== st.mtimeMs || entry.size !== st.size) {
          entry = this.parseFile(file, st) ?? undefined;
          if (entry) this.cache.set(file, entry);
        }
        if (!entry) continue;
        if ('error' in entry) {
          issues.push(entry.error);
          continue;
        }
        const r = entry.record;
        const prev = pathById.get(r.id);
        if (prev) {
          issues.push({ path: this.absToVault(file), message: `Trùng mã ${r.id} với ${this.absToVault(prev)} — bỏ qua tệp này.`, kind: 'duplicate-id' });
          continue;
        }
        if (entry.issue) issues.push(entry.issue);
        if (entry.readOnly) readOnlyIds.add(r.id);
        byKind.get(entry.kind)!.set(r.id, r);
        pathById.set(r.id, file);
      }
    }
    for (const k of [...this.cache.keys()]) if (!seenFiles.has(k)) this.cache.delete(k);
    return { byKind, pathById, readOnlyIds, issues };
  }

  private parseFile(file: string, st: fs.Stats): Cached | { mtimeMs: number; size: number; error: GrowthLoadIssue } | null {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (e) {
      return { mtimeMs: st.mtimeMs, size: st.size, error: { path: this.absToVault(file), message: String((e as Error).message), kind: 'corrupt' } };
    }
    if (!text.includes('```kwho-data')) return null;
    try {
      const { kind, record } = parseRecordFile(text);
      const m = migrateRecord(kind, record);
      const issue: GrowthLoadIssue | undefined = m.readOnly
        ? { path: this.absToVault(file), message: m.note, kind: 'read-only' }
        : m.migrated
          ? { path: this.absToVault(file), message: m.note, kind: 'migrated' }
          : undefined;
      return { mtimeMs: st.mtimeMs, size: st.size, kind, record: m.record, readOnly: m.readOnly, issue };
    } catch (e) {
      const msg = e instanceof RecordFormatError ? e.message : String((e as Error).message);
      return { mtimeMs: st.mtimeMs, size: st.size, error: { path: this.absToVault(file), message: msg, kind: 'corrupt' } };
    }
  }

  all(): GrowthAllResponse {
    const l = this.load();
    const records = Object.fromEntries(GROWTH_KINDS.map((k) => [k, [...l.byKind.get(k)!.values()]])) as GrowthRecordsByKind;
    return {
      root: this.root,
      vaultRoot: this.vaultRoot,
      rootInVault: this.rootInVault,
      exists: fs.existsSync(this.root),
      records,
      readOnlyIds: [...l.readOnlyIds],
      issues: l.issues,
      loadedAt: nowIso(),
    };
  }

  get(kind: GrowthKind, id: string): GrowthRecord | undefined {
    return this.load().byKind.get(kind)!.get(id);
  }

  private nextId(kind: GrowthKind, demo: boolean, l: Loaded): string {
    const prefix = GROWTH_REGISTRY[kind].prefix;
    let max = 0;
    for (const id of l.pathById.keys()) {
      const p = parseGrowthId(prefix, id);
      if (p && p.demo === demo && p.n > max) max = p.n;
    }
    for (let n = max + 1; n < max + 1000; n++) {
      const id = growthId(prefix, n, demo);
      if (!fs.existsSync(path.join(this.folderOf(kind), `${id}.md`))) return id;
    }
    throw new GrowthError('Không cấp được mã mới — kiểm tra thư mục dữ liệu.', 500);
  }

  private writeAtomic(file: string, content: string | Uint8Array): void {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
    fs.writeFileSync(tmp, content);
    fs.renameSync(tmp, file);
  }

  create(kind: GrowthKind, data: GrowthFields = {}, opts: { isDemo?: boolean; origin?: string; id?: string } = {}): GrowthRecord {
    const l = this.load();
    const demo = !!opts.isDemo;
    const id = opts.id ?? this.nextId(kind, demo, l);
    if (l.pathById.has(id)) throw new GrowthError(`Mã ${id} đã tồn tại.`, 409);
    const file = path.join(this.folderOf(kind), `${id}.md`);
    if (fs.existsSync(file)) throw new GrowthError(`Tệp ${this.absToVault(file)} đã tồn tại — không ghi đè.`, 409);
    // Không cho dữ liệu vào ghi đè trường hệ thống.
    const { id: _i, schemaVersion: _s, createdAt: _c, updatedAt: _u, revision: _r, isDemo: _d, origin: _o, deletedAt: _x, ...clean } = data;
    const rec = newGrowthRecord(kind, id, demo, opts.origin ?? 'user', nowIso(), clean);
    rec.revision = 1;
    this.writeAtomic(file, serializeRecord(kind, rec));
    return rec;
  }

  save(kind: GrowthKind, rec: GrowthRecord, opts: { force?: boolean } = {}): GrowthRecord {
    if (!rec || typeof rec.id !== 'string') throw new GrowthError('Thiếu mã bản ghi.');
    const l = this.load();
    if (l.readOnlyIds.has(rec.id)) throw new GrowthError(`Bản ghi ${rec.id} đang ở chế độ chỉ đọc (lược đồ mới hơn ứng dụng).`, 403);
    const file = l.pathById.get(rec.id) ?? path.join(this.folderOf(kind), `${rec.id}.md`);
    const expected = rec.revision;
    const next = { ...rec, revision: expected + 1, updatedAt: nowIso() } as GrowthRecord;
    if (fs.existsSync(file)) {
      const old = fs.readFileSync(file, 'utf8');
      let found = -1;
      try {
        found = parseRecordFile(old).record.revision;
      } catch {
        found = -1;
      }
      if (found !== expected) {
        if (!opts.force) throw new ConflictError(expected, found);
        const stamp = nowIso().replace(/[:.]/g, '-');
        this.writeAtomic(path.join(this.root, 'Backups', 'conflicts', `${rec.id}-${stamp}.md`), old);
      }
    }
    this.writeAtomic(file, serializeRecord(kind, next));
    return next;
  }

  /** Xoá mềm / khôi phục. */
  setDeleted(kind: GrowthKind, id: string, deleted: boolean, reason = ''): GrowthRecord {
    const cur = this.get(kind, id);
    if (!cur) throw new GrowthError('Không tìm thấy bản ghi.', 404);
    const patch: GrowthFields = deleted ? { deletedAt: nowIso(), ...(reason ? { deletedReason: reason } : {}) } : { deletedAt: null };
    return this.save(kind, { ...cur, ...patch } as GrowthRecord);
  }

  /** Xoá hẳn: chuyển tệp vào .trash của vault (giống thùng rác Obsidian). */
  purge(kind: GrowthKind, id: string): void {
    const l = this.load();
    const file = l.pathById.get(id);
    if (!file || !l.byKind.get(kind)!.has(id)) throw new GrowthError('Không tìm thấy bản ghi.', 404);
    const trash = path.join(this.vaultRoot, '.trash');
    fs.mkdirSync(trash, { recursive: true });
    let dest = path.join(trash, path.basename(file));
    if (fs.existsSync(dest)) dest = path.join(trash, `${id}-${Date.now()}.md`);
    fs.renameSync(file, dest);
  }

  // ---------- nhật ký ----------

  audit(ev: Omit<GrowthAuditEvent, 'id' | 'at'>): void {
    const full: GrowthAuditEvent = { id: rid('audit'), at: nowIso(), ...ev };
    const day = full.at.slice(0, 10);
    const file = path.join(this.root, '_System', 'Audit', `${day}.md`);
    const line = `- ${JSON.stringify(full)}`;
    try {
      if (fs.existsSync(file)) {
        const cur = fs.readFileSync(file, 'utf8');
        fs.writeFileSync(file, `${cur.replace(/\s*$/, '')}\n${line}\n`);
      } else {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `${auditFileHeader(day)}${line}\n`);
      }
    } catch {
      /* nhật ký không được làm hỏng thao tác chính */
    }
  }

  readAudit(days = 14): GrowthAuditEvent[] {
    const dir = path.join(this.root, '_System', 'Audit');
    if (!fs.existsSync(dir)) return [];
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().slice(-days);
    const out: GrowthAuditEvent[] = [];
    for (const f of files) {
      for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
        if (!line.startsWith('- {')) continue;
        try {
          out.push(JSON.parse(line.slice(2)) as GrowthAuditEvent);
        } catch {
          /* bỏ dòng hỏng */
        }
      }
    }
    return out.reverse();
  }

  // ---------- sao lưu ----------

  snapshot(reason: string, filter?: (r: GrowthRecord) => boolean): GrowthBackupFile {
    const l = this.load();
    const records: GrowthBackupFile['records'] = [];
    const counts: GrowthBackupFile['counts'] = {};
    for (const kind of GROWTH_KINDS) {
      for (const r of l.byKind.get(kind)!.values()) {
        if (filter && !filter(r)) continue;
        records.push({ kind, record: r });
        counts[kind] = (counts[kind] ?? 0) + 1;
      }
    }
    return { format: 'kwho-backup', formatVersion: 1, createdAt: nowIso(), reason, pluginVersion: APP_VERSION, counts, records };
  }

  backup(reason: string): string {
    const snap = this.snapshot(reason);
    const stamp = snap.createdAt.replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
    const slug =
      reason
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 40) || 'thu-cong';
    const file = path.join(this.root, 'Backups', `backup-${stamp}-${slug}.json`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(snap, null, 1));
    return this.absToVault(file);
  }

  listBackups(): string[] {
    const dir = path.join(this.root, 'Backups');
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().reverse();
  }

  readBackup(name: string): GrowthBackupFile {
    if (!/^[\w.-]+\.json$/.test(name)) throw new GrowthError('Tên tệp sao lưu không hợp lệ.');
    const file = path.join(this.root, 'Backups', name);
    if (!fs.existsSync(file)) throw new GrowthError('Không tìm thấy bản sao lưu.', 404);
    return parseBackup(fs.readFileSync(file, 'utf8'));
  }

  restore(records: GrowthBackupFile['records'], mode: 'merge' | 'replace', scope: (r: GrowthRecord) => boolean = () => true): GrowthRestoreResult {
    let created = 0;
    let updated = 0;
    let softDeleted = 0;
    const ids = new Set(records.map((x) => x.record.id));
    for (const { kind, record } of records) {
      const r = migrateRecord(kind, record).record;
      const cur = this.get(kind, r.id);
      if (cur) {
        this.save(kind, { ...r, revision: cur.revision }, { force: true });
        updated++;
      } else {
        const file = path.join(this.folderOf(kind), `${r.id}.md`);
        this.writeAtomic(file, serializeRecord(kind, { ...r, revision: Math.max(1, r.revision) }));
        created++;
      }
    }
    if (mode === 'replace') {
      const l = this.load();
      for (const kind of GROWTH_KINDS) {
        if (kind === 'meta') continue;
        for (const r of l.byKind.get(kind)!.values()) {
          if (ids.has(r.id) || r.deletedAt || !scope(r)) continue;
          this.save(kind, { ...r, deletedAt: nowIso(), deletedReason: 'Khôi phục thay thế từ bản sao lưu' } as GrowthRecord);
          softDeleted++;
        }
      }
    }
    return { created, updated, softDeleted };
  }

  // ---------- tệp đính kèm / tệp xuất ----------

  /** Lưu tệp vào <root>/Attachments/<recordId>/<prefix>-<yyyymmdd>-<tên>.<đuôi>; trả đường dẫn vault. */
  saveAttachment(recordId: string, prefix: string, originalName: string, bytes: Uint8Array): string {
    if (!/^[\w-]{1,64}$/.test(recordId)) throw new GrowthError('Mã bản ghi không hợp lệ.');
    const ext = (path.extname(originalName).slice(1) || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'bin';
    const base = slugify(path.basename(originalName, path.extname(originalName))) || 'tep';
    const day = nowIso().slice(0, 10).replace(/-/g, '');
    const pre = slugify(prefix) || 'tep';
    const dir = path.join(this.root, 'Attachments', recordId);
    fs.mkdirSync(dir, { recursive: true });
    let name = `${pre}-${day}-${base}.${ext}`;
    for (let i = 2; fs.existsSync(path.join(dir, name)); i++) name = `${pre}-${day}-${base}-${i}.${ext}`;
    fs.writeFileSync(path.join(dir, name), bytes);
    return this.absToVault(path.join(dir, name));
  }

  /** Ghi tệp xuất/báo cáo dưới <root>/Exports hoặc <root>/Reports. */
  writeOutput(relPath: string, content: Uint8Array | string): string {
    const rel = normVaultPath(relPath);
    if (!/^(Exports|Reports)\//.test(rel) || rel.includes('..')) throw new GrowthError('Chỉ ghi được vào Exports/ hoặc Reports/.', 403);
    const file = path.join(this.root, ...rel.split('/'));
    this.writeAtomic(file, content);
    return this.absToVault(file);
  }
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export function parseBackup(text: string): GrowthBackupFile {
  let n: GrowthBackupFile;
  try {
    n = JSON.parse(text) as GrowthBackupFile;
  } catch {
    throw new GrowthError('Tệp sao lưu không phải JSON hợp lệ.');
  }
  if (n?.format !== 'kwho-backup' || !Array.isArray(n.records)) throw new GrowthError('Tệp không phải bản sao lưu 10X Tony Business Growth OS.');
  for (const x of n.records) if (!isGrowthKind(x?.kind) || typeof x.record?.id !== 'string') throw new GrowthError('Bản sao lưu có bản ghi hỏng.');
  return n;
}

const stores = new Map<string, GrowthStore>();

/** Kho theo cấu hình hiện tại (đổi thư mục trong Cài đặt thì lấy kho mới). */
export function getStore(ctx: ServerContext): GrowthStore {
  const root = growthRoot(ctx);
  let s = stores.get(root);
  if (!s) {
    s = new GrowthStore(root, vaultRootFor(ctx, root));
    stores.set(root, s);
  }
  return s;
}
