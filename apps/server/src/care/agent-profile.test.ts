// Hồ sơ agent ngoài (lời dặn, mục kiến thức, nhóm chặn) và lịch sử chạy AI: quản trị sửa/xem, agent đọc/ghi qua cổng.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { createCipher } from '../crypto.js';
import { createAgent, setAgentCipherForTest } from './agents.js';
import { agentGatewayRoutes } from './agent-gateway.js';
import { careAgentAdminRoutes } from './agent-admin-routes.js';
import { agentRunnerRoutes, runnerSecret } from './agent-runner.js';
import { setRoute } from './agents.js';

let ctx: ServerContext;
const admin = () => new Hono().route('/api/care-agents', careAgentAdminRoutes(ctx, {}));
const gw = () => new Hono().route('/api/hooks/agent', agentGatewayRoutes(ctx, {}));
const J = { 'content-type': 'application/json' };
const bearer = (key: string) => ({ authorization: `Bearer ${key}`, ...J });
const call = async (app: Hono, path: string, init: RequestInit = {}) => {
  const res = await app.request(path, init);
  return { status: res.status, body: (await res.json()) as any };
};

beforeEach(async () => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  setAgentCipherForTest(createCipher('test-key'));
  ctx = { db: openDb(':memory:'), dataDir: `/tmp/agp${Math.random()}`, log: () => {} };
});
afterEach(() => vi.unstubAllGlobals());

describe('hồ sơ agent', () => {
  it('tạo agent SDK cùng system prompt, không nhận webhook riêng', async () => {
    const post = (body: object) => call(admin(), '/api/care-agents/agents', { method: 'POST', headers: J, body: JSON.stringify(body) });
    const { body, status } = await post({ name: 'Closet', instructions: 'Tư vấn theo bảng size.' });
    expect(status).toBe(201);
    expect(body.agent).toMatchObject({ builtin: true, accountIds: [] });
    const profile = (await call(gw(), '/api/hooks/agent/profile', { headers: bearer(body.key) })).body.profile;
    expect(profile).toMatchObject({ instructions: 'Tư vấn theo bảng size.', docs: [] });
    expect((await post({ name: 'External', webhookUrl: 'https://example.org' })).status).toBe(400);
    expect((await call(admin(), '/api/care-agents/agents/' + body.agent.id, {
      method: 'PATCH', headers: J, body: JSON.stringify({ webhookUrl: 'https://example.org' }),
    })).status).toBe(400);
  });

  it('chưa có hồ sơ: agent nhận null (dùng bộ mặc định); sửa trên AIOS thì agent đọc được, agent khác không thấy', async () => {
    const a = await createAgent(ctx, { name: 'A', webhookUrl: 'https://a.example/aios' });
    const b = await createAgent(ctx, { name: 'B', webhookUrl: null });
    expect((await call(gw(), '/api/hooks/agent/profile', { headers: bearer(a.key) })).body.profile).toBeNull();
    expect((await call(admin(), `/api/care-agents/agents/${a.agent.id}/profile`)).body.profile.configured).toBe(false);

    const group = { id: 'sk', label: 'Sức khoẻ', categories: ['TPCN'], productKeywords: ['vitamin'], messageKeywords: ['siro ho'] };
    expect((await call(admin(), `/api/care-agents/agents/${a.agent.id}/profile`, { method: 'PUT', headers: J, body: JSON.stringify({ instructions: 'Xưng em.', restricted: [group] }) })).status).toBe(200);
    const doc = (await call(admin(), `/api/care-agents/agents/${a.agent.id}/docs`, { method: 'POST', headers: J, body: JSON.stringify({ title: 'Đổi trả', body: '### Đổi size\n3 ngày' }) })).body.doc;
    await call(admin(), `/api/care-agents/agents/${a.agent.id}/docs/${doc.id}`, { method: 'PATCH', headers: J, body: JSON.stringify({ body: '### Đổi size\n5 ngày' }) });

    const p = (await call(gw(), '/api/hooks/agent/profile', { headers: bearer(a.key) })).body.profile;
    expect(p).toMatchObject({ instructions: 'Xưng em.', restricted: [group], docs: [{ id: doc.id, title: 'Đổi trả', body: '### Đổi size\n5 ngày' }] });
    expect((await call(gw(), '/api/hooks/agent/profile', { headers: bearer(b.key) })).body.profile).toBeNull();
    // Agent B không sửa được mục của A qua đường quản trị của B.
    expect((await call(admin(), `/api/care-agents/agents/${b.agent.id}/docs/${doc.id}`, { method: 'DELETE' })).status).toBe(404);

    // Về mặc định: xoá hồ sơ và mục, agent quay lại null.
    await call(admin(), `/api/care-agents/agents/${a.agent.id}/profile`, { method: 'DELETE' });
    expect((await call(gw(), '/api/hooks/agent/profile', { headers: bearer(a.key) })).body.profile).toBeNull();
    expect((await call(admin(), `/api/care-agents/agents/${a.agent.id}/profile`)).body.docs).toEqual([]);
  });

  it('nạp bộ mặc định: gọi /defaults của agent có chữ ký, thay hồ sơ cũ', async () => {
    const a = await createAgent(ctx, { name: 'A', webhookUrl: 'https://a.example/aios' });
    await call(admin(), `/api/care-agents/agents/${a.agent.id}/docs`, { method: 'POST', headers: J, body: JSON.stringify({ title: 'Cũ', body: 'x' }) });
    const seen: { url: string; sig: string | null }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      seen.push({ url: String(url), sig: new Headers(init.headers).get('x-aios-signature') });
      return Response.json({ instructions: 'Lời dặn gốc', restricted: [], docs: [{ title: 'A · Khiếu nại', body: 'aa' }, { title: 'B · Đơn', body: 'bb' }] });
    }));
    const r = await call(admin(), `/api/care-agents/agents/${a.agent.id}/profile/import`, { method: 'POST' });
    expect(r).toMatchObject({ status: 200, body: { docs: 2 } });
    expect(seen[0]?.url).toBe('https://a.example/defaults');
    expect(seen[0]?.sig).toMatch(/^sha256=/);
    const p = (await call(admin(), `/api/care-agents/agents/${a.agent.id}/profile`)).body;
    expect(p.profile).toMatchObject({ configured: true, instructions: 'Lời dặn gốc' });
    expect(p.docs.map((d: any) => d.title)).toEqual(['A · Khiếu nại', 'B · Đơn']);
  });
});

