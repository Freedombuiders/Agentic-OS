import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BrainChanged } from '@aios/shared';
import { createFolder } from './folders.js';
import { reindex, search } from './index.js';
import { writeNote } from './notes.js';
import { getBrainState } from './state.js';
import { makeKit, until, type Kit } from './testkit.js';
import { createBrainWatch, type BrainWatch } from './watch.js';

let kit: Kit;
let w: BrainWatch;
let events: BrainChanged[];
beforeEach(async () => {
  kit = makeKit();
  kit.write('a.md', '# A\n\nban dau');
  await reindex(kit.ctx);
  events = [];
  getBrainState(kit.ctx).events.on('changed', (e: BrainChanged) => events.push(e));
  w = createBrainWatch(kit.ctx, { usePolling: true, debounceMs: 100, maxWaitMs: 500 });
  await w.start();
});
afterEach(async () => {
  await w.stop();
  await kit.cleanup();
});

describe('watch', () => {
  it('sửa file ngoài app thì chỉ mục có nội dung mới và phát sự kiện external', async () => {
    fs.writeFileSync(path.join(kit.dir, 'a.md'), '# A\n\nnoi dung tu obsidian zebra');
    fs.writeFileSync(path.join(kit.dir, 'moi.md'), '# Mới\n\nllama');
    expect(await until(async () => (await search(kit.ctx, 'zebra')).length > 0 && (await search(kit.ctx, 'llama')).length > 0)).toBe(true);
    expect(events.some((e) => e.by === 'external' && e.folderId === 'chinh' && e.paths.includes('a.md'))).toBe(true);
    fs.rmSync(path.join(kit.dir, 'moi.md'));
    expect(await until(async () => (await search(kit.ctx, 'llama')).length === 0)).toBe(true);
  });

  it('bỏ qua file app vừa ghi (không phát sự kiện external) và file ẩn', async () => {
    await writeNote(kit.ctx, 'chinh', 'b.md', '# B\n\nown write', {});
    fs.mkdirSync(path.join(kit.dir, '.obsidian'));
    fs.writeFileSync(path.join(kit.dir, '.obsidian', 'x.md'), 'an');
    fs.writeFileSync(path.join(kit.dir, 'sentinel.md'), '# S\n\nsentinel');
    expect(await until(async () => (await search(kit.ctx, 'sentinel')).length > 0)).toBe(true);
    expect(events.filter((e) => e.by === 'external').flatMap((e) => e.paths)).toEqual(['sentinel.md']);
    expect(events.filter((e) => e.by === 'owner')).toHaveLength(1);
  });

  it('refresh: thư mục mới thêm vào brain.yaml được theo dõi và lập chỉ mục', async () => {
    const other = path.join(path.dirname(kit.dir), 'vault2');
    fs.mkdirSync(other);
    fs.writeFileSync(path.join(other, 'v.md'), '# V\n\nkangaroo');
    createFolder(kit.ctx, { name: 'Vault2', path: other });
    await w.refresh();
    expect(w.watching()).toContain('vault2');
    expect(await search(kit.ctx, 'kangaroo')).toHaveLength(1);
    fs.writeFileSync(path.join(other, 'v.md'), '# V\n\nwombat');
    expect(await until(async () => (await search(kit.ctx, 'wombat')).length > 0)).toBe(true);
  });
});

describe('watch (fs.watch đệ quy, không dò định kỳ)', () => {
  it('bắt file .md sửa ngoài app, thư mục con mới, và không mở fd cho từng file', async () => {
    await w.stop();
    for (let i = 0; i < 200; i++) fs.writeFileSync(path.join(kit.dir, `anh-${i}.png`), 'x');
    const native = createBrainWatch(kit.ctx, { debounceMs: 100, maxWaitMs: 500 });
    await native.start();
    await new Promise((r) => setTimeout(r, 300)); // FSEvents cần một nhịp để bắt đầu nhận sự kiện
    try {
      fs.writeFileSync(path.join(kit.dir, 'a.md'), '# A\n\nnative platypus');
      expect(await until(async () => (await search(kit.ctx, 'platypus')).length > 0)).toBe(true);
      fs.mkdirSync(path.join(kit.dir, 'con'));
      fs.writeFileSync(path.join(kit.dir, 'con', 'c.md'), '# C\n\nnative axolotl');
      expect(await until(async () => (await search(kit.ctx, 'axolotl')).length > 0)).toBe(true);
      if (process.platform === 'darwin') {
        const open = fs.readdirSync('/dev/fd').length;
        expect(open).toBeLessThan(150); // chokidar mở ≥ 200 fd cho 200 ảnh
      }
    } finally {
      await native.stop();
    }
  });
});
