// Học từ bài đăng: đồng bộ bài → ghi chú (giữ chữ của chủ), trạng thái "chưa chọn thư mục", sổ bài học, chấm nháp, tổng kết tuần.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAIN_AREAS, BRAIN_PATHS } from '@aios/shared';
import fs from 'node:fs';
import path from 'node:path';
import { makeKit, type Kit } from '../brain/testkit.js';
import { writeNote } from '../brain/notes.js';
import { reindex } from '../brain/index.js';
import { buildNote, parseNote, setBlock, setKeys } from './fm.js';
import { milestoneFor } from './format.js';
import { erOf, parsePagePost, snapshotFor, type PostMetrics } from './metrics.js';
import { LessonError } from './playbook.js';
import { LearnService } from './service.js';
import { lastCompleteWeek } from './weeks.js';
import { settingsOf } from '../pg/settings.js';
import { seqMap } from "../lib/seq.js";

const NOW = Date.UTC(2026, 10, 26, 3, 0, 0) / 1000; // Thứ Năm 26/11/2026 10:00 giờ VN
const OWNER = { kind: 'owner' } as const;
const HOUR = 3600;

let kit: Kit;
let bot: Awaited<ReturnType<typeof vi.fn>>;
let metricsFor: Map<string, PostMetrics>;
let clock = NOW;

function service(folder = 'chinh'): LearnService {
  if (folder) void settingsOf(kit.ctx.db).set('learn.folder', folder);
  return new LearnService(kit.ctx, { now: () => clock, runBot: bot as never, metrics: async () => metricsFor });
}

beforeEach(async () => {
  kit = makeKit();
  clock = NOW;
  metricsFor = new Map();
  bot = vi.fn(async () => ({ ok: true, text: '{"mo_dau":"cau-hoi"}' }));
  await kit.ctx.db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, inbox_id) VALUES ('facebook:1','facebook','Page','1','9')").run();
});
afterEach(async () => await kit.cleanup());

async function addPost(id: string, ageHours: number, text: string, ext = `1_${id}`) {
  const at = new Date((NOW - ageHours * HOUR) * 1000).toISOString();
  await kit.ctx.db.prepare(
        "INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, text, permalink, published_at, external_post_id, sort_at) VALUES (?, 'facebook:1','Page','facebook','page','published',?,?,?,?,?)",
      ).run(id, text, `https://fb.com/${ext}`, at, ext, at);
}

async function postNote(slug: string, data: Record<string, unknown>) {
  const rel = `${BRAIN_PATHS.posts}/${slug}.md`;
  const d = { loai: 'bai-dang', nen_tang: 'facebook', tieu_de: slug, dinh_dang: 'video-ngan', dang_luc: '2026-11-20T19:30:00+07:00', ...data };
  await writeNote(kit.ctx, 'chinh', rel, buildNote(d, `# ${slug}\n`), {}, OWNER);
  return rel;
}
const er24 = (er: number) => [{ moc: '24h', er }];

describe('mốc và số đo Rocket', () => {
  it('milestoneFor: mốc mà tuổi đang nằm trong', () => {
    expect(milestoneFor(0.5)).toBeNull();
    expect(milestoneFor(2)).toBe('1h');
    expect(milestoneFor(25)).toBe('24h');
    expect(milestoneFor(100)).toBe('3d');
    expect(milestoneFor(30 * 24)).toBe('28d');
    expect(milestoneFor(40 * 24)).toBeNull();
  });
  it('chỉ ghi trường Rocket có; thiếu thì bỏ, ER cần reach', () => {
    expect(parsePagePost({ id: 'x', message: 'a' })).toEqual({});
    const m = parsePagePost({ type: 'reel', reactions: { summary: { total_count: 10 } }, comments: 4, shares: '2', insights: { reach: 200 } });
    expect(m).toMatchObject({ format: 'reel', reactions: 10, comments: 4, shares: 2, reach: 200 });
    expect(erOf(m)).toBeCloseTo(8);
    expect(erOf({ comments: 5 })).toBeUndefined();
    const snap = snapshotFor({ comments: 5 }, NOW - 25 * HOUR, NOW)!;
    expect(snap).toMatchObject({ milestone: '24h', comments: 5 });
    expect('er' in snap).toBe(false);
    expect(snapshotFor({}, NOW - 25 * HOUR, NOW)).toBeNull();
  });
});

