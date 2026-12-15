import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';

const botMock = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('../bots/service.js', async (orig) => {
  const actual = await orig<typeof import('../bots/service.js')>();
  return { ...actual, runBotForRole: botMock.run, runBotById: botMock.run };
});

const { PancakeClient, parsePancakeTime, platformOf, maxContentIds } = await import('./client.js');
const { normalizePancakeMessage, htmlToText } = await import('./normalize.js');
const { PancakeService } = await import('./service.js');
const { pancakeHookRoutes } = await import('./routes.js');
const { getZaloManager } = await import('../zalo/registry.js');
const { wireCare, careDeliver } = await import('../care/wire.js');
const { runBotTurn } = await import('../care/bot.js');
const { setAssignment, getAssignment } = await import('../care/assignment.js');
const { sendInConversation } = await import('../care/outbox.js');

const PAGE = '1234567890';
const ACC = `pk:${PAGE}`;
const CUST = '9990001';
const iso = (ms: number) => new Date(ms).toISOString().replace('Z', '').replace(/\.(\d{3})$/, '.$1000');

/** Pancake giả: giữ hội thoại/tin trong bộ nhớ, ghi lại mọi lệnh gọi. */
class FakePancake {
  token = 'tok-good-123456';
  convs: { id: string; updated_at: string; from: { id: string; name: string } }[] = [];
  msgs = new Map<string, any[]>();
  calls: { method: string; path: string; query: URLSearchParams; body: any }[] = [];
  sendSeq = 0;
  echoDifferentId = false;
  fail429 = 0;
  addMsg(convId: string, m: any) {
    const list = this.msgs.get(convId) ?? [];
    list.unshift(m); // API trả mới -> cũ
    this.msgs.set(convId, list);
    const c = this.convs.find((x) => x.id === convId);
    if (c) c.updated_at = m.inserted_at;
    else this.convs.unshift({ id: convId, updated_at: m.inserted_at, from: { id: CUST, name: 'Lan Anh' } });
  }
  fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const u = new URL(url);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body ?? null;
    this.calls.push({ method: init?.method ?? 'GET', path: u.pathname, query: u.searchParams, body });
    if (this.fail429 > 0) { this.fail429--; return new Response('{}', { status: 429 }); }
    if (u.searchParams.get('page_access_token') !== this.token) return Response.json({ success: false, message: 'invalid token' }, { status: 401 });
    const conv = /\/conversations\/([^/]+)\/messages$/.exec(u.pathname);
    if (u.pathname.endsWith('/conversations')) return Response.json({ conversations: this.convs });
    if (conv && (init?.method ?? 'GET') === 'GET') {
      const id = decodeURIComponent(conv[1]!);
      return Response.json({ success: true, messages: this.msgs.get(id) ?? [], conv_from: { id: CUST, name: 'Lan Anh' }, can_inbox: true });
    }
    if (conv && init?.method === 'POST') {
      const id = decodeURIComponent(conv[1]!);
      const mid = `m_sent_${++this.sendSeq}`;
      if (body.message === 'ngoài 24h') return Response.json({ success: false, message: 'Outside of allowed window' });
      // Pancake ghi tin của page vào hội thoại (id có thể khác id API trả về).
      this.addMsg(id, { id: this.echoDifferentId ? `echo_${mid}` : mid, message: body.message ?? '', inserted_at: iso(Date.now()), from: { id: PAGE, name: 'Shop' }, attachments: body.content_ids ? body.content_ids.map((c: string) => ({ type: 'photo', url: `https://cdn/${c}` })) : [] });
      return Response.json({ success: true, id: mid });
    }
    if (u.pathname.endsWith('/upload_contents')) return Response.json({ success: true, id: `content_${this.calls.length}`, attachment_type: 'PHOTO' });
    return Response.json({ success: false, message: 'not found' }, { status: 404 });
  };
}

let ctx: ServerContext;
let fake: FakePancake;
let svc: InstanceType<typeof PancakeService>;
let seq = 0;

