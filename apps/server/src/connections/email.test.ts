import { randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import nodemailer from 'nodemailer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCipher } from '../crypto.js';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { handleMessage } from '../mcp/protocol.js';
import { getConnectionsService, type ConnectionsService } from './service.js';
import { connectionsRoutes } from './routes.js';

const from = 'shop@example.com';
const mail = { to: 'an@example.com', subject: 'Bảng size', text: 'Dạ, đây là bảng size của shop.' };
const resend = { connectorId: 'resend', fields: { from, apiKey: 're_test_only' } };
const smtp = { connectorId: 'smtp', fields: { from, host: 'smtp.example.com', user: from, password: 'fake-pass' } };
let ctx: ServerContext;
let svc: ConnectionsService;
const send = vi.fn<typeof fetch>();
beforeEach(() => {
  ctx = { db: openDb(':memory:'), dataDir: '/tmp', log: () => {} };
  svc = getConnectionsService(ctx, { cipher: createCipher('test') });
  send.mockReset().mockImplementation(async () => Response.json({ id: 'm1' }));
  vi.stubGlobal('fetch', send);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); ctx.db.close(); });

describe('Email qua Kết nối', () => {
  it('GenBot khám phá và gửi qua MCP, chặn mặc định và thu hồi ngay, không lộ khoá', async () => {
    const { connection: c } = await svc.create(resend);
    expect(c).toMatchObject({ accountLabel: from, perm: 'readonly', transport: 'email', allowedCount: 0 });
    expect(JSON.stringify(c)).not.toContain('re_test_only');
    expect(ctx.db.prepare('SELECT secret_enc FROM connections').pluck().get()).not.toContain('re_test_only');
    await svc.test(c.id);
    await svc.sweep();
    expect(send).not.toHaveBeenCalled();
    const name = 'resend__send_email';
    const rpc = async (method: string, args?: object) => (await handleMessage(ctx, {
      jsonrpc: '2.0', id: 1, method, params: { name, arguments: args },
    }) as { result: { tools: { name: string }[]; isError: boolean; content: { text: string }[] } }).result;
    const visible = async () => (await rpc('tools/list')).tools.some(t => t.name === name);
    expect(await visible()).toBe(false);
    await svc.update(c.id, { perm: 'draft' });
    expect((await rpc('tools/call', mail)).isError).toBe(true);
    expect(svc.calls(c.id)[0]).toMatchObject({ allowed: false, ok: false });
    await svc.update(c.id, { perm: 'full' });
    expect(await visible()).toBe(true);
    expect(svc.tools(c.id)[0]).toMatchObject({ cls: 'danger', allowed: true });
    const result = await rpc('tools/call', mail);
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.content[0]!.text)).toEqual({ accepted: true, duplicate: false });
    expect(send).toHaveBeenCalledWith('https://api.resend.com/emails', expect.objectContaining({
      method: 'POST', redirect: 'error', headers: expect.objectContaining({ Authorization: 'Bearer re_test_only', 'Idempotency-Key': expect.any(String) }),
    }));
    expect(JSON.parse(String(send.mock.calls[0]![1]?.body))).toEqual({ ...mail, to: [mail.to], from });
    expect(JSON.stringify(svc.calls(c.id))).not.toContain(mail.text);
    await svc.update(c.id, { blockedTools: ['send_email'] });
    expect(await visible()).toBe(false);
    expect((await rpc('tools/call', mail)).isError).toBe(true);
    await svc.update(c.id, { blockedTools: [], enabled: false });
    expect(await visible()).toBe(false);
    expect(await svc.callHubTool(name, mail, 'bot')).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('SendGrid dùng đúng API, không nhận from, header, nhiều người nhận hay HTML từ bot', async () => {
    const c = (await svc.create({ connectorId: 'sendgrid', fields: { from, apiKey: 'SG.test.key' }, perm: 'full' })).connection;
    for (const invalid of [{ from }, { html: 'Hi' }, { to: ['x@example.org'] }, { to: 'x@example.org, y@example.org' }, { subject: 'abc\nBcc: x@example.org' }, { text: '  ' }]) {
      await expect(svc.sendEmail(c.id, { ...mail, ...invalid }, 'bot')).rejects.toThrow();
    }
    expect(send).not.toHaveBeenCalled();
    send.mockResolvedValueOnce(new Response(null, { status: 202 }));
    await svc.sendEmail(c.id, mail, 'bot');
    expect(send.mock.calls[0]![0]).toBe('https://api.sendgrid.com/v3/mail/send');
    expect(send.mock.calls[0]![1]?.headers).toMatchObject({ Authorization: 'Bearer SG.test.key' });
    expect(JSON.parse(String(send.mock.calls[0]![1]?.body))).toEqual({
      personalizations: [{ to: [{ email: mail.to }] }], from: { email: from },
      subject: mail.subject, content: [{ type: 'text/plain', value: mail.text }],
    });
  });

  it('SMTP xác minh đăng nhập, yêu cầu TLS, giữ mật khẩu khi sửa và che lỗi máy chủ', async () => {
    const transport = { verify: vi.fn(async () => true), sendMail: vi.fn(async () => ({ accepted: [mail.to] })), close: vi.fn() };
    const create = vi.spyOn(nodemailer, 'createTransport').mockReturnValue(transport as never);
    const c = (await svc.create({ ...smtp, perm: 'full' })).connection;
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ secure: false, requireTLS: true, port: 587 }));
    expect(transport.verify).toHaveBeenCalledOnce();
    expect(transport.sendMail).not.toHaveBeenCalled();
    await expect(svc.update(c.id, { fields: { host: 'other.example.com' } })).rejects.toThrow(/mật khẩu/);
    await svc.update(c.id, { fields: { port: '465', password: '' } });
    await svc.sendEmail(c.id, mail, 'bot');
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ secure: true, port: 465, auth: { user: from, pass: 'fake-pass' } }));
    expect(transport.sendMail).toHaveBeenCalledWith({ ...mail, from });
    transport.verify.mockRejectedValueOnce(new Error('fake-pass'));
    const result = await svc.test(c.id);
    expect(result.connection.status).toBe('error');
    expect(JSON.stringify(result)).not.toContain('fake-pass');
    expect(svc.canSendEmail(c.id)).toBe(false);
    expect(svc.hubToolList()).toHaveLength(0);
    expect(transport.close).toHaveBeenCalledTimes(4);
  });

  it('cấu hình lỗi không được lưu', async () => {
    await expect(svc.create({ ...resend, fields: { from, apiKey: 'wrong' } })).rejects.toThrow(/API key/);
    await expect(svc.create({ ...smtp, fields: { ...smtp.fields, port: '70000' } })).rejects.toThrow(/Cổng/);
    await expect(svc.create({ ...smtp, fields: { ...smtp.fields, from: 'abc' } })).rejects.toThrow(/Địa chỉ/);
    expect(svc.list()).toHaveLength(0);
  });

  it('chặn yêu cầu đồng thời, lặp lại sau khi đổi tiến trình và trùng mã khác nội dung', async () => {
    const c = (await svc.create({ ...resend, perm: 'full' })).connection;
    const args = { ...mail, requestId: 'unique-mail' };
    const attempts = await Promise.allSettled([svc.sendEmail(c.id, args, 'bot'), svc.sendEmail(c.id, args, 'bot')]);
    expect(attempts.map(a => a.status)).toEqual(['fulfilled', 'rejected']);
    const next = getConnectionsService({ ...ctx }, { cipher: createCipher('test') });
    await next.sendEmail(c.id, args, 'bot');
    await expect(next.sendEmail(c.id, { ...args, to: 'other@example.com' }, 'bot')).rejects.toThrow(/thư khác/);
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(ctx.db.prepare('SELECT * FROM email_dispatches').all())).not.toContain(mail.to);
  });

  it('không chuyển lỗi chứa khoá cho bot, không tự thử lại khi mất phản hồi', async () => {
    const c = (await svc.create({ ...resend, perm: 'full' })).connection;
    send.mockResolvedValueOnce(new Response('re_test_only', { status: 403 })).mockRejectedValueOnce(new Error('re_test_only'));
    await expect(svc.sendEmail(c.id, mail, 'bot')).rejects.toThrow(/quyền gửi/);
    const args = { ...mail, requestId: 'new-mail' };
    await expect(svc.sendEmail(c.id, args, 'bot')).rejects.toThrow(/Chưa xác nhận/);
    await expect(svc.sendEmail(c.id, args, 'bot')).rejects.toThrow(/Không gửi lại/);
    expect(send).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(svc.calls(c.id))).not.toContain('re_test_only');
  });

  it('nút Gửi thử có nội dung cố định, khác kiểm tra cấu hình và có nhật ký riêng', async () => {
    const c = (await svc.create({ ...resend, perm: 'full' })).connection;
    const app = new Hono().route('/connections', connectionsRoutes(ctx));
    const post = (path: string, body: object) => app.request(`/connections/${c.id}/${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    expect((await post('test', {})).status).toBe(200);
    expect((await post('test-email', { ...mail, requestId: randomUUID() })).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
    expect((await post('test-email', { to: mail.to, requestId: randomUUID() })).status).toBe(200);
    expect(send).toHaveBeenCalledOnce();
    expect(svc.calls(c.id)[0]?.by).toBe('owner');
  });
});
