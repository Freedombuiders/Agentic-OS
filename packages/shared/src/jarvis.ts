import { z } from 'zod';

// Jarvis: trợ lý gọi thoại realtime của chủ. Giọng nói chạy bằng "Live call" có sẵn của GenBot (Gemini Live hoặc OpenAI GPT-Live);
// AIOS lo phần còn lại: tạo bot Jarvis trong GenBot, nhập key, cho bot công cụ MCP đọc số liệu / giao việc / điều khiển màn hình,
// và vẽ giao diện Jarvis (quả cầu + HUD) theo hoạt động thật. Xem docs/JARVIS.md.

export const LIVE_PROVIDERS = ['gemini', 'openai'] as const;
export const liveProviderSchema = z.enum(LIVE_PROVIDERS);
export type LiveProvider = z.infer<typeof liveProviderSchema>;

/** Giọng Gemini Live (đúng danh sách GenBot dùng). */
export const GEMINI_LIVE_VOICES = [
  { id: 'Puck', label: 'Puck: vui, mặc định' },
  { id: 'Charon', label: 'Charon: trầm, rõ ràng' },
  { id: 'Kore', label: 'Kore: chắc' },
  { id: 'Fenrir', label: 'Fenrir: hào hứng' },
  { id: 'Aoede', label: 'Aoede: nhẹ nhàng' },
  { id: 'Leda', label: 'Leda: trẻ' },
  { id: 'Orus', label: 'Orus: chắc' },
  { id: 'Zephyr', label: 'Zephyr: sáng' },
] as const;

/** Giọng OpenAI GPT-Live (đúng danh sách GenBot dùng). */
export const OPENAI_LIVE_VOICES = [
  { id: 'marin', label: 'Marin: mặc định' },
  { id: 'cedar', label: 'Cedar' },
  { id: 'alloy', label: 'Alloy' },
  { id: 'ash', label: 'Ash' },
  { id: 'ballad', label: 'Ballad' },
  { id: 'coral', label: 'Coral' },
  { id: 'echo', label: 'Echo' },
  { id: 'sage', label: 'Sage' },
  { id: 'shimmer', label: 'Shimmer' },
  { id: 'verse', label: 'Verse' },
] as const;

export const DEFAULT_JARVIS_VOICE: Record<LiveProvider, string> = { gemini: 'Charon', openai: 'cedar' };

export interface JarvisKeyState {
  configured: boolean;
  last4: string | null;
}

/** Cuộc gọi Live đang chạy trong GenBot (đọc từ GET {GenBot}/api/live/call). */
export interface JarvisCall {
  callId: string | null;
  /** id bot GenBot đang nghe máy. */
  botId: string | null;
  /** true khi người đang gọi là bot Jarvis của AIOS. */
  isJarvis: boolean;
  /** ISO, null khi GenBot không báo. */
  startedAt: string | null;
  /** Luồng chat GenBot của cuộc gọi (để đọc phụ đề). */
  threadId: string | null;
  /** Tên bot đang nghe máy (để cảnh báo khi gọi nhầm bot). */
  botName: string | null;
}

/** Một câu trong cuộc gọi, lấy từ luồng chat GenBot (GET /api/jarvis/transcript). */
export interface JarvisTranscriptLine {
  id: string;
  /** user = anh Hoàng nói; bot = bot trả lời (chữ bot gửi về); spoken = câu giọng nói đã đọc (có sau khi cuộc gọi kết thúc). */
  role: 'user' | 'bot' | 'spoken';
  text: string;
  /** ms */
  at: number;
}

export interface JarvisStatus {
  genbot: { running: boolean; error: string | null };
  bot: {
    /** id bot Jarvis bên GenBot (null khi chưa tạo). */
    id: string | null;
    name: string | null;
    /** Bot còn tồn tại trong GenBot. */
    exists: boolean;
    /** SOUL của bot có khối <!-- aios:begin jarvis --> đúng bản hiện tại. */
    soulOk: boolean;
  };
  live: {
    /** Nhà cung cấp GenBot đang dùng cho Live call. 'other' = Azure/Fish/ElevenLabs/custom do chủ đặt trong GenBot. */
    provider: LiveProvider | 'other';
    /** GenBot báo Live call đã sẵn sàng (có key cho nhà cung cấp đang chọn). */
    configured: boolean;
    voice: string;
    openaiKey: JarvisKeyState;
    geminiKey: JarvisKeyState;
  };
  call: JarvisCall | null;
  /** Bot chính để chat trong thanh Jarvis (mặc định bot GenBot có tên chứa "CEO"; chủ đổi được). */
  /** soulOk: SOUL bot CEO đã có khối dặn đọc màn hình (aios:begin screen) bản hiện tại. */
  ceo: { id: string | null; name: string | null; soulOk: boolean };
}

/** PUT /api/jarvis/live. Key chỉ đi thẳng sang GenBot, AIOS không lưu. Chuỗi rỗng = xoá key đó. */
export const jarvisLiveUpdateSchema = z.object({
  provider: liveProviderSchema.optional(),
  openaiKey: z.string().trim().max(400).optional(),
  geminiKey: z.string().trim().max(400).optional(),
  voice: z.string().trim().max(60).optional(),
});
export type JarvisLiveUpdate = z.infer<typeof jarvisLiveUpdateSchema>;

