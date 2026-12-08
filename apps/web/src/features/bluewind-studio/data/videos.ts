import type { PillarId } from "./brand";

// 10 kịch bản/video thành phẩm K1–K10 (playbook mục 1.3 + Phần 3). Ảnh là 3 khung trích từ video final.
export type Script = {
  id: string;
  code: string;
  color: "Be" | "Hồng";
  concept: string;
  title: string;
  angle: string;
  hook: string;
  duration: number;
  voice: "Từ prompt" | "Thuyết minh daily";
  pillar: PillarId;
  file: string;
  notion: string;
  stills: string[];
};

const st = (k: number) => [1, 2, 3].map((i) => `/media/thumb/k${k}-${i}.jpg`);

export const SCRIPTS: Script[] = [
  { id: "k1", code: "K1 / A1", color: "Be", concept: "Review wear-test", title: "1m55 đi làm 8 giờ", angle: "Chứng minh êm cả ngày bằng 1 ngày làm việc thật", hook: "1m55 mang đôi này đi làm cả ngày, xem tối về chân mình nói gì.", duration: 47.5, voice: "Từ prompt", pillar: "em-ca-ngay", file: "bluewind-a1-be-review-final.mp4", notion: "https://app.notion.com/p/428c405dc6548143b880f11bdacb6ad1", stills: st(1) },
  { id: "k2", code: "K2 / A2", color: "Be", concept: "Kể chuyện", title: "Suýt đi cao gót tới buổi thuyết trình", angle: "Cảm xúc tự tin: bỏ cao gót vẫn thanh lịch", hook: "Đi đôi cao gót đó cả ngày, chiều nay chân cậu sưng là chắc.", duration: 47.5, voice: "Từ prompt", pillar: "transformation", file: "bluewind-a2-be-story-final.mp4", notion: "https://app.notion.com/p/428c405dc654819bb4d4dc555f578c7d", stills: st(2) },
  { id: "k3", code: "K3 / A3", color: "Be", concept: "Phối đồ", title: "1 đôi — 3 outfit", angle: "Một đôi cân 3 phong cách + kéo bình luận chọn outfit", hook: "Một đôi giày, ba outfit khó. Xem nó cân được hết không.", duration: 42, voice: "Thuyết minh daily", pillar: "phoi-do", file: "bluewind-a3-be-styling-final.mp4", notion: "https://app.notion.com/p/428c405dc654817f8f44fe4a2be46b0e", stills: st(3) },
  { id: "k4", code: "K4 / B1", color: "Hồng", concept: "Review unboxing", title: "5 câu hỏi trước khi mua", angle: "Giải 5 băn khoăn: chất liệu, keo, đế, size, vệ sinh", hook: "Trước khi mua đôi Hồng này, mình cũng lăn tăn đúng năm điều.", duration: 47.5, voice: "Thuyết minh daily", pillar: "fit-size", file: "bluewind-b1-pink-unbox-final.mp4", notion: "https://app.notion.com/p/428c405dc6548110a02adea55d388240", stills: st(4) },
  { id: "k5", code: "K5 / B2", color: "Hồng", concept: "Vlog du lịch", title: "10.000 bước ở Đà Lạt", angle: "Đi bộ cả ngày khi du lịch vẫn ổn", hook: "Đà Lạt toàn dốc, mà mình chỉ mang đúng một đôi giày — đôi Hồng này.", duration: 47.5, voice: "Thuyết minh daily", pillar: "em-ca-ngay", file: "bluewind-b2-pink-travel-final.mp4", notion: "https://app.notion.com/p/428c405dc654813bbc8ff9067fb561f9", stills: st(5) },
  { id: "k6", code: "K6 / B3", color: "Hồng", concept: "Trend POV / GRWM", title: "Bạn 1m53…", angle: "Bắt trend biến hình, tệp khách thấp người", hook: "Lại là bài toán 1m53 đây.", duration: 42, voice: "Từ prompt", pillar: "transformation", file: "bluewind-b3-pink-pov-final.mp4", notion: "https://app.notion.com/p/428c405dc6548132bda6e18515259b79", stills: st(6) },
  { id: "k7", code: "K7", color: "Be", concept: "Before/After", title: "Đứng cạnh thước đo", angle: "Chứng minh tôn dáng bằng thước đo, không nói suông", hook: "Người ta nói mang vào là thấy dáng khác. Nay mình đứng cạnh thước đo, kiểm chứng luôn.", duration: 46, voice: "Từ prompt", pillar: "ton-dang", file: "bluewind-k7-be-before-after-final.mp4", notion: "https://app.notion.com/p/428c405dc65481fb838ad48b012acf41", stills: st(7) },
  { id: "k8", code: "K8", color: "Hồng", concept: "Chăm sóc da lộn", title: "Đi mưa thì sao?", angle: "Nỗi lo da lộn khó giữ — hướng dẫn chăm sóc thật", hook: "Câu mình được hỏi nhiều nhất: đôi Hồng da lộn này lỡ đi mưa thì sao?", duration: 46, voice: "Thuyết minh daily", pillar: "fit-size", file: "bluewind-k8-pink-suede-care-final.mp4", notion: "https://app.notion.com/p/428c405dc65481a0a8a0f89d117210e2", stills: st(8) },
  { id: "k9", code: "K9", color: "Be", concept: "Quà tặng", title: "Đôi giày đầu tiên đi làm", angle: "Mua để tặng: cảm xúc + Fit Guarantee đổi size", hook: "Ngày mai em mình đi làm buổi đầu tiên. Mình giấu món này từ hôm qua.", duration: 47, voice: "Từ prompt", pillar: "fit-size", file: "bluewind-k9-be-gift-final.mp4", notion: "https://app.notion.com/p/428c405dc654810fb59cf31614013673", stills: st(9) },
  { id: "k10", code: "K10", color: "Hồng", concept: "Challenge", title: "7 ngày — 7 outfit", angle: "Độ bền + độ dễ phối qua 7 ngày liên tiếp", hook: "Thử thách một tuần: bảy ngày, bảy outfit, mà chỉ một đôi giày.", duration: 47.5, voice: "Thuyết minh daily", pillar: "phoi-do", file: "bluewind-k10-pink-7day-challenge-final.mp4", notion: "https://app.notion.com/p/428c405dc65481969e6fea463e8b2f4c", stills: st(10) },
];

