// Token tài khoản, thẻ, mẫu trả lời nhanh, meta hội thoại Pancake và cổng agent.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';

vi.mock('../bots/service.js', async (orig) => {
  const actual = await orig<typeof import('../bots/service.js')>();
  return { ...actual, runBotForRole: vi.fn(), runBotById: vi.fn() };
});

const { PancakeClient } = await import('./client.js');
const { PancakeService } = await import('./service.js');
const { getZaloManager } = await import('../zalo/registry.js');
const { wireCare } = await import('../care/wire.js');
const { threadExtras, listQuickReplies, listTags } = await import('../care/tags.js');
const { agentGatewayRoutes, signBody, notifyAgent } = await import('../care/agent-gateway.js');

const PAGE = '140000000000001';
const ACC = `pk:${PAGE}`;
const USER_TOKEN = 'user-token-abcdef123456';
const CONV = `${PAGE}_777`;
const iso = (ms: number) => new Date(ms).toISOString().replace('Z', '');

/** Pancake giả cho API của web (token tài khoản) và Public API (token page). */
class Fake {
  calls: { method: string; path: string; query: URLSearchParams; body: any }[] = [];
  tags: number[] = [5, -11];
  fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const u = new URL(url);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    const method = init?.method ?? 'GET';
    this.calls.push({ method, path: u.pathname, query: u.searchParams, body });
    const user = u.pathname.startsWith('/api/v1/');
    if (user && u.searchParams.get('access_token') !== USER_TOKEN) return Response.json({ success: false }, { status: 401 });
    if (u.pathname === '/api/v1/pages') {
      return Response.json({ success: true, categorized: { activated: [{ id: PAGE, name: 'Shop Mẹ Bé', platform: 'facebook', role_in_page: 'EDIT_PROFILE' }], inactivated: [{ id: 'igo_9', name: 'IG', platform: 'instagram_official', role_in_page: 'ADMINISTER' }] } });
    }
    if (u.pathname.endsWith('/settings')) {
      return Response.json({ success: true, settings: {
        tags: [{ id: 5, text: 'VIP', color: '#ff0000' }, { id: 6, text: 'BOOM HÀNG', color: '#000', is_deactive: false }],
        quick_replies: [{ id: 'q1', shortcut: 'stk', type_id: 't1', messages: [{ message: 'Dạ STK: <b>123</b>', photos: [{ url: 'https://img/qr.png', name: 'qr' }], files: [] }] }],
        quick_reply_types: [{ id: 't1', text: 'STK', color: '#cec700' }],
      } });
    }
    if (u.pathname.endsWith('/users')) return Response.json({ success: true, users: [{ id: 'u-1', name: 'Huyền', role_in_page: 'EDIT_PROFILE' }] });
    if (u.pathname.endsWith(`/pages/${PAGE}/conversations`) && method === 'GET') {
      if (u.searchParams.get('current_count')) return Response.json({ success: true, conversations: [] });
      return Response.json({ success: true, conversations: [{
        id: CONV, type: 'INBOX', updated_at: iso(Date.now() - 60_000), from: { id: '777', name: 'Mai Anh' }, customers: [{ id: 'cust-uuid', fb_id: '777', name: 'Mai Anh' }],
        tags: this.tags, assignee_ids: ['u-1'], unread_count: 2, has_phone: true, ad_ids: ['ad9'], last_sent_by: { admin_name: 'POS', name: 'Shop' },
      }] });
    }
    if (u.pathname.endsWith(`/conversations/${CONV}/messages`) && method === 'GET') {
      if (user && !u.searchParams.get('customer_id')) return Response.json({ success: false, message: 'Thiếu mã khách hàng' });
      return Response.json({ success: true, conv_from: { id: '777', name: 'Mai Anh' }, messages: [{ id: 'm1', original_message: 'còn size 3 không', inserted_at: iso(Date.now() - 60_000), from: { id: '777', name: 'Mai Anh' } }] });
    }
    if (u.pathname.endsWith(`/conversations/${CONV}/tags`) && method === 'POST') {
      const id = Number(body.tag_id);
      this.tags = body.action === 'add' ? [...this.tags, id] : this.tags.filter((x) => x !== id);
      return Response.json({ success: true, data: this.tags });
    }
    if (u.pathname.endsWith(`/conversations/${CONV}/messages`) && method === 'POST') return Response.json({ success: true, id: 'm_out_1' });
    return new Response('<!DOCTYPE html><html></html>', { status: 200 });
  };
}

