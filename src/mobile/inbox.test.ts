// T25 end to end on the machine: the real care module (migrations, runtime, routes) loaded by the module manager, a fake
// Zalo connector, a fake lean agent, and the phone gateway with a paired device calling /mobile/*. Proves the phone
// goes through care's own owner flows: scopes, exact-revision approval, idempotent reply, audit, and that the customer
// really receives the approved draft.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { afterEach, describe, expect, it } from 'vitest';
import type { DeviceScope } from '../../packages/api-types/src/index.js';
import { FakeCareConnector } from '../../modules/care/server/connectors/fake-connector.js';
import type { CareChannelsApi } from '../../modules/care/server/module-runtime.js';
import { chatMessage } from '../../modules/care/server/test-fixtures.js';
import { createModuleManager } from '../modules/manager.js';
import type { ModuleManager } from '../modules/contracts.js';
import { createTestHarness, type TestHarness } from '../modules/test-deps.js';
import { createDeviceStore } from './devices.js';
import type { CareOwnerPort } from './routes/inbox.js';
import { createMobileApp } from './server.js';
import { MACHINE_ID, USER_ID } from './test-mobile.js';

const MODULES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'modules');
const REPLY = JSON.stringify({ action: 'reply', replies: [{ text: 'Dạ shop còn hàng ạ, chị cần size nào ạ?' }], needsReview: false });

let h: TestHarness;
let mgr: ModuleManager;
afterEach(async () => {
  await mgr?.stop();
  h?.cleanup();
});

const until = async (cond: () => boolean | Promise<boolean>, ms = 8_000) => {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('timed out waiting for condition');
};

