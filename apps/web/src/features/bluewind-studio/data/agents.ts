// [BW] 12 nhân sự AI mô phỏng của Bluewind: tên tiếng Việt, chức danh, trách nhiệm cụ thể (thay bộ tên tiếng Anh "Wind …" cũ).
import type { LucideIcon } from "lucide-react";
import { Radar, Brain, PenLine, Clapperboard, ShieldCheck, Megaphone, Store, MessagesSquare, Radio, FileBarChart, Workflow, Users } from "lucide-react";

export type AgentId =
  | "conductor" | "radar" | "brain" | "script" | "studio" | "qc" | "ads" | "shop" | "care" | "live" | "koc" | "report";

export type Agent = {
  id: AgentId;
  /** Tên người (tiếng Việt). */
  name: string;
  /** Chức danh. */
  title: string;
  /** Trách nhiệm chính, một câu. */
  role: string;
  /** Việc cụ thể phụ trách. */
  duties: string[];
  icon: LucideIcon;
  hue: string;
  kpis: { label: string; value: string; good?: boolean }[];
  status: "running" | "idle" | "waiting";
  task: string;
  skills: string[];
  tools: string[];
  routine?: string;
  reportsTo?: AgentId;
};

export const AGENTS: Agent[] = [
  { id: "conductor", name: "Bảo", title: "Trưởng điều phối", role: "Chia việc hằng ngày cho cả đội, giữ hạn, báo CEO việc trễ", duties: ["Sáng 07:30 chia việc trong ngày cho từng người, kèm hạn chót", "Theo dõi tiến độ dây chuyền video và việc bán hàng, nhắc người trễ hạn", "Gom việc vượt ngưỡng (ngân sách, giá, nội dung nhạy cảm) gửi CEO duyệt"], icon: Workflow, hue: "#EA580C", status: "running", task: "Chia lịch sản xuất 12.12 cho Thảo, Hưng, Tuấn", kpis: [{ label: "Việc giao hôm nay", value: "64" }, { label: "Đúng hạn", value: "97%", good: true }], skills: ["bao-cao-ceo"], tools: ["Lịch", "Kanban", "Telegram"] },
  { id: "radar", name: "Linh", title: "Chuyên viên nghiên cứu đối thủ", role: "06:00 quét 19 kênh Dream 100, chấm điểm video đang win", duties: ["06:00 quét 19 kênh đối thủ và KOC trong Dream 100", "Chấm điểm win cho video mới: tốc độ view, hệ số vượt trung bình kênh, độ khớp brand", "Gửi top 8 video kèm lý do win cho Thảo (biên kịch)"], icon: Radar, hue: "#C2410C", status: "running", task: "Quét 19 kênh · 412 video mới trong 24h", kpis: [{ label: "Video win phát hiện (30 ngày)", value: "186" }, { label: "Độ chính xác dự báo", value: "78%", good: true }], skills: ["winning-video-radar", "phan-tich-video-win"], tools: ["TikTok", "Facebook Ads Library", "Shopee"], routine: "06:00 hằng ngày", reportsTo: "conductor" },
  { id: "brain", name: "Ngọc", title: "Kiểm duyệt thương hiệu", role: "Giữ Brand Brain, chặn nội dung vi phạm R1–R7 trước khi đăng", duties: ["Kiểm mọi caption, kịch bản, bài KOC theo 7 quy tắc cứng R1–R7", "Chặn và gợi ý câu sửa khi có vi phạm (độn đế, overclaim, body-shaming…)", "Cập nhật Brand Brain khi CEO chốt thông điệp mới"], icon: Brain, hue: "#2563EB", status: "running", task: "Kiểm 23 caption + 6 kịch bản trước khi đăng", kpis: [{ label: "Nội dung qua kiểm", value: "96,4%", good: true }, { label: "Vi phạm chặn (60 ngày)", value: "41" }], skills: ["brand-guard-bluewind"], tools: ["Brand Brain", "Quy tắc cứng"], reportsTo: "conductor" },
  { id: "script", name: "Thảo", title: "Biên kịch video", role: "Viết kịch bản 5 cảnh 40–60 giây theo 5 trụ nội dung", duties: ["Mỗi sáng viết 6 kịch bản từ video win Linh gửi", "Bám 5 trụ nội dung và hook 3 giây đầu", "Chuyển kịch bản qua Ngọc kiểm thương hiệu rồi giao Hưng dựng"], icon: PenLine, hue: "#0891B2", status: "running", task: "Viết K14 “Đi tiệc cuối năm không cao gót” (Phối đồ)", kpis: [{ label: "Kịch bản/ngày", value: "6,2" }, { label: "Tỷ lệ duyệt", value: "84%", good: true }], skills: ["viet-kich-ban-giay-5-canh"], tools: ["Brand Brain", "Radar"], reportsTo: "conductor" },
  { id: "studio", name: "Hưng", title: "Kỹ thuật viên dựng video AI", role: "Viết prompt 7 khối, render Veo/Kling/Seedance, ghép bản final", duties: ["Viết prompt 7 khối có khoá sản phẩm German Trainer", "Chọn công cụ render (Veo, Kling, Seedance) theo cảnh và chi phí", "Ghép, lồng tiếng, phụ đề thành bản final, chuyển Lan kiểm"], icon: Clapperboard, hue: "#EA580C", status: "running", task: "Render K12 · đoạn 3/5 trên Kling 4.0", kpis: [{ label: "Video/tuần", value: "21" }, { label: "Chi phí/video", value: "182k", good: true }], skills: ["prompt-7-khoi-khoa-san-pham"], tools: ["Veo 3.1", "Kling 4.0", "Seedance", "ffmpeg"], reportsTo: "conductor" },
  { id: "qc", name: "Lan", title: "Kiểm định chất lượng video", role: "Kiểm 3 lớp sản phẩm, phụ đề, âm thanh trước khi xuất", duties: ["Lớp 1: giày đúng mẫu, đúng màu, logo rõ trong từng cảnh", "Lớp 2: phụ đề đúng chính tả, không lệch tiếng", "Lớp 3: âm thanh không vỡ, không khoảng lặng; lỗi thì trả Hưng làm lại"], icon: ShieldCheck, hue: "#15803D", status: "waiting", task: "Chờ file final K12 để QC lớp 2", kpis: [{ label: "Lỗi lọt ra ngoài", value: "0", good: true }, { label: "Đoạn bắt làm lại", value: "37" }], skills: ["qc-video-giay"], tools: ["ffmpeg", "Whisper", "freezedetect"], reportsTo: "studio" },
  { id: "ads", name: "Tuấn", title: "Chuyên viên quảng cáo", role: "Lên camp, test creative, giữ ROAS và nhịp ngân sách", duties: ["Lên camp TikTok, Meta, Shopee, Google Ads cho video đã duyệt", "Mỗi 2 giờ kiểm ROAS/CPA, tắt ad lỗ, tăng ngân sách mẫu thắng", "Tăng ngân sách vượt hạn mức thì gửi CEO duyệt trước"], icon: Megaphone, hue: "#D97706", status: "running", task: "Scale K7 Before/After +20% trên TikTok Ads", kpis: [{ label: "ROAS blended 7 ngày", value: "4,4x", good: true }, { label: "CPA blended", value: "162k" }], skills: ["toi-uu-ads-giay"], tools: ["TikTok Ads", "Meta Ads", "Shopee Ads", "Google Ads"], routine: "Mỗi 2 giờ", reportsTo: "conductor" },
  { id: "shop", name: "Hải", title: "Quản lý sàn & kho", role: "Đồng bộ đơn 3 sàn và POS, theo dõi tồn theo size, đề xuất nhập", duties: ["Mỗi 2 giờ đồng bộ đơn và tồn TikTok Shop, Shopee, Lazada, POS", "Cảnh báo size sắp hết theo tốc độ bán, đề xuất số lượng nhập", "Báo Tuấn tắt quảng cáo size hết hàng"], icon: Store, hue: "#4F46E5", status: "running", task: "Cảnh báo size 37 Hồng còn 46 đôi — đề xuất nhập", kpis: [{ label: "Tỷ lệ hết size", value: "1,8%", good: true }, { label: "Đơn đồng bộ/ngày", value: "~180" }], skills: ["toi-uu-ads-giay"], tools: ["TikTok Shop", "Shopee", "Lazada", "POS"], reportsTo: "conductor" },
  { id: "care", name: "Mai", title: "Chuyên viên chăm sóc khách hàng", role: "Trả lời Zalo/Messenger, tư vấn size Fit Guarantee, chốt đơn", duties: ["Trả lời tin Zalo OA, Zalo cá nhân, Messenger trong 1 phút", "Tư vấn size theo số đo chân, áp dụng Fit Guarantee đổi size lần đầu", "Câu hỏi ngoài chính sách (bảo hành, giảm giá) chuyển người thật"], icon: MessagesSquare, hue: "#0D9488", status: "running", task: "14 hội thoại đang mở · 3 khách hỏi size 36 hay 37", kpis: [{ label: "Phản hồi đầu", value: "38 giây", good: true }, { label: "Tỷ lệ chốt", value: "31%", good: true }], skills: ["tu-van-size-fit-guarantee"], tools: ["Zalo OA", "Messenger", "Instagram DM"], reportsTo: "conductor" },
  { id: "live", name: "Trang", title: "Phụ trách livestream", role: "Lên kịch bản, lịch và chỉ tiêu cho phiên live", duties: ["Lên kịch bản và lịch live Thứ 3·5·7·CN 20:00", "Chuẩn bị mẫu thử, mã ưu đãi đã duyệt, câu chốt đơn", "Tổng kết GMV, câu hỏi khách sau mỗi phiên"], icon: Radio, hue: "#7C3AED", status: "idle", task: "Lên kịch bản live 20:00 “Phối đồ đi tiệc 12.12”", kpis: [{ label: "GMV live (30 ngày)", value: "286 tr" }, { label: "Phiên/tuần", value: "4" }], skills: ["kich-ban-live-giay"], tools: ["TikTok Live", "Shopee Live"], routine: "Thứ 3·5·7·CN 20:00", reportsTo: "conductor" },
  { id: "koc", name: "Nhi", title: "Quản lý KOC & affiliate", role: "Tìm KOC, gửi brief, kiểm caption trước khi đăng", duties: ["Tìm KOC TikTok Shop đúng tệp (nữ 1m50–1m58)", "Gửi brief và mẫu video, theo dõi hoa hồng affiliate", "Gửi bài của KOC qua Ngọc kiểm thương hiệu trước khi đăng"], icon: Users, hue: "#D97706", status: "running", task: "Gửi brief K7 cho 18 KOC 1m50–1m58, 4 bài chờ Brand Guard", kpis: [{ label: "KOC đang chạy", value: "64" }, { label: "Doanh thu affiliate (30 ngày)", value: "412 tr", good: true }], skills: ["brand-guard-bluewind", "viet-kich-ban-giay-5-canh"], tools: ["TikTok Shop Affiliate", "Zalo"], reportsTo: "conductor" },
  { id: "report", name: "Đức", title: "Chuyên viên báo cáo", role: "Báo cáo 08:00 và 21:00 cho CEO: doanh thu, video, ads", duties: ["08:00 gửi brief ngày cho CEO và team", "21:00 báo cáo doanh thu, đơn, video, ROAS trong ngày", "Nêu 2–3 việc CEO cần quyết kèm số liệu"], icon: FileBarChart, hue: "#64748B", status: "idle", task: "Soạn báo cáo 21:00 — 12/14 mục đã có số", kpis: [{ label: "Báo cáo đúng giờ", value: "60/60", good: true }, { label: "Đề xuất được CEO duyệt", value: "73%" }], skills: ["bao-cao-ceo"], tools: ["Telegram", "Email"], routine: "08:00 & 21:00", reportsTo: "conductor" },
];

