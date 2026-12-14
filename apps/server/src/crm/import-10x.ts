// Nhập một lần từ thư mục dữ liệu plugin "10X Tony Business Growth OS" (CHỈ ĐỌC).
// Mỗi tệp .md có dòng `kwho_kind: <loại>` và khối ```kwho-data (JSON).
import fs from 'node:fs';
import path from 'node:path';
import type { AiosDb } from '../db.js';
import { CRM_CONTRACT_STATUSES, crmNormPhone, type CrmImport10xResult } from '@aios/shared';
import { CrmError, addActivity, insert, nextContractCode, q1, update } from './repo.js';

type Rec = Record<string, unknown>;
const DATA_RE = /```kwho-data\r?\n([\s\S]*?)\r?\n```/m;
const KIND_RE = /^kwho_kind:\s*([A-Za-z]+)\s*$/m;

const s = (v: unknown): string => (v == null ? '' : String(v).trim());
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
const arr = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);

/** Đọc một tệp bản ghi; null nếu không phải bản ghi. */
function parseRecordFile(text: string): { kind: string; record: Rec } {
  const m = DATA_RE.exec(text);
  if (!m) throw new Error('Không thấy khối dữ liệu kwho-data.');
  const rec = JSON.parse(m[1] ?? '') as Rec;
  if (!rec || typeof rec.id !== 'string') throw new Error('Khối dữ liệu thiếu mã (id).');
  const kind = KIND_RE.exec(text)?.[1];
  if (!kind) throw new Error('Thiếu kwho_kind.');
  return { kind, record: rec };
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'Attachments') continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else if (e.name.endsWith('.md')) out.push(f);
  }
  return out;
}