let ctx: ServerContext;
let fake: Fake;
let svc: InstanceType<typeof PancakeService>;

beforeEach(async () => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  ctx = { db: openDb(':memory:'), dataDir: `/tmp/pkm${Math.random()}`, log: () => {} };
  fake = new Fake();
  svc = new PancakeService(ctx, { client: new PancakeClient({ fetch: fake.fetch, gapMs: 0, sleep: async () => {} }), cipher: createCipher('test-key'), debounceMs: 0, env: { PANCAKE_USER_ACCESS_TOKEN: USER_TOKEN } });
  const mgr = getZaloManager(ctx, { lib: { loginQR: async () => { throw new Error('no'); }, login: async () => { throw new Error('no'); } } });
  wireCare(ctx);
  mgr.setExternalChannel(svc);
});

async function connectAndSync() {
  const r = await svc.addUserPages([PAGE]);
  expect(r).toMatchObject({ ok: true, added: [PAGE] });
  await svc.syncMeta(ACC);
  await svc.backfill(ACC);
}
const threadId = async () => ((await ctx.db.prepare('SELECT id FROM zalo_threads WHERE account_id=? AND peer_id=?').get(ACC, CONV)) as { id: number }).id;

describe('token tài khoản', () => {
  it('liệt kê page, đánh dấu page đã nối; dùng token trong .env khi không dán', async () => {
    const r = await svc.userPages();
    expect(r.ok && r.pages.map((p) => [p.id, p.role, p.activated, p.added])).toEqual([[PAGE, 'EDIT_PROFILE', true, false], ['igo_9', 'ADMINISTER', false, false]]);
    await svc.addUserPages([PAGE]);
    const again = await svc.userPages();
    expect(again.ok && again.pages[0]!.added).toBe(true);
    const page = (await svc.list())[0]!;
    expect(page).toMatchObject({ authMode: 'user', pageName: 'Shop Mẹ Bé', label: 'Shop Mẹ Bé', roleInPage: 'EDIT_PROFILE' });
  });

  it('đọc tin qua pages.fm/api/v1 với access_token và customer_id; token không lộ trong DB', async () => {
    await connectAndSync();
    const call = fake.calls.find((c) => c.method === 'GET' && c.path.endsWith('/messages'))!;
    expect(call.path).toBe(`/api/v1/pages/${PAGE}/conversations/${CONV}/messages`);
    expect(call.query.get('customer_id')).toBe('cust-uuid');
    expect(call.query.get('page_access_token')).toBeNull();
    const row = (await ctx.db.prepare('SELECT token_enc FROM pancake_pages').get()) as { token_enc: string };
    expect(row.token_enc).not.toContain(USER_TOKEN);
    const m = (await ctx.db.prepare('SELECT text FROM zalo_messages').all()) as { text: string }[];
    expect(m.map((x) => x.text)).toEqual(['còn size 3 không']);
  });
});

