import { z } from 'zod';
import { marketingReport } from '../modules/spa/marketing.js';
import { spaStoresFor } from '../modules/spa/stores.js';
import type { Tool } from './tools.js';

const report = z.object({
  kind: z.enum(['revenue', 'debt', 'service', 'product', 'commission', 'customer', 'sources', 'marketing', 'cards']),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  staffId: z.string().trim().min(1).optional().describe('Chỉ dùng cho commission'),
}).strict();

export const SPA_REPORT_TOOL: Tool = {
  name: 'spa_report',
  description: 'Đọc báo cáo Spa như trên giao diện. Chọn kind theo doanh thu, công nợ, dịch vụ, sản phẩm, hoa hồng, khách, nguồn khách, marketing hoặc thẻ. from và to dạng YYYY-MM-DD, tính cả hai ngày. Mặc định từ đầu tháng đến hôm nay.',
  schema: report,
  async run(ctx, { kind, from, to, staffId }: z.infer<typeof report>) {
    if (staffId && kind !== 'commission') throw new Error('staffId chỉ áp dụng cho báo cáo hoa hồng.');
    if (from && to && from > to) throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
    const fin = spaStoresFor(ctx).finance;
    switch (kind) {
      case 'revenue': return fin.revenueReport(from, to);
      case 'debt': return fin.debtReport(from, to);
      case 'service': return fin.serviceReport(from, to);
      case 'product': return fin.productReport(from, to);
      case 'commission': return fin.commissionReport(from, to, staffId);
      case 'customer': return fin.customerReport(from, to);
      case 'sources': return fin.sourceReport(from, to);
      case 'marketing': return marketingReport(ctx.db, await fin.sourceReport(from, to));
      case 'cards': return fin.cardReport(from, to);
    }
  },
};
