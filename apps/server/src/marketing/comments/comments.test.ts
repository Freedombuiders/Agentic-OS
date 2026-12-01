import { describe, expect, it } from 'vitest';
import { mktCommentRulesSchema, type MktCommentRules } from '@aios/shared';
import { openDb } from '../../db.js';
import type { ServerContext } from '../../context.js';
import type { RocketClient } from '../rocket.js';
import { CommentsService, parseBotReply, parseRawComment, postsOf } from './service.js';
import { checkLimits } from './limits.js';
import { runPipeline, containsPhrase, givenName, normalizeText, pickVariant, renderTemplateText } from './rules.js';
import { commentsRoutes } from './routes.js';

const R = (o: Partial<MktCommentRules> = {}): MktCommentRules => mktCommentRulesSchema.parse(o);
const tpl = (o: object = {}) => ({ id: 't1', name: 'Giá', keywords: ['giá'], matchMode: 'contains' as const, variants: ['Chào {ten}, giá 100k ạ', 'Giá 100k nhé {ten}'], enabled: true, uses: 0, ...o });

describe('rules (thứ tự nhánh)', () => {
  const base = R({ spamKeywords: ['kiếm tiền'], complaintKeywords: ['lừa đảo'], templates: [tpl()], botId: 'bot1', minWords: 5 });
  const run = (text: string, rules = base) => runPipeline({ text, authorName: 'Nguyễn Văn An', rules });
  it('liên kết là spam, trước mọi nhánh', () => expect(run('giá bao nhiêu zalo.me/123').step).toBe('spam'));
  it('liên kết không là spam khi tắt', () => expect(run('xem abc.shop', R({ linksAreSpam: false })).step).not.toBe('spam'));
  it('từ khoá spam thắng phàn nàn và mẫu', () => expect(run('kiếm tiền lừa đảo giá').step).toBe('spam'));
  it('phàn nàn thắng mẫu', () => expect(run('lừa đảo giá cao').step).toBe('complaint'));
  it('mẫu thắng bot', () => {
    const o = run('cho hỏi giá sản phẩm này bao nhiêu vậy shop?');
    expect(o.step).toBe('template');
    if (o.step === 'template') expect(o.replyText).toBe('Chào An, giá 100k ạ');
  });
  it('bot khi đủ chữ', () => expect(run('sản phẩm này dùng được cho da nhạy cảm không').step).toBe('agent'));
  it('bot khi có dấu hỏi dù ngắn', () => expect(run('còn không?').step).toBe('agent'));
  it('ngắn, không dấu hỏi thì bỏ qua', () => expect(run('đẹp quá').step).toBe('skip'));
  it('không có chữ thì bỏ qua', () => expect(run('😍😍').step).toBe('skip'));
  it('chưa chọn bot thì không gọi bot', () => expect(run('sản phẩm này dùng được cho da nhạy cảm không', R({ botId: null })).step).toBe('skip'));
  it('khớp nguyên cụm, giữ dấu', () => {
    expect(containsPhrase(normalizeText('Giá sao ạ'), 'giá')).toBe(true);
    expect(containsPhrase(normalizeText('gia sao'), 'giá')).toBe(false);
    expect(containsPhrase(normalizeText('giám đốc'), 'giá')).toBe(false);
  });
  it('mẫu exact chỉ khớp cả câu', () => {
    const r = R({ templates: [tpl({ keywords: ['giá'], matchMode: 'exact' })] });
    expect(run('Giá!', r).step).toBe('template');
    expect(run('giá bao nhiêu', r).step).toBe('skip');
  });
  it('mẫu tắt không dùng; xoay vòng theo uses', () => {
    expect(run('giá', R({ templates: [tpl({ enabled: false })] })).step).toBe('skip');
    expect(pickVariant(['a', 'b'], 0)).toBe('a');
    expect(pickVariant(['a', 'b'], 3)).toBe('b');
  });
  it('tên chào', () => {
    expect(givenName('Quốc Bảo')).toBe('Bảo');
    expect(givenName('John Smith')).toBe('John');
    expect(renderTemplateText('Hi {ten}', '')).toBe('Hi bạn');
  });
});

