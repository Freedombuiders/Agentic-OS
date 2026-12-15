// CRM thông thường (SQLite, bảng crm_* trong migrations/016_crm.sql). API: /api/crm/*.
// Đây là hợp đồng chung giữa server và web — đổi gì ở đây thì đổi cả hai bên.
import type { CarePancakeMeta, CareThreadTag } from './care.js';

// ---------- danh mục cố định ----------

export const CRM_LIFECYCLES = ['lead', 'tiem-nang', 'khach-hang', 'khach-cu', 'ngung'] as const;
export type CrmLifecycle = (typeof CRM_LIFECYCLES)[number];
export const CRM_LIFECYCLE_LABEL: Record<CrmLifecycle, string> = {
  lead: 'Lead',
  'tiem-nang': 'Tiềm năng',
  'khach-hang': 'Khách hàng',
  'khach-cu': 'Khách cũ',
  ngung: 'Ngừng theo',
};

export const CRM_ACTIVITY_TYPES = ['ghi-chu', 'goi-dien', 'tin-nhan', 'email', 'gap-mat', 'he-thong'] as const;
export type CrmActivityType = (typeof CRM_ACTIVITY_TYPES)[number];
export const CRM_ACTIVITY_LABEL: Record<CrmActivityType, string> = {
  'ghi-chu': 'Ghi chú',
  'goi-dien': 'Gọi điện',
  'tin-nhan': 'Tin nhắn',
  email: 'Email',
  'gap-mat': 'Gặp mặt',
  'he-thong': 'Hệ thống',
};

export const CRM_CONTRACT_STATUSES = ['nhap', 'da-ky', 'dang-thuc-hien', 'hoan-thanh', 'huy'] as const;
export type CrmContractStatus = (typeof CRM_CONTRACT_STATUSES)[number];
export const CRM_CONTRACT_STATUS_LABEL: Record<CrmContractStatus, string> = {
  nhap: 'Nháp',
  'da-ky': 'Đã ký',
  'dang-thuc-hien': 'Đang thực hiện',
  'hoan-thanh': 'Hoàn thành',
  huy: 'Huỷ',
};

// ---------- cài đặt (sửa được) ----------

export interface CrmStage {
  id: string;
  label: string;
  /** open = đang theo; won = thắng (chốt); lost = thua. */
  kind: 'open' | 'won' | 'lost';
  /** Xác suất chốt % để tính giá trị dự báo. */
  probability: number;
}

export interface CrmCustomField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string[];
  /** Áp cho khách (contact) hay công ty. */
  entity: 'contact' | 'company';
}

export interface CrmSettings {
  stages: CrmStage[];
  sources: string[];
  tags: string[];
  /** Người phụ trách gợi ý (tên). */
  owners: string[];
  /** Tên người đang dùng app (ghi vào "by" của hoạt động). */
  userName: string;
  customFields: CrmCustomField[];
}

export const CRM_SETTINGS_DEFAULT: CrmSettings = {
  stages: [
    { id: 'moi', label: 'Mới', kind: 'open', probability: 10 },
    { id: 'da-lien-he', label: 'Đã liên hệ', kind: 'open', probability: 20 },
    { id: 'tu-van', label: 'Tư vấn / Demo', kind: 'open', probability: 40 },
    { id: 'bao-gia', label: 'Đã gửi báo giá', kind: 'open', probability: 60 },
    { id: 'dam-phan', label: 'Thương lượng', kind: 'open', probability: 80 },
    { id: 'thang', label: 'Thắng', kind: 'won', probability: 100 },
    { id: 'thua', label: 'Thua', kind: 'lost', probability: 0 },
  ],
  sources: ['Facebook', 'Zalo', 'TikTok', 'Pancake', 'Website', 'Giới thiệu', 'Sự kiện', 'Quảng cáo', 'Tự tìm', 'Khác'],
  tags: [],
  owners: [],
  userName: '',
  customFields: [],
};

