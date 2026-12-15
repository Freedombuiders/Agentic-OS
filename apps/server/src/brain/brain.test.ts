import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { canBotRead, canBotWrite, listAccess, setAccess } from './access.js';
import { createFolder, getFolder, listDirs, loadFolders, removeFolder, updateFolder, ensureConfig, configFile } from './folders.js';
import { backlinks, graph, indexPaths, reindex, search, tree } from './index.js';
import { readNote, revertNote, writeNote, hashOf } from './notes.js';
import { addBot, makeKit, type Kit } from './testkit.js';
import { ftsQuery, extractLinks } from './text.js';
import { BrainError } from './errors.js';

let kit: Kit;
beforeEach(() => {
  kit = makeKit();
});
afterEach(() => kit.cleanup());

describe('text', () => {
  it('ftsQuery bọc từng từ trong ngoặc kép, chữ lạ không phá cú pháp', () => {
    const q = ftsQuery('giá" OR NEAR(a b) -x* ; DROP', 'and')!;
    expect(q).not.toMatch(/NEAR\(/);
    expect(q.match(/"/g)!.length % 2).toBe(0);
    expect(ftsQuery('!!! ???', 'or')).toBeNull();
  });
  it('extractLinks: [[a]], [[a|nhãn]], [[a#mục]], ![[nhúng]]', () => {
    expect(extractLinks('x [[Khách Hàng]] y [[bang-gia|Giá]] ![[anh]] [[a/b.md#c]]').sort()).toEqual(['a/b', 'anh', 'bang-gia', 'khách hàng']);
  });
});

describe('chỉ mục và tìm kiếm', () => {
  beforeEach(() => {
    kit.write('dai-ly.md', '# Chính sách đại lý\n\nĐại lý cấp 1 được chiết khấu 30%. Xem [[bang-gia]].\n');
    kit.write('bang-gia.md', '---\nloai: bang-gia\n---\n# Bảng giá\n\nGiá niêm yết, xem [[Chính sách đại lý|chính sách]] và [[khong-co]].\n');
    kit.write('sub/ghi-chu.md', '# Ghi chú\n\nTrỏ tới [[bang-gia]] và [[dai-ly]].\n');
    kit.write('.obsidian/x.md', '# ẩn dai ly\n');
    kit.write('.hidden.md', '# ẩn\n');
    kit.write('node_modules/p.md', '# dai ly\n');
    kit.write('ghi-chu.txt', 'dai ly');
  });

  it('chỉ lập chỉ mục .md, bỏ file/thư mục bắt đầu bằng "." và node_modules', () => {
    expect(reindex(kit.ctx)).toEqual({ indexed: 3, removed: 0 });
    const paths = (kit.ctx.db.prepare('SELECT path FROM brain_docs ORDER BY path').all() as { path: string }[]).map((r) => r.path);
    expect(paths).toEqual(['bang-gia.md', 'dai-ly.md', 'sub/ghi-chu.md']);
    const t = tree(kit.ctx, 'chinh').map((n) => n.name);
    expect(t).toEqual(['sub', 'bang-gia.md', 'dai-ly.md']);
  });

  it('quét tăng dần theo mtime: không đổi thì 0, sửa/xoá thì cập nhật', () => {
    reindex(kit.ctx);
    expect(reindex(kit.ctx)).toEqual({ indexed: 0, removed: 0 });
    const f = path.join(kit.dir, 'dai-ly.md');
    fs.writeFileSync(f, '# Đại lý mới\n\nnội dung khác');
    fs.utimesSync(f, new Date(), new Date(Date.now() + 5000));
    fs.rmSync(path.join(kit.dir, 'sub/ghi-chu.md'));
    expect(reindex(kit.ctx)).toEqual({ indexed: 1, removed: 1 });
    expect(search(kit.ctx, 'khác')[0]?.path).toBe('dai-ly.md');
  });

  it('tìm tiếng Việt có dấu và không dấu, kể cả chữ đ', () => {
    reindex(kit.ctx);
    for (const q of ['đại lý', 'dai ly', 'DAI LY chiet khau', 'chiết khấu']) {
      expect(search(kit.ctx, q).map((h) => h.path), q).toContain('dai-ly.md');
    }
    const hit = search(kit.ctx, 'chiết khấu')[0]!;
    expect(hit).toMatchObject({ folderId: 'chinh', path: 'dai-ly.md', title: 'Chính sách đại lý' });
    expect(hit.snippet).toContain('30%');
    expect(search(kit.ctx, 'gia niem yet', { folders: ['khac'] })).toEqual([]);
  });

  it('câu truy vấn cố phá cú pháp FTS không ném lỗi', () => {
    reindex(kit.ctx);
    expect(() => search(kit.ctx, '"" OR ( NEAR( * ^ - AND')).not.toThrow();
  });

  it('backlinks và đồ thị: giải [[liên kết]] như Obsidian, bỏ liên kết hỏng và tự liên kết', () => {
    reindex(kit.ctx);
    expect(backlinks(kit.ctx, 'chinh', 'bang-gia.md')).toEqual(['dai-ly.md', 'sub/ghi-chu.md']);
    expect(backlinks(kit.ctx, 'chinh', 'dai-ly.md')).toEqual(['sub/ghi-chu.md']);
    const g = graph(kit.ctx, 'chinh');
    expect(g.truncated).toBe(false);
    expect(g.nodes.find((n) => n.path === 'bang-gia.md')).toMatchObject({ loai: 'bang-gia', dir: '' });
    expect(g.nodes.find((n) => n.path === 'sub/ghi-chu.md')?.dir).toBe('sub');
    expect(g.edges).toContainEqual({ from: 'dai-ly.md', to: 'bang-gia.md' });
    expect(g.edges).toContainEqual({ from: 'sub/ghi-chu.md', to: 'dai-ly.md' });
    // [[Chính sách đại lý|chính sách]] không khớp tên file => không có cạnh; [[khong-co]] cũng không
    expect(g.edges.every((e) => e.from !== e.to)).toBe(true);
    expect(g.edges.filter((e) => e.from === 'bang-gia.md')).toEqual([]);
  });

  it('indexPaths: lập chỉ mục riêng file, file mất thì gỡ', () => {
    reindex(kit.ctx);
    kit.write('moi.md', '# Mới\n\nxylophone');
    const folder = getFolder(kit.ctx, 'chinh');
    expect(indexPaths(kit.ctx, folder, ['moi.md', '../ngoai.md', '.obsidian/x.md'])).toEqual({ indexed: 1, removed: 0 });
    expect(search(kit.ctx, 'xylophone')).toHaveLength(1);
    fs.rmSync(path.join(kit.dir, 'moi.md'));
    expect(indexPaths(kit.ctx, folder, ['moi.md'])).toEqual({ indexed: 0, removed: 1 });
    expect(search(kit.ctx, 'xylophone')).toHaveLength(0);
  });
});

describe('ghi chú', () => {
  it('tạo mới, đọc lại, sửa cần expectHash; lệch hash = 409', () => {
    const a = writeNote(kit.ctx, 'chinh', 'moi/a.md', '# A\n\nv1');
    expect(a.hash).toBe(hashOf('# A\n\nv1'));
    expect(readNote(kit.ctx, 'chinh', 'moi/a.md')).toMatchObject({ content: '# A\n\nv1', hash: a.hash });
    expect(search(kit.ctx, 'v1')[0]?.path).toBe('moi/a.md'); // đã lập chỉ mục ngay sau khi ghi
    // sửa không kèm bản đã đọc: 400
    expect(() => writeNote(kit.ctx, 'chinh', 'moi/a.md', 'x')).toThrowError(expect.objectContaining({ status: 400 }));
    const b = writeNote(kit.ctx, 'chinh', 'moi/a.md', '# A\n\nv2', { expectHash: a.hash });
    expect(b.hash).not.toBe(a.hash);
    // bản cũ nay lệch
    expect(() => writeNote(kit.ctx, 'chinh', 'moi/a.md', 'v3', { expectHash: a.hash })).toThrowError(expect.objectContaining({ status: 409 }));
    // file bị sửa ngoài app
    fs.writeFileSync(path.join(kit.dir, 'moi/a.md'), 'ngoài app');
    expect(() => writeNote(kit.ctx, 'chinh', 'moi/a.md', 'v3', { expectHash: b.hash })).toThrowError(expect.objectContaining({ status: 409 }));
    // mtime lệch
    expect(() => writeNote(kit.ctx, 'chinh', 'moi/a.md', 'v3', { expectMtimeMs: 1 })).toThrowError(expect.objectContaining({ status: 409 }));
    // không để lại file tạm
    expect(fs.readdirSync(path.join(kit.dir, 'moi'))).toEqual(['a.md']);
  });

  it('chặn đường dẫn thoát: "..", tuyệt đối, không .md, thư mục ẩn, symlink', () => {
    const bad = ['../x.md', 'a/../../x.md', '/etc/x.md', 'C:/x.md', 'a.txt', '', '.obsidian/x.md', 'a/.git/x.md'];
    for (const p of bad) expect(() => writeNote(kit.ctx, 'chinh', p, 'x'), p).toThrowError(BrainError);
    expect(() => readNote(kit.ctx, 'chinh', '../x.md')).toThrowError(BrainError);
    expect(fs.existsSync(path.join(kit.dir, '..', 'x.md'))).toBe(false);
    const outside = fs.mkdtempSync(path.join(kit.dir, '..', 'out-'));
    fs.symlinkSync(outside, path.join(kit.dir, 'lk'));
    expect(() => writeNote(kit.ctx, 'chinh', 'lk/x.md', 'x')).toThrowError(BrainError);
    expect(fs.readdirSync(outside)).toEqual([]);
    expect(() => writeNote(kit.ctx, 'khong-co', 'a.md', 'x')).toThrowError(expect.objectContaining({ status: 404 }));
  });

  it('quyền bot: mặc định đọc hết, không ghi; có dòng thì theo dòng; cong-thuc/ luôn chỉ đọc', () => {
    addBot(kit.ctx, 'b1', 'Bot 1');
    addBot(kit.ctx, 'b2', 'Bot 2');
    const me = { kind: 'bot', id: 'b1' } as const;
    writeNote(kit.ctx, 'chinh', 'cong-thuc/gia.md', 'công thức');
    expect(readNote(kit.ctx, 'chinh', 'cong-thuc/gia.md', me).content).toBe('công thức');
    expect(() => writeNote(kit.ctx, 'chinh', 'a.md', 'x', {}, me)).toThrowError(expect.objectContaining({ status: 403 }));
    expect(listAccess(kit.ctx).find((a) => a.botId === 'b1')).toMatchObject({ isDefault: true, read: ['chinh'], write: [] });

    setAccess(kit.ctx, 'b1', { read: ['chinh'], write: ['chinh'] });
    expect(canBotWrite(kit.ctx, 'b1', 'chinh', 'a.md')).toBe(true);
    expect(writeNote(kit.ctx, 'chinh', 'bot/a.md', 'bot ghi', {}, me).path).toBe('bot/a.md');
    // cong-thuc/ luôn chỉ đọc với bot, dù được ghi thư mục
    expect(() => writeNote(kit.ctx, 'chinh', 'cong-thuc/gia.md', 'sửa', { overwrite: true }, me)).toThrowError(expect.objectContaining({ status: 403 }));
    expect(() => writeNote(kit.ctx, 'chinh', 'Cong-Thuc/moi.md', 'x', {}, me)).toThrowError(expect.objectContaining({ status: 403 }));
    expect(readNote(kit.ctx, 'chinh', 'cong-thuc/gia.md').content).toBe('công thức');

    // bot không có quyền đọc thư mục
    setAccess(kit.ctx, 'b2', { read: [], write: [] });
    expect(canBotRead(kit.ctx, 'b2', 'chinh')).toBe(false);
    expect(() => readNote(kit.ctx, 'chinh', 'bot/a.md', { kind: 'bot', id: 'b2' })).toThrowError(expect.objectContaining({ status: 403 }));
    expect(listAccess(kit.ctx).find((a) => a.botId === 'b2')).toMatchObject({ isDefault: false, read: [], write: [] });

    // trả về mặc định
    expect(setAccess(kit.ctx, 'b2', { read: null, write: [] }).isDefault).toBe(true);
    expect(() => setAccess(kit.ctx, 'b2', { read: ['khong-co'], write: [] })).toThrowError(expect.objectContaining({ status: 404 }));
    expect(() => setAccess(kit.ctx, 'nobody', { read: null, write: [] })).toThrowError(expect.objectContaining({ status: 404 }));
  });

  it('revertNote báo lỗi rõ khi thư mục không phải repo git', () => {
    const a = writeNote(kit.ctx, 'chinh', 'a.md', 'v1');
    expect(() => revertNote(kit.ctx, 'chinh', 'a.md', 'abcdef1')).toThrowError(expect.objectContaining({ status: 400 }));
    expect(a.path).toBe('a.md');
  });
});

describe('thư mục (brain.yaml)', () => {
  it('chưa có file: tạo với thư mục mặc định "chinh", không tạo thư mục trên đĩa', () => {
    const k = makeKit();
    try {
      fs.rmSync(configFile(k.ctx));
      expect(loadFolders(k.ctx)).toHaveLength(1);
      ensureConfig(k.ctx);
      const f = loadFolders(k.ctx);
      expect(f).toHaveLength(1);
      expect(f[0]).toMatchObject({ id: 'chinh', name: 'Brain OS · Não công ty', absPath: path.join(k.dataDir, 'brain-os') });
      expect(fs.existsSync(configFile(k.ctx))).toBe(true);
      expect(fs.existsSync(f[0]!.absPath)).toBe(false);
    } finally {
      k.cleanup();
    }
  });

  it('thêm, sửa, gỡ; chặn trùng id và đường dẫn; gỡ không xoá file', () => {
    kit.write('a.md', '# A\n');
    reindex(kit.ctx);
    const other = path.join(path.dirname(kit.dir), 'vault');
    fs.mkdirSync(other);
    fs.writeFileSync(path.join(other, 'v.md'), '# V\n\nobsidian');
    const f = createFolder(kit.ctx, { name: 'Vault Của Tôi', path: other });
    expect(f.id).toBe('vault-cua-toi');
    expect(loadFolders(kit.ctx).map((x) => x.id)).toEqual(['chinh', 'vault-cua-toi']);
    expect(() => createFolder(kit.ctx, { name: 'x', path: other })).toThrowError(expect.objectContaining({ status: 409 }));
    expect(() => createFolder(kit.ctx, { id: 'chinh', name: 'x', path: path.join(other, 'khac') })).toThrowError(expect.objectContaining({ status: 409 }));
    expect(() => updateFolder(kit.ctx, 'vault-cua-toi', { path: kit.dir })).toThrowError(expect.objectContaining({ status: 409 }));
    const u = updateFolder(kit.ctx, 'vault-cua-toi', { name: 'Vault', description: 'mô tả' });
    expect(u).toMatchObject({ name: 'Vault', description: 'mô tả', path: other });
    reindex(kit.ctx);
    expect(search(kit.ctx, 'obsidian')).toHaveLength(1);
    removeFolder(kit.ctx, 'vault-cua-toi');
    expect(search(kit.ctx, 'obsidian')).toHaveLength(0);
    expect(fs.existsSync(path.join(other, 'v.md'))).toBe(true);
    expect(() => removeFolder(kit.ctx, 'vault-cua-toi')).toThrowError(expect.objectContaining({ status: 404 }));
    // file yaml còn đọc được
    expect(loadFolders(kit.ctx).map((x) => x.id)).toEqual(['chinh']);
  });

  it('đường dẫn có ~ và tương đối được mở đúng', () => {
    const f = createFolder(kit.ctx, { name: 'Nhà', path: '~/aios-khong-co-that' });
    expect(path.isAbsolute(f.absPath)).toBe(true);
    expect(f.absPath.endsWith('aios-khong-co-that')).toBe(true);
    expect(f.absPath.startsWith('~')).toBe(false);
    const rel = createFolder(kit.ctx, { name: 'Tương đối', path: 'data/khong-co-that' });
    expect(path.isAbsolute(rel.absPath)).toBe(true);
  });

  it('listDirs chỉ liệt kê thư mục, đánh dấu vault, chặn ra ngoài home', () => {
    const home = path.dirname(kit.dir);
    fs.mkdirSync(path.join(home, 'v', '.obsidian'), { recursive: true });
    fs.mkdirSync(path.join(home, '.an'));
    fs.writeFileSync(path.join(home, 'file.md'), 'x');
    const l = listDirs(home, { home });
    expect(l.parent).toBeNull();
    expect(l.dirs.map((d) => d.name)).toEqual(['data', 'kho', 'v']);
    expect(l.dirs.find((d) => d.name === 'v')?.isVault).toBe(true);
    expect(() => listDirs('/', { home })).toThrowError(expect.objectContaining({ status: 403 }));
    expect(() => listDirs('tuong-doi', { home })).toThrowError(BrainError);
  });
});

describe('liên kết markdown', () => {
  it('extractLinks: tương đối, ../, mã hoá, #mục, <ngoặc>, bỏ code/ngoài/ảnh/nhúng', () => {
    const t = [
      '[a](b.md) [b](../x/Y.md#mục) [c](My%20Note.md) [d](<Có cách.md>) [e](sub/z.md "tiêu đề")',
      '[ext](https://a.com/x.md) [p](//a.com/x.md) [m](mailto:a@b.md) [anchor](#h) ![img](pic.md)',
      '[ngoài](../../../x.md) [txt](a.txt) `[in](code.md)`',
      '```',
      '[fence](fence.md)',
      '```',
      '![[x.png]] ![[../V/y.jpg|300]] [[wiki]]',
    ].join('\n');
    expect(extractLinks(t, 'dir/sub/n.md').sort()).toEqual(['dir/sub/b', 'dir/sub/my note', 'dir/sub/sub/z', 'dir/sub/có cách', 'dir/x/y', 'wiki'].sort());
    expect(extractLinks('[a](b.md)', 'n.md')).toEqual(['b']);
    expect(extractLinks('[a](../b.md)', 'n.md')).toEqual([]);
  });

  it('đồ thị có cạnh từ liên kết markdown', () => {
    const kit = makeKit();
    try {
      kit.write('a/n.md', '# N\n[s](../b/m.md#h) [t](t%20u.md)');
      kit.write('b/m.md', '# M');
      kit.write('a/t u.md', '# TU');
      kit.write('orphan.md', '# O');
      reindex(kit.ctx);
      const g = graph(kit.ctx, 'chinh');
      expect(g.edges.map((e) => `${e.from}>${e.to}`).sort()).toEqual(['a/n.md>a/t u.md', 'a/n.md>b/m.md']);
      expect(g.truncated).toBe(false);
    } finally {
      kit.cleanup();
    }
  });
});