describe('đồng bộ bài → ghi chú', () => {
  it('chưa chọn thư mục: không đọc, không ghi, báo no-folder', async () => {
    await addPost('p1', 30, 'Bài một');
    const svc = service('');
    const r = await svc.sync();
    expect(r).toMatchObject({ status: 'no-folder', created: 0, updated: 0 });
    expect(fs.existsSync(path.join(kit.dir, BRAIN_AREAS.content))).toBe(false);
    expect(await kit.ctx.db.prepare('SELECT COUNT(*) n FROM learn_post_index').get()).toEqual({ n: 0 });
    expect((await svc.status()).state).toBe('no-folder');
    expect((await svc.contentLab({})).stats).toBeNull();
    await svc.tick();
    expect(fs.existsSync(path.join(kit.dir, BRAIN_AREAS.content))).toBe(false);
  });

  it('thư mục không còn: folder-missing', async () => {
    const svc = service('khong-co');
    expect((await svc.status()).state).toBe('folder-missing');
    expect((await svc.sync()).status).toBe('folder-missing');
  });

  it('tạo ghi chú; chạy lại không tạo bản thứ hai; số đo chỉ có khoá thật', async () => {
    await addPost('p1', 25, 'Cách ướp trà đúng chuẩn\nChi tiết');
    metricsFor = new Map([['1_p1', { comments: 7 }]]);
    const svc = service();
    const a = await svc.sync();
    expect(a).toMatchObject({ status: 'ok', created: 1, measured: 1 });
    const b = await svc.sync();
    expect(b).toMatchObject({ created: 0, updated: 0 });
    const files = fs.readdirSync(path.join(kit.dir, BRAIN_PATHS.posts));
    expect(files).toHaveLength(1);
    const text = fs.readFileSync(path.join(kit.dir, BRAIN_PATHS.posts, files[0]!), 'utf8');
    const { data } = parseNote(text);
    expect(data).toMatchObject({ loai: 'bai-dang', nen_tang: 'facebook', ma_bai: '1_p1', moc_da_do: ['24h'] });
    expect(data.so_do).toEqual([{ moc: '24h', luc_do: expect.any(String), binh_luan: 7 }]);
    expect(JSON.stringify(data.so_do)).not.toMatch(/reach|"er"|cam_xuc/);
    expect(text).toContain('<!-- aios:begin so-do -->');
  });

  it('chữ và khoá của chủ giữ nguyên; chỉ khoá máy và khối so-do đổi', async () => {
    await addPost('p1', 2, 'Bài hai');
    metricsFor = new Map([['1_p1', { comments: 1 }]]);
    const svc = service();
    await svc.sync();
    const dir = path.join(kit.dir, BRAIN_PATHS.posts);
    const file = path.join(dir, fs.readdirSync(dir)[0]!);
    // chủ sửa: thêm khoá, đổi trụ cột, viết ghi chú ngoài khối
    let text = fs.readFileSync(file, 'utf8');
    text = setKeys(text, { tru_cot: 'Cách pha', tieu_de: 'Tên chủ đặt' });
    text = text.replace('## Ghi chú\n\n', '## Ghi chú\n\nGhi chú tay của chủ — giữ nguyên.\n\n');
    fs.writeFileSync(file, text);
    // hai ngày sau: mốc 24h/3d mới
    clock = NOW + 26 * HOUR;
    metricsFor = new Map([['1_p1', { comments: 9 }]]);
    await reindex(kit.ctx, { full: true });
    const r = await svc.sync();
    expect(r.updated).toBe(1);
    const after = fs.readFileSync(file, 'utf8');
    const p = parseNote(after);
    expect(p.data.tru_cot).toBe('Cách pha');
    expect(p.data.tieu_de).toBe('Tên chủ đặt');
    expect((p.data.so_do as Array<{ moc: string }>).map((e) => e.moc)).toEqual(['1h', '24h']);
    // phần thân ngoài khối: từng byte như trước
    const outside = (t: string) => parseNote(t).body.replace(/<!-- aios:begin so-do -->[\s\S]*<!-- aios:end so-do -->/, '');
    expect(outside(after)).toBe(outside(text));
    expect(after).toContain('Ghi chú tay của chủ — giữ nguyên.');
    expect(after).toContain('| 24 giờ |');
  });

  it('setBlock chỉ đổi giữa hai dấu', () => {
    const t = 'a\n<!-- aios:begin so-do -->\nx\n<!-- aios:end so-do -->\nb\n';
    expect(setBlock(t, 'so-do', 'y\n')).toBe('a\n<!-- aios:begin so-do -->\ny\n<!-- aios:end so-do -->\nb\n');
  });
});