function customerMsg(convId: string, text: string, agoMs = 0) {
  fake.addMsg(convId, { id: `m_c_${++seq}`, message: `<div>${text}</div>`, original_message: text, inserted_at: iso(Date.now() - agoMs), from: { id: CUST, name: 'Lan Anh' }, attachments: [] });
}
const conv = async (peer: string) => (await ctx.db.prepare('SELECT c.*, t.id AS tid, t.name, t.avatar FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.account_id=? AND t.peer_id=?').get(ACC, peer)) as any;
const msgs = async (peer: string) => (await ctx.db.prepare('SELECT m.sender, m.text, m.kind, m.ext_id, m.cli_msg_id FROM zalo_messages m JOIN zalo_threads t ON t.id=m.thread_id WHERE t.account_id=? AND t.peer_id=? ORDER BY m.sent_at, m.id').all(ACC, peer)) as any[];
const until = async (fn: () => boolean | Promise<boolean>, ms = 3000) => { const t = Date.now(); while (!(await fn())) { if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 10)); } };

beforeEach(async () => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  botMock.run.mockReset();
  ctx = { db: openDb(':memory:'), dataDir: `/tmp/pk${Math.random()}`, log: () => {} };
  fake = new FakePancake();
  svc = new PancakeService(ctx, { client: new PancakeClient({ fetch: fake.fetch, gapMs: 0, sleep: async () => {} }), cipher: createCipher('test-key'), debounceMs: 0, env: { AIOS_PUBLIC_URL: 'https://aios.example.com' } });
  const mgr = getZaloManager(ctx, { lib: { loginQR: async () => { throw new Error('no'); }, login: async () => { throw new Error('no'); } } });
  wireCare(ctx);
  mgr.setExternalChannel(svc);
});

describe('tiện ích', () => {
  it('kênh theo tiền tố page_id', () => {
    expect(platformOf('123')).toBe('facebook');
    expect(platformOf('pzl_1')).toBe('zalo');
    expect(platformOf('zl_1')).toBe('zalo_oa');
    expect(platformOf('igo_1')).toBe('instagram');
    expect(platformOf('ttm_1')).toBe('tiktok');
    expect(maxContentIds('facebook')).toBe(30);
    expect(maxContentIds('zalo_oa')).toBe(1);
  });
  it('giờ Pancake là UTC không múi giờ, có thể 6 số lẻ', () => {
    expect(parsePancakeTime('2024-12-25T11:06:07.000000')).toBe(Date.UTC(2024, 11, 25, 11, 6, 7));
    expect(parsePancakeTime('2024-12-25T11:06:07')).toBe(Date.UTC(2024, 11, 25, 11, 6, 7));
    expect(parsePancakeTime(null)).toBeNull();
  });
  it('chuẩn hoá tin: html, của page/khách, tách nhiều ảnh', () => {
    expect(htmlToText('<div>a<br>b &amp; c</div>')).toBe('a\nb & c');
    const [c] = normalizePancakeMessage(ACC, PAGE, 'cv', CUST, { id: 'x1', message: '<div>giá?</div>', inserted_at: '2026-01-01T00:00:00', from: { id: CUST, name: 'An' } });
    expect(c).toMatchObject({ isSelf: false, text: 'giá?', msgKind: 'text', kind: 'dm', peerId: 'cv' });
    const [s] = normalizePancakeMessage(ACC, PAGE, 'cv', CUST, { id: 'x2', original_message: 'dạ', from: { id: 'staff', admin_id: 'a1' } });
    expect(s!.isSelf).toBe(true);
    const imgs = normalizePancakeMessage(ACC, PAGE, 'cv', CUST, { id: 'x3', message: '', from: { id: CUST }, attachments: [{ type: 'photo', url: 'u1' }, { type: 'photo', url: 'u2' }] });
    expect(imgs.map((m) => [m.extId, m.msgKind, m.media?.url])).toEqual([['x3', 'image', 'u1'], ['x3#1', 'image', 'u2']]);
  });
  it('hàng gọi tự thử lại khi bị 429', async () => {
    fake.fail429 = 2;
    const c = new PancakeClient({ fetch: fake.fetch, gapMs: 0, sleep: async () => {} });
    await expect(c.conversations(PAGE, fake.token)).resolves.toEqual([]);
    expect(fake.calls).toHaveLength(3);
  });
  it('lỗi success:false với HTTP 200 thành PancakeError', async () => {
    const c = new PancakeClient({ fetch: async () => Response.json({ success: false, message_code: 'invalid_upload_fb_attachments_result' }), gapMs: 0 });
    await expect(c.send(PAGE, 't', 'cv', { content_ids: ['x'] })).rejects.toThrow(/invalid_upload_fb_attachments_result/);
  });
});

