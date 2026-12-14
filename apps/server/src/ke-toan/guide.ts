// Hướng dẫn cho bot kế toán: vai, skill trong Kho kiến thức, luật làm việc, tình trạng nguồn số liệu.
import { KE_TOAN_BRAIN_DIR, KT_ROLES, KT_ROLE_LABEL, type KtRole } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { overview } from './finance.js';
import { KtError } from './util.js';

export const COMMON_SKILLS = ['kiem-tra-chong-bia', 'an-thong-tin-nhay-cam'] as const;

export const ROLE_SKILLS: Record<KtRole, string[]> = {
  truong: ['bao-cao-sang-tai-chinh', 'giai-thich-rui-ro', 'doc-bctc-cho-chu-dn', 'du-bao-dong-tien-13-tuan', 'phan-tich-bien-dong-bctc', 'dieu-phoi-day-chuyen', 'xuat-excel', 'xuat-pdf'],
  'cong-no': ['nhac-no-zalo', 'thu-hoi-no-qua-han', 'doi-chieu-cong-no', 'thu-xac-nhan-so-du-kiem-toan'],
  'chung-tu': ['kiem-tra-hoa-don-dau-vao', 'goi-y-dinh-khoan', 'doi-chieu-so-phu-ngan-hang', 'soat-chi-phi-duoc-tru', 'bang-ke-thanh-toan-khong-tien-mat'],
  thue: ['lich-han-nop-thue', 'chuan-bi-to-khai-gtgt', 'chuan-bi-so-lieu-tncn-tndn', 'tinh-luong-thue-tncn-bhxh', 'ho-kinh-doanh-ke-khai-thue', 'day-chuyen-khoa-so-thang', 'nghien-cuu-van-ban-thue', 'cong-van-giai-trinh-thue'],
};

export const skillFile = (skill: string) => `${KE_TOAN_BRAIN_DIR}/${skill}/SKILL.md`;
export const skillsOf = (role: KtRole): string[] => [...ROLE_SKILLS[role], ...COMMON_SKILLS];

export const KT_RULES = [
  'Không bịa số. Mọi con số nói với chủ phải lấy từ công cụ ke_toan_* (hoặc CRM đọc qua aios). Thiếu nguồn nào thì nói rõ thiếu nguồn đó, đừng đoán.',
  'Chỉ tạo NHÁP: tin nhắc nợ nháp (ke_toan_nhac_no_nhap), gợi ý phân loại, số liệu tờ khai nháp. Chủ duyệt rồi mới ghi sổ hoặc gửi đi.',
  'Không nộp tờ khai, không chuyển tiền, không gửi gì ra cơ quan thuế hay ngân hàng, không tự nhắn khách.',
  'Giữ kín thông tin nhạy cảm (số tài khoản, mã số thuế cá nhân, lương từng người) khi trả lời ở nơi nhiều người đọc; theo skill an-thong-tin-nhay-cam.',
  'Trước khi trả lời có con số, soát lại bằng skill kiem-tra-chong-bia.',
  'Mọi cảnh báo rủi ro do code tính (ke_toan_rui_ro). Bạn chỉ giải thích nguyên nhân và đề xuất việc làm, không tự tạo cảnh báo.',
];

export async function ktGuide(ctx: ServerContext, role?: KtRole) {
  if (role && !KT_ROLES.includes(role)) throw new KtError(`Vai không hợp lệ. Chọn một trong: ${KT_ROLES.join(', ')}.`);
  const roles = (role ? [role] : [...KT_ROLES]).map((r) => ({
    role: r,
    label: KT_ROLE_LABEL[r],
    skills: skillsOf(r).map((s) => ({ skill: s, path: skillFile(s) })),
  }));
  return {
    folder: 'chinh',
    skillsDir: KE_TOAN_BRAIN_DIR,
    roles,
    rules: KT_RULES,
    tools: ['ke_toan_tong_quan', 'ke_toan_dong_tien', 'ke_toan_cong_no', 'ke_toan_so_thu_chi', 'ke_toan_rui_ro', 'ke_toan_nhac_no_nhap'],
    sources: (await overview(ctx.db)).sources,
  };
}