describe('sổ bài học', () => {
  async function lesson(svc: LearnService, title: string, evidence: string[] = [], rules?: unknown) {
    return await svc.playbook.create({ title, area: 'noi-dung', text: 'nội dung', evidence, rules }, OWNER);
  }

  it('máy tự chuyển giả thuyết → đang thử khi đủ 3 bằng chứng còn tồn tại', async () => {
    const svc = service();
    const posts = await seqMap(['a', 'b', 'c'], async (s) => await postNote(s, { so_do: er24(5) }));
    const l = await lesson(svc, 'Video ngắn tốt hơn', [...posts, '[[khong-co]]']);
    expect(l.liveEvidence).toBe(3);
    expect(l.evidence.filter((e) => !e.live)).toHaveLength(1);
    const lessonLess = await lesson(svc, 'Chưa đủ', posts.slice(0, 2));
    const r = await svc.playbook.evaluate();
    expect(r.moved).toEqual([{ path: l.path, from: 'gia-thuyet', to: 'dang-thu' }]);
    expect((await svc.playbook.get(lessonLess.path))!.state).toBe('gia-thuyet');
  });

  it('bot không đổi được trạng thái; chủ-only cho đã kiểm chứng; ownerVerified chỉ khi chủ đặt', async () => {
    const svc = service();
    const posts = await seqMap(['a', 'b', 'c'], async (s) => await postNote(s, { so_do: er24(5) }));
    const l = await lesson(svc, 'Bài học', posts);
    await svc.playbook.evaluate();
    await expect((async () => await svc.playbook.transition(l.path, 'da-kiem-chung', { kind: 'bot', id: 'x' }))()).rejects.toThrow(LessonError);
    await expect((async () => await svc.playbook.transition(l.path, 'da-kiem-chung', { kind: 'system', id: 'learn' }))()).rejects.toThrow(/chỉ chủ/);
    await svc.playbook.transition(l.path, 'da-kiem-chung', OWNER);
    expect((await svc.playbook.verified()).map((v) => v.path)).toEqual([l.path]);
    // tự sửa tay file thành da-kiem-chung: không được tin cho tới khi chủ xác nhận
    const l2 = await lesson(svc, 'Sửa tay', posts);
    const abs = path.join(kit.dir, l2.path);
    fs.writeFileSync(abs, setKeys(fs.readFileSync(abs, 'utf8'), { trang_thai: 'da-kiem-chung' }));
    expect((await svc.playbook.verified()).map((v) => v.path)).toEqual([l.path]);
  });

  it('đang thử đủ bài ER cao hơn trung vị kênh → đề xuất (Chờ duyệt), chủ duyệt mới áp dụng', async () => {
    const svc = service();
    // kênh: 5 bài ER thấp
    for (let i = 0; i < 5; i++) await postNote(`kenh${i}`, { dinh_dang: 'anh', so_do: er24(2) });
    const trial = await seqMap(['t1', 't2', 't3', 't4'], async (s) => await postNote(s, { so_do: er24(9), dang_luc: '2026-11-25T19:30:00+07:00' }));
    const l = await lesson(svc, 'Thử video ngắn', ['kenh0', 'kenh1', 'kenh2'], { dinh_dang: ['video-ngan'] });
    await svc.playbook.evaluate(); // → dang-thu
    expect((await svc.playbook.get(l.path))!.trial!.measured).toBe(0);
    // bắt đầu thử trước các bài
    const abs = path.join(kit.dir, l.path);
    fs.writeFileSync(abs, setKeys(fs.readFileSync(abs, 'utf8'), { thu_tu: '2026-11-01T00:00:00Z' }));
    await reindex(kit.ctx, { full: true });
    expect(trial).toHaveLength(4);
    const r = await svc.playbook.evaluate();
    expect(r.proposed).toBe(1);
    expect((await svc.playbook.get(l.path))!.state).toBe('dang-thu');
    const [p] = await svc.playbook.proposals();
    expect(p).toMatchObject({ kind: 'transition', to: 'da-kiem-chung' });
    expect((await svc.playbook.evaluate()).proposed).toBe(0); // không đề xuất trùng
    await svc.playbook.accept(p!.id, OWNER);
    expect((await svc.playbook.get(l.path))!.state).toBe('da-kiem-chung');
  });

  it('bot đề xuất giả thuyết mới: chờ duyệt, chủ duyệt thì mới có ghi chú', async () => {
    const svc = service();
    for (let i = 0; i < 3; i++) await postNote(`m${i}`, { so_do: er24(3) });
    bot.mockResolvedValueOnce({ ok: true, text: '```json\n{"de_xuat":[{"tieu_de":"Đăng 19h tối","noi_dung":"Thử khung 19-21h"}]}\n```' });
    const r = await svc.suggest();
    expect(r.added).toBe(1);
    expect(fs.existsSync(path.join(kit.dir, BRAIN_PATHS.lessons))).toBe(false);
    const [p] = await svc.playbook.proposals();
    await svc.playbook.accept(p!.id, OWNER);
    expect((await svc.playbook.list()).map((l) => l.title)).toEqual(['Đăng 19h tối']);
    expect((await svc.playbook.list())[0]!.proposedBy).toBe('bot:noi-dung');
  });
});

