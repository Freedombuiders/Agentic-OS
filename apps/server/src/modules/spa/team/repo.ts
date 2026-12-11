// Lenxy SMP — đội ngũ & phân quyền: toàn bộ truy vấn của lát cắt này.
// Bảng: spa_staff, spa_staff_role, spa_staff_note, spa_role, spa_permission, spa_role_permission.
// Quy ước: mọi hàm ghi nhiều bảng chạy trong một transaction và gọi audit() ở cuối.
import {
  type SpaStaff,
} from '@aios/shared';

/** Lỗi nghiệp vụ của lát cắt; routes đổi thành thân { error: { code, message, field } }. */
export class SpaTeamError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 | 422 = 400,
    public code = 'bad_request',
    public field?: string,
  ) {
    super(message);
  }
}

// ---------- quyền nhạy cảm ----------
// ---------- nhân viên ----------
export const passcodeIdOf = (userId: string | null | undefined): number | null => {
  const m = /^passcode:(\d+)$/.exec(String(userId ?? ''));
  return m ? Number(m[1]) : null;
};

export interface StaffListResult {
  items: SpaStaff[];
  total: number;
  page: number;
  size: number;
  /** Đếm theo vai trò để màn danh sách trả lời "vai trò nào đã có người". */
  role_coverage: { id: string; name: string; kind: string; staff_count: number }[];
}

// ---------- hoa hồng của nhân viên ----------
// ---------- nhóm quyền ----------
// ---------- cây quyền ----------

export const GROUP_LABEL: Record<string, { label: string; hint: string }> = {
  dashboard: { label: 'Tổng quan', hint: 'Màn đầu tiên sau khi đăng nhập và con số doanh thu trên đó.' },
  customer: { label: 'Khách hàng', hint: 'Hồ sơ khách, số điện thoại, chi tiêu, hồ sơ y tế.' },
  appointment: { label: 'Lịch hẹn', hint: 'Đặt lịch, đổi lịch, gán KTV, nhắc khách.' },
  order: { label: 'Bán hàng', hint: 'Lên đơn, thu tiền, giảm giá, hoàn tiền, hoa hồng của đơn.' },
  card: { label: 'Thẻ & liệu trình', hint: 'Phát hành thẻ, trừ buổi, gia hạn, combo đem bán.' },
  prepaid: { label: 'Thẻ trả trước', hint: 'Ví tiền của khách: mệnh giá, bán thẻ, lịch sử tiêu.' },
  catalog: { label: 'Dịch vụ & sản phẩm', hint: 'Giá, thời lượng, hoa hồng, định mức vật tư, giá vốn.' },
  stock: { label: 'Kho', hint: 'Tồn kho, phiếu nhập xuất, biến động tồn.' },
  team: { label: 'Đội ngũ & quyền', hint: 'Hồ sơ nhân viên, hoa hồng, lương, nhóm quyền.' },
  cash: { label: 'Thu chi', hint: 'Phiếu thu, phiếu chi ngoài bán hàng.' },
  report: { label: 'Báo cáo', hint: 'Doanh thu, công nợ, dịch vụ, hoa hồng và xuất Excel.' },
  system: { label: 'Hệ thống', hint: 'Thông tin phòng khám, cấu hình, khoá API, nhật ký thao tác.' },
  bot: { label: 'Đội bot AI', hint: 'Xem đội bot, giao việc cho bot, gán bot cho vai và bật lịch chạy.' },
  scope: { label: 'Giới hạn phạm vi dữ liệu', hint: 'Bật để THU HẸP dữ liệu người đó thấy (chỉ hôm nay, chỉ chi nhánh mình…).' },
  hide: { label: 'Ẩn trường trong dữ liệu trả về', hint: 'Bật để che giá trị trong dữ liệu trả về; server trả null kèm cờ.' },
};
// ---------- dựng actor: tra nhân viên + quyền (phần XÁC THỰC ở team/actor.ts) ----------
/** spa_staff.user_id dành riêng cho chủ máy AIOS. */
export const OWNER_USER_ID = 'aios:owner';
// ---------- tài khoản đăng nhập của nhân viên (team/login.ts điều phối khi spa chạy Postgres) ----------

/** Những gì cần để đồng bộ passcode AIOS với hồ sơ: tên, vai trò AIOS, còn được đăng nhập không. */
export interface StaffLoginState {
  id: string;
  full_name: string;
  user_id: string | null;
  /** can_login = 1 VÀ status = 'active'. */
  enabled: boolean;
  aios_role: 'admin' | 'member';
}

// ---------- đăng nhập Google (Better Auth, auth/better-auth.ts) ----------

/** Trạng thái tối thiểu của nhân viên để quyết định cho đăng nhập Google. can_login: 0/1 như cột SQLite. */
export interface GoogleStaffState {
  id: string;
  status: string;
  can_login: number;
}

export const googleUsable = (s: GoogleStaffState | undefined | null): s is GoogleStaffState => !!s && s.status === 'active' && s.can_login === 1;
export type GoogleGateResult =
  | { ok: true; staffId: string }
  | { ok: false; code: 'not_staff' | 'email_unverified' | 'staff_blocked'; message: string };
