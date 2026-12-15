// Định tuyến theo page (agent SDK / GenBot), leo thang, khoá riêng từng agent, MCP chăm sóc + Pancake POS.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import type { NormalizedMessage } from '../zalo/types.js';
import { createCipher } from '../crypto.js';


const m = vi.hoisted(() => ({ role: vi.fn(), byId: vi.fn() }));
vi.mock('../bots/service.js', async (orig) => {
  const actual = await orig<typeof import('../bots/service.js')>();
  return { ...actual, runBotForRole: m.role, runBotById: m.byId };
});

const { runBotTurn } = await import('./bot.js');
const { ingestMessage } = await import('./ingest.js');
const { createAgent, setRoute, getRoute, setAgentCipherForTest } = await import('./agents.js');
const { agentGatewayRoutes, signBody } = await import('./agent-gateway.js');
const { PosClient } = await import('../pos/client.js');
const { setPosClientForTest, phonesIn, amountIn } = await import('../pos/service.js');
const { PancakeService } = await import('../pancake/service.js');

const REPLY = { ok: true, text: '{"action":"reply","text":"dạ ok"}', botName: 'B', botDbId: 'gb' };
const SHOP = '1328257103';
let ctx: ServerContext;
let seq = 0;

function msg(o: Partial<NormalizedMessage> = {}): NormalizedMessage {
  seq++;
  return { accountId: 'me', peerId: 'dm1', kind: 'dm', isSelf: false, extId: `e${seq}`, text: 'cho mình hỏi giá', msgKind: 'text', sentAtMs: Date.now() + seq, senderName: 'An', ...o };
}
const conv = async (peer = 'dm1', account = 'me') => ((await ctx.db.prepare('SELECT c.* FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.peer_id=? AND t.account_id=?').get(peer, account)) as any);
const acts = async (id: number) => ((await ctx.db.prepare('SELECT kind FROM care_activity WHERE conversation_id=? ORDER BY id').all(id)) as { kind: string }[]).map((a) => a.kind);

const hooks: { url: string; body: string; sig: string | null }[] = [];
beforeEach(async () => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  setAgentCipherForTest(createCipher('test-key'));
  m.role.mockReset(); m.byId.mockReset(); seq = 0; hooks.length = 0;
  m.byId.mockResolvedValue(REPLY); m.role.mockResolvedValue(REPLY);
  ctx = { db: openDb(':memory:'), dataDir: `/tmp/ag${Math.random()}`, log: () => {} };
  await ctx.db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('me','Page A'), ('other','Page B')").run();
  ctx.db.prepare('INSERT INTO bots(id,name,role,bot_id,base_url,key_cipher,key_last4,max_runs_day,paused) VALUES (@id,@name,@role,@bot_id,@base_url,@key_cipher,@key_last4,@max_runs_day,@paused)').run({ id: 'gb', name: 'GenBot khó', role: 'cskh', bot_id: 'g-gb', base_url: 'http://127.0.0.1:8800', key_cipher: createCipher('k').encrypt('secret-key-abcd'), key_last4: 'abcd', max_runs_day: 50, paused: 0 });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => { hooks.push({ url: String(url), body: String(init.body), sig: new Headers(init.headers).get('x-aios-signature') }); return new Response('ok'); }));
});
afterEach(() => { vi.unstubAllGlobals(); setPosClientForTest(null); });

const waitHook = async () => { const t = Date.now(); while (!hooks.length && Date.now() - t < 4000) await new Promise((r) => setTimeout(r, 20)); };