describe('thẻ, mẫu trả lời nhanh, meta hội thoại', () => {
  it('đồng bộ thẻ + mẫu (kèm chủ đề, ảnh) + nhân viên; gắn thẻ và người được gán vào hội thoại', async () => {
    await connectAndSync();
    expect((await listTags(ctx, ACC)).map((t) => [t.name, t.color, t.source])).toEqual([['VIP', '#ff0000', 'pancake'], ['BOOM HÀNG', '#000', 'pancake']]);
    const [qr] = await listQuickReplies(ctx, ACC);
    expect(qr).toMatchObject({ shortcut: 'stk', topic: 'STK', topicColor: '#cec700', text: 'Dạ STK: 123', source: 'pancake' });
    expect(qr!.parts[0]!.images).toEqual([{ url: 'https://img/qr.png', name: 'qr' }]);
    const ex = (await threadExtras(ctx, [await threadId()])).get(await threadId())!;
    expect(ex.tags.map((t) => t.name)).toEqual(['VIP']); // -11 là thẻ hệ thống Pancake: không có tên, không hiện
    expect(ex.pancake).toMatchObject({ assignees: [{ id: 'u-1', name: 'Huyền' }], unreadOnPancake: 2, lastSentBy: 'POS', hasPhone: true, adIds: ['ad9'] });
  });

  it('quét bù cập nhật thẻ đổi trên Pancake dù không có tin mới', async () => {
    await connectAndSync();
    fake.tags = [6];
    await svc.sweep(ACC);
    const ex = (await threadExtras(ctx, [await threadId()])).get(await threadId())!;
    expect(ex.tags.map((t) => t.name)).toEqual(['BOOM HÀNG']);
  });

  it('webhook conversation: ghi thẻ theo version, bỏ bản cũ', async () => {
    await connectAndSync();
    const secret = ((await ctx.db.prepare('SELECT webhook_secret FROM pancake_pages').get()) as { webhook_secret: string }).webhook_secret;
    await svc.webhook(secret, { event_type: 'conversation', page_id: PAGE, data: { conversation: { id: CONV, type: 'INBOX', tags: [6], assignee_ids: [], seen: true, version: 10 } } });
    await svc.webhook(secret, { event_type: 'conversation', page_id: PAGE, data: { conversation: { id: CONV, type: 'INBOX', tags: [5], version: 9 } } });
    const ex = (await threadExtras(ctx, [await threadId()])).get(await threadId())!;
    expect(ex.tags.map((t) => t.name)).toEqual(['BOOM HÀNG']);
    expect(ex.pancake!.assignees).toEqual([]);
  });

  it('đổi thẻ trong app: gắn/gỡ trên Pancake rồi mới ghi; thẻ lạ bị từ chối', async () => {
    await connectAndSync();
    const tags = await listTags(ctx, ACC);
    const boom = tags.find((t) => t.name === 'BOOM HÀNG')!.id;
    expect(await svc.setThreadTags(await threadId(), [boom])).toEqual({ ok: true });
    const posts = fake.calls.filter((c) => c.path.endsWith('/tags') && c.method === 'POST').map((c) => c.body);
    expect(posts).toEqual([{ action: 'add', tag_id: '6' }, { action: 'remove', tag_id: '5' }]);
    expect(await svc.setThreadTags(await threadId(), [99999])).toMatchObject({ ok: false, status: 400 });
  });
});

describe('page chỉ đọc', () => {
  it('nối chỉ đọc: kéo dữ liệu về, không gửi, không đổi thẻ, không đánh dấu đã đọc trên Pancake', async () => {
    expect(await svc.addUserPages([PAGE], null, { readOnly: true })).toMatchObject({ ok: true, added: [PAGE] });
    await svc.syncMeta(ACC);
    await svc.backfill(ACC);
    expect((await svc.list())[0]).toMatchObject({ readOnly: true });
    expect((await ctx.db.prepare('SELECT COUNT(*) AS n FROM zalo_messages').get() as { n: number }).n).toBe(1);
    const before = fake.calls.filter((c) => c.method !== 'GET').length;
    const vip = (await listTags(ctx, ACC)).find((t) => t.name === 'BOOM HÀNG')!;
    expect(await svc.setThreadTags(await threadId(), [vip.id])).toMatchObject({ ok: false, status: 403 });
    await svc.markReadRemote(await threadId());
    const id = ((await ctx.db.prepare('SELECT id FROM care_conversations').get()) as { id: number }).id;
    const { sendInConversation } = await import('../care/outbox.js');
    const res = await sendInConversation(ctx, getZaloManager(ctx), id, 'thử', 'manual', 'ro-req-0001');
    expect(res.body).toMatchObject({ ok: false });
    expect(fake.calls.filter((c) => c.method !== 'GET').length).toBe(before);
  });
});

