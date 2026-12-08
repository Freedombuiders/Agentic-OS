// [BW] Công cụ MCP cho bot Bluewind: tra đơn theo số điện thoại, tra tồn kho theo màu/size, kiểm câu chữ theo 7 quy tắc cứng,
// số bán hàng hôm nay. Mô tả là thứ duy nhất bot đọc để biết khi nào dùng. Tất cả chỉ đọc.
import { z } from 'zod';
import { BW_HARD_RULES, COM_CHANNEL_META, COM_STATUS_LABEL, bwGuardCheck } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { lowStock, ordersByPhone, stockLookup, summary } from '../commerce/repo.js';

const tool = <S extends z.ZodType>(name: string, description: string, schema: S, run: (ctx: ServerContext, args: z.infer<S>) => unknown | Promise<unknown>): Tool =>
  ({ name, description, schema, run: run as Tool['run'] });

const vnd = (n: number) => `${n.toLocaleString('vi-VN')}đ`;

export const BW_TOOLS: Tool[] = [
  tool('bluewind_tra_don',
    'Bluewind: tra đơn hàng của MỘT khách theo số điện thoại đặt hàng (mọi sàn: TikTok Shop, Shopee, Lazada, website, Facebook, cửa hàng). Dùng khi khách hỏi "đơn của chị tới đâu rồi". Chỉ gọi với số khách đang chat tự đưa; không tra số của người khác. Trả 5 đơn gần nhất: kênh, mã đơn, trạng thái, món, tổng tiền. Không có đơn thì nói chưa thấy và xin mã đơn, không đoán.',
    z.object({ phone: z.string().trim().min(9).max(20).describe('Số điện thoại khách đặt hàng, vd 0912345678') }),
    (ctx, a) => {
      const orders = ordersByPhone(ctx.db, a.phone, 5);
      if (!orders.length) return 'Chưa thấy đơn nào với số này. Xin khách mã đơn hoặc kênh đã đặt rồi chuyển nhân viên kiểm.';
      return orders.map((o) => ({
        kenh: COM_CHANNEL_META[o.channelId].name,
        maDon: o.extId,
        trangThai: COM_STATUS_LABEL[o.status],
        datLuc: o.orderedAt,
        mon: o.items.map((i) => `${i.name}${i.color ? ` · ${i.color}` : ''}${i.size ? ` · size ${i.size}` : ''} × ${i.qty}`),
        tongTien: vnd(o.totalVnd),
        thanhToan: o.cod ? 'COD (trả khi nhận)' : o.paymentMethod,
        lyDoHoan: o.returnReason || undefined,
      }));
    }),

  tool('bluewind_ton_kho',
    'Bluewind: còn hàng không, theo mẫu/màu/size. Truyền câu hỏi tự nhiên, vd "hồng 37", "be size 39", "german trainer". Trả từng SKU: màu, size, còn bao nhiêu đôi, giá. Dùng TRƯỚC khi trả lời khách "size này còn không"; còn 0 đôi thì nói đang hết và mời để lại số để báo khi về, không hứa ngày về.',
    z.object({ query: z.string().trim().max(100).default('').describe('Màu và/hoặc size, vd "hồng 37"') }),
    (ctx, a) => {
      const rows = stockLookup(ctx.db, a.query);
      if (!rows.length) return 'Không thấy mẫu/size này trong kho. Size có: 35–40, màu Be và Hồng.';
      return rows.map((s) => ({ sku: s.sku, mau: s.color, size: s.size, con: s.stock, gia: vnd(s.priceVnd), tinhTrang: s.stock <= 0 ? 'hết hàng' : s.stock <= s.reorderPoint ? 'sắp hết' : 'còn hàng' }));
    }),

  tool('bluewind_kiem_cau_chu',
    'Bluewind Brand Guard: kiểm caption, kịch bản, bài KOC, tin nhắn trả khách theo 7 quy tắc cứng R1–R7 (không "giày độn đế", không overclaim, không body-shaming, không bịa giá/khuyến mãi, không hứa bảo hành bong đế…). GỌI TRƯỚC khi giao bất kỳ nội dung nào. ok=false thì sửa theo gợi ý rồi kiểm lại. Nhắc độ cao đế phải có chữ "khoảng".',
    z.object({ text: z.string().min(1).max(20000) }),
    (_ctx, a) => {
      const r = bwGuardCheck(a.text);
      const broken = [...new Set(r.hits.map((h) => h.ruleId))].map((id) => {
        const rule = BW_HARD_RULES.find((x) => x.id === id)!;
        return { id, quyTac: rule.rule, cumTu: r.hits.filter((h) => h.ruleId === id).map((h) => h.phrase), sua: rule.fix };
      });
      return {
        ok: r.ok,
        viPham: broken,
        doCaoDe: r.mentionsSole ? (r.approxOk ? 'đúng: có chữ "khoảng"' : 'SAI: số đo đế phải viết "khoảng 4 cm", "khoảng 3 cm"') : 'không nhắc',
      };
    }),

  tool('bluewind_ban_hang_hom_nay',
    'Bluewind: số bán hàng cho báo cáo sáng/tối: doanh thu và số đơn hôm nay, 7 ngày (so với 7 ngày trước), 30 ngày, đơn chờ xử lý, tỷ lệ hoàn, kênh bán tốt, size/màu bán chạy, SKU sắp hết. Chỉ đọc. hasDemo=true nghĩa là đang có dữ liệu mẫu, phải ghi rõ "số liệu mẫu" khi báo.',
    z.object({}),
    (ctx) => {
      const s = summary(ctx.db);
      return {
        hasDemo: s.hasDemo,
        homNay: { doanhThu: vnd(s.today.revenue), don: s.today.orders },
        bayNgay: { doanhThu: vnd(s.d7.revenue), don: s.d7.orders, bayNgayTruoc: vnd(s.d7.prevRevenue) },
        baMuoiNgay: { doanhThu: vnd(s.d30.revenue), don: s.d30.orders, giaTriDonTB: vnd(s.d30.aov), tyLeHoan: `${s.d30.returnRate}%` },
        choXuLy: s.pending,
        theoKenh: s.byChannel,
        theoSize: s.bySize,
        theoMau: s.byColor,
        sapHet: lowStock(ctx.db).slice(0, 8).map((k) => `${k.color} size ${k.size}: còn ${k.stock}`),
      };
    }),
];