describe('chấm bản nháp', () => {
  async function verified(svc: LearnService, title: string, rules: unknown) {
    const posts = await seqMap(['a', 'b', 'c'], async (s) => await postNote(`${title}-${s}`, { so_do: er24(5) }));
    const l = await svc.playbook.create({ title, area: 'noi-dung', text: '', evidence: posts, rules }, OWNER);
    await svc.playbook.evaluate();
    await svc.playbook.transition(l.path, 'da-kiem-chung', OWNER);
  }

  it('giờ, định dạng, độ dài kiểm bằng code; đếm x/y', async () => {
    const svc = service();
    await verified(svc, 'Video ngắn', { dinh_dang: ['video-ngan'], do_dai_toi_da: 45 });
    await verified(svc, 'Giờ đăng', { gio_dang: '19-21', thu: [3, 5] });
    const tue1930 = Date.UTC(2026, 10, 24, 12, 30) / 1000; // Thứ Ba 19:30 VN
    const ok = await svc.scorer.score({ text: 'x', format: 'reel', hasVideo: true, videoLengthS: 30, scheduledAt: tue1930 });
    expect(ok).toMatchObject({ matched: 2, checkable: 2 });
    const bad = await svc.scorer.score({ text: 'x', format: 'photo', scheduledAt: Date.UTC(2026, 10, 25, 3) / 1000 });
    expect(bad.matched).toBe(0);
    expect(bad.lessons.find((l) => l.title === 'Giờ đăng')!.checks.some((c) => c.ok === false)).toBe(true);
    expect((await svc.scorer.score({ text: 'x' })).lessons.every((l) => l.result === 'chua-ro')).toBe(true);
  });

  it('kiểu mở đầu: một lượt bot cho cùng nội dung (kể cả đồng thời), hook:false không chạy bot', async () => {
    const svc = service();
    await verified(svc, 'Mở đầu', { mo_dau: 'cau-hoi' });
    const quick = await svc.scorer.score({ text: 'Bạn biết chưa?', hook: false });
    expect(quick.needsHook).toBe(true);
    expect(bot).not.toHaveBeenCalled();
    const [a, b] = await Promise.all([svc.scorer.score({ text: 'Bạn biết chưa?' }), svc.scorer.score({ text: 'Bạn biết chưa?' })]);
    expect(bot).toHaveBeenCalledTimes(1);
    expect(a.matched).toBe(1);
    expect(b.hook.moDau).toBe('cau-hoi');
    await svc.scorer.score({ text: 'Bạn biết chưa?' });
    expect(bot).toHaveBeenCalledTimes(1); // từ bộ nhớ
  });

  it('chỉ chấm theo bài học chủ đã kiểm chứng', async () => {
    const svc = service();
    const posts = await seqMap(['a', 'b', 'c'], async (s) => await postNote(s, { so_do: er24(5) }));
    await svc.playbook.create({ title: 'Chưa duyệt', area: 'noi-dung', text: '', evidence: posts, rules: { dinh_dang: ['anh'] } }, OWNER);
    expect((await svc.scorer.score({ text: 'x', format: 'photo' })).checkable).toBe(0);
  });
});

