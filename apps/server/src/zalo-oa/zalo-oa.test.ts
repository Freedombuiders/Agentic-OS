// [BW] Zalo OA: lưu khoá → tạo nick oa:<id>, hỏi tin vào hộp thư, gửi trả lời qua API tin tư vấn, webhook kiểm chữ ký.
import crypto from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';
import { getZaloManager } from '../zalo/registry.js';
import type { ZaloLibLike } from '../zalo/types.js';
import { verifyWebhook } from './client.js';
import { handleWebhook, oaStatus, pollOnce, saveConfig, zaloOaFeature } from './service.js';

const noLib: ZaloLibLike = {
  loginQR: async () => { throw new Error('không dùng'); },
  login: async () => { throw new Error('không dùng'); },
} as unknown as ZaloLibLike;

const calls: { url: string; init?: RequestInit }[] = [];
const now = Date.now();
const RECENT = [
  { src: 1, time: now - 60_000, type: 'text', message: 'Shop ơi size 37 màu hồng còn không ạ?', message_id: 'm1', from_id: 'u1', to_id: 'oa1', from_display_name: 'Thu Hà' },
  { src: 0, time: now - 30_000, type: 'text', message: 'Dạ còn chị ơi', message_id: 'm2', from_id: 'oa1', to_id: 'u1', to_display_name: 'Thu Hà' },
  { src: 1, time: now - 10_000, type: 'photo', message: '', message_id: 'm3', from_id: 'u1', to_id: 'oa1', url: 'https://img/1.jpg', thumb: 'https://img/t1.jpg' },
];

function mockFetch() {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const ok = (data: unknown) => new Response(JSON.stringify({ error: 0, message: 'Success', data }), { status: 200 });
    if (url.includes('/oa/getoa')) return ok({ oa_id: 'oa1', name: 'Bluewind', avatar: null });
    if (url.includes('/oa/listrecentchat')) return ok(url.includes('%22offset%22%3A0') ? RECENT : []);
    if (url.includes('/oa/message/cs')) return ok({ message_id: 'sent-1' });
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
    expect(st).toMatchObject({ configured: true, connected: true, oaId: 'oa1', oaName: 'Bluewind', accountId: 'oa:oa1' });
    expect(st.saved.sort()).toEqual(['accessToken', 'refreshToken', 'secretKey']);
    const raw = ctx.db.prepare('SELECT secrets_enc FROM zalo_oa').get() as { secrets_enc: string };
    expect(raw.secrets_enc.startsWith('v1:')).toBe(true);
    expect(raw.secrets_enc).not.toContain('tok-123');
    const acc = ctx.db.prepare("SELECT label, send_enabled FROM zalo_accounts WHERE id='oa:oa1'").get();
    expect(acc).toEqual({ label: 'Zalo OA · Bluewind', send_enabled: 1 });
    expect(calls[0]!.init?.headers).toMatchObject({ access_token: 'tok-123' });
  });

  it('hỏi tin: tin khách vào hộp thư, không trùng khi hỏi lại; trả lời đi qua API tin tư vấn', async () => {
    mockFetch();
    const ctx = setup();
    zaloOaFeature.start(ctx);
    await saveConfig(ctx, { appId: 'app1', accessToken: 'tok' });
    await pollOnce(ctx);
    await pollOnce(ctx);
    const msgs = ctx.db.prepare('SELECT sender, kind, text FROM zalo_messages ORDER BY sent_at').all() as { sender: string; kind: string; text: string }[];
    expect(msgs.map((m) => m.kind)).toEqual(['text', 'text', 'image']);
    expect(msgs[0]!.text).toContain('size 37');
    expect(msgs[0]!.sender).not.toBe(msgs[1]!.sender);
    const th = ctx.db.prepare("SELECT id, peer_id FROM zalo_threads WHERE account_id='oa:oa1'").get() as { id: number; peer_id: string };
    expect(th.peer_id).toBe('u1');
    expect(oaStatus(ctx).conversations).toBe(1);

    const r = await getZaloManager(ctx).send('oa:oa1', th.id, 'Dạ size 37 hồng còn 4 đôi ạ', 'manual');
    expect(r).toMatchObject({ ok: true, extId: 'sent-1' });
    const sent = calls.find((c) => c.url.includes('/message/cs'))!;
    expect(JSON.parse(String(sent.init?.body))).toEqual({ recipient: { user_id: 'u1' }, message: { text: 'Dạ size 37 hồng còn 4 đôi ạ' } });
    const img = await getZaloManager(ctx).send('oa:oa1', th.id, '', 'manual', { data: Buffer.from('x'), filename: 'a.jpg' } as never);
    expect(img.ok).toBe(false);
  });

  it('khách chia sẻ số điện thoại → nối với khách CRM', async () => {
    mockFetch();
    const ctx = setup();
    zaloOaFeature.start(ctx);
    await saveConfig(ctx, { appId: 'app1', accessToken: 'tok' });
    await getZaloManager(ctx).lookupProfile('oa:oa1', 'u1');
    const c = ctx.db.prepare("SELECT c.name, c.phone_norm FROM crm_contacts c JOIN crm_contact_links l ON l.contact_id=c.id WHERE l.account_id='oa:oa1' AND l.peer_id='u1'").get();
    expect(c).toEqual({ name: 'Thu Hà', phone_norm: '0912345678' });
  });

  it('webhook: sai chữ ký thì bỏ, đúng thì vào hộp thư', async () => {
    mockFetch();
    const ctx = setup();
    await saveConfig(ctx, { appId: 'app1', accessToken: 'tok', oaSecretKey: 'oasec' });
    const body = JSON.stringify({ app_id: 'app1', event_name: 'user_send_text', timestamp: String(now), sender: { id: 'u9' }, recipient: { id: 'oa1' }, message: { msg_id: 'w1', text: 'Giày êm không shop?' } });
    const mac = crypto.createHash('sha256').update('app1' + body + String(now) + 'oasec').digest('hex');
    expect(verifyWebhook('app1', body, String(now), 'oasec', `mac=${mac}`)).toBe(true);
    expect(handleWebhook(ctx, body, 'mac=deadbeef')).toEqual({ ok: false, reason: 'bad-signature' });
    expect(handleWebhook(ctx, body, `mac=${mac}`)).toEqual({ ok: true });
    const m = ctx.db.prepare("SELECT m.text FROM zalo_messages m JOIN zalo_threads t ON t.id=m.thread_id WHERE t.peer_id='u9'").get();
    expect(m).toEqual({ text: 'Giày êm không shop?' });
  });
});
