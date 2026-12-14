// Truy vấn + ánh xạ snake_case ↔ camelCase cho CRM. Mọi hàm ghi nhiều bảng chạy trong transaction.
import type { AiosDb } from '../db.js';
import {
  CRM_ACTIVITY_TYPES,
  CRM_CONTRACT_STATUSES,
  CRM_CONTRACT_STATUS_LABEL,
  CRM_LIFECYCLES,
  CRM_SETTINGS_DEFAULT,
  crmNormPhone,
  type CrmActivity,
  type CrmActivityInput,
  type CrmCompany,
  type CrmCompanyDetail,
  type CrmCompanyInput,
  type CrmContact,
  type CrmContactDetail,
  type CrmContactInput,
  type CrmContactLink,
  type CrmContract,
  type CrmContractInput,
  type CrmDeal,
  type CrmDealInput,
  type CrmList,
  type CrmPayment,
  type CrmSettings,
  type CrmStage,
  type CrmStats,
  type CrmTask,
  type CrmTaskInput,
} from '@aios/shared';

export class CrmError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

type Row = Record<string, unknown>;
type Db = AiosDb;
export const nowIso = (): string => new Date().toISOString();

// ---------- tiện ích ----------

const camel = (k: string): string => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const snake = (k: string): string => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
const JSON_KEYS = new Set(['tags', 'custom']);

function parseJson(v: unknown, fallback: unknown): unknown {
  try {
    const x = JSON.parse(String(v ?? ''));
    return x ?? fallback;
  } catch {
    return fallback;
  }
}

/** Hàng DB → đối tượng camelCase (tags/custom parse JSON, bỏ cột nội bộ). */
function toApi<T>(r: Row, drop: string[] = []): T {
  const o: Row = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'phone_norm' || drop.includes(k)) continue;
    o[camel(k)] = JSON_KEYS.has(k) ? parseJson(v, k === 'tags' ? [] : {}) : v;
  }
  return o as T;
}

