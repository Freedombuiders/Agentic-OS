// Đội bot Spa: mỗi vai đọc skill nào, dùng tool nào, việc mặc định là gì.
// Tên skill = tên thư mục trong ./skills; AIOS cài thẳng vào từng bot GenBot lúc dựng đội.
import path from 'node:path';
import type { SpaBotRole } from '@aios/shared';
import { ROOT } from '../../../env.js';

/** Skill mọi vai đều đọc. */
export const COMMON_SKILLS = ['luat-chung-spa', 'giong-nhan-tin-spa', 'kien-thuc-smp'] as const;

export const ROLE_SKILLS: Record<SpaBotRole, string[]> = {
  'tu-van': ['tu-van-smp'],
  'bam-lead': ['bam-lead'],
  'gia-han': ['gia-han-bao-duong'],
  'dieu-phoi': ['dieu-phoi-lich'],
  aftercare: ['cham-soc-sau-buoi'],
  kho: ['kho-vat-tu'],
  'soat-du-lieu': ['soat-du-lieu'],
  'noi-dung': ['noi-dung-truoc-sau'],
  'win-back': ['goi-khach-quay-lai'],
  'danh-gia': ['danh-gia-gioi-thieu'],
  'nguon-khach': ['nguon-khach-doanh-thu'],
  'bao-cao-sang': ['bao-cao-sang-spa'],
  'cong-no': ['nhac-cong-no-spa'],
  'tro-ly': ['tro-ly-noi-bo'],
};

/** Thư mục skill trong src của repo (bản build không chép .md, nên luôn trỏ về src). */
export const skillDir = (skill: string): string => path.join(ROOT, 'apps', 'server', 'src', 'modules', 'spa', 'bots', 'skills', skill);
export const skillsOf = (role: SpaBotRole): string[] => [...ROLE_SKILLS[role], ...COMMON_SKILLS];

/** Tool MCP (máy chủ "aios") mỗi vai được dùng. Tất cả chỉ đọc. */
export const ROLE_TOOLS: Record<SpaBotRole, string[]> = {
  'tu-van': ['spa_service_catalog', 'spa_free_slots'],
  'bam-lead': ['spa_service_catalog', 'spa_free_slots', 'spa_customers_needing_care'],
  'gia-han': ['spa_cards_with_remaining_sessions', 'spa_aftercare_due', 'spa_customers_needing_care', 'spa_service_catalog', 'spa_free_slots'],
  'dieu-phoi': ['spa_appointments_day', 'spa_free_slots', 'spa_data_quality_issues'],
  aftercare: ['spa_aftercare_due', 'spa_free_slots'],
  kho: ['spa_low_stock'],
  'soat-du-lieu': ['spa_data_quality_issues'],
  'noi-dung': ['spa_service_catalog', 'spa_customer_sources'],
  'win-back': ['spa_customers_needing_care', 'spa_cards_with_remaining_sessions', 'spa_service_catalog'],
  'danh-gia': ['spa_aftercare_due', 'spa_customers_needing_care'],
  'nguon-khach': ['spa_customer_sources', 'spa_revenue_summary'],
  'bao-cao-sang': ['spa_revenue_summary', 'spa_appointments_day', 'spa_open_debts', 'spa_staff_kpi', 'spa_data_quality_issues', 'spa_low_stock'],
  'cong-no': ['spa_open_debts'],
  'tro-ly': ['spa_service_catalog', 'spa_free_slots', 'spa_appointments_day'],
};

