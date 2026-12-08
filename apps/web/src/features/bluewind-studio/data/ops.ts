import type { PillarId } from "./brand";
import type { AgentId } from "./agents";

// ===== Winning Video Radar =====
export type RadarVideo = {
  id: string;
  channel: string; // competitor id
  title: string;
  hook: string;
  pillar: PillarId;
  format: string;
  views24h: number;
  velocity: number; // view/giờ hiện tại
  multiplier: number; // x lần trung bình kênh
  postedAgo: string;
  duration: number;
  reason: string;
  thumb?: string; // chỉ video của Bluewind có ảnh thật
  window: "today" | "week";
  score: number;
};

export const RADAR: RadarVideo[] = [
  { id: "r1", channel: "bluewind", title: "K7 · Before/After cạnh thước đo", hook: "Người ta nói mang vào là thấy dáng khác. Nay mình kiểm chứng luôn.", pillar: "ton-dang", format: "Before/After thước đo", views24h: 412000, velocity: 21800, multiplier: 10.7, postedAgo: "19 giờ", duration: 46, reason: "Hook thách thức + bằng chứng đo được trong 3 giây đầu; cùng outfit, cùng góc nên bình luận tin. 38% người xem xem lại đoạn đổi giày.", thumb: "/media/thumb/k7-2.jpg", window: "today", score: 96 },
  { id: "r2", channel: "sheii", title: "Đổi 3 đôi, đo chiều cao từng đôi", hook: "Cao 1m50, mình thử 3 đôi xem đôi nào lên dáng nhất", pillar: "ton-dang", format: "Đo 3 đôi liên tiếp", views24h: 268000, velocity: 14100, multiplier: 5.2, postedAgo: "14 giờ", duration: 38, reason: "Format so sánh nhiều lựa chọn giữ người xem tới cuối để biết “đôi thắng”. Lỗ hổng: dùng từ “độn đế” — Bluewind không đi theo cách gọi này.", window: "today", score: 91 },
  { id: "r3", channel: "bluewind", title: "K6 · POV “Bạn 1m53…”", hook: "Lại là bài toán 1m53 đây.", pillar: "transformation", format: "POV / GRWM trend", views24h: 188000, velocity: 9600, multiplier: 4.9, postedAgo: "22 giờ", duration: 42, reason: "Nhập vai đúng tệp khách thấp người, giọng vui không tự ti; nhạc trend đang lên 3 ngày.", thumb: "/media/thumb/k6-2.jpg", window: "today", score: 88 },
  { id: "r4", channel: "shop-tang-cao", title: "Unbox giày tăng cao giá dưới 500k", hook: "Đôi này mà dưới 500k thì quá hời", pillar: "fit-size", format: "Unbox + giá", views24h: 231000, velocity: 11800, multiplier: 8.0, postedAgo: "16 giờ", duration: 29, reason: "Đánh vào giá, chốt bằng giỏ hàng ghim. Nhiều bình luận hỏi size và độ êm — khoảng trống cho nội dung Fit & Size của Bluewind.", window: "today", score: 84 },
  { id: "r5", channel: "kr-height", title: "Outfit công sở 5 ngày, 1 đôi sneaker", hook: "5 days, 5 office looks, 1 pair", pillar: "phoi-do", format: "Lookbook 5 ngày", views24h: 540000, velocity: 26400, multiplier: 4.0, postedAgo: "20 giờ", duration: 33, reason: "Nhịp cắt 1,2 giây/khung, chữ ngày ở góc trên; người xem lưu lại để tham khảo. Khớp K10 “7 ngày — 7 outfit”.", window: "today", score: 82 },
  { id: "r6", channel: "onitsuka", title: "Mexico 66 styling: váy dài + tất trắng", hook: "The only sneaker that works with a maxi skirt", pillar: "phoi-do", format: "Styling cận chân", views24h: 690000, velocity: 31200, multiplier: 3.3, postedAgo: "23 giờ", duration: 21, reason: "Góc thấp ngang cổ chân, ánh nắng chiều; xu hướng “retro sneaker + váy” đang lên — đúng chất German Trainer.", window: "today", score: 79 },
  { id: "r7", channel: "erosska", title: "Mẹo chọn size khi mua giày online", hook: "Mua giày online bị chật? Đo chân kiểu này", pillar: "fit-size", format: "Mẹo + màn hình xanh", views24h: 96000, velocity: 4700, multiplier: 6.2, postedAgo: "18 giờ", duration: 41, reason: "Nội dung giải quyết nỗi sợ mua sai size; lượt lưu cao gấp 4 lần trung bình. Bluewind có Fit Guarantee để nói mạnh hơn.", window: "today", score: 77 },
  { id: "r8", channel: "bluewind", title: "K1 · 1m55 đi làm 8 giờ", hook: "1m55 mang đôi này đi làm cả ngày, xem tối về chân mình nói gì.", pillar: "em-ca-ngay", format: "Wear-test mốc giờ", views24h: 74000, velocity: 3900, multiplier: 1.9, postedAgo: "1 ngày", duration: 47.5, reason: "Giữ chân tốt (xem hết 41%) nhưng hook chậm 1 giây; Thảo (biên kịch) đã đề xuất bản cắt hook 2 giây.", thumb: "/media/thumb/k1-1.jpg", window: "today", score: 71 },
  { id: "w1", channel: "adidas", title: "Samba vs Gazelle: đôi nào hợp bạn", hook: "Samba or Gazelle? Let your outfit decide", pillar: "phoi-do", format: "So sánh 2 lựa chọn", views24h: 1240000, velocity: 18500, multiplier: 3.3, postedAgo: "3 ngày", duration: 27, reason: "Format A/B tạo tranh luận ở bình luận. Áp dụng: “Be hay Hồng — outfit của bạn chọn”.", window: "week", score: 90 },
  { id: "w2", channel: "bluewind", title: "K3 · 1 đôi — 3 outfit", hook: "Một đôi giày, ba outfit khó. Xem nó cân được hết không.", pillar: "phoi-do", format: "3 outfit thách thức", views24h: 356000, velocity: 6200, multiplier: 9.3, postedAgo: "4 ngày", duration: 42, reason: "Kéo 2.140 bình luận chọn outfit; tỷ lệ chuyển đổi giỏ hàng 3,1% — cao nhất tuần.", thumb: "/media/thumb/k3-2.jpg", window: "week", score: 93 },
  { id: "w3", channel: "sheii", title: "Phản ứng người yêu khi mình cao hơn", hook: "Anh ấy không biết hôm nay mình mang giày gì", pillar: "transformation", format: "Reaction couple", views24h: 820000, velocity: 9800, multiplier: 15.8, postedAgo: "5 ngày", duration: 24, reason: "Cảm xúc + bất ngờ, chia sẻ cao. Bluewind có thể làm phiên bản “đồng nghiệp hỏi cao lên à?” mà không body-shaming.", window: "week", score: 88 },
  { id: "w4", channel: "cn-height", title: "Cắt đôi đế giày cho xem bên trong", hook: "What's inside this sneaker?", pillar: "fit-size", format: "Cắt đế / x-ray", views24h: 2100000, velocity: 22000, multiplier: 12.0, postedAgo: "4 ngày", duration: 19, reason: "Tò mò cấu tạo, giữ chân 92%. Bluewind chỉ nên nói “đế khoảng 4 cm, lót EVA” — không overclaim công nghệ.", window: "week", score: 86 },
  { id: "w5", channel: "bluewind", title: "K10 · 7 ngày — 7 outfit", hook: "Thử thách một tuần: bảy ngày, bảy outfit, mà chỉ một đôi giày.", pillar: "phoi-do", format: "Challenge 7 ngày", views24h: 241000, velocity: 3500, multiplier: 6.3, postedAgo: "6 ngày", duration: 47.5, reason: "Series kéo người xem quay lại; 18% lượt xem đến từ hồ sơ kênh.", thumb: "/media/thumb/k10-1.jpg", window: "week", score: 84 },
  { id: "w6", channel: "margiela", title: "GAT history in 30 seconds", hook: "This shoe was made for the army", pillar: "phoi-do", format: "Lịch sử sản phẩm", views24h: 410000, velocity: 4100, multiplier: 4.3, postedAgo: "6 ngày", duration: 31, reason: "Kể nguồn gốc German Trainer — Bluewind có thể kể “cảm hứng giày tập quân đội Đức” một cách trung thực.", window: "week", score: 80 },
  { id: "w7", channel: "juno", title: "Cao gót 7cm vs 9cm", hook: "Sự khác nhau của giày cao gót 7cm và 9cm", pillar: "ton-dang", format: "So sánh độ cao", views24h: 205000, velocity: 2400, multiplier: 5.0, postedAgo: "5 ngày", duration: 26, reason: "Tệp khách cao gót đang tìm lựa chọn êm hơn — góc “tôn dáng không cần cao gót” của Bluewind đánh trúng.", window: "week", score: 78 },
  { id: "w8", channel: "bluewind", title: "K8 · Đi mưa thì sao?", hook: "Câu mình được hỏi nhiều nhất: đôi Hồng da lộn này lỡ đi mưa thì sao?", pillar: "fit-size", format: "Hỏi đáp chăm sóc", views24h: 128000, velocity: 1900, multiplier: 3.3, postedAgo: "5 ngày", duration: 46, reason: "Nói thật “da lộn kỵ nước” làm tăng niềm tin; tỷ lệ hoàn đơn nhóm xem video này thấp hơn 22%.", thumb: "/media/thumb/k8-1.jpg", window: "week", score: 76 },
];