export function norm(s: string): string {
  return (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
}

const pad = (n: number): string => String(n).padStart(2, '0');
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function localMinute(d = new Date()): string {
  return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function addDaysStr(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return localDate(new Date(y, m - 1, d + n));
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim();
}
function intOrNull(v: unknown, field: string): number | null {
  if (v === null || v === '' || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new CrmError(`${field} phải là số.`);
  return Math.round(n);
}
function idOrNull(v: unknown): number | null {
  if (v === null || v === '' || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}
function strList(v: unknown): string[] {
  const a = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;]/) : [];
  return [...new Set(a.map((x) => String(x).trim()).filter(Boolean))];
}

type Kind = 'text' | 'tags' | 'custom' | 'int' | 'id' | 'real' | 'nullstr';
type Spec = Record<string, Kind>;

/** Chỉ lấy các khoá có trong body; trả cột → giá trị đã chuẩn hoá. */
function pick(body: Row, spec: Spec): Row {
  const out: Row = {};
  for (const [k, kind] of Object.entries(spec)) {
    if (!(k in body) || body[k] === undefined) continue;
    const v = body[k];
    out[snake(k)] =
      kind === 'text'
        ? str(v)
        : kind === 'nullstr'
          ? v === null || v === '' ? null : String(v)
          : kind === 'tags'
            ? JSON.stringify(strList(v))
            : kind === 'custom'
              ? JSON.stringify(v && typeof v === 'object' ? v : {})
              : kind === 'int'
                ? intOrNull(v, k)
                : kind === 'real'
                  ? Number(v) || 0
                  : idOrNull(v);
  }
  return out;
}

async function insert(db: Db, table: string, cols: Row): Promise<number> {
  const keys = Object.keys(cols);
  const sql = keys.length
    ? `INSERT INTO ${table} (${keys.map((k) => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`
    : `INSERT INTO ${table} DEFAULT VALUES`;
  return Number((await db.prepare(sql).run(...(Object.values(cols) as never[]))).lastInsertRowid);
}
async function update(db: Db, table: string, id: number, cols: Row, touch = true): Promise<void> {
  const c = { ...cols };
  if (touch) c.updated_at = nowIso();
  const keys = Object.keys(c);
  if (!keys.length) return;
  await db.prepare(`UPDATE ${table} SET ${keys.map((k) => `"${k}"=?`).join(',')} WHERE id=?`).run(...(Object.values(c) as never[]), id);
}

const q = async <T = Row>(db: Db, sql: string, ...p: unknown[]): Promise<T[]> => (await db.prepare(sql).all(...(p as never[]))) as T[];
const q1 = async <T = Row>(db: Db, sql: string, ...p: unknown[]): Promise<T | undefined> => (await db.prepare(sql).get(...(p as never[]))) as T | undefined;

// ---------- cài đặt ----------

export async function getSettings(db: Db): Promise<CrmSettings> {
  const out: Row = { ...CRM_SETTINGS_DEFAULT };
  for (const r of await q<{ key: string; value: string }>(db, 'SELECT key, value FROM crm_settings')) {
    if (r.key in CRM_SETTINGS_DEFAULT) out[r.key] = parseJson(r.value, (CRM_SETTINGS_DEFAULT as unknown as Row)[r.key]);
  }
  return out as unknown as CrmSettings;
}

export async function saveSettings(db: Db, body: Partial<CrmSettings>): Promise<CrmSettings> {
  const b = body as Row;
  const keys = Object.keys(CRM_SETTINGS_DEFAULT);
  await db.transaction(async () => {
        for (const k of keys) {
          if (!(k in b) || b[k] === undefined) continue;
          let v = b[k];
          if (k === 'userName') v = str(v);
          else if (k === 'stages') {
            if (!Array.isArray(v) || !v.length) throw new CrmError('Cần ít nhất một giai đoạn.');
            const ids = new Set<string>();
            v = (v as Row[]).map((s) => {
              const id = str(s.id);
              const kind = s.kind;
              if (!id || !str(s.label)) throw new CrmError('Giai đoạn cần mã và tên.');
              if (kind !== 'open' && kind !== 'won' && kind !== 'lost') throw new CrmError('Loại giai đoạn không hợp lệ.');
              if (ids.has(id)) throw new CrmError(`Trùng mã giai đoạn "${id}".`);
              ids.add(id);
              return { id, label: str(s.label), kind, probability: Math.max(0, Math.min(100, Number(s.probability) || 0)) };
            });
          } else if (k === 'customFields') {
            if (!Array.isArray(v)) throw new CrmError('Trường riêng không hợp lệ.');
          } else v = strList(v);
          await db.prepare('INSERT INTO crm_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v));
        }
      })();
  return await getSettings(db);
}

async function stageKinds(db: Db): Promise<Map<string, CrmStage>> {
  return new Map((await getSettings(db)).stages.map((s) => [s.id, s]));
}

// ---------- hoạt động ----------

async function addActivity(db: Db, a: { type?: string; body: string; at?: string; by?: string; contactId?: number | null; companyId?: number | null; dealId?: number | null; contractId?: number | null; externalId?: string | null }): Promise<number> {
  return await insert(db, 'crm_activities', {
      type: a.type ?? 'he-thong',
      body: a.body,
      at: a.at ?? nowIso(),
      by: a.by ?? '',
      contact_id: a.contactId ?? null,
      company_id: a.companyId ?? null,
      deal_id: a.dealId ?? null,
      contract_id: a.contractId ?? null,
      external_id: a.externalId ?? null,
    });
}
export { addActivity };

const ACT_SQL = `SELECT a.*, c.name AS contact_name FROM crm_activities a LEFT JOIN crm_contacts c ON c.id = a.contact_id`;
const actApi = (r: Row): CrmActivity => toApi<CrmActivity>(r, ['external_id']);

export async function listActivities(db: Db, p: Row): Promise<CrmActivity[]> {
  const w: string[] = [];
  const a: unknown[] = [];
  for (const [k, col] of [['contactId', 'a.contact_id'], ['companyId', 'a.company_id'], ['dealId', 'a.deal_id'], ['contractId', 'a.contract_id']] as const) {
    if (p[k] !== undefined && p[k] !== '') {
      w.push(`${col} = ?`);
      a.push(Number(p[k]));
    }
  }
  if (p.type) {
    w.push('a.type = ?');
    a.push(String(p.type));
  }
  if (p.before) {
    w.push('a.at < ?');
    a.push(String(p.before));
  }
  const limit = Math.min(Math.max(Number(p.limit) || 100, 1), 1000);
  return (await q(db, `${ACT_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY a.at DESC, a.id DESC LIMIT ${limit}`, ...a)).map(actApi);
}

const ACT_SPEC: Spec = { type: 'text', body: 'text', at: 'text', by: 'text', contactId: 'id', companyId: 'id', dealId: 'id', contractId: 'id' };

async function actById(db: Db, id: number): Promise<CrmActivity> {
  const r = await q1(db, `${ACT_SQL} WHERE a.id = ?`, id);
  if (!r) throw new CrmError('Không tìm thấy hoạt động.', 404);
  return actApi(r);
}

function checkActType(c: Row): void {
  if ('type' in c && !(CRM_ACTIVITY_TYPES as readonly string[]).includes(String(c.type))) throw new CrmError('Loại hoạt động không hợp lệ.');
}

export async function createActivity(db: Db, body: CrmActivityInput): Promise<CrmActivity> {
  const c = pick(body as Row, ACT_SPEC);
  checkActType(c);
  if (!c.body) throw new CrmError('Nội dung hoạt động không được trống.');
  if (!c.at) c.at = nowIso();
  if (!c.by) c.by = (await getSettings(db)).userName;
  return await actById(db, await insert(db, 'crm_activities', c));
}
export async function updateActivity(db: Db, id: number, body: CrmActivityInput): Promise<CrmActivity> {
  await actById(db, id);
  const c = pick(body as Row, ACT_SPEC);
  checkActType(c);
  await update(db, 'crm_activities', id, c, false);
  return await actById(db, id);
}
export async function deleteActivity(db: Db, id: number): Promise<void> {
  await actById(db, id);
  await db.prepare('DELETE FROM crm_activities WHERE id = ?').run(id);
}

// ---------- công ty ----------

const COMPANY_SPEC: Spec = { name: 'text', taxCode: 'text', industry: 'text', size: 'text', website: 'text', phone: 'text', email: 'text', address: 'text', owner: 'text', tags: 'tags', notes: 'text', custom: 'custom', externalId: 'nullstr' };

const companyApi = (r: Row): CrmCompany => toApi<CrmCompany>(r);

export async function getCompanyRow(db: Db, id: number): Promise<CrmCompany> {
  const r = await q1(db, 'SELECT co.*, (SELECT COUNT(*) FROM crm_contacts WHERE company_id = co.id AND deleted_at IS NULL) AS contact_count FROM crm_companies co WHERE co.id = ?', id);
  if (!r) throw new CrmError('Không tìm thấy công ty.', 404);
  return companyApi(r);
}

export async function findCompanyByName(db: Db, name: string): Promise<number | null> {
  const r = await q1<{ id: number }>(db, 'SELECT id FROM crm_companies WHERE lower(name) = lower(?) AND deleted_at IS NULL ORDER BY id LIMIT 1', name.trim());
  return r?.id ?? null;
}

export async function listCompanies(db: Db, p: Row): Promise<CrmList<CrmCompany>> {
  const deleted = p.deleted === 'true' || p.deleted === true;
  let items = (await q(db, `SELECT co.*, (SELECT COUNT(*) FROM crm_contacts WHERE company_id = co.id AND deleted_at IS NULL) AS contact_count FROM crm_companies co WHERE co.deleted_at IS ${deleted ? 'NOT NULL' : 'NULL'} ORDER BY co.name COLLATE NOCASE`)).map(companyApi);
  const needle = norm(str(p.q));
  if (needle) items = items.filter((c) => norm([c.name, c.taxCode, c.phone, c.email, c.industry].join(' ')).includes(needle));
  if (p.owner) items = items.filter((c) => c.owner === p.owner);
  if (p.tag) items = items.filter((c) => c.tags.includes(String(p.tag)));
  return paginate(items, p);
}

function paginate<T>(items: T[], p: Row): CrmList<T> {
  const off = Math.max(Number(p.offset) || 0, 0);
  const lim = p.limit ? Math.max(Number(p.limit), 1) : 5000;
  return { items: items.slice(off, off + lim), total: items.length };
}

export async function createCompany(db: Db, body: CrmCompanyInput): Promise<CrmCompany> {
  const c = pick(body as Row, COMPANY_SPEC);
  if (!c.name) throw new CrmError('Tên công ty không được trống.');
  return await getCompanyRow(db, await insert(db, 'crm_companies', c));
}
export async function updateCompany(db: Db, id: number, body: CrmCompanyInput): Promise<CrmCompany> {
  await getCompanyRow(db, id);
  const c = pick(body as Row, COMPANY_SPEC);
  if ('name' in c && !c.name) throw new CrmError('Tên công ty không được trống.');
  await update(db, 'crm_companies', id, c);
  return await getCompanyRow(db, id);
}
export async function setDeleted(db: Db, table: string, id: number, on: boolean): Promise<void> {
  const r = await q1(db, `SELECT id FROM ${table} WHERE id = ?`, id);
  if (!r) throw new CrmError('Không tìm thấy bản ghi.', 404);
  await db.prepare(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id = ?`).run(on ? nowIso() : null, nowIso(), id);
}

export async function companyDetail(db: Db, id: number): Promise<CrmCompanyDetail> {
  const company = await getCompanyRow(db, id);
  const contacts = (await listContacts(db, { companyId: id })).items;
  const ids = contacts.map((c) => c.id);
  const inIds = ids.length ? `OR a.contact_id IN (${ids.join(',')})` : '';
  return {
    company,
    contacts,
    deals: (await listDeals(db, { companyId: id, status: 'all' })).items,
    contracts: (await listContracts(db, { companyId: id })).items,
    activities: (await q(db, `${ACT_SQL} WHERE a.company_id = ? ${inIds} ORDER BY a.at DESC, a.id DESC LIMIT 200`, id)).map(actApi),
    tasks: await listTasks(db, { companyId: id, scope: 'all' }),
  };
}

// ---------- khách ----------

const CONTACT_SPEC: Spec = { name: 'text', phone: 'text', email: 'text', zalo: 'text', companyId: 'id', position: 'text', lifecycle: 'text', source: 'text', owner: 'text', tags: 'tags', address: 'text', birthday: 'text', gender: 'text', website: 'text', notes: 'text', custom: 'custom', externalId: 'nullstr' };

async function contactCols(db: Db, body: CrmContactInput, creating: boolean): Promise<Row> {
  const b = body as Row;
  const c = pick(b, CONTACT_SPEC);
  if ('name' in c && !c.name) throw new CrmError('Tên khách không được trống.');
  if (creating && !c.name) throw new CrmError('Tên khách không được trống.');
  if ('lifecycle' in c && !(CRM_LIFECYCLES as readonly string[]).includes(String(c.lifecycle))) throw new CrmError('Vòng đời không hợp lệ.');
  if ('phone' in c) c.phone_norm = crmNormPhone(String(c.phone));
  const cn = str(b.companyName);
  if (cn && !c.company_id) {
    const found = await findCompanyByName(db, cn);
    c.company_id = found ?? await insert(db, 'crm_companies', { name: cn });
  }
  if (c.company_id && !await q1(db, 'SELECT id FROM crm_companies WHERE id = ?', c.company_id)) throw new CrmError('Công ty không tồn tại.');
  return c;
}

const CONTACT_SELECT = `SELECT c.*, co.name AS company_name,
  (SELECT MAX(at) FROM crm_activities WHERE contact_id = c.id) AS last_activity_at,
  (SELECT MIN(due_at) FROM crm_tasks WHERE contact_id = c.id AND done_at IS NULL AND due_at <> '') AS next_task_due,
  (SELECT COUNT(*) FROM crm_deals d WHERE d.contact_id = c.id AND d.deleted_at IS NULL AND d.stage NOT IN (%CLOSED%)) AS open_deals,
  (SELECT COALESCE(SUM(COALESCE(value_vnd, 0) - discount_vnd), 0) FROM crm_contracts k WHERE k.contact_id = c.id AND k.deleted_at IS NULL AND k.status NOT IN ('nhap','huy')) AS contract_value
  FROM crm_contacts c LEFT JOIN crm_companies co ON co.id = c.company_id`;

async function contactSelect(db: Db): Promise<string> {
  const closed = (await getSettings(db)).stages.filter((s) => s.kind !== 'open').map((s) => `'${s.id.replace(/'/g, "''")}'`);
  return CONTACT_SELECT.replace('%CLOSED%', closed.length ? closed.join(',') : "''");
}

export async function getContact(db: Db, id: number): Promise<CrmContact> {
  const r = await q1(db, `${await contactSelect(db)} WHERE c.id = ?`, id);
  if (!r) throw new CrmError('Không tìm thấy khách.', 404);
  return toApi<CrmContact>(r);
}

export async function listContacts(db: Db, p: Row): Promise<CrmList<CrmContact>> {
  const deleted = p.deleted === 'true' || p.deleted === true;
  const w = [`c.deleted_at IS ${deleted ? 'NOT NULL' : 'NULL'}`];
  const a: unknown[] = [];
  if (p.lifecycle) { w.push('c.lifecycle = ?'); a.push(String(p.lifecycle)); }
  if (p.owner) { w.push('c.owner = ?'); a.push(String(p.owner)); }
  if (p.source) { w.push('c.source = ?'); a.push(String(p.source)); }
  if (p.companyId) { w.push('c.company_id = ?'); a.push(Number(p.companyId)); }
  let items = (await q(db, `${await contactSelect(db)} WHERE ${w.join(' AND ')}`, ...a)).map((r) => toApi<CrmContact>(r));
  if (p.tag) items = items.filter((c) => c.tags.includes(String(p.tag)));
  const needle = norm(str(p.q));
  if (needle) {
    const digits = needle.replace(/\D/g, '');
    items = items.filter((c) => norm([c.name, c.email, c.companyName ?? ''].join(' ')).includes(needle) || (digits.length >= 3 && crmNormPhone(c.phone).includes(digits)) || norm(c.phone).includes(needle));
  }
  const cmp: Record<string, (x: CrmContact, y: CrmContact) => number> = {
    name: (x, y) => x.name.localeCompare(y.name, 'vi'),
    created: (x, y) => y.createdAt.localeCompare(x.createdAt) || y.id - x.id,
    lastActivity: (x, y) => (y.lastActivityAt ?? '').localeCompare(x.lastActivityAt ?? ''),
    updated: (x, y) => y.updatedAt.localeCompare(x.updatedAt) || y.id - x.id,
  };
  items.sort(cmp[String(p.sort)] ?? cmp.updated!);
  return paginate(items, p);
}

export async function findDuplicates(db: Db, o: { phone?: string; email?: string; excludeId?: number }): Promise<CrmContact[]> {
  const ph = crmNormPhone(o.phone ?? '');
  const em = str(o.email).toLowerCase();
  if (!ph && !em) return [];
  const w: string[] = [];
  const a: unknown[] = [];
  if (ph) { w.push('c.phone_norm = ?'); a.push(ph); }
  if (em) { w.push('lower(c.email) = ?'); a.push(em); }
  let sql = `${await contactSelect(db)} WHERE c.deleted_at IS NULL AND (${w.join(' OR ')})`;
  if (o.excludeId) { sql += ' AND c.id <> ?'; a.push(o.excludeId); }
  return (await q(db, sql + ' ORDER BY c.id', ...a)).map((r) => toApi<CrmContact>(r));
}

export async function createContact(db: Db, body: CrmContactInput): Promise<CrmContact> {
  return await db.transaction(async () => {
      const c = await contactCols(db, body, true);
      return await getContact(db, await insert(db, 'crm_contacts', c));
    })();
}
export async function updateContact(db: Db, id: number, body: CrmContactInput): Promise<CrmContact> {
  return await db.transaction(async () => {
      await getContact(db, id);
      await update(db, 'crm_contacts', id, await contactCols(db, body, false));
      return await getContact(db, id);
    })();
}

async function linksOf(db: Db, id: number): Promise<CrmContactLink[]> {
  return (await q(db, 'SELECT * FROM crm_contact_links WHERE contact_id = ? ORDER BY created_at', id)).map((r) => toApi<CrmContactLink>(r));
}

export async function contactDetail(db: Db, id: number): Promise<CrmContactDetail> {
  const contact = await getContact(db, id);
  return {
    contact,
    company: contact.companyId ? await getCompanyRow(db, contact.companyId) : null,
    deals: (await listDeals(db, { contactId: id, status: 'all' })).items,
    contracts: (await listContracts(db, { contactId: id })).items,
    activities: await listActivities(db, { contactId: id, limit: 300 }),
    tasks: await listTasks(db, { contactId: id, scope: 'all' }),
    links: await linksOf(db, id),
    duplicates: await findDuplicates(db, { phone: contact.phone, email: contact.email, excludeId: id }),
  };
}

export async function addLink(db: Db, id: number, b: Row): Promise<void> {
  await getContact(db, id);
  const channel = str(b.channel);
  const peer = str(b.peerId);
  if (!channel || !peer) throw new CrmError('Cần kênh và mã người dùng.');
  const acc = str(b.accountId);
  const ex = await q1<{ contact_id: number }>(db, 'SELECT contact_id FROM crm_contact_links WHERE channel=? AND account_id=? AND peer_id=?', channel, acc, peer);
  if (ex && ex.contact_id !== id) throw new CrmError('Kênh này đã nối với một khách khác.', 409);
  await db.prepare('INSERT OR REPLACE INTO crm_contact_links (contact_id, channel, account_id, peer_id) VALUES (?,?,?,?)').run(id, channel, acc, peer);
}
export async function removeLink(db: Db, id: number, b: Row): Promise<void> {
  await db.prepare('DELETE FROM crm_contact_links WHERE contact_id=? AND channel=? AND account_id=? AND peer_id=?').run(id, str(b.channel), str(b.accountId), str(b.peerId));
}

export async function mergeContacts(db: Db, keepId: number, mergeId: number): Promise<CrmContact> {
  if (!keepId || !mergeId || keepId === mergeId) throw new CrmError('Chọn hai khách khác nhau để gộp.');
  return await db.transaction(async () => {
      const keep = await getContact(db, keepId);
      const gone = await getContact(db, mergeId);
      if (keep.deletedAt || gone.deletedAt) throw new CrmError('Không gộp được khách đã xoá.', 409);
      for (const t of ['crm_deals', 'crm_contracts', 'crm_activities', 'crm_tasks']) await db.prepare(`UPDATE ${t} SET contact_id = ? WHERE contact_id = ?`).run(keepId, mergeId);
      await db.prepare('UPDATE OR IGNORE crm_contact_links SET contact_id = ? WHERE contact_id = ?').run(keepId, mergeId);
      await db.prepare('DELETE FROM crm_contact_links WHERE contact_id = ?').run(mergeId);
      const patch: Row = {};
      const fillable = ['phone', 'email', 'zalo', 'position', 'source', 'owner', 'address', 'birthday', 'gender', 'website'] as const;
      for (const f of fillable) if (!keep[f] && gone[f]) patch[snake(f)] = gone[f];
      if (!keep.companyId && gone.companyId) patch.company_id = gone.companyId;
      if (patch.phone) patch.phone_norm = crmNormPhone(String(patch.phone));
      patch.tags = JSON.stringify([...new Set([...keep.tags, ...gone.tags])]);
      patch.custom = JSON.stringify({ ...gone.custom, ...keep.custom });
      if (gone.notes && gone.notes !== keep.notes) patch.notes = [keep.notes, `— Gộp từ "${gone.name}":`, gone.notes].filter(Boolean).join('\n');
      if (!keep.externalId && gone.externalId) patch.external_id = gone.externalId;
      // Rỗng mã ngoài của khách bị gộp trước, để mã không đụng chỉ mục duy nhất.
      await db.prepare('UPDATE crm_contacts SET external_id = NULL, deleted_at = ?, updated_at = ? WHERE id = ?').run(nowIso(), nowIso(), mergeId);
      await update(db, 'crm_contacts', keepId, patch);
      await addActivity(db, { body: `Gộp khách "${gone.name}"${gone.phone ? ` (${gone.phone})` : ''} vào hồ sơ này.`, contactId: keepId, by: (await getSettings(db)).userName });
      return await getContact(db, keepId);
    })();
}

async function promoteToCustomer(db: Db, contactId: number | null): Promise<void> {
  if (!contactId) return;
  const r = await q1<{ lifecycle: string; name: string }>(db, 'SELECT lifecycle, name FROM crm_contacts WHERE id = ? AND deleted_at IS NULL', contactId);
  if (r && (r.lifecycle === 'lead' || r.lifecycle === 'tiem-nang')) {
    await update(db, 'crm_contacts', contactId, { lifecycle: 'khach-hang' });
    await addActivity(db, { body: 'Chuyển vòng đời: Khách hàng.', contactId });
  }
}

// ---------- cơ hội ----------

const DEAL_SPEC: Spec = { title: 'text', contactId: 'id', companyId: 'id', stage: 'text', valueVnd: 'int', expectedClose: 'text', product: 'text', source: 'text', owner: 'text', lostReason: 'text', notes: 'text', position: 'real', externalId: 'nullstr' };
const DEAL_SQL = `SELECT d.*, c.name AS contact_name, COALESCE(co.name, cco.name) AS company_name,
  (SELECT MIN(due_at) FROM crm_tasks WHERE deal_id = d.id AND done_at IS NULL AND due_at <> '') AS next_task_due
  FROM crm_deals d LEFT JOIN crm_contacts c ON c.id = d.contact_id LEFT JOIN crm_companies co ON co.id = d.company_id LEFT JOIN crm_companies cco ON cco.id = c.company_id`;

export async function getDeal(db: Db, id: number): Promise<CrmDeal> {
  const r = await q1(db, `${DEAL_SQL} WHERE d.id = ?`, id);
  if (!r) throw new CrmError('Không tìm thấy cơ hội.', 404);
  return toApi<CrmDeal>(r);
}

export async function listDeals(db: Db, p: Row): Promise<CrmList<CrmDeal>> {
  const deleted = p.deleted === 'true' || p.deleted === true;
  const w = [`d.deleted_at IS ${deleted ? 'NOT NULL' : 'NULL'}`];
  const a: unknown[] = [];
  if (p.stage) { w.push('d.stage = ?'); a.push(String(p.stage)); }
  if (p.owner) { w.push('d.owner = ?'); a.push(String(p.owner)); }
  if (p.contactId) { w.push('d.contact_id = ?'); a.push(Number(p.contactId)); }
  if (p.companyId) { w.push('d.company_id = ?'); a.push(Number(p.companyId)); }
  let items = (await q(db, `${DEAL_SQL} WHERE ${w.join(' AND ')} ORDER BY d.position, d.id`, ...a)).map((r) => toApi<CrmDeal>(r));
  const st = String(p.status ?? 'all');
  if (st === 'open' || st === 'won' || st === 'lost') {
    const kinds = await stageKinds(db);
    items = items.filter((d) => (kinds.get(d.stage)?.kind ?? 'open') === st);
  }
  const needle = norm(str(p.q));
  if (needle) items = items.filter((d) => norm([d.title, d.contactName ?? '', d.companyName ?? '', d.product].join(' ')).includes(needle));
  return { items, total: items.length };
}

async function dealStageEffects(db: Db, id: number, before: CrmDeal | null, after: CrmDeal): Promise<void> {
  const stages = await stageKinds(db);
  const kind = stages.get(after.stage)?.kind ?? 'open';
  if (kind !== 'open') {
    if (!after.closedAt) await update(db, 'crm_deals', id, { closed_at: nowIso() }, false);
  } else if (after.closedAt) await update(db, 'crm_deals', id, { closed_at: null }, false);
  const label = (s: string): string => stages.get(s)?.label ?? s;
  if (!before) {
    await addActivity(db, { body: `Tạo cơ hội "${after.title}" ở giai đoạn ${label(after.stage)}.`, contactId: after.contactId, companyId: after.companyId, dealId: id });
  } else if (before.stage !== after.stage) {
    await addActivity(db, { body: `Cơ hội "${after.title}": ${label(before.stage)} → ${label(after.stage)}${kind === 'lost' && after.lostReason ? `. Lý do: ${after.lostReason}` : ''}.`, contactId: after.contactId, companyId: after.companyId, dealId: id });
  }
  if (kind === 'won' && (!before || before.stage !== after.stage)) await promoteToCustomer(db, after.contactId);
}

async function checkDealRefs(db: Db, c: Row): Promise<void> {
  if (c.contact_id && !await q1(db, 'SELECT id FROM crm_contacts WHERE id = ?', c.contact_id)) throw new CrmError('Khách không tồn tại.');
  if (c.company_id && !await q1(db, 'SELECT id FROM crm_companies WHERE id = ?', c.company_id)) throw new CrmError('Công ty không tồn tại.');
}

export async function createDeal(db: Db, body: CrmDealInput): Promise<CrmDeal> {
  return await db.transaction(async () => {
      const c = pick(body as Row, DEAL_SPEC);
      if (!c.title) throw new CrmError('Tên cơ hội không được trống.');
      await checkDealRefs(db, c);
      if (!c.stage) c.stage = (await getSettings(db)).stages[0]?.id ?? 'moi';
      if (!c.source && c.contact_id) c.source = (await q1<{ source: string }>(db, 'SELECT source FROM crm_contacts WHERE id=?', c.contact_id))?.source ?? '';
      if (!('position' in c)) c.position = ((await q1<{ m: number | null }>(db, 'SELECT MAX(position) AS m FROM crm_deals WHERE stage = ?', c.stage))?.m ?? 0) + 1;
      const id = await insert(db, 'crm_deals', c);
      await dealStageEffects(db, id, null, await getDeal(db, id));
      return await getDeal(db, id);
    })();
}
export async function updateDeal(db: Db, id: number, body: CrmDealInput): Promise<CrmDeal> {
  return await db.transaction(async () => {
      const before = await getDeal(db, id);
      const c = pick(body as Row, DEAL_SPEC);
      if ('title' in c && !c.title) throw new CrmError('Tên cơ hội không được trống.');
      if ('stage' in c && !c.stage) throw new CrmError('Giai đoạn không được trống.');
      await checkDealRefs(db, c);
      if (c.stage && c.stage !== before.stage && !('position' in c)) c.position = ((await q1<{ m: number | null }>(db, 'SELECT MAX(position) AS m FROM crm_deals WHERE stage = ?', c.stage))?.m ?? 0) + 1;
      await update(db, 'crm_deals', id, c);
      await dealStageEffects(db, id, before, await getDeal(db, id));
      return await getDeal(db, id);
    })();
}

// ---------- hợp đồng ----------

const CONTRACT_SPEC: Spec = { code: 'text', title: 'text', contactId: 'id', companyId: 'id', dealId: 'id', seller: 'text', signedAt: 'text', startAt: 'text', endAt: 'text', valueVnd: 'int', discountVnd: 'int', status: 'text', notes: 'text', externalId: 'nullstr' };
const CONTRACT_SQL = `SELECT k.*, c.name AS contact_name, COALESCE(co.name, cco.name) AS company_name
  FROM crm_contracts k LEFT JOIN crm_contacts c ON c.id = k.contact_id LEFT JOIN crm_companies co ON co.id = k.company_id LEFT JOIN crm_companies cco ON cco.id = c.company_id`;

const paymentApi = (r: Row): CrmPayment => toApi<CrmPayment>(r, ['created_at']);
const paidOf = (p: CrmPayment): number => (p.paidAt ? (p.paidVnd ?? p.amountVnd) : 0);

function buildContract(r: Row, payments: CrmPayment[], today: string): CrmContract {
  const k = toApi<CrmContract>(r);
  const paid = payments.reduce((s, p) => s + paidOf(p), 0);
  k.payments = payments;
  k.paidVnd = paid;
  k.remainingVnd = k.valueVnd == null ? null : k.valueVnd - (k.discountVnd ?? 0) - paid;
  k.overduePayments = payments.filter((p) => !p.paidAt && p.dueDate && p.dueDate < today).length;
  return k;
}

async function withPayments(db: Db, rows: Row[]): Promise<CrmContract[]> {
  const today = localDate();
  const ids = rows.map((r) => Number(r.id));
  const by = new Map<number, CrmPayment[]>();
  if (ids.length) for (const r of await q(db, `SELECT * FROM crm_payments WHERE contract_id IN (${ids.join(',')}) ORDER BY due_date = '', due_date, id`)) {
    const p = paymentApi(r);
    (by.get(p.contractId) ?? by.set(p.contractId, []).get(p.contractId)!).push(p);
  }
  return rows.map((r) => buildContract(r, by.get(Number(r.id)) ?? [], today));
}

export async function getContract(db: Db, id: number): Promise<CrmContract> {
  const r = await q1(db, `${CONTRACT_SQL} WHERE k.id = ?`, id);
  if (!r) throw new CrmError('Không tìm thấy hợp đồng.', 404);
  return (await withPayments(db, [r]))[0]!;
}

export async function listContracts(db: Db, p: Row): Promise<CrmList<CrmContract>> {
  const deleted = p.deleted === 'true' || p.deleted === true;
  const w = [`k.deleted_at IS ${deleted ? 'NOT NULL' : 'NULL'}`];
  const a: unknown[] = [];
  if (p.status) { w.push('k.status = ?'); a.push(String(p.status)); }
  if (p.contactId) { w.push('k.contact_id = ?'); a.push(Number(p.contactId)); }
  if (p.companyId) { w.push('k.company_id = ?'); a.push(Number(p.companyId)); }
  let items = await withPayments(db, await q(db, `${CONTRACT_SQL} WHERE ${w.join(' AND ')} ORDER BY k.signed_at DESC, k.id DESC`, ...a));
  const needle = norm(str(p.q));
  if (needle) items = items.filter((k) => norm([k.code, k.title, k.contactName ?? '', k.companyName ?? ''].join(' ')).includes(needle));
  if (p.overdue === 'true' || p.overdue === true) items = items.filter((k) => k.overduePayments > 0);
  return { items, total: items.length };
}

async function nextContractCode(db: Db, signedAt: string): Promise<string> {
  const year = /^\d{4}/.test(signedAt) ? signedAt.slice(0, 4) : String(new Date().getFullYear());
  const prefix = `HD-${year}-`;
  let max = 0;
  for (const r of await q<{ code: string }>(db, 'SELECT code FROM crm_contracts WHERE code LIKE ?', prefix + '%')) {
    const n = Number(r.code.slice(prefix.length));
    if (Number.isInteger(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}

async function writePayments(db: Db, contractId: number, list: unknown): Promise<void> {
  if (!Array.isArray(list)) throw new CrmError('Danh sách đợt thanh toán không hợp lệ.');
  await db.prepare('DELETE FROM crm_payments WHERE contract_id = ?').run(contractId);
  for (const raw of list as Row[]) {
    const amount = intOrNull(raw.amountVnd, 'Số tiền đợt thanh toán') ?? 0;
    const paidAt = raw.paidAt ? String(raw.paidAt) : null;
    await insert(db, 'crm_payments', { contract_id: contractId, label: str(raw.label), due_date: str(raw.dueDate), amount_vnd: amount, paid_at: paidAt, paid_vnd: paidAt ? intOrNull(raw.paidVnd, 'Số đã thu') : null, note: str(raw.note) });
  }
}

const SIGNED = new Set(['da-ky', 'dang-thuc-hien', 'hoan-thanh']);

async function checkContract(db: Db, c: Row): Promise<void> {
  if ('status' in c && !(CRM_CONTRACT_STATUSES as readonly string[]).includes(String(c.status))) throw new CrmError('Trạng thái hợp đồng không hợp lệ.');
  if (c.contact_id && !await q1(db, 'SELECT id FROM crm_contacts WHERE id = ?', c.contact_id)) throw new CrmError('Khách không tồn tại.');
  if (c.company_id && !await q1(db, 'SELECT id FROM crm_companies WHERE id = ?', c.company_id)) throw new CrmError('Công ty không tồn tại.');
}

export async function createContract(db: Db, body: CrmContractInput): Promise<CrmContract> {
  return await db.transaction(async () => {
      const c = pick(body as Row, CONTRACT_SPEC);
      await checkContract(db, c);
      if (!c.status) c.status = 'nhap';
      if (!c.code) c.code = await nextContractCode(db, String(c.signed_at ?? ''));
      else if (await q1(db, "SELECT id FROM crm_contracts WHERE code = ? AND deleted_at IS NULL", c.code)) throw new CrmError(`Số hợp đồng "${String(c.code)}" đã có.`, 409);
      if (c.deal_id && !c.contact_id) {
        const d = await q1<{ contact_id: number | null; company_id: number | null }>(db, 'SELECT contact_id, company_id FROM crm_deals WHERE id = ?', c.deal_id);
        if (d) { c.contact_id = d.contact_id; c.company_id ??= d.company_id; }
      }
      const id = await insert(db, 'crm_contracts', c);
      if ('payments' in body && body.payments) await writePayments(db, id, body.payments);
      const k = await getContract(db, id);
      await addActivity(db, { body: `Tạo hợp đồng ${k.code}${k.title ? ` "${k.title}"` : ''} (${CRM_CONTRACT_STATUS_LABEL[k.status]}).`, contactId: k.contactId, companyId: k.companyId, dealId: k.dealId, contractId: id });
      if (SIGNED.has(k.status)) await promoteToCustomer(db, k.contactId);
      return k;
    })();
}

export async function updateContract(db: Db, id: number, body: CrmContractInput): Promise<CrmContract> {
  return await db.transaction(async () => {
      const before = await getContract(db, id);
      const c = pick(body as Row, CONTRACT_SPEC);
      await checkContract(db, c);
      if ('code' in c) {
        if (!c.code) c.code = before.code;
        else if (await q1(db, 'SELECT id FROM crm_contracts WHERE code = ? AND id <> ? AND deleted_at IS NULL', c.code, id)) throw new CrmError(`Số hợp đồng "${String(c.code)}" đã có.`, 409);
      }
      await update(db, 'crm_contracts', id, c);
      if (body.payments !== undefined) await writePayments(db, id, body.payments);
      const k = await getContract(db, id);
      if (before.status !== k.status) {
        await addActivity(db, { body: `Hợp đồng ${k.code}: ${CRM_CONTRACT_STATUS_LABEL[before.status] ?? before.status} → ${CRM_CONTRACT_STATUS_LABEL[k.status]}.`, contactId: k.contactId, companyId: k.companyId, dealId: k.dealId, contractId: id });
        if (SIGNED.has(k.status)) await promoteToCustomer(db, k.contactId);
      }
      return k;
    })();
}

export async function payPayment(db: Db, paymentId: number, body: Row, undo: boolean): Promise<CrmContract> {
  return await db.transaction(async () => {
      const p = await q1<{ contract_id: number; amount_vnd: number; label: string }>(db, 'SELECT * FROM crm_payments WHERE id = ?', paymentId);
      if (!p) throw new CrmError('Không tìm thấy đợt thanh toán.', 404);
      if (undo) await db.prepare('UPDATE crm_payments SET paid_at = NULL, paid_vnd = NULL WHERE id = ?').run(paymentId);
      else {
        const paidVnd = intOrNull(body.paidVnd, 'Số đã thu');
        await db.prepare('UPDATE crm_payments SET paid_at = ?, paid_vnd = ? WHERE id = ?').run(str(body.paidAt) || localDate(), paidVnd, paymentId);
      }
      const k = await getContract(db, p.contract_id);
      const amt = undo ? p.amount_vnd : (intOrNull(body.paidVnd, '') ?? p.amount_vnd);
      await addActivity(db, { body: undo ? `Huỷ ghi nhận thu${p.label ? ` đợt "${p.label}"` : ''} của hợp đồng ${k.code}.` : `Đã thu ${amt.toLocaleString('vi-VN')}đ${p.label ? ` đợt "${p.label}"` : ''} của hợp đồng ${k.code}.`, contactId: k.contactId, companyId: k.companyId, contractId: k.id });
      return k;
    })();
}

// ---------- việc cần làm ----------

const TASK_SPEC: Spec = { title: 'text', dueAt: 'text', doneAt: 'nullstr', owner: 'text', notes: 'text', contactId: 'id', companyId: 'id', dealId: 'id' };
const TASK_SQL = `SELECT t.*, c.name AS contact_name, d.title AS deal_title FROM crm_tasks t LEFT JOIN crm_contacts c ON c.id = t.contact_id LEFT JOIN crm_deals d ON d.id = t.deal_id`;

async function taskById(db: Db, id: number): Promise<CrmTask> {
  const r = await q1(db, `${TASK_SQL} WHERE t.id = ?`, id);
  if (!r) throw new CrmError('Không tìm thấy việc.', 404);
  return toApi<CrmTask>(r);
}

type TaskBucket = 'overdue' | 'today' | 'upcoming' | 'none';
function bucketOf(dueAt: string, now = new Date()): TaskBucket {
  if (!dueAt) return 'none';
  const day = dueAt.slice(0, 10);
  const today = localDate(now);
  if (dueAt.length > 10 ? dueAt < localMinute(now) : day < today) return 'overdue';
  if (day === today) return 'today';
  if (day <= addDaysStr(today, 7)) return 'upcoming';
  return 'none';
}

export async function listTasks(db: Db, p: Row): Promise<CrmTask[]> {
  const w: string[] = [];
  const a: unknown[] = [];
  for (const [k, col] of [['contactId', 't.contact_id'], ['dealId', 't.deal_id'], ['companyId', 't.company_id']] as const) {
    if (p[k]) { w.push(`${col} = ?`); a.push(Number(p[k])); }
  }
  if (p.owner) { w.push('t.owner = ?'); a.push(String(p.owner)); }
  const scope = String(p.scope ?? 'open');
  if (scope === 'done') w.push('t.done_at IS NOT NULL');
  else if (scope !== 'all') w.push('t.done_at IS NULL');
  let items = (await q(db, `${TASK_SQL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''}`, ...a)).map((r) => toApi<CrmTask>(r));
  if (scope === 'overdue' || scope === 'today' || scope === 'upcoming') items = items.filter((t) => bucketOf(t.dueAt) === scope);
  items.sort((x, y) => {
    if (!!x.doneAt !== !!y.doneAt) return x.doneAt ? 1 : -1;
    if (x.doneAt && y.doneAt) return y.doneAt.localeCompare(x.doneAt);
    if (!x.dueAt !== !y.dueAt) return x.dueAt ? -1 : 1;
    return x.dueAt.localeCompare(y.dueAt) || x.id - y.id;
  });
  return items;
}

async function checkTaskRefs(db: Db, c: Row): Promise<void> {
  if (c.contact_id && !await q1(db, 'SELECT id FROM crm_contacts WHERE id = ?', c.contact_id)) throw new CrmError('Khách không tồn tại.');
}
export async function createTask(db: Db, body: CrmTaskInput): Promise<CrmTask> {
  const c = pick(body as Row, TASK_SPEC);
  if (!c.title) throw new CrmError('Tên việc không được trống.');
  await checkTaskRefs(db, c);
  if (!c.owner) c.owner = (await getSettings(db)).userName;
  return await taskById(db, await insert(db, 'crm_tasks', c));
}
export async function updateTask(db: Db, id: number, body: CrmTaskInput): Promise<CrmTask> {
  await taskById(db, id);
  const c = pick(body as Row, TASK_SPEC);
  if ('title' in c && !c.title) throw new CrmError('Tên việc không được trống.');
  await checkTaskRefs(db, c);
  await update(db, 'crm_tasks', id, c);
  return await taskById(db, id);
}
export async function deleteTask(db: Db, id: number): Promise<void> {
  await taskById(db, id);
  await db.prepare('DELETE FROM crm_tasks WHERE id = ?').run(id);
}

// ---------- thống kê ----------

export async function stats(db: Db, fromQ?: string, toQ?: string): Promise<CrmStats> {
  const now = new Date();
  const from = fromQ || `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const to = toQ || localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  if (from > to) throw new CrmError('Khoảng ngày không hợp lệ.');
  const today = localDate(now);
  const settings = await getSettings(db);
  const kinds = new Map(settings.stages.map((s) => [s.id, s]));

  const byLifecycle = Object.fromEntries(CRM_LIFECYCLES.map((l) => [l, 0])) as Record<(typeof CRM_LIFECYCLES)[number], number>;
  for (const r of await q<{ lifecycle: string; n: number }>(db, 'SELECT lifecycle, COUNT(*) AS n FROM crm_contacts WHERE deleted_at IS NULL GROUP BY lifecycle')) if (r.lifecycle in byLifecycle) byLifecycle[r.lifecycle as keyof typeof byLifecycle] = r.n;
  const total = Object.values(byLifecycle).reduce((s, n) => s + n, 0);
  const newInPeriod = (await q1<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM crm_contacts WHERE deleted_at IS NULL AND substr(created_at,1,10) BETWEEN ? AND ?', from, to))!.n;
  const bySource = (await q<{ source: string; count: number }>(db, "SELECT source, COUNT(*) AS count FROM crm_contacts WHERE deleted_at IS NULL GROUP BY source ORDER BY count DESC")).map((r) => ({ source: r.source || 'Chưa rõ', count: r.count }));
  const companies = (await q1<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM crm_companies WHERE deleted_at IS NULL'))!.n;

  const deals = await q<{ stage: string; value_vnd: number | null; closed_at: string | null }>(db, 'SELECT stage, value_vnd, closed_at FROM crm_deals WHERE deleted_at IS NULL');
  const pipeline = settings.stages.map((s) => ({ stage: s.id, label: s.label, kind: s.kind, count: 0, valueVnd: 0 }));
  let openValue = 0;
  let weighted = 0;
  const won = { count: 0, valueVnd: 0 };
  const lost = { count: 0 };
  for (const d of deals) {
    const st = kinds.get(d.stage);
    const row = pipeline.find((p) => p.stage === d.stage);
    if (row) { row.count++; row.valueVnd += d.value_vnd ?? 0; }
    const kind = st?.kind ?? 'open';
    if (kind === 'open') { openValue += d.value_vnd ?? 0; weighted += (d.value_vnd ?? 0) * ((st?.probability ?? 0) / 100); }
    const inRange = !!d.closed_at && localDate(new Date(d.closed_at)) >= from && localDate(new Date(d.closed_at)) <= to;
    if (kind === 'won' && inRange) { won.count++; won.valueVnd += d.value_vnd ?? 0; }
    if (kind === 'lost' && inRange) lost.count++;
  }

  const contracts = await withPayments(db, await q(db, `${CONTRACT_SQL} WHERE k.deleted_at IS NULL AND k.status NOT IN ('nhap','huy')`));
  const signed = contracts.filter((k) => k.signedAt && k.signedAt >= from && k.signedAt <= to);
  let collected = 0;
  let receivable = 0;
  let overdue = 0;
  for (const k of contracts) {
    receivable += Math.max(k.remainingVnd ?? 0, 0);
    overdue += k.overduePayments;
    for (const p of k.payments) if (p.paidAt && p.paidAt.slice(0, 10) >= from && p.paidAt.slice(0, 10) <= to) collected += paidOf(p);
  }

  const tasks = { overdue: 0, today: 0, upcoming7d: 0 };
  for (const t of await q<{ due_at: string }>(db, "SELECT due_at FROM crm_tasks WHERE done_at IS NULL AND due_at <> ''")) {
    const b = bucketOf(t.due_at, now);
    if (b === 'overdue') tasks.overdue++;
    else if (b === 'today') tasks.today++;
    else if (b === 'upcoming') tasks.upcoming7d++;
  }
  void today;
  return {
    from,
    to,
    contacts: { total, byLifecycle, newInPeriod, bySource },
    companies,
    pipeline,
    openValueVnd: openValue,
    weightedValueVnd: Math.round(weighted),
    wonInPeriod: won,
    lostInPeriod: lost,
    winRate: won.count + lost.count ? won.count / (won.count + lost.count) : null,
    contracts: { signedInPeriod: signed.length, signedValueVnd: signed.reduce((s, k) => s + (k.valueVnd ?? 0) - k.discountVnd, 0), collectedInPeriodVnd: collected, receivableVnd: receivable, overduePayments: overdue },
    tasks,
  };
}

export { q, q1, insert, update, pick, str, intOrNull, strList, CONTACT_SPEC, COMPANY_SPEC, DEAL_SPEC, CONTRACT_SPEC, getSettings as settings, contactCols, writePayments, nextContractCode };
