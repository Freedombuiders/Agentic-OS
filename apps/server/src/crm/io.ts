// Xuất CSV (UTF-8 BOM, tiêu đề tiếng Việt) và nhập từ dòng đã ánh xạ.
import type { AiosDb } from '../db.js';
import { CRM_CONTRACT_STATUSES, CRM_CONTRACT_STATUS_LABEL, CRM_LIFECYCLES, CRM_LIFECYCLE_LABEL, crmNormPhone, type CrmImportResult } from '@aios/shared';
import { CrmError, createCompany, createContact, createContract, createDeal, findCompanyByName, getSettings, listCompanies, listContacts, listContracts, listDeals, listTasks, norm, q, q1, str, updateCompany, updateContact, updateContract, updateDeal } from './repo.js';
import { seqEach } from "../lib/seq.js";

type Db = AiosDb;
type Row = Record<string, unknown>;

const esc = (v: unknown): string => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (head: string[], rows: unknown[][]): string => '﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';

export const EXPORT_KINDS = ['contacts', 'companies', 'deals', 'contracts', 'payments', 'tasks'] as const;

export async function exportCsv(db: Db, kind: string): Promise<string> {
  const stages = new Map((await getSettings(db)).stages.map((s) => [s.id, s.label]));
  switch (kind) {
    case 'contacts':
      return csv(
        ['Họ tên', 'Điện thoại', 'Email', 'Zalo', 'Công ty', 'Chức vụ', 'Vòng đời', 'Nguồn', 'Người phụ trách', 'Nhãn', 'Địa chỉ', 'Ngày sinh', 'Giới tính', 'Website', 'Ghi chú', 'Ngày tạo'],
        (await listContacts(db, { sort: 'name' })).items.map((c) => [c.name, c.phone, c.email, c.zalo, c.companyName, c.position, CRM_LIFECYCLE_LABEL[c.lifecycle], c.source, c.owner, c.tags.join(', '), c.address, c.birthday, c.gender, c.website, c.notes, c.createdAt.slice(0, 10)]),
      );
    case 'companies':
      return csv(
        ['Tên công ty', 'Mã số thuế', 'Ngành', 'Quy mô', 'Website', 'Điện thoại', 'Email', 'Địa chỉ', 'Người phụ trách', 'Nhãn', 'Số khách', 'Ghi chú'],
        (await listCompanies(db, {})).items.map((c) => [c.name, c.taxCode, c.industry, c.size, c.website, c.phone, c.email, c.address, c.owner, c.tags.join(', '), c.contactCount, c.notes]),
      );
    case 'deals':
      return csv(
        ['Cơ hội', 'Khách', 'Công ty', 'Giai đoạn', 'Giá trị (VND)', 'Dự kiến chốt', 'Sản phẩm', 'Nguồn', 'Người phụ trách', 'Lý do thua', 'Ngày chốt', 'Ghi chú'],
        (await listDeals(db, { status: 'all' })).items.map((d) => [d.title, d.contactName, d.companyName, stages.get(d.stage) ?? d.stage, d.valueVnd, d.expectedClose, d.product, d.source, d.owner, d.lostReason, d.closedAt?.slice(0, 10), d.notes]),
      );
    case 'contracts':
      return csv(
        ['Số hợp đồng', 'Tên', 'Khách', 'Công ty', 'Bên bán', 'Ngày ký', 'Bắt đầu', 'Kết thúc', 'Giá trị (VND)', 'Giảm giá (VND)', 'Đã thu (VND)', 'Còn phải thu (VND)', 'Đợt quá hạn', 'Trạng thái', 'Ghi chú'],
        (await listContracts(db, {})).items.map((k) => [k.code, k.title, k.contactName, k.companyName, k.seller, k.signedAt, k.startAt, k.endAt, k.valueVnd, k.discountVnd, k.paidVnd, k.remainingVnd, k.overduePayments, CRM_CONTRACT_STATUS_LABEL[k.status], k.notes]),
      );
    case 'payments': {
      const rows: unknown[][] = [];
      for (const k of (await listContracts(db, {})).items)
        for (const p of k.payments) rows.push([k.code, k.contactName, p.label, p.dueDate, p.amountVnd, p.paidAt?.slice(0, 10), p.paidAt ? (p.paidVnd ?? p.amountVnd) : '', p.note]);
      return csv(['Số hợp đồng', 'Khách', 'Đợt', 'Hạn thu', 'Phải thu (VND)', 'Ngày thu', 'Đã thu (VND)', 'Ghi chú'], rows);
    }
    case 'tasks':
      return csv(
        ['Việc', 'Hạn', 'Xong lúc', 'Người phụ trách', 'Khách', 'Cơ hội', 'Ghi chú'],
        (await listTasks(db, { scope: 'all' })).map((t) => [t.title, t.dueAt, t.doneAt, t.owner, t.contactName, t.dealTitle, t.notes]),
      );
    default:
      throw new CrmError('Loại xuất không hợp lệ.', 404);
  }
}

