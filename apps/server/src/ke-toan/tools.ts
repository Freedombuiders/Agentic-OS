// Công cụ MCP "aios" cho Phòng Kế toán. Mô tả là thứ duy nhất bot đọc để biết khi nào dùng. Bot chỉ đọc số liệu và tạo NHÁP.
import { KE_TOAN_BRAIN_DIR } from '@aios/shared';
import { z } from 'zod';
import { ktReminderInputSchema, ktTransactionQuerySchema, KT_ROLES } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { forecast, overview, risks } from './finance.js';
import { ktGuide } from './guide.js';
import { listTransactions } from './ledger.js';
import { createReminder, payables, receivables } from './receivables.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, args: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const month = z.string().regex(/^\d{4}-\d{2}$/, 'Tháng dạng YYYY-MM').optional();

export const KE_TOAN_TOOLS: Tool[] = [
  tool('ke_toan_huong_dan',
    `Phòng Kế toán: GỌI ĐẦU TIÊN khi nhận việc kế toán (mã kt:…). Trả vai (truong, cong-no, chung-tu, thue), danh sách skill của từng vai kèm đường dẫn trong Kho kiến thức (${KE_TOAN_BRAIN_DIR}/<skill>/SKILL.md, chỉ đọc), các luật bắt buộc (không bịa số, chỉ tạo nháp, không nộp thuế hay chuyển tiền, che thông tin nhạy cảm) và tình trạng từng nguồn số liệu (số dư, sao kê, CRM, quảng cáo, khoản định kỳ). Truyền role để chỉ nhận phần của vai mình.`,
    z.object({ role: z.enum(KT_ROLES).optional() }),
    async (ctx, a) => await ktGuide(ctx, a.role)),

  tool('ke_toan_tong_quan',
    'Phòng Kế toán: bức tranh tài chính của một tháng (mặc định tháng này): tiền hiện có, số tháng còn tiền (runway), doanh thu, chi phí, lãi lỗ, biên lợi nhuận, tỷ lệ quảng cáo trên doanh thu, 12 tháng gần nhất, chi phí theo nhóm, ghi chú cách tính, nguồn số liệu còn thiếu và các rủi ro. Dùng cho báo cáo sáng và khi chủ hỏi "tháng này lãi hay lỗ". Chỉ đọc. Số nào là null nghĩa là thiếu nguồn, hãy nói thiếu nguồn đó, đừng đoán.',
    z.object({ month }),
    async (ctx, a) => await overview(ctx.db, a.month)),

  tool('ke_toan_dong_tien',
    'Phòng Kế toán: dự báo dòng tiền 13 tuần theo 3 kịch bản (cơ sở, xấu, tốt), tiền thực tế 4 tuần trước, tuần thấp nhất, ngưỡng an toàn, giả định đã dùng và phần còn thiếu (missing). Dùng khi chủ hỏi "còn đủ tiền không", "tuần nào căng". Chỉ đọc. Nếu startCashVnd là null thì chưa có số dư đầu kỳ: báo chủ nhập, đừng tự suy ra.',
    z.object({}),
    async (ctx) => await forecast(ctx.db)),

  tool('ke_toan_cong_no',
    'Phòng Kế toán: công nợ phải thu (đợt thanh toán hợp đồng CRM còn nợ, xếp theo tuổi nợ: trong hạn, 1-30, 31-60, 61-90, trên 90 ngày; kèm khách, số ngày quá hạn, đã có nháp nhắc nợ chưa, khách có nối Zalo không) và phải trả 30 ngày tới (khoản định kỳ sắp đến hạn). onlyOverdue=true chỉ lấy các đợt đã quá hạn. Dùng trước khi soạn nhắc nợ để lấy paymentId đúng. Chỉ đọc.',
    z.object({ onlyOverdue: z.boolean().optional() }),
    async (ctx, a) => {
      const r = await receivables(ctx.db);
      const items = a.onlyOverdue ? r.items.filter((i) => i.daysOverdue > 0) : r.items;
      return { totalVnd: r.totalVnd, overdueVnd: r.overdueVnd, buckets: r.buckets, items, payables: await payables(ctx.db, 30) };
    }),

  tool('ke_toan_so_thu_chi',
    'Phòng Kế toán: tra sổ thu chi (từ sao kê, sổ MISA, nhập tay) theo khoảng ngày from/to (YYYY-MM-DD), direction thu hoặc chi, category (nhóm), q (tìm trong diễn giải, đối tác, số chứng từ). Trả danh sách mới nhất trước kèm tổng thu, tổng chi của bộ lọc. limit tối đa 200. Dùng để rà khoản chưa phân loại (category chua-phan-loai) hoặc bất thường. Chỉ đọc.',
    ktTransactionQuerySchema.extend({ limit: z.coerce.number().int().min(1).max(200).default(50) }),
    async (ctx, a) => await listTransactions(ctx.db, a)),

  tool('ke_toan_rui_ro',
    'Phòng Kế toán: radar rủi ro do code tính (tiền dưới ngưỡng, runway ngắn, nợ quá hạn, quảng cáo kém hiệu quả, tập trung doanh thu, chi phí tăng bất thường, sao kê cũ, thiếu nguồn). Mỗi rủi ro có mã ổn định (id), mức (cao, vua, thap, thong-tin), tiêu đề, chi tiết, nguồn. Bạn chỉ giải thích nguyên nhân và đề xuất việc làm, không tự tạo cảnh báo. Chỉ đọc.',
    z.object({}),
    async (ctx) => await risks(ctx.db)),

  tool('ke_toan_nhac_no_nhap',
    'Phòng Kế toán (vai Công nợ): lưu MỘT tin nhắc nợ NHÁP cho một đợt thanh toán (paymentId lấy từ ke_toan_cong_no). level 1 = nhắc nhẹ, 2 = nhắc lần hai, 3 = nhắc cứng/đề nghị gọi điện. text là nội dung tin nhắn gửi khách (tiếng Việt, theo skill nhac-no-zalo, số tiền và hạn phải khớp ke_toan_cong_no). Công cụ này KHÔNG gửi gì cho khách: chủ xem nháp ở Phòng Kế toán rồi tự bấm chuyển sang Chăm sóc Zalo.',
    ktReminderInputSchema,
    async (ctx, a) => {
      const r = await createReminder(ctx.db, a, 'bot');
      return { reminder: r, note: 'Đã lưu nháp. Chưa gửi cho khách. Chủ duyệt ở Phòng Kế toán › Công nợ.' };
    }),
];