describe('lịch sử chạy AI', () => {
  it('agent ghi lượt chạy; quản trị xem danh sách (không kèm chi tiết) và chi tiết từng lượt; lọc theo kết quả', async () => {
    const a = await createAgent(ctx, { name: 'A', webhookUrl: null });
    const long = 'x'.repeat(9000);
    const log = (v: object) => call(gw(), '/api/hooks/agent/runs', { method: 'POST', headers: bearer(a.key), body: JSON.stringify(v) });
    expect((await log({
      kind: 'simulate', action: 'reply', outcome: 'giả lập, không gửi', model: 'anthropic:m', reason: 'báo giá', replyText: 'Dạ 649k ạ',
      input: [{ from: 'customer', text: 'giá bao nhiêu' }],
      steps: [{ tool: 'tim_san_pham', input: { q: 'áo dài' }, output: { ketQua: [{ ten: 'Áo', moTa: long }] } }, { tool: 'tra_loi', input: { text: 'Dạ 649k ạ' } }],
      usage: { inputTokens: 1200, outputTokens: 80 }, durationMs: 4200,
    })).status).toBe(200);
    await log({ kind: 'live', action: 'handoff', reason: 'chặn', blocked: { label: 'Sức khoẻ', via: 'tin-khach', match: 'vitamin' }, durationMs: 0 });
    // Lượt thật phải thuộc hội thoại agent được đụng vào.
    expect((await log({ kind: 'live', conversationId: 999, action: 'reply', durationMs: 1 })).status).toBe(404);

    const list = (await call(admin(), `/api/care-agents/agents/${a.agent.id}/runs`)).body.runs;
    expect(list.map((r: any) => r.action)).toEqual(['handoff', 'reply']);
    expect(list[0]).toMatchObject({ kind: 'live', blocked: { match: 'vitamin' } });
    expect(list[1].steps).toBeUndefined();
    expect((await call(admin(), `/api/care-agents/agents/${a.agent.id}/runs?action=reply`)).body.runs).toHaveLength(1);

    const run = (await call(admin(), `/api/care-agents/agents/${a.agent.id}/runs/${list[1].id}`)).body.run;
    expect(run).toMatchObject({ model: 'anthropic:m', usage: { inputTokens: 1200 }, durationMs: 4200, input: [{ from: 'customer', text: 'giá bao nhiêu' }] });
    expect(run.steps).toHaveLength(2);
    const kept = run.steps[0].output.ketQua[0].moTa as string;
    expect(kept.length).toBeLessThan(4100); // kết quả công cụ dài bị cắt bớt khi lưu
    expect(kept).toContain('…(+5000 ký tự)');

    // Agent khác không xem được lượt của A.
    const b = await createAgent(ctx, { name: 'B', webhookUrl: null });
    expect((await call(admin(), `/api/care-agents/agents/${b.agent.id}/runs/${list[1].id}`)).status).toBe(404);
  });
});