export const HOOK_PATTERNS = [
  { pattern: "Kiểm chứng bằng thước đo / con số", example: "“Nay mình đứng cạnh thước đo, kiểm chứng luôn.”", uses: 48, winRate: 34, trend: 41 },
  { pattern: "Bài toán chiều cao cụ thể (1m53, 1m55)", example: "“Lại là bài toán 1m53 đây.”", uses: 37, winRate: 29, trend: 28 },
  { pattern: "1 đôi — N outfit", example: "“Một đôi giày, ba outfit khó.”", uses: 52, winRate: 26, trend: 19 },
  { pattern: "Câu hỏi khách hỏi nhiều nhất", example: "“Lỡ đi mưa thì sao?”", uses: 29, winRate: 22, trend: 12 },
  { pattern: "A hay B? (Be hay Hồng)", example: "“Samba or Gazelle? Let your outfit decide”", uses: 33, winRate: 21, trend: 24 },
  { pattern: "Mốc giờ trong ngày (8 tiếng)", example: "“Đi làm cả ngày, tối về chân nói gì.”", uses: 26, winRate: 18, trend: 6 },
  { pattern: "Giá sốc mở đầu", example: "“Dưới 500k thì quá hời”", uses: 61, winRate: 11, trend: -8 },
];

export const FORMATS = [
  { name: "Before/After cạnh thước đo", share: 18, trend: 46 },
  { name: "Lookbook N ngày", share: 15, trend: 31 },
  { name: "POV / GRWM", share: 14, trend: 22 },
  { name: "Unbox + 5 câu hỏi", share: 12, trend: 9 },
  { name: "Reaction / bất ngờ", share: 9, trend: 27 },
  { name: "Macro chất liệu", share: 8, trend: -4 },
];

