// [BW] Zalo OA: lưu khoá → tạo nick oa:<id>, hỏi tin vào hộp thư, gửi trả lời qua API tin tư vấn, webhook kiểm chữ ký.
// Mã người dùng / mã tin của Zalo dài 19 chữ số (vượt 2^53) và nằm trong JSON dưới dạng số: test giả lập đúng như vậy.
import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';
import { getZaloManager } from '../zalo/registry.js';
import type { ZaloLibLike } from '../zalo/types.js';
import { splitText, verifyWebhook } from './client.js';
import { handleWebhook, oaStatus, pollOnce, saveConfig, zaloOaFeature } from './service.js';

const noLib: ZaloLibLike = {
  loginQR: async () => { throw new Error('không dùng'); },
  login: async () => { throw new Error('không dùng'); },
} as unknown as ZaloLibLike;

const OA = '1234567890123456789';
const U1 = '3021987654321098765';
const U9 = '3021987654321098799';
const ACC = `oa:${OA}`;
const SENT_ID = '7000000000000000001';

// Chuỗi số dài phải tới server dưới dạng số trong JSON (như Zalo trả), không phải chuỗi.
const rawJson = (v: unknown) => JSON.stringify(v).replace(/"(\d{16,})"/g, '$1');

const calls: { url: string; init?: RequestInit }[] = [];
const now = Date.now();
const M1 = { src: 1, time: now - 60_000, type: 'text', message: 'Shop ơi size 37 màu hồng còn không ạ?', message_id: '9100000000000000001', from_id: U1, to_id: OA, from_display_name: 'Thu Hà' };
const M2 = { src: 0, time: now - 30_000, type: 'text', message: 'Dạ còn chị ơi', message_id: '9100000000000000002', from_id: OA, to_id: U1, to_display_name: 'Thu Hà' };
const M3 = { src: 1, time: now - 10_000, type: 'photo', message: '', message_id: '9100000000000000003', from_id: U1, to_id: OA, url: 'https://img/1.jpg', thumb: 'https://img/t1.jpg' };
// listrecentchat chỉ trả tin cuối của mỗi hội thoại; đọc cả hội thoại mới thấy 2 tin trước.
const RECENT = [M3];
const CONVERSATION = [M3, M2, M1];

function mockFetch() {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const ok = (data: unknown) => new Response(rawJson({ error: 0, message: 'Success', data }), { status: 200 });
    if (url.includes('/oa/getoa')) return ok({ oa_id: OA, name: 'Bluewind', avatar: null });
    if (url.includes('/oa/listrecentchat')) return ok(url.includes('%22offset%22%3A0') ? RECENT : []);
    if (url.includes('/oa/conversation')) return ok(url.includes(encodeURIComponent(`"user_id":${U1},`)) ? CONVERSATION : []);
    if (url.includes('/oa/message/cs')) return ok({ message_id: SENT_ID });
    if (url.includes('/oa/user/detail')) return ok({ display_name: 'Thu Hà', shared_info: { phone: '84912345678' } });
    return new Response(JSON.stringify({ error: -1, message: 'not mocked' }), { status: 200 });
  }));
}

function setup() {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  const ctx: ServerContext = { db: openDb(':memory:'), dataDir: '/tmp/x', log: () => {} };
  getZaloManager(ctx, { lib: noLib, echoDelayMs: 0, profileDelayMs: 0 });
  return ctx;
}

const threadOf = (ctx: ServerContext, peer: string) =>
  ctx.db.prepare('SELECT id, peer_id FROM zalo_threads WHERE account_id=? AND peer_id=?').get(ACC, peer) as { id: number; peer_id: string } | undefined;

afterEach(() => {
  vi.unstubAllGlobals();
  calls.length = 0;
  zaloOaFeature.stop();
});

