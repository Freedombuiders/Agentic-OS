// Lenxy SMP — lát cắt Đội ngũ & phân quyền. Hợp đồng chung giữa apps/server và apps/web.
// Bảng: spa_staff, spa_role, spa_permission, spa_role_permission, spa_staff_role, spa_staff_note
// (migrations/060_spa_core.sql + 067_spa_team.sql).
// Quy ước: mọi export mang tiền tố Spa. Tiền là số nguyên VND, thời gian là TEXT ISO 8601.
import { z } from 'zod';
import { SpaGender, SpaPhone } from './customer.js';

const nullableText = z.string().nullable().optional();

/** Kiểm email ở mức đủ dùng cho form nhân viên; không cố bắt mọi trường hợp của RFC. */
export const SPA_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Loại nhóm quyền, đúng CHECK của cột spa_role.kind. `khach_hang` chỉ để phân hạng khách, không đăng nhập được. */
export const SpaRoleKind = z.enum(['quan_tri', 'nhan_vien', 'khach_hang']);
export type SpaRoleKind = z.infer<typeof SpaRoleKind>;

/** Trạng thái tài khoản nhân viên, đúng CHECK của cột spa_staff.status. */
export const SpaStaffStatus = z.enum(['active', 'blocked']);
export type SpaStaffStatus = z.infer<typeof SpaStaffStatus>;

// ---------- nhân viên ----------

/** Một hàng spa_staff, trả nguyên snake_case như trong DB. */
export const SpaStaffSchema = z.object({
  id: z.string(),
  code: z.string(),
  /** Tài khoản đăng nhập AIOS gắn với người này, dạng `passcode:<id>`; null = chưa cấp. */
  user_id: nullableText,
  full_name: z.string(),
  nickname: nullableText,
  phone: z.string(),
  email: z.string(),
  birthday: nullableText,
  gender: SpaGender.nullable().optional(),
  id_number: nullableText,
  id_issued_at: nullableText,
  id_issued_by: nullableText,
  address: nullableText,
  province: nullableText,
  branch_id: nullableText,
  hourly_rate: z.number().int().nullable().optional(),
  shift_rate: z.number().int().nullable().optional(),
  can_login: z.number().int(),
  bookable: z.number().int(),
  status: SpaStaffStatus,
  joined_at: z.string(),
  legacy_id: nullableText,
  created_at: z.string(),
  /** Nhóm quyền đang gán (đọc từ spa_staff_role). */
  roles: z.array(z.object({ id: z.string(), name: z.string(), kind: SpaRoleKind })).optional(),
  branch_name: nullableText,
  /** Người này đã có mã đăng nhập chưa — web hiện ở ô trạng thái, không bao giờ trả mã. */
  has_login: z.boolean().optional(),
  /** Email Google đã liên kết (spa_staff_login); null = chưa đăng nhập Google lần nào. */
  google_email: z.string().nullable().optional(),
});
export type SpaStaff = z.infer<typeof SpaStaffSchema>;

/** Một ghi chú trong hồ sơ nhân viên (spa_staff_note). */
export const SpaStaffNoteSchema = z.object({
  id: z.string(),
  staff_id: z.string(),
  body: z.string(),
  created_by: nullableText,
  created_at: z.string(),
});
export type SpaStaffNote = z.infer<typeof SpaStaffNoteSchema>;

/** Hồ sơ đầy đủ của `GET /staff/:id`. */
export const SpaStaffDetailSchema = SpaStaffSchema.extend({
  notes: z.array(SpaStaffNoteSchema),
});
export type SpaStaffDetail = z.infer<typeof SpaStaffDetailSchema>;

const intOpt = z
  .union([z.number(), z.string()])
  .optional()
  .transform((v) => {
    if (v === undefined || v === '' || v === null) return undefined;
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? n : undefined;
  });

const boolOpt = z
  .union([z.boolean(), z.number(), z.string()])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === true || v === 1 || v === '1' || v === 'true'));

/** Mật khẩu đăng nhập: dùng chung giới hạn với mã đăng nhập AIOS (auth/passcode.ts). */
export const SPA_PASSWORD_MIN = 6;
export const SPA_PASSWORD_MAX = 64;

/**
 * Form đăng ký nhân viên — đủ 21 trường của hồ sơ.
 * Bắt buộc: họ tên, SĐT, email, chức vụ (role_ids), mật khẩu. Phần còn lại bổ sung sau.
 */
