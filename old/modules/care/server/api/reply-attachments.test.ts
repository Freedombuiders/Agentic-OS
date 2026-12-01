/** `POST /outbox/media` + `POST /conversations/:id/replies` with files. Synthetic data, temp SQLite + temp dir, no network. */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isOwnerRoute } from '../../../../src/api/owner.js';
import { CareOutboxService } from '../application/outbox-service.js';
import { CareOutboundMediaStore } from '../persistence/outbound-media-store.js';
import { chatMessage, createEligibleAccount, TEST_KEY } from '../test-fixtures.js';
import type { CareApiError, CareOutboundMediaDto, CareReplyAcceptedDto } from './dto.js';
import { makeFileApi } from './test-helpers.js';
import { jpeg, pdf, png } from '../application/attachment-test-kit.js';

let api: ReturnType<typeof makeFileApi> | null = null;
let dir = '';
afterEach(() => {
  api?.close();
  api = null;
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});
const json = async <T>(res: Response): Promise<T> => (await res.json()) as T;

function setup(withMedia = true) {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'care-upload-'));
  let media: CareOutboundMediaStore | undefined;
  const a = makeFileApi((fx) => {
    media = new CareOutboundMediaStore(fx.a, dir, TEST_KEY);
    return { outboxService: new CareOutboxService(fx.a, fx.storesA, { media }), ...(withMedia ? { outboundMedia: media } : {}) };
  });
  api = a;
  const zalo = createEligibleAccount(a.stores, { channel: 'zalo', nativeAccountId: 'zalo-U' });
  const mail = createEligibleAccount(a.stores, { channel: 'email', connectorKind: 'gmail', nativeAccountId: 'shop@example.com' });
  a.put(chatMessage(zalo, { senderIdentityKey: 'u-1', externalConversationKey: 'peer:1', nativeMessageId: 'm1', sentAtMs: 1_000, text: 'Cho xem ảnh' }));
  a.put(chatMessage(zalo, { senderIdentityKey: 'u-2', externalConversationKey: 'peer:2', nativeMessageId: 'm2', sentAtMs: 2_000, text: 'hi' }));
  const conv = a.stores.conversations.getConversationByExternalKey(zalo.id, 'peer:1')!;
  const other = a.stores.conversations.getConversationByExternalKey(zalo.id, 'peer:2')!;
  const thread = a.stores.conversations.upsertConversation({ accountId: mail.id, externalKey: 'thread:1', kind: 'email_thread', title: 'Quote' });
  return { a, media: media!, zalo, conv, other, thread };
}

function upload(a: ReturnType<typeof makeFileApi>, conversationId: string, bytes: Buffer, name: string, type = 'application/octet-stream') {
  const form = new FormData();
  form.set('conversationId', conversationId);
  form.set('file', new File([new Uint8Array(bytes)], name, { type }));
  return a.app.request('/api/m/care/outbox/media', { method: 'POST', body: form });
}

const reply = (a: ReturnType<typeof makeFileApi>, convId: string, body: Record<string, unknown>) =>
  a.send('POST', `/api/m/care/conversations/${convId}/replies`, { clientRequestId: `req-${crypto.randomUUID()}`, ...body });

describe('POST /outbox/media', () => {
  it('is an owner route (S1)', () => {
    expect(isOwnerRoute('POST', '/api/m/care/outbox/media')).toBe(true);
  });

  it('stores one upload: type from the bytes, safe name, hash; the same file again is the same id', async () => {
    const { a, conv } = setup();
    const bytes = jpeg(320, 240);
    const res = await upload(a, conv.id, bytes, 'IMG 01.png', 'image/png');
    expect(res.status).toBe(201);
    const dto = await json<CareOutboundMediaDto>(res);
    expect(dto).toMatchObject({ kind: 'image', mime: 'image/jpeg', name: 'IMG 01.jpg', size: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
    const again = await upload(a, conv.id, bytes, 'IMG 01.png');
    expect(again.status).toBe(200);
    expect((await json<CareOutboundMediaDto>(again)).mediaId).toBe(dto.mediaId);
  });

  it('refuses other types, oversize files, email threads, unknown conversations, and a server without the store', async () => {
    const { a, conv, thread } = setup();
    const bad = await upload(a, conv.id, Buffer.from('GIF89a......'), 'a.gif', 'image/gif');
    expect(bad.status).toBe(422);
    expect((await json<CareApiError>(bad)).details).toEqual({ reason: 'FILE_TYPE' });
    const big = await upload(a, conv.id, Buffer.concat([png(), Buffer.alloc(10 * 1024 * 1024)]), 'big.png');
    expect(big.status).toBe(400);
    expect((await json<CareApiError>(big)).details).toEqual({ reason: 'FILE_TOO_LARGE' });
    expect((await upload(a, thread.id, png(), 'a.png')).status).toBe(422);
    expect((await upload(a, 'conv-does-not-exist', png(), 'a.png')).status).toBe(404);
    api!.close();
    const s2 = setup(false);
    expect((await upload(s2.a, s2.conv.id, png(), 'a.png')).status).toBe(422);
  });
});

describe('replies with files', () => {
  it('accounts say attachments=true for a core Zalo account when the store is wired', async () => {
    const { a, zalo } = setup();
    const accounts = await json<{ items: Array<{ id: string; delivery: { attachments: boolean } }> }>(await a.get('/api/m/care/accounts'));
    expect(accounts.items.find((x) => x.id === zalo.id)!.delivery.attachments).toBe(true);
    expect(accounts.items.find((x) => x.id !== zalo.id)!.delivery.attachments).toBe(false);
  });

  it('an image without text and a PDF with text become manual intents carrying the descriptors', async () => {
    const { a, conv } = setup();
    const img = await json<CareOutboundMediaDto>(await upload(a, conv.id, png(), 'a.png'));
    const doc = await json<CareOutboundMediaDto>(await upload(a, conv.id, pdf(), 'bao-gia.pdf'));
    const r1 = await reply(a, conv.id, { text: '', attachments: [{ mediaId: img.mediaId }] });
    expect(r1.status).toBe(202);
    const r2 = await reply(a, conv.id, { text: 'Báo giá ạ', attachments: [{ mediaId: doc.mediaId }, { mediaId: img.mediaId }] });
    expect(r2.status).toBe(202);
    const id2 = (await json<CareReplyAcceptedDto>(r2)).intentId;
    const intent = a.stores.outbox.getIntent(id2)!;
    expect(intent.actor).toBe('manual');
    expect(intent.payload).toMatchObject({ text: 'Báo giá ạ', attachments: [{ mediaId: doc.mediaId, mimeType: 'application/pdf' }, { mediaId: img.mediaId }] });
  });

  it("refuses another conversation's upload, empty text without files, and files on an email thread", async () => {
    const { a, conv, other, thread } = setup();
    const foreign = await json<CareOutboundMediaDto>(await upload(a, other.id, png(), 'a.png'));
    expect((await reply(a, conv.id, { text: 'x', attachments: [{ mediaId: foreign.mediaId }] })).status).toBe(404);
    expect((await reply(a, conv.id, { text: '' })).status).toBe(400);
    expect((await reply(a, thread.id, { text: 'x', target: { to: ['buyer@example.com'], subject: 'Re' }, attachments: [{ mediaId: foreign.mediaId }] })).status).toBe(422);
    expect(a.stores.outbox.listIntents({}).length).toBe(0);
  });
});