export function defaultTask(role: SpaBotRole): string {
  switch (role) {
    case 'tu-van':
      return 'Soạn bộ câu trả lời mẫu cho 10 câu khách mới hay hỏi về SMP (giá, đau không, giữ được bao lâu, mấy buổi, có lộ không, chăm sóc ra sao…) theo skill tu-van-smp, giá lấy đúng từ spa_service_catalog.';
    case 'bam-lead':
      return 'Theo skill bam-lead: soạn 3 tin follow-up (mốc 1, 3, 7 ngày) cho khách đã hỏi giá mà chưa đặt lịch, kèm 2 khung giờ trống gần nhất lấy từ spa_free_slots.';
    case 'gia-han':
      return 'Theo skill gia-han-bao-duong: lập danh sách khách cần mời đặt buổi kế, mời gia hạn hoặc mời dặm lại, mỗi người một tin nháp.';
    case 'dieu-phoi':
      return 'Theo skill dieu-phoi-lich: soạn bản tin lịch hôm nay cho nhóm nội bộ và tin nhắc lịch nháp cho khách có lịch ngày mai.';
    case 'aftercare':
      return 'Theo skill cham-soc-sau-buoi: với khách đến mốc ngày 1, 3, 7 hôm nay, soạn tin hỏi thăm; khách đến hạn buổi kế mà chưa có lịch thì soạn tin mời đặt lịch.';
    case 'kho':
      return 'Theo skill kho-vat-tu: liệt kê vật tư cần nhập trong tuần, ưu tiên thứ đang âm và thứ không đủ cho lịch 7 ngày tới.';
    case 'soat-du-lieu':
      return 'Theo skill soat-du-lieu: gọi spa_data_quality_issues với days 7, nhóm lỗi theo loại, liệt kê đủ mã, ghi tỉ lệ phiếu thu có phương thức cụ thể, ai nên sửa và sửa thế nào.';
    case 'noi-dung':
      return 'Theo skill noi-dung-truoc-sau: lên lịch 5 bài tuần này (caption + ý tưởng reels) xoay quanh nỗi lo của khách hói/thưa tóc và kết quả SMP.';
    case 'win-back':
      return 'Theo skill goi-khach-quay-lai: chia khách lâu chưa quay lại và khách còn buổi chưa đặt lịch thành nhóm, soạn tin mời riêng cho từng nhóm và 10 khách ưu tiên nhất.';
    case 'danh-gia':
      return 'Theo skill danh-gia-gioi-thieu: chọn khách vừa xong liệu trình không có dấu hiệu phàn nàn, soạn tin xin đánh giá và mời giới thiệu bạn.';
    case 'nguon-khach':
      return 'Theo skill nguon-khach-doanh-thu: báo cáo 90 ngày qua kênh nào mang khách và doanh thu thật, chỉ ra kênh nên tăng và kênh nên cắt.';
    case 'bao-cao-sang':
      return 'Theo skill bao-cao-sang-spa: soạn báo cáo sáng cho chủ (doanh thu, tiền thu, nợ, lịch hôm nay, KTV, việc cần xử lý).';
    case 'cong-no':
      return 'Theo skill nhac-cong-no-spa: soạn tin nhắc nợ nháp cho các đơn còn nợ quá 7 ngày, chia theo mức tuổi nợ.';
    case 'tro-ly':
      return 'Theo skill tro-ly-noi-bo: soạn bản hỏi đáp nhanh cho nhân viên mới (giá, quy trình đặt lịch, trừ buổi, chăm sóc sau buổi, khi nào chuyển quản lý).';
  }
}

export const SPA_BOT_RULES = [
  'Chỉ ĐỌC dữ liệu spa bằng tool spa_*. Không tạo đơn, không thu tiền, không trừ buổi, không phát hành/gia hạn/thu hồi thẻ, không đặt hay đổi lịch, không lập phiếu kho hay thu chi. Việc đó do người bấm trên Lenxy SMP.',
  'Không bịa số, giá, khuyến mãi hay lịch trống. Mọi con số lấy từ tool. Tool trả partial = true thì nói rõ phần nào chưa có dữ liệu.',
  'Tin gửi khách chỉ là NHÁP trong câu trả lời: ghi rõ gửi cho ai, qua kênh nào. Không tự nhắn khách, không tự đăng bài.',
  'Không hứa kết quả điều trị, không chẩn đoán bệnh da đầu. Khách kể sưng, đỏ, chảy dịch, sốt, dị ứng thì đánh dấu CẦN KTV XEM NGAY.',
  'Xin giảm giá, khiếu nại, đòi hoàn tiền, hỏi chuyện y khoa ngoài SMP: chuyển cho người nhận chuyển tiếp, không tự hứa.',
  'Doanh thu, hoa hồng, KPI nhân viên, công nợ, hồ sơ y tế và SĐT khách là thông tin nội bộ: chỉ đưa cho chủ/quản lý, không đăng ở nhóm chung hay bài marketing.',
  'Ảnh trước/sau chỉ dùng làm nội dung khi chủ xác nhận khách đã đồng ý; mặc định che mặt và không nêu tên khách.',
];
