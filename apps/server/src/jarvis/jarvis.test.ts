import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { GenbotLinkError } from '../genbot/bots.js';
import { ensureJarvisBot, updateLive, savedJarvisBotId } from './genbot.js';
import { applyCeoScreenBlock, applyJarvisBlock, ceoSoulIsCurrent, soulIsCurrent } from './soul.js';
import { buildBrief } from './brief.js';
import { JARVIS_TOOLS } from './tools.js';
import { getScreen, recentJarvisEvents, resetJarvisEvents, setScreen, subscribeJarvis } from './events.js';
import { settingsOf } from '../pg/settings.js';

const UI = 'http://127.0.0.1:8799';
let ctx: ServerContext;
beforeEach(() => {
  ctx = { db: openDb(':memory:'), dataDir: '', log: () => {} };
  resetJarvisEvents();
});

function fake(opts: { geminiReject?: boolean; provider?: string; voice?: string; geminiVoice?: string } = {}) {
  const bots: { id: string; name: string }[] = [];
  let soul = '';
  const calls: { m: string; body: any }[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    const m = `${init?.method ?? 'GET'} ${url.replace(UI, '')}`;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ m, body });
    const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s });
    if (m === 'GET /api/bots') return j({ bots });
    if (m === 'POST /api/bots') { bots.push({ id: 'jb1', name: body.name }); return j({ bot: { id: 'jb1' } }); }
    if (m === 'GET /api/bots/jb1/soul') return j({ soul, revision: 'r1' });
    if (m === 'PATCH /api/bots/jb1') { soul = body.soul; return j({ bot: { id: 'jb1' } }); }
    if (m === 'GET /api/config') return j({ live: { configured: true, provider: opts.provider, voice: opts.voice ?? '', geminiVoice: opts.geminiVoice ?? '' }, savedKeys: { openaiLiveKey: { configured: true, last4: '1234' }, geminiTtsKey: { configured: false } } });
    if (m === 'PUT /api/config') return body.tts && opts.geminiReject ? j({ error: 'Gemini rejected the API key' }, 400) : j({});
    if (m === 'PATCH /api/live/settings') return j({ live: {} });
    if (m === 'GET /api/live/call') return j({ call: null });
    return j({}, 404);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe('soul', () => {
  it('thêm khối, giữ phần của chủ, idempotent', () => {
    const a = applyJarvisBlock('# Của chủ');
    expect(soulIsCurrent(a)).toBe(true);
    expect(a).toContain('# Của chủ');
    expect(applyJarvisBlock(a)).toBe(a);
  });
});

describe('ensureJarvisBot', () => {
  it('tạo rồi dùng lại, ghi SOUL một lần', async () => {
    const f = fake();
    const s = await ensureJarvisBot(ctx, { fetch: f.fn, ui: UI });
    expect(savedJarvisBotId(ctx)).toBe('jb1');
    expect(s.bot.exists).toBe(true);
    expect(s.bot.soulOk).toBe(true);
    await ensureJarvisBot(ctx, { fetch: f.fn, ui: UI });
    expect(f.calls.filter((c) => c.m === 'POST /api/bots')).toHaveLength(1);
    expect(f.calls.filter((c) => c.m === 'PATCH /api/bots/jb1')).toHaveLength(1);
  });
});

describe('updateLive', () => {
  it('map key, nhà cung cấp và giọng mặc định', async () => {
    const f = fake({ voice: 'marin' });
    await updateLive(ctx, { openaiKey: 'sk-x', provider: 'gemini' }, { fetch: f.fn, ui: UI });
    expect(f.calls.find((c) => c.m === 'PUT /api/config')!.body).toEqual({ live: { key: 'sk-x' } });
    expect(f.calls.find((c) => c.m === 'PATCH /api/live/settings')!.body).toEqual({ provider: 'gemini', geminiVoice: 'Charon' });
  });
  it('giọng OpenAI đi vào voice', async () => {
    const f = fake({ provider: 'openai' });
    await updateLive(ctx, { voice: 'cedar' }, { fetch: f.fn, ui: UI });
    expect(f.calls.find((c) => c.m.startsWith('PATCH'))!.body).toEqual({ voice: 'cedar' });
  });
  it('key Gemini bị từ chối thì báo lỗi 400', async () => {
    const f = fake({ geminiReject: true });
    const err = await updateLive(ctx, { geminiKey: 'bad' }, { fetch: f.fn, ui: UI }).catch((e) => e);
    expect(err).toBeInstanceOf(GenbotLinkError);
    expect(err.status).toBe(400);
    expect(err.message).toContain('Gemini rejected');
  });
});

describe('brief', () => {
  it('db trống: 5 thẻ và lời đọc không rỗng', async () => {
    const b = await buildBrief(ctx);
    expect(b.cards.map((c) => c.key)).toEqual(['care', 'sales', 'content', 'tasks', 'studio']);
    expect(b.spoken.length).toBeGreaterThan(0);
  });
});