const section = (title: string, body: string): string => (body ? `${title}:\n${body}` : '');
const join = (...p: string[]): string => p.filter(Boolean).join('\n\n');
const isoAt = (d: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00.000Z` : d || new Date().toISOString());

function channelType(ch: string): string {
  const c = ch.toLowerCase();
  if (/gọi|goi|phone|call|điện/.test(c)) return 'goi-dien';
  if (/mail/.test(c)) return 'email';
  if (/gặp|gap|meet|offline/.test(c)) return 'gap-mat';
  if (/messenger|zalo|facebook|inbox|tin nhắn|telegram|instagram|tiktok/.test(c)) return 'tin-nhan';
  return 'ghi-chu';
}

export async function import10x(db: AiosDb, dirIn: string): Promise<CrmImport10xResult> {
  const dir = s(dirIn);
  if (!dir || !path.isAbsolute(dir)) throw new CrmError('Cần đường dẫn tuyệt đối tới thư mục dữ liệu 10X.');
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new CrmError('Không thấy thư mục dữ liệu 10X.', 404);

  const res: CrmImport10xResult = { companies: 0, contacts: 0, contracts: 0, deals: 0, activities: 0, skipped: 0, messages: [] };
  const byKind = new Map<string, Rec[]>();
  for (const f of walk(dir)) {
    try {
      const { kind, record } = parseRecordFile(fs.readFileSync(f, 'utf8'));
      if (record.deletedAt || record.isDemo === true) { res.skipped++; continue; }
      (byKind.get(kind) ?? byKind.set(kind, []).get(kind)!).push(record);
    } catch (e) {
      res.messages.push(`${path.basename(f)}: ${e instanceof Error ? e.message : 'lỗi đọc'}`);
    }
  }
  const of = (k: string): Rec[] => (byKind.get(k) ?? []).sort((a, b) => s(a.id).localeCompare(s(b.id)));
  const huntNames = new Map(of('huntSource').map((h) => [s(h.id), s(h.name)]));

  const contactByExt = async (ext: string): Promise<number | null> => (ext ? ((await q1<{ id: number }>(db, 'SELECT id FROM crm_contacts WHERE external_id = ?', ext))?.id ?? null) : null);
  const activity = async (ext: string, a: { type: string; body: string; at: string; contactId: number | null }): Promise<void> => {
    if (await q1(db, 'SELECT id FROM crm_activities WHERE external_id = ?', ext)) return;
    await addActivity(db, { ...a, externalId: ext });
    res.activities++;
  };

  await db.transaction(async () => {
        // Khách
        for (const c of of('customer')) {
          const ext = s(c.id);
          if (await contactByExt(ext)) { res.skipped++; continue; }
          // Hồ sơ trống trong plugin (không tên, không SĐT, không ghi chú) → bỏ, không tạo khách "rỗng".
          if (!s(c.fullName) && !s(c.anonymousName) && !s(c.phone) && !s(c.notes) && !of('contract').some((k) => s(k.customerId) === ext)) {
            res.skipped++;
            res.messages.push(`${ext}: hồ sơ trống — bỏ qua.`);
            continue;
          }
          const st = s(c.contractStatus);
          const notes = join(s(c.notes), section('Vấn đề thiết kế', s(c.designProblem)), section('Loại dự án', s(c.projectType)));
          await insert(db, 'crm_contacts', {
                        name: s(c.fullName) || s(c.anonymousName) || ext,
                        phone: s(c.phone),
                        phone_norm: crmNormPhone(s(c.phone)),
                        address: s(c.residenceArea),
                        birthday: n(c.birthYear) ? String(n(c.birthYear)) : '',
                        position: s(c.occupation),
                        source: s(c.acquisitionSource),
                        owner: s(c.assignedStaff),
                        lifecycle: ['da-ky', 'dang-thuc-hien', 'hoan-thanh'].includes(st) ? 'khach-hang' : 'tiem-nang',
                        notes,
                        external_id: ext,
                        created_at: s(c.createdAt) || new Date().toISOString(),
                      });
          res.contacts++;
        }

        // Hợp đồng
        for (const k of of('contract')) {
          const ext = s(k.id);
          if (await q1(db, 'SELECT id FROM crm_contracts WHERE external_id = ?', ext)) { res.skipped++; continue; }
          const contactId = await contactByExt(s(k.customerId));
          if (!contactId) { res.skipped++; res.messages.push(`${ext}: không thấy khách ${s(k.customerId)} đã nhập — bỏ qua hợp đồng.`); continue; }
          const date = s(k.contractDate);
          const rawSt = s(k.contractStatus);
          const status = (CRM_CONTRACT_STATUSES as readonly string[]).includes(rawSt) ? rawSt : date ? 'da-ky' : 'nhap';
          const id = await insert(db, 'crm_contracts', {
                      code: await nextContractCode(db, date),
                      title: s(k.serviceType),
                      contact_id: contactId,
                      seller: s(k.sellerEntity),
                      signed_at: date,
                      value_vnd: n(k.signedDesignFee),
                      discount_vnd: n(k.discounts) ?? 0,
                      status,
                      notes: join(s(k.notes), section('Tình trạng bàn giao', s(k.deliveryStatus))),
                      external_id: ext,
                    });
          const inst = arr(k.installments);
          if (inst.length) {
            for (const i of inst) {
              const paidAmt = n(i.amountPaid);
              await insert(db, 'crm_payments', { contract_id: id, label: s(i.label), due_date: s(i.dueDate), amount_vnd: n(i.amountDue) ?? 0, paid_at: s(i.paidDate) || (paidAmt ? date || s(k.createdAt).slice(0, 10) || new Date().toISOString().slice(0, 10) : null), paid_vnd: paidAmt });
            }
          } else if (n(k.amountDue) != null || n(k.amountCollected) != null) {
            const col = n(k.amountCollected);
            await insert(db, 'crm_payments', { contract_id: id, label: 'Thanh toán', due_date: date, amount_vnd: n(k.amountDue) ?? col ?? 0, paid_at: col ? date || s(k.createdAt).slice(0, 10) || new Date().toISOString().slice(0, 10) : null, paid_vnd: col || null });
          }
          res.contracts++;
        }

        // Lead
        for (const l of of('lead')) {
          const ext = s(l.id);
          let contactId = await contactByExt(ext) ?? await contactByExt(s(l.customerId));
          if (!contactId) {
            contactId = await insert(db, 'crm_contacts', {
                          name: s(l.name) || ext,
                          phone: s(l.phone),
                          phone_norm: crmNormPhone(s(l.phone)),
                          email: s(l.email),
                          address: s(l.area),
                          owner: s(l.owner),
                          lifecycle: 'lead',
                          notes: s(l.notes),
                          external_id: ext,
                          created_at: s(l.createdAt) || new Date().toISOString(),
                        });
            res.contacts++;
          } else res.skipped++;
          if (s(l.stage) && !await q1(db, 'SELECT id FROM crm_deals WHERE external_id = ?', ext)) {
            await insert(db, 'crm_deals', { title: `Cơ hội: ${s(l.name) || ext}`, contact_id: contactId, stage: 'moi', notes: `Giai đoạn gốc 10X: ${s(l.stage)}`, external_id: ext });
            res.deals++;
          }
        }

        // Hồ sơ research
        for (const p of of('researchProfile')) {
          const ext = s(p.id);
          let contactId = await contactByExt(ext);
          const conv = await contactByExt(s(p.convertedCustomerId));
          if (!contactId && conv) contactId = conv;
          if (conv && contactId === conv && s(p.profileLink)) {
            const cur = await q1<{ website: string }>(db, 'SELECT website FROM crm_contacts WHERE id = ?', conv);
            if (cur && !cur.website) await update(db, 'crm_contacts', conv, { website: s(p.profileLink) });
          }
          if (!contactId && !s(p.displayName) && !s(p.anonymousName) && !s(p.phone) && !s(p.email) && !s(p.profileLink)) {
            res.skipped++;
            res.messages.push(`${ext}: hồ sơ trống — bỏ qua.`);
            continue;
          }
          if (!contactId) {
            const src = huntNames.get(s(p.sourceId)) || 'Tự nghiên cứu';
            const notes = join(s(p.storySummary), section('Vì sao để ý', s(p.whyNoticed)), section('Lĩnh vực', s(p.fields)), section('Mô hình kinh doanh', s(p.businessModels)), s(p.notes));
            contactId = await insert(db, 'crm_contacts', {
                          name: s(p.displayName) || s(p.anonymousName) || `(chưa đặt tên) ${ext}`,
                          phone: s(p.phone),
                          phone_norm: crmNormPhone(s(p.phone)),
                          email: s(p.email),
                          website: s(p.profileLink),
                          address: s(p.residence),
                          birthday: n(p.birthYear) ? String(n(p.birthYear)) : '',
                          lifecycle: 'lead',
                          source: src,
                          owner: s(p.researcher),
                          notes,
                          external_id: ext,
                          created_at: s(p.createdAt) || new Date().toISOString(),
                        });
            res.contacts++;
          } else if (!conv) res.skipped++;
          for (const [i, row] of arr(p.contacts).entries()) {
            const ch = s(row.channel);
            const body = [ch ? `[${ch}] ${s(row.content)}` : s(row.content), s(row.response) ? `Phản hồi: ${s(row.response)}` : ''].filter(Boolean).join('\n');
            if (body) await activity(`${ext}#${s(row.id) || i}`, { type: channelType(ch), body, at: isoAt(s(row.date)), contactId });
          }
        }

        // Tư vấn + đề xuất
        const owner = async (r: Rec): Promise<number | null> => await contactByExt(s(r.customerId)) ?? await contactByExt(s(r.leadId));
        for (const c of of('consultation')) {
          const cid = await owner(c);
          if (!cid) { res.skipped++; continue; }
          const body = ['Cuộc tư vấn', s(c.status) && `Trạng thái: ${s(c.status)}`, s(c.diagnosis) && `Chẩn đoán: ${s(c.diagnosis)}`, s(c.nextStep) && `Bước tiếp: ${s(c.nextStep)}`].filter(Boolean).join('\n');
          await activity(s(c.id), { type: 'gap-mat', body, at: isoAt(s(c.heldAt) || s(c.scheduledAt) || s(c.createdAt)), contactId: cid });
        }
        for (const o of of('offer')) {
          const cid = await owner(o);
          if (!cid) { res.skipped++; continue; }
          const body = ['Đề xuất tư vấn', s(o.status) && `Trạng thái: ${s(o.status)}`, s(o.problem) && `Vấn đề: ${s(o.problem)}`, s(o.scope) && `Phạm vi: ${s(o.scope)}`, n(o.designFee) != null && `Phí: ${n(o.designFee)!.toLocaleString('vi-VN')}đ`, s(o.nextStep) && `Bước tiếp: ${s(o.nextStep)}`].filter(Boolean).join('\n');
          await activity(s(o.id), { type: 'ghi-chu', body, at: isoAt(s(o.sentAt) || s(o.createdAt)), contactId: cid });
        }
      })();
  return res;
}