// ===== Video Bluewind đã đăng (creative leaderboard) — số mô phỏng 30 ngày =====
export type Creative = { id: string; name: string; thumb: string; pillar: PillarId; views: number; ctr: number; spend: number; orders: number; revenue: number; status: "scale" | "giữ" | "tắt" };
export const CREATIVES: Creative[] = [
  { id: "k7", name: "K7 · Before/After thước đo", thumb: "/media/thumb/k7-2.jpg", pillar: "ton-dang", views: 1860000, ctr: 2.9, spend: 96_400_000, orders: 912, revenue: 652_000_000, status: "scale" },
  { id: "k3", name: "K3 · 1 đôi — 3 outfit", thumb: "/media/thumb/k3-2.jpg", pillar: "phoi-do", views: 1420000, ctr: 2.6, spend: 78_200_000, orders: 668, revenue: 476_000_000, status: "scale" },
  { id: "k11", name: "K11 · Văn phòng → buổi tối", thumb: "/media/thumb/k11-veo31.jpg", pillar: "em-ca-ngay", views: 980000, ctr: 2.2, spend: 61_500_000, orders: 421, revenue: 301_000_000, status: "giữ" },
  { id: "k6", name: "K6 · POV “Bạn 1m53…”", thumb: "/media/thumb/k6-2.jpg", pillar: "transformation", views: 1150000, ctr: 2.0, spend: 54_800_000, orders: 377, revenue: 268_000_000, status: "scale" },
  { id: "k10", name: "K10 · 7 ngày — 7 outfit", thumb: "/media/thumb/k10-1.jpg", pillar: "phoi-do", views: 760000, ctr: 1.9, spend: 42_100_000, orders: 263, revenue: 187_000_000, status: "giữ" },
  { id: "k4", name: "K4 · Unboxing 5 câu hỏi", thumb: "/media/thumb/k4-2.jpg", pillar: "fit-size", views: 540000, ctr: 1.7, spend: 35_600_000, orders: 198, revenue: 141_000_000, status: "giữ" },
  { id: "k1", name: "K1 · 1m55 đi làm 8 giờ", thumb: "/media/thumb/k1-1.jpg", pillar: "em-ca-ngay", views: 610000, ctr: 1.5, spend: 33_900_000, orders: 162, revenue: 116_000_000, status: "giữ" },
  { id: "k5", name: "K5 · 10.000 bước Đà Lạt", thumb: "/media/thumb/k5-1.jpg", pillar: "em-ca-ngay", views: 420000, ctr: 1.3, spend: 24_700_000, orders: 97, revenue: 69_000_000, status: "tắt" },
];

