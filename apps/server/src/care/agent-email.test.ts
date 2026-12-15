import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { getConnectionsService } from '../connections/service.js';
import { agentGatewayRoutes } from './agent-gateway.js';
import { careAgentAdminRoutes } from './agent-admin-routes.js';
import { createAgent, getAgent, setAgentCipherForTest, setRoute } from './agents.js';

const from = 'shop@example.com';
const to = 'khach@example.com';
const mockSend = vi.fn(async () => Response.json({ id: 'm1' }));
beforeEach(() => {
  setAgentCipherForTest(createCipher('test'));
  vi.stubGlobal('fetch', mockSend.mockClear());
});
afterEach(() => { setAgentCipherForTest(null); vi.unstubAllGlobals(); });

async function setup() {
  const db = openDb(':memory:');
  const ctx = { db, dataDir: '/tmp', log: () => {} };
  const svc = getConnectionsService(ctx, { cipher: createCipher('test') });
  const c = (await svc.create({ connectorId: 'resend', fields: { from, apiKey: 're_test' }, perm: 'full' })).connection;
  const { agent, key } = await createAgent(ctx, { name: 'Bán hàng', builtin: true });
  const other = await createAgent(ctx, { name: 'Page khác', builtin: true });
  db.exec(`
    INSERT INTO zalo_accounts (id,label,send_enabled) VALUES ('z','shop',1);
    INSERT INTO zalo_threads (id,account_id,peer_id,kind) VALUES (1,'z','khach','dm');
    INSERT INTO care_conversations (id,thread_id) VALUES (2,1);
    INSERT INTO zalo_messages (id,account_id,thread_id,ext_id,sender,text,sent_at) VALUES
      (1,'z',1,'m1','customer','old@example.com',datetime('now','-2 minutes')),
      (2,'z',1,'m2','operator','old@example.com',datetime('now','-1 minute')),
      (3,'z',1,'m3','customer','Gửi bảng giá qua email giúp mình: ${to}.',datetime('now'));
  `);
  await setRoute(ctx, 'z', { engine: 'sdk', agentId: agent.id, escalateBotId: null, escalateKeywords: [], posShopId: null });
  const app = new Hono().route('/admin', careAgentAdminRoutes(ctx, {})).route('/agent', agentGatewayRoutes(ctx, {}));
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${key}` };
  const assign = (emailConnectionId: string | null) => app.request('/admin/agents/' + agent.id, {
    method: 'PATCH', headers, body: JSON.stringify({ emailConnectionId }),
  });
  const target = async () => (await (await app.request('/agent/threads/2', { headers })).json() as { email: unknown }).email;
  const post = (changes: object = {}, token = key) => app.request('/agent/threads/2/email', {
    method: 'POST', headers: { ...headers, authorization: `Bearer ${token}` },
    body: JSON.stringify({ messageId: 3, connectionId: c.id, to, subject: 'Bảng giá', text: 'Bảng giá của shop', ...changes }),
  });
  return { db, ctx, svc, c, agent, other, assign, target, post };
}

it('SDK chỉ gửi qua tài khoản được gán, đúng page và đúng email khách vừa cung cấp', async () => {
  const { db, ctx, svc, c, agent, other, assign, target, post } = await setup();
  expect(await target()).toBeNull();
  expect((await post()).status).toBe(403);
  expect((await assign('missing')).status).toBe(400);
  expect((await assign(c.id)).status).toBe(200);
  expect(await target()).toEqual({ connectionId: c.id, messageId: 3, to });
  expect((await post({}, other.key)).status).toBe(404);
  expect((await post({}, 'invalid')).status).toBe(401);
  expect((await post({ to: 'old@example.com' })).status).toBe(403);
  expect((await post({ connectionId: 'other' })).status).toBe(403);
  expect((await post({ messageId: 2 })).status).toBe(403);
  expect((await post({ from: 'fake@example.com' })).status).toBe(400);
  expect(mockSend).not.toHaveBeenCalled();
  expect(await (await post()).json()).toEqual({ ok: true, duplicate: false });
  expect(await (await post()).json()).toEqual({ ok: true, duplicate: true });
  expect(db.prepare("SELECT count(*) FROM care_activity WHERE kind='email-sent'").pluck().get()).toBe(1);
  expect(mockSend).toHaveBeenCalledOnce();
  expect(svc.calls(c.id)[0]).toMatchObject({ by: 'sdk:' + agent.id, ok: true });
  await svc.remove(c.id);
  expect((await getAgent(ctx, agent.id))?.emailConnectionId).toBeNull();
  expect(await target()).toBeNull();
  db.close();
});

it('SDK kiểm tra lại khi tắt quyền, nháp, chuyển ca, từ chối nhận tin, nhiều địa chỉ hay có tin mới', async () => {
  const { db, svc, c, assign, target, post } = await setup();
  await assign(c.id);
  await svc.update(c.id, { perm: 'draft' });
  expect((await post()).status).toBe(403);
  await svc.update(c.id, { perm: 'full', blockedTools: ['send_email'] });
  expect((await post()).status).toBe(403);
  await svc.update(c.id, { blockedTools: [] });
  for (const sql of [
    "UPDATE care_conversations SET ai_mode_override='suggest'",
    "UPDATE care_conversations SET ai_mode_override='observe'",
    'UPDATE care_conversations SET needs_human=1',
    "UPDATE care_conversations SET escalated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')",
    'UPDATE zalo_accounts SET send_enabled=0',
    "INSERT INTO zalo_optouts(account_id,thread_id) VALUES ('z',1)",
    "UPDATE zalo_threads SET kind='group'",
    "UPDATE zalo_messages SET text='a@example.com b@example.com' WHERE id=3",
    "UPDATE zalo_messages SET sender='operator' WHERE id=3",
  ]) {
    db.exec('SAVEPOINT test; ' + sql);
    expect(await target(), sql).toBeNull();
    expect((await post()).status, sql).toBe(403);
    db.exec('ROLLBACK TO test; RELEASE test');
  }
  db.exec("INSERT INTO zalo_messages(account_id,thread_id,ext_id,sender,text,sent_at) VALUES ('z',1,'m4','customer','khoan đã',datetime('now','+1 minute'))");
  expect((await post()).status).toBe(403);
  expect(mockSend).not.toHaveBeenCalled();
  db.close();
});
