// Bước transform: đọc file thô theo thực thể (extract/split.ts) → bản ghi đã chuẩn hoá, sẵn sàng nạp.
//
// Nguyên tắc (07-data-migration.md):
//   - Giữ nguyên mã cũ (KH-, ĐH-, THE-LT-, DV-, SP-, NV-, #phiếu thu), ghi legacy_id để đối soát.
//   - Không bịa số. Thiếu thì để trống và ghi vào `notes` để báo cáo; số tiền lệch thì ném lỗi, không chỉnh.
//   - id sinh tất định từ id cũ (lg-...) nên chạy lại không đẻ bản ghi mới.
//   - Giờ của hệ thống cũ là giờ Việt Nam; ghi kèm +07:00 để substr(…,1,10) vẫn ra đúng ngày như hệ thống cũ.
import fs from 'node:fs';
import path from 'node:path';
import { spaComputeTotals, spaDeriveStatus } from '@aios/shared';
import { LEGACY_DIR } from '../paths.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

// ---------------------------------------------------------------- kiểu đầu ra

export interface MStaff {
  id: string; legacyId: string; code: string; fullName: string; phone: string; email: string;
  joinedAt: string; roles: string[]; status: 'active' | 'blocked';
}
export interface MService {
  id: string; legacyId: string; code: string; code2: string | null; name: string; categoryName: string | null;
  price: number; salePrice: number; durationMin: number; needsDuration: 0 | 1; status: 'active' | 'blocked';
  description: string | null; deleted: boolean;
}
export interface MProduct {
  id: string; legacyId: string; code: string; sku: string | null; name: string; categoryName: string | null; brandName: string | null;
  price: number; salePrice: number; baseUnit: string; subUnit: string | null; subRatio: number | null; unitGuessed: boolean;
  status: 'active' | 'blocked';
}
export interface MPackage {
  id: string; legacyId: string; code: string; name: string; scope: string | null; faceValue: number; discount: number;
  salePrice: number; unlimited: 0 | 1; note: string | null; status: 'active' | 'blocked'; deleted: boolean;
  services: { serviceId: string; sessions: number; unitPrice: number }[];
  products: { productId: string; qty: number; unitPrice: number }[];
}
export interface MCustomer {
  id: string; legacyId: string; uid: number; code: string; code2: string | null; fullName: string; phone: string;
  phoneValid: boolean; email: string | null; gender: 'nam' | 'nu' | null; birthday: string | null; job: string | null;
  facebook: string | null; idNumber: string | null; taxCode: string | null; address: string | null; province: string | null;
  groupName: string | null; sourceName: string | null; referrerCode: string | null;
  bankHolder: string | null; bankName: string | null; bankAccount: string | null;
  note: string | null; createdAt: string;
  /** Khách đã xoá ở hệ thống cũ nhưng đơn/thẻ còn trỏ tới: nạp kèm deleted_at. */
  deleted: boolean;
  medical: null | { conditions: string | null; allergies: string | null; current_need: string | null; consult_guidance: string | null;
    consult_target: string | null; symptoms: string | null; extra: string | null };
}
export interface MLine {
  id: string; kind: 'dich_vu' | 'san_pham' | 'goi_lieu_trinh' | 'tru_buoi'; serviceId: string | null; productId: string | null;
  packageId: string | null; cardItemId: string | null; nameSnapshot: string; unitPrice: number; qty: number; discount: number;
  amount: number; note: string | null; sort: number;
}
export interface MPayment {
  id: string; legacyId: string; code: string; orderId: string; method: string; amount: number; paidAt: string; note: string | null;
}
export interface MOrder {
  id: string; legacyId: string; code: string; customerId: string | null; walkinName: string | null; walkinPhone: string | null;
  kind: 'ban' | 'tru_buoi'; subtotal: number; discount: number; total: number; paid: number; debt: number;
  discountAmount: number; discountPercent: number; status: string; note: string | null; createdByName: string;
  orderedAt: string; createdAt: string; lines: MLine[]; payments: MPayment[];
}
export interface MCardItem { id: string; legacyId: string; serviceId: string; total: number; used: number; legacyUsed: number }
export interface MCard {
  id: string; legacyId: string; code: string; customerId: string; packageId: string; orderId: string; value: number; paid: number;
  expiresAt: string | null; status: 'active' | 'done'; createdAt: string; items: MCardItem[];
}
export interface MUsage { id: string; cardItemId: string; orderId: string; seq: number; usedAt: string; note: string }
export interface MCash {
  id: string; code: string; paymentId: string; amount: number; method: string; partnerName: string | null; partnerPhone: string | null;
  reason: string; createdByName: string; entryAt: string;
}
export interface MAppointment {
  id: string; legacyId: string; code: string; customerId: string | null; walkinName: string | null; walkinPhone: string | null;
  kind: string; startAt: string; endAt: string; status: string; serviceIds: string[]; staffIds: string[]; createdByName: string;
  createdAt: string; note: string | null;
}
export interface MStock { productId: string; code: string; qty: number; unit: string }

export interface MigrationModel {
  staff: MStaff[]; services: MService[]; products: MProduct[]; packages: MPackage[]; customers: MCustomer[];
  orders: MOrder[]; cards: MCard[]; usages: MUsage[]; cash: MCash[]; appointments: MAppointment[]; stock: MStock[];
  prepaid: { values: number; cards: number };
  /** Ghi chú cho báo cáo: trường thiếu, giá trị đoán, chỗ lệch đã chấp nhận. */
  notes: string[];
  /** Lệch phải dừng. Rỗng mới được nạp. */
  blockers: string[];
}

export interface TransformOptions {
  /** Mã thẻ được phép lấy số buổi đã dùng theo đơn thay vì bộ đếm cũ, vd ['THE-LT-50']. Mặc định: không thẻ nào. */
  acceptUsageFromOrders?: string[];
}

// ---------------------------------------------------------------- tiện ích đọc ô