export const AUTO_RULES = [
  { id: "a1", on: true, name: "Tắt ad khi CPA vượt ngưỡng", cond: "CPA của ad > 200.000đ sau 2.000 lượt hiển thị", action: "Tạm dừng ad, báo Tuấn (quảng cáo)", fired: 14 },
  { id: "a2", on: true, name: "Tăng ngân sách khi ROAS tốt", cond: "ROAS > 4,5x trong 6 giờ liên tục", action: "Tăng 20% ngân sách (tối đa 2 lần/ngày)", fired: 22 },
  { id: "a3", on: true, name: "Clone creative thắng sang sàn", cond: "Video có CTR > 2,5% trên TikTok", action: "Tạo bản cho Shopee Ads + Meta Reels", fired: 6 },
  { id: "a4", on: true, name: "Ngừng quảng cáo size hết hàng", cond: "Tồn size < 20 đôi", action: "Loại size khỏi catalog ads, báo Hải (sàn & kho)", fired: 3 },
  { id: "a5", on: false, name: "Giờ vàng livestream", cond: "Đang live & GMV/giờ > 6 tr", action: "Đẩy ngân sách Live Shopping +30%", fired: 0 },
];

// ===== Phê duyệt =====
export type Approval = { id: string; agent: AgentId; type: string; title: string; detail: string; impact: string; risk?: string; thumb?: string };
export const APPROVALS: Approval[] = [
  { id: "ap1", agent: "ads", type: "Ngân sách", title: "Tăng ngân sách K7 Before/After thêm 20%", detail: "ROAS 6 giờ qua 5,8x trên TikTok Ads (ngưỡng tự động 4,5x). Đã tự tăng 2 lần hôm nay nên cần CEO duyệt lần 3.", impact: "+4,2 tr chi/ngày · dự kiến +18 tr doanh thu", thumb: "/media/thumb/k7-2.jpg" },
  { id: "ap2", agent: "studio", type: "Video", title: "Duyệt K12 “Be hay Hồng — outfit chọn giúp”", detail: "Clone format A/B từ radar (adidas Samba vs Gazelle). QC 3 lớp đạt, giày khớp ảnh thật, không chữ cháy.", impact: "Lịch đăng 20:30 hôm nay", thumb: "/media/thumb/k3-1.jpg" },
  { id: "ap3", agent: "brain", type: "Brand Guard", title: "Caption KOC bị chặn: “giày độn đế êm nhất”", detail: "Vi phạm R1 (không gọi “độn đế”) và R2 (overclaim “êm nhất”). Đề xuất sửa: “Đế khoảng 4 cm, tôn dáng khoảng 3 cm, đi làm cả ngày vẫn ổn.”", impact: "Bài KOC @linh.dailyfit dời 1 giờ", risk: "Vi phạm quy tắc cứng" },
  { id: "ap4", agent: "shop", type: "Tồn kho", title: "Nhập thêm 300 đôi German Trainer Hồng size 36–38", detail: "Size 37 Hồng còn 46 đôi; tốc độ bán 31 đôi/ngày → hết trong ~1,5 ngày, trước 12.12.", impact: "Tránh mất ~120 đơn trong tuần 12.12" },
  { id: "ap5", agent: "live", type: "Livestream", title: "Kịch bản live 20:00 “Phối đồ đi tiệc cuối năm”", detail: "6 outfit, 2 màu Be/Hồng, khung giờ 20:00–21:30. Chỉ dùng giá 699.000đ, không thêm khuyến mãi chưa xác nhận.", impact: "Dự kiến GMV 15–22 tr" },
];

