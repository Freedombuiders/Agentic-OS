// GET /api/brain/graph, /usage, /note-info and POST /api/brain/revert with the real brain, notes and git.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../../core/config.js';
import type { AppDeps } from '../../core/deps.js';
import type { AgentConfig } from '../../core/types.js';
import { createBrainGit, createCommitQueue } from '../../shared/brain-git.js';
import { matchAnyGlob } from '../../shared/glob.js';
import { createNotes, type Notes } from '../../shared/notes.js';
import { sampleBrain, testLog, writeFile } from '../../shared/test-kit.js';
import { errorBody, handleError } from '../errors.js';
import { brainRoutes } from './brain.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

let app: Hono;
let sb: ReturnType<typeof sampleBrain>;
let dir: string;
let notes: Notes;

const call = async (method: string, url: string, body?: unknown) => {
  const res = await app.request(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as any };
};

const bot = (id: string, name: string, brain: AgentConfig['access']['brain']) => ({ id, name, enabled: true, access: { brain } }) as unknown as AgentConfig;
const AGENTS = [
  bot('bot-cskh', 'Bot CSKH', { 'cong-ty-b': { read: ['san-pham/**', 'chinh-sach/**'], write: [] } }),
  bot('bot-tro-ly', 'Bot Trợ lý', { 'cong-ty-b': { read: ['**'], write: ['nho/**', 'san-pham/**'] } }),
  bot('bot-khac', 'Bot khác', { 'ca-nhan': { read: ['**'], write: [] } }),
];
const grant = (kind: 'read' | 'write') => (agentId: string, folderId: string, rel: string) =>
  matchAnyGlob(AGENTS.find((a) => a.id === agentId)?.access.brain[folderId]?.[kind] ?? [], rel);

beforeEach(async () => {
  sb = sampleBrain();
  dir = path.join(sb.root, 'brain', 'cong-ty-b');
  // a small linked brain: 6 notes in cong-ty-b (3 from the sample + 3 here)
  writeFile(path.join(dir, 'san-pham', 'tra-sen.md'), '---\nloai: san-pham\n---\n# Trà sen Tây Hồ\nXem [[chinh-sach-dai-ly]], [[giao-hang]] và [[khong-ton-tai]]. Lại [[chinh-sach-dai-ly|đại lý]].\n');
  writeFile(path.join(dir, 'chinh-sach', 'giao-hang.md'), '# Giao hàng\nGiá ở [[san-pham/tra-sen]]. Tự nối [[giao-hang]].\n');
  writeFile(path.join(dir, 'nho', 'MEMORY.md'), '# Trí nhớ\n[[danh-muc-tra-sen]] [[tra-sen]]\n');
  await sb.brain.reindex();
  git(dir, 'init', '-q');
  git(dir, 'config', 'user.name', 'Chủ shop');
  git(dir, 'config', 'user.email', 'chu@example.test');
  git(dir, 'config', 'commit.gpgsign', 'false');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'khởi tạo');
  const brainGit = createBrainGit();
  notes = createNotes({
    brain: sb.brain, log: testLog, git: brainGit, commits: createCommitQueue({ git: brainGit, log: testLog, windowMs: 60_000 }),
    canRead: grant('read'), canWrite: grant('write'),
  });
  const config = loadConfig({ rootDir: sb.root, loadDotEnv: false, env: {} });
  const deps = {
    config, db: sb.db, brain: sb.brain, notes,
    agents: { list: () => AGENTS },
    access: { canReadPath: grant('read'), canWritePath: grant('write') },
    audit: { log: () => undefined },
  } as unknown as AppDeps;
  app = new Hono();
  app.onError(handleError(testLog));
  app.notFound((c) => c.json(errorBody('not_found', 'x'), 404));
  brainRoutes(app, deps);
});

describe('GET /api/brain/graph', () => {
  it('returns every note of the folder and only the links that resolve to another note', async () => {
    const r = await call('GET', '/api/brain/graph?folder=cong-ty-b');
    expect(r.status).toBe(200);
    expect(r.json.nodes).toHaveLength(6);
    expect(r.json.truncated).toBe(false);
    expect(r.json.nodes.find((n: any) => n.path === 'san-pham/tra-sen.md')).toEqual({ path: 'san-pham/tra-sen.md', title: 'Trà sen Tây Hồ', dir: 'san-pham', loai: 'san-pham' });
    expect(r.json.nodes.find((n: any) => n.path === 'danh-muc-tra-sen.md')).toMatchObject({ dir: '', loai: null });
    // the missing note, the self-link and the repeated link are dropped; basenames and dir/name resolve
    expect(r.json.edges).toEqual([
      { from: 'chinh-sach/giao-hang.md', to: 'san-pham/tra-sen.md' },
      { from: 'nho/MEMORY.md', to: 'danh-muc-tra-sen.md' },
      { from: 'nho/MEMORY.md', to: 'san-pham/tra-sen.md' },
      { from: 'san-pham/tra-sen.md', to: 'chinh-sach-dai-ly.md' },
      { from: 'san-pham/tra-sen.md', to: 'chinh-sach/giao-hang.md' },
    ]);
  });

  it('needs a known folder', async () => {
    expect((await call('GET', '/api/brain/graph')).status).toBe(400);
    expect((await call('GET', '/api/brain/graph?folder=khong-co')).status).toBe(404);
  });
});

