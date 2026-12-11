import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { combineMessages, createBrainGit, createCommitQueue } from './git.js';
import { noteHistory, readNote, revertNote, writeNote } from './notes.js';
import { getBrainState } from './state.js';
import { addBot, makeKit, type Kit } from './testkit.js';
import { setAccess } from './access.js';

const hasGit = (() => {
  try {
    execFileSync('git', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });

let kit: Kit;
beforeEach(() => {
  kit = makeKit();
});
afterEach(async () => await kit.cleanup());

describe('combineMessages', () => {
  it('giữ nguyên khi giống nhau, tóm tắt khi khác nhau', () => {
    expect(combineMessages(['a', 'a'], 2)).toBe('a');
    expect(combineMessages(['a', 'b'], 2)).toBe('AIOS ghi 2 ghi chú\n\n- a\n- b');
  });
  it('lỗi spawn/commit nền không làm reject lượt flush sau khi file đã lưu', async () => {
    const logs: string[] = [];
    const queue = createCommitQueue({ git: { ...createBrainGit(), commit: async () => { throw new Error('spawn EBADF'); } }, log: (s) => logs.push(s), windowMs: 60000 });
    queue.add(kit.dir, ['a.md'], 'Lưu hồ sơ', 'owner');
    await expect(queue.flush()).resolves.toBeUndefined();
    expect(logs[0]).toContain('spawn EBADF');
    await queue.stop();
  });
});

describe.skipIf(!hasGit)('git', () => {
  it('thư mục không phải repo: không commit, không lịch sử, không git init', async () => {
    const s = getBrainState(kit.ctx);
    expect(s.git.isRepoSync(kit.dir)).toBe(false);
    await writeNote(kit.ctx, 'chinh', 'a.md', 'v1');
    await s.commits.flush();
    expect(fs.existsSync(path.join(kit.dir, '.git'))).toBe(false);
    expect(noteHistory(kit.ctx, 'chinh', 'a.md')).toEqual([]);
  });

  it('không commit vào repo cha (thư mục con của repo)', async () => {
    const parent = path.dirname(kit.dir);
    git(parent, 'init', '-q');
    expect(getBrainState(kit.ctx).git.isRepoSync(kit.dir)).toBe(false);
    await writeNote(kit.ctx, 'chinh', 'a.md', 'v1');
    await getBrainState(kit.ctx).commits.flush();
    expect(() => git(parent, 'log', '--oneline')).toThrow(); // chưa có commit nào
  });

  it('commit gộp, lịch sử, hoàn tác; chỉ stage file app ghi', async () => {
    git(kit.dir, 'init', '-q');
    kit.write('cu.md', '# cũ\n');
    git(kit.dir, 'add', 'cu.md');
    git(kit.dir, 'commit', '-q', '-m', 'ban dau');
    fs.writeFileSync(path.join(kit.dir, 'chua-stage.md'), 'người dùng đang sửa dở');
    const s = getBrainState(kit.ctx);
    addBot(kit.ctx, 'bot-1');
    await setAccess(kit.ctx, 'bot-1', { read: ['chinh'], write: ['chinh'] });
    expect(s.git.isRepoSync(kit.dir)).toBe(true);

    const a1 = await writeNote(kit.ctx, 'chinh', 'a.md', 'v1', { message: 'Tạo a' });
    await s.commits.flush();
    const a2 = await writeNote(kit.ctx, 'chinh', 'a.md', 'v2', { expectHash: a1.hash, message: 'Sửa a' }, { kind: 'bot', id: 'bot-1' });
    await writeNote(kit.ctx, 'chinh', 'b.md', 'b1'); // cùng cửa sổ: một commit chung
    await s.commits.flush();

    const hist = noteHistory(kit.ctx, 'chinh', 'a.md');
    expect(hist.map((h) => h.message)[0]).toMatch(/^AIOS ghi 2 ghi chú/);
    expect(hist).toHaveLength(2);
    expect(hist[0]!.author).toBe('aios'); // hai người ghi trong một commit
    expect(hist[1]!.author).toBe('owner');
    expect(git(kit.dir, 'status', '--porcelain')).toContain('?? chua-stage.md'); // vẫn chưa stage

    // hoàn tác lần sửa gần nhất: a.md về v1, thành commit mới
    const back = await revertNote(kit.ctx, 'chinh', 'a.md', hist[0]!.hash);
    expect(back.content).toBe('v1');
    expect((await readNote(kit.ctx, 'chinh', 'a.md')).content).toBe('v1');
    await s.commits.flush();
    expect(noteHistory(kit.ctx, 'chinh', 'a.md')).toHaveLength(3);
    expect(noteHistory(kit.ctx, 'chinh', 'a.md')[0]!.message).toMatch(/^Hoàn tác a\.md/);
    // hoàn tác commit tạo file: chưa có bản trước đó => báo lỗi 400
    await expect((async () => await revertNote(kit.ctx, 'chinh', 'a.md', hist[1]!.hash))()).rejects.toThrowError(expect.objectContaining({ status: 400 }));
    await expect((async () => await revertNote(kit.ctx, 'chinh', 'a.md', 'zzzz'))()).rejects.toThrowError(expect.objectContaining({ status: 400 }));
    expect(a2.hash).not.toBe(a1.hash);
  });
});