// ===== Feed hoạt động agent (phát lần lượt như realtime) =====
export const FEED: { agent: AgentId; text: string; tone?: "win" | "warn" | "info" }[] = [
  { agent: "radar", text: "Phát hiện video win mới của Sheii Height: 14.100 view/giờ (x5,2 trung bình kênh)", tone: "win" },
  { agent: "script", text: "Viết xong kịch bản K14 “Đi tiệc cuối năm không cao gót” — 5 cảnh, 48 giây", tone: "info" },
  { agent: "brain", text: "Chặn 1 caption KOC chứa “độn đế” — đã gửi bản sửa", tone: "warn" },
  { agent: "studio", text: "Render xong đoạn 3/5 của K12 trên Kling 4.0 (6 phút 41 giây)", tone: "info" },
  { agent: "ads", text: "ROAS K7 trên TikTok đạt 5,8x — tự tăng ngân sách 20%", tone: "win" },
  { agent: "care", text: "Chốt 3 đơn qua Zalo OA sau khi tư vấn size theo số đo chân", tone: "win" },
  { agent: "shop", text: "Đồng bộ tồn kho 3 sàn + POS: khớp 100%, 2 size Hồng dưới ngưỡng", tone: "warn" },
  { agent: "qc", text: "QC lớp 2 K11: khuôn mặt, trang phục, logo BN khớp ở 15 mốc khung hình", tone: "info" },
  { agent: "radar", text: "Format “Lookbook N ngày” tăng 31% tuần này — gợi ý Thảo (biên kịch) làm K15", tone: "info" },
  { agent: "ads", text: "Tắt 1 ad Meta CPA 236k (> ngưỡng 200k)", tone: "warn" },
  { agent: "report", text: "Báo cáo trưa đã gửi Telegram cho CEO", tone: "info" },
  { agent: "live", text: "Đặt lịch live 20:00 trên TikTok + Shopee, đẩy thông báo cho 12.400 follower", tone: "info" },
  { agent: "conductor", text: "Giao K15 cho Thảo (biên kịch), hạn 16:00", tone: "info" },
  { agent: "studio", text: "Nối final K12 (47,5 giây) — chuyển Lan (kiểm định video)", tone: "info" },
  { agent: "care", text: "Khách hỏi bảo hành bong đế → chuyển nhân viên (chưa có chính sách)", tone: "warn" },
  { agent: "radar", text: "Video K3 của Bluewind vượt 350.000 view, x9,3 trung bình kênh", tone: "win" },
  { agent: "ads", text: "Clone K3 sang Shopee Ads (CTR TikTok 2,6% > ngưỡng 2,5%)", tone: "info" },
  { agent: "shop", text: "TikTok Shop: 27 đơn mới trong 30 phút qua", tone: "win" },
];

