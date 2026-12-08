// Trả lời mô phỏng khi chưa có ANTHROPIC_API_KEY — viết theo Brand Brain, không bịa giá/khuyến mãi.
import type { AgentId } from "@/features/bluewind-studio/data/agents";
import { getDays, totals } from "./metrics";
import { money, fmt, int } from "./utils";

const has = (q: string, ...ks: string[]) => ks.some((k) => q.includes(k));

export function simReply(agent: AgentId, question: string): string {
  const q = question.toLowerCase();
  const days = getDays();
  const t7 = totals(days.slice(-8, -1));
  const today = days[days.length - 1];

  if (has(q, "độn đế", "don de"))
    return "Bluewind không gọi sản phẩm là “giày độn đế” (quy tắc R1). Cách nói đúng: “German Trainer có đế khoảng 4 cm, tôn dáng khoảng 3 cm — mang vào là thấy dáng khác.” Độ cao đế chỉ là công cụ tạo hiệu ứng tôn dáng, không phải định vị.";
  if (has(q, "bong đế", "bảo hành"))
    return "Chính sách bảo hành bong đế chưa được xác nhận nên agent không hứa (quy tắc R6). Khi khách hỏi, Mai (CSKH) ghi nhận và chuyển nhân viên trả lời.";
  if (has(q, "êm nhất", "không đau", "mọi bàn chân", "độc quyền"))
    return "Câu này overclaim (quy tắc R2). Thay bằng điều chứng minh được: “Lót EVA, mũi giày gập mềm, đi làm cả ngày vẫn ổn” — kèm wear-test thật.";
  if (has(q, "size", "cỡ", "chân"))
    return "German Trainer có size 35–40. Mình gợi ý đo chiều dài bàn chân vào buổi chiều rồi đối chiếu bảng size của model. Chân bè hoặc mu cao: dây buộc chỉnh được độ ôm ở mức thực tế, shop tư vấn theo số đo cụ thể. Chưa chắc size thì nhắn shop — Bluewind hỗ trợ đổi size lần đầu trong 7 ngày (Fit Guarantee).";
  if (has(q, "mưa", "ướt", "vệ sinh", "giặt"))
    return "Mũ giày là da lộn nên kỵ nước: tránh mưa lớn, không ngâm nước, không sấy nóng. Lỡ ướt thì thấm khô tự nhiên rồi chải lại bằng bàn chải da lộn.";
  if (has(q, "giá", "bao nhiêu tiền", "khuyến mãi", "giảm"))
    return "German Trainer nữ retro giá 699.000đ, 2 màu Be và Hồng, size 35–40. Khuyến mãi 12.12 chưa được xác nhận nên mình không nêu con số (quy tắc R5).";
  if (has(q, "doanh thu", "báo cáo", "hôm nay", "tuần"))
    return `Hôm nay tới giờ: ${money(today.revenue)} · ${int(today.orders)} đơn. 7 ngày qua: ${money(t7.revenue)}, ROAS blended ${fmt(t7.roas, 2)}x, CPA ${int(t7.cpa / 1000)}k. Video kéo đơn tốt nhất tuần là K7 Before/After (ROAS 6,8x). Việc cần anh/chị quyết: duyệt tăng ngân sách K7 lần 3 và nhập thêm German Trainer Hồng size 36–38 trước 12.12.`;
  if (has(q, "roas", "ads", "quảng cáo", "ngân sách"))
    return `ROAS blended 7 ngày ${fmt(t7.roas, 2)}x (chi ${money(t7.spend)}). TikTok Ads đang tốt nhất nhờ K7 và K3; Meta thấp hơn nên đã dời 5% ngân sách sang Shopee Ads. Luật tự động: tắt ad có CPA > 200k, tăng 20% khi ROAS > 4,5x trong 6 giờ.`;
  if (has(q, "đối thủ", "radar", "win", "trend", "viral"))
    return "Hôm nay Linh (nghiên cứu đối thủ) thấy 3 format đang lên: Before/After cạnh thước đo (+46%), Lookbook N ngày (+31%) và A/B “Be hay Hồng”. Sheii Height có video đo 3 đôi x5,2 trung bình kênh nhưng dùng chữ “độn đế” — Bluewind làm bản riêng theo trụ Tôn dáng, nói “tôn dáng khoảng 3 cm”.";
  if (has(q, "kịch bản", "video", "hook", "ý tưởng"))
    return "Gợi ý K18 (trụ Tôn dáng, 5 cảnh ~46s): Hook “Đồng nghiệp hỏi mình cao lên à — đây là lý do.” → cùng outfit đứng cạnh cửa phòng họp, trước/sau khi đổi giày, cùng góc máy → cận đế khoảng 4 cm → đi lại văn phòng → chốt 699.000đ, size 35–40, nhắn shop để tư vấn size. Đã qua Brand Guard: không “độn đế”, không body-shaming.";

  const generic: Record<AgentId, string> = {
    conductor: "Hôm nay đội 12 agent đang chạy dây chuyền 12.12: Script viết K14–K17, Studio render K12, Ads scale K7, Shop theo dõi size Hồng. Có 5 việc đang chờ anh/chị duyệt ở hàng phê duyệt.",
    radar: "Mình quét 19 kênh Dream 100 lúc 06:00, 412 video mới, 16 video vượt 3x trung bình kênh. Anh/chị muốn xem video win theo trụ nào?",
    brain: "Mình giữ Brand Brain: định vị tôn dáng, 5 trụ nội dung, 7 quy tắc cứng. Gửi mình một caption hoặc kịch bản, mình kiểm và sửa theo đúng giọng Bluewind.",
    script: "Mình viết kịch bản 5 cảnh 40–60 giây theo 5 trụ: Tôn dáng, Phối đồ, Êm cả ngày, Fit & Size, Transformation. Anh/chị muốn video cho trụ nào?",
    studio: "Mình đang render K12 đoạn 3/5 trên Kling 4.0. Prompt dùng 7 khối, khoá sản phẩm bằng ảnh thật nên giày giữ đúng da lộn, sao đục lỗ, logo BN, đế gum.",
    qc: "Mình kiểm 3 lớp trên file final: kỹ thuật (thời lượng, 9:16, H.264), hình ảnh (giày khớp ảnh thật, không chữ cháy), âm thanh (thoại đúng nguyên văn, −17 dB). 60 ngày qua 0 lỗi lọt ra ngoài.",
    ads: `ROAS blended 7 ngày ${fmt(t7.roas, 2)}x. Mình đang scale K7 trên TikTok và chờ duyệt tăng ngân sách lần 3.`,
    shop: "Tồn kho đồng bộ 3 sàn + POS mỗi 2 giờ. Cảnh báo: German Trainer Hồng size 37 còn 46 đôi, đủ bán khoảng 1,5 ngày.",
    care: "Mình trả lời Zalo OA, Messenger, Instagram DM trong ~38 giây, tư vấn size theo số đo chân và Fit Guarantee. Câu nào chưa có chính sách (bong đế) mình chuyển nhân viên.",
    live: "Live tối nay 20:00 “Phối đồ đi tiệc cuối năm”: 6 outfit, Be và Hồng, chỉ dùng giá 699.000đ, không thêm khuyến mãi chưa xác nhận.",
    koc: "Đang chạy 64 KOC 1m50–1m58. Mọi caption KOC qua Brand Guard trước khi đăng; tuần này chặn 1 bài dùng chữ “độn đế êm nhất”.",
    report: `Báo cáo 21:00 đang soạn: doanh thu hôm nay tới giờ ${money(today.revenue)}, ${int(today.orders)} đơn, ${today.videos} video mới.`,
  };
  return generic[agent];
}