describe('limits', () => {
  const rules = { maxPerHour: 3, maxPerUserPerPost: 1 };
  it('ok', () => expect(checkLimits(rules, { pageRepliesLastHour: 2, authorRepliesOnPost: 0 }).ok).toBe(true));
  it('đủ giờ thì để dành', () => expect(checkLimits(rules, { pageRepliesLastHour: 3, authorRepliesOnPost: 0 })).toMatchObject({ ok: false, kind: 'defer' }));
  it('một người một bài thì bỏ hẳn', () => expect(checkLimits(rules, { pageRepliesLastHour: 0, authorRepliesOnPost: 1 })).toMatchObject({ ok: false, kind: 'skip' }));
});

describe('parseBotReply (zod)', () => {
  it('JSON hợp lệ, có hàng rào ```', () => expect(parseBotReply('```json\n{"reply":"Chào bạn","skip":false}\n```')).toEqual({ reply: 'Chào bạn', skip: false }));
  it('skip', () => expect(parseBotReply('{"reply":"","skip":true}')?.skip).toBe(true));
  it('sai định dạng', () => {
    expect(parseBotReply('Chào bạn nhé')).toBeNull();
    expect(parseBotReply('{"reply": 5}')).toBeNull();
    expect(parseBotReply('{"reply":"","skip":false}')).toBeNull();
    expect(parseBotReply('{"reply":"' + 'a'.repeat(1001) + '"}')).toBeNull();
  });
});

// ── Dịch vụ với Rocket giả: không bao giờ chạm Facebook thật ──────────────────
const T0 = new Date('2026-12-01T10:00:00Z');
const comment = (id: string, text: string, o: Record<string, unknown> = {}) => ({ id, message: text, createdAt: '2026-12-01T10:05:00Z', from: { id: `u-${id}`, name: 'Khách ' + id }, ...o });

function setup(opts: { comments?: any[]; bot?: (id: string) => string; now?: Date } = {}) {
  const db = openDb(':memory:');
  const ctx: ServerContext = { db, dataDir: '/tmp', log: () => {} };
  db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, inbox_id) VALUES ('facebook:P1','facebook','Page Một','P1','77')").run();
  const sent: any[] = [];
  const botCalls: string[] = [];
  let comments = opts.comments ?? [];
  const client: RocketClient = {
    callTool: (async (name: string, args: any = {}) => {
      if (name === 'list_page_posts') return { items: [{ id: 'post1', message: 'Bài về serum' }] };
      if (name === 'list_post_comments') return { items: comments };
      if (name === 'reply_to_comment') { sent.push(args); return { ok: true }; }
      throw new Error('tool lạ: ' + name);
    }) as RocketClient['callTool'],
    async rest() { return {} as any; },
  };
  let now = opts.now ?? new Date('2026-12-01T10:10:00Z');
  const svc = new CommentsService(ctx, {
    client: () => client, now: () => now,
    runBot: async () => { botCalls.push('x'); return { ok: true, text: opts.bot ? opts.bot('') : '{"reply":"Dạ shop trả lời ạ","skip":false}', botName: 'b' }; },
  });
  const enable = (mode: 'review' | 'auto' = 'review', rules: Partial<MktCommentRules> = {}) => {
    now = T0;
    svc.patchSettings('facebook:P1', { enabled: true, ...(mode === 'auto' ? { mode, confirmAuto: true } : {}), ...rules });
    now = opts.now ?? new Date('2026-12-01T10:10:00Z');
  };
  return { db, svc, sent, botCalls, enable, setComments: (c: any[]) => { comments = c; }, setNow: (d: Date) => { now = d; } };
}
const statusOf = (db: any, id: string) => (db.prepare('SELECT status FROM mkt_comments WHERE id=?').get(id) as any)?.status;