describe('thêm page', () => {
  it('token sai thì báo lỗi, không lưu', async () => {
    const r = await svc.addPage({ pageId: PAGE, token: 'sai-token-xxxx' });
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(await ctx.db.prepare('SELECT COUNT(*) n FROM pancake_pages').get()).toEqual({ n: 0 });
  });
  it('token đúng: lưu mã hoá, hiện trong danh sách nick với kênh gốc, bot tắt sẵn', async () => {
    const r = await svc.addPage({ pageId: `zl_${PAGE}`, token: fake.token, label: 'Zalo OA Shop' });
    expect(r.ok).toBe(true);
    const row = (await ctx.db.prepare('SELECT token_enc FROM pancake_pages').get()) as { token_enc: string };
    expect(row.token_enc).not.toContain(fake.token);
    const page = (await svc.list())[0]!;
    expect(page.webhookUrl).toMatch(/^https:\/\/aios\.example\.com\/api\/hooks\/pancake\/[\w-]{20,}$/);
    const acc = (await getZaloManager(ctx).listAccounts()).find((a) => a.id === `pk:zl_${PAGE}`)!;
    expect(acc).toMatchObject({ channel: 'pancake', platform: 'zalo_oa', label: 'Zalo OA Shop', connection: 'connected', sendEnabled: true });
    expect((await getAssignment(ctx, `pk:zl_${PAGE}`)).dm.mode).toBe('off');
    expect((await svc.addPage({ pageId: `zl_${PAGE}`, token: fake.token })).ok).toBe(false); // trùng
  });
});

