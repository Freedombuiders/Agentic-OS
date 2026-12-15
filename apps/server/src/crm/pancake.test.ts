import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CrmContactDetail, CrmPancakeConversation } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';
import { saveConversationMeta, savePageMeta, saveStaff } from '../pancake/meta.js';
import { crmRoutes } from './routes.js';
import { createContact, mergeContacts, setDeleted } from './repo.js';

let ctx: ServerContext;
let app: ReturnType<typeof crmRoutes>;
const path = '/pancake/conversations';
const get = async <T = unknown>(url: string) => {
  const res = await app.request(url);
  expect(res.status).toBe(200);
  return await res.json() as T;
};
const link = (id: number, body: unknown) => app.request(`${path}/${id}/link`, { method: 'POST', body: JSON.stringify(body) });
const detail = (id: number) => get<CrmContactDetail>(`/contacts/${id}`);

beforeEach(async () => {
  ctx = { db: openDb(':memory:'), dataDir: '', log: () => {} };
  app = crmRoutes(ctx);
  // Cùng mã ngoài ở hai trang, id hội thoại khác id thread. Trang B chưa có meta hay SĐT.
  ctx.db.exec(`
    INSERT INTO zalo_accounts (id,label,channel) VALUES ('pk:a','Luật An','pancake'),('pk:b','Luật Bình','pancake'),('z','Zalo','zalo');
    INSERT INTO pancake_pages (account_id,page_id,token_enc,webhook_secret) VALUES
      ('pk:a','a','test-token','test-secret'),('pk:b','b','test-token','test-secret');
    INSERT INTO zalo_threads (id,account_id,peer_id,kind,name,phone) VALUES
      (1,'pk:a','conv','dm','Đỗ Linh','+84 900 000 001'),(2,'pk:b','conv','dm','Bình',NULL),(3,'z','conv','dm','Zalo',NULL);
    INSERT INTO care_conversations (id,thread_id,note) VALUES (11,1,'private-note'),(12,2,''),(13,3,'');
    INSERT INTO zalo_messages (account_id,thread_id,ext_id,sender,text,sent_at)
      VALUES ('pk:a',1,'m1','customer','private-chat',datetime('now'));
  `);
  await savePageMeta(ctx, 'pk:a', { tags: [{ id: 1, text: 'Tư vấn' }], quickReplies: [], topics: [] });
  await saveStaff(ctx, 'pk:a', [{ id: 'u1', name: 'Hà' }]);
  await saveConversationMeta(ctx, 'pk:a', { id: 'conv', assignee_ids: ['u1'], tags: [1], ad_ids: ['ad1'], post_id: 'post1' });
});
afterEach(() => ctx.db.close());