async function boot() {
  h = createTestHarness({ modulesDir: MODULES_DIR });
  mgr = createModuleManager(h.deps, { fromDist: false });
  (h.deps as { modules: ModuleManager }).modules = mgr;
  h.fakes.state.autoFinish = () => ({ status: 'done', output: REPLY });
  await mgr.add('care', { installAgents: true });
  h.fakes.agents.get('cskh')!.access.modules.care = ['inbox.read', 'customers.read', 'reply.draft', 'reply.send'];
  mgr.updateSettings('care', { autoDelaySeconds: 0, quietHoursStart: '00:00', quietHoursEnd: '00:00', turnDebounceSeconds: 0 });
  const web = new Hono();
  mgr.mount(web);
  const channels = mgr.provides<{ careChannels: CareChannelsApi }>('care')!.careChannels;
  const zalo = new FakeCareConnector('fake', 'zalo');
  channels.register(zalo);
  const accountId = channels.ensureAccount({ id: 'shop-1', channel: 'zalo', connectorKind: 'fake', label: 'Zalo shop' }).id;
  const dashboard = (method: string, url: string, body?: unknown) =>
    web.request(`/api/m/care${url}`, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  expect((await dashboard('POST', '/assignments', { scope: 'account', accountId, mode: 'draft', agentId: 'cskh', priority: 100 })).status).toBe(201);

  const inbound = async (text: string, key = 'peer:1') => {
    const message = chatMessage({ id: accountId, channel: 'zalo' }, { externalConversationKey: key, text, sentAtMs: Date.now() });
    expect((await channels.ingest({ type: 'message.created', eventId: `ev-${message.nativeMessageId}`, accountId, timestampMs: message.sentAtMs, message })).outcome).toBe('stored');
    return (h.deps.db.prepare('SELECT id FROM care_conversations WHERE account_id = ? AND external_key = ?').get(accountId, key) as { id: string }).id;
  };

  const devices = createDeviceStore({ db: h.deps.db });
  const { app, routes } = createMobileApp({
    devices,
    attention: h.deps.attention,
    identity: () => ({ machineId: MACHINE_ID, machineLabel: 'Máy ở tiệm', cloudUserId: USER_ID }),
    verifyTicket: async () => { throw new Error('not used'); },
    care: () => mgr.provides<{ ownerApi: CareOwnerPort }>('care')?.ownerApi,
    audit: (e) => void h.deps.audit.log(e),
  });
  let jti = 0;
  const phone = (label: string, scopes: DeviceScope[] = ['read', 'approve', 'reply']) => {
    const { token, device } = devices.pair({ jti: `j${++jti}`, label, scopes, cloudUserId: USER_ID });
    return {
      device,
      call: async (method: string, url: string, json?: unknown) => {
        const res = await app.request(`http://127.0.0.1:4382${url}`, {
          method,
          headers: { authorization: `Bearer ${token}`, ...(json !== undefined ? { 'content-type': 'application/json' } : {}) },
          body: json === undefined ? undefined : JSON.stringify(json),
        });
        return { status: res.status, json: (await res.json()) as any };
      },
    };
  };
  const pendingDrafts = () => h.deps.db.prepare("SELECT id, payload_revision AS rev FROM care_delivery_intents WHERE status = 'draft'").all() as Array<{ id: string; rev: number }>;
  return { app, routes, zalo, inbound, phone, dashboard, pendingDrafts, accountId };
}

describe('Xong khi: approve a draft from the phone and the customer receives it', () => {
  it('customer writes → bot drafts → phone sees it in Cần bạn → opens the chat → Gửi → the Zalo customer gets the message', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const conversationId = await s.inbound('Áo len này còn size M không shop?');
    await until(() => s.pendingDrafts().length === 1);
    expect(s.zalo.providerSendCount).toBe(0); // the bot cannot send on its own in draft mode

    // Cần bạn: the draft item leads straight to its conversation
    await until(() => [...h.fakes.attention.keys()].some((k) => k.includes('care:draft:')));
    const attention = await lan.call('GET', '/mobile/attention');
    const item = attention.json.items.find((a: any) => a.key.includes('care:draft:'));
    expect(item.target).toEqual({ type: 'conversation', conversationId });

    // the inbox row carries the server-computed label, the chat its history, the draft waits above the composer
    const inbox = await lan.call('GET', '/mobile/inbox');
    expect(inbox.status).toBe(200);
    expect(inbox.json.items[0]).toMatchObject({ id: conversationId, label: 'review', pendingDrafts: 1 });
    expect((await lan.call('GET', `/mobile/inbox/${conversationId}`)).json).toMatchObject({ conversation: { id: conversationId }, mode: 'draft' });
    const history = await lan.call('GET', `/mobile/inbox/${conversationId}/messages`);
    expect(history.json.items.map((m: any) => [m.senderRole, m.text])).toEqual([['customer', 'Áo len này còn size M không shop?']]);
    const { json: { draft } } = await lan.call('GET', `/mobile/inbox/${conversationId}/draft`);
    expect(draft).toMatchObject({ conversationId, text: 'Dạ shop còn hàng ạ, chị cần size nào ạ?', revision: 1, status: 'draft' });

    const approved = await lan.call('POST', `/mobile/drafts/${draft.id}/approve`, { expectedRevision: draft.revision });
    expect(approved.status).toBe(200);
    expect(approved.json).toMatchObject({ id: draft.id, status: 'pending', revision: 1 });

    // the outbox worker delivers it, once, to that customer
    await until(() => s.zalo.providerSendCount === 1);
    expect(s.zalo.dispatchedCommands[0]).toMatchObject({ text: 'Dạ shop còn hàng ạ, chị cần size nào ạ?', target: { externalConversationKey: 'peer:1' } });
    // approving again (a double tap) is idempotent and sends nothing more
    expect((await lan.call('POST', `/mobile/drafts/${draft.id}/approve`, { expectedRevision: 1 })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 300));
    expect(s.zalo.providerSendCount).toBe(1);

    // who did it: the core audit log names the phone (care stores the same label, encrypted, as approved_by)
    const audit = h.deps.db.prepare("SELECT actor, action, target FROM audit_log WHERE action LIKE 'mobile.%'").all();
    expect(audit).toEqual([{ actor: 'điện thoại iPhone của Lan', action: 'mobile.draft_approved', target: draft.id }]);
  }, 30_000);
});

