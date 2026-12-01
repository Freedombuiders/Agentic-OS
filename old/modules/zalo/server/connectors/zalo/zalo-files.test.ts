/**
 * Owner files (images, PDF) from Care to Zalo: connector -> daemon client -> control channel (loopback) -> daemon care
 * routes -> zca adapter -> fake zca-js. Synthetic bytes, no session, no network.
 */
import crypto from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChatDeliveryCommand, DeliveryAttachment } from '../../../../_lib/care-kit/index.js';
import { DaemonZaloTransport } from './daemon-transport.js';
import { CONTROL_TOKEN, makeDaemonWorld, type DaemonWorld } from './daemon-test-kit.js';
import { ZaloCareConnector } from './zalo-connector.js';
import { cmd, expectCode, makeZaloRig, rawIn, type ZaloRig } from './zalo-test-kit.js';

let rig: ZaloRig;
let w: DaemonWorld;
afterEach(() => rig?.close());

function png(salt = 'a'): Buffer {
  const ihdr = Buffer.alloc(25);
  ihdr.writeUInt32BE(13, 0);
  ihdr.write('IHDR', 4, 'latin1');
  ihdr.writeUInt32BE(640, 8);
  ihdr.writeUInt32BE(480, 12);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, Buffer.from(`IDAT${salt}`)]);
}
const pdf = () => Buffer.from('%PDF-1.4\n% bao gia\n%%EOF\n');
const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');

function file(data: Buffer, fileName: string, mimeType: string, extra: Partial<DeliveryAttachment> = {}): DeliveryAttachment {
  return { mediaId: `om_${sha(data).slice(0, 16)}`, fileName, mimeType, sizeBytes: data.length, sha256: sha(data), data, ...extra };
}

function setup() {
  w = makeDaemonWorld();
  rig = makeZaloRig();
  const transport = new DaemonZaloTransport({ call: w.call, zaloAccountIdOf: () => 'zalo-1', now: () => rig.clock.t });
  const connector = new ZaloCareConnector({ transport, getActiveEpoch: () => rig.state.epoch, now: () => rig.clock.t, resolveThreadKind: () => 'user' });
  return { transport, connector };
}

const withFiles = (files: DeliveryAttachment[], over: Partial<ChatDeliveryCommand> = {}) =>
  cmd(rig, { target: { externalConversationKey: 'u-1' }, text: '', attachments: files, ...over });