export const agentOf = (id: AgentId) => AGENTS.find((a) => a.id === id)!;
/** "Linh · Chuyên viên nghiên cứu đối thủ" */
export const agentLabel = (id: AgentId) => {
  const a = agentOf(id);
  return `${a.name} · ${a.title}`;
};

export const ROUTINES = [
  { time: "06:00", agent: "radar" as AgentId, name: "Quét Dream 100 & chấm video win", last: "Hôm nay 06:00 · 4 phút 12 giây", ok: true },
  { time: "07:30", agent: "ads" as AgentId, name: "Kiểm ROAS qua đêm, tắt ad lỗ", last: "Hôm nay 07:30 · tắt 2 ad", ok: true },
  { time: "08:00", agent: "report" as AgentId, name: "Brief ngày cho CEO & team", last: "Hôm nay 08:00 · đã gửi Telegram", ok: true },
  { time: "09:00", agent: "script" as AgentId, name: "Viết 6 kịch bản từ video win", last: "Hôm nay 09:00 · 6/6", ok: true },
  { time: "10:00", agent: "studio" as AgentId, name: "Render lô video ngày", last: "Đang chạy · 3/5 video", ok: true },
  { time: "Mỗi 2h", agent: "shop" as AgentId, name: "Đồng bộ tồn kho size 3 sàn + POS", last: "14:00 · khớp 100%", ok: true },
  { time: "20:00", agent: "live" as AgentId, name: "Livestream TikTok/Shopee", last: "Hôm qua · GMV 18,6 tr", ok: true },
  { time: "21:00", agent: "report" as AgentId, name: "Báo cáo tối: doanh thu, video, ads", last: "Hôm qua 21:00 · đã gửi", ok: true },
];
