import { z } from 'zod';

/**
 * Google Flow (vendor/flow-mcp): AIOS bật tiến trình chủ giữ Chrome + hàng đợi, đăng ký MCP "flow" vào GenBot để bot tạo
 * ảnh/video bằng credit của Flow. Tab Flow Studio gọi thẳng các hàm của flow-mcp qua /api/flow/call/<hàm>.
 */

/** Các hàm của flow-mcp mà /api/flow/call/<hàm> cho phép gọi (trùng tên với core.ts của flow-mcp). */
export const FLOW_METHODS = [
  'status', 'generate', 'wait', 'cancel', 'retry', 'assets', 'download', 'assemble', 'techniques', 'voices', 'narrate',
  'new_project', 'character', 'characters', 'character_edit', 'edit', 'extend', 'trash', 'discard', 'set_key', 'continue_shot',
  'agent', 'outputs', 'transcribe', 'caption_preview', 'captions', 'caption_setup', 'presenter',
] as const;
export type FlowMethod = (typeof FLOW_METHODS)[number];

export interface FlowStatus {
  /** vendor/flow-mcp đã cài và build (có dist/index.js). */
  installed: boolean;
  running: boolean;
  /** AIOS tự bật tiến trình (false = đang dùng tiến trình có sẵn, vd Claude Desktop hoặc npm run studio). */
  managed: boolean;
  /** Địa chỉ API nội bộ của flow-mcp. */
  url: string;
  version: string | null;
  upstreamCommit: string | null;
  /** Thư mục AIOS giao cho flow-mcp lưu ảnh/video. */
  outputDir: string;
  genbotMcp: { registered: boolean; enabled: boolean | null; error: string | null };
  error: string | null;
}

/** Phiên Flow trong cửa sổ Chrome riêng của flow-mcp (trả về từ call/status → flow). */
export interface FlowSession {
  url: string;
  signedIn: boolean;
  inProject: boolean;
  plan?: string;
  credits_remaining?: number;
  composer?: string;
  hint?: string;
}

export type FlowJobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

/** Một việc trong hàng đợi flow-mcp (jobView của core.ts). */
export interface FlowJob {
  id: string;
  status: FlowJobStatus;
  project: string;
  scene: string;
  prompt: string;
  attempts?: number;
  credits?: number;
  progress?: string;
  note?: string;
  error?: string;
  files: string[];
  failed_scenes?: number[];
}

export interface FlowOutputFile { name: string; path: string; kind: 'video' | 'image' | 'audio'; mtime: number }
export interface FlowOutputProject { name: string; dir: string; files: FlowOutputFile[]; mtime: number }
export interface FlowOutputs { root: string; projects: FlowOutputProject[] }

// ── Giọng nhân vật ──────────────────────────────────────────────────────────────────────────────────────────────────
// Nhân vật trong video Flow chỉ nói bằng 15 giọng có sẵn (trùng tên với giọng Google AI Studio). "Giọng custom" = một giọng
// gốc + một dòng prompt cách nói (vd giọng sếp nam). Chủ sửa trong Flow Studio; bot đọc qua công cụ MCP aios flow_voice_presets.

export const FLOW_VOICE_PITCHES = ['tram', 'vua', 'cao'] as const;
export type FlowVoicePitch = (typeof FLOW_VOICE_PITCHES)[number];
export const FLOW_VOICE_PITCH_LABELS: Record<FlowVoicePitch, string> = { tram: 'Trầm', vua: 'Vừa', cao: 'Cao' };

export const FLOW_VOICE_STYLES = ['than-thien', 'ro-rang', 'manh-me', 'nhe-nhang', 'tre-trung', 'chin-chan'] as const;
export type FlowVoiceStyle = (typeof FLOW_VOICE_STYLES)[number];
export const FLOW_VOICE_STYLE_LABELS: Record<FlowVoiceStyle, string> = {
  'than-thien': 'Thân thiện', 'ro-rang': 'Rõ ràng', 'manh-me': 'Mạnh mẽ', 'nhe-nhang': 'Nhẹ nhàng', 'tre-trung': 'Trẻ trung', 'chin-chan': 'Chín chắn',
};

