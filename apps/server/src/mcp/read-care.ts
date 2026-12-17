import { sql, type RawBuilder } from 'kysely';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { Tool } from './tools.js';

const query = z.string().trim().min(1).max(200);
const filters = z.object({
  channel: z.enum(['pancake', 'zalo']).optional(),
  accountId: query.describe('Mã tài khoản AIOS, ví dụ pk:<page_id>').optional(),
  pageId: query.optional(),
  status: z.enum(['reply', 'waiting', 'done']).describe('reply = chờ trả lời').optional(),
  needsHuman: z.boolean().optional(),
  conversationId: z.number().int().positive().optional(),
  sender: z.enum(['customer', 'self', 'agent']).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().nonnegative().default(0),
}).strict();
const people = filters.extend({ q: query });
const messages = filters.extend({ q: query.optional() });

type Args = z.infer<typeof messages>;
async function lookup(ctx: ServerContext, a: Args, mode: 'list' | 'people' | 'messages') {
  const details = mode === 'messages';
  const matchMessages = details || a.from || a.to || a.sender;
  const conditions: RawBuilder<unknown>[] = [];
  if (a.channel) conditions.push(sql`a.channel = ${a.channel}`);
  if (a.accountId) conditions.push(sql`a.id = ${a.accountId}`);
  if (a.pageId) conditions.push(sql`p.page_id = ${a.pageId}`);
  if (a.status) conditions.push(sql`c.status = ${a.status}`);
  if (a.needsHuman !== undefined) conditions.push(sql`c.needs_human = ${Number(a.needsHuman)}`);
  if (a.conversationId) conditions.push(sql`c.id = ${a.conversationId}`);
  if (a.sender) conditions.push(sql`m.sender = ${a.sender}`);
  if (a.from) conditions.push(sql`m.sent_at >= ${new Date(a.from).toISOString()}`);
  if (a.to) conditions.push(sql`m.sent_at < ${new Date(a.to).toISOString()}`);
  if (a.q && details) conditions.push(sql`strpos(lower(m.text), lower(${a.q})) > 0`);
  if (a.q && mode === 'people') {
    const digits = a.q.replace(/\D/g, '').replace(/^84|^0/, '');
    const name = sql`strpos(lower(t.name), lower(${a.q})) > 0`;
    conditions.push(digits.length >= 4 && /^[+\d ().-]+$/.test(a.q)
      ? sql`(${name} or strpos(regexp_replace(t.phone, '[^0-9]', '', 'g'), ${digits}) > 0)` : name);
  }
  const where = conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``;
  const join = matchMessages ? sql`join zalo_messages m on m.thread_id=t.id` : sql``;
  const extra = details ? sql`, m.id as "messageId", m.sender, m.sender_name as "senderName", m.kind, m.text, m.sent_at as "sentAt"` : sql``;
  const source = sql`from care_conversations c join zalo_threads t on t.id=c.thread_id
    join zalo_accounts a on a.id=t.account_id left join pancake_pages p on p.account_id=a.id ${join} ${where}`;
  const db = await ctx.db.k();
  const count = await sql<{ n: number }>`select count(${details ? sql`*` : sql`distinct c.id`})::int as n ${source}`.execute(db);
  const total = count.rows[0]!.n;
  const distinct = matchMessages && !details ? sql`distinct` : sql``;
  const order = details ? sql`m.sent_at desc, m.id desc` : sql`t.last_message_at desc nulls last, c.id desc`;
  const { rows } = await sql`select ${distinct} c.id as "conversationId", a.id as "accountId", a.channel,
    a.label as account, p.page_id as "pageId", p.page_name as "pageName", t.name as customer,
    c.status, c.unread, (c.needs_human=1) as "needsHuman", t.last_message_at as "lastMessageAt" ${extra}
    ${source} order by ${order} limit ${a.limit} offset ${a.offset}`.execute(db);
  return { total, rows, nextOffset: a.offset + rows.length < total ? a.offset + rows.length : null };
}

const range = ' Lọc theo thời điểm có tin nhắn từ from đến trước to (ISO 8601, giờ Việt Nam +07:00). sender=customer cho tin khách gửi. Dùng nextOffset để đọc tiếp.';
export const INBOX_TOOLS: Tool[] = [
  { name: 'care_list_conversations', description: 'Liệt kê hội thoại Pancake/Zalo đã đồng bộ, mới nhất trước. total đếm hội thoại, lấy conversationId cho care_thread.' + range,
    schema: filters, run: (ctx, args) => lookup(ctx, args, 'list') },
  { name: 'care_search_conversations', description: 'Tìm hội thoại Pancake/Zalo theo tên khách hoặc SĐT đã lưu (q). Nếu số chỉ nằm trong tin nhắn dùng care_search_messages.' + range,
    schema: people, run: (ctx, args) => lookup(ctx, args, 'people') },
  { name: 'care_search_messages', description: 'Đọc lịch sử tin nhắn Pancake/Zalo mới nhất trước, có thể lọc theo nội dung q hoặc conversationId. total đếm tin.' + range,
    schema: messages, run: (ctx, args) => lookup(ctx, args, 'messages') },
];
