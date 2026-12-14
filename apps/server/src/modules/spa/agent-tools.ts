// Lenxy SMP — công cụ ĐỌC cho agent AIOS (03-api-spec.md mục 10).
//
// Nguyên tắc v1, đừng phá:
//   Agent **không** được cấp tool ghi tiền — không tạo đơn, không thu tiền, không trừ buổi,
//   không phát hành/gia hạn/thu hồi thẻ, không lập phiếu thu chi. Mọi truy vấn ở đây chỉ SELECT.
//   Việc chạm vào tiền phải do người thật bấm trên giao diện để còn truy được trách nhiệm trong spa_audit_log.
//
// Truy vấn nằm ở ops/pg.ts (Postgres); tool MCP lấy store qua spaStoresFor(ctx).
import { z } from 'zod';
import type { ServerContext } from '../../context.js';
import type { Tool } from '../../mcp/tools.js';
import { spaStoresFor } from './stores.js';
import {
  spaCardsWithRemainingParams,
  spaCustomersNeedingCareParams,
  spaOpenDebtsParams,
  spaRevenueSummaryParams,
} from './ops/common.js';

export {
  empty,
  spaCardsWithRemainingParams,
  spaCustomersNeedingCareParams,
  spaOpenDebtsParams,
  spaRevenueSummaryParams,
  type SpaAgentResult,
  type SpaCardRemainingRow,
  type SpaCardsWithRemainingParams,
  type SpaCareRow,
  type SpaCustomersNeedingCareParams,
  type SpaOpenDebtRow,
  type SpaOpenDebtsParams,
  type SpaRevenueSummary,
  type SpaRevenueSummaryParams,
} from './ops/common.js';

// ---------- Đăng ký cho MCP "aios" ----------
//
// Cách nối: thêm `...SPA_AGENT_TOOLS` vào mảng TOOLS trong apps/server/src/mcp/tools.ts
// (giống KE_TOAN_TOOLS, KANE_TOOLS…). File này cố tình không tự sửa tools.ts.

const tool = <S extends z.ZodType>(
  name: string,
  description: string,
  schema: S,
  run: (ctx: ServerContext, args: z.infer<S>) => Promise<unknown>,
): Tool => ({ name, description, schema, run: run as Tool['run'] });

export const SPA_AGENT_TOOLS: Tool[] = [
  tool(
    'spa_customers_needing_care',
    'Lenxy SMP (spa): danh sách khách CHƯA QUAY LẠI quá N ngày, kèm dịch vụ gần nhất đã làm, tổng chi tiêu, công nợ và số thẻ đang chạy. Dùng khi chủ hỏi "khách nào lâu rồi không đến", khi lên danh sách mời quay lại hoặc soạn tin chăm sóc. days mặc định 60. Chỉ đọc — không tạo đơn, không đặt lịch, không trừ buổi. Nếu partial = true thì thiếu bảng, hãy nói là chưa có dữ liệu thay vì đoán.',
    spaCustomersNeedingCareParams,
    (ctx, a) => spaStoresFor(ctx).ops.spa_customers_needing_care(a),
  ),
  tool(
    'spa_cards_with_remaining_sessions',
    'Lenxy SMP (spa): thẻ liệu trình ĐANG CHẠY còn buổi chưa dùng và CHƯA ĐẶT LỊCH nào từ hôm nay trở đi, kèm số buổi còn lại, hạn thẻ và tiền đã thu nhưng chưa trả bằng dịch vụ (unused_value). Dùng khi chủ hỏi "thẻ nào còn buổi mà khách chưa quay lại" hoặc cần nhắc khách đặt lịch. Chỉ đọc — TUYỆT ĐỐI không trừ buổi, không gia hạn, không thu hồi thẻ.',
    spaCardsWithRemainingParams,
    (ctx, a) => spaStoresFor(ctx).ops.spa_cards_with_remaining_sessions(a),
  ),
  tool(
    'spa_open_debts',
    'Lenxy SMP (spa): công nợ đang mở — các đơn còn nợ (debt > 0, chưa huỷ), cũ nhất trước, kèm khách, số điện thoại, số ngày treo nợ và tổng nợ của cả bộ lọc. Dùng khi chủ hỏi "ai còn nợ", khi lập danh sách nhắc nợ. older_than_days để lọc nợ treo lâu. Chỉ đọc — không ghi nhận thanh toán, không xoá nợ.',
    spaOpenDebtsParams,
    (ctx, a) => spaStoresFor(ctx).ops.spa_open_debts(a),
  ),
  tool(
    'spa_revenue_summary',
    'Lenxy SMP (spa): doanh thu theo kỳ — số đơn, tổng tiền, thực thu, còn nợ, thực thu tách theo phương thức thanh toán, thu chi ngoài bán hàng và 12 tháng gần nhất. from/to dạng YYYY-MM-DD, bỏ trống thì lấy từ đầu tháng này đến hôm nay. Dùng khi chủ hỏi doanh thu, lãi lỗ của spa. Chỉ đọc — không tạo phiếu thu chi.',
    spaRevenueSummaryParams,
    (ctx, a) => spaStoresFor(ctx).ops.spa_revenue_summary(a),
  ),
];