describe('Zalo OA', () => {
  it('lưu khoá → nối OA, khoá được mã hoá, hiện như một nick', async () => {
    mockFetch();
    const ctx = setup();
    const st = await saveConfig(ctx, { appId: 'app1', secretKey: 'sk', accessToken: 'tok-123', refreshToken: 'rt' });
    expect(st).toMatchObject({ configured: true, connected: true, oaId: OA, oaName: 'Bluewind', accountId: ACC });
    expect(st.saved.sort()).toEqual(['accessToken', 'refreshToken', 'secretKey']);
    const raw = ctx.db.prepare('SELECT secrets_enc FROM zalo_oa').get() as { secrets_enc: string };
    expect(raw.secrets_enc.startsWith('v1:')).toBe(true);
    expect(raw.secrets_enc).not.toContain('tok-123');
    const acc = ctx.db.prepare('SELECT label, send_enabled FROM zalo_accounts WHERE id=?').get(ACC);
    expect(acc).toEqual({ label: 'Zalo OA · Bluewind', send_enabled: 1 });
    expect(calls[0]!.init?.headers).toMatchObject({ access_token: 'tok-123' });
  });

  it('hỏi tin: đọc cả hội thoại khi có tin mới, mã dài giữ nguyên, không trùng khi hỏi lại', async () => {
    mockFetch();
    const ctx = setup();
    zaloOaFeature.start(ctx);
    await saveConfig(ctx, { appId: 'app1', accessToken: 'tok' });
    expect(await pollOnce(ctx)).toEqual({ fetched: 3 });
    await pollOnce(ctx);
    // Lần hỏi thứ hai tin cuối đã lưu: không đọc lại hội thoại.
    expect(calls.filter((c) => c.url.includes('/oa/conversation'))).toHaveLength(1);
    const msgs = ctx.db.prepare('SELECT sender, kind, text, ext_id FROM zalo_messages ORDER BY sent_at').all() as { sender: string; kind: string; text: string; ext_id: string }[];
    expect(msgs.map((m) => m.kind)).toEqual(['text', 'text', 'image']);
    expect(msgs.map((m) => m.ext_id)).toEqual([M1.message_id, M2.message_id, M3.message_id]);
    expect(msgs[0]!.text).toContain('size 37');
    expect(msgs[0]!.sender).not.toBe(msgs[1]!.sender);
    const th = threadOf(ctx, U1)!;
    expect(th.peer_id).toBe(U1);
    expect(oaStatus(ctx).conversations).toBe(1);
  });

  it('trả lời đi qua API tin tư vấn; tin dài hơn 2000 ký tự chia thành nhiều tin', async () => {
    mockFetch();
    const ctx = setup();
    zaloOaFeature.start(ctx);
    await saveConfig(ctx, { appId: 'app1', accessToken: 'tok' });
    await pollOnce(ctx);
    const th = threadOf(ctx, U1)!;

    const r = await getZaloManager(ctx).send(ACC, th.id, 'Dạ size 37 hồng còn 4 đôi ạ', 'manual');
    expect(r).toMatchObject({ ok: true, extId: SENT_ID });
    const sent = calls.filter((c) => c.url.includes('/message/cs'));
    expect(JSON.parse(String(sent[0]!.init?.body))).toEqual({ recipient: { user_id: U1 }, message: { text: 'Dạ size 37 hồng còn 4 đôi ạ' } });

    calls.length = 0;
    const long = Array.from({ length: 60 }, (_, i) => `Câu ${i + 1}: German Trainer da lộn, đế cao su, êm chân cả ngày.`).join(' ');
    expect(long.length).toBeGreaterThan(2000);
    expect((await getZaloManager(ctx).send(ACC, th.id, long, 'manual')).ok).toBe(true);
    const parts = calls.filter((c) => c.url.includes('/message/cs')).map((c) => JSON.parse(String(c.init?.body)).message.text as string);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 2000)).toBe(true);
    expect(parts.join(' ')).toBe(long);

    const img = await getZaloManager(ctx).send(ACC, th.id, '', 'manual', { data: Buffer.from('x'), filename: 'a.jpg' } as never);
    expect(img.ok).toBe(false);
  });

  it('chia tin: cắt ở xuống dòng / câu, không đoạn nào quá giới hạn', () => {
    expect(splitText('ngắn')).toEqual(['ngắn']);
    expect(splitText('Dòng thứ nhất.\nDòng hai', 20)).toEqual(['Dòng thứ nhất.', 'Dòng hai']);
    expect(splitText('Câu đầu khá dài. Câu sau', 20)).toEqual(['Câu đầu khá dài.', 'Câu sau']);
    expect(splitText('x'.repeat(45), 20)).toEqual(['x'.repeat(20), 'x'.repeat(20), 'x'.repeat(5)]);
  });

  it('khách chia sẻ số điện thoại → nối với khách CRM', async () => {
    mockFetch();
    const ctx = setup();
    zaloOaFeature.start(ctx);
    await saveConfig(ctx, { appId: 'app1', accessToken: 'tok' });
    await getZaloManager(ctx).lookupProfile(ACC, U1);
    expect(calls.some((c) => c.url.includes('/oa/user/detail') && c.url.includes(encodeURIComponent(`"user_id":"${U1}"`)))).toBe(true);
    const c = ctx.db.prepare('SELECT c.name, c.phone_norm FROM crm_contacts c JOIN crm_contact_links l ON l.contact_id=c.id WHERE l.account_id=? AND l.peer_id=?').get(ACC, U1);
    expect(c).toEqual({ name: 'Thu Hà', phone_norm: '0912345678' });
  });

  it('webhook: sai chữ ký thì bỏ, đúng thì vào hộp thư (mã khách dạng số dài vẫn đúng)', async () => {
    mockFetch();
    const ctx = setup();
    await saveConfig(ctx, { appId: 'app1', accessToken: 'tok', oaSecretKey: 'oasec' });
    const body = rawJson({ app_id: 'app1', event_name: 'user_send_text', timestamp: String(now), sender: { id: U9 }, recipient: { id: OA }, message: { msg_id: 'w1', text: 'Giày êm không shop?' } });
    expect(body).toContain(`"id":${U9}`);
    const mac = crypto.createHash('sha256').update('app1' + body + String(now) + 'oasec').digest('hex');
    expect(verifyWebhook('app1', body, String(now), 'oasec', `mac=${mac}`)).toBe(true);
    expect(verifyWebhook('app1', body, String(now), 'oasec', mac.toUpperCase())).toBe(true);
    expect(handleWebhook(ctx, body, 'mac=deadbeef')).toEqual({ ok: false, reason: 'bad-signature' });
    expect(handleWebhook(ctx, body, mac)).toEqual({ ok: true });
    const m = ctx.db.prepare('SELECT m.text FROM zalo_messages m JOIN zalo_threads t ON t.id=m.thread_id WHERE t.peer_id=?').get(U9);
    expect(m).toEqual({ text: 'Giày êm không shop?' });
  });
});