describe('đồng bộ và webhook', () => {
  beforeEach(async () => {
    await svc.addPage({ pageId: PAGE, token: fake.token });
  });

  it('đồng bộ lần đầu ghi như lịch sử: không chưa đọc, không chạy bot; tên + ảnh khách', async () => {
    customerMsg('c1', 'cho hỏi giá', 3 * 3600_000);
    fake.addMsg('c1', { id: 'm_p1', message: 'dạ 200k ạ', inserted_at: iso(Date.now() - 3 * 3600_000 + 60_000), from: { id: PAGE, name: 'Shop', admin_id: 'a1' } });
    await svc.backfill(ACC);
    expect((await msgs('c1')).map((m) => [m.sender, m.text])).toEqual([['customer', 'cho hỏi giá'], ['self', 'dạ 200k ạ']]);
    const c = await conv('c1');
    expect(c).toMatchObject({ unread: 0, status: 'waiting', name: 'Lan Anh' });
    expect(c.avatar).toBe(`https://pages.fm/api/v1/pages/${PAGE}/avatar/${CUST}`);
    expect(await ctx.db.prepare('SELECT backfill_state FROM pancake_pages').get()).toEqual({ backfill_state: 'done' });
    expect(botMock.run).not.toHaveBeenCalled();
  });

  it('webhook: mã sai -> 404; mã đúng -> đọc lại qua API (không tin nội dung webhook)', async () => {
    const app = new Hono().route('/api/hooks', pancakeHookRoutes(ctx));
    const secret = ((await ctx.db.prepare('SELECT webhook_secret FROM pancake_pages').get()) as any).webhook_secret;
    expect((await app.request('/api/hooks/pancake/sai', { method: 'POST', body: '{}' })).status).toBe(404);
    expect((await app.request(`/api/hooks/pancake/${secret}`)).status).toBe(200); // Pancake kiểm URL
    expect((await app.request(`/api/hooks/pancake/${secret}`, { method: 'POST', body: JSON.stringify({ event_type: 'post' }) })).status).toBe(200);
    customerMsg('c2', 'shop ơi còn hàng không');
    expect(await svc.webhook(secret, { page_id: PAGE, event_type: 'messaging', data: { conversation: { id: 'c2', type: 'INBOX' }, message: { conversation_id: 'c2', message: 'NỘI DUNG GIẢ' } } })).toBe(true);
    await until(async () => (await msgs('c2')).length === 1);
    expect((await msgs('c2'))[0]).toMatchObject({ sender: 'customer', text: 'shop ơi còn hàng không' });
    expect(await conv('c2')).toMatchObject({ unread: 1, status: 'reply' });
    // Sự kiện bình luận bị bỏ qua.
    expect(await svc.webhook(secret, { page_id: PAGE, event_type: 'messaging', data: { conversation: { id: 'p_c', type: 'COMMENT' } } })).toBe(true);
    // page_id lệch: bỏ qua
    expect(await svc.webhook(secret, { page_id: 'khac', event_type: 'messaging', data: { conversation: { id: 'c9', type: 'INBOX' } } })).toBe(true);
    await new Promise((r) => setTimeout(r, 30));
    expect(await conv('c9')).toBeUndefined();
  });

  it('connect_status disconnected hiện lên thẻ nick', async () => {
    const secret = ((await ctx.db.prepare('SELECT webhook_secret FROM pancake_pages').get()) as any).webhook_secret;
    await svc.webhook(secret, { page_id: PAGE, event_type: 'connect_status', data: { connect_status: 'disconnected' } });
    expect((await getZaloManager(ctx).listAccounts()).find((a) => a.id === ACC)).toMatchObject({ connection: 'disconnected' });
  });

  it('bổ sung SĐT khi quét sau webhook dù không có tin mới, giữ nguyên liên kết CRM', async () => {
    customerMsg('late-phone', 'cần tư vấn', 10_000);
    await svc.syncConversation(ACC, 'late-phone', 'history');
    const { crmRoutes } = await import('../crm/routes.js');
    const crm = crmRoutes(ctx);
    const id = (await conv('late-phone')).id;
    const res = await crm.request(`/pancake/conversations/${id}/link`, {
      method: 'POST', body: JSON.stringify({ create: { name: 'Lan Anh', phone: '' } }),
    });
    expect(res.status).toBe(200);
    const { id: contactId } = await res.json() as { id: number };
    Object.assign(fake.convs[0]!, { recent_phone_numbers: [{ phone_number: '0900000001' }], has_phone: true });
    fake.calls = [];
    await svc.sweep(ACC);
    expect(fake.calls.filter((c) => c.path.endsWith('/messages'))).toHaveLength(0);
    const detail = await (await crm.request(`/contacts/${contactId}`)).json();
    expect(detail).toMatchObject({ contact: { phone: '' }, links: [{ pancake: { careId: id, phone: '0900000001' } }] });
  });

  it('quét bù chỉ đọc hội thoại có tin mới hơn bản đã lưu', async () => {
    customerMsg('c3', 'xin chào', 3 * 3600_000);
    await svc.backfill(ACC);
    fake.calls = [];
    await svc.sweep(ACC);
    expect(fake.calls.filter((c) => c.path.endsWith('/messages'))).toHaveLength(0);
    customerMsg('c3', 'có ai không');
    await svc.sweep(ACC);
    expect(fake.calls.filter((c) => c.path.endsWith('/messages'))).toHaveLength(1);
    expect((await msgs('c3')).map((m) => m.text)).toEqual(['xin chào', 'có ai không']);
    expect((await conv('c3')).unread).toBe(1);
  });

  it('bot trả lời qua Pancake; tin quay về (khác id) không bị ghi trùng, không coi là người thật', async () => {
    botMock.run.mockResolvedValue({ ok: true, text: '{"action":"reply","text":"dạ còn ạ"}', botName: 'B' });
    await setAssignment(ctx, ACC, { ...(await getAssignment(ctx, ACC)), dm: { botId: null, mode: 'on' } });
    fake.echoDifferentId = true;
    customerMsg('c4', 'còn size M không');
    await svc.syncConversation(ACC, 'c4', 'live');
    const id = (await conv('c4')).id;
    const r = await runBotTurn(ctx, id, { manual: false, deliver: careDeliver(ctx) });
    expect(r).toMatchObject({ ok: true, action: 'sent' });
    const post = fake.calls.find((c) => c.method === 'POST' && c.path.endsWith('/conversations/c4/messages'))!;
    expect(post.body).toEqual({ action: 'reply_inbox', message: 'dạ còn ạ' });
    await svc.syncConversation(ACC, 'c4', 'live');
    expect((await msgs('c4')).map((m) => [m.sender, m.text])).toEqual([['customer', 'còn size M không'], ['agent', 'dạ còn ạ']]);
    expect((await conv('c4')).last_human_at_ms).toBeNull();
  });

  it('nhân viên trả lời trong Pancake: ghi là của mình, bot nhường', async () => {
    customerMsg('c5', 'alo');
    fake.addMsg('c5', { id: 'm_staff', message: 'chị chờ em chút', inserted_at: iso(Date.now()), from: { id: PAGE, name: 'Shop', admin_id: 'a9', admin_name: 'Hà' } });
    await svc.syncConversation(ACC, 'c5', 'live');
    expect((await msgs('c5')).map((m) => m.sender)).toEqual(['customer', 'self']);
    expect(await conv('c5')).toMatchObject({ status: 'waiting' });
    expect((await conv('c5')).last_human_at_ms).not.toBeNull();
  });

  it('gửi tay: tắt gửi -> SEND_OFF; Pancake từ chối (ngoài 24h) -> REJECTED; gửi ảnh qua upload_contents', async () => {
    customerMsg('c6', 'gửi ảnh mẫu');
    await svc.syncConversation(ACC, 'c6', 'live');
    const id = (await conv('c6')).id;
    const mgr = getZaloManager(ctx);
    await ctx.db.prepare('UPDATE zalo_accounts SET send_enabled=0 WHERE id=?').run(ACC);
    expect((await sendInConversation(ctx, mgr, id, 'x', 'manual', 'req-pk-0001')).body).toMatchObject({ ok: false, code: 'SEND_OFF' });
    await ctx.db.prepare('UPDATE zalo_accounts SET send_enabled=1 WHERE id=?').run(ACC);
    expect((await sendInConversation(ctx, mgr, id, 'ngoài 24h', 'manual', 'req-pk-0002')).body).toMatchObject({ ok: false, code: 'REJECTED' });
    const r = await sendInConversation(ctx, mgr, id, '', 'manual', 'req-pk-0003', { data: Buffer.from('img'), filename: 'a.jpg', kind: 'image' });
    expect(r.body).toMatchObject({ ok: true });
    const send = fake.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/conversations/c6/messages')).at(-1)!;
    expect(send.body.content_ids).toHaveLength(1);
    expect(fake.calls.some((c) => c.path.endsWith('/upload_contents'))).toBe(true);
  });

  it('ảnh quá 500 KB không thu nhỏ được -> báo lỗi rõ', async () => {
    const s2 = new PancakeService(ctx, { client: new PancakeClient({ fetch: fake.fetch, gapMs: 0, sleep: async () => {} }), cipher: createCipher('test-key'), shrinkImage: async () => null });
    customerMsg('c7', 'ảnh?');
    await svc.syncConversation(ACC, 'c7', 'live');
    const tid = (await conv('c7')).tid;
    const r = await s2.send(ACC, tid, '', 'manual', [{ data: Buffer.alloc(600 * 1024), filename: 'big.jpg' }], {});
    expect(r).toMatchObject({ ok: false, code: 'ERROR' });
    expect((r as any).message).toContain('500 KB');
  });

  it('gỡ page xoá nick và hội thoại đã đồng bộ', async () => {
    customerMsg('c8', 'hi');
    await svc.syncConversation(ACC, 'c8', 'live');
    expect(await getZaloManager(ctx).logout(ACC)).toBe(true);
    expect(await ctx.db.prepare('SELECT COUNT(*) n FROM zalo_threads WHERE account_id=?').get(ACC)).toEqual({ n: 0 });
    expect(await ctx.db.prepare('SELECT COUNT(*) n FROM pancake_pages').get()).toEqual({ n: 0 });
  });
});