export const SpaStaffInputSchema = z.object({
  /** 1 */ full_name: z.string().trim().min(1, 'Chưa nhập họ tên nhân viên.'),
  /** 2 */ nickname: z.string().trim().optional(),
  /** 3 */ phone: SpaPhone,
  /** 4 */ email: z.string().trim().regex(SPA_EMAIL_RE, 'Email không hợp lệ.'),
  /** 5 */ birthday: z.string().trim().optional(),
  /** 6 */ gender: SpaGender.optional(),
  /** 7 */ id_number: z.string().trim().optional(),
  /** 8 */ id_issued_at: z.string().trim().optional(),
  /** 9 */ id_issued_by: z.string().trim().optional(),
  /** 10 */ address: z.string().trim().optional(),
  /** 11 */ province: z.string().trim().optional(),
  /** 12 */ branch_id: z.string().trim().optional(),
  /** 13 */ hourly_rate: intOpt,
  /** 14 */ shift_rate: intOpt,
  /** 15 */ can_login: boolOpt,
  /** 16 */ bookable: boolOpt,
  /** 17 */ status: SpaStaffStatus.optional(),
  /** 18 */ joined_at: z.string().trim().optional(),
  /** 19 — chức vụ: ít nhất một nhóm quyền. */
  role_ids: z.array(z.string().trim().min(1)).min(1, 'Chưa chọn chức vụ cho nhân viên.'),
  /** 20 — mật khẩu đăng nhập; server chỉ lưu HMAC, không bao giờ trả về. */
  password: z.string().min(SPA_PASSWORD_MIN, `Mật khẩu phải có ít nhất ${SPA_PASSWORD_MIN} ký tự.`).max(SPA_PASSWORD_MAX),
  /** 21 — ghi chú hồ sơ, lưu thành một dòng spa_staff_note. */
  note: z.string().trim().optional(),
});
export type SpaStaffInput = z.input<typeof SpaStaffInputSchema>;
export type SpaStaffInputParsed = z.output<typeof SpaStaffInputSchema>;

/** PATCH /staff/:id — mọi trường tuỳ chọn; bỏ trống `password` thì giữ nguyên mật khẩu cũ. */
export const SpaStaffPatchSchema = SpaStaffInputSchema.partial();
export type SpaStaffPatch = z.input<typeof SpaStaffPatchSchema>;

const intFromQuery = (def: number, min: number, max: number) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= min ? Math.min(Math.floor(n), max) : def;
    });

/** Bộ lọc `GET /staff`. */
export const SpaStaffListQuerySchema = z.object({
  q: z.string().trim().optional(),
  role_id: z.string().trim().optional(),
  branch_id: z.string().trim().optional(),
  status: SpaStaffStatus.optional(),
  /** '1' = chỉ người đăng nhập được. */
  can_login: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => (v === true || v === '1' || v === 'true' ? true : v === false || v === '0' || v === 'false' ? false : undefined)),
  page: intFromQuery(1, 1, 100000),
  size: intFromQuery(20, 1, 200),
});
export type SpaStaffListQuery = z.input<typeof SpaStaffListQuerySchema>;

// ---------- hoa hồng của nhân viên ----------

/** Bộ lọc `GET /staff/:id/commissions?from=&to=`. */
export const SpaStaffCommissionQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  /** 'all' (mặc định) | 'paid' (đã chốt trả) | 'unpaid' (chưa trả). */
  state: z.enum(['all', 'paid', 'unpaid']).optional(),
  page: intFromQuery(1, 1, 100000),
  size: intFromQuery(50, 1, 500),
});
export type SpaStaffCommissionQuery = z.input<typeof SpaStaffCommissionQuerySchema>;
export type SpaStaffCommissionQueryParsed = z.output<typeof SpaStaffCommissionQuerySchema>;

export const SpaStaffCommissionRowSchema = z.object({
  id: z.string(),
  order_id: z.string(),
  order_code: nullableText,
  line_id: nullableText,
  line_name: nullableText,
  customer_name: nullableText,
  role: z.string(),
  basis: z.string(),
  rate: z.number(),
  revenue: z.number().int(),
  amount: z.number().int(),
  paid_at: nullableText,
  ordered_at: nullableText,
});
export type SpaStaffCommissionRow = z.infer<typeof SpaStaffCommissionRowSchema>;