describe('GET /api/brain/usage', () => {
  it('sums hits and misses per note for the day', async () => {
    sb.brain.usage.recordHits('bot-cskh', [{ folderId: 'cong-ty-b', path: 'san-pham/tra-sen.md' }]);
    sb.brain.usage.flush();
    sb.brain.reportMiss('cong-ty-b', 'chinh-sach/giao-hang.md', 'bot-cskh', 'Giao Đà Nẵng mấy ngày?');
    const r = await call('GET', '/api/brain/usage?folder=cong-ty-b');
    expect(r.status).toBe(200);
    expect(r.json.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.json.items.map((i: any) => [i.path, i.hits, i.misses])).toEqual([['san-pham/tra-sen.md', 1, 0], ['chinh-sach/giao-hang.md', 0, 1]]);
    expect((await call('GET', '/api/brain/usage?day=2000-01-01')).json.items).toEqual([]);
    expect((await call('GET', '/api/brain/usage?day=hom-nay')).status).toBe(400);
    expect(() => sb.brain.reportMiss('khong-co', null, 'a', 'q')).toThrow();
  });
});

describe('GET /api/brain/note-info', () => {
  it('lists the bots that read or write the note, its backlinks and open questions', async () => {
    sb.brain.usage.recordHits('bot-cskh', [{ folderId: 'cong-ty-b', path: 'san-pham/tra-sen.md' }]);
    sb.brain.usage.recordHits('bot-cskh', [{ folderId: 'cong-ty-b', path: 'san-pham/tra-sen.md' }]);
    sb.brain.usage.flush();
    sb.brain.reportMiss('cong-ty-b', 'san-pham/tra-sen.md', 'bot-cskh', 'Có hộp 50 g không?');
    const r = await call('GET', '/api/brain/note-info?folder=cong-ty-b&path=san-pham/tra-sen.md');
    expect(r.status).toBe(200);
    expect(r.json.bots).toEqual([
      { id: 'bot-cskh', name: 'Bot CSKH', enabled: true, read: true, write: false, hitsToday: 2, missesToday: 1 },
      { id: 'bot-tro-ly', name: 'Bot Trợ lý', enabled: true, read: true, write: true, hitsToday: 0, missesToday: 0 },
    ]);
    expect(r.json.backlinks).toEqual(['chinh-sach/giao-hang.md', 'nho/MEMORY.md']);
    expect(r.json.history.map((h: any) => h.message)).toEqual(['khởi tạo']);
    expect(r.json.questions).toMatchObject([{ question: 'Có hộp 50 g không?', count: 1 }]);
    expect((await call('GET', '/api/brain/note-info?folder=cong-ty-b')).status).toBe(400);
  });
});

describe('POST /api/brain/revert', () => {
  it('undoing a change from the history puts the content back as it was', async () => {
    const file = path.join(dir, 'san-pham', 'tra-sen.md');
    const before = fs.readFileSync(file, 'utf8');
    const got = await call('GET', '/api/brain/file?folder=cong-ty-b&path=san-pham/tra-sen.md');
    const saved = await call('PUT', '/api/brain/file', { folder: 'cong-ty-b', path: 'san-pham/tra-sen.md', content: '# Trà sen\nGiá mới 200 nghìn\n', expectMtimeMs: got.json.mtimeMs });
    expect(saved.status).toBe(200);
    await notes.flush();
    const info = await call('GET', '/api/brain/note-info?folder=cong-ty-b&path=san-pham/tra-sen.md');
    const change = info.json.history[0];
    expect(change.message).toBe('Sửa san-pham/tra-sen.md trên web');

    const r = await call('POST', '/api/brain/revert', { folder: 'cong-ty-b', path: 'san-pham/tra-sen.md', hash: change.hash });
    expect(r.status).toBe(200);
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
    // the undo is itself a change in the history, and the index follows the file
    await notes.flush();
    expect(git(dir, 'log', '-1', '--format=%s')).toMatch(/^Hoàn tác san-pham\/tra-sen\.md/);
    expect((await call('GET', '/api/brain/graph?folder=cong-ty-b')).json.edges).toContainEqual({ from: 'san-pham/tra-sen.md', to: 'chinh-sach-dai-ly.md' });
  });

  it('refuses a bad hash, and a note that did not exist before the commit', async () => {
    expect((await call('POST', '/api/brain/revert', { folder: 'cong-ty-b', path: 'san-pham/tra-sen.md', hash: 'xyz' })).status).toBe(400);
    const first = git(dir, 'rev-parse', 'HEAD');
    expect((await call('POST', '/api/brain/revert', { folder: 'cong-ty-b', path: 'san-pham/tra-sen.md', hash: first })).status).toBe(400);
  });
});
