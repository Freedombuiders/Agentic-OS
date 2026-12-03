import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CrmActivity, CrmCompany, CrmContact, CrmContactDetail, CrmContract, CrmDeal, CrmImport10xResult, CrmImportResult, CrmList, CrmStats, CrmTask } from '@aios/shared';
import { openDb } from '../db.js';
import { crmRoutes } from './routes.js';
import type { Hono } from 'hono';

let app: Hono;
beforeEach(() => {
  app = crmRoutes({ db: openDb(':memory:'), dataDir: os.tmpdir(), log: () => {} });
});

async function call<T = unknown>(method: string, url: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await app.request(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let data: unknown = text;
  try { data = JSON.parse(text); } catch { /* csv */ }
  return { status: res.status, data: data as T };
}
const post = <T = unknown>(u: string, b?: unknown) => call<T>('POST', u, b ?? {});
const today = (d = 0) => {
  const t = new Date();
  t.setDate(t.getDate() + d);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};

describe('khách + công ty', () => {
  it('CRUD, tạo công ty theo tên, xoá mềm', async () => {
    const a = (await post<CrmContact>('/contacts', { name: 'Nguyễn Văn An', phone: '+84 912 345 678', companyName: 'Công ty ABC', tags: 'vip; hot' })).data;
    const b = (await post<CrmContact>('/contacts', { name: 'Trần Bình', companyName: 'công ty abc' })).data;
    expect(a.companyId).toBe(b.companyId);
    expect(a.tags).toEqual(['vip', 'hot']);
    expect((await post('/contacts', { name: '' })).status).toBe(400);
    const comps = (await call<CrmList<CrmCompany>>('GET', '/companies')).data;
    expect(comps.total).toBe(1);
    expect(comps.items[0]!.contactCount).toBe(2);
    const p = (await call<CrmContact>('PATCH', `/contacts/${a.id}`, { lifecycle: 'tiem-nang', position: 'GĐ' })).data;
    expect(p.lifecycle).toBe('tiem-nang');
    expect(p.name).toBe('Nguyễn Văn An');
    expect((await call('PATCH', `/contacts/${a.id}`, { lifecycle: 'xxx' })).status).toBe(400);
    expect((await call('GET', '/contacts/999')).status).toBe(404);
    await call('DELETE', `/contacts/${b.id}`);
    expect((await call<CrmList<CrmContact>>('GET', '/contacts')).data.total).toBe(1);
    expect((await call<CrmList<CrmContact>>('GET', '/contacts?deleted=true')).data.total).toBe(1);
    await post(`/contacts/${b.id}/restore`);
    expect((await call<CrmList<CrmContact>>('GET', '/contacts')).data.total).toBe(2);
  });

  it('tìm bỏ dấu theo tên/SĐT/email/công ty, sắp xếp, phân trang', async () => {
    await post('/contacts', { name: 'Đặng Thị Hồng', phone: '0901000111', email: 'hong@x.vn' });
    await post('/contacts', { name: 'Lê Minh', phone: '0902000222', companyName: 'Cà Phê Sáng' });
    const f = async (qs: string) => (await call<CrmList<CrmContact>>('GET', `/contacts?${qs}`)).data;
    expect((await f('q=dang thi hong')).total).toBe(1);
    expect((await f('q=0902000')).items[0]!.name).toBe('Lê Minh');
    expect((await f('q=ca phe sang')).items[0]!.companyName).toBe('Cà Phê Sáng');
    expect((await f('q=HONG@X')).total).toBe(1);
    const page = await f('sort=name&limit=1&offset=1');
    expect(page.total).toBe(2);
    expect(page.items).toHaveLength(1);
  });

  it('gộp khách và duplicates', async () => {
    const a = (await post<CrmContact>('/contacts', { name: 'An', phone: '0911222333', notes: 'a', tags: ['x'] })).data;
    const b = (await post<CrmContact>('/contacts', { name: 'An B', phone: '+84911222333', email: 'an@x.vn', notes: 'b', tags: ['y'] })).data;
    const detail = (await call<CrmContactDetail>('GET', `/contacts/${a.id}`)).data;
    expect(detail.duplicates.map((d) => d.id)).toEqual([b.id]);
    await post('/tasks', { title: 'Gọi', contactId: b.id, dueAt: today() });
    await post('/deals', { title: 'Deal B', contactId: b.id });
    await post(`/contacts/${b.id}/links`, { channel: 'zalo', peerId: 'z1' });
    const merged = (await post<CrmContact>('/contacts/merge', { keepId: a.id, mergeId: b.id })).data;
    expect(merged.email).toBe('an@x.vn');
    expect(merged.tags.sort()).toEqual(['x', 'y']);
    expect(merged.notes).toContain('b');
    const d = (await call<CrmContactDetail>('GET', `/contacts/${a.id}`)).data;
    expect(d.deals).toHaveLength(1);
    expect(d.tasks).toHaveLength(1);
    expect(d.links).toHaveLength(1);
    expect(d.activities.some((x) => x.type === 'he-thong' && x.body.includes('Gộp'))).toBe(true);
    expect((await call('GET', `/contacts/${b.id}`)).status).toBe(200);
    expect((await call<CrmList<CrmContact>>('GET', '/contacts')).data.total).toBe(1);
    expect((await post('/contacts/merge', { keepId: a.id, mergeId: a.id })).status).toBe(400);
  });
});

describe('cơ hội', () => {
  it('đổi giai đoạn ghi activity, closedAt, thắng chuyển khách hàng', async () => {
    const c = (await post<CrmContact>('/contacts', { name: 'Khách', lifecycle: 'lead' })).data;
    const d = (await post<CrmDeal>('/deals', { title: 'Gói A', contactId: c.id, valueVnd: '5000000' })).data;
    expect(d.stage).toBe('moi');
    expect(d.valueVnd).toBe(5000000);
    const won = (await call<CrmDeal>('PATCH', `/deals/${d.id}`, { stage: 'thang' })).data;
    expect(won.closedAt).toBeTruthy();
    expect((await call<CrmContactDetail>('GET', `/contacts/${c.id}`)).data.contact.lifecycle).toBe('khach-hang');
    const reopened = (await call<CrmDeal>('PATCH', `/deals/${d.id}`, { stage: 'bao-gia' })).data;
    expect(reopened.closedAt).toBeNull();
    const acts = (await call<CrmActivity[]>('GET', `/activities?dealId=${d.id}`)).data;
    expect(acts.filter((a) => a.type === 'he-thong').length).toBe(3);
    expect(acts[0]!.body).toContain('Thắng');
    const lists = async (s: string) => (await call<CrmList<CrmDeal>>('GET', `/deals?status=${s}`)).data.total;
    expect(await lists('open')).toBe(1);
    expect(await lists('won')).toBe(0);
    await call('PATCH', `/deals/${d.id}`, { stage: 'thua', lostReason: 'Giá cao' });
    expect(await lists('lost')).toBe(1);
    expect((await call<CrmDeal>('GET', `/deals/${d.id}`)).data.contactName).toBe('Khách');
  });
});

describe('hợp đồng', () => {
  it('mã tự sinh, đã thu/còn lại/quá hạn, ký chuyển khách hàng', async () => {
    const c = (await post<CrmContact>('/contacts', { name: 'Khách HĐ' })).data;
    const k = (
      await post<CrmContract>('/contracts', {
        title: 'Tư vấn', contactId: c.id, valueVnd: 100000000, discountVnd: 10000000, status: 'da-ky', signedAt: '2026-03-01',
        payments: [
          { label: 'Đợt 1', dueDate: '2026-03-01', amountVnd: 40000000 },
          { label: 'Đợt 2', dueDate: '2026-04-01', amountVnd: 50000000 },
          { label: 'Đợt 3', dueDate: '2999-01-01', amountVnd: 0 },
        ],
      })
    ).data;
    expect(k.code).toBe('HD-2026-0001');
    expect(k.overduePayments).toBe(3 - 1);
    expect(k.paidVnd).toBe(0);
    expect(k.remainingVnd).toBe(90000000);
    expect((await call<CrmContactDetail>('GET', `/contacts/${c.id}`)).data.contact.lifecycle).toBe('khach-hang');
    const paid = (await post<CrmContract>(`/payments/${k.payments[0]!.id}/pay`, { paidAt: '2026-03-02' })).data;
    expect(paid.paidVnd).toBe(40000000);
    expect(paid.remainingVnd).toBe(50000000);
    expect(paid.overduePayments).toBe(1);
    const un = (await post<CrmContract>(`/payments/${k.payments[0]!.id}/unpay`)).data;
    expect(un.paidVnd).toBe(0);
    const k2 = (await post<CrmContract>('/contracts', { contactId: c.id, signedAt: '2026-05-01' })).data;
    expect(k2.code).toBe('HD-2026-0002');
    const st = (await call<CrmContract>('PATCH', `/contracts/${k2.id}`, { status: 'huy' })).data;
    expect(st.status).toBe('huy');
    expect((await call<CrmActivity[]>('GET', `/activities?contractId=${k2.id}`)).data.length).toBe(2);
    expect((await call<CrmList<CrmContract>>('GET', '/contracts?overdue=true')).data.total).toBe(1);
    // thay cả danh sách đợt
    const rep = (await call<CrmContract>('PATCH', `/contracts/${k.id}`, { payments: [{ label: 'Một đợt', amountVnd: 90000000 }] })).data;
    expect(rep.payments).toHaveLength(1);
  });
});

describe('việc cần làm + thống kê', () => {
  it('scope theo ngày giờ máy', async () => {
    const mk = (title: string, dueAt: string) => post<CrmTask>('/tasks', { title, dueAt });
    await mk('quá hạn', today(-1));
    await mk('hôm nay', today());
    await mk('mai', today(1));
    await mk('xa', today(30));
    await mk('không hạn', '');
    const done = (await mk('xong', today(-2))).data;
    await call('PATCH', `/tasks/${done.id}`, { doneAt: new Date().toISOString() });
    const t = async (s: string) => (await call<CrmTask[]>('GET', `/tasks?scope=${s}`)).data.map((x) => x.title);
    expect(await t('overdue')).toEqual(['quá hạn']);
    expect(await t('today')).toEqual(['hôm nay']);
    expect(await t('upcoming')).toEqual(['mai']);
    expect((await t('open')).length).toBe(5);
    expect(await t('done')).toEqual(['xong']);
    expect((await t('all')).length).toBe(6);
    const s = (await call<CrmStats>('GET', '/stats')).data;
    expect(s.tasks).toEqual({ overdue: 1, today: 1, upcoming7d: 1 });
  });

  it('stats', async () => {
    const c = (await post<CrmContact>('/contacts', { name: 'A', source: 'Zalo' })).data;
    await post('/contacts', { name: 'B', source: 'Zalo' });
    const d1 = (await post<CrmDeal>('/deals', { title: 'd1', contactId: c.id, valueVnd: 1000, stage: 'tu-van' })).data;
    const d2 = (await post<CrmDeal>('/deals', { title: 'd2', valueVnd: 3000 })).data;
    await call('PATCH', `/deals/${d2.id}`, { stage: 'thang' });
    const d3 = (await post<CrmDeal>('/deals', { title: 'd3' })).data;
    await call('PATCH', `/deals/${d3.id}`, { stage: 'thua', lostReason: 'x' });
    void d1;
    await post('/contracts', { contactId: c.id, valueVnd: 1000000, status: 'da-ky', signedAt: today(), payments: [{ dueDate: today(-5), amountVnd: 1000000 }] });
    const s = (await call<CrmStats>('GET', '/stats')).data;
    expect(s.contacts.total).toBe(2);
    expect(s.contacts.newInPeriod).toBe(2);
    expect(s.contacts.bySource[0]).toEqual({ source: 'Zalo', count: 2 });
    expect(s.openValueVnd).toBe(1000);
    expect(s.weightedValueVnd).toBe(400);
    expect(s.wonInPeriod).toEqual({ count: 1, valueVnd: 3000 });
    expect(s.lostInPeriod.count).toBe(1);
    expect(s.winRate).toBe(0.5);
    expect(s.contracts.receivableVnd).toBe(1000000);
    expect(s.contracts.overduePayments).toBe(1);
    expect(s.pipeline.find((p) => p.stage === 'tu-van')!.count).toBe(1);
  });

  it('cài đặt lưu từng khoá', async () => {
    expect(((await call<{ stages: unknown[] }>('GET', '/settings')).data).stages).toHaveLength(7);
    const r = (await call<{ owners: string[]; stages: unknown[] }>('PUT', '/settings', { owners: ['An', 'Bình'] })).data;
    expect(r.owners).toEqual(['An', 'Bình']);
    expect(r.stages).toHaveLength(7);
    expect((await call('PUT', '/settings', { stages: [] })).status).toBe(400);
  });
});

describe('nhập / xuất', () => {
  it('CSV xuất có BOM và tiêu đề tiếng Việt', async () => {
    await post('/contacts', { name: 'An, "Bình"', phone: '0900' });
    const res = await app.request('/export/contacts.csv');
    const buf = new Uint8Array(await res.clone().arrayBuffer());
    expect([...buf.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = await res.text();
    expect(text).toContain('Họ tên,Điện thoại');
    expect(text).toContain('"An, ""Bình"""');
    expect((await call('GET', '/export/bad.csv')).status).toBe(404);
  });

  it('nhập CSV trùng SĐT: skip / update', async () => {
    await post('/contacts', { name: 'An', phone: '0911222333' });
    const rows = [
      { name: 'An mới', phone: '+84 911 222 333', lifecycle: 'Khách hàng', tags: 'a, b' },
      { name: 'Chi', phone: '0988', companyName: 'XYZ', lifecycle: 'tiem-nang' },
      { name: '' },
    ];
    const r1 = (await post<CrmImportResult>('/import/contacts', { rows, mode: 'skip' })).data;
    expect([r1.created, r1.updated, r1.skipped, r1.errors.length]).toEqual([1, 0, 1, 1]);
    const r2 = (await post<CrmImportResult>('/import/contacts', { rows, mode: 'update' })).data;
    expect([r2.created, r2.updated]).toEqual([0, 2]);
    const list = (await call<CrmList<CrmContact>>('GET', '/contacts?sort=name')).data;
    expect(list.total).toBe(2);
    const an = list.items.find((c) => c.name === 'An mới')!;
    expect(an.name).toBe('An mới');
    expect(an.lifecycle).toBe('khach-hang');
  });

  it('nhập cơ hội/hợp đồng với tên khách, nhãn tiếng Việt, tiền gõ tay', async () => {
    const r = (
      await post<CrmImportResult>('/import/deals', { rows: [{ title: 'Gói', contactName: 'Khách mới', companyName: 'Cty Z', stage: 'Đã gửi báo giá', valueVnd: '150tr' }] })
    ).data;
    expect(r.errors).toEqual([]);
    const d = (await call<CrmList<CrmDeal>>('GET', '/deals')).data.items[0]!;
    expect(d.stage).toBe('bao-gia');
    expect(d.valueVnd).toBe(150_000_000);
    expect(d.contactName).toBe('Khách mới');
    const k = (await post<CrmImportResult>('/import/contracts', { rows: [{ contactName: 'Khách mới', status: 'Đã ký', valueVnd: '2.500.000', discountVnd: '3 tỷ' }] })).data;
    expect(k.created).toBe(1);
    const c = (await call<CrmList<CrmContract>>('GET', '/contracts')).data.items[0]!;
    expect([c.valueVnd, c.discountVnd, c.status]).toEqual([2_500_000, 3_000_000_000, 'da-ky']);
  });
});

describe('import 10X', () => {
  const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', '10x');
  let tmp: string;
  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-10x-'));
    for (const f of fs.readdirSync(fixtures)) fs.copyFileSync(path.join(fixtures, f), path.join(tmp, f));
    const rec = (kind: string, obj: object) => `---\nkwho_kind: ${kind}\n---\n\`\`\`kwho-data\n${JSON.stringify(obj)}\n\`\`\`\n`;
    fs.writeFileSync(path.join(tmp, 'demo.md'), rec('customer', { id: '10X-CUS-9', isDemo: true, fullName: 'Giả' }));
    fs.writeFileSync(path.join(tmp, 'del.md'), rec('customer', { id: '10X-CUS-8', deletedAt: 'x', fullName: 'Xoá' }));
    fs.writeFileSync(
      path.join(tmp, 'mr.md'),
      rec('researchProfile', { id: '10X-MR-7', displayName: 'Người nghiên cứu', convertedCustomerId: '10X-CUS-000001', contacts: [{ id: 'l1', date: '2026-11-01', channel: 'Messenger', content: 'Chào', response: 'Ok' }] }),
    );
  });

  it('nhập, ánh xạ, chạy lại không trùng, không ghi vào thư mục nguồn', async () => {
    const before = fs.readdirSync(tmp).sort().join();
    const r = (await post<CrmImport10xResult>('/import/10x', { dir: tmp })).data;
    expect(r.contacts).toBe(2); // CUS-1 + MR-2 (MR-7 gộp vào CUS-1)
    expect(r.contracts).toBe(1);
    expect(r.activities).toBe(1);
    const list = (await call<CrmList<CrmContact>>('GET', '/contacts')).data;
    expect(list.total).toBe(2);
    expect(list.items.some((c) => c.name === 'Giả' || c.name === 'Xoá')).toBe(false);
    const cus = list.items.find((c) => c.externalId === '10X-CUS-000001')!;
    expect(cus.lifecycle).toBe('khach-hang');
    const mr = list.items.find((c) => c.externalId === '10X-MR-000002')!;
    expect(mr.lifecycle).toBe('lead');
    expect(mr.source).toBeTruthy();
    const detail = (await call<CrmContactDetail>('GET', `/contacts/${cus.id}`)).data;
    expect(detail.contracts).toHaveLength(1);
    expect(detail.contracts[0]!.paidVnd).toBe(100000000);
    expect(detail.activities.some((a) => a.type === 'tin-nhan')).toBe(true);

    const r2 = (await post<CrmImport10xResult>('/import/10x', { dir: tmp })).data;
    expect([r2.contacts, r2.contracts, r2.activities, r2.deals]).toEqual([0, 0, 0, 0]);
    expect((await call<CrmList<CrmContact>>('GET', '/contacts')).data.total).toBe(2);
    expect((await call<CrmList<CrmContract>>('GET', '/contracts')).data.total).toBe(1);
    expect(fs.readdirSync(tmp).sort().join()).toBe(before);
    expect((await post('/import/10x', { dir: '/khong/co' })).status).toBe(404);
    expect((await post('/import/10x', { dir: 'tuong-doi' })).status).toBe(400);
  });
});