export interface SpaStaffCommissionResult {
  staff: { id: string; code: string; full_name: string };
  period: { from: string | null; to: string | null };
  total: { count: number; revenue: number; amount: number; paid: number; unpaid: number };
  items: SpaStaffCommissionRow[];
  page: number;
  size: number;
  /** true khi bảng hoa hồng chưa được lát cắt Bán hàng tạo — số trả về là 0, không phải thật. */
  partial: boolean;
}

/** `POST /staff/:id/commissions/pay` — chốt trả hoa hồng (quyền nhạy cảm `staff.salary.pay`). */
export const SpaCommissionPayInputSchema = z.object({
  commission_ids: z.array(z.string().trim().min(1)).min(1, 'Chưa chọn dòng hoa hồng nào.'),
  paid_at: z.string().trim().optional(),
  note: z.string().trim().optional(),
});
export type SpaCommissionPayInput = z.infer<typeof SpaCommissionPayInputSchema>;

// ---------- nhóm quyền ----------

export const SpaRoleSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: SpaRoleKind,
  status: z.string(),
  sort: z.number().int(),
  /** Số quyền đang cấp cho nhóm. */
  perm_count: z.number().int().optional(),
  /** Số nhân viên đang thuộc nhóm — dùng cho câu "đổi quyền ảnh hưởng bao nhiêu người". */
  staff_count: z.number().int().optional(),
});
export type SpaRole = z.infer<typeof SpaRoleSchema>;

export const SpaRoleInputSchema = z.object({
  name: z.string().trim().min(1, 'Chưa nhập tên nhóm quyền.'),
  kind: SpaRoleKind,
  status: z.enum(['active', 'blocked']).optional(),
  sort: z.union([z.number(), z.string()]).optional().transform((v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.floor(n) : undefined;
  }),
});
export type SpaRoleInput = z.input<typeof SpaRoleInputSchema>;
export const SpaRolePatchSchema = SpaRoleInputSchema.partial();
export type SpaRolePatch = z.input<typeof SpaRolePatchSchema>;

// ---------- quyền ----------

export const SpaPermissionSchema = z.object({
  key: z.string(),
  group_key: z.string(),
  label: z.string(),
  /** 1 = quyền nhạy cảm: mỗi lần dùng đều ghi spa_audit_log, kể cả khi chỉ đọc. */
  sensitive: z.number().int(),
  sort: z.number().int(),
});
export type SpaPermission = z.infer<typeof SpaPermissionSchema>;

/** Một nhóm quyền trong cây `GET /permissions`. */
export const SpaPermGroupSchema = z.object({
  key: z.string(),
  label: z.string(),
  /** Mô tả ngắn để người duyệt quyền hiểu nhóm này đụng tới cái gì. */
  hint: z.string(),
  items: z.array(SpaPermissionSchema),
  sensitive_count: z.number().int(),
});
export type SpaPermGroup = z.infer<typeof SpaPermGroupSchema>;

/** Toàn bộ cây quyền + ma trận đang áp dụng, trả trong `GET /permissions`. */
export interface SpaPermissionTree {
  groups: SpaPermGroup[];
  total: number;
  sensitive: SpaPermission[];
  roles: SpaRole[];
  /** role_id → danh sách khoá quyền đang bật. */
  matrix: Record<string, string[]>;
}

/** `GET /roles/:id/permissions` và thân của `PUT /roles/:id/permissions`. */
export const SpaRolePermissionsSchema = z.object({
  role_id: z.string(),
  keys: z.array(z.string()),
});
export type SpaRolePermissions = z.infer<typeof SpaRolePermissionsSchema>;

export const SpaRolePermissionsInputSchema = z.object({
  keys: z.array(z.string().trim().min(1)),
});
export type SpaRolePermissionsInput = z.infer<typeof SpaRolePermissionsInputSchema>;

/** Kết quả `PUT /roles/:id/permissions`: nói rõ thêm/bớt gì và ảnh hưởng mấy người. */
export interface SpaRolePermissionsResult {
  role: SpaRole;
  keys: string[];
  added: string[];
  removed: string[];
  /** Số nhân viên đang thuộc nhóm — phải đăng nhập lại để nạp quyền mới. */
  affected_staff: number;
}