describe('định tuyến theo page', () => {
  it('page giao agent SDK: không gọi GenBot, báo webhook có chữ ký bằng khoá riêng của agent', async () => {
    const { agent, key } = await createAgent(ctx, { name: 'CSKH nhanh', webhookUrl: 'https://agent.example/hook' });
    await setRoute(ctx, 'me', { engine: 'sdk', agentId: agent.id, escalateBotId: 'gb', escalateKeywords: ['đổi trả'], posShopId: null });
    await ingestMessage(ctx, msg());
    const c = await conv();
    expect(await runBotTurn(ctx, c.id, { manual: false })).toMatchObject({ ok: true, action: 'skip', reason: expect.stringContaining('CSKH nhanh') });
    expect(m.byId).not.toHaveBeenCalled();
    expect(m.role).not.toHaveBeenCalled();
    await waitHook();
    expect(hooks[0]!.url).toBe('https://agent.example/hook');
    expect(hooks[0]!.sig).toBe(signBody(hooks[0]!.body, key));
    expect(JSON.parse(hooks[0]!.body)).toMatchObject({ agentId: agent.id, conversation: { id: c.id, handledBy: 'sdk', escalation: null } });
    expect(await acts(c.id)).toContain('agent-notify');
  });

  it('tin khách có từ khoá leo thang: chuyển thẳng bot GenBot nhận ca khó, giữ 24 giờ', async () => {
    const { agent } = await createAgent(ctx, { name: 'A', webhookUrl: 'https://agent.example/hook' });
    await setRoute(ctx, 'me', { engine: 'sdk', agentId: agent.id, escalateBotId: 'gb', escalateKeywords: ['đổi trả'], posShopId: null });
    await ingestMessage(ctx, msg({ text: 'em muốn DOI TRA hàng' }));
    const c = await conv();
    expect(await runBotTurn(ctx, c.id, { manual: false })).toMatchObject({ ok: true, action: 'reply' });
    expect(m.byId).toHaveBeenCalledWith(ctx, 'gb', expect.anything(), expect.anything(), expect.anything());
    expect((await conv()).escalated_at).toBeTruthy();
    // Tin sau đó vẫn ở GenBot, không báo agent.
    await ingestMessage(ctx, msg({ text: 'bao giờ có hàng mới' }));
    await runBotTurn(ctx, c.id, { manual: false });
    expect(m.byId).toHaveBeenCalledTimes(2);
    expect(hooks).toHaveLength(0);
  });

  it('page GenBot (mặc định) chạy như cũ; agent chưa có webhook thì bỏ qua và ghi lý do', async () => {
    await ingestMessage(ctx, msg());
    expect(await runBotTurn(ctx, (await conv()).id, { manual: false })).toMatchObject({ ok: true, action: 'reply' });
    const { agent } = await createAgent(ctx, { name: 'Chưa webhook' });
    await setRoute(ctx, 'me', { engine: 'sdk', agentId: agent.id, escalateBotId: null, escalateKeywords: [], posShopId: null });
    await ingestMessage(ctx, msg({ text: 'còn hàng không' }));
    expect(await runBotTurn(ctx, (await conv()).id, { manual: false })).toMatchObject({ ok: false, reason: expect.stringContaining('chưa có webhook') });
    expect(await getRoute(ctx, 'me')).toMatchObject({ engine: 'sdk', agentId: agent.id });
  });
});

