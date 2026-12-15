// Chỉ nối với hội thoại có sẵn trong Chăm sóc. Mọi thao tác ở đây đều cục bộ, kể cả với page chỉ đọc.
import { z } from 'zod';
import { crmNormPhone, type CrmContact, type CrmContactDetail, type CrmPancakeContact, type CrmPancakeConversation, type CrmPancakeStatus } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { threadExtras } from '../care/tags.js';
import { addActivity, addLink, createContact, CrmError, findDuplicates, getContact, norm, q, q1 } from './repo.js';

type Db = ServerContext['db'];
type ConversationRow = Omit<CrmPancakeConversation, 'tags' | 'meta'> & {
  threadId: number;
  accountId: string;
  peerId: string;
  contactId: number | null;
};

// peer_id là mã hội thoại ngoài, không phải id khách hoặc id nội bộ. Một mã có thể có ở hai page.
// Một tin mới có thể đã vào hộp thư trước lần quét bổ sung pancake_threads.
const CONVERSATIONS = `SELECT cv.id AS careId, t.id AS threadId, t.account_id AS accountId, t.peer_id AS peerId,
    t.name, t.phone, t.last_message_at AS lastMessageAt, COALESCE(NULLIF(a.label,''),p.page_name,p.page_id) AS pageName,
    p.platform, l.contact_id AS contactId
  FROM care_conversations cv JOIN zalo_threads t ON t.id=cv.thread_id
  JOIN zalo_accounts a ON a.id=t.account_id AND a.channel='pancake'
  JOIN pancake_pages p ON p.account_id=a.id
  LEFT JOIN crm_contact_links l ON l.channel='pancake' AND l.account_id=t.account_id AND l.peer_id=t.peer_id
  WHERE t.kind='dm'`;

type ConversationKey = number | Pick<ConversationRow, 'accountId' | 'peerId'>;
function conversation(db: Db, key: ConversationKey): ConversationRow {
  const row = typeof key === 'number'
    ? q1<ConversationRow>(db, CONVERSATIONS + ' AND cv.id=?', key)
    : q1<ConversationRow>(db, CONVERSATIONS + ' AND t.account_id=? AND t.peer_id=?', key.accountId, key.peerId);
  if (!row) throw new CrmError('Không tìm thấy hội thoại Pancake trong Chăm sóc.', 404);
  return row;
}

const brief = ({ id, name, phone, companyName, deletedAt, lifecycle, owner, nextTaskDue }: CrmContact): CrmPancakeContact =>
  ({ id, name, phone, companyName, deletedAt, lifecycle, owner, nextTaskDue });

export function pancakeStatus(db: Db, careId: number): CrmPancakeStatus {
  const row = conversation(db, careId);
  return {
    contact: row.contactId ? brief(getContact(db, row.contactId)) : null,
    matches: !row.contactId && row.phone ? findDuplicates(db, { phone: row.phone }).map(brief) : [],
  };
}

async function describe(ctx: ServerContext, rows: ConversationRow[]): Promise<CrmPancakeConversation[]> {
  const extras = await threadExtras(ctx, rows.map((r) => r.threadId));
  return rows.map(({ careId, threadId, name, phone, pageName, platform, lastMessageAt }) => {
    const ex = extras.get(threadId);
    return { careId, name, phone, pageName, platform, lastMessageAt, tags: ex?.tags ?? [], meta: ex?.pancake ?? null };
  });
}

export async function withPancake(ctx: ServerContext, detail: CrmContactDetail): Promise<CrmContactDetail> {
  const links = detail.links.filter((l) => l.channel === 'pancake');
  if (!links.length) return detail;
  const rows = q<ConversationRow>(ctx.db, CONVERSATIONS + ' AND l.contact_id=?', detail.contact.id);
  const data = await describe(ctx, rows);
  for (const link of links) {
    const i = rows.findIndex((r) => r.accountId === link.accountId && r.peerId === link.peerId);
    if (i >= 0) link.pancake = data[i];
  }
  return detail;
}

export async function searchPancake(ctx: ServerContext, query: string): Promise<CrmPancakeConversation[]> {
  const needle = norm(query);
  const digits = crmNormPhone(query);
  const rows: ConversationRow[] = [];
  const stmt = ctx.db.prepare(CONVERSATIONS + ' AND l.contact_id IS NULL ORDER BY t.last_message_at DESC, cv.id DESC');
  for (const r of stmt.iterate() as Iterable<ConversationRow>) {
    if (needle && !norm([r.name, r.pageName, r.peerId].join(' ')).includes(needle)
        && !(digits.length >= 3 && crmNormPhone(r.phone ?? '').includes(digits))) continue;
    rows.push(r);
    if (rows.length === 20) break;
  }
  return describe(ctx, rows);
}

const input = z.union([
  z.strictObject({ contactId: z.number().int().positive() }),
  z.strictObject({
    create: z.strictObject({ name: z.string().trim().min(1).max(250), phone: z.string().trim().max(64) }),
    allowDuplicate: z.boolean().optional(),
  }),
]);

export function linkPancake(db: Db, key: ConversationKey, body: unknown, by: string): CrmPancakeContact {
  const parsed = input.safeParse(body);
  if (!parsed.success) throw new CrmError('Chọn một khách có sẵn hoặc nhập tên khách mới.');
  const b = parsed.data;
  return db.transaction(() => {
    const row = conversation(db, key);
    if (row.contactId && (!('contactId' in b) || row.contactId !== b.contactId)) {
      throw new CrmError('Hội thoại này đã có liên kết CRM. Hãy kiểm tra hồ sơ trước khi gỡ liên kết.', 409);
    }
    if ('create' in b && !b.allowDuplicate && findDuplicates(db, { phone: b.create.phone }).length) {
      throw new CrmError('Số điện thoại đã có trong CRM. Kiểm tra khách trùng trước khi tạo riêng.', 409);
    }
    const contact = 'contactId' in b ? getContact(db, b.contactId) : createContact(db, { ...b.create, source: 'Pancake' });
    if (contact.deletedAt) throw new CrmError('Cần khôi phục khách đã xoá trước khi liên kết.', 409);
    if (!row.contactId) {
      addLink(db, contact.id, { channel: 'pancake', accountId: row.accountId, peerId: row.peerId });
      addActivity(db, { contactId: contact.id, by, body: `Đã liên kết hội thoại Pancake của trang ${row.pageName}.` });
    }
    return brief(contact);
  })();
}