describe('tổng kết tuần', () => {
  it('viết đúng một lần (kể cả gọi đồng thời), số do code, lời do bot (JSON qua zod)', async () => {
    const svc = service();
    await postNote('w1', { dang_luc: '2026-11-17T19:00:00+07:00', so_do: er24(6) });
    await postNote('w2', { dang_luc: '2026-11-18T19:00:00+07:00', so_do: er24(2) });
    bot.mockResolvedValue({ ok: true, text: 'Đây: ```json\n{"duoc":["Video cao"],"hong":["Ảnh thấp"],"de_xuat":[{"viec":"Làm 2 video","ly_do":"Theo số đo"}]}\n```' });
    const [a, b] = await Promise.all([svc.weekly.catchUp(), svc.weekly.catchUp()]);
    expect(a!.path).toBe(b!.path);
    expect(bot).toHaveBeenCalledTimes(1);
    const w = lastCompleteWeek(NOW);
    expect(a!.path).toBe(`${BRAIN_PATHS.weekly}/${w.year}-tuan-${w.week}.md`);
    const n = (await svc.weekly.get(w.year, w.week))!;
    expect(n.data.so_lieu).toMatchObject({ bai_dang: 2, bai_da_do: 2, er_trung_vi: 4 });
    expect(n.body).toContain('- Video cao');
    expect(n.plan).toEqual([{ viec: 'Làm 2 video', ly_do: 'Theo số đo' }]);
    expect((await svc.weekly.catchUp())!.created).toBe(false);
    expect(bot).toHaveBeenCalledTimes(1);
    // duyệt: chỉ chủ, một lần
    await expect((async () => await svc.weekly.approve(w.year, w.week, [0], { kind: 'bot' }))()).rejects.toThrow(LessonError);
    await svc.weekly.approve(w.year, w.week, [0], OWNER);
    expect((await svc.weekly.get(w.year, w.week))!.approved).toBe(true);
    await expect((async () => await svc.weekly.approve(w.year, w.week, [0], OWNER))()).rejects.toThrow(/đã được duyệt/);
    expect(fs.readFileSync(path.join(kit.dir, a!.path), 'utf8')).toContain('- [x] Làm 2 video');
  });

  it('bot hỏng hoặc trả sai JSON: vẫn có phần số', async () => {
    const svc = service();
    await postNote('w1', { dang_luc: '2026-11-17T19:00:00+07:00', so_do: er24(6) });
    bot.mockResolvedValue({ ok: true, text: 'không phải json' });
    const r = await svc.weekly.catchUp();
    const w = lastCompleteWeek(NOW);
    expect(r!.created).toBe(true);
    expect((await svc.weekly.get(w.year, w.week))!.body).toContain('không đúng dạng JSON');
  });

  it('chưa chọn thư mục: không viết', async () => {
    const svc = service('');
    expect(await svc.weekly.catchUp()).toBeNull();
    expect(fs.existsSync(path.join(kit.dir, BRAIN_PATHS.weekly))).toBe(false);
  });
});