describe('agent có sẵn (một tiến trình chạy nhiều agent)', () => {
  const runner = () => new Hono().route('/api/hooks/runner', agentRunnerRoutes(ctx));
  it('tạo agent có sẵn: webhook trỏ về tiến trình có sẵn; runner lấy được khoá bằng mã bí mật, sai mã thì 401', async () => {
    const a = (await call(admin(), '/api/care-agents/agents', { method: 'POST', headers: J, body: JSON.stringify({ name: 'Shop mỹ phẩm', builtin: true }) })).body;
    expect(a.agent).toMatchObject({ builtin: true, webhookUrl: `http://127.0.0.1:8889/a/${a.agent.id}/aios` });
    await createAgent(ctx, { name: 'Tự code', webhookUrl: 'https://x.example/hook' });
    const off = (await call(admin(), '/api/care-agents/agents', { method: 'POST', headers: J, body: JSON.stringify({ name: 'Tắt', builtin: true }) })).body.agent;
    await call(admin(), `/api/care-agents/agents/${off.id}`, { method: 'PATCH', headers: J, body: JSON.stringify({ enabled: false }) });

    expect((await call(runner(), '/api/hooks/runner/agents', { headers: { authorization: 'Bearer sai' } })).status).toBe(401);
    const list = (await call(runner(), '/api/hooks/runner/agents', { headers: { authorization: `Bearer ${runnerSecret(ctx.dataDir)}` } })).body.agents;
    expect(list).toEqual([{ id: a.agent.id, name: 'Shop mỹ phẩm', key: a.key }]); // không có agent tự code, không có agent tắt
  });

  it('tra sản phẩm theo page: chỉ page được giao cho agent, page phải nối cửa hàng POS', async () => {
    await ctx.db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('pk:1','Shop 1'), ('pk:2','Shop 2')").run();
    const a = await createAgent(ctx, { name: 'A', webhookUrl: null });
    await setRoute(ctx, 'pk:1', { engine: 'sdk', agentId: a.agent.id, escalateBotId: null, escalateKeywords: [], posShopId: null });
    const get = (acc: string) => call(gw(), `/api/hooks/agent/products?account=${acc}&q=ao`, { headers: bearer(a.key) });
    expect((await get('pk:2')).status).toBe(403);
    const r = await get('pk:1');
    expect(r.status).toBe(400);
    expect(r.body.error).toContain('chưa nối cửa hàng POS');
  });
});

it('lưu phân công và chế độ cùng lúc, giữ nguyên khi agent không tồn tại', async () => {
  ctx.db.prepare("INSERT INTO zalo_accounts (id,label,channel) VALUES ('pk:1','Shop','pancake')").run();
  const { agent } = await createAgent(ctx, { name: 'Shop', builtin: true });
  const put = (agentId: string, mode: string) => call(admin(), '/api/care-agents/routes/pk:1', {
    method: 'PUT', headers: J,
    body: JSON.stringify({
      engine: 'sdk', agentId, escalateBotId: null, escalateKeywords: [], posShopId: null,
      assignment: { dm: { botId: null, mode }, group: { botId: null, mode: 'off', dailyCap: 20 } },
    }),
  });
  expect((await put(agent.id, 'draft')).status).toBe(200);
  expect((await put('missing', 'on')).status).toBe(400);
  const { body } = await call(admin(), '/api/care-agents/routes');
  expect(body.routes['pk:1']).toMatchObject({ engine: 'sdk', agentId: agent.id });
  expect(body.direct['pk:1'].mode).toBe('draft');
});

it('chỉ sửa quyền POS của page thuộc agent, hoàn tác cả lần lưu nếu page đã chuyển', async () => {
  ctx.db.exec("INSERT INTO zalo_accounts (id,label) VALUES ('p1','A'),('p2','B'); INSERT INTO pos_shops (shop_id) VALUES ('123')");
  const { agent } = await createAgent(ctx, { name: 'A', builtin: true });
  const other = await createAgent(ctx, { name: 'B', builtin: true });
  for (const a of [agent, other.agent]) {
    await setRoute(ctx, a.id === agent.id ? 'p1' : 'p2', {
      engine: 'sdk', agentId: a.id, escalateKeywords: ['sale'], escalateBotId: null, posShopId: null,
    });
  }
  const save = (body: unknown) => call(admin(), '/api/care-agents/agents/' + agent.id + '/pos', {
    method: 'PUT', headers: J, body: JSON.stringify(body),
  });
  const read = async () => (await call(admin(), '/api/care-agents/routes')).body.routes.p1;
  const grant = { accountId: 'p1', posShopId: '123', posAccess: 'products' };
  expect((await save([grant])).status).toBe(200);
  expect(await read()).toMatchObject({ engine: 'sdk', agentId: agent.id, escalateKeywords: ['sale'], posAccess: 'products', posShopId: '123' });
  expect((await save([{ ...grant, posAccess: 'extended' }, { ...grant, accountId: 'p2' }])).status).toBe(409);
  expect((await read()).posAccess).toBe('products');
  expect((await save([{ ...grant, posShopId: 'missing' }])).status).toBe(409);
  expect((await save([{ ...grant, engine: 'genbot' }])).status).toBe(400);
  expect((await save([{ ...grant, posAccess: 'extended' }])).status).toBe(200);
  expect((await read()).posAccess).toBe('extended');
  expect((await save([{ accountId: 'p1', posShopId: null }])).status).toBe(200);
  expect((await read()).posShopId).toBeNull();
});
