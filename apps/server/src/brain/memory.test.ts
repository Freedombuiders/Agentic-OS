import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BRAIN_PATHS, MEMORY_DIR, MEMORY_INDEX } from '@aios/shared';
import { handleMessage } from '../mcp/protocol.js';
import { setSetting } from '../mcp/settings.js';
import { setAccess } from './access.js';
import { brainBlockForBot } from './context.js';
import { forget, indexText, overview, remember, searchMemory, setLearning, slugOf, undo, update, INDEX_CAP } from './memory.js';
import { memoryRoutes } from './memory-routes.js';
import { reindex } from './index.js';
import { getBrainState } from './state.js';
import { addBot, makeKit, type Kit } from './testkit.js';

let kit: Kit;
beforeEach(() => {
  kit = makeKit();
  setSetting(kit.ctx, 'learn.folder', 'chinh');
});
afterEach(async () => await kit.cleanup());

const file = (rel: string) => path.join(kit.dir, ...rel.split('/'));
const read = (rel: string) => fs.readFileSync(file(rel), 'utf8');
const add = async (text: string, title?: string, by = 'owner', type: 'doanh-nghiep' | 've-ban' = 'doanh-nghiep') => await remember(kit.ctx, { type, text, title }, by);

async function call(name: string, args: Record<string, unknown>) {
  const r = (await handleMessage(kit.ctx, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })) as { result: { content: { text: string }[]; isError: boolean; structuredContent?: Record<string, unknown> } };
  return r.result;
}