describe('cổng agent với khoá riêng', () => {
  const app = () => new Hono().route('/api/hooks/agent', agentGatewayRoutes(ctx, {}));
  const h = (key: string) => ({ authorization: `Bearer ${key}`, 'content-type': 'application/json' });

  it('mỗi agent chỉ thấy page của mình; chuyển ca sang GenBot', async () => {
    expect((await app().request('/api/hooks/agent/threads')).status).toBe(404); // chưa có agent nào: cổng tắt
    const a = await createAgent(ctx, { name: 'A' });
    const b = await createAgent(ctx, { name: 'B' });
    await setRoute(ctx, 'me', { engine: 'sdk', agentId: a.agent.id, escalateBotId: 'gb', escalateKeywords: [], posShopId: null });
    await setRoute(ctx, 'other', { engine: 'sdk', agentId: b.agent.id, escalateBotId: null, escalateKeywords: [], posShopId: null });
    await ingestMessage(ctx, msg());
    await ingestMessage(ctx, msg({ accountId: 'other', peerId: 'dm2' }));
    const mine = (await conv()).id;
    const list = await (await app().request('/api/hooks/agent/threads', { headers: h(a.key) })).json() as any;
    expect(list.threads.map((t: any) => t.id)).toEqual([mine]);
    expect((await app().request(`/api/hooks/agent/threads/${mine}`, { headers: h(b.key) })).status).toBe(404);
    expect((await app().request('/api/hooks/agent/threads', { headers: h('aios_ag_sai') })).status).toBe(401);
    const esc = await app().request(`/api/hooks/agent/threads/${mine}/escalate`, { method: 'POST', headers: h(a.key), body: JSON.stringify({ reason: 'khách khiếu nại' }) });
    expect(await esc.json()).toMatchObject({ handledBy: 'genbot', escalation: { reason: expect.stringContaining('khách khiếu nại') } });
    // Đổi khoá: khoá cũ hết hiệu lực.
    const { rotateAgentKey } = await import('./agents.js');
    const rotated = await rotateAgentKey(ctx, a.agent.id);
    expect((await app().request('/api/hooks/agent/threads', { headers: h(a.key) })).status).toBe(401);
    expect((await app().request('/api/hooks/agent/threads', { headers: h(rotated!.key) })).status).toBe(200);
  });

  it('nháp theo mẫu kèm ảnh mẫu; mẫu của page khác bị từ chối; ảnh mẫu tải được qua AIOS', async () => {
    const { loadDraftImages } = await import('./quick-reply-media.js');
    const a = await createAgent(ctx, { name: 'A' });
    await setRoute(ctx, 'me', { engine: 'sdk', agentId: a.agent.id, escalateBotId: null, escalateKeywords: [], posShopId: null });
    await ingestMessage(ctx, msg());
    const id = (await conv()).id;
    const parts = (url: string) => JSON.stringify([{ text: 'Dạ em gửi STK', images: [{ url, name: 'qr.png' }, { url: 'http://khong-an-toan/x.png', name: 'x' }], files: [] }]);
    const mine = Number((await ctx.db.prepare("INSERT INTO care_quick_replies (account_id, source, ext_id, shortcut, text, parts_json) VALUES ('me','pancake','q1','cty','Dạ em gửi STK',?)").run(parts('https://content.pancake.vn/qr.png'))).lastInsertRowid);
    const theirs = Number((await ctx.db.prepare("INSERT INTO care_quick_replies (account_id, source, ext_id, shortcut, text, parts_json) VALUES ('other','pancake','q2','cty','khác',?)").run(parts('https://content.pancake.vn/b.png'))).lastInsertRowid);
    const post = (path: string, body: unknown) => app().request(`/api/hooks/agent/threads/${id}${path}`, { method: 'POST', headers: h(a.key), body: JSON.stringify(body) });
    expect((await post('/drafts', { text: 'x', quickReplyId: theirs })).status).toBe(404);
    expect((await post('/quick-reply', { quickReplyId: theirs, requestId: 'req-12345678' })).status).toBe(404);
    expect((await post('/drafts', { text: 'Dạ em gửi STK, đơn 599k', quickReplyId: mine })).status).toBe(200);
    const d = (await ctx.db.prepare("SELECT text, images_json FROM care_drafts WHERE conversation_id=? AND status='open'").get(id)) as any;
    const imgs = JSON.parse(d.images_json);
    // Chỉ nhận URL https; ảnh xem qua đường của AIOS.
    expect(imgs).toEqual([{ slug: `qr:${mine}:0`, name: 'qr.png', url: `/api/care/quick-replies/${mine}/images/0` }]);
    const png = vi.fn(async () => new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'content-type': 'image/png' } }));
    const out = await loadDraftImages(ctx, imgs, png as never);
    expect(out.errors).toEqual([]);
    expect(out.files[0]).toMatchObject({ filename: `mau-${mine}-1.png` });
    expect(png).toHaveBeenCalledWith('https://content.pancake.vn/qr.png', expect.anything());
    const html = vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }));
    expect((await loadDraftImages(ctx, [{ slug: `qr:${theirs}:0`, name: 'b', url: '' }], html as never)).errors[0]).toContain('không phải ảnh');
  });

  it('MCP chăm sóc: chỉ công cụ care/pos; tra đơn theo SĐT khách gõ; không đọc đơn người khác', async () => {
    const posCalls: URL[] = [];
    const ORDER = (id: number, phone: string) => ({ id, display_id: id, status: 2, total_price: 300000, money_to_collect: 300000, inserted_at: '2026-12-10T08:00:00', bill_phone_number: phone, shipping_address: { full_name: 'An', phone_number: phone, full_address: 'HN' }, items: [{ quantity: 1, variation_info: { name: 'Sữa', retail_price: 300000 } }], partner: { extend_code: 'GHN123', partner_status: 'delivering' } });
    setPosClientForTest(new PosClient((async (u: URL) => {
      posCalls.push(u);
      if (u.pathname === `/api/v1/shops/${SHOP}`) return Response.json({ success: true, shop: { id: SHOP, name: 'CherriBe' } });
      if (u.pathname.endsWith('/orders')) return Response.json({ success: true, data: u.searchParams.get('search') === '0912345678' ? [ORDER(1, '0912345678')] : [] });
      if (u.pathname.endsWith('/orders/2')) return Response.json({ success: true, data: ORDER(2, '0988000111') });
      return Response.json({ success: true, data: [] });
    }) as any));
    // Dịch vụ Pancake của ctx đọc token tài khoản (POS dùng chung token này).
    const { getPancake } = await import('../pancake/service.js');
    getPancake(ctx, { cipher: createCipher('test-key'), env: { PANCAKE_USER_ACCESS_TOKEN: 'user-token-abcdef123456' } });
    const { addShop } = await import('../pos/service.js');
    expect(await addShop(ctx, { shopId: SHOP })).toMatchObject({ ok: true, shop: { name: 'CherriBe', authMode: 'user' } });
    const a = await createAgent(ctx, { name: 'A' });
    await setRoute(ctx, 'me', { engine: 'sdk', agentId: a.agent.id, escalateBotId: null, escalateKeywords: [], posShopId: SHOP, posAccess: 'extended' });
    await ingestMessage(ctx, msg({ text: 'đơn của em tới đâu rồi, sđt 0912.345.678' }));
    const id = (await conv()).id;
    const rpc = async (method: string, params?: unknown) => (await (await app().request('/api/hooks/agent/mcp', { method: 'POST', headers: h(a.key), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json() as any).result;
    const names = (await rpc('tools/list')).tools.map((t: any) => t.name);
    expect(names).toEqual(['care_thread', 'pos_customer', 'pos_orders', 'pos_order', 'pos_payment', 'pos_products']);
    const orders = (await rpc('tools/call', { name: 'pos_orders', arguments: { conversationId: id } })).structuredContent;
    expect(orders).toMatchObject({ found: true, phones: ['0912345678'], orders: [{ code: '1', status: 'Đã gửi hàng', trackingCode: 'GHN123', items: [{ name: 'Sữa', quantity: 1 }] }] });
    expect(posCalls.every((u) => u.searchParams.get('access_token') === 'user-token-abcdef123456')).toBe(true);
    // Khách gửi bill: đơn chưa ghi cọc thì not_recorded, nói rõ shop chưa nối sao kê.
    const pay = (await rpc('tools/call', { name: 'pos_payment', arguments: { conversationId: id, amount: 300000 } })).structuredContent;
    expect(pay).toMatchObject({ verdict: 'not_recorded', bankFeed: 'none', orders: [{ code: '1', prepaid: 0, remaining: 300000 }] });
    expect(pay.caveat).toContain('chưa nối sao kê');
    const foreign = (await rpc('tools/call', { name: 'pos_order', arguments: { conversationId: id, orderId: '2' } })).structuredContent;
    expect(foreign).toMatchObject({ found: false, reason: expect.stringContaining('không thuộc') });
    // Agent khác không gọi được công cụ trên hội thoại này.
    const b = await createAgent(ctx, { name: 'B' });
    const res = await (await app().request('/api/hooks/agent/mcp', { method: 'POST', headers: h(b.key), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'pos_orders', arguments: { conversationId: id } } }) })).json() as any;
    expect(res.result.isError).toBe(true);
    await setRoute(ctx, 'me', { engine: 'sdk', agentId: a.agent.id, escalateBotId: null, escalateKeywords: [], posShopId: SHOP });
    expect((await getRoute(ctx, 'me')).posAccess).toBe('products');
    const before = posCalls.length;
    for (const name of ['pos_customer', 'pos_orders', 'pos_order', 'pos_payment']) {
      const denied = await rpc('tools/call', { name, arguments: { conversationId: id, ...(name === 'pos_order' && { orderId: '1' }) } });
      expect(denied.isError).toBe(true);
      expect(JSON.stringify(denied)).toContain('chỉ được đọc sản phẩm');
    }
    expect(posCalls).toHaveLength(before);
    const products = await rpc('tools/call', { name: 'pos_products', arguments: { conversationId: id, q: 'áo' } });
    expect(products.structuredContent.items).toEqual([]);
    expect(posCalls.at(-1)?.pathname).toContain('/products/variations');
  });
});

