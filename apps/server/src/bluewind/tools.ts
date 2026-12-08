// [BW] Công cụ MCP cho bot Bluewind: tra đơn theo số điện thoại, tra tồn kho theo màu/size, kiểm câu chữ theo 7 quy tắc cứng,
// số bán hàng hôm nay. Mô tả là thứ duy nhất bot đọc để biết khi nào dùng. Tất cả chỉ đọc.
import { z } from 'zod';
import { BW_HARD_RULES, COM_CHANNEL_META, COM_STATUS_LABEL, bwGuardCheck } from '@aios/shared';
import type { ServerContext } from '../context.js';
import type { Tool } from '../mcp/tools.js';
import { lowStock, ordersByPhone, stockLookup, summary } from '../commerce/repo.js';
import { refreshDemoIfStale } from '../commerce/demo.js';
import { REMAKE_STATUSES, addToLibrary, listKols, listRemakes, proposeRemake, radar, updateRemake } from './showcase.js';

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
      refreshDemoIfStale(ctx.db);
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
  // ---- Màn trực quan: Radar đối thủ → kịch bản làm lại → Thư viện video ----
  tool('bluewind_radar_top',
    'Bluewind: video thắng của đối thủ ngành giày trong Dream 100 (kênh thương hiệu giày nữ VN, shop/KOC TikTok Shop, thương hiệu retro quốc tế). Xếp theo hệ số outlier (view chia view trung vị của chính kênh đó, ≥3 là thắng). Dùng mỗi sáng để chọn video đáng làm lại. Trả link, kênh, nhóm, view, hệ số, đã có kịch bản làm lại chưa.',
    z.object({ days: z.number().int().min(1).max(120).default(30), limit: z.number().int().min(1).max(50).default(15), group: z.string().optional().describe('Thương hiệu giày VN | TikTok Shop & KOC | Quốc tế retro') }),
    (ctx, a) => {
      const d = radar(ctx, { days: a.days, limit: 200 });
      const vids = d.videos.filter((v) => !a.group || v.group === a.group).slice(0, a.limit);
      return {
        lanQuetCuoi: d.lastRun,
        soKenh: d.counts.channels,
        video: vids.map((v) => ({ id: v.id, link: v.url, kenh: v.channelName, nhom: v.group, nenTang: v.platform, tieuDe: v.title, view: v.views, like: v.likes, binhLuan: v.comments, heSo: v.ratio, ngayDang: v.postedAt, anhBia: v.thumbnail, daCoKichBan: v.remakeStatus })),
      };
    }),

  tool('bluewind_lam_lai_de_xuat',
    'Bluewind: lưu MỘT kịch bản làm lại (remake) từ một video thắng của đối thủ vào hàng chờ chủ duyệt ở màn Radar. Gọi sau khi đã phân tích vì sao video thắng và viết kịch bản cho German Trainer đã qua bluewind_kiem_cau_chu. Không tự sản xuất: chủ bấm Duyệt thì lịch sản xuất mới chạy. Một video nguồn chỉ một kịch bản.',
    z.object({
      source: z.object({ videoId: z.string().optional(), url: z.string().url(), title: z.string(), channel: z.string(), platform: z.string().optional(), views: z.number().nullable().optional(), ratio: z.number().nullable().optional(), thumbnail: z.string().nullable().optional().describe('anhBia từ bluewind_radar_top') }),
      whyWin: z.string().min(10).describe('Vì sao video gốc thắng: hook, nhịp, cảm xúc, bằng chứng, CTA'),
      concept: z.string().min(3).describe('Tên concept ngắn, vd "Sếp hỏi giày ở đâu mua"'),
      hook: z.string().min(3).describe('Câu/cảnh 2 giây đầu'),
      script: z.string().min(30).describe('Kịch bản cảnh theo giây: hình, lời thoại, chữ trên màn, CTA'),
      kol: z.string().nullable().optional().describe('id KOL AI đóng, vd "kim-ly" (xem bluewind_kol_ds)'),
      durationS: z.number().nullable().optional(),
      scores: z.object({ viral: z.number().min(0).max(10).optional(), conversion: z.number().min(0).max(10).optional() }).nullable().optional(),
      by: z.string().optional().describe('Tên bot viết'),
    }),
    (ctx, a) => {
      const rm = proposeRemake(ctx, a);
      return { ok: true, id: rm.id, trangThai: rm.status, xem: 'AIOS › /bluewind/radar' };
    }),

  tool('bluewind_lam_lai_ds',
    'Bluewind: danh sách kịch bản làm lại theo trạng thái: de-xuat (chờ chủ duyệt), da-duyet (được duyệt, cần sản xuất), dang-san-xuat, xong, bo. Lịch sản xuất gọi với status="da-duyet" để lấy việc.',
    z.object({ status: z.enum(REMAKE_STATUSES).optional() }),
    (ctx, a) => listRemakes(ctx).filter((r) => !a.status || r.status === a.status)),

  tool('bluewind_lam_lai_cap_nhat',
    'Bluewind: đổi trạng thái một kịch bản làm lại (dang-san-xuat khi bắt đầu dựng, xong khi đã có video trong thư viện, kèm libraryId) hoặc ghi chú.',
    z.object({ id: z.string(), status: z.enum(REMAKE_STATUSES).optional(), libraryId: z.string().optional(), note: z.string().optional() }),
    (ctx, a) => updateRemake(ctx, a.id, { status: a.status, libraryId: a.libraryId, note: a.note })),

  tool('bluewind_thu_vien_them',
    'Bluewind: đưa MỘT video thành phẩm vào Thư viện video sản xuất (màn /bluewind/factory) bằng cách ghi <tên video>.meta.json cạnh file. File phải nằm trong bluewind-agentic-os/data/videos/. Gọi sau khi QC đạt. Đường dẫn phụ (nosub, srt, poster) có thể tuyệt đối hoặc tương đối với thư mục video.',
    z.object({
      fileAbs: z.string().describe('Đường dẫn tuyệt đối tới mp4 có phụ đề'),
      id: z.string().optional(), title: z.string(), concept: z.string().optional(), conceptGroup: z.string().optional().describe('Nhóm concept để Thư viện gom video: Lifestyle · một ngày | Phối đồ & outfit | Skit hài | Kiểm chứng & review | Giá & quà tặng | Quảng cáo sản phẩm'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), batch: z.string().optional(),
      product: z.string().optional(), color: z.string().optional(), durationS: z.number().optional(), hook: z.string().optional(),
      fileNosub: z.string().optional(), srt: z.string().optional(), poster: z.string().optional(),
      source: z.object({ title: z.string().optional(), url: z.string().optional(), channel: z.string().optional(), views: z.number().nullable().optional(), platform: z.string().optional() }).nullable().optional(),
      credits: z.number().nullable().optional(), kol: z.string().nullable().optional(), qc: z.string().optional(), team: z.array(z.string()).optional(), tags: z.array(z.string()).optional(),
      status: z.enum(['cho-duyet', 'da-duyet', 'da-dang']).optional(),
    }),
    (ctx, a) => { const it = addToLibrary(ctx, a); return { ok: true, id: it.id, xem: 'AIOS › /bluewind/factory' }; }),

  tool('bluewind_kol_ds',
    'Bluewind: hồ sơ KOL AI của thương hiệu (tên, tuổi, tính cách, giọng, câu cửa miệng, điều nên/không nên, khối mô tả khoá gương mặt appearanceLock, đường dẫn ảnh tham chiếu góc mặt/trang phục/bối cảnh). Đọc TRƯỚC khi tạo ảnh/video có KOL: chép nguyên appearanceLock vào prompt và đính ảnh tham chiếu để giữ mặt. Ảnh nằm trong bluewind-agentic-os/data/<đường dẫn>.',
    z.object({ id: z.string().optional() }),
    (ctx, a) => listKols(ctx).filter((k) => !a.id || k.id === a.id)),
];