const txt = (c: Any): string => (c == null ? '' : typeof c === 'string' ? c : Array.isArray(c?.t) ? c.t.join(' | ') : String(c));
const parts = (c: Any): string[] => (c && typeof c === 'object' && Array.isArray(c.t) ? c.t.map(String) : txt(c).split(' | '));
const ids = (c: Any): Record<string, Any> => (c && typeof c === 'object' && c.ids ? c.ids : {});
const firstId = (row: Any[], key: string): Any => {
  for (const c of row) {
    const v = ids(c)[key];
    if (v !== undefined) return v;
  }
  return undefined;
};
const clean = (s: Any): string | null => {
  const v = s == null ? '' : String(s).replace(/\s+/g, ' ').trim();
  return v === '' ? null : v;
};
/** "58,030,000" | "58030000.00" → 58030000 */
const money = (s: Any): number => {
  const v = String(s ?? '').replace(/,/g, '').trim();
  if (v === '' || v === '****') return 0;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Không đọc được số tiền "${s}"`);
  return Math.round(n);
};
const opt = (arr: Any): string | null => (Array.isArray(arr) && arr[0] && typeof arr[0] === 'object' ? clean(arr[0].t) : null);
const b64num = (s: string): number => Number(Buffer.from(s, 'base64').toString('utf8'));

/** "dd/mm/yyyy[ HH:MM:SS]" (giờ VN) → "yyyy-mm-ddTHH:MM:SS+07:00". */
export function vnIso(s: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(s).trim());
  if (!m) throw new Error(`Không đọc được ngày giờ "${s}"`);
  return `${m[3]}-${m[2]}-${m[1]}T${m[4] ?? '00'}:${m[5] ?? '00'}:${m[6] ?? '00'}+07:00`;
}
/** "yyyy-mm-dd HH:MM:SS" (giờ VN) → ISO +07:00. */
const vnIsoDash = (s: string): string => `${String(s).trim().replace(' ', 'T')}+07:00`;
/** Ngày sinh dd/mm/yyyy → yyyy-mm-dd; rác → null. */
function birthday(s: Any): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s ?? '').trim());
  if (!m || Number(m[3]) < 1900) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}
/** Chuẩn hoá SĐT: bỏ khoảng trắng/dấu chấm, +84 → 0. */
export function normPhone(s: Any): string {
  let p = String(s ?? '').replace(/[\s.\-()]/g, '');
  if (p.startsWith('+84')) p = `0${p.slice(3)}`;
  else if (p.startsWith('84') && p.length === 11) p = `0${p.slice(2)}`;
  return p;
}
const phoneValid = (p: string): boolean => /^0\d{9}$/.test(p);
const addMinutes = (iso: string, min: number): string => {
  const t = Date.parse(iso) + min * 60_000 + 7 * 3_600_000;
  return `${new Date(t).toISOString().slice(0, 19)}+07:00`;
};
const pad = (n: number, w: number): string => String(n).padStart(w, '0');

// ---------------------------------------------------------------- map enum

const UNIT: Record<string, string> = {
  hộp: 'hop', chai: 'chai', lọ: 'lo', cái: 'cai', viên: 'vien', ml: 'ml', mg: 'mg', lít: 'lit', kg: 'kg', týp: 'typ',
};
const unitOf = (arr: Any): string | null => {
  const t = opt(arr);
  if (!t) return null;
  const k = t.split(' ')[0]!.toLowerCase();
  return UNIT[k] ?? null;
};

const PAY_METHOD: Record<string, string> = {
  'Tiền mặt': 'tien_mat',
  'Chuyển khoản': 'chuyen_khoan',
  'Thẻ ATM': 'the_atm',
  'Visa/Master': 'visa_master',
  MOMO: 'momo',
  'MPOS (ATM, Visa, Master,...)': 'mpos',
  'PAYON (QR Code)': 'payon_qr',
  PAYOO: 'payoo',
  'PAYOO (QR Code)': 'payoo_qr',
  'Tài khoản thưởng': 'tk_thuong',
  'Tài khoản TT': 'tk_tra_truoc',
};
export const UNKNOWN_METHOD_NOTE = 'di trú: không xác định được phương thức';

const ROLE: Record<string, string> = { KTV: 'role_tech', Marketing: 'role_marketing', 'Tư vấn viên': 'role_consultant', 'Kế toán': 'role_accountant', 'Quản lý': 'role_manager', Admin: 'role_admin' };

const APPT_STATUS: Record<string, string> = {
  'Xác nhận': 'xac_nhan', 'Đã đến': 'da_den', 'Không đến': 'khong_den', Hủy: 'huy', Huỷ: 'huy', 'Đặt online': 'dat_online', 'Chưa xác nhận': 'chua_xac_nhan',
};
const APPT_KIND: Record<string, string> = { 'Lịch chăm sóc': 'cham_soc', 'Lịch liệu trình': 'lieu_trinh', 'Lịch điều trị': 'dieu_tri', 'Mặc định': 'mac_dinh' };

const LEGACY_ORDER_STATUS: Record<string, string> = { '1': 'da_thanh_toan', '4': 'ghi_no', '0': 'cho_thanh_toan' };

const STATUS = (s: Any): 'active' | 'blocked' => (String(s ?? '').trim().toLowerCase() === 'active' ? 'active' : 'blocked');

// ---------------------------------------------------------------- id tất định

export const lid = {
  staff: (x: Any) => `lg-nv-${x}`,
  service: (x: Any) => `lg-dv-${x}`,
  product: (x: Any) => `lg-sp-${x}`,
  pkg: (x: Any) => `lg-goi-${x}`,
  customer: (x: Any) => `lg-kh-${x}`,
  order: (x: Any) => `lg-dh-${x}`,
  line: (x: Any) => `lg-dhl-${x}`,
  payment: (x: Any) => `lg-pt-${x}`,
  cash: (x: Any) => `lg-quy-${x}`,
  card: (x: Any) => `lg-the-${x}`,
  cardItem: (x: Any) => `lg-thei-${x}`,
  usage: (x: Any) => `lg-buoi-${x}`,
  appt: (x: Any) => `lg-lh-${x}`,
};

// ---------------------------------------------------------------- đọc file

function load(dir: string, name: string): Any {
  const f = path.join(dir, name);
  if (!fs.existsSync(f)) throw new Error(`Thiếu ${f}: chạy bước extract trước (--step=extract).`);
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

// ---------------------------------------------------------------- transform

export function transform(dir = LEGACY_DIR, opts: TransformOptions = {}): MigrationModel {
  const notes: string[] = [];
  const blockers: string[] = [];
  const accept = new Set(opts.acceptUsageFromOrders ?? []);

  // --- nhân viên
  const staffRaw = load(dir, 'staff.json');
  const staff: MStaff[] = (staffRaw.staff as Any[][]).map((r) => {
    const legacyId = String(firstId(r, 'view_staff.staff_id'));
    return {
      id: lid.staff(legacyId),
      legacyId,
      code: txt(r[0]).trim(),
      fullName: clean(txt(r[1]))!,
      phone: normPhone(r[2]),
      email: clean(r[3]) ?? '',
      joinedAt: vnIso(txt(r[5])).slice(0, 10),
      roles: txt(r[4]).split('|').map((s) => s.replace(/,/g, '').trim()).filter(Boolean).map((s) => {
        const role = ROLE[s];
        if (!role) blockers.push(`Nhân viên ${txt(r[0])}: chức vụ "${s}" chưa có nhóm quyền tương ứng.`);
        return role ?? '';
      }),
      status: STATUS(r[6]),
    };
  });
  notes.push(`Nhân viên: ${staff.length} người, KHÔNG di trú mật khẩu; đặt can_login = 0, chủ bật đăng nhập (Google theo email) ở màn Đội ngũ.`);
  const adminNames = (staffRaw.admins as Any[][]).map((r) => clean(txt(r[0]))!);
  const staffByName = new Map(staff.map((s) => [s.fullName, s]));

  // --- dịch vụ (đang dùng + đã xoá)
  const svcRaw = load(dir, 'services.json');
  const services: MService[] = [];
  for (const r of svcRaw.list as Any[]) {
    const legacyId = String(ids(r.service_code)['view_service.service_id']);
    const f = svcRaw.detail[legacyId]?.form;
    if (!f) {
      blockers.push(`Dịch vụ ${txt(r.service_code)}: thiếu form chi tiết.`);
      continue;
    }
    const dur = Number(String(f.duration ?? '0').replace(/\D/g, '')) || 0;
    services.push({
      id: lid.service(legacyId),
      legacyId,
      code: clean(f.service_code) ?? txt(r.service_code),
      code2: clean(f.service_backup_code),
      name: clean(f.service_name)!,
      categoryName: opt(f.service_group_id) ?? clean(r.service_group_name),
      price: money(f.price),
      salePrice: money(f.special_price),
      durationMin: dur > 0 ? dur : 60,
      needsDuration: dur > 0 ? 0 : 1,
      status: STATUS(r.status),
      description: clean(f.description),
      deleted: false,
    });
  }
  for (const d of svcRaw.deleted as Any[]) {
    services.push({
      id: lid.service(d.id),
      legacyId: String(d.id),
      code: d.code,
      code2: null,
      name: clean(d.name)!,
      categoryName: d.group ?? null,
      price: Math.round(d.price),
      salePrice: Math.round(d.special_price ?? 0),
      durationMin: d.duration > 0 ? d.duration : 60,
      needsDuration: d.duration > 0 ? 0 : 1,
      status: 'blocked',
      description: 'di trú: dịch vụ đã xoá ở hệ thống cũ, giữ lại vì đơn/thẻ cũ còn trỏ tới',
      deleted: true,
    });
  }
  const tmpDur = services.filter((s) => !s.deleted && s.needsDuration).length;
  notes.push(`Dịch vụ: ${tmpDur}/${services.filter((s) => !s.deleted).length} dịch vụ đang dùng có thời lượng 0 ở hệ thống cũ → nạp tạm 60 phút, needs_duration = 1 (cột CHECK > 0 không cho 0).`);
  notes.push(`Dịch vụ: ${services.filter((s) => s.deleted).length} dịch vụ đã xoá ở hệ thống cũ được nạp với status = blocked (đơn và thẻ cũ còn trỏ tới).`);
  const svcIds = new Set(services.map((s) => s.legacyId));
  const svcByName = new Map<string, MService>();
  for (const s of [...services].sort((a, b) => Number(a.deleted) - Number(b.deleted))) if (!svcByName.has(s.name)) svcByName.set(s.name, s);

  // --- sản phẩm
  const prdRaw = load(dir, 'products.json');
  const products: MProduct[] = [];
  for (const r of prdRaw.list as Any[]) {
    const legacyId = String(ids(r.product_code)['view_product.product_id']);
    const f = prdRaw.detail[legacyId]?.form;
    if (!f) {
      blockers.push(`Sản phẩm ${txt(r.product_code)}: thiếu form chi tiết.`);
      continue;
    }
    const base = unitOf(f.unit);
    const sub = base ? unitOf(f.unit2) : null;
    const ratio = sub ? Number(f.unit_ratio) : NaN;
    products.push({
      id: lid.product(legacyId),
      legacyId,
      code: txt(r.product_code).trim(),
      sku: clean(f.product_sku),
      name: clean(f.product_name)!,
      categoryName: opt(f.product_category_id),
      brandName: opt(f.brand_id),
      price: money(f.retail_price),
      salePrice: money(f.special_price),
      baseUnit: base ?? 'cai',
      subUnit: sub,
      subRatio: sub && ratio > 0 ? ratio : null,
      unitGuessed: !base,
      status: STATUS(r.status),
    });
  }
  const guessed = products.filter((p) => p.unitGuessed);
  notes.push(`Sản phẩm: ${guessed.length}/${products.length} không có đơn vị ở hệ thống cũ → base_unit tạm 'cai' (cột bắt buộc). Cần chủ sửa.`);
  notes.push(`Sản phẩm: giá nhập bị che (****) → cost_price = NULL cho cả ${products.length}; kind = 'ban' cho tất cả (hệ thống cũ không phân loại); nhãn hiệu trống ở cả ${products.filter((p) => !p.brandName).length}.`);
  const prdIds = new Set(products.map((p) => p.legacyId));

  // --- tồn kho
  const stock: MStock[] = (load(dir, 'stock.json').list as Any[]).map((r) => {
    const legacyId = String(ids(r.product_code)['view_product.product_id']);
    const p = products.find((x) => x.legacyId === legacyId);
    if (!p) throw new Error(`Tồn kho: sản phẩm ${txt(r.product_code)} không có trong danh mục.`);
    const m = /^(-?\d+(?:\.\d+)?)/.exec(String(r.last_stock).trim());
    if (!m) throw new Error(`Tồn kho ${p.code}: không đọc được "${r.last_stock}".`);
    return { productId: p.id, code: p.code, qty: Number(m[1]), unit: p.baseUnit };
  });
  const neg = stock.filter((s) => s.qty < 0);
  notes.push(`Kho: chưa từng có phiếu nhập; nạp đúng số tồn cũ (${neg.length} mã âm, tổng ${neg.reduce((a, s) => a + s.qty, 0)}) bằng 1 dòng spa_stock_move ref_kind='migration' mỗi mã. Schema không có cột needs_count → ghi chú trên dòng move; phải đếm kho và lập phiếu kiểm kê.`);

  // --- combo liệu trình
  const comboRaw = load(dir, 'combos.json');
  const packages: MPackage[] = [];
  const scopeOf = (name: string): string | null =>
    /nửa đầu/i.test(name) ? 'nua_dau' : /nguyên đầu/i.test(name) ? 'nguyen_dau' : /(theo|từng) vùng/i.test(name) ? 'theo_vung' : null;
  const comboLines = (f: Any, kind: 'service' | 'product'): { id: string; n: number; price: number }[] => {
    const out: { id: string; n: number; price: number }[] = [];
    const re = kind === 'service' ? /^service_number\[(\d+)\]\[\]$/ : /^product_number\[(\d+)\]\[\]$/;
    for (const [k, v] of Object.entries(f ?? {})) {
      const m = re.exec(k);
      if (!m) continue;
      const price = f[`${kind}_price[${m[1]}][]`];
      out.push({ id: m[1]!, n: Number((v as Any[])[0] ?? 0), price: money((price as Any[])?.[0]) });
    }
    return out;
  };
  for (const r of comboRaw.list as Any[][]) {
    const legacyId = String(firstId(r, 'form_service_card_value.card_id'));
    const f = comboRaw.detail[legacyId]?.form ?? {};
    const name = clean(txt(r[1]))!;
    const face = (ids(r[4]).cval?.[0] as number | undefined) ?? money(txt(r[4]));
    const sale = money(r[5]);
    const svc = comboLines(f, 'service');
    const prd = comboLines(f, 'product');
    for (const s of svc) if (!svcIds.has(s.id)) blockers.push(`Combo ${legacyId}: dịch vụ ${s.id} không có trong danh mục.`);
    for (const p of prd) if (!prdIds.has(p.id)) blockers.push(`Combo ${legacyId}: sản phẩm ${p.id} không có trong danh mục.`);
    packages.push({
      id: lid.pkg(legacyId),
      legacyId,
      code: `GOI-${pad(Number(legacyId), 4)}`,
      name,
      scope: scopeOf(name),
      faceValue: face,
      discount: Math.max(face - sale, 0),
      salePrice: sale,
      unlimited: /unlimited|không giới hạn/i.test(name) ? 1 : 0,
      note: clean(r[7]),
      status: STATUS(r[6]),
      deleted: false,
      services: svc.map((s) => ({ serviceId: lid.service(s.id), sessions: s.n, unitPrice: s.price })),
      products: prd.map((p) => ({ productId: lid.product(p.id), qty: p.n, unitPrice: p.price })),
    });
  }
  for (const d of comboRaw.deleted as Any[]) {
    packages.push({
      id: lid.pkg(d.id),
      legacyId: String(d.id),
      code: `GOI-${pad(Number(d.id), 4)}`,
      name: clean(d.name)!,
      scope: scopeOf(d.name),
      faceValue: Math.round(d.price),
      discount: Math.round(d.discount ?? 0),
      salePrice: Math.round(d.total_price),
      unlimited: /unlimited|không giới hạn/i.test(d.name) ? 1 : 0,
      note: 'di trú: combo đã xoá ở hệ thống cũ, giữ lại vì thẻ cũ còn trỏ tới',
      status: 'blocked',
      deleted: true,
      services: [],
      products: [],
    });
  }
  notes.push(`Combo: ${packages.filter((p) => !p.deleted).length} combo đang có + ${packages.filter((p) => p.deleted).length} combo đã xoá (nạp blocked). Mã GOI-<id cũ> do hệ thống cũ không có mã combo. scope suy từ tên ("nửa đầu"/"nguyên đầu"/"theo vùng"); hạn dùng để trống (form cũ có expire_num nhưng không có đơn vị, danh sách thẻ ghi "Không giới hạn"). Chỉ ${packages.filter((p) => p.services.length).length} combo có danh sách dịch vụ ở hệ thống cũ.`);
  const pkgIds = new Set(packages.map((p) => p.legacyId));

  // --- khách hàng
  const cusRaw = load(dir, 'customers.json');
  const customers: MCustomer[] = [];
  for (const r of cusRaw.list as Any[]) {
    const legacyId = String(ids(r.fullname)['view_member.member_id']);
    const f = cusRaw.detail[legacyId]?.form;
    if (!f) {
      blockers.push(`Khách ${txt(r.fullname)}: thiếu form chi tiết.`);
      continue;
    }
    const phone = normPhone(f.telephone);
    const med = {
      conditions: clean(f.medical_history),
      allergies: clean(f.drug_allergy_history),
      current_need: clean(f.request_current),
      consult_guidance: clean(f.advisory),
      consult_target: clean(f.advise_towards),
      symptoms: clean(f.symptom),
      extra: clean(f.medical_note),
    };
    const valid = phoneValid(phone);
    const bd = birthday(f.birthday);
    const flags: string[] = [];
    if (!valid) flags.push(`SĐT "${phone}" không hợp lệ, giữ nguyên từ hệ thống cũ`);
    if (bd && bd >= '2020-01-01') flags.push(`ngày sinh ${bd} đáng ngờ, giữ nguyên từ hệ thống cũ`);
    customers.push({
      id: lid.customer(legacyId),
      legacyId,
      uid: b64num(f.member_uid),
      code: clean(f.member_code)!,
      code2: clean(f.customer_backup_code),
      fullName: clean(f.fullname)!,
      phone,
      phoneValid: valid,
      email: clean(f.email),
      gender: f.sex === '1' ? 'nam' : f.sex === '2' ? 'nu' : null,
      birthday: bd,
      job: clean(f.job),
      facebook: clean(f.facebook),
      idNumber: clean(f.id_card),
      taxCode: clean(f.tax_code),
      address: clean(f.address),
      province: opt(f.province),
      groupName: opt(f.member_group),
      sourceName: opt(f.member_from),
      referrerCode: clean(f.referral_code),
      bankHolder: clean(f.acc_name),
      bankName: clean(f.bank_name),
      bankAccount: clean(f.account_number),
      note: flags.length ? `di trú — cần kiểm: ${flags.join('; ')}` : null,
      createdAt: vnIso(r.created_date),
      deleted: false,
      medical: Object.values(med).some(Boolean) ? med : null,
    });
    if (flags.length) notes.push(`Khách ${f.member_code}: ${flags.join('; ')} (ghi vào note vì schema không có cột needs_review).`);
  }
  notes.push('Khách hàng: hệ thống cũ không có ghi chú (note_date trống cả 29) và ảnh trước/sau không tải được qua GET → bước 12 không có gì để nạp.');
  // Khách đã xoá ở hệ thống cũ: không có trong danh sách nhưng load_order vẫn trả hồ sơ (deleted = 1).
  const ordRawForCus = load(dir, 'orders.json');
  const known = new Set(customers.map((c) => c.uid));
  for (const oid of Object.keys(ordRawForCus.detail).sort((a, b) => Number(a) - Number(b))) {
    const l = ordRawForCus.detail[oid].load;
    const uid = Number(l.order.uid);
    if (uid <= 0 || known.has(uid)) continue;
    const c = l.customer;
    const other = l.customer_other_info;
    if (!c || String(c.id) !== String(uid) || !other?.member_code) {
      blockers.push(`ĐH-${l.order.order_code}: khách uid ${uid} không có trong danh sách và đơn không kèm hồ sơ.`);
      continue;
    }
    known.add(uid);
    const m = l.customer_medical ?? {};
    const med = {
      conditions: clean(m.medical_history), allergies: clean(m.drug_allergy_history), current_need: clean(m.request_current),
      consult_guidance: clean(m.advisory), consult_target: clean(m.advise_towards), symptoms: clean(m.symptom), extra: clean(m.medical_note),
    };
    const phone = normPhone(c.telephone);
    const bd = /^\d{4}-\d{2}-\d{2}$/.test(String(c.birthday)) && !String(c.birthday).startsWith('0000') ? String(c.birthday) : null;
    const code = `KH-${pad(Number(other.member_code), 5)}`;
    customers.push({
      id: lid.customer(`u${uid}`), legacyId: `uid:${uid}`, uid, code, code2: clean(c.customer_backup_code), fullName: clean(c.fullname)!,
      phone, phoneValid: phoneValid(phone), email: clean(c.email), gender: c.sex === '1' ? 'nam' : c.sex === '2' ? 'nu' : null,
      birthday: bd, job: clean(c.job), facebook: clean(c.facebook), idNumber: clean(c.identify_number), taxCode: clean(c.tax_code),
      address: clean(c.address), province: null, groupName: null, sourceName: null, referrerCode: clean(other.referral_code),
      bankHolder: null, bankName: null, bankAccount: null,
      note: `di trú: khách đã xoá ở hệ thống cũ, giữ lại (đã xoá) vì đơn/thẻ cũ còn trỏ tới${phone ? '' : '; không có SĐT'}`,
      createdAt: vnIsoDash(c.created_date), deleted: true, medical: Object.values(med).some(Boolean) ? med : null,
    });
  }
  const del = customers.filter((c) => c.deleted);
  if (del.length) notes.push(`Khách: ${del.length} khách đã xoá ở hệ thống cũ (${del.map((c) => c.code).join(', ')}) nhưng còn đơn/thẻ trỏ tới → nạp kèm deleted_at (không hiện trong danh sách, không tính vào 29). Hồ sơ lấy từ load_order; tỉnh/nhóm/nguồn không có.`);
  const cusByUid = new Map(customers.map((c) => [c.uid, c]));
  const cusByCode = new Map(customers.map((c) => [c.code, c]));
  const cusByPhone = new Map<string, MCustomer>();
  for (const c of [...customers].sort((a, b) => Number(a.deleted) - Number(b.deleted))) if (c.phone && !cusByPhone.has(c.phone)) cusByPhone.set(c.phone, c);

  // --- đơn hàng + phiếu thu
  const ordRaw = ordRawForCus;
  const listByOrder = new Map<string, Any[]>();
  for (const r of ordRaw.list as Any[][]) listByOrder.set(String(firstId(r, 'add_order.order_id')), r);
  const orders: MOrder[] = [];
  const usages: MUsage[] = [];
  /** card item cũ → số buổi dựng từ đơn */
  const usageCount = new Map<string, number>();
  /** card id cũ → { order, line } dòng bán gói */
  const cardSale = new Map<string, { order: MOrder; line: MLine }>();
  const ordIds = Object.keys(ordRaw.detail).sort((a, b) => Number(a) - Number(b));
  for (const oid of ordIds) {
    const x = ordRaw.detail[oid];
    const o = x.load.order;
    const code = `ĐH-${o.order_code}`;
    const where = `${code} (id ${oid})`;
    const listRow = listByOrder.get(oid);
    if (!listRow) blockers.push(`${where}: không có trong danh sách đơn.`);
    if (o.deleted !== '0') blockers.push(`${where}: đơn đã xoá ở hệ thống cũ — chưa có cách nạp.`);
    if (money(o.tax_money) || money(o.service_charge_money)) blockers.push(`${where}: có VAT/phí dịch vụ — chưa hỗ trợ.`);
    const orderedAt = vnIso(o.ord_date);

    const lines: MLine[] = (x.load.order_detail as Any[]).map((d, i) => {
      const type = String(d.type);
      const prog = String(d.treatment_program);
      const price = money(d.price);
      const qty = Number(d.quantity);
      const sub = money(d.sub_total);
      const base: MLine = {
        id: lid.line(d.id), kind: 'dich_vu', serviceId: null, productId: null, packageId: null, cardItemId: null,
        nameSnapshot: clean(d.item_name) ?? '', unitPrice: price, qty, discount: Math.round(price * qty) - sub, amount: sub,
        note: clean(d.note), sort: i,
      };
      if (type === '1') {
        if (!svcIds.has(String(d.item_id))) blockers.push(`${where}: dịch vụ ${d.item_id} "${d.item_name}" không có trong danh mục.`);
        base.serviceId = lid.service(d.item_id);
        if (prog !== '0') {
          base.kind = 'tru_buoi';
          base.cardItemId = lid.cardItem(prog);
          if (price !== 0 || sub !== 0) blockers.push(`${where}: dòng trừ buổi "${d.item_name}" có tiền ${sub}.`);
          base.unitPrice = 0;
          base.discount = 0;
          base.amount = 0;
          const m = /\((\d+)\//.exec(String(d.note ?? ''));
          if (!m) blockers.push(`${where}: dòng trừ buổi "${d.item_name}" thiếu số buổi trong ghi chú "${d.note}".`);
          usages.push({ id: lid.usage(d.id), cardItemId: lid.cardItem(prog), orderId: lid.order(oid), seq: Number(m?.[1] ?? 0), usedAt: orderedAt, note: `di trú: ${clean(d.note) ?? ''}`.trim() });
          usageCount.set(prog, (usageCount.get(prog) ?? 0) + 1);
        }
      } else if (type === '2') {
        if (!prdIds.has(String(d.item_id))) blockers.push(`${where}: sản phẩm ${d.item_id} "${d.item_name}" không có trong danh mục.`);
        base.kind = 'san_pham';
        base.productId = lid.product(d.item_id);
      } else if (type === '3') {
        if (!pkgIds.has(prog)) blockers.push(`${where}: combo ${prog} của dòng "${d.item_name}" không có trong danh mục.`);
        base.kind = 'goi_lieu_trinh';
        base.packageId = lid.pkg(prog);
      } else {
        blockers.push(`${where}: loại dòng "${type}" chưa biết.`);
      }
      return base;
    });

    // Giảm giá cấp đơn: discount_symbol '1' = %, '0' = số tiền.
    const dMoney = money(o.discount_money);
    const pct = o.discount_symbol === '1' ? Number(o.discount_percent) : 0;
    const payments: MPayment[] = [];
    for (const p of (x.pays ?? []) as Any[]) {
      const amount = money(p.paid);
      if (amount === 0) continue; // phiếu 0đ của đơn trừ buổi: hệ thống cũ không ghi vào sổ quỹ
      if (amount < 0) blockers.push(`${where}: phiếu ${p.code} âm ${amount} — chưa hỗ trợ hoàn tiền.`);
      const pcode = String(p.code).split(' ')[0]!;
      const methodName = clean(p.method);
      const method = methodName ? PAY_METHOD[methodName] : 'khac';
      if (!method) blockers.push(`${where}: phương thức "${methodName}" chưa map.`);
      payments.push({
        id: lid.payment(p.idata),
        legacyId: String(p.idata),
        code: pcode,
        orderId: lid.order(oid),
        method: method ?? 'khac',
        amount,
        paidAt: vnIso(p.time),
        note: methodName ? null : UNKNOWN_METHOD_NOTE,
      });
    }

    const t = spaComputeTotals({
      lines: lines.map((l) => ({ kind: l.kind, unit_price: l.unitPrice, qty: l.qty, discount: l.discount })),
      discount_amount: pct ? 0 : dMoney,
      discount_percent: pct,
      service_charge_percent: 0,
      vat_percent: 0,
      payments: payments.map((p) => ({ amount: p.amount })),
    });
    if (t.subtotal !== money(o.sub_total_money)) blockers.push(`${where}: đơn giá tính lại ${t.subtotal} ≠ hệ thống cũ ${money(o.sub_total_money)}.`);
    if (t.discount !== dMoney) blockers.push(`${where}: giảm giá tính lại ${t.discount} ≠ hệ thống cũ ${dMoney}.`);
    if (t.total !== money(o.total_money)) blockers.push(`${where}: tổng tiền tính lại ${t.total} ≠ hệ thống cũ ${money(o.total_money)}.`);
    const legacyStatus = LEGACY_ORDER_STATUS[String(o.status)];
    if (!legacyStatus) blockers.push(`${where}: trạng thái cũ "${o.status}" chưa map.`);
    const status = spaDeriveStatus(t.total, t.paid);
    if (legacyStatus && status !== legacyStatus) blockers.push(`${where}: trạng thái suy ra ${status} ≠ hệ thống cũ ${legacyStatus}.`);
    // Đối chiếu với cột Tổng tiền / Thanh toán / Công nợ của danh sách đơn.
    // Cột 8 "Tổng tiền / Thanh toán / Công nợ": 1 số khi đã trả đủ hoặc chưa trả gì, 3 số khi ghi nợ.
    const cval: number[] | undefined = listRow ? ids(listRow[8]).cval : undefined;
    if (!cval) blockers.push(`${where}: danh sách cũ thiếu cột tổng tiền.`);
    else if (cval.length >= 3) {
      if (cval[0] !== t.total || cval[1] !== t.paid || cval[2] !== t.debt)
        blockers.push(`${where}: danh sách cũ ghi ${cval.join('/')}, tính lại ${t.total}/${t.paid}/${t.debt}.`);
    } else if (cval[0] !== t.total) blockers.push(`${where}: danh sách cũ ghi tổng ${cval[0]}, tính lại ${t.total}.`);

    const uid = Number(o.uid);
    const cus = cusByUid.get(uid);
    if (!cus && uid > 0) blockers.push(`${where}: khách uid ${uid} không có trong danh sách khách.`);
    const createdByName = listRow ? clean(txt(listRow[9]).split(' | ')[0]) ?? '' : '';
    const order: MOrder = {
      id: lid.order(oid),
      legacyId: oid,
      code,
      customerId: cus?.id ?? null,
      walkinName: cus ? null : clean(x.load.customer?.fullname) ?? clean(x.load.guest?.fullname) ?? 'Khách lẻ',
      walkinPhone: cus ? null : clean(x.load.customer?.telephone),
      kind: t.kind,
      subtotal: t.subtotal,
      discount: t.discount,
      total: t.total,
      paid: t.paid,
      debt: t.debt,
      discountAmount: pct ? 0 : dMoney,
      discountPercent: pct,
      status,
      note: clean(o.note),
      createdByName,
      orderedAt,
      createdAt: vnIsoDash(o.created_date),
      lines,
      payments,
    };
    orders.push(order);
    for (const [i, d] of (x.load.order_detail as Any[]).entries())
      if (String(d.type) === '3') cardSale.set(String(d.item_id), { order, line: lines[i]! });
  }
  const khac = orders.flatMap((o) => o.payments).filter((p) => p.method === 'khac');
  notes.push(`Thanh toán: ${khac.length} phiếu "Phương thức khác" (${khac.reduce((a, p) => a + p.amount, 0)}đ) nạp method = 'khac', note = '${UNKNOWN_METHOD_NOTE}'. Bỏ qua các phiếu 0đ của đơn trừ buổi (không có trong sổ quỹ cũ).`);
  notes.push('Hoa hồng (bước 10): không nạp — tài liệu yêu cầu tính lại từ cấu hình, mà chưa có quy tắc hoa hồng nào.');
  notes.push('Giờ: hệ thống cũ lưu giờ Việt Nam → ghi ordered_at/paid_at/entry_at dạng ISO kèm +07:00 để ngày trong báo cáo khớp hệ thống cũ.');

  // --- sổ quỹ: đối chiếu từng phiếu thu với phiếu thanh toán của đơn
  const payByCode = new Map(orders.flatMap((o) => o.payments).map((p) => [p.code, p]));
  const cash: MCash[] = [];
  const cashRaw = load(dir, 'cash.json');
  for (const r of cashRaw.list as Any[][]) {
    const head = parts(r[0]);
    const pcode = head[0]!;
    if (!/^#\d+$/.test(pcode)) continue; // dòng tổng / form lọc
    const kindTxt = txt(r[1]);
    const catTxt = txt(r[5]);
    const amount = money(r[3]);
    const p = payByCode.get(pcode);
    if (kindTxt !== 'Phiếu thu' || catTxt !== 'Bán hàng') {
      blockers.push(`Sổ quỹ ${pcode}: loại "${kindTxt} / ${catTxt}" chưa hỗ trợ (chỉ có phiếu thu bán hàng).`);
      continue;
    }
    if (!p) {
      blockers.push(`Sổ quỹ ${pcode}: không khớp phiếu thanh toán nào của đơn.`);
      continue;
    }
    const at = vnIso(head[2]!);
    if (p.amount !== amount || p.paidAt !== at) blockers.push(`Sổ quỹ ${pcode}: ${amount} lúc ${at} ≠ phiếu đơn ${p.amount} lúc ${p.paidAt}.`);
    const [pn, pp] = txt(r[2]).split(' | ');
    cash.push({
      id: lid.cash(p.legacyId),
      code: `PT-${pad(Number(pcode.slice(1)), 6)}`,
      paymentId: p.id,
      amount,
      method: p.method,
      partnerName: clean(pn),
      partnerPhone: clean(pp),
      reason: clean(r[6]) ?? 'Bán hàng',
      createdByName: clean(r[7]) ?? '',
      entryAt: at,
    });
  }
  const paysAll = orders.flatMap((o) => o.payments);
  for (const p of paysAll) if (!cash.find((c) => c.paymentId === p.id)) blockers.push(`Phiếu ${p.code}: có ở đơn nhưng không có trong sổ quỹ cũ.`);
  notes.push(`Sổ quỹ: ${cash.length} phiếu thu bán hàng, mã PT-<số phiếu cũ>; hệ thống cũ không có phiếu chi nào.`);

  // --- thẻ liệu trình
  const cardRaw = load(dir, 'cards.json');
  const cards: MCard[] = [];
  const rows = cardRaw.list as Any[][];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const legacyId = ids(r[0])['edit_card.card_id'];
    if (legacyId === undefined || typeof r[0] !== 'object') continue;
    const cid = String(legacyId);
    const [code, created] = parts(r[0]);
    const cusCode = parts(r[1])[2]!;
    const cus = cusByCode.get(cusCode);
    const where = `${code} (id ${cid})`;
    if (!cus) blockers.push(`${where}: khách ${cusCode} không có.`);
    const sale = cardSale.get(cid);
    if (!sale) blockers.push(`${where}: không tìm thấy dòng bán thẻ trong đơn.`);
    const srcOrder = String(firstId(r, 'add_order.order_id') ?? '');
    if (sale && sale.order.legacyId !== srcOrder) blockers.push(`${where}: đơn gốc ${srcOrder} ≠ đơn có dòng bán thẻ ${sale.order.legacyId}.`);
    const statusTxt = txt(r[4]);
    if (statusTxt !== 'Active') blockers.push(`${where}: trạng thái "${statusTxt}" chưa map.`);
    const exp = txt(r[10]);
    const f = cardRaw.detail[cid]?.form;
    if (!f) blockers.push(`${where}: thiếu form chi tiết.`);
    // Hàng con ngay sau: "DV-<id dịch vụ cũ>" … ; "SP-…" là quà tặng của gói, không phải buổi.
    const svcRows: Any[][] = [];
    for (let j = i + 1; j < rows.length && typeof rows[j]![0] === 'string'; j++) if (/^DV-\d+$/.test(rows[j]![0])) svcRows.push(rows[j]!);
    const itemIds: string[] = f?.['service_card_id[]'] ?? [];
    const usedArr: string[] = f?.['service_card_used[]'] ?? [];
    const totalArr: string[] = f?.['service_card_total[]'] ?? [];
    if (itemIds.length !== svcRows.length) blockers.push(`${where}: form có ${itemIds.length} dịch vụ, danh sách có ${svcRows.length}.`);
    const items: MCardItem[] = itemIds.map((itemId, k) => {
      const svcLegacy = String(svcRows[k]?.[0] ?? '').replace('DV-', '');
      if (!svcIds.has(svcLegacy)) blockers.push(`${where}: dịch vụ ${svcLegacy} của thẻ không có trong danh mục.`);
      const totalTxt = String(totalArr[k] ?? '');
      const total = /^\d+$/.test(totalTxt) ? Number(totalTxt) : 0; // "Không giới hạn" → 0 (unlimited)
      const legacyUsed = Number(usedArr[k] ?? 0);
      const built = usageCount.get(itemId) ?? 0;
      if (built !== legacyUsed) {
        const msg = `${where}, dịch vụ ${svcRows[k]?.[1] ?? svcLegacy} (item ${itemId}): bộ đếm cũ ${legacyUsed} buổi nhưng đơn hàng có ${built} dòng trừ buổi.`;
        if (accept.has(code!)) notes.push(`${msg} ĐÃ CHẤP NHẬN theo --accept-usage: used = ${built} theo đơn.`);
        else blockers.push(`${msg} Dừng (dùng --accept-usage=${code} nếu chủ đồng ý lấy theo đơn).`);
      }
      return { id: lid.cardItem(itemId), legacyId: itemId, serviceId: lid.service(svcLegacy), total, used: built, legacyUsed };
    });
    for (const it of items) if (it.total > 0 && it.used > it.total) blockers.push(`${where}: item ${it.legacyId} dùng ${it.used} > tổng ${it.total}.`);
    const value = sale?.line.amount ?? 0;
    const allDone = items.length > 0 && items.every((it) => it.total > 0 && it.used >= it.total);
    cards.push({
      id: lid.card(cid),
      legacyId: cid,
      code: code!,
      customerId: cus?.id ?? '',
      packageId: sale?.line.packageId ?? '',
      orderId: sale?.order.id ?? '',
      value,
      // Cùng quy ước với card/repo.ts: thẻ chỉ coi là đã thu khi đơn phát hành đã thanh toán đủ.
      paid: sale?.order.status === 'da_thanh_toan' ? value : 0,
      expiresAt: /^\d{2}\/\d{2}\/\d{4}$/.test(exp) ? vnIso(exp).slice(0, 10) : null,
      status: allDone ? 'done' : 'active',
      createdAt: sale ? sale.order.orderedAt : vnIso(created!),
      items,
    });
  }
  for (const [itemId] of usageCount) if (!cards.some((c) => c.items.some((it) => it.legacyId === itemId))) blockers.push(`Dòng trừ buổi trỏ tới item thẻ ${itemId} không thuộc thẻ nào.`);
  notes.push('Thẻ liệu trình: status = done khi mọi dịch vụ đã dùng hết (hệ thống cũ để Active cả 19); giá trị thẻ = tiền dòng bán thẻ; hạn dùng "Không giới hạn" → NULL; KTV từng buổi không có trong dữ liệu cũ → staff_id NULL.');

  // --- lịch hẹn
  const apptRows = load(dir, 'appointments.json').list as Any[][];
  const appointments: MAppointment[] = apptRows.map((r) => {
    const legacyId = String(firstId(r, 'remove_appointment.apt_id'));
    const [name, phoneRaw] = txt(r[2]).split(' | ');
    const phone = normPhone(phoneRaw);
    const cus = cusByPhone.get(phone);
    const kinds = txt(r[3]).split(' | ').slice(1).map((k) => k.trim()).filter(Boolean);
    const extra: string[] = ['end_at không có ở hệ thống cũ, tạm = giờ hẹn + 60 phút'];
    let kind = 'mac_dinh';
    if (kinds.length === 1 && APPT_KIND[kinds[0]!]) kind = APPT_KIND[kinds[0]!]!;
    else if (kinds.length) extra.push(`loại lịch cũ: ${kinds.join(', ')}`);
    const serviceIds: string[] = [];
    for (const sname of txt(r[4]).split(' | ').map((s) => s.trim()).filter(Boolean)) {
      const s = svcByName.get(sname);
      if (s) serviceIds.push(s.id);
      else extra.push(`dịch vụ "${sname}" không khớp danh mục`);
    }
    const staffIds: string[] = [];
    for (const n of txt(r[5]).split(' | ').map((s) => s.trim()).filter(Boolean)) {
      const s = staffByName.get(n);
      if (s) staffIds.push(s.id);
      else extra.push(`NV thực hiện "${n}" không có trong danh sách nhân viên`);
    }
    const status = APPT_STATUS[txt(r[9]).trim()];
    if (!status) blockers.push(`Lịch hẹn ${txt(r[1])}: trạng thái "${txt(r[9])}" chưa map.`);
    if (txt(r[8]).trim()) extra.push(`nền tảng cũ: ${txt(r[8]).trim()}`);
    const startAt = vnIso(txt(r[0]));
    return {
      id: lid.appt(legacyId),
      legacyId,
      code: txt(r[1]).trim(),
      customerId: cus?.id ?? null,
      walkinName: cus ? null : clean(name),
      walkinPhone: cus ? null : phone || null,
      kind,
      startAt,
      endAt: addMinutes(startAt, 60),
      status: status ?? 'chua_xac_nhan',
      serviceIds: [...new Set(serviceIds)],
      staffIds: [...new Set(staffIds)],
      createdByName: clean(txt(r[6])) ?? '',
      createdAt: vnIso(txt(r[7])),
      note: `di trú — ${extra.join('; ')}`,
    };
  });
  const walk = appointments.filter((a) => !a.customerId).length;
  const multi = appointments.filter((a) => a.note?.includes('loại lịch cũ')).length;
  notes.push(`Lịch hẹn: end_at = giờ hẹn + 60 phút (cũ không có); ${multi} lịch có nhiều loại → kind = mac_dinh, ghi loại cũ vào note; ${walk} lịch không khớp SĐT khách nào → nạp như khách lẻ; NV thực hiện không có trong danh sách (vd "Vi Vu") ghi vào note.`);

  // --- thẻ trả trước
  const pre = load(dir, 'prepaid.json');
  const prepaid = { values: (pre.values as Any[]).length, cards: (pre.cards as Any[]).length };

  // Người lập đơn / phiếu phải là nhân viên đã biết (hoặc admin = chủ máy).
  const knownNames = new Set([...staffByName.keys(), ...adminNames]);
  for (const o of orders) if (!knownNames.has(o.createdByName)) blockers.push(`${o.code}: người tạo "${o.createdByName}" không có trong nhân viên/admin.`);

  return { staff, services, products, packages, customers, orders, cards, usages, cash, appointments, stock, prepaid, notes, blockers };
}