describe('/mobile inbox routes', () => {
  it('a read-only phone can look but gets 403 on approve, discard, mode, resolve and send', async () => {
    const s = await boot();
    const viewer = s.phone('Máy tính bảng', ['read']);
    const conversationId = await s.inbound('Shop ơi');
    await until(() => s.pendingDrafts().length === 1);
    const [d] = s.pendingDrafts();
    expect((await viewer.call('GET', '/mobile/inbox')).status).toBe(200);
    expect((await viewer.call('GET', `/mobile/inbox/${conversationId}/draft`)).status).toBe(200);
    const refused = [
      await viewer.call('POST', `/mobile/drafts/${d!.id}/approve`, { expectedRevision: d!.rev }),
      await viewer.call('POST', `/mobile/drafts/${d!.id}/discard`, {}),
      await viewer.call('PUT', `/mobile/inbox/${conversationId}/mode`, { mode: 'off' }),
      await viewer.call('POST', `/mobile/attention/${encodeURIComponent(`care:draft:${conversationId}`)}/resolve`, {}),
      await viewer.call('POST', `/mobile/inbox/${conversationId}/send`, { clientRequestId: 'req-00000001', text: 'Dạ' }),
    ];
    expect(refused.map((r) => r.status)).toEqual([403, 403, 403, 403, 403]);
    expect(refused.every((r) => r.json.error.code === 'forbidden')).toBe(true);
    // a phone that may approve but not reply cannot type a reply
    const approver = s.phone('Điện thoại phụ', ['read', 'approve']);
    expect((await approver.call('POST', `/mobile/inbox/${conversationId}/send`, { clientRequestId: 'req-00000002', text: 'Dạ' })).status).toBe(403);
    await new Promise((r) => setTimeout(r, 300));
    expect(s.zalo.providerSendCount).toBe(0);
    expect(s.pendingDrafts()).toHaveLength(1);
  }, 30_000);

  it('approving a draft that was replaced by a newer revision is refused and the old text is never sent', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const conversationId = await s.inbound('Giá bao nhiêu vậy shop?');
    await until(() => s.pendingDrafts().length === 1);
    const { json: { draft } } = await lan.call('GET', `/mobile/inbox/${conversationId}/draft`);
    // meanwhile, on the computer, the owner edits the draft: revision 2
    expect((await s.dashboard('PATCH', `/drafts/${draft.id}`, { expectedRevision: 1, text: 'Dạ áo này 350k ạ' })).status).toBe(200);

    const stale = await lan.call('POST', `/mobile/drafts/${draft.id}/approve`, { expectedRevision: 1 });
    expect(stale.status).toBe(409);
    expect(stale.json.error).toMatchObject({ code: 'stale_revision', currentRevision: 2 });
    // "Sửa rồi gửi" on a stale base is refused the same way
    expect((await lan.call('POST', `/mobile/drafts/${draft.id}/approve`, { expectedRevision: 1, text: 'Bản cũ đã sửa' })).json.error.code).toBe('stale_revision');
    await new Promise((r) => setTimeout(r, 300));
    expect(s.zalo.providerSendCount).toBe(0);

    // reloading shows revision 2; approving that one sends the newer text
    const fresh = (await lan.call('GET', `/mobile/inbox/${conversationId}/draft`)).json.draft;
    expect(fresh).toMatchObject({ revision: 2, text: 'Dạ áo này 350k ạ' });
    expect((await lan.call('POST', `/mobile/drafts/${draft.id}/approve`, { expectedRevision: 2 })).status).toBe(200);
    await until(() => s.zalo.providerSendCount === 1);
    expect(s.zalo.dispatchedCommands[0]!.text).toBe('Dạ áo này 350k ạ');
  }, 30_000);

  it('"Sửa rồi gửi" sends the edited text; "Bỏ" discards and sends nothing', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const a = await s.inbound('Còn màu đỏ không?', 'peer:1');
    const b = await s.inbound('Ship về Huế bao lâu?', 'peer:2');
    await until(() => s.pendingDrafts().length === 2);
    const da = (await lan.call('GET', `/mobile/inbox/${a}/draft`)).json.draft;
    const db = (await lan.call('GET', `/mobile/inbox/${b}/draft`)).json.draft;

    const edited = await lan.call('POST', `/mobile/drafts/${da.id}/approve`, { expectedRevision: da.revision, text: 'Dạ còn màu đỏ ạ' });
    expect(edited.json).toMatchObject({ status: 'pending', revision: 2 });
    const dropped = await lan.call('POST', `/mobile/drafts/${db.id}/discard`, {});
    expect(dropped.json.status).toBe('discarded');

    await until(() => s.zalo.providerSendCount === 1);
    await new Promise((r) => setTimeout(r, 300));
    expect(s.zalo.dispatchedCommands.map((cmd) => cmd.text)).toEqual(['Dạ còn màu đỏ ạ']);
    expect((await lan.call('GET', `/mobile/inbox/${b}/draft`)).json.draft).toBeNull();
  }, 30_000);

  it('the owner types a reply: the same clientRequestId twice makes one outbox row and one message', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const conversationId = await s.inbound('Cho mình địa chỉ shop');
    const first = await lan.call('POST', `/mobile/inbox/${conversationId}/send`, { clientRequestId: 'phone-req-1234', text: 'Dạ 12 Lê Lợi ạ' });
    const again = await lan.call('POST', `/mobile/inbox/${conversationId}/send`, { clientRequestId: 'phone-req-1234', text: 'Dạ 12 Lê Lợi ạ' });
    expect(first.status).toBe(202);
    expect(again.status).toBe(202);
    expect(again.json).toMatchObject({ intentId: first.json.intentId, duplicate: true });
    const rows = h.deps.db.prepare("SELECT COUNT(*) AS n FROM care_delivery_intents WHERE actor = 'manual'").get() as { n: number };
    expect(rows.n).toBe(1);
    await until(() => s.zalo.providerSendCount === 1);
    await new Promise((r) => setTimeout(r, 300));
    expect(s.zalo.providerSendCount).toBe(1);
    // same id, other text: refused, nothing sent
    const mismatch = await lan.call('POST', `/mobile/inbox/${conversationId}/send`, { clientRequestId: 'phone-req-1234', text: 'Khác' });
    expect(mismatch.json.error.code).toBe('duplicate_request');
    expect(h.deps.db.prepare("SELECT actor FROM audit_log WHERE action = 'mobile.reply_sent'").all()).toEqual([{ actor: 'điện thoại iPhone của Lan' }]);
    // empty text is refused before care
    expect((await lan.call('POST', `/mobile/inbox/${conversationId}/send`, { clientRequestId: 'phone-req-5678', text: '   ' })).status).toBe(400);
  }, 30_000);

  it('handoff is respected: once the customer asks for a person, the bot draft the phone was looking at cannot go out', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const conversationId = await s.inbound('Áo này giặt máy được không?');
    await until(() => s.pendingDrafts().length === 1);
    const { json: { draft } } = await lan.call('GET', `/mobile/inbox/${conversationId}/draft`);
    await s.inbound('Cho tôi gặp nhân viên');
    await until(async () => (await lan.call('GET', '/mobile/inbox')).json.items[0]?.label === 'handoff');
    expect((await lan.call('GET', '/mobile/inbox')).json.items[0]).toMatchObject({ id: conversationId, label: 'handoff', paused: true });
    const late = await lan.call('POST', `/mobile/drafts/${draft.id}/approve`, { expectedRevision: draft.revision });
    expect(late.status).toBe(409);
    await new Promise((r) => setTimeout(r, 300));
    expect(s.zalo.providerSendCount).toBe(0);
    // the owner, a person, may still answer from the phone
    expect((await lan.call('POST', `/mobile/inbox/${conversationId}/send`, { clientRequestId: 'phone-req-9999', text: 'Dạ em đây ạ' })).status).toBe(202);
    await until(() => s.zalo.providerSendCount === 1);
  }, 30_000);

  it('changes the bot mode of a conversation and lists unread / unanswered', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const conversationId = await s.inbound('Alo shop');
    await until(() => s.pendingDrafts().length === 1);
    const off = await lan.call('PUT', `/mobile/inbox/${conversationId}/mode`, { mode: 'off' });
    expect(off.status).toBe(200);
    expect(off.json).toMatchObject({ conversation: { id: conversationId }, mode: 'off' });
    expect((await lan.call('GET', `/mobile/inbox/${conversationId}`)).json.mode).toBe('off');
    expect((await lan.call('PUT', `/mobile/inbox/${conversationId}/mode`, { mode: 'draft' })).json.mode).toBe('draft');
    expect((await lan.call('PUT', `/mobile/inbox/${conversationId}/mode`, { mode: 'loud' })).status).toBe(400);
    expect((await lan.call('GET', '/mobile/inbox?filter=unanswered')).json.items.map((c: any) => c.id)).toEqual([conversationId]);
    expect((await lan.call('GET', '/mobile/inbox?filter=bogus')).status).toBe(400);
    expect((await lan.call('GET', '/mobile/inbox/nope')).status).toBe(404);
  }, 30_000);

  it('polling with `after` returns only messages newer than the newest the phone has', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const conversationId = await s.inbound('Tin một');
    const first = await lan.call('GET', `/mobile/inbox/${conversationId}/messages`);
    expect(first.json.items).toHaveLength(1);
    const poll0 = await lan.call('GET', `/mobile/inbox/${conversationId}/messages?after=${first.json.newerCursor}`);
    expect(poll0.json.items).toEqual([]);
    expect(poll0.json.newerCursor).toBe(first.json.newerCursor);
    await new Promise((r) => setTimeout(r, 5));
    await s.inbound('Tin hai');
    const poll1 = await lan.call('GET', `/mobile/inbox/${conversationId}/messages?after=${first.json.newerCursor}`);
    expect(poll1.json.items.map((m: any) => m.text)).toEqual(['Tin hai']);
    expect((await lan.call('GET', `/mobile/inbox/${conversationId}/messages?after=x&before=y`)).status).toBe(400);
  }, 30_000);

  it('Cần bạn: the owner dismisses an item from the phone (approve scope), recorded in the audit log', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    h.deps.attention.raise({ key: 'learn:weekly', kind: 'module', title: 'Tổng kết tuần đã sẵn sàng', severity: 'info' });
    expect((await lan.call('POST', '/mobile/attention/learn%3Aweekly/resolve', {})).status).toBe(200);
    expect(h.fakes.attention.has('learn:weekly')).toBe(false);
    expect((await lan.call('POST', '/mobile/attention/learn%3Aweekly/resolve', {})).status).toBe(404);
    expect(h.deps.db.prepare("SELECT actor, target FROM audit_log WHERE action = 'mobile.attention_resolved'").all()).toEqual([{ actor: 'điện thoại iPhone của Lan', target: 'learn:weekly' }]);
  }, 30_000);

  it('still no core route through the gateway: /api/* (care\'s owner routes included) is 404 even with a valid token', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    const conversationId = await s.inbound('Shop ơi');
    await until(() => s.pendingDrafts().length === 1);
    const [d] = s.pendingDrafts();
    for (const [method, url] of [
      ['POST', `/api/m/care/drafts/${d!.id}/approve`],
      ['POST', `/api/m/care/conversations/${conversationId}/replies`],
      ['GET', '/api/m/care/conversations'],
      ['PUT', `/api/m/care/conversations/${conversationId}/ai`],
      ['GET', '/api/settings'],
    ] as const) {
      expect((await lan.call(method, url, method === 'GET' ? undefined : { expectedRevision: 1 })).status).toBe(404);
    }
    expect(s.routes.every((r) => r.path.startsWith('/mobile/'))).toBe(true);
    expect(s.pendingDrafts()).toHaveLength(1);
  }, 30_000);

  it('care switched off: the inbox routes say so, the rest of the gateway keeps working', async () => {
    const s = await boot();
    const lan = s.phone('iPhone của Lan');
    await mgr.remove('care');
    const r = await lan.call('GET', '/mobile/inbox');
    expect(r.status).toBe(503);
    expect(r.json.error.code).toBe('care_unavailable');
    expect((await lan.call('GET', '/mobile/attention')).status).toBe(200);
  }, 30_000);
});