describe('CommentsService', () => {
  it('mặc định tắt và Duyệt', () => {
    const s = setup().svc.listSettings();
    expect(s[0]).toMatchObject({ enabled: false, mode: 'review' });
  });

  it('chuyển sang Tự động cần xác nhận', () => {
    const { svc } = setup();
    expect(() => svc.patchSettings('facebook:P1', { mode: 'auto' })).toThrow(/xác nhận/);
    expect(svc.patchSettings('facebook:P1', { mode: 'auto', confirmAuto: true }).mode).toBe('auto');
  });

  it('Duyệt: tạo nháp và KHÔNG BAO GIỜ gửi', async () => {
    const t = setup({ comments: [comment('c1', 'giá bao nhiêu'), comment('c2', 'sản phẩm này dùng cho da dầu được không bạn?')] });
    t.enable('review', { templates: [tpl()], botId: 'bot1' });
    await t.svc.poll();
    expect(statusOf(t.db, 'c1')).toBe('draft');
    expect(statusOf(t.db, 'c2')).toBe('draft');
    expect(t.sent).toHaveLength(0);
    await t.svc.poll();
    expect(t.sent).toHaveLength(0);
  });

  it('Tự động: gửi đúng một lần, không gửi lại khi quét lần nữa', async () => {
    const t = setup({ comments: [comment('c1', 'giá bao nhiêu')] });
    t.enable('auto', { templates: [tpl()] });
    await t.svc.poll();
    await t.svc.poll();
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]).toMatchObject({ inboxId: '77', commentId: 'c1', idempotencyKey: 'aios-cmt-c1' });
    expect(statusOf(t.db, 'c1')).toBe('sent');
  });

  it('chủ duyệt thì mới gửi, và duyệt lần hai bị từ chối', async () => {
    const t = setup({ comments: [comment('c1', 'giá bao nhiêu')] });
    t.enable('review', { templates: [tpl()] });
    await t.svc.poll();
    const item = await t.svc.deliver('c1', 'Câu đã sửa');
    expect(item.status).toBe('sent');
    expect(t.sent[0].message).toBe('Câu đã sửa');
    await expect(t.svc.deliver('c1')).rejects.toThrow();
    expect(t.sent).toHaveLength(1);
  });

  it('bỏ nháp thì không gửi được', async () => {
    const t = setup({ comments: [comment('c1', 'giá')] });
    t.enable('review', { templates: [tpl()] });
    await t.svc.poll();
    t.svc.discard('c1');
    await expect(t.svc.deliver('c1')).rejects.toThrow();
    expect(t.sent).toHaveLength(0);
  });

  it('bình luận có trước khi bật, của chính Page, Page đã trả lời đều bị bỏ qua', async () => {
    const t = setup({ comments: [
      comment('old', 'giá', { createdAt: '2026-12-01T09:00:00Z' }),
      comment('own', 'giá', { from: { id: 'P1', name: 'Page Một' } }),
      comment('rep', 'giá', { pageReplied: true }),
      comment('ok', 'giá'),
    ] });
    t.enable('auto', { templates: [tpl()] });
    await t.svc.poll();
    expect(['old', 'own', 'rep'].map((i) => statusOf(t.db, i))).toEqual(['skipped', 'skipped', 'skipped']);
    expect(t.sent.map((s) => s.commentId)).toEqual(['ok']);
  });

  it('spam và phàn nàn vào Cần xem, không gửi, kể cả chế độ Tự động', async () => {
    const t = setup({ comments: [comment('s', 'mua tại abc.shop'), comment('k', 'quá tệ, lừa đảo')] });
    t.enable('auto', { complaintKeywords: ['lừa đảo'] });
    await t.svc.poll();
    expect(statusOf(t.db, 's')).toBe('needs_review');
    expect(statusOf(t.db, 'k')).toBe('needs_review');
    expect(t.sent).toHaveLength(0);
  });

  it('giới hạn mỗi người một bài; giới hạn giờ để dành rồi xử lý lượt sau', async () => {
    const same = { from: { id: 'U', name: 'An' } };
    const t = setup({ comments: [comment('a', 'giá', same), comment('b', 'giá', same), comment('c', 'giá'), comment('d', 'giá')] });
    t.enable('review', { templates: [tpl()], maxPerHour: 2 });
    await t.svc.poll();
    expect(statusOf(t.db, 'a')).toBe('draft');
    expect(statusOf(t.db, 'b')).toBe('skipped');
    expect(statusOf(t.db, 'c')).toBe('draft');
    expect(statusOf(t.db, 'd')).toBe('new');
    t.setNow(new Date('2026-12-01T11:30:00Z'));
    await t.svc.poll();
    expect(statusOf(t.db, 'd')).toBe('draft');
  });

  it('bot trả sai JSON thì vào Cần xem, không có nháp', async () => {
    const t = setup({ comments: [comment('c1', 'sản phẩm này dùng cho da dầu được không bạn?')], bot: () => 'xin chào' });
    t.enable('auto', { botId: 'bot1' });
    await t.svc.poll();
    expect(statusOf(t.db, 'c1')).toBe('needs_review');
    expect(t.sent).toHaveLength(0);
  });

  it('bot skip thì bỏ qua', async () => {
    const t = setup({ comments: [comment('c1', 'cho hỏi chút được không?')], bot: () => '{"reply":"","skip":true}' });
    t.enable('auto', { botId: 'bot1' });
    await t.svc.poll();
    expect(statusOf(t.db, 'c1')).toBe('skipped');
  });

  it('mẫu xoay vòng giữa các bình luận', async () => {
    const t = setup({ comments: [comment('a', 'giá'), comment('b', 'giá')] });
    t.enable('review', { templates: [tpl()], maxPerUserPerPost: 1 });
    await t.svc.poll();
    const r = (id: string) => (t.db.prepare('SELECT reply_text r FROM mkt_comments WHERE id=?').get(id) as any).r;
    expect(r('a')).not.toBe(r('b'));
  });

  it('thử quy tắc dùng cùng hàm, không gọi gì ra ngoài', () => {
    const t = setup();
    t.enable('review', { templates: [tpl()] });
    expect(t.svc.test('facebook:P1', 'giá', 'Quốc Bảo')).toMatchObject({ step: 'template' });
    expect(t.sent).toHaveLength(0);
  });

  it('API: Tự động không xác nhận bị từ chối', async () => {
    const t = setup();
    const app = commentsRoutes({ db: t.db, dataDir: '/tmp', log: () => {} });
    const res = await app.request('/settings/facebook%3AP1', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'auto' }) });
    expect(res.status).toBe(400);
  });
});