// ---------- bản ghi (camelCase ở API; snake_case ở DB) ----------

export interface CrmCompany {
  id: number;
  name: string;
  taxCode: string;
  industry: string;
  size: string;
  website: string;
  phone: string;
  email: string;
  address: string;
  owner: string;
  tags: string[];
  notes: string;
  custom: Record<string, string>;
  externalId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** Có ở danh sách: số khách thuộc công ty. */
  contactCount?: number;
}

export interface CrmContact {
  id: number;
  name: string;
  phone: string;
  email: string;
  zalo: string;
  companyId: number | null;
  position: string;
  lifecycle: CrmLifecycle;
  source: string;
  owner: string;
  tags: string[];
  address: string;
  /** YYYY-MM-DD hoặc chỉ năm YYYY. */
  birthday: string;
  gender: string;
  website: string;
  notes: string;
  custom: Record<string, string>;
  externalId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** Có ở danh sách (join): */
  companyName?: string;
  lastActivityAt?: string | null;
  /** Hạn việc chưa xong gần nhất. */
  nextTaskDue?: string | null;
  openDeals?: number;
  /** Tổng giá trị hợp đồng đã ký (không tính nháp/huỷ). */
  contractValue?: number;
}

export interface CrmDeal {
  id: number;
  title: string;
  contactId: number | null;
  companyId: number | null;
  stage: string;
  valueVnd: number | null;
  expectedClose: string;
  product: string;
  source: string;
  owner: string;
  lostReason: string;
  closedAt: string | null;
  notes: string;
  position: number;
  externalId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  contactName?: string;
  companyName?: string;
  nextTaskDue?: string | null;
}

export interface CrmPayment {
  id: number;
  contractId: number;
  label: string;
  dueDate: string;
  amountVnd: number;
  paidAt: string | null;
  paidVnd: number | null;
  note: string;
}

export interface CrmContract {
  id: number;
  code: string;
  title: string;
  contactId: number | null;
  companyId: number | null;
  dealId: number | null;
  seller: string;
  signedAt: string;
  startAt: string;
  endAt: string;
  valueVnd: number | null;
  discountVnd: number;
  status: CrmContractStatus;
  notes: string;
  externalId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  payments: CrmPayment[];
  /** Tính: tổng đã thu, còn phải thu (= giá trị − giảm − đã thu), số đợt quá hạn chưa thu. */
  paidVnd: number;
  remainingVnd: number | null;
  overduePayments: number;
  contactName?: string;
  companyName?: string;
}

export interface CrmActivity {
  id: number;
  type: CrmActivityType;
  body: string;
  at: string;
  by: string;
  contactId: number | null;
  companyId: number | null;
  dealId: number | null;
  contractId: number | null;
  createdAt: string;
  contactName?: string;
}

export interface CrmTask {
  id: number;
  title: string;
  dueAt: string;
  doneAt: string | null;
  owner: string;
  notes: string;
  contactId: number | null;
  companyId: number | null;
  dealId: number | null;
  createdAt: string;
  updatedAt: string;
  contactName?: string;
  dealTitle?: string;
}

export interface CrmContactLink {
  contactId: number;
  channel: string;
  accountId: string;
  peerId: string;
  createdAt: string;
  /** Đọc từ Chăm sóc khi mở hồ sơ. Có thể thiếu nếu page đã gỡ. */
  pancake?: CrmPancakeConversation;
}

export interface CrmPancakeConversation {
  /** care_conversations.id để mở /care?c=…; khác mã hội thoại bên Pancake. */
  careId: number;
  pageName: string;
  platform: string;
  name: string;
  phone: string | null;
  lastMessageAt: string | null;
  tags: CareThreadTag[];
  meta: CarePancakeMeta | null;
}