// ---------- mức quyền luỹ tiến (gom hơn 400 checkbox thành vài lựa chọn) ----------

export interface SpaPermLevel {
  id: string;
  label: string;
  /** Nói rõ mức này mở thêm những gì, để người duyệt không phải đọc từng khoá. */
  hint: string;
  /** Khoá quyền của riêng mức này; mức sau luôn gồm cả mức trước. */
  keys: string[];
}

/**
 * Mức luỹ tiến cho các nhóm quyền lớn. Mức cuối của mỗi nhóm do web tự điền
 * bằng *toàn bộ* khoá còn lại của nhóm, nên số cộng dồn luôn khớp tổng số quyền trong nhóm.
 */
export const SPA_PERM_LEVELS: Record<string, SpaPermLevel[]> = {
  order: [
    { id: 'xem', label: 'Chỉ xem', hint: 'Xem đơn, in hoá đơn, xem hoa hồng của đơn.', keys: ['order.list', 'order.view', 'order.print', 'order.commission.view'] },
    { id: 'co_ban', label: 'Bán hàng cơ bản', hint: 'Thêm mức trên: lên đơn, sửa đơn, thu tiền, giảm giá.', keys: ['order.create', 'order.edit', 'order.pay', 'order.discount'] },
    { id: 'day_du', label: 'Bán hàng đầy đủ', hint: 'Thêm mức trên: sửa phương thức thanh toán, xem và sửa hoa hồng.', keys: ['order.payment.edit_method', 'order.commission.net.view', 'order.commission.edit'] },
    { id: 'toan_quyen', label: 'Toàn quyền', hint: 'Thêm mọi quyền nhạy cảm còn lại: huỷ đơn, hoàn tiền, xoá phiếu thu, sửa giờ, sửa hoa hồng đơn đã thanh toán.', keys: [] },
  ],
  customer: [
    { id: 'xem', label: 'Chỉ xem', hint: 'Xem danh sách và hồ sơ khách.', keys: ['customer.list', 'customer.view'] },
    { id: 'le_tan', label: 'Lễ tân', hint: 'Thêm mức trên: thêm, sửa khách, xem số điện thoại.', keys: ['customer.create', 'customer.edit', 'customer.phone.view'] },
    { id: 'tu_van', label: 'Tư vấn', hint: 'Thêm mức trên: xem chi tiêu, xem và sửa hồ sơ y tế.', keys: ['customer.spend.view', 'customer.medical.view', 'customer.medical.edit'] },
    { id: 'toan_quyen', label: 'Toàn quyền', hint: 'Thêm quyền nhạy cảm còn lại: gộp hồ sơ, xoá khách.', keys: [] },
  ],
  card: [
    { id: 'xem', label: 'Chỉ xem', hint: 'Xem thẻ liệu trình và combo đem bán.', keys: ['card.list', 'card.view', 'package.list'] },
    { id: 'van_hanh', label: 'Vận hành buổi', hint: 'Thêm mức trên: phát hành thẻ, trừ buổi cho khách.', keys: ['card.issue', 'card.session.use'] },
    { id: 'quan_ly_goi', label: 'Quản lý gói', hint: 'Thêm mức trên: thêm, sửa combo liệu trình.', keys: ['package.create', 'package.edit'] },
    { id: 'toan_quyen', label: 'Toàn quyền', hint: 'Thêm quyền nhạy cảm còn lại: huỷ buổi, sửa số buổi, gia hạn, thu hồi thẻ, xoá combo.', keys: [] },
  ],
  report: [
    { id: 'van_hanh', label: 'Báo cáo vận hành', hint: 'Công nợ, dịch vụ, sản phẩm, khách hàng, thẻ liệu trình.', keys: ['report.debt', 'report.service', 'report.product', 'report.customer', 'report.card'] },
    { id: 'tien', label: 'Thêm báo cáo tiền', hint: 'Thêm mức trên: doanh thu theo kỳ, doanh thu theo năm, hoa hồng.', keys: ['report.revenue', 'report.revenue.year', 'report.commission'] },
    { id: 'toan_quyen', label: 'Toàn quyền', hint: 'Thêm toàn bộ quyền xuất Excel.', keys: [] },
  ],
};

/** Thân lỗi chung của module: { error: { code, message, field? } }. */
export interface SpaTeamErrorBody {
  error: { code: string; message: string; field?: string };
}