describe('bộ nhớ', () => {
  it('nhớ: file + frontmatter + mục lục + sự kiện', async () => {
    const r = await add('Shop nghỉ Chủ nhật', 'Nghỉ Chủ nhật');
    expect(r.message).toBe('Đã nhớ: Nghỉ Chủ nhật');
    const p = `${MEMORY_DIR}/doanh-nghiep/nghi-chu-nhat.md`;
    expect(r.item?.path).toBe(p);
    const t = read(p);
    expect(t).toMatch(/loai: bo-nho/);
    expect(t).toMatch(/kieu: doanh-nghiep/);
    expect(t).toMatch(/nguon: owner/);
    expect(t).toContain('Shop nghỉ Chủ nhật');
    expect(read(MEMORY_INDEX)).toContain('- [Nghỉ Chủ nhật](doanh-nghiep/nghi-chu-nhat.md): Shop nghỉ Chủ nhật');
    expect(r.event?.action).toBe('add');
    expect(r.event?.canUndo).toBe(true);
    expect((await overview(kit.ctx)).items).toHaveLength(1);
  });

  it('trùng nội dung: Đã có sẵn; cùng slug: cập nhật với before_text', async () => {
    await add('Shop nghỉ Chủ nhật', 'Lịch');
    expect((await add('shop NGHI chu nhat', 'Khác')).message).toMatch(/^Đã có sẵn/);
    const r = await add('Shop nghỉ Chủ nhật và lễ', 'Lịch');
    expect(r.message).toBe('Đã sửa: Lịch');
    const row = (await kit.ctx.db.prepare("SELECT before_text, after_text FROM memory_events WHERE action = 'update'").get()) as { before_text: string; after_text: string };
    expect(row.before_text).toContain('Shop nghỉ Chủ nhật\n');
    expect(row.after_text).toContain('và lễ');
    expect((await overview(kit.ctx)).items).toHaveLength(1);
  });

  it('từ chối chữ giống khoá', async () => {
    const r = await add('API key sk-abcdefghijklmnopqrstuvwxyz123456');
    expect(r.item).toBeNull();
    expect(r.message).toMatch(/khoá|mật khẩu/);
    expect((await overview(kit.ctx)).items).toHaveLength(0);
  });

  it('tắt học: từ chối bot, không từ chối chủ', async () => {
    await setLearning(kit.ctx, false);
    expect((await add('Giá 100k', 'Giá', 'bot:Mai')).item).toBeNull();
    expect((await add('Giá 100k', 'Giá', 'owner')).item).not.toBeNull();
    expect((await overview(kit.ctx)).learning).toBe(false);
  });

  it('quên: xoá file, dấu vân tay chặn nhớ lại (khác dấu, hoa thường)', async () => {
    const r = await add('Không bán hàng giảm giá', 'Không giảm giá');
    const f = await forget(kit.ctx, r.item!.path, 'owner');
    expect(f.message).toBe('Đã quên: Không giảm giá');
    expect(fs.existsSync(file(r.item!.path))).toBe(false);
    expect(read(MEMORY_INDEX)).not.toContain('Không giảm giá');
    expect((await add('KHONG ban hang giam gia')).item).toBeNull();
    expect((await add('Không bán hàng giảm giá', 'Tên khác')).message).toMatch(/quên/);
    const fp = (await kit.ctx.db.prepare('SELECT fingerprint FROM memory_forgotten').all()) as { fingerprint: string }[];
    expect(fp).toHaveLength(1);
    expect(JSON.stringify(fp)).not.toContain('giảm giá');
  });

  it('hoàn tác thêm: file mất; hoàn tác sửa: chữ cũ về; hoàn tác quên: nhớ lại được', async () => {
    const a = await add('Ý một', 'Mục');
    expect((await undo(kit.ctx, a.event!.id, 'owner')).message).toMatch(/Đã hoàn tác/);
    expect(fs.existsSync(file(a.item!.path))).toBe(false);
    await expect((async () => await undo(kit.ctx, a.event!.id, 'owner'))()).rejects.toThrow(/Không hoàn tác/);

    await add('Ý một', 'Mục');
    const u = await update(kit.ctx, { path: `${MEMORY_DIR}/doanh-nghiep/muc.md`, text: 'Ý hai' }, 'owner');
    expect(read(`${MEMORY_DIR}/doanh-nghiep/muc.md`)).toContain('Ý hai');
    await undo(kit.ctx, u.event!.id, 'owner');
    expect(read(`${MEMORY_DIR}/doanh-nghiep/muc.md`)).toContain('Ý một');
    expect(read(MEMORY_INDEX)).toContain('Ý một');

    const f = await forget(kit.ctx, `${MEMORY_DIR}/doanh-nghiep/muc.md`, 'owner');
    await undo(kit.ctx, f.event!.id, 'owner');
    expect(fs.existsSync(file(`${MEMORY_DIR}/doanh-nghiep/muc.md`))).toBe(true);
    expect((await add('Ý một', 'Mục khác')).message).toMatch(/Đã có sẵn/);
  });

  it('canUndo false khi có thay đổi sau', async () => {
    const a = await add('Ý một', 'Mục');
    const u = await update(kit.ctx, { path: a.item!.path, text: 'Ý hai' }, 'owner');
    const ev = (await overview(kit.ctx)).events;
    expect(ev.find((e) => e.id === a.event!.id)!.canUndo).toBe(false);
    expect(ev.find((e) => e.id === u.event!.id)!.canUndo).toBe(true);
    await expect((async () => await undo(kit.ctx, a.event!.id, 'owner'))()).rejects.toThrow();
  });

  it('mục lục rút gọn khi quá 6000 ký tự nhưng vẫn liệt kê đủ', async () => {
    for (let i = 0; i < 40; i++) await add(`Nội dung ký ức số ${i} ${'chữ '.repeat(60)}`, `Ký ức ${String(i).padStart(2, '0')}`);
    const idx = await indexText(kit.ctx);
    expect(idx.length).toBeLessThanOrEqual(INDEX_CAP);
    for (let i = 0; i < 40; i++) expect(idx).toContain(`Ký ức ${String(i).padStart(2, '0')}`);
    expect(idx).not.toContain('còn ');
    expect(read(MEMORY_INDEX)).toBe(idx);
  });

  it('quá nhiều ký ức: bỏ dòng cuối cùng nhưng ghi còn N', async () => {
    for (let i = 0; i < 160; i++) await add(`ý ${i}`, `Một tiêu đề khá dài cho ký ức ${String(i).padStart(3, '0')} để chiếm chỗ`);
    const idx = await indexText(kit.ctx);
    expect(idx.length).toBeLessThanOrEqual(INDEX_CAP);
    expect(idx).toMatch(/còn \d+ ký ức nữa, gọi bo_nho với q/);
    expect((await overview(kit.ctx)).items).toHaveLength(160);
  }, 90_000); // 160 lần ghi file + CSDL: chậm khi chạy cả bộ test song song

  it('đường dẫn ngoài thư mục bộ nhớ hoặc MEMORY.md bị từ chối', async () => {
    await add('Ý một', 'Mục');
    for (const p of ['../x.md', `${MEMORY_DIR}/../x.md`, `${BRAIN_PATHS.formulas}/x.md`, 'cong-thuc/x.md', MEMORY_INDEX, `${MEMORY_DIR}/lung-tung/x.md`, '/etc/passwd', `${MEMORY_DIR}/doanh-nghiep/a/b.md`]) {
      await expect((async () => await forget(kit.ctx, p, 'owner'))()).rejects.toThrow(/không hợp lệ/);
      await expect((async () => await update(kit.ctx, { path: p, text: 'abc' }, 'owner'))()).rejects.toThrow(/không hợp lệ/);
    }
  });

  it('thư mục chính thiếu: overview báo lỗi, không ném', async () => {
    setSetting(kit.ctx, 'learn.folder', 'khong-co');
    const o = await overview(kit.ctx);
    expect(o.error).toMatch(/Chưa có thư mục Kho chính/);
    expect((await add('abc xyz')).item).toBeNull();
  });

  it('slug bỏ dấu, tối đa 60', () => {
    expect(slugOf('Đặt hàng Đà Nẵng!', 'x')).toBe('dat-hang-da-nang');
    expect(slugOf(undefined, 'Một hai ba bốn năm sáu bảy tám')).toBe('mot-hai-ba-bon-nam-sau');
    expect(slugOf('a'.repeat(100), 'x').length).toBe(60);
  });

  it('tìm ký ức', async () => {
    await add('Giờ mở cửa 8h sáng', 'Giờ mở cửa');
    await add('Khách thích giao nhanh', 'Giao hàng');
    expect((await searchMemory(kit.ctx, 'MO CUA')).map((i) => i.title)).toEqual(['Giờ mở cửa']);
  });
});