// ---------- nhập ----------

export function parseMoney(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : NaN;
  let t = String(v).trim().toLowerCase().replace(/\s+/g, ' ').replace(/[₫đ]|vnd|vnđ/g, '').trim();
  if (!t) return null;
  let mul = 1;
  const unit = /(tỷ|ty|tỉ|triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k)$/.exec(t);
  if (unit) {
    const u = unit[1]!;
    mul = u === 'tỷ' || u === 'ty' || u === 'tỉ' ? 1e9 : /^(triệu|trieu|tr)$/.test(u) ? 1e6 : 1e3;
    t = t.slice(0, unit.index).trim();
  }
  t = t.replace(/\s/g, '');
  const neg = t.startsWith('-');
  if (neg) t = t.slice(1);
  if (!/^[\d.,]+$/.test(t)) return NaN;
  const dots = (t.match(/\./g) ?? []).length;
  const commas = (t.match(/,/g) ?? []).length;
  let s: string;
  if (dots && commas) s = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (commas) s = commas === 1 ? t.replace(',', '.') : t.replace(/,/g, '');
  else if (dots) s = dots > 1 || /^\d{1,3}\.\d{3}$/.test(t) ? t.replace(/\./g, '') : t;
  else s = t;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round((neg ? -n : n) * mul) : NaN;
}
const num = (v: unknown): number | null => {
  const n = parseMoney(v);
  if (n !== null && Number.isNaN(n)) throw new CrmError(`Số tiền "${str(v)}" không hiểu được.`);
  return n;
};
const nonEmpty = (r: Row): Row => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '' && v !== undefined && v !== null));

function lifecycleOf(v: unknown): string | undefined {
  const s = norm(str(v));
  if (!s) return undefined;
  return (CRM_LIFECYCLES as readonly string[]).find((l) => l === s) ?? CRM_LIFECYCLES.find((l) => norm(CRM_LIFECYCLE_LABEL[l]) === s);
}

export async function importRows(db: Db, kind: string, rows: Row[], mode: 'skip' | 'update'): Promise<CrmImportResult> {
  const res: CrmImportResult = { created: 0, updated: 0, skipped: 0, errors: [] };
  if (!Array.isArray(rows)) throw new CrmError('Thiếu danh sách dòng để nhập.');
  if (!['contacts', 'companies', 'deals', 'contracts'].includes(kind)) throw new CrmError('Loại nhập không hợp lệ.', 404);
  const stages = (await getSettings(db)).stages;
  await seqEach(rows, async (raw, i) => {
            try {
              await db.transaction(async () => await importOne(db, kind, raw, mode, res, stages))();
            } catch (e) {
              res.errors.push({ row: i + 1, message: e instanceof Error ? e.message : 'Lỗi không rõ.' });
            }
          });
  return res;
}

async function resolveContact(db: Db, r: Row): Promise<number | null> {
  const id = Number(r.contactId);
  if (id) return id;
  const ph = crmNormPhone(str(r.contactPhone));
  if (ph) { const x = await q1<{ id: number }>(db, 'SELECT id FROM crm_contacts WHERE phone_norm = ? AND deleted_at IS NULL', ph); if (x) return x.id; }
  const em = str(r.contactEmail).toLowerCase();
  if (em) { const x = await q1<{ id: number }>(db, 'SELECT id FROM crm_contacts WHERE lower(email) = ? AND deleted_at IS NULL', em); if (x) return x.id; }
  const nm = str(r.contactName);
  if (nm) {
    const x = await q1<{ id: number }>(db, 'SELECT id FROM crm_contacts WHERE lower(name) = lower(?) AND deleted_at IS NULL', nm);
    if (x) return x.id;
    return (await createContact(db, { name: nm, phone: str(r.contactPhone), email: str(r.contactEmail) })).id;
  }
  return null;
}