// Video AI đã render thật (nén 720p cho web) — chạy được ngay trong demo.
export type Clip = { id: string; title: string; model: string; duration: number; note: string; src: string; poster: string };
const c = (id: string, title: string, model: string, duration: number, note: string): Clip => ({
  id, title, model, duration, note, src: `/media/video/${id}.mp4`, poster: `/media/thumb/${id}.jpg`,
});
export const CLIPS: Clip[] = [
  c("k11-veo31", "K11 · Be · Văn phòng → buổi tối", "Veo 3.1", 42, "Ad hoàn chỉnh có thoại + phụ đề dựng"),
  c("k11-veo31-nhanh", "K11 · bản nhanh 33s", "Veo 3.1", 33.5, "Bản cắt nhịp nhanh cho Ads"),
  c("magi2", "1 ngày sáng → tối, 1 cú máy", "MAGI-2", 30, "Lifestyle 1 take có lời"),
  c("kling40", "Show chất liệu, macro 360°", "Kling 4.0", 30, "Hero sản phẩm, không lời"),
  c("wan30", "Review UGC quay điện thoại", "WAN 3.0", 30, "Giống người review thật nhất"),
  c("grok15", "Storytelling cảm xúc 3 cảnh", "Grok Imagine 1.5", 45, "Rẻ nhất, ghép 3 × 15s"),
  c("veo3", "Kể chuyện: tạm biệt cao gót", "Veo 3", 49, "Storytelling nỗi đau cao gót"),
  c("veo31", "Hook: muốn cao mà không cao gót", "Veo 3.1", 30, "Nhiều góc, nhân vật ổn định"),
  c("seedance", "Be vs Hồng trước gương", "Seedance", 30, "Chuyển động mượt, giá mềm"),
  c("seedance-b", "Nói thẳng camera kiểu UGC", "Seedance", 30, "Thoại tự nhiên"),
  c("seedance-c", "Unboxing giấy nến", "Seedance", 30, "Bản 480p thử nhanh"),
  c("muse", "Cầm đôi Hồng review", "Muse", 55, "Thoại dài, cảnh đời thường"),
  c("muse-b", "Đứng cạnh thước đo", "Muse", 45, "Before/After chiều cao"),
  c("grok-a", "Grok · cảnh 1", "Grok Imagine 1.5", 15, "Đoạn 15s"),
];

