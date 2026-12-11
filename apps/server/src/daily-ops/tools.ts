// Công cụ MCP "aios" cho Daily Ops: bot GenBot (trợ lý vận hành) đọc tình hình đội để tóm tắt, nhắc việc. Chỉ đọc.
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { overview, week } from './report.js';
import { dailyOps } from './service.js';
import { addDays, localToIso, workDate } from './time.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, args: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD').optional();
const today = (ctx: ServerContext) => workDate(new Date(), dailyOps(ctx).store.settings().tz);

export const DAILY_OPS_TOOLS: Tool[] = [
  tool('daily_ops_hom_nay',
    'Daily Ops: tình hình đội trong một ngày (mặc định hôm nay): ai đã check-in/check-out, đúng giờ hay trễ, việc đã chọn và đã xong, việc ưu tiên, kết quả dự kiến, ghi chú cuối ngày, số liệu đã điền và số tháng tới hôm nay so với mục tiêu (value, target, expected = mức cần đạt theo nhịp ngày làm việc). Dùng khi chủ hỏi "hôm nay đội làm gì", "ai chưa báo cáo", "ai đang chậm KPI". Chỉ đọc; số nào null là chưa điền, đừng đoán.',
    z.object({ date }),
    (ctx, a) => overview(dailyOps(ctx).store, a.date ?? today(ctx))),

  tool('daily_ops_tuan',
    'Daily Ops: bảng 7 ngày (thứ Hai tới Chủ nhật) của tuần chứa ngày start: trạng thái từng người từng ngày, trễ giờ, việc xong/tổng, tỷ lệ check-in đúng giờ và tỷ lệ việc xong cả tuần. Dùng cho review thứ Hai. Chỉ đọc.',
    z.object({ start: date }),
    (ctx, a) => week(dailyOps(ctx).store, a.start, today(ctx))),

  tool('daily_ops_nghen',
    'Daily Ops: danh sách điểm nghẽn nhân sự báo qua bot Telegram (ai báo, cần ai hỗ trợ, nội dung, trạng thái open/resolved, ai xử lý). status bỏ trống thì lấy cả hai. Chỉ đọc; xử lý nghẽn do con người bấm trên Telegram hoặc AIOS.',
    z.object({ status: z.enum(['open', 'resolved']).optional() }),
    (ctx, a) => dailyOps(ctx).store.listBlockers({ status: a.status, limit: 100 })),

  tool('daily_ops_lich',
    'Daily Ops: lịch chung của đội (đồng bộ Google Calendar) từ ngày from tới ngày to (mặc định hôm nay tới 14 ngày sau): loại lịch (tu_van Zoom tư vấn khách, zoom_thay buổi của các thầy, pheu Zoom phễu/workshop, ho_tro hỗ trợ khách, dao_tao bootcamp, cong_ty sự kiện công ty, rieng lịch riêng, khac), giờ bắt đầu/kết thúc (ISO UTC, đội ở giờ Việt Nam), người tham gia (mã nhân sự), việc chuẩn bị và ai phụ trách, đã xong chưa. Dùng khi chủ hỏi "tuần này có lịch gì", "bootcamp chuẩn bị tới đâu". Chỉ đọc.',
    z.object({ from: date, to: date }),
    (ctx, a) => {
      const tz = dailyOps(ctx).store.settings().tz;
      const from = a.from ?? today(ctx);
      const to = a.to ?? addDays(from, 14);
      return dailyOps(ctx).calendar.cal.between(localToIso(from, 0, tz), localToIso(addDays(to, 1), 0, tz));
    }),
];
