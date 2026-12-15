// Email đi qua cùng phân quyền và nhật ký với các công cụ MCP. Chỉ server thấy thông tin đăng nhập.
import { createHash } from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { emailAddressSchema, emailMessageSchema, type EmailMessage } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { RemoteTool } from './net-types.js';

const input = emailMessageSchema.extend({
  requestId: z.string().trim().min(8).max(100).optional().describe('Mã duy nhất cho thư này. Dùng lại cùng mã nếu gọi lại cùng yêu cầu.'),
});
const schema = z.toJSONSchema(input, { io: 'input' });
delete schema.$schema;
export const emailTool: RemoteTool = {
  name: 'send_email',
  description: 'Gửi email văn bản thật tới một người. Chỉ gửi khi chủ đã cho phép đúng mục đích và người nhận. Không dùng khi giả lập hoặc soạn nháp. Không tự gửi lại nếu chưa rõ kết quả.',
  inputSchema: schema,
};

type Fields = Record<string, string>;
type Config =
  | { provider: 'resend' | 'sendgrid'; from: string; apiKey: string }
  | { provider: 'smtp'; from: string; host: string; port: number; user: string; pass: string };

function config(provider: string | null, fields: Fields): Config {
  const { from, host, user, password } = fields;
  if (!from || !emailAddressSchema.safeParse(from).success) throw new Error('Địa chỉ gửi email không hợp lệ.');
  if (provider === 'smtp') {
    const port = fields.port ?? '587';
    if (!host || !z.hostname().safeParse(host).success) throw new Error('Nhập tên máy chủ SMTP, không kèm giao thức hay cổng.');
    if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) throw new Error('Cổng SMTP không hợp lệ.');
    if (!user || /[\r\n\0]/.test(user) || !password) throw new Error('Thiếu thông tin đăng nhập SMTP.');
    return { provider, from, host, port: Number(port), user, pass: password };
  }
  if (provider !== 'resend' && provider !== 'sendgrid') throw new Error('Dịch vụ email không hợp lệ.');
  const apiKey = fields.apiKey?.replace(/^Bearer\s+/i, '') ?? '';
  const format = provider === 'sendgrid' ? /^SG\.[A-Za-z0-9._-]+$/ : /^re_[A-Za-z0-9_-]+$/;
  if (!format.test(apiKey)) throw new Error('Sai định dạng API key của dịch vụ email.');
  return { provider, from, apiKey };
}

function smtp(c: Extract<Config, { provider: 'smtp' }>) {
  return nodemailer.createTransport({
    host: c.host, port: c.port, secure: c.port === 465, requireTLS: c.port !== 465,
    auth: { user: c.user, pass: c.pass },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12_000,
    disableFileAccess: true, disableUrlAccess: true,
  });
}

/** API key có thể chỉ có quyền gửi. Không gọi API đọc tài khoản và không phát thư khi kiểm tra định kỳ. */
export async function checkEmail(provider: string | null, fields: Fields) {
  const c = config(provider, fields);
  if (c.provider === 'smtp') {
    const transport = smtp(c);
    try { await transport.verify(); }
    catch { throw new Error('Không đăng nhập được SMTP. Kiểm tra máy chủ, cổng TLS và thông tin đăng nhập.'); }
    finally { transport.close(); }
  }
  return {
    serverName: c.from, tools: [emailTool],
    message: c.provider === 'smtp' ? 'Đăng nhập SMTP thành công. Chưa gửi thư.' : 'Đúng định dạng. Dùng Gửi thử để kiểm tra API key và địa chỉ gửi.',
  };
}

const uncertain = 'Chưa xác nhận được dịch vụ đã nhận thư. Kiểm tra nhật ký nhà cung cấp trước khi gửi lại.';