describe('cổng agent', () => {
  const KEY = 'agent-key-0123456789abcdef';
  const app = () => new Hono().route('/api/hooks/agent', agentGatewayRoutes(ctx, { AIOS_AGENT_API_KEY: KEY }));
  const auth = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };

  it('không khoá -> tắt; sai khoá -> 401', async () => {
    const off = new Hono().route('/api/hooks/agent', agentGatewayRoutes(ctx, {}));
    expect((await off.request('/api/hooks/agent/threads')).status).toBe(404);
    expect((await app().request('/api/hooks/agent/threads', { headers: { authorization: 'Bearer sai' } })).status).toBe(401);
  });

  it('đọc hội thoại kèm thẻ, mẫu; gửi tin qua Pancake; requestId lặp không gửi trùng', async () => {
    await connectAndSync();
    const list = await (await app().request('/api/hooks/agent/threads', { headers: auth })).json() as any;
    expect(list.threads[0]).toMatchObject({ channel: 'pancake', customer: { name: 'Mai Anh' }, tags: [{ name: 'VIP' }] });
    const id = list.threads[0].id;
    const th = await (await app().request(`/api/hooks/agent/threads/${id}`, { headers: auth })).json() as any;
    expect(th.messages.map((m: any) => [m.from, m.text])).toEqual([['customer', 'còn size 3 không']]);
    const send = () => app().request(`/api/hooks/agent/threads/${id}/messages`, { method: 'POST', headers: auth, body: JSON.stringify({ text: 'Dạ còn ạ', requestId: 'req-00000001' }) });
    expect((await send()).status).toBe(403);
    ctx.db.prepare("UPDATE care_account_assignments SET dm_mode='suggest' WHERE account_id=?").run(ACC);
    expect((await send()).status).toBe(403);
    ctx.db.prepare("UPDATE care_account_assignments SET dm_mode='draft' WHERE account_id=?").run(ACC);
    expect((await send()).status).toBe(200);
    const again = await (await send()).json() as any;
    expect(again).toMatchObject({ ok: true, duplicate: true });
    expect(fake.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/messages'))).toHaveLength(1);
    const qr = await (await app().request(`/api/hooks/agent/quick-replies?account=${encodeURIComponent(ACC)}`, { headers: auth })).json() as any;
    expect(qr.quickReplies[0].shortcut).toBe('stk');
  });

  it('webhook ra có chữ ký HMAC', async () => {
    await connectAndSync();
    const id = ((await ctx.db.prepare('SELECT id FROM care_conversations').get()) as { id: number }).id;
    const got: { body: string; sig: string | null }[] = [];
    notifyAgent(ctx, id, { env: { AIOS_AGENT_API_KEY: KEY, AIOS_AGENT_WEBHOOK_URL: 'https://agent.example/hook' }, debounceMs: 0, fetch: (async (_u: string, init: RequestInit) => { got.push({ body: String(init.body), sig: new Headers(init.headers).get('x-aios-signature') }); return new Response('ok'); }) as any });
    const t = Date.now();
    while (!got.length && Date.now() - t < 2000) await new Promise((r) => setTimeout(r, 10));
    expect(got[0]!.sig).toBe(signBody(got[0]!.body, KEY));
    expect(JSON.parse(got[0]!.body)).toMatchObject({ event: 'message.created', conversation: { id, channel: 'pancake' } });
  });
});