async function importOne(db: Db, kind: string, raw: Row, mode: string, res: CrmImportResult, stages: { id: string; label: string }[]): Promise<void> {
  const r = nonEmpty(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])));
  const done = async (existing: boolean, upd: () => Promise<unknown>, add: () => Promise<unknown>): Promise<void> => {
    if (!existing) { await add(); res.created++; }
    else if (mode === 'update') { await upd(); res.updated++; }
    else res.skipped++;
  };
  if (kind === 'contacts') {
    if (!r.name) throw new CrmError('Thiếu họ tên.');
    const body: Row = { ...r };
    delete body.id;
    const lc = lifecycleOf(r.lifecycle);
    if (r.lifecycle && !lc) throw new CrmError(`Vòng đời "${String(r.lifecycle)}" không hợp lệ.`);
    if (lc) body.lifecycle = lc;
    const ph = crmNormPhone(str(r.phone));
    const em = str(r.email).toLowerCase();
    let ex: { id: number } | undefined;
    if (ph) ex = await q1(db, 'SELECT id FROM crm_contacts WHERE phone_norm = ? AND deleted_at IS NULL ORDER BY id', ph);
    if (!ex && em) ex = await q1(db, 'SELECT id FROM crm_contacts WHERE lower(email) = ? AND deleted_at IS NULL ORDER BY id', em);
    await done(!!ex, async () => await updateContact(db, ex!.id, body), async () => await createContact(db, body));
  } else if (kind === 'companies') {
    if (!r.name) throw new CrmError('Thiếu tên công ty.');
    let ex: { id: number } | undefined;
    if (r.taxCode) ex = await q1(db, "SELECT id FROM crm_companies WHERE tax_code = ? AND tax_code <> '' AND deleted_at IS NULL", String(r.taxCode));
    if (!ex) { const id = await findCompanyByName(db, String(r.name)); if (id) ex = { id }; }
    await done(!!ex, async () => await updateCompany(db, ex!.id, r), async () => await createCompany(db, r));
  } else if (kind === 'deals') {
    if (!r.title) throw new CrmError('Thiếu tên cơ hội.');
    const body: Row = { ...r };
    if (r.stage) {
      const s = norm(String(r.stage));
      const st = stages.find((x) => x.id === r.stage) ?? stages.find((x) => norm(x.label) === s);
      if (!st) throw new CrmError(`Giai đoạn "${String(r.stage)}" không có trong cài đặt.`);
      body.stage = st.id;
    }
    if ('valueVnd' in r) body.valueVnd = num(r.valueVnd);
    const cid = await resolveContact(db, r);
    if (cid) body.contactId = cid;
    if (r.companyName && !r.companyId) body.companyId = await findCompanyByName(db, String(r.companyName)) ?? (await createCompany(db, { name: String(r.companyName) })).id;
    const ex = cid ? await q1<{ id: number }>(db, 'SELECT id FROM crm_deals WHERE lower(title) = lower(?) AND contact_id = ? AND deleted_at IS NULL', String(r.title), cid) : await q1<{ id: number }>(db, 'SELECT id FROM crm_deals WHERE lower(title) = lower(?) AND contact_id IS NULL AND deleted_at IS NULL', String(r.title));
    await done(!!ex, async () => await updateDeal(db, ex!.id, body), async () => await createDeal(db, body));
  } else {
    const body: Row = { ...r };
    if (r.status) {
      const s = norm(String(r.status));
      const st = (CRM_CONTRACT_STATUSES as readonly string[]).find((x) => x === r.status) ?? CRM_CONTRACT_STATUSES.find((x) => norm(CRM_CONTRACT_STATUS_LABEL[x]) === s);
      if (!st) throw new CrmError(`Trạng thái "${String(r.status)}" không hợp lệ.`);
      body.status = st;
    }
    for (const k of ['valueVnd', 'discountVnd']) if (k in r) body[k] = num(r[k]) ?? (k === 'discountVnd' ? 0 : null);
    const cid = await resolveContact(db, r);
    if (cid) body.contactId = cid;
    if (r.companyName && !r.companyId) body.companyId = await findCompanyByName(db, String(r.companyName)) ?? (await createCompany(db, { name: String(r.companyName) })).id;
    const ex = r.code ? await q1<{ id: number }>(db, 'SELECT id FROM crm_contracts WHERE code = ? AND deleted_at IS NULL', String(r.code)) : undefined;
    await done(!!ex, async () => await updateContract(db, ex!.id, body), async () => await createContract(db, body));
  }
}

void q;