// ===== Nhật ký chạy =====
export const RUN_LOG: { time: string; agent: AgentId; action: string; result: string; ms: number; ok: boolean }[] = [
  { time: "14:32", agent: "studio", action: "render_clip · K12 đoạn 3 · kling-4.0", result: "OK · 1080×1920 · 10,0s", ms: 401200, ok: true },
  { time: "14:28", agent: "care", action: "reply · Zalo OA · tư vấn size", result: "Chốt đơn #BW-24811 (size 37 Be)", ms: 2300, ok: true },
  { time: "14:15", agent: "ads", action: "adjust_budget · TikTok · K7", result: "+20% → 5,04 tr/ngày", ms: 860, ok: true },
  { time: "14:02", agent: "brain", action: "guard_check · 23 caption", result: "22 đạt · 1 chặn (R1, R2)", ms: 5400, ok: true },
  { time: "13:47", agent: "qc", action: "qc_layer_3 · K11 · volumedetect", result: "mean −16,8 dB · peak −1,9 dB", ms: 12800, ok: true },
  { time: "13:30", agent: "studio", action: "render_clip · K12 đoạn 2 · seedance", result: "Lỗi: khung ngang 1152×768 → pad nền mờ 9:16", ms: 188000, ok: false },
  { time: "12:00", agent: "report", action: "send_report · Telegram", result: "Báo cáo trưa · 14 mục", ms: 3100, ok: true },
  { time: "11:20", agent: "script", action: "write_script · K14", result: "5 cảnh · 48 giây · trụ Phối đồ", ms: 41000, ok: true },
  { time: "09:00", agent: "script", action: "batch_scripts · 6 kịch bản", result: "6/6 qua Brand Guard", ms: 236000, ok: true },
  { time: "07:30", agent: "ads", action: "overnight_review · 4 nền tảng", result: "Tắt 2 ad CPA cao", ms: 9200, ok: true },
  { time: "06:00", agent: "radar", action: "scan_dream100 · 19 kênh", result: "412 video mới · 16 video win", ms: 252000, ok: true },
];

// ===== Kanban AI Video Factory =====
export const KANBAN: { step: number; cards: { id: string; title: string; color: "Be" | "Hồng"; pillar: PillarId; model?: string; progress?: number; flag?: string }[] }[] = [
  { step: 1, cards: [{ id: "k16", title: "K16 · Đồng nghiệp hỏi “cao lên à?”", color: "Be", pillar: "transformation" }, { id: "k17", title: "K17 · Be hay Hồng cho tiệc cuối năm", color: "Hồng", pillar: "phoi-do" }] },
  { step: 2, cards: [{ id: "k15", title: "K15 · Lookbook 5 ngày công sở", color: "Be", pillar: "phoi-do", progress: 60 }, { id: "k14", title: "K14 · Đi tiệc không cao gót", color: "Hồng", pillar: "phoi-do", progress: 100 }] },
  { step: 3, cards: [{ id: "k13", title: "K13 · Đo size tại nhà 60 giây", color: "Hồng", pillar: "fit-size", progress: 80 }] },
  { step: 4, cards: [{ id: "k12", title: "K12 · Be hay Hồng — outfit chọn", color: "Be", pillar: "phoi-do", model: "Kling 4.0", progress: 60 }, { id: "k12b", title: "K12-B · bản Seedance", color: "Hồng", pillar: "phoi-do", model: "Seedance", progress: 40 }] },
  { step: 5, cards: [{ id: "k12c", title: "K12 · đoạn 2 ra ngang", color: "Be", pillar: "phoi-do", model: "Seedance", flag: "Pad nền mờ 9:16" }] },
  { step: 6, cards: [{ id: "k11b", title: "K11 · bản nhanh 33,5s", color: "Be", pillar: "em-ca-ngay", model: "Veo 3.1", progress: 100 }] },
  { step: 7, cards: [{ id: "k11", title: "K11 · Văn phòng → buổi tối", color: "Be", pillar: "em-ca-ngay", model: "Veo 3.1", progress: 66 }] },
  { step: 8, cards: [{ id: "k10", title: "K10 · 7 ngày — 7 outfit", color: "Hồng", pillar: "phoi-do" }, { id: "k9", title: "K9 · Quà đi làm", color: "Be", pillar: "fit-size" }, { id: "k8", title: "K8 · Đi mưa thì sao?", color: "Hồng", pillar: "fit-size" }] },
];