/** Trang AIOS mà Jarvis được phép mở (công cụ ui_open_page). Thêm trang mới thì thêm ở đây. */
export const JARVIS_PAGES = [
  { path: '/', label: 'Dashboard agent', aliases: ['tổng quan', 'trang chủ', 'dashboard'] },
  { path: '/jarvis', label: 'Jarvis', aliases: ['jarvis', 'trợ lý'] },
  { path: '/care', label: 'Chăm sóc Zalo', aliases: ['zalo', 'chăm sóc', 'tin nhắn', 'hộp thư'] },
  { path: '/zalo-tools', label: 'Nhóm & gửi hàng loạt', aliases: ['gửi hàng loạt', 'nhóm zalo', 'broadcast'] },
  { path: '/crm', label: 'CRM', aliases: ['crm', 'khách hàng', 'deal', 'bán hàng', 'sales'] },
  { path: '/crm?tab=customers', label: 'CRM › Khách hàng', aliases: ['danh bạ', 'liên hệ'] },
  { path: '/products', label: 'Sản phẩm & dịch vụ', aliases: ['sản phẩm', 'dịch vụ', 'bảng giá'] },
  { path: '/content/production', label: 'Kho nội dung › Sản xuất', aliases: ['nội dung', 'sản xuất', 'bài đang làm'] },
  { path: '/content/ideas', label: 'Kho nội dung › Ý tưởng', aliases: ['ý tưởng'] },
  { path: '/content/dream100', label: 'Kho nội dung › Dream 100', aliases: ['dream 100', 'đối thủ', 'kênh mẫu'] },
  { path: '/content/results', label: 'Kho nội dung › Kết quả & học', aliases: ['kết quả', 'số liệu bài đăng'] },
  { path: '/studio', label: 'Video Studio', aliases: ['video', 'dựng video', 'studio'] },
  { path: '/marketing/ads', label: 'Quảng cáo', aliases: ['quảng cáo', 'ads'] },
  { path: '/brain', label: 'Kho kiến thức', aliases: ['brain', 'kiến thức', 'ghi chú'] },
  { path: '/genbot', label: 'GenBot', aliases: ['genbot', 'bot', 'agents'] },
  { path: '/settings', label: 'Cài đặt', aliases: ['cài đặt', 'settings'] },
] as const;
export type JarvisPagePath = (typeof JARVIS_PAGES)[number]['path'];

/**
 * Một thứ trang đang mở mà bot nên biết id (khách, đơn, thẻ…), do trang tự khai qua hook useScreenContext.
 * Chữ trên màn hình chỉ cho tên; id giúp bot gọi đúng công cụ mà không phải đoán.
 */
export const jarvisScreenEntitySchema = z.object({
  /** Loại, vd "spa.customer", "spa.order". */
  kind: z.string().min(1).max(60),
  id: z.string().min(1).max(120),
  /** Tên người đọc được, vd "Nguyễn Thị Lan (KH0012)". */
  label: z.string().max(200).default(''),
  /** Vài dữ kiện ngắn đáng biết (trạng thái, số dư…), không bắt buộc. */
  facts: z.record(z.string().max(60), z.string().max(200)).optional(),
});
export type JarvisScreenEntity = z.infer<typeof jarvisScreenEntitySchema>;

/** Màn hình AIOS đang mở, do trình duyệt báo về (POST /api/jarvis/screen) để Jarvis "nhìn" được. */
export const jarvisScreenSchema = z.object({
  path: z.string().max(300),
  title: z.string().max(200),
  /** Chữ đang hiện trên trang (đã cắt), cho công cụ ui_read_screen. */
  text: z.string().max(6000).default(''),
  /** Những thứ trang đang mở (khách, đơn…) kèm id. */
  entities: z.array(jarvisScreenEntitySchema).max(20).default([]),
  /** Tab đang hiện trước mắt anh (không bị ẩn sau tab khác). */
  visible: z.boolean().default(true),
  /** Trả lời cho yêu cầu đọc màn hình nào (sự kiện screen_request), nếu có. */
  reqId: z.string().max(64).optional(),
});
export type JarvisScreenInput = z.infer<typeof jarvisScreenSchema>;
export interface JarvisScreen extends JarvisScreenInput {
  at: string;
}

export type JarvisCardKey = 'care' | 'sales' | 'content' | 'tasks' | 'studio';
export interface JarvisBriefCard {
  key: JarvisCardKey;
  label: string;
  /** Số chính, vd "5". */
  value: string;
  /** Một dòng giải thích, vd "2 khách cần người thật". */
  hint: string;
  tone: 'ok' | 'warn' | 'alert';
}
export interface JarvisBrief {
  at: string;
  /** Đoạn văn tiếng Việt ngắn để đọc thành lời (không bảng, không gạch đầu dòng, số làm tròn). */
  spoken: string;
  cards: JarvisBriefCard[];
}

/** Sự kiện đẩy qua SSE GET /api/jarvis/events (event: "jarvis", data: JSON một JarvisEvent). */
export type JarvisEvent =
  | { type: 'tool'; id: string; at: string; tool: string; label: string; summary: string; ok: boolean }
  | { type: 'navigate'; id: string; at: string; path: string; label: string }
  | { type: 'call'; id: string; at: string; call: JarvisCall | null }
  /** Server cần màn hình mới nhất (bot vừa gọi ui_read_screen): tab đang hiện báo lại ngay qua POST /screen kèm reqId. */
  | { type: 'screen_request'; id: string; at: string; reqId: string };
