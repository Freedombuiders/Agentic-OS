import { beforeEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import type { ServerContext } from '../context.js';
import {
  CONTEXT_MARK, deleteAssistantThread, firstContext, listAssistantBots, listAssistantThreads, parseMessages, readAssistantThread, sendAssistantMessage,
  stripContext, type AssistantUser,
} from './service.js';

const cipher = createCipher('test-secret');
let ctx: ServerContext;
let n = 0;
function add(name: string, o: { key?: string | null; paused?: number } = {}) {
  const key = o.key === undefined ? 'secret-key-abcd' : o.key;
  ctx.db.prepare('INSERT INTO bots (id,name,role,bot_id,base_url,key_cipher,key_last4,max_runs_day,paused) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(`id${++n}`, name, 'cskh', `b${n}`, 'http://127.0.0.1:8800', key ? cipher.encrypt(key) : null, key ? key.slice(-4) : null, 50, o.paused ?? 0);
  return `id${n}`;
}
const owner: AssistantUser = { ref: 'owner', name: null, role: 'admin', owner: true };
const member: AssistantUser = { ref: 'passcode:7', name: 'Lan', role: 'member', owner: false };

/** GenBot giả: Bot API trả luồng, giao diện trả tin của luồng và danh sách bot có chức danh. */
function fakeGenbot(opts: { messages?: unknown[]; titles?: Record<string, string> } = {}) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    if (url.includes('/hooks/api/bots/')) {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      sent.push({ url, body });
      return new Response(JSON.stringify({ thread: (body.thread as string) ?? 'gt-1', status: 'working' }), { status: 202 });
    }
    if (url.endsWith('/api/bots')) {
      return new Response(JSON.stringify({ bots: Object.entries(opts.titles ?? {}).map(([id, title]) => ({ id, title })) }), { status: 200 });
    }
    if (url.includes('/api/threads/')) return new Response(JSON.stringify({ messages: opts.messages ?? [] }), { status: 200 });
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
  return { f, sent };
}

beforeEach(() => {
  resetGate();
  ctx = { db: openDb(':memory:'), dataDir: '', log: () => {} };
});

describe('bot mặc định', () => {
  it('chọn bot Tổng Giám đốc, bỏ bot tạm dừng và bot chưa có khoá', async () => {
    add('Chi');
    add('Tắt', { paused: 1 });
    add('Không khoá', { key: null });
    const an = add('An');
    const { f } = fakeGenbot({ titles: { b4: 'Tổng Giám đốc' } });
    const r = await listAssistantBots(ctx, { fetch: f, ui: 'http://127.0.0.1:8799' });
    expect(r.defaultBotId).toBe(an);
    expect(r.bots.map((b) => b.name)).toEqual(['An', 'Chi']);
  });
});

describe('gửi và đọc', () => {
  it('tin đầu kèm bối cảnh + danh sách trang; tin sau gửi tiếp cùng luồng', async () => {
    add('An');
    const { f, sent } = fakeGenbot();
    const deps = { fetch: f, cipher, ui: 'http://127.0.0.1:8799' };
    const th = await sendAssistantMessage(ctx, member, { message: 'Mở CRM giúp em', pages: [{ path: '/crm', label: 'Khách hàng' }] }, deps);
    expect(th.id).toMatch(/^ac_[a-f0-9]{12}$/);
    expect(sent[0]!.body.message).toContain('Mở CRM giúp em');
    expect(sent[0]!.body.message).toContain(CONTEXT_MARK);
    expect(sent[0]!.body.message).toContain('Khách hàng = /crm');
    expect(sent[0]!.body.message).toContain('Thành viên');
    expect(sent[0]!.body.thread).toBeUndefined();
    await sendAssistantMessage(ctx, member, { message: 'Cảm ơn', threadId: th.id }, deps);
    expect(sent[1]!.body.thread).toBe('gt-1');
    expect(sent[1]!.body.message).toMatch(/^Cảm ơn/);
    expect(stripContext(String(sent[1]!.body.message))).toBe('Cảm ơn');
    expect(sent[1]!.body.message).toContain('[[mo:');
  });

  it('người khác không đọc, không gửi, không xoá được cuộc chat', async () => {
    add('An');
    const { f } = fakeGenbot();
    const deps = { fetch: f, cipher, ui: 'http://127.0.0.1:8799' };
    const th = await sendAssistantMessage(ctx, member, { message: 'Xin chào' }, deps);
    await expect(readAssistantThread(ctx, owner, th.id, deps)).rejects.toMatchObject({ status: 404 });
    await expect(sendAssistantMessage(ctx, owner, { message: 'x', threadId: th.id }, deps)).rejects.toMatchObject({ status: 404 });
    expect(() => deleteAssistantThread(ctx, owner, th.id)).toThrow();
    expect(listAssistantThreads(ctx, owner)).toHaveLength(0);
    expect(listAssistantThreads(ctx, member)).toHaveLength(1);
  });

  it('báo lỗi khi chưa có bot nào chat được', async () => {
    add('K', { key: null });
    const { f } = fakeGenbot();
    await expect(sendAssistantMessage(ctx, owner, { message: 'hi' }, { fetch: f, cipher, ui: 'http://x' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('đọc luồng', () => {
  it('cắt bối cảnh khỏi lời người dùng', () => {
    expect(stripContext(`Mở CRM${CONTEXT_MARK}\nNgười đang chat…`)).toBe('Mở CRM');
    expect(stripContext('Không có bối cảnh')).toBe('Không có bối cảnh');
  });

  it('đang làm khi tin cuối là của người dùng hoặc lượt bot chưa xong', () => {
    const u = { id: 'u', role: 'user', kind: 'text', text: `Hỏi${CONTEXT_MARK}x`, at: 1 };
    expect(parseMessages({ messages: [u] }).working).toBe(true);
    const mid = { id: 'b1', role: 'bot', kind: 'text', text: 'Đang tra…', at: 2, turnTerminal: false };
    expect(parseMessages({ messages: [u, mid] }).working).toBe(true);
    const done = { id: 'b2', role: 'bot', kind: 'text', text: 'Xong', at: 3, turnTerminal: true };
    const r = parseMessages({ messages: [u, mid, done, { id: 't', role: 'bot', kind: 'tool', at: 4 }] });
    expect(r.working).toBe(false);
    expect(r.messages.map((m) => m.text)).toEqual(['Hỏi', 'Đang tra…', 'Xong']);
  });

  it('bối cảnh tin đầu: chủ máy không bị giới hạn quyền thành viên', () => {
    expect(firstContext(owner, [])).not.toContain('Thành viên: KHÔNG');
    expect(firstContext(member, [])).toContain('Thành viên: KHÔNG');
  });
});