export interface FlowBaseVoice { name: string; gender: 'nam' | 'nu'; pitch: FlowVoicePitch; styles: FlowVoiceStyle[]; desc: string }

/** 15 giọng của Flow, mô tả theo flow-mcp (core.ts VOICES), gắn nhãn để lọc. */
export const FLOW_BASE_VOICES: FlowBaseVoice[] = [
  { name: 'Achernar', gender: 'nu', pitch: 'cao', styles: ['nhe-nhang'], desc: 'nhẹ nhàng, giọng cao' },
  { name: 'Achird', gender: 'nam', pitch: 'vua', styles: ['than-thien'], desc: 'thân thiện, giọng vừa' },
  { name: 'Algenib', gender: 'nam', pitch: 'tram', styles: ['manh-me'], desc: 'khàn, giọng trầm' },
  { name: 'Algieba', gender: 'nam', pitch: 'tram', styles: ['than-thien', 'chin-chan'], desc: 'thoải mái, hơi trầm' },
  { name: 'Alnilam', gender: 'nam', pitch: 'tram', styles: ['manh-me', 'chin-chan'], desc: 'chắc chắn, hơi trầm' },
  { name: 'Aoede', gender: 'nu', pitch: 'vua', styles: ['tre-trung', 'than-thien'], desc: 'tươi tắn, giọng vừa' },
  { name: 'Autonoe', gender: 'nu', pitch: 'vua', styles: ['tre-trung'], desc: 'sáng, giọng vừa' },
  { name: 'Callirrhoe', gender: 'nu', pitch: 'vua', styles: ['than-thien', 'nhe-nhang'], desc: 'thoải mái, giọng vừa' },
  { name: 'Charon', gender: 'nam', pitch: 'tram', styles: ['ro-rang', 'chin-chan'], desc: 'dẫn chuyện rõ ràng, trầm' },
  { name: 'Despina', gender: 'nu', pitch: 'vua', styles: ['nhe-nhang'], desc: 'mượt, giọng vừa' },
  { name: 'Enceladus', gender: 'nam', pitch: 'tram', styles: ['nhe-nhang'], desc: 'nhiều hơi thở, trầm' },
  { name: 'Erinome', gender: 'nu', pitch: 'vua', styles: ['ro-rang'], desc: 'rõ ràng, giọng vừa' },
  { name: 'Fenrir', gender: 'nam', pitch: 'cao', styles: ['tre-trung'], desc: 'hào hứng, giọng trẻ' },
  { name: 'Gacrux', gender: 'nu', pitch: 'vua', styles: ['chin-chan'], desc: 'chín chắn, giọng vừa' },
  { name: 'Iapetus', gender: 'nam', pitch: 'tram', styles: ['ro-rang'], desc: 'rõ ràng, hơi trầm' },
];
const BASE_NAMES = FLOW_BASE_VOICES.map((v) => v.name) as [string, ...string[]];

export const flowVoicePresetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().trim().min(1, 'Đặt tên giọng').max(60),
  base: z.enum(BASE_NAMES, 'Chọn một giọng gốc của Flow'),
  /** Cách nói, ngắn gọn (Google đọc lan man khi ghi chú dài). */
  prompt: z.string().trim().min(1, 'Viết cách nói cho giọng này').max(200),
  group: z.string().trim().max(40).default(''),
});
export type FlowVoicePreset = z.infer<typeof flowVoicePresetSchema>;
export const flowVoicePresetsSchema = z.object({ presets: z.array(flowVoicePresetSchema).max(80) });

