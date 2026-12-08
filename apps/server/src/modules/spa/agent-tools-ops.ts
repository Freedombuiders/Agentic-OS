// Lenxy SMP — tool ĐỌC thêm cho Đội bot Spa (docs/lenxy-smp/10-doi-bot-spa.md mục 3).
// Cùng luật với agent-tools.ts: chỉ SELECT. Truy vấn nằm ở ops/ (SQLite ops/repo.ts, Postgres ops/pg.ts);
// hàm SQLite vẫn export lại ở đây để code cũ gọi thẳng `(db, params)` được. Tool MCP đi qua spaStoresFor(ctx).
// Giờ trong DB của spa là ISO có offset +07:00 (SQLite) / timestamptz (Postgres); mọi mốc ngày tính theo giờ Việt Nam.
import { z } from 'zod';
import type { ServerContext } from '../../context.js';
import type { Tool } from '../../mcp/tools.js';
import { spaStoresFor } from './stores.js';
import {
  spaAftercareDueParams,
  spaAppointmentsDayParams,
  spaCustomerSourcesParams,
  spaDataQualityParams,
  spaFreeSlotsParams,
  spaLowStockParams,
  spaServiceCatalogParams,
  spaStaffKpiParams,
} from './ops/common.js';

export {
  spaAftercareDueParams,
  spaAppointmentsDayParams,
  spaCustomerSourcesParams,
  spaDataQualityParams,
  spaFreeSlotsParams,
  spaLowStockParams,
  spaServiceCatalogParams,
  spaStaffKpiParams,
  vnToday,
  type SpaAftercareRow,
  type SpaApptDayRow,
  type SpaDataIssue,
  type SpaFreeSlotRow,
  type SpaLowStockRow,
  type SpaPaymentMethodRate,
  type SpaSourceRow,
  type SpaStaffKpiRow,
} from './ops/common.js';
export {
  spa_aftercare_due,
  spa_appointments_day,
  spa_customer_sources,
  spa_data_quality_issues,
  spa_free_slots,
  spa_low_stock,
  spa_service_catalog,
  spa_staff_kpi,
} from './ops/repo.js';

// ---------- Đăng ký cho MCP "aios" ----------

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, args: z.infer<S>) => Promise<unknown>): Tool => ({
  name, description, schema, run: run as Tool['run'],
});

export const SPA_OPS_TOOLS: Tool[] = [
  tool('spa_appointments_day',
    'Lenxy SMP (spa): lịch hẹn của một ngày (mặc định hôm nay) kèm khách, SĐT, dịch vụ, KTV, trạng thái, đã nhắc chưa; đếm theo trạng thái và phút bận của từng KTV. Dùng cho bản tin lịch sáng, soạn tin nhắc lịch, tìm lịch chưa xác nhận hoặc đặt online chưa ai nhận. Chỉ đọc — không đặt, đổi hay huỷ lịch.',
    spaAppointmentsDayParams, (ctx, a) => spaStoresFor(ctx).ops.spa_appointments_day(a)),
  tool('spa_free_slots',
    'Lenxy SMP (spa): khoảng giờ trống của từng KTV nhận lịch trong một ngày (mặc định hôm nay, giờ mở 09:00–20:00). Dùng khi mời khách đặt lịch, gợi ý giờ cho khách hỏi. Chỉ đọc — chỉ gợi ý, không giữ chỗ.',
    spaFreeSlotsParams, (ctx, a) => spaStoresFor(ctx).ops.spa_free_slots(a)),
  tool('spa_aftercare_due',
    'Lenxy SMP (spa): khách vừa làm buổi trong N ngày qua (mặc định 10), cho biết hôm nay có phải mốc hỏi thăm ngày 1/3/7 không, ngày nên làm buổi kế theo giãn cách của gói, và khách đã có lịch kế chưa. Dùng cho chăm sóc sau buổi và nhắc buổi kế. Chỉ đọc.',
    spaAftercareDueParams, (ctx, a) => spaStoresFor(ctx).ops.spa_aftercare_due(a)),
  tool('spa_low_stock',
    'Lenxy SMP (spa): sản phẩm/vật tư tồn thấp, tồn âm, hoặc không đủ cho lịch hẹn N ngày tới theo định mức vật tư của dịch vụ. Dùng khi lên danh sách nhập hàng. Chỉ đọc — không tạo phiếu nhập xuất.',
    spaLowStockParams, (ctx, a) => spaStoresFor(ctx).ops.spa_low_stock(a)),
  tool('spa_data_quality_issues',
    'Lenxy SMP (spa): soát lỗi dữ liệu — phiếu thu "phương thức khác", dịch vụ chưa có thời lượng, khách đã đến mà lịch chưa gắn đơn, lịch online chưa ai nhận, lịch đã qua mà chưa chốt trạng thái, tồn âm, khách chưa ghi nguồn, buổi trừ chưa ghi KTV. Mặc định 7 ngày (tham số days). Mỗi loại có số lượng, đủ mã cần sửa và cách sửa; kèm tỉ lệ phiếu thu có phương thức cụ thể (mục tiêu ≥ 95%). Chỉ đọc — không tự sửa.',
    spaDataQualityParams, (ctx, a) => spaStoresFor(ctx).ops.spa_data_quality_issues(a)),
  tool('spa_customer_sources',
    'Lenxy SMP (spa): theo từng nguồn khách (quảng cáo, giới thiệu, vãng lai…) — số khách mới, số khách có mua, số đơn, doanh thu và thực thu trong kỳ (mặc định 90 ngày). Dùng để biết kênh nào ra tiền thật. Chỉ đọc.',
    spaCustomerSourcesParams, (ctx, a) => spaStoresFor(ctx).ops.spa_customer_sources(a)),
  tool('spa_staff_kpi',
    'Lenxy SMP (spa): KPI từng nhân viên trong kỳ (mặc định tháng này) — doanh thu dòng đơn, số buổi đã làm, số lịch, số lịch khách không đến, hoa hồng. Số nội bộ, chỉ báo cho chủ/quản lý. Chỉ đọc.',
    spaStaffKpiParams, (ctx, a) => spaStoresFor(ctx).ops.spa_staff_kpi(a)),
  tool('spa_service_catalog',
    'Lenxy SMP (spa): bảng giá đang bán — dịch vụ (giá, giá khuyến mãi, thời lượng, mô tả) và gói liệu trình (giá bán, số buổi từng dịch vụ, giãn cách giữa các buổi, hạn dùng). Dùng khi tư vấn, báo giá, trả lời nhân viên. Không có giá vốn. Chỉ đọc.',
    spaServiceCatalogParams, (ctx, a) => spaStoresFor(ctx).ops.spa_service_catalog(a)),
];