describe('POS và token', () => {
  it('nhận SĐT Việt Nam viết nhiều kiểu', () => {
    expect(phonesIn('sdt 0912.345.678 hoặc +84 988 000 111, mã 123456')).toEqual(['0912345678', '0988000111']);
  });

  it('token tài khoản lưu trong AIOS được ưu tiên hơn .env, không lộ trong settings', async () => {
    const fetchFn = vi.fn(async () => Response.json({ success: true, categorized: { activated: [], inactivated: [] } }));
    const { PancakeClient } = await import('../pancake/client.js');
    const svc = new PancakeService(ctx, { client: new PancakeClient({ fetch: fetchFn as any, gapMs: 0, sleep: async () => {} }), cipher: createCipher('test-key'), env: { PANCAKE_USER_ACCESS_TOKEN: 'env-token-0000000001' } });
    expect(svc.userTokenStatus()).toEqual({ source: 'env', last4: '0001' });
    expect(await svc.saveUserToken('saved-token-abcdefghijklmn')).toEqual({ ok: true });
    expect(svc.userToken()).toBe('saved-token-abcdefghijklmn');
    expect(svc.userTokenStatus()).toEqual({ source: 'saved', last4: 'klmn' });

    expect(ctx.db.prepare('SELECT value FROM settings WHERE key=?').pluck().get('pancake.userToken')).not.toContain('saved-token');
    await svc.saveUserToken(null);
    expect(svc.userTokenStatus().source).toBe('env');
  });
});

describe('đọc số tiền trên bill', () => {
  it('amountIn', () => {
    expect(amountIn('Bill VCB thành công 300.000 VND lúc 19:20')).toBe(300000);
    expect(amountIn('số tiền 1,160,000đ')).toBe(1160000);
    expect(amountIn('cọc 300k nha')).toBe(300000);
    expect(amountIn('không có số')).toBeNull();
  });
});
