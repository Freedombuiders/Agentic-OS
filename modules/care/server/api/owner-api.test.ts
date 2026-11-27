// T25: care's owner API for the phone runs care's own route handlers in process, as the caller, and nothing else.
import { afterEach, describe, expect, it } from 'vitest';
import { CareOutboxService } from '../application/outbox-service.js';
import { setRuntimeSwitch } from '../runtime/switches.js';
import { chatMessage, createEligibleAccount } from '../test-fixtures.js';
import { createCareOwnerApi, isOwnerApiRoute, OWNER_API_ROUTES } from './owner-api.js';
import { makeFileApi } from './test-helpers.js';

let api: ReturnType<typeof makeFileApi> | null = null;
afterEach(() => {
  api?.close();
  api = null;
});

function setup() {
  const a = makeFileApi();
  api = a;
  const account = createEligibleAccount(a.stores, { channel: 'zalo', nativeAccountId: 'zalo-R' });
  a.put(chatMessage(account, { senderIdentityKey: 'u-1', externalConversationKey: 'peer:1', nativeMessageId: 'm1', sentAtMs: 1_000, text: 'Giá bao nhiêu?' }));
  const conv = a.stores.conversations.getConversationByExternalKey(account.id, 'peer:1')!;
  const { intent } = new CareOutboxService(a.fx.a, a.stores).createDraft({
    accountId: account.id,
    conversationId: conv.id,
    clientRequestId: 'draft-owner-api-1',
    actor: 'approved',
    content: { kind: 'chat', text: 'Dạ giá là 100k ạ' },
    contextRevision: conv.revision,
  });
  const owner = createCareOwnerApi(() => ({ stores: a.stores, db: a.fx.a }));
  return { a, conv, intent, owner };
}

describe('care owner API (phone)', () => {
  it('approves through the real route: the caller is recorded as approver, a stale revision is a 409 STALE_REVISION', async () => {
    const { a, intent, owner } = setup();
    const stale = await owner.request('điện thoại iPhone của Lan', 'POST', `/drafts/${intent.id}/approve`, { expectedRevision: 3 });
    expect(stale).toMatchObject({ status: 409, body: { code: 'STALE_REVISION', currentRevision: 1 } });
    const ok = await owner.request('điện thoại iPhone của Lan', 'POST', `/drafts/${intent.id}/approve`, { expectedRevision: 1 });
    expect(ok).toMatchObject({ status: 200, body: { status: 'pending', approvedRevision: 1 } });
    expect(a.stores.outbox.getIntent(intent.id)!.approvedBy).toBe('điện thoại iPhone của Lan');
  });

  it('the dispatch gate applies exactly as on the dashboard', async () => {
    const { a, intent, owner } = setup();
    setRuntimeSwitch(a.fx.a, 'dispatch', false, { actor: 't' });
    const killed = await owner.request('điện thoại X', 'POST', `/drafts/${intent.id}/approve`, { expectedRevision: 1 });
    expect(killed).toMatchObject({ status: 403, body: { code: 'SEND_DISABLED' } });
    expect(a.stores.outbox.getIntent(intent.id)!.status).toBe('draft');
  });

  it('reaches only the allowed routes; anything else is a 404 without running a handler', async () => {
    const { a, conv, owner } = setup();
    for (const [method, path] of [
      ['PUT', '/runtime/switches'],
      ['POST', '/assignments'],
      ['POST', '/conversations/x/draft'],
      ['POST', '/outbox/media'],
      ['POST', `/conversations/${conv.id}/takeover`],
      ['GET', '/customers'],
      ['POST', '/conversations'],
      ['GET', 'conversations'],
    ] as const) {
      expect((await owner.request('điện thoại X', method as 'GET', path, { mode: 'auto' })).status, `${method} ${path}`).toBe(404);
    }
    expect(a.db.prepare('SELECT COUNT(*) AS n FROM care_assignments').get()).toEqual({ n: 0 });
    expect(isOwnerApiRoute('GET', `/conversations/${conv.id}/messages?after=abc`)).toBe(true);
    expect(isOwnerApiRoute('GET', `/conversations/${conv.id}/messages/extra`)).toBe(false);
    expect(OWNER_API_ROUTES.every((r) => r.method !== ('DELETE' as string))).toBe(true);
  });

  it('reads the inbox with the same DTOs as the dashboard and gives a polling cursor', async () => {
    const { conv, owner } = setup();
    const list = await owner.request('điện thoại X', 'GET', '/conversations?limit=10');
    expect(list.status).toBe(200);
    expect((list.body as { items: Array<{ id: string; workflow?: { pendingDrafts: number } }> }).items[0]).toMatchObject({ id: conv.id, workflow: { pendingDrafts: 1 } });
    const page = await owner.request('điện thoại X', 'GET', `/conversations/${conv.id}/messages?limit=40`);
    const newest = (page.body as { items: Array<{ id: string; sentAtMs: number }> }).items[0]!;
    const after = await owner.request('điện thoại X', 'GET', `/conversations/${conv.id}/messages?after=${owner.messageCursor(newest.sentAtMs, newest.id)}`);
    expect((after.body as { items: unknown[] }).items).toEqual([]);
  });
});