async function deliver(c: Config, mail: EmailMessage, key: string): Promise<void> {
  const { to, subject, text } = mail;
  if (c.provider === 'smtp') {
    const transport = smtp(c);
    try {
      const info = await transport.sendMail({ from: c.from, to, subject, text });
      if (!info.accepted.length) throw new Error();
    } catch (e) {
      // Lỗi SMTP có thể chứa nội dung trao đổi với máy chủ. Không chuyển nguyên văn cho bot.
      const code = (e as { responseCode?: number } | null)?.responseCode;
      throw new Error(code && Number.isInteger(code) ? `SMTP từ chối thư (${code}).` : uncertain);
    } finally { transport.close(); }
    return;
  }

  const resend = c.provider === 'resend';
  const url = resend ? 'https://api.resend.com/emails' : 'https://api.sendgrid.com/v3/mail/send';
  const body = resend
    ? { from: c.from, to: [to], subject, text }
    : { from: { email: c.from }, personalizations: [{ to: [{ email: to }] }], subject, content: [{ type: 'text/plain', value: text }] };
  const res = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${c.apiKey}`, 'Content-Type': 'application/json', ...(resend ? { 'Idempotency-Key': key } : {}) },
    body: JSON.stringify(body),
  }).catch(() => { throw new Error(uncertain); });
  if (resend && res.ok) {
    const result = await res.json().catch(() => null) as { id?: unknown } | null;
    if (typeof result?.id === 'string' && result.id) return;
  } else {
    await res.body?.cancel().catch(() => {});
    if (!resend && res.status === 202) return;
  }
  if (res.status === 401 || res.status === 403) throw new Error('Dịch vụ từ chối email. Kiểm tra API key, quyền gửi và địa chỉ gửi đã xác minh.');
  if (res.status === 429) throw new Error('Đã chạm giới hạn gửi email của dịch vụ.');
  if (res.status >= 400 && res.status < 500) throw new Error(`Dịch vụ từ chối email (HTTP ${res.status}). Kiểm tra địa chỉ gửi và nhận.`);
  throw new Error(uncertain);
}

const hash = (values: unknown[]) => createHash('sha256').update(JSON.stringify(values)).digest('hex');

/** Giữ chỗ đồng bộ trước lần await đầu tiên, tránh gửi trùng cả khi MCP gọi song song hay webhook chạy lại. */
export async function dispatchEmail(
  db: ServerContext['db'], connection: { id: string; connector_id: string | null }, fields: Fields,
  args: unknown, by: string, now: number,
) {
  const c = config(connection.connector_id, fields);
  const parsed = input.safeParse(args);
  if (!parsed.success) throw new Error('Cần một địa chỉ nhận (to), tiêu đề một dòng (subject) và nội dung văn bản (text).');
  const { to, subject, text, requestId } = parsed.data;
  const payload = hash([connection.id, c.from, to, subject, text]);
  // Một tin khách chỉ kích hoạt một thư, kể cả khi vừa đổi agent hoặc tài khoản gửi.
  const key = by.startsWith('sdk:') && requestId ? hash(['care', requestId]) : hash([by, connection.id, requestId ?? payload]);
  const ttl = requestId ? 86_400_000 : 300_000;
  db.prepare('DELETE FROM email_dispatches WHERE expires_at <= ?').run(now);
  const claim = db.prepare('INSERT OR IGNORE INTO email_dispatches(request_hash,payload_hash,expires_at) VALUES (?,?,?)').run(key, payload, now + ttl);
  if (!claim.changes) {
    const old = db.prepare('SELECT payload_hash,accepted FROM email_dispatches WHERE request_hash=?').get(key) as { payload_hash: string; accepted: number };
    if (old.payload_hash !== payload) throw new Error('Mã gửi đã được dùng cho thư khác.');
    if (!old.accepted) throw new Error('Đã có lần gửi chưa xác nhận. Không gửi lại tự động.');
    return { accepted: true, duplicate: true };
  }
  await deliver(c, { to, subject, text }, requestId ? key : hash([key, now]));
  db.prepare('UPDATE email_dispatches SET accepted=1 WHERE request_hash=?').run(key);
  return { accepted: true, duplicate: false };
}