const tool = (n: string) => JARVIS_TOOLS.find((t) => t.name === n)!;
describe('công cụ', () => {
  it('ui_open_page khớp theo từ khoá và phát sự kiện', async () => {
    const got: string[] = [];
    subscribeJarvis((e) => e.type === 'navigate' && got.push(e.path));
    const a = (await tool('ui_open_page').run(ctx, { query: 'mở CRM' } as never)) as { path: string; delivered: number };
    expect(a.path).toBe('/crm');
    expect(a.delivered).toBe(1);
    const b = (await tool('ui_open_page').run(ctx, { query: 'cho anh xem zalo' } as never)) as { path: string };
    expect(b.path).toBe('/care');
    expect(got).toEqual(['/crm', '/care']);
    expect(recentJarvisEvents().filter((e) => e.type === 'tool')).toHaveLength(2);
  });
  it('ui_open_page báo khi không có tab', async () => {
    const r = (await tool('ui_open_page').run(ctx, { path: '/studio' } as never)) as { delivered: number; note?: string };
    expect(r.delivered).toBe(0);
    expect(r.note).toBeTruthy();
  });
  it('jarvis_delegate từ chối bot lạ và ghi sự kiện lỗi', async () => {
    await expect(tool('jarvis_delegate').run(ctx, { botId: 'nope', task: 'làm gì đó nhé' } as never)).rejects.toThrow();
    expect(recentJarvisEvents().at(-1)).toMatchObject({ type: 'tool', ok: false });
  });
});

describe('startJarvisCall', () => {
  function liveFake(provider: string, answer: { status: number; body: unknown }) {
    const calls: { m: string; body: any }[] = [];
    const fn = (async (url: string, init?: RequestInit) => {
      const m = `${init?.method ?? 'GET'} ${url.replace(UI, '')}`;
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ m, body });
      const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s });
      if (m === 'GET /api/config') return j({ live: { configured: true, provider } });
      if (m === 'GET /api/bots') return j({ bots: [{ id: 'jb1', name: 'Jarvis', threadId: 't1' }] });
      if (m === 'POST /api/live/session') return j(answer.body, answer.status);
      if (m === 'POST /api/live/call/end') return j({ ok: true });
      return j({}, 404);
    }) as unknown as typeof fetch;
    return { fn, calls };
  }
  beforeEach(() => {
    void settingsOf(ctx.db).set('jarvis.genbot_bot_id', 'jb1');
  });

  it('OpenAI: gửi lời mời đúng bot + luồng chính, trả lời đáp', async () => {
    const { startJarvisCall } = await import('./genbot.js');
    const f = liveFake('openai', { status: 200, body: { call: { callId: 'c1' }, transport: { type: 'webrtc', sdp: 'v=0 answer' } } });
    const r = await startJarvisCall(ctx, 'v=0 offer', { fetch: f.fn, ui: UI });
    expect(r).toEqual({ callId: 'c1', sdp: 'v=0 answer' });
    expect(f.calls.find((c) => c.m === 'POST /api/live/session')?.body).toMatchObject({ botId: 'jb1', threadId: 't1', sdp: 'v=0 offer', client: 'web' });
  });

  it('Gemini: báo chuyển sang khung chat GenBot', async () => {
    const { startJarvisCall, JarvisCallError } = await import('./genbot.js');
    const f = liveFake('gemini', { status: 200, body: {} });
    const e = await startJarvisCall(ctx, 'v=0', { fetch: f.fn, ui: UI }).catch((x) => x);
    expect(e).toBeInstanceOf(JarvisCallError);
    expect(e.fallback).toBe(true);
    expect(f.calls.some((c) => c.m === 'POST /api/live/session')).toBe(false);
  });

  it('không có lời đáp: kết thúc cuộc gọi dở', async () => {
    const { startJarvisCall } = await import('./genbot.js');
    const f = liveFake('openai', { status: 200, body: { call: { callId: 'c2' } } });
    await expect(startJarvisCall(ctx, 'v=0', { fetch: f.fn, ui: UI })).rejects.toThrow();
    expect(f.calls.find((c) => c.m === 'POST /api/live/call/end')?.body).toEqual({ callId: 'c2' });
  });
});

describe('đọc màn hình', () => {
  const read = () => tool('ui_read_screen').run(ctx, {} as never) as Promise<Record<string, unknown>>;
  it('không có tab nào thì trả bản đã lưu, đánh dấu cũ', async () => {
    setScreen({ path: '/spa', title: 'Spa' });
    const r = await read();
    expect(r).toMatchObject({ path: '/spa', fresh: false });
    expect(r.note).toBeTruthy();
  });
  it('xin tab đang hiện báo lại và trả entities mới', async () => {
    setScreen({ path: '/old', title: 'Cũ' });
    subscribeJarvis((e) => {
      if (e.type !== 'screen_request') return;
      setScreen({ path: '/hidden', title: 'Ẩn', visible: false, reqId: e.reqId });
      setScreen({ path: '/spa/customers/c1', title: 'Lan', reqId: e.reqId, entities: [{ kind: 'spa.customer', id: 'c1', label: 'Lan (KH1)' }] });
    });
    const r = await read();
    expect(r).toMatchObject({ path: '/spa/customers/c1', fresh: true, entities: [{ id: 'c1' }] });
    expect(recentJarvisEvents().some((e) => e.type === 'screen_request')).toBe(false);
  });
  it('tab ẩn không đè màn hình tab đang hiện', () => {
    setScreen({ path: '/a', title: 'A' });
    setScreen({ path: '/b', title: 'B', visible: false });
    expect(getScreen()?.path).toBe('/a');
  });
});

describe('khối dặn bot CEO', () => {
  it('thêm vào cuối, giữ phần chủ viết, áp lại không nhân đôi', () => {
    const once = applyCeoScreenBlock('Bạn là CEO.');
    expect(once.startsWith('Bạn là CEO.')).toBe(true);
    expect(ceoSoulIsCurrent(once)).toBe(true);
    expect(applyCeoScreenBlock(once)).toBe(once);
    expect(ceoSoulIsCurrent('Bạn là CEO.')).toBe(false);
  });
});