describe('MCP', () => {
  it('tools/list có 6 công cụ', async () => {
    const r = (await handleMessage(kit.ctx, { jsonrpc: '2.0', id: 1, method: 'tools/list' })) as { result: { tools: { name: string }[] } };
    const names = r.result.tools.map((t) => t.name);
    for (const n of ['bo_nho', 'nho', 'quen', 'kien_thuc_tim', 'kien_thuc_doc', 'kien_thuc_ghi']) expect(names).toContain(n);
  });

  it('nho / bo_nho / quen', async () => {
    const n = await call('nho', { kieu: 'doanh-nghiep', noi_dung: 'Shop nghỉ Chủ nhật', tieu_de: 'Nghỉ Chủ nhật', bot: 'Mai' });
    expect(n.content[0]!.text).toMatch(/^Đã nhớ: Nghỉ Chủ nhật .*hoàn tác/);
    expect(read(`${MEMORY_DIR}/doanh-nghiep/nghi-chu-nhat.md`)).toContain('nguon: bot:Mai');
    expect((await call('bo_nho', {})).content[0]!.text).toContain('Nghỉ Chủ nhật');
    expect((await call('bo_nho', { q: 'chu nhat' })).content[0]!.text).toContain('Shop nghỉ Chủ nhật');
    expect((await call('quen', { q: 'chủ nhật', bot: 'Mai' })).content[0]!.text).toMatch(/^Đã quên/);
    expect((await call('bo_nho', {})).content[0]!.text).toContain('Bộ nhớ còn trống');
    expect((await call('nho', { kieu: 'doanh-nghiep', noi_dung: 'Shop nghỉ Chủ nhật' })).content[0]!.text).toMatch(/quên/);
  });

  it('quen: nhiều khớp thì trả danh sách', async () => {
    await add('Giá áo 100k', 'Giá áo');
    await add('Giá quần 200k', 'Giá quần');
    const t = (await call('quen', { q: 'giá' })).content[0]!.text;
    expect(t).toMatch(/2 ký ức/);
    expect((await overview(kit.ctx)).items).toHaveLength(2);
  });

  it('kien_thuc_tim: có kết quả và ghi Còn thiếu khi không ra', async () => {
    kit.write('quy-trinh/doi-tra.md', '# Đổi trả\nKhách được đổi trả trong 7 ngày.');
    await reindex(kit.ctx);
    const hit = await call('kien_thuc_tim', { q: 'đổi trả', bot: 'Mai' });
    expect(hit.content[0]!.text).toContain('quy-trinh/doi-tra.md');
    const miss = await call('kien_thuc_tim', { q: 'bảo hành vĩnh viễn', bot: 'Mai' });
    expect(miss.content[0]!.text).toMatch(/Còn thiếu/);
    getBrainState(kit.ctx).usage.flush();
    expect((await getBrainState(kit.ctx).usage.questions('chinh', null)).map((q) => q.question)).toContain('bảo hành vĩnh viễn');
  });

  it('kien_thuc_doc: đóng khung, hash, backlinks', async () => {
    kit.write('a.md', '# A\nXem [[b]].');
    kit.write('b.md', '# B\nNội dung b.');
    await reindex(kit.ctx);
    const r = await call('kien_thuc_doc', { folderId: 'chinh', path: 'b.md' });
    const o = r.structuredContent as { hash: string; backlinks: string[]; content: string };
    expect(o.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(o.backlinks).toEqual(['a.md']);
    expect(o.content).toContain('<<<BEGIN ghi-chu>>>');
    kit.write('big.md', 'x'.repeat(100_000));
    const big = (await call('kien_thuc_doc', { folderId: 'chinh', path: 'big.md' })).structuredContent as { content: string };
    expect(big.content.length).toBeLessThan(41_000);
  });

  it('kien_thuc_ghi: bot lạ bị từ chối, bot có quyền ghi được, hash lệch bị từ chối', async () => {
    addBot(kit.ctx, 'b1', 'Mai');
    const unknown = await call('kien_thuc_ghi', { folderId: 'chinh', path: 'x.md', noi_dung: '# X', bot: 'Ma lạ' });
    expect(unknown.content[0]!.text).toMatch(/Không có bot/);
    expect(fs.existsSync(file('x.md'))).toBe(false);
    const noAccess = await call('kien_thuc_ghi', { folderId: 'chinh', path: 'x.md', noi_dung: '# X', bot: 'mai' });
    expect(noAccess.content[0]!.text).toMatch(/chưa được phép/);

    await setAccess(kit.ctx, 'b1', { read: ['chinh'], write: ['chinh'] });
    const ok = await call('kien_thuc_ghi', { folderId: 'chinh', path: 'x.md', noi_dung: '# X', bot: 'mai' });
    const hash = (ok.structuredContent as { hash: string }).hash;
    expect(read('x.md')).toBe('# X');
    expect((await call('kien_thuc_ghi', { folderId: 'chinh', path: 'x.md', noi_dung: '# X2', bot: 'Mai' })).content[0]!.text).toMatch(/kien_thuc_doc/);
    expect((await call('kien_thuc_ghi', { folderId: 'chinh', path: 'x.md', noi_dung: '# X2', hash: 'sai', bot: 'Mai' })).content[0]!.text).toMatch(/hash lệch/);
    expect(read('x.md')).toBe('# X');
    await call('kien_thuc_ghi', { folderId: 'chinh', path: 'x.md', noi_dung: '# X2', hash, bot: 'Mai' });
    expect(read('x.md')).toBe('# X2');
    expect((await call('kien_thuc_ghi', { folderId: 'chinh', path: `${BRAIN_PATHS.formulas}/a.md`, noi_dung: '# C', bot: 'Mai' })).content[0]!.text).toMatch(/Công thức/);
    expect((await call('kien_thuc_ghi', { folderId: 'chinh', path: 'cong-thuc/a.md', noi_dung: '# C', bot: 'Mai' })).content[0]!.text).toMatch(/chỉ chủ/);
    expect((await call('kien_thuc_ghi', { folderId: 'chinh', path: `${MEMORY_DIR}/doanh-nghiep/a.md`, noi_dung: '# C', bot: 'Mai' })).content[0]!.text).toMatch(/Bộ nhớ/);
    for (const sneaky of [`./${MEMORY_DIR}/doanh-nghiep/a.md`, `x/../${MEMORY_DIR}/a.md`, `${MEMORY_DIR.toUpperCase()}/a.md`, `./${BRAIN_PATHS.formulas}/a.md`, `${BRAIN_PATHS.formulas.replace(/\//g, '\\')}\\a.md`, './cong-thuc/a.md', 'cong-thuc\\a.md']) {
      expect((await call('kien_thuc_ghi', { folderId: 'chinh', path: sneaky, noi_dung: '# C', bot: 'Mai' })).content[0]!.text).toMatch(/chỉ chủ|Bộ nhớ|Công thức/);
    }
  });
});

describe('API và ngữ cảnh', () => {
  const req = (method: string, p: string, body?: unknown, headers: Record<string, string> = {}) =>
    memoryRoutes(kit.ctx).request(p, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

  it('smoke: thêm, xem, sửa, quên, hoàn tác, cài đặt', async () => {
    const a = await (await req('POST', '/', { type: 'doanh-nghiep', text: 'Giá áo 100k', title: 'Giá áo' })).json();
    expect(a.message).toBe('Đã nhớ: Giá áo');
    const ov = await (await req('GET', '/')).json();
    expect(ov.items).toHaveLength(1);
    const u = await (await req('PATCH', '/', { path: a.item.path, text: 'Giá áo 120k' })).json();
    expect(u.item.text).toBe('Giá áo 120k');
    const f = await (await req('POST', '/forget', { path: a.item.path })).json();
    const un = await (await req('POST', `/events/${f.event.id}/undo`, {})).json();
    expect(un.message).toMatch(/hoàn tác/);
    expect(((await (await req('PUT', '/settings', { learning: false })).json()) as { learning: boolean }).learning).toBe(false);
    expect((await req('POST', '/forget', { path: '../x.md' })).status).toBe(400);
    expect((await req('POST', '/events/999/undo', {})).status).toBe(404);
  });

  it('CSRF: origin lạ 403, sai content-type 415', async () => {
    const body = { type: 'doanh-nghiep', text: 'abc xyz' };
    expect((await req('POST', '/', body, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await req('POST', '/', body, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await req('POST', '/', body, { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await req('POST', '/', body, { origin: 'http://127.0.0.1:5173' })).status).toBe(200);
  });

  it('brainBlockForBot có mục lục bộ nhớ trước các ghi chú', async () => {
    addBot(kit.ctx, 'b1', 'Mai');
    await add('Shop nghỉ Chủ nhật', 'Nghỉ Chủ nhật');
    kit.write('quy-trinh/doi-tra.md', '# Đổi trả\nKhách được đổi trả trong 7 ngày.');
    await reindex(kit.ctx);
    const block = await brainBlockForBot(kit.ctx, 'b1', 'đổi trả mấy ngày', 6000);
    expect(block).toContain('## Bộ nhớ về chủ');
    expect(block).toContain('Nghỉ Chủ nhật');
    expect(block.indexOf('Bộ nhớ về chủ')).toBeLessThan(block.indexOf('Kho kiến thức'));
    expect(block).toContain('doi-tra.md');
    expect(block.length).toBeLessThanOrEqual(6000);
    // bot không đọc được Kho chính thì không nhận bộ nhớ
    await setAccess(kit.ctx, 'b1', { read: [], write: [] });
    expect(await brainBlockForBot(kit.ctx, 'b1', 'đổi trả', 6000)).toBe('');
  });
});

describe('lọc bí mật', () => {
  it('bắt mật khẩu viết tự nhiên, không bắt câu thường', async () => {
    const { looksLikeSecret } = await import('@aios/shared');
    for (const t of ['mật khẩu Facebook là abc12345', 'Mật khẩu wifi: quan123456', 'password của shop = Hello2026', 'mk gmail là tony@1234',
      'mật khẩu Facebook là abc12345'.normalize('NFD'), 'token cbx_key_abcdef123456', 'key sk-ant-abcdefghijklmnopqrstu']) expect(looksLikeSecret(t)).toBe(true);
    for (const t of ['Không bao giờ lưu mật khẩu trong ghi chú.', 'Shop nghỉ Chủ nhật.', 'Giá gói Pro là 990k.']) expect(looksLikeSecret(t)).toBe(false);
  });
});