/** Bộ giọng custom mẫu theo ngữ cảnh; chủ sửa/xoá/thêm trong Flow Studio, "Khôi phục mẫu" đưa về bộ này. */
export const FLOW_DEFAULT_VOICE_PRESETS: FlowVoicePreset[] = [
  { id: 'sep-nam', group: 'Công ty', name: 'Sếp nam', base: 'Alnilam', prompt: 'CEO nam 40 tuổi nói với đội ngũ: tự tin, dứt khoát, nhịp nhanh, nhấn mạnh con số và từ khoá, có uy nhưng truyền cảm hứng' },
  { id: 'sep-nu', group: 'Công ty', name: 'Sếp nữ', base: 'Gacrux', prompt: 'Nữ giám đốc 35 tuổi: sắc sảo, tự tin, nói gọn và nhanh, ấm áp nhưng quyết đoán, cuối câu chắc nịch' },
  { id: 'nhan-vien-nu', group: 'Công ty', name: 'Nhân viên nữ', base: 'Aoede', prompt: 'Nhân viên văn phòng nữ 24 tuổi kể chuyện với đồng nghiệp: tươi tắn, hồn nhiên, nói nhanh, hay cười trong giọng' },
  { id: 'nhan-vien-nam-tre', group: 'Công ty', name: 'Nhân viên nam trẻ', base: 'Fenrir', prompt: 'Nam nhân viên 23 tuổi hào hứng khoe thành quả: năng lượng cao, nói nhanh, hơi phấn khích, nhấn mạnh bất ngờ' },
  { id: 'chuyen-gia', group: 'Công ty', name: 'Chuyên gia', base: 'Algieba', prompt: 'Chuyên gia chia sẻ bí quyết trên video ngắn: tự tin, rõ ràng, nhịp nhanh vừa, nhấn mạnh ý chính như đang tiết lộ điều hay' },
  { id: 'tu-van-vien', group: 'Bán hàng', name: 'Tư vấn viên', base: 'Callirrhoe', prompt: 'Tư vấn viên thân thiện: ấm áp, cười khi nói, nhịp vừa phải nhưng không lề mề, nghe là muốn mua' },
  { id: 'livestream', group: 'Bán hàng', name: 'Bán hàng livestream', base: 'Autonoe', prompt: 'Host livestream chốt đơn: cực kỳ sôi nổi, nói rất nhanh, giọng lên xuống liên tục, hối thúc, nhấn mạnh giá và ưu đãi' },
  { id: 'review', group: 'Bán hàng', name: 'Review sản phẩm', base: 'Achird', prompt: 'TikToker review đồ: tự nhiên như nói với bạn thân, nhanh, hào hứng, có chút bất ngờ và hài hước' },
  { id: 'khach-trung-nien', group: 'Bán hàng', name: 'Khách hàng trung niên', base: 'Enceladus', prompt: 'Anh khách hàng 45 tuổi kể trải nghiệm thật: chân thành, gần gũi, nhịp tự nhiên, có cảm xúc' },
  { id: 'mc', group: 'Nội dung', name: 'MC dẫn chương trình', base: 'Iapetus', prompt: 'MC mở đầu video: bùng nổ năng lượng, rõ từng chữ, nhịp nhanh, lên giọng ở câu hook để giữ người xem' },
  { id: 'doc-tin', group: 'Nội dung', name: 'Đọc tin nhanh', base: 'Erinome', prompt: 'Phát thanh viên bản tin 60 giây: rõ ràng, nhanh, dứt khoát, nhấn tin nóng' },
  { id: 'ke-chuyen', group: 'Nội dung', name: 'Kể chuyện cuốn', base: 'Charon', prompt: 'Người kể chuyện trên TikTok: trầm ấm, cuốn hút, nhịp nhanh vừa, hạ giọng ở chỗ hồi hộp rồi bật lên ở cao trào' },
  { id: 'giang-bai', group: 'Nội dung', name: 'Mẹo nhanh', base: 'Despina', prompt: 'Cô gái chia sẻ mẹo hay trong 30 giây: vui, gọn, nói nhanh, rõ từng bước, như đang mách nhỏ' },
  { id: 'tam-su', group: 'Nội dung', name: 'Tâm sự', base: 'Achernar', prompt: 'Cô gái tâm sự với người xem: gần gũi, thật lòng, nhẹ nhàng nhưng không chậm, có cảm xúc' },
  { id: 'trailer', group: 'Nội dung', name: 'Quảng cáo kịch tính', base: 'Algenib', prompt: 'Giọng trailer phim: trầm khàn, kịch tính, dồn dập, nhấn mạnh từng cụm, tạo cảm giác không thể bỏ lỡ' },
];
