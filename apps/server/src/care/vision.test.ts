// Đọc ảnh khách gửi (bill chuyển khoản…) bằng Claude rồi đưa vào lời nhắn cho bot GenBot.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
const { agentThread } = await import('./agent-thread.js');
const { imageUrlOf } = await import('./vision.js');

const IMG = 'https://content.example/bill.jpg';
const SEEN = 'Bill chuyển khoản thành công 300.000đ tới CTY CP ECO GROW, nội dung: Thao coc ao dai';
let ctx: ServerContext;
let calls: { anthropic: number; body?: any };

function img(o: Partial<NormalizedMessage> = {}): NormalizedMessage {
  return { accountId: 'me', peerId: 'dm1', kind: 'dm', isSelf: false, extId: `e${Math.random()}`, text: '', msgKind: 'image', sentAtMs: Date.now(), senderName: 'Thảo', media: { url: IMG } as any, ...o };
}

beforeEach(async () => {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  process.env.ANTHROPIC_API_KEY = 'sk-test';
  m.role.mockReset(); m.byId.mockReset();
  calls = { anthropic: 0 };
  vi.stubGlobal('fetch', vi.fn(async (input: any, init?: any) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url === IMG) return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
    if (String(url).includes('api.anthropic.com')) {
      calls.anthropic++;
      calls.body = JSON.parse(typeof init?.body === 'string' ? init.body : await new Response(init?.body).text());
      return new Response(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: SEEN }], usage: { input_tokens: 1, output_tokens: 1 } }), { headers: { 'content-type': 'application/json' } });
    }
    return new Response('nf', { status: 404 });
  }));
  ctx = { db: openDb(':memory:'), dataDir: '/tmp/v' + Math.random(), log: () => {} };
  await ctx.db.prepare("INSERT INTO zalo_accounts (id,label) VALUES ('me','Nick')").run();
  ctx.db.prepare('INSERT INTO bots(id,name,role,bot_id,base_url,key_cipher,key_last4,max_runs_day,paused) VALUES (@id,@name,@role,@bot_id,@base_url,@key_cipher,@key_last4,@max_runs_day,@paused)').run({ id: 'd', name: 'Bot d', role: 'cskh', bot_id: 'g-d', base_url: 'http://127.0.0.1:8800', key_cipher: createCipher('k').encrypt('secret-key-abcd'), key_last4: 'abcd', max_runs_day: 50, paused: 0 });
});
afterEach(() => { vi.unstubAllGlobals(); delete process.env.ANTHROPIC_API_KEY; });

const conv = async () => (await ctx.db.prepare("SELECT c.id FROM care_conversations c JOIN zalo_threads t ON t.id=c.thread_id WHERE t.peer_id='dm1'").get()) as { id: number };

describe('đọc ảnh khách gửi', () => {
  it('khách chỉ gửi bill: bot đọc ảnh, soạn trả lời thay vì chuyển người; đọc một lần rồi dùng lại', async () => {
    m.role.mockResolvedValue({ ok: true, text: '{"action":"reply","text":"Dạ em nhận bill 300k rồi ạ, em kiểm tra rồi báo chị nha"}', botName: 'B' });
    await ingestMessage(ctx, img());
    const c = await conv();
    const r = await runBotTurn(ctx, c.id, { manual: false });
    expect(r).toMatchObject({ ok: true, action: 'reply' });
    expect(calls.anthropic).toBe(1);
    expect(calls.body.model).toBe('claude-opus-5-5');
    expect(calls.body.messages[0].content[0]).toMatchObject({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg' } });
    const prompt = m.role.mock.calls[0]![2].prompt as string;
    expect(prompt).toContain(`[Ảnh khách gửi: ${SEEN}]`);
    expect(prompt).not.toContain('bot không xem được');
    // Agent ngoài cũng thấy phần đọc ảnh, không gọi Claude lần nữa
    const th = await agentThread(ctx, c.id, 30);
    expect(th!.messages.at(-1)).toMatchObject({ kind: 'image', imageNote: SEEN });
    expect(calls.anthropic).toBe(1);
  });

  it('không có key thì như cũ: khách chỉ gửi ảnh thì chuyển người', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    await ingestMessage(ctx, img());
    const r = await runBotTurn(ctx, (await conv()).id, { manual: false });
    expect(r).toMatchObject({ ok: false });
    expect(calls.anthropic).toBe(0);
    expect(m.role).not.toHaveBeenCalled();
  });

  it('chỉ đọc ảnh (không đọc sticker, video, link)', () => {
    expect(imageUrlOf('image', JSON.stringify({ url: IMG }))).toBe(IMG);
    expect(imageUrlOf('sticker', JSON.stringify({ url: IMG }))).toBeNull();
    expect(imageUrlOf('video', JSON.stringify({ url: IMG }))).toBeNull();
    expect(imageUrlOf('image', null)).toBeNull();
  });
});
