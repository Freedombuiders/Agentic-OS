import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { growthRoutes } from './routes.js';
import { migrateRecord, parseRecordFile, serializeRecord } from './format.js';
import { ConflictError, getStore } from './store.js';

let tmp: string;
let ctx: ServerContext;
const saved = { dir: process.env.AIOS_GROWTH_DIR, vault: process.env.AIOS_GROWTH_VAULT, brain: process.env.AIOS_BRAIN_DIR };

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-growth-'));
  fs.mkdirSync(path.join(tmp, 'vault', '.obsidian'), { recursive: true });
  process.env.AIOS_GROWTH_DIR = path.join(tmp, 'vault', '95 BUSINESS', 'Growth');
  delete process.env.AIOS_GROWTH_VAULT;
  ctx = { db: openDb(':memory:'), dataDir: path.join(tmp, 'data'), log: () => {} };
});
afterEach(() => {
  for (const [k, v] of [['AIOS_GROWTH_DIR', saved.dir], ['AIOS_GROWTH_VAULT', saved.vault], ['AIOS_BRAIN_DIR', saved.brain]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const fixture = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'huntSource.md'), 'utf8');

describe('định dạng tệp', () => {
  it('đọc rồi ghi lại trùng khít tệp do plugin tạo', () => {
    const { kind, record } = parseRecordFile(fixture);
    expect(kind).toBe('huntSource');
    const m = migrateRecord(kind, record);
    expect(m.migrated).toBe(false);
    expect(serializeRecord(kind, m.record)).toBe(fixture);
  });

  it('lược đồ mới hơn → chỉ đọc', () => {
    const { kind, record } = parseRecordFile(fixture);
    expect(migrateRecord(kind, { ...record, schemaVersion: 2 }).readOnly).toBe(true);
  });

  it('bù trường mặc định còn thiếu', () => {
    const { kind, record } = parseRecordFile(fixture);
    const { active: _a, ...rest } = record;
    expect(migrateRecord(kind, rest as typeof record).record.active).toBe(true);
  });
});

describe('kho', () => {
  it('tìm gốc vault theo .obsidian, cấp mã nối tiếp, ghi nhật ký', async () => {
    const app = growthRoutes(ctx);
    const r1 = await app.request('/records/customer', { method: 'POST', body: JSON.stringify({ data: { fullName: 'A', revision: 99 } }) });
    expect(r1.status).toBe(201);
    const c1 = ((await r1.json()) as { record: { id: string; revision: number; fullName: string } }).record;
    expect(c1.id).toBe('10X-CUS-000001');
    expect(c1.revision).toBe(1);
    const c2 = ((await (await app.request('/records/customer', { method: 'POST', body: '{}' })).json()) as { record: { id: string } }).record;
    expect(c2.id).toBe('10X-CUS-000002');
    const demo = ((await (await app.request('/records/customer', { method: 'POST', body: JSON.stringify({ isDemo: true }) })).json()) as { record: { id: string } }).record;
    expect(demo.id).toBe('10X-CUS-D00001');

    const all = (await (await app.request('/all')).json()) as { rootInVault: string; records: { customer: unknown[] } };
    expect(all.rootInVault).toBe('95 BUSINESS/Growth');
    expect(all.records.customer).toHaveLength(3);
    const file = path.join(process.env.AIOS_GROWTH_DIR!, 'Customers', '10X-CUS-000001.md');
    expect(fs.readFileSync(file, 'utf8')).toContain('# Khách hàng: A');
    const audit = (await (await app.request('/audit')).json()) as { events: { recordId: string }[] };
    expect(audit.events.map((e) => e.recordId)).toContain('10X-CUS-000002');
  });

  it('phát hiện sửa chồng theo revision; force thì chép bản cũ vào Backups/conflicts', () => {
    const s = getStore(ctx);
    const rec = s.create('lead', { name: 'L' });
    const saved1 = s.save('lead', { ...rec, name: 'L2' });
    expect(saved1.revision).toBe(2);
    expect(() => s.save('lead', { ...rec, name: 'cũ' })).toThrow(ConflictError);
    const forced = s.save('lead', { ...rec, name: 'ép' }, { force: true });
    expect(forced.name).toBe('ép');
    expect(fs.readdirSync(path.join(s.root, 'Backups', 'conflicts'))).toHaveLength(1);
  });

  it('đọc tệp sửa tay từ Obsidian (mtime đổi) và báo tệp hỏng', () => {
    const s = getStore(ctx);
    const rec = s.create('huntSource', { name: 'X' });
    const file = path.join(s.root, 'Market Research', 'Sources', `${rec.id}.md`);
    const text = fs.readFileSync(file, 'utf8').replace('"name": "X"', '"name": "Y"');
    fs.writeFileSync(file, text);
    fs.utimesSync(file, new Date(), new Date(Date.now() + 5000));
    expect(s.get('huntSource', rec.id)?.name).toBe('Y');
    fs.writeFileSync(path.join(s.root, 'Market Research', 'Sources', 'hong.md'), '```kwho-data\n{hỏng\n```');
    expect(s.all().issues.some((i) => i.kind === 'corrupt')).toBe(true);
  });

  it('xoá mềm, khôi phục, xoá hẳn vào .trash', () => {
    const s = getStore(ctx);
    const rec = s.create('offer', {});
    expect(s.setDeleted('offer', rec.id, true, 'thử').deletedAt).toBeTruthy();
    expect(fs.readFileSync(path.join(s.root, 'Offers', `${rec.id}.md`), 'utf8')).toContain('[!danger] Đã xoá mềm');
    expect(s.setDeleted('offer', rec.id, false).deletedAt).toBeNull();
    s.purge('offer', rec.id);
    expect(fs.existsSync(path.join(tmp, 'vault', '.trash', `${rec.id}.md`))).toBe(true);
    expect(s.get('offer', rec.id)).toBeUndefined();
  });

  it('batch dùng $ref nối bản ghi vừa tạo', async () => {
    const app = growthRoutes(ctx);
    const res = await app.request('/batch', {
      method: 'POST',
      body: JSON.stringify({ ops: [
        { op: 'create', kind: 'customer', ref: 'c', data: { fullName: 'B' } },
        { op: 'create', kind: 'contract', data: { customerId: '$ref:c', signedDesignFee: 5 } },
      ] }),
    });
    const body = (await res.json()) as { results: { record: { id: string; customerId?: string } }[] };
    expect(body.results[1]!.record.customerId).toBe(body.results[0]!.record.id);
  });

  it('sao lưu rồi khôi phục thay thế', () => {
    const s = getStore(ctx);
    s.ensureFolders();
    const a = s.create('customer', { fullName: 'A' });
    const snap = s.snapshot('t');
    s.create('customer', { fullName: 'B' });
    const r = s.restore(snap.records, 'replace');
    expect(r).toEqual({ created: 0, updated: 1, softDeleted: 1 });
    expect(s.get('customer', a.id)?.deletedAt).toBeNull();
  });

  it('tệp đính kèm nằm trong Attachments/<mã> và đọc lại được qua /file', async () => {
    const s = getStore(ctx);
    const p = s.saveAttachment('10X-CUS-000001', 'gia chủ', 'Ảnh Sân Khấu.JPG', new Uint8Array([1, 2, 3]));
    expect(p).toMatch(/^95 BUSINESS\/Growth\/Attachments\/10X-CUS-000001\/gia-chu-\d{8}-anh-san-khau\.jpg$/);
    const app = growthRoutes(ctx);
    const res = await app.request(`/file?path=${encodeURIComponent(p)}`);
    expect(res.status).toBe(200);
    expect((await app.request(`/file?path=${encodeURIComponent('../../etc/passwd')}`)).status).toBe(403);
  });
});