describe('CRM ↔ Pancake', () => {
  it('gợi ý mọi khách trùng SĐT, xác nhận thủ công, giữ nguồn và thông tin CRM', async () => {
    const a = createContact(ctx.db, { name: 'An', phone: '0900000001', source: 'Zalo', tags: ['VIP'], owner: 'Bảo' });
    const b = createContact(ctx.db, { name: 'Bình', phone: '0900.000.001' });
    expect(await get(path + '/11')).toMatchObject({ contact: null, matches: [{ id: a.id }, { id: b.id }] });
    const create = { name: 'Linh', phone: '0900000001' };
    expect((await link(11, { create })).status).toBe(409);
    expect((await link(11, { contactId: a.id })).status).toBe(200);
    expect((await link(11, { contactId: a.id })).status).toBe(200);
    expect((await link(11, { contactId: b.id })).status).toBe(409);
    expect((await link(11, { create, allowDuplicate: true })).status).toBe(409);
    expect(await get('/contacts')).toMatchObject({ total: 2 });
    expect(await get('/contacts?pancake=true')).toMatchObject({ total: 1, items: [{ id: a.id }] });
    const d = await detail(a.id);
    expect(d.activities).toHaveLength(1);
    expect(d.contact).toMatchObject({ name: 'An', source: 'Zalo', tags: ['VIP'], owner: 'Bảo' });
    expect(d.links).toMatchObject([{ channel: 'pancake', accountId: 'pk:a', peerId: 'conv', pancake: {
      careId: 11, pageName: 'Luật An', tags: [{ name: 'Tư vấn' }], meta: { assignees: [{ name: 'Hà' }], postId: 'post1', adIds: ['ad1'] },
    } }]);
    expect(JSON.stringify(d)).not.toMatch(/test-token|test-secret|private-chat|private-note/);
    await saveConversationMeta(ctx, 'pk:a', { id: 'conv', assignee_ids: [], tags: [] });
    ctx.db.exec("UPDATE zalo_threads SET last_message_at='2099-01-01T00:00:00Z' WHERE id=1");
    expect(await detail(a.id)).toMatchObject({ contact: { lastActivityAt: '2099-01-01T00:00:00Z' }, links: [{ pancake: { tags: [], meta: { assignees: [] } } }] });
  });

  it('tạo khách khi chưa có số, giữ hai trang độc lập qua gộp khách, gỡ đúng liên kết', async () => {
    expect(await get(path + '/12')).toEqual({ contact: null, matches: [] });
    const create = { name: 'Bình', phone: '' };
    const res = await link(12, { create });
    const contact = await res.json() as { id: number };
    expect(res.status).toBe(200);
    expect((await link(12, { create })).status).toBe(409);
    expect(await detail(contact.id)).toMatchObject({ contact: { source: 'Pancake', lifecycle: 'lead' }, links: [{ pancake: { careId: 12, meta: null } }] });
    const a = createContact(ctx.db, { name: 'An' });
    expect((await link(11, { contactId: a.id })).status).toBe(200);
    mergeContacts(ctx.db, a.id, contact.id);
    expect((await detail(a.id)).links.map((l) => l.pancake?.careId).sort()).toEqual([11, 12]);
    expect(await get(path + '/12')).toMatchObject({ contact: { id: a.id } });
    const body = JSON.stringify({ channel: 'pancake', accountId: 'pk:a', peerId: 'conv' });
    await app.request(`/contacts/${a.id}/links`, { method: 'DELETE', body });
    expect((await detail(a.id)).links).toMatchObject([{ pancake: { careId: 12 } }]);
    expect(await get(path + '/11')).toMatchObject({ contact: null });
    expect(ctx.db.prepare('SELECT text FROM zalo_messages').get()).toEqual({ text: 'private-chat' });
  });

  it('tìm theo tên không dấu, trang, số chuẩn hoá và ẩn hội thoại đã liên kết', async () => {
    for (const key of ['do linh', 'luat an', '0900000001']) {
      expect(await get<CrmPancakeConversation[]>(path + '?q=' + encodeURIComponent(key))).toMatchObject([{ careId: 11 }]);
    }
    const a = createContact(ctx.db, { name: 'Linh', phone: '0900000001' });
    const res = await link(11, { create: { name: 'Khách riêng', phone: a.phone }, allowDuplicate: true });
    expect(res.status).toBe(200);
    const created = await res.json() as { id: number };
    expect(await get(path)).toMatchObject([{ careId: 12 }]);
    ctx.db.exec("DELETE FROM zalo_accounts WHERE id='pk:a'");
    expect(await get('/contacts?pancake=true')).toMatchObject({ total: 0 });
    expect((await detail(created.id)).links[0]?.pancake).toBeUndefined();
  });

  it('kiểm tra cả khoá ngoài trên API links và hiển thị hạn việc từ CRM trong hộp thư', async () => {
    const c = createContact(ctx.db, { name: 'Bình', owner: 'Minh', lifecycle: 'tiem-nang' });
    const byKey = (accountId: string) => app.request(`/contacts/${c.id}/links`, {
      method: 'POST', body: JSON.stringify({ channel: 'pancake', accountId, peerId: 'conv' }),
    });
    expect((await byKey('z')).status).toBe(404);
    expect((await byKey('pk:b')).status).toBe(200);
    await app.request('/tasks', { method: 'POST', body: JSON.stringify({ contactId: c.id, title: 'Gọi lại', dueAt: '2027-01-05' }) });
    expect(await get(path + '/12')).toMatchObject({ contact: { id: c.id, owner: 'Minh', lifecycle: 'tiem-nang', nextTaskDue: '2027-01-05' } });
    expect((await detail(c.id)).activities).toMatchObject([{ by: 'owner' }]);
  });

  it('từ chối hội thoại sai kênh, khách đã xoá, id không hợp lệ và dữ liệu nhập sai', async () => {
    const a = createContact(ctx.db, { name: 'An' });
    setDeleted(ctx.db, 'crm_contacts', a.id, true);
    expect((await link(11, { contactId: a.id })).status).toBe(409);
    expect((await link(11, { create: { name: '   ', phone: '' } })).status).toBe(400);
    expect((await link(11, { contactId: 999 })).status).toBe(404);
    for (const id of [13, 1, 999]) expect((await link(id, { create: { name: 'Sai', phone: '' } })).status).toBe(404);
    expect(await get('/contacts')).toMatchObject({ total: 0 });
  });
});
