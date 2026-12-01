// First-run wizard routes over HTTP with the real brain, notes and brain-folder admin.
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../core/config.js';
import type { AppDeps } from '../../core/deps.js';
import { createNotes } from '../../shared/notes.js';
import { sampleBrain, testLog } from '../../shared/test-kit.js';
import { errorBody, handleError } from '../errors.js';
import { setupRoutes } from './setup.js';

let app: Hono;
let root: string;
let deps: AppDeps;
const audit: string[] = [];

const call = async (method: string, url: string, body?: unknown) => {
  const res = await app.request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
};

const answers = {
  name: 'Gốm Đỏ Bát Tràng',
  offer: 'Bát đĩa gốm men lam, 150k đến 900k một bộ.',
  customers: 'Chị em 28 đến 45 tuổi ở Hà Nội, mua làm quà và dùng hằng ngày.',
  difference: 'Làm tay tại xưởng, bảo hành vỡ khi giao.',
  voice: 'Xưng "Gốm Đỏ", gọi khách là "anh chị", ngắn gọn, ấm áp.',
  goal: 'Mỗi tháng 300 đơn online.',
};

beforeEach(() => {
  const sb = sampleBrain();
  root = sb.root;
  audit.length = 0;
  const notes = createNotes({ brain: sb.brain, canRead: () => false, canWrite: () => false, log: testLog });
  const config = loadConfig({ rootDir: root, loadDotEnv: false, env: {} });
  deps = {
    config,
    db: sb.db,
    brain: sb.brain,
    notes,
    log: testLog,
    agents: { list: () => [] },
    modules: { list: () => [{ manifest: { id: 'care' }, state: { enabled: true } }, { manifest: { id: 'zalo' }, state: { enabled: false } }], isEnabled: () => false, add: async () => ({}) },
    audit: { log: (e: { action: string }) => void audit.push(e.action) },
  } as unknown as AppDeps;
  app = new Hono();
  app.onError(handleError(testLog));
  app.notFound((c) => c.json(errorBody('not_found', 'x'), 404));
  setupRoutes(app, deps, { doctor: async () => [{ id: 'node', status: 'ok', label: 'Node', message: 'v22' }] });
});

describe('setup wizard routes', () => {
  it('starts with five steps to do and no company', async () => {
    const r = await call('GET', '/api/setup');
    expect(r.status).toBe(200);
    expect(r.json.steps).toEqual(['company', 'genbot', 'team', 'zalo', 'composio']);
    expect(Object.values(r.json.wizard.steps).map((s: any) => s.status)).toEqual(['todo', 'todo', 'todo', 'todo', 'todo']);
    expect(r.json.wizard).toMatchObject({ dismissed: false, company: null });
    expect(r.json.questions).toHaveLength(5);
    expect(r.json).toMatchObject({ enabledModules: ['care'], zaloAvailable: true });
  });

  it('step 1 makes a brain folder with the five answers in notes the team bots read', async () => {
    const r = await call('POST', '/api/setup/company', answers);
    expect(r.status).toBe(201);
    expect(r.json.folder).toMatchObject({ id: 'gom-do-bat-trang', name: 'Gốm Đỏ Bát Tràng', path: './brain/gom-do-bat-trang' });
    const dir = path.join(root, 'brain', 'gom-do-bat-trang');
    expect(fs.readFileSync(path.join(dir, 'cong-ty.md'), 'utf8')).toContain('Mỗi tháng 300 đơn online.');
    expect(fs.readFileSync(path.join(dir, 'giong-noi.md'), 'utf8')).toContain('gọi khách là "anh chị"');
    expect(fs.existsSync(path.join(dir, 'san-pham', 'tong-quan.md'))).toBe(true);
    expect(fs.readFileSync(path.join(root, 'config', 'brain.yaml'), 'utf8')).toContain('gom-do-bat-trang');
    expect(deps.brain.folders().some((f) => f.id === 'gom-do-bat-trang')).toBe(true);
    expect(r.json.setup.wizard.company).toEqual({ folderId: 'gom-do-bat-trang', name: 'Gốm Đỏ Bát Tràng' });
    expect(r.json.setup.wizard.steps.company.status).toBe('done');
    expect(audit).toContain('setup.company');
    // a second company with the same name gets its own folder
    const again = await call('POST', '/api/setup/company', answers);
    expect(again.json.folder.path).toBe('./brain/gom-do-bat-trang-2');
  });

  it('step 1 refuses an empty answer and leaves nothing behind', async () => {
    const r = await call('POST', '/api/setup/company', { ...answers, goal: '  ' });
    expect(r.status).toBe(400);
    expect(fs.existsSync(path.join(root, 'brain', 'gom-do-bat-trang'))).toBe(false);
  });

  it('every step can be skipped and reopened; the wizard can be hidden and shown again', async () => {
    expect((await call('PUT', '/api/setup/steps/zalo', { status: 'skipped' })).json.wizard.steps.zalo.status).toBe('skipped');
    expect((await call('PUT', '/api/setup/steps/zalo', { status: 'todo' })).json.wizard.steps.zalo).toEqual({ status: 'todo', at: null });
    expect((await call('PUT', '/api/setup/steps/nope', { status: 'done' })).status).toBe(400);
    expect((await call('PUT', '/api/setup', { dismissed: true })).json.wizard.dismissed).toBe(true);
    expect((await call('PUT', '/api/setup', { dismissed: false })).json.wizard.dismissed).toBe(false);
  });

  it('step 2 returns the doctor checks', async () => {
    const r = await call('GET', '/api/setup/doctor');
    expect(r.json.checks).toEqual([{ id: 'node', status: 'ok', label: 'Node', message: 'v22' }]);
  });
});