describe('sending owner files over the daemon', () => {
  it('a photo without text: one Zalo message with the exact bytes, name and pixel size; the id comes back', async () => {
    const { connector, transport } = setup();
    expect((await transport.features('care-1')).sendMedia).toEqual(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    const bytes = png();
    const res = await connector.dispatch(withFiles([file(bytes, 'anh.png', 'image/png', { width: 640, height: 480 })]));
    expect(res).toMatchObject({ outcome: 'accepted', nativeMessageId: '7400000000000000001' });
    expect(w.api.sent).toHaveLength(1);
    const sent = w.api.sent[0];
    expect(sent.msg).toBe('');
    expect(sent.files).toHaveLength(1);
    expect(sent.files![0].filename).toBe('anh.png');
    expect(sent.files![0].bytes.equals(bytes)).toBe(true);
    expect(sent.files![0].metadata).toEqual({ totalSize: bytes.length, width: 640, height: 480 });
  });

  it('text + PDF + photo: every part named, the first is the message id; a repeat of the request returns the same ack', async () => {
    const { connector } = setup();
    const c = withFiles([file(pdf(), 'bao-gia.pdf', 'application/pdf'), file(png('b'), 'anh.png', 'image/png')], { text: 'Gửi chị báo giá' });
    const res = await connector.dispatch(c);
    expect(res).toMatchObject({ outcome: 'accepted', nativeMessageId: '7400000000000000001' });
    expect(w.api.sent).toHaveLength(1); // one zca-js call; it made three Zalo messages (text, pdf, photo)
    expect(await connector.dispatch(c)).toMatchObject({ outcome: 'accepted', nativeMessageId: '7400000000000000001' });
    expect(w.api.sent).toHaveLength(1);
  });

  it('a part without an id makes the whole delivery uncertain (never resent by itself)', async () => {
    const { connector } = setup();
    w.api.sendImpl = async () => ({ message: { msgId: '7400000000000009001' }, attachment: [{}] });
    const c = withFiles([file(pdf(), 'bao-gia.pdf', 'application/pdf')], { text: 'kèm báo giá' });
    expect((await connector.dispatch(c)).outcome).toBe('uncertain');
    await expectCode(() => connector.dispatch(c), 'UNRESOLVED_UNCERTAINTY');
    expect(w.api.sent).toHaveLength(1);
  });

  it('a failure part-way through a multi-part send is uncertain, even when Zalo names an error code', async () => {
    const { connector } = setup();
    w.api.sendImpl = async () => {
      throw new Error('[zalo:114] upload failed');
    };
    await expectCode(() => connector.dispatch(withFiles([file(png('x'), 'a.png', 'image/png'), file(png('y'), 'b.png', 'image/png')])), 'NETWORK_TIMEOUT');
  });

  it('a body over the daemon cap (413) is a definite refusal: nothing was sent, no uncertainty', async () => {
    const { connector } = setup();
    w.fault = { mode: 'status', status: 413 };
    await expectCode(() => connector.dispatch(withFiles([file(png(), 'anh.png', 'image/png')])), 'TERMINAL_REJECTION');
    expect(w.api.sent).toHaveLength(0);
  });

  it('bytes that do not match the hash, a type Zalo cannot take, and a bot command never reach zca-js', async () => {
    const { connector } = setup();
    const good = file(png(), 'anh.png', 'image/png');
    await expectCode(() => connector.dispatch(withFiles([{ ...good, data: png('tampered') }])), 'INVALID_COMMAND');
    await expectCode(() => connector.dispatch(withFiles([{ ...good, mimeType: 'image/gif' }])), 'INVALID_COMMAND');
    await expectCode(() => connector.dispatch(withFiles([good], { actor: 'auto' })), 'INVALID_COMMAND');
    await expectCode(() => connector.dispatch(withFiles([good], { actor: 'approved' })), 'INVALID_COMMAND');
    await expectCode(() => connector.dispatch(withFiles([{ ...good, data: undefined }])), 'INVALID_COMMAND');
    expect(w.api.sent).toHaveLength(0);
  });
});

describe('the daemon re-checks files on its side of the channel', () => {
  const send = (body: Record<string, unknown>) =>
    w.control.handle({ method: 'POST', parts: ['care', 'accounts', 'zalo-1', 'send'], query: new URLSearchParams(), body, token: CONTROL_TOKEN });
  const wireFile = (data: Buffer, over: Record<string, unknown> = {}) => ({
    fileName: 'anh.png',
    mimeType: 'image/png',
    sizeBytes: data.length,
    sha256: sha(data),
    data: data.toString('base64'),
    ...over,
  });
  const base = { threadId: 'u-1', threadKind: 'user', requestId: 'req-files-1', ownerEpoch: 1, text: '' };

  it('refuses files from a non-owner actor, a hash or type mismatch, a lying extension, and files on a quoted reply', async () => {
    setup();
    const data = png();
    const cases: Array<Record<string, unknown>> = [
      { ...base, actor: 'auto', files: [wireFile(data)] },
      { ...base, actor: 'approved', files: [wireFile(data)] },
      { ...base, actor: 'manual', files: [wireFile(data, { sha256: sha(png('other')) })] },
      { ...base, actor: 'manual', files: [wireFile(data, { mimeType: 'application/pdf', fileName: 'a.pdf' })] },
      { ...base, actor: 'manual', files: [wireFile(data, { fileName: 'anh.exe' })] },
      { ...base, actor: 'manual', files: [wireFile(data, { fileName: '../anh.png' })] },
      { ...base, actor: 'manual', files: [] },
    ];
    for (const body of cases) {
      const res = await send(body);
      expect(res?.status).toBe(400);
      expect(res?.data).toMatchObject({ ok: false, kind: 'rejected' });
    }
    expect(w.api.sent).toHaveLength(0);
  });

  it('a request id is bound to its files: the same id with other files is refused, never a second send', async () => {
    setup();
    const ok = await send({ ...base, actor: 'manual', files: [wireFile(png('1'))] });
    expect(ok?.data).toMatchObject({ ok: true });
    const other = await send({ ...base, actor: 'manual', files: [wireFile(png('2'))] });
    expect(other?.status).toBe(409);
    expect(w.api.sent).toHaveLength(1);
  });
});

describe('own echoes of the extra parts', () => {
  it('are not shown a second time: only the first part becomes the (already booked) message, and it confirms the delivery', async () => {
    rig = makeZaloRig();
    rig.transport.featureSet = { ...rig.transport.featureSet, sendMedia: ['image/png', 'application/pdf'] };
    rig.transport.echoOwnSends = false;
    rig.transport.send = async () => ({ msgId: '7100000000000000001', partIds: ['7100000000000000001', '7100000000000000002'], tsMs: rig.clock.t });
    const c = cmd(rig, { text: 'ảnh đây', attachments: [file(pdf(), 'a.pdf', 'application/pdf')] });
    expect((await rig.connector.dispatch(c)).outcome).toBe('accepted');

    for (const id of ['7100000000000000001', '7100000000000000002']) {
      rig.transport.pushLive(rawIn({ isSelf: true, data: { msgId: id, uidFrom: 'own-uid-1', idTo: 'peer-1', content: 'x' } }));
    }
    const slice = await rig.connector.sync({ accountId: rig.account.id });
    const created = slice.events.filter((e) => e.type === 'message.created');
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ message: { nativeMessageId: '7100000000000000001' } });
    expect(slice.events.filter((e) => e.type === 'delivery.confirmed')).toHaveLength(1);
  });
});
