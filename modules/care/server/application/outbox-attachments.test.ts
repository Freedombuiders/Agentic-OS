/**
 * Owner-sent files (images, PDF) through the outbox: upload -> check -> hash -> intent with descriptors -> exactly-once
 * send with the verified bytes -> receipt; safe after a crash; refused for every bot path.
 * Fake connector only, nothing leaves the process.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateDeliveryCommand, type DeliveryCommand } from '../../../_lib/care-kit/contract.js';
import { CareError } from '../../../_lib/care-kit/errors.js';
import { CareOutboundMediaStore, imageSize, safeFileName, sniffSendable } from '../persistence/outbound-media-store.js';
import { CareOutboxService, createCareDraftSink } from './outbox-service.js';
import { count, expectCareError, makeRig, TEST_KEY, type Rig } from './dispatch-test-kit.js';
import { CareOutboxDispatcher } from './dispatch.js';
import { jpeg, pdf, png } from './attachment-test-kit.js';

const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');

let rig: Rig;
let dir: string;
afterEach(() => {
  rig?.close();
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

function setup(opts: Parameters<typeof makeRig>[0] = {}) {
  rig = makeRig({ capabilities: { mediaKinds: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], sendDedupe: false }, ...opts });
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'care-outbound-'));
  const media = new CareOutboundMediaStore(rig.fx.a, dir, TEST_KEY);
  const now = () => rig.clock.t;
  const service = new CareOutboxService(rig.fx.a, rig.storesA, { now, media });
  const dispatcher = (over: Partial<ConstructorParameters<typeof CareOutboxDispatcher>[0]> = {}) =>
    rig.dispatcher('A', { attachmentBytes: (d) => media.read(d), ...over });
  const upload = (bytes: Buffer, name = 'anh.jpg', conversationId = rig.conversation.id, accountId = rig.account.id) =>
    media.save({ accountId, conversationId, bytes, fileName: name }).record;
  return { media, service, dispatcher, upload };
}

describe('upload: type, size, hash', () => {
  it('sniffs the type from the bytes, fixes the extension, hashes and seals', () => {
    const { media, upload } = setup();
    const bytes = jpeg(1024, 768);
    const rec = upload(bytes, 'bao-gia.pdf'); // name lies: it is a JPEG
    expect(rec).toMatchObject({ mimeType: 'image/jpeg', fileName: 'bao-gia.jpg', sizeBytes: bytes.length, sha256: sha(bytes), width: 1024, height: 768 });
    // sealed at rest: the plain bytes are not on disk
    const onDisk = fs.readFileSync(path.join(dir, `${rec.id}.bin`));
    expect(onDisk.includes(bytes)).toBe(false);
    expect(media.read({ mediaId: rec.id, sha256: rec.sha256, sizeBytes: rec.sizeBytes })!.equals(bytes)).toBe(true);
  });

  it('refuses anything that is not JPEG/PNG/WebP/PDF, and files over the per-type cap', () => {
    const { upload } = setup();
    expect(() => upload(Buffer.from('MZ\x90\x00 not really an exe'), 'x.jpg')).toThrow(/Only JPEG/);
    expect(() => upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'x.png')).toThrow(/Only JPEG/);
    expect(() => upload(Buffer.alloc(0))).toThrow(/empty/);
    const big = Buffer.concat([png(), Buffer.alloc(10 * 1024 * 1024)]);
    try {
      upload(big);
      throw new Error('no error');
    } catch (e) {
      expect(e).toBeInstanceOf(CareError);
      expect((e as CareError).details).toMatchObject({ reason: 'FILE_TOO_LARGE' });
    }
    // a PDF has a larger cap than an image
    expect(upload(Buffer.concat([pdf(), Buffer.alloc(11 * 1024 * 1024)]), 'hd.pdf').mimeType).toBe('application/pdf');
  });

  it('the same bytes in the same conversation are one upload (a retried upload is not a second file)', () => {
    const { upload } = setup();
    const a = upload(png(10, 10), 'a.png');
    const b = upload(png(10, 10), 'b.png');
    expect(b.id).toBe(a.id);
    const other = rig.addAccount('zalo');
    expect(upload(png(10, 10), 'a.png', other.conversation.id, other.account.id).id).not.toBe(a.id);
  });

  it('read() refuses a file that no longer matches its hash', () => {
    const { media, upload } = setup();
    const a = upload(png(1, 1, 'a'));
    const b = upload(png(1, 1, 'b'));
    // swap the sealed files: each is bound to its own id + hash, so neither opens under the other
    fs.copyFileSync(path.join(dir, `${b.id}.bin`), path.join(dir, `${a.id}.bin`));
    expect(media.read({ mediaId: a.id, sha256: a.sha256, sizeBytes: a.sizeBytes })).toBeNull();
    fs.rmSync(path.join(dir, `${b.id}.bin`));
    expect(media.read({ mediaId: b.id, sha256: b.sha256, sizeBytes: b.sizeBytes })).toBeNull();
  });

  it('header helpers', () => {
    expect(sniffSendable(pdf())).toBe('application/pdf');
    expect(imageSize(png(3, 4), 'image/png')).toEqual({ width: 3, height: 4 });
    expect(imageSize(jpeg(5, 6), 'image/jpeg')).toEqual({ width: 5, height: 6 });
    expect(safeFileName('../../etc/passwd', 'application/pdf')).toBe('passwd.pdf');
    expect(safeFileName('', 'image/png')).toBe('tep.png');
  });
});

describe('owner sends files through the outbox', () => {
  it('an image without text: descriptor in the hashed payload, verified bytes at the connector, one send, receipt, message with the file', async () => {
    const { service, dispatcher, upload } = setup();
    const bytes = jpeg();
    const rec = upload(bytes, 'anh.jpg');
    const { intent } = service.enqueue({
      conversationId: rig.conversation.id,
      clientRequestId: 'owner-file-0001',
      actor: 'manual',
      content: { kind: 'chat', text: '', attachments: [{ mediaId: rec.id }] },
    });
    expect(intent.payload).toMatchObject({ kind: 'chat', text: '', attachments: [{ mediaId: rec.id, sha256: sha(bytes), mimeType: 'image/jpeg' }] });
    // the bytes never live in the intent
    expect(JSON.stringify(intent.payload)).not.toContain('data');

    const [report] = await dispatcher().dispatchDue();
    expect(report).toMatchObject({ result: 'sent', rpc: true });
    expect(rig.connector.providerSendCount).toBe(1);
    const sent = rig.connector.dispatchedCommands[0] as Extract<DeliveryCommand, { kind: 'chat' }>;
    expect(sent.attachments).toHaveLength(1);
    expect(sent.attachments![0].data!.equals(bytes)).toBe(true);
    expect(sent.adapterRetryToken).toBe(intent.adapterRetryToken);

    const done = service.get(intent.id)!;
    expect(done).toMatchObject({ status: 'sent', receiptLevel: 'accepted' });
    const msg = rig.storesA.messages.getMessage(done.canonicalMessageId!)!;
    expect(msg.metadata).toMatchObject({ type: 'chat', attachments: [{ id: rec.id, mimeType: 'image/jpeg', fileName: 'anh.jpg' }] });
    expect(msg.senderRole).toBe('operator');
  });

  it('text + several files go out as ONE intent; the same request id with other files is a 409, the same request is a duplicate', async () => {
    const { service, upload } = setup();
    const a = upload(png(2, 2, 'a'), 'a.png');
    const b = upload(pdf('bao gia'), 'bao-gia.pdf');
    const input = {
      conversationId: rig.conversation.id,
      clientRequestId: 'owner-file-0002',
      actor: 'manual' as const,
      content: { kind: 'chat' as const, text: 'Gửi chị ảnh và báo giá', attachments: [{ mediaId: a.id }, { mediaId: b.id }] },
    };
    const first = service.enqueue(input);
    expect(service.enqueue(input)).toMatchObject({ created: false, intent: { id: first.intent.id } });
    await expectCareError(
      () => service.enqueue({ ...input, content: { ...input.content, attachments: [{ mediaId: a.id }] } }),
      'DUPLICATE_REQUEST_PAYLOAD_MISMATCH',
    );
    expect(count(rig.fx.a, 'care_delivery_intents')).toBe(1);
  });

  it("another conversation's upload, an unknown id and a repeated id are refused", async () => {
    const { service, upload } = setup();
    const other = rig.addAccount('zalo');
    const foreign = upload(png(), 'x.png', other.conversation.id, other.account.id);
    const own = upload(png(4, 4));
    const send = (attachments: Array<{ mediaId: string }>) =>
      service.enqueue({ conversationId: rig.conversation.id, clientRequestId: `owner-${crypto.randomUUID()}`, actor: 'manual', content: { kind: 'chat', text: 'x', attachments } });
    await expectCareError(() => send([{ mediaId: foreign.id }]), 'INVALID_TARGET', 404);
    await expectCareError(() => send([{ mediaId: 'om_doesnotexist000' }]), 'INVALID_TARGET', 404);
    await expectCareError(() => send([{ mediaId: own.id }, { mediaId: own.id }]), 'INVALID_COMMAND');
  });

  it('without the upload store a reply with files is refused, never sent as text only', async () => {
    setup();
    await expectCareError(
      () =>
        rig.serviceA.enqueue({
          conversationId: rig.conversation.id,
          clientRequestId: 'owner-file-0003',
          actor: 'manual',
          content: { kind: 'chat', text: 'x', attachments: [{ mediaId: 'om_whatever00000' }] },
        }),
      'UNSUPPORTED_CAPABILITY',
    );
  });
});

describe('bots never attach files', () => {
  it('an agent-created intent (draft or auto) with an attachment is refused by the service', async () => {
    const { service, upload } = setup();
    const rec = upload(png());
    const content = { kind: 'chat' as const, text: 'Ảnh đây ạ', attachments: [{ mediaId: rec.id }] };
    await expectCareError(() => service.createDraft({ conversationId: rig.conversation.id, actor: 'approved', content, createdBy: 'agent:cskh' }), 'INVALID_COMMAND');
    await expectCareError(() => service.enqueue({ conversationId: rig.conversation.id, clientRequestId: 'agent-turn:run-1', actor: 'auto', content }), 'INVALID_COMMAND');
    expect(count(rig.fx.a, 'care_delivery_intents')).toBe(0);
  });

  it('the draft sink (the only way a model reply becomes an intent) has no file field at all', () => {
    const { service } = setup();
    const sink = createCareDraftSink(service, rig.storesA);
    const ref = sink.propose({
      target: { accountId: rig.account.id, conversationId: rig.conversation.id, channel: 'zalo' },
      triggerMessageId: 'm1',
      text: 'Dạ em gửi ảnh nhé',
      replies: [],
      idempotencyKey: 'run-77',
      runId: 'run-77',
      agentId: 'cskh',
      contextRevision: null,
      policyRevision: null,
      needsReview: false,
      delivery: { effective: 'draft' },
      // a model that smuggles a file list: ignored, the sink never reads it
      attachments: [{ mediaId: 'om_smuggled00000' }],
    } as never);
    const intent = service.get(ref.draftRef)!;
    expect(intent.payload.kind === 'chat' && intent.payload.attachments).toBeFalsy();
  });

  it('the store refuses a non-owner intent with files even when the service is bypassed', async () => {
    const { media, upload } = setup();
    const rec = upload(png());
    const payload = {
      kind: 'chat' as const,
      channel: 'zalo' as const,
      text: 'x',
      target: { externalConversationKey: rig.conversation.externalKey },
      attachments: [media.describe(rec.id)!],
    };
    for (const actor of ['approved', 'auto'] as const) {
      await expectCareError(
        () =>
          rig.storesA.outbox.insertIntent({
            accountId: rig.account.id,
            conversationId: rig.conversation.id,
            clientRequestId: `bypass-${actor}-0001`,
            actor,
            purpose: 'care',
            status: 'pending',
            payload,
            payloadHash: 'h'.repeat(64),
            adapterRetryToken: `care-${crypto.randomUUID()}`,
          }),
        'INVALID_COMMAND',
      );
    }
  });

  it('the dispatcher parks a non-owner row with files for review and never calls the connector', async () => {
    const { service, dispatcher, upload } = setup();
    const rec = upload(png());
    const { intent } = service.enqueue({
      conversationId: rig.conversation.id,
      clientRequestId: 'owner-file-0004',
      actor: 'manual',
      content: { kind: 'chat', text: 'x', attachments: [{ mediaId: rec.id }] },
    });
    rig.fx.a.prepare(`UPDATE care_delivery_intents SET actor = 'auto' WHERE id = ?`).run(intent.id); // a forged row
    const [report] = await dispatcher().dispatchDue();
    expect(report).toMatchObject({ result: 'needs_review', rpc: false, reason: 'ATTACHMENT_NOT_ALLOWED' });
    expect(rig.connector.dispatchCalls).toHaveLength(0);
  });

  it('the connector contract refuses files on a bot command', () => {
    const bytes = png();
    const base = {
      kind: 'chat' as const,
      channel: 'zalo' as const,
      clientRequestId: 'r-00000001',
      accountId: 'acc',
      purpose: 'care' as const,
      ownerEpoch: 1,
      text: '',
      target: { externalConversationKey: 'peer:1' },
      attachments: [{ mediaId: 'om_0000000001', fileName: 'a.png', mimeType: 'image/png', sizeBytes: bytes.length, sha256: sha(bytes), data: bytes }],
    };
    expect(() => validateDeliveryCommand({ ...base, actor: 'manual' })).not.toThrow();
    expect(() => validateDeliveryCommand({ ...base, actor: 'auto' })).toThrow(/owner sends/);
    expect(() => validateDeliveryCommand({ ...base, actor: 'approved' })).toThrow(/owner sends/);
    // bytes that differ from the reviewed hash never pass
    expect(() => validateDeliveryCommand({ ...base, actor: 'manual', attachments: [{ ...base.attachments[0], data: png(9, 9) }] })).toThrow(/match/);
    expect(() => validateDeliveryCommand({ ...base, actor: 'manual', attachments: [{ ...base.attachments[0], mimeType: 'image/svg+xml' }] })).toThrow(/cannot be sent/);
  });
});

describe('exactly once, also after a crash', () => {
  const enqueueFile = (service: CareOutboxService, mediaId: string, key = 'owner-file-crash1') =>
    service.enqueue({ conversationId: rig.conversation.id, clientRequestId: key, actor: 'manual', content: { kind: 'chat', text: 'ảnh', attachments: [{ mediaId }] } }).intent;
  const tick = (ms = 15) => new Promise((resolve) => setTimeout(resolve, ms));

  it('a worker that dies after the provider accepted: uncertain, reconciled to sent, the file went out ONCE', async () => {
    const { service, dispatcher, upload } = setup({ capabilities: { mediaKinds: ['image/png'], sendDedupe: true } });
    const intent = enqueueFile(service, upload(png()).id);
    rig.connector.hangAfterAccept = true;
    void dispatcher({ rpcTimeoutMs: 600_000 }).dispatchDue();
    await tick();
    rig.connector.hangAfterAccept = false;

    const restarted = dispatcher();
    expect(restarted.recover()).toEqual({ uncertain: 1, released: 0 });
    expect(await restarted.dispatchDue()).toEqual([]); // uncertain is never re-sent by itself
    const [rep] = await restarted.reconcileAllUncertain();
    expect(rep.intent.status).toBe('sent');
    expect(rig.connector.providerSendCount).toBe(1);
    expect(count(rig.fx.a, 'care_messages', "direction = 'out'")).toBe(1);
  });

  it('no evidence after a crash (Zalo cannot dedupe): manual review, not a second send', async () => {
    const { service, dispatcher, upload } = setup();
    const intent = enqueueFile(service, upload(png()).id, 'owner-file-crash2');
    rig.connector.hangAfterAccept = true;
    rig.connector.reconcileEvidence = false;
    void dispatcher({ rpcTimeoutMs: 600_000 }).dispatchDue();
    await tick();
    rig.connector.hangAfterAccept = false;
    const restarted = dispatcher();
    restarted.recover();
    await restarted.reconcileAllUncertain();
    expect(service.get(intent.id)!.status).toBe('needs_review');
    expect(await restarted.dispatchDue()).toEqual([]);
    expect(rig.connector.providerSendCount).toBe(1);
  });

  it('a definite failure (rate limit) retries with the same token and the same verified bytes', async () => {
    const { service, dispatcher, upload } = setup();
    const bytes = pdf('bang gia');
    const intent = enqueueFile(service, upload(bytes, 'bang-gia.pdf').id, 'owner-file-retry1');
    rig.connector.failures.push(new CareError('RATE_LIMITED', 'slow down', 429, { retryAfterMs: 1_000 }));
    const [first] = await dispatcher().dispatchDue();
    expect(first.result).toBe('retry_wait');
    rig.clock.t += 2_000;
    const [second] = await dispatcher().dispatchDue();
    expect(second.result).toBe('sent');
    expect(rig.connector.dispatchCalls).toHaveLength(2);
    const [c1, c2] = rig.connector.dispatchCalls as Array<Extract<DeliveryCommand, { kind: 'chat' }>>;
    expect(c1.adapterRetryToken).toBe(c2.adapterRetryToken);
    expect(c2.attachments![0].data!.equals(bytes)).toBe(true);
    expect(rig.connector.providerSendCount).toBe(1);
    expect(service.get(intent.id)!.status).toBe('sent');
  });

  it('a file that went missing or changed before the send parks the intent for review: no attempt, no RPC', async () => {
    const { service, dispatcher, upload } = setup();
    const rec = upload(png());
    const intent = enqueueFile(service, rec.id, 'owner-file-gone1');
    fs.rmSync(path.join(dir, `${rec.id}.bin`));
    const [report] = await dispatcher().dispatchDue();
    expect(report).toMatchObject({ result: 'needs_review', rpc: false, reason: 'ATTACHMENT_UNAVAILABLE' });
    expect(rig.storesA.outbox.listAttempts(intent.id)).toHaveLength(0);
    expect(rig.connector.dispatchCalls).toHaveLength(0);
  });

  it('a connector that cannot send the type: review, nothing sent', async () => {
    const { service, dispatcher, upload } = setup({ capabilities: { mediaKinds: ['image/png'], sendDedupe: false } });
    enqueueFile(service, upload(pdf(), 'a.pdf').id, 'owner-file-pdf01');
    const [report] = await dispatcher().dispatchDue();
    expect(report).toMatchObject({ result: 'needs_review', rpc: false, reason: 'UNSUPPORTED_CAPABILITY' });
    expect(rig.connector.dispatchCalls).toHaveLength(0);
  });

  it('prune keeps what an open intent needs and drops old unused uploads', () => {
    const { media, service, upload } = setup();
    const used = upload(png(1, 1, 'used'));
    const unused = upload(png(1, 1, 'unused'));
    enqueueFile(service, used.id, 'owner-file-keep1');
    const later = Date.now() + 8 * 24 * 60 * 60_000;
    expect(media.prune(new Set([used.id]), later)).toBe(1);
    expect(media.get(used.id)).not.toBeNull();
    expect(media.get(unused.id)).toBeNull();
    expect(fs.existsSync(path.join(dir, `${unused.id}.bin`))).toBe(false);
  });
});