describe('dạng dữ liệu Rocket thật (đọc thử 01/12/2026)', () => {
  it('list_page_posts trả mảng theo Page: gộp posts của từng Page', () => {
    const real = [{ inboxId: '1', pageId: '704', pageName: 'P', error: false, posts: [{ id: '704_1', message: 'a' }, { id: '704_2' }] }];
    expect(postsOf(real).map((p) => p.id)).toEqual(['704_1', '704_2']);
    expect(postsOf({ posts: [{ id: 'x' }] }).map((p) => p.id)).toEqual(['x']);
    expect(postsOf([{ id: 'y' }]).map((p) => p.id)).toEqual(['y']);
  });
  it('list_post_comments: from null (Facebook ẩn người bình luận) và bình luận của chính Page', () => {
    const anon = parseRawComment({ id: '1_2', message: 'Giá thế nào', createdAt: '2026-11-25T00:40:42.000Z', from: null, pageReplied: false }, '704');
    expect(anon).toMatchObject({ authorId: '', text: 'Giá thế nào', own: false, pageReplied: false });
    const own = parseRawComment({ id: '1_3', message: 'x', createdAt: '2026-11-25T00:40:42.000Z', from: { id: '704', name: 'Page' } }, '704');
    expect(own?.own).toBe(true);
  });
});