export type CrmPancakeContact = Pick<CrmContact, 'id' | 'name' | 'phone' | 'companyName' | 'deletedAt' | 'lifecycle' | 'owner' | 'nextTaskDue'>;
export interface CrmPancakeStatus {
  contact: CrmPancakeContact | null;
  matches: CrmPancakeContact[];
}
export type CrmPancakeLinkInput = { contactId: number } | { create: { name: string; phone: string }; allowDuplicate?: boolean };

// ---------- đầu vào ----------

export type CrmCompanyInput = Partial<Omit<CrmCompany, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'contactCount'>> & { name?: string };
export type CrmContactInput = Partial<
  Omit<CrmContact, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'companyName' | 'lastActivityAt' | 'nextTaskDue' | 'openDeals' | 'contractValue'>
> & {
  /** Tạo mới công ty theo tên nếu chưa có companyId. */
  companyName?: string;
};
export type CrmDealInput = Partial<Omit<CrmDeal, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'contactName' | 'companyName' | 'nextTaskDue'>>;
export type CrmPaymentInput = Partial<Omit<CrmPayment, 'id' | 'contractId'>> & { id?: number };
export type CrmContractInput = Partial<
  Omit<CrmContract, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'payments' | 'paidVnd' | 'remainingVnd' | 'overduePayments' | 'contactName' | 'companyName'>
> & {
  /** Có thì thay toàn bộ danh sách đợt thanh toán. */
  payments?: CrmPaymentInput[];
};
export type CrmActivityInput = Partial<Omit<CrmActivity, 'id' | 'createdAt' | 'contactName'>>;
export type CrmTaskInput = Partial<Omit<CrmTask, 'id' | 'createdAt' | 'updatedAt' | 'contactName' | 'dealTitle'>>;

// ---------- phản hồi ----------

export interface CrmList<T> {
  items: T[];
  total: number;
}

/** GET /contacts/:id — hồ sơ 360°. */
export interface CrmContactDetail {
  contact: CrmContact;
  company: CrmCompany | null;
  deals: CrmDeal[];
  contracts: CrmContract[];
  activities: CrmActivity[];
  tasks: CrmTask[];
  links: CrmContactLink[];
  /** Khách khác có cùng SĐT/email (gợi ý gộp). */
  duplicates: CrmContact[];
}

/** GET /companies/:id */
export interface CrmCompanyDetail {
  company: CrmCompany;
  contacts: CrmContact[];
  deals: CrmDeal[];
  contracts: CrmContract[];
  activities: CrmActivity[];
  tasks: CrmTask[];
}

/** GET /stats?from&to — số liệu trang Tổng quan (khoảng mặc định: tháng này). */
export interface CrmStats {
  from: string;
  to: string;
  contacts: { total: number; byLifecycle: Record<CrmLifecycle, number>; newInPeriod: number; bySource: { source: string; count: number }[] };
  companies: number;
  pipeline: { stage: string; label: string; kind: CrmStage['kind']; count: number; valueVnd: number }[];
  openValueVnd: number;
  /** Σ giá trị × xác suất giai đoạn. */
  weightedValueVnd: number;
  wonInPeriod: { count: number; valueVnd: number };
  lostInPeriod: { count: number };
  /** Thắng / (thắng + thua) trong kỳ; null nếu chưa có. */
  winRate: number | null;
  contracts: { signedInPeriod: number; signedValueVnd: number; collectedInPeriodVnd: number; receivableVnd: number; overduePayments: number };
  tasks: { overdue: number; today: number; upcoming7d: number };
}

export interface CrmImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
}

/** POST /import/10x: nhập từ thư mục plugin 10X Tony Business Growth OS (chỉ đọc vault). */
export interface CrmImport10xResult {
  companies: number;
  contacts: number;
  contracts: number;
  deals: number;
  activities: number;
  skipped: number;
  messages: string[];
}

/** Chuẩn hoá SĐT VN: chỉ chữ số, 84… → 0… */
export function crmNormPhone(s: string): string {
  let t = (s ?? '').replace(/\D/g, '');
  if (t.startsWith('84') && t.length >= 11) t = '0' + t.slice(2);
  return t;
}