// So sánh model — Kling / Grok / MAGI-2 / Veo / WAN lấy từ SO-SANH.md (thử nội bộ 04/12/2026).
// Seedance, Muse, Veo 3 chấm theo bản thử trong thư viện video AI.
export type ModelRow = {
  model: string; clip: string; productMatch: number; motion: number; vnSpeech: string; perRun: string;
  cost30s: number; costLabel: string; render: string; renderMin: number; best: string; source: "SO-SANH" | "thư viện";
};
export const MODELS: ModelRow[] = [
  { model: "Veo 3.1", clip: "veo31", productMatch: 9, motion: 9.2, vnSpeech: "Voice ghép sau + phụ đề", perRun: "8s/clip", cost30s: 0, costLabel: "Gói Google AI", render: "~4 phút/clip", renderMin: 4, best: "Ad hoàn chỉnh có thoại", source: "SO-SANH" },
  { model: "Veo 3", clip: "veo3", productMatch: 8.4, motion: 8.6, vnSpeech: "Voice ghép sau", perRun: "8s/clip", cost30s: 0, costLabel: "Gói Google AI", render: "~4 phút/clip", renderMin: 4, best: "Bản nháp concept", source: "thư viện" },
  { model: "Kling 4.0", clip: "kling40", productMatch: 9.5, motion: 9.4, vnSpeech: "Không lời (nhạc + SFX)", perRun: "30s", cost30s: 81000, costLabel: "81.000 credit", render: "~6,7 phút", renderMin: 6.7, best: "Hero sản phẩm, chất liệu", source: "SO-SANH" },
  { model: "Seedance", clip: "seedance", productMatch: 8.6, motion: 8.8, vnSpeech: "Thuyết minh ghép sau", perRun: "10s", cost30s: 45000, costLabel: "~45.000 credit", render: "~3 phút", renderMin: 3, best: "Before/After, unboxing", source: "thư viện" },
  { model: "WAN 3.0", clip: "wan30", productMatch: 9, motion: 8.7, vnSpeech: "4/4 câu đúng", perRun: "30s", cost30s: 99000, costLabel: "99.000 credit", render: "~27 phút", renderMin: 27, best: "Review UGC thật", source: "SO-SANH" },
  { model: "MAGI-2", clip: "magi2", productMatch: 8.5, motion: 8, vnSpeech: "2/4 câu sai dấu", perRun: "30s", cost30s: 56250, costLabel: "56.250 credit", render: "~6 phút", renderMin: 6, best: "Lifestyle 1 take", source: "SO-SANH" },
  { model: "Muse", clip: "muse", productMatch: 8.2, motion: 8.3, vnSpeech: "Thoại dài ổn", perRun: "~15s", cost30s: 52000, costLabel: "~52.000 credit", render: "~5 phút", renderMin: 5, best: "Đời thường, thoại dài", source: "thư viện" },
  { model: "Grok Imagine 1.5", clip: "grok15", productMatch: 8, motion: 8.1, vnSpeech: "2/2 câu đúng", perRun: "15s", cost30s: 36000, costLabel: "36.000 credit", render: "~3 phút", renderMin: 3, best: "Phim cảm xúc, rẻ nhất", source: "SO-SANH" },
];
