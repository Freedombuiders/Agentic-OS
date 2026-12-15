import { z } from 'zod';
import { KANE_MEDIA, KANE_TIERS, KANE_VIDEO_MODES, type KaneTier } from './kane.js';
import type { MktChannel } from './marketing.js';

// Hồ sơ kênh: mỗi kênh mạng xã hội (mkt_channels) có chủ đề, nhân vật, khung giờ đăng, người phụ trách và mức tự động riêng.
// Thương hiệu của kênh vẫn lưu trong hồ sơ Brain (brand.channelIds); hồ sơ kênh lưu SQLite (mkt_channel_profiles).
// Hợp đồng chung giữa server (/api/channels, MCP channel_brief, job_bundle_get) và web (/channels).

/** manual: người bấm từng bước · review: bot làm, người duyệt trước khi xếp lịch · auto: tự đăng khi điểm và format đạt. */
export const CHANNEL_MODES = ['manual', 'review', 'auto'] as const;
export type ChannelMode = (typeof CHANNEL_MODES)[number];

export const CHANNEL_ASPECTS = ['9:16', '16:9', '1:1', '4:5'] as const;

/** Thị trường của kênh: bài, giá, link mua theo thị trường này. GLOBAL = không nhắm một nước. */
export const CHANNEL_MARKETS = ['VN', 'US', 'UK', 'CA', 'AU', 'EU', 'JP', 'KR', 'SG', 'GLOBAL'] as const;
export type ChannelMarket = (typeof CHANNEL_MARKETS)[number];

/** Một khung giờ đăng trong tuần. dow: 0 = Chủ nhật … 6 = Thứ bảy (giống Date.getDay()), giờ địa phương của máy chủ. */
export const channelSlotSchema = z.object({
  dow: z.number().int().min(0).max(6),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Giờ dạng HH:MM'),
});
export type ChannelSlot = z.infer<typeof channelSlotSchema>;

const text = (max: number) => z.string().trim().max(max);
const refId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);

export const channelProfileSchema = z.object({
  /** Chủ đề riêng của kênh, vd "Phối đồ sneaker cho dân văn phòng". */
  topic: text(300).default(''),
  audience: text(2000).default(''),
  /** Trụ nội dung của kênh (khác trụ của brand nếu cần). */
  pillars: z.array(text(120).min(1)).max(12).default([]),
  language: z.enum(['vi', 'en']).default('vi'),
  market: z.enum(CHANNEL_MARKETS).default('VN'),
  /** Mục tiêu kênh, vd "Reach rồi click Shopee". */
  goal: text(300).default(''),
  /** Nhân vật / diện mạo / giọng đọc mặc định (mã trong hồ sơ Brain). null = theo brand. */
  personaId: refId.nullable().default(null),
  lookId: refId.nullable().default(null),
  voiceId: refId.nullable().default(null),
  /** Cách làm video mặc định; null = theo cài đặt Kane. */
  videoMode: z.enum(KANE_VIDEO_MODES).nullable().default(null),
  /** Mẫu Video Studio mặc định (templateRef); null = AIOS chọn. */
  templateRef: text(200).nullable().default(null),
  aspect: z.enum(CHANNEL_ASPECTS).default('9:16'),
  /** Loại nội dung kênh nhận. Trống = mọi loại. */
  media: z.array(z.enum(KANE_MEDIA)).max(3).default([]),
  slots: z.array(channelSlotSchema).max(42).default([]),
  /** Người phụ trách và người duyệt: mã người (email hoặc id người có passcode). */
  ownerId: text(200).nullable().default(null),
  reviewerId: text(200).nullable().default(null),
  mode: z.enum(CHANNEL_MODES).default('review'),
  notes: text(2000).default(''),
});
export type ChannelProfile = z.infer<typeof channelProfileSchema>;

/** PUT /api/channels/:id/profile — chỉ gửi trường cần đổi. brandId: chuyển kênh sang brand khác (ghi vào hồ sơ Brain), null = gỡ khỏi brand. */
export const channelProfilePatchSchema = channelProfileSchema.partial().extend({
  brandId: refId.nullable().optional(),
});
export type ChannelProfilePatch = z.infer<typeof channelProfilePatchSchema>;

export type ChannelHealth = 'ok' | 'expiring' | 'failed' | 'disconnected';

export interface ChannelRunway {
  /** Số khung giờ trong 7 ngày tới (từ hôm nay). */
  slots: number;
  /** Khung đã có bài (đã duyệt/đã lên lịch/đã đăng). */
  filled: number;
  /** Số ngày tới khi hết bài đã xếp lịch; null khi kênh chưa có khung giờ. 0 = không còn bài nào. */
  daysLeft: number | null;
  /** Bài kế tiếp sẽ đăng (ISO). */
  nextAt: string | null;
  nextTitle: string | null;
  /** Bài đã duyệt chưa vào khung + bài đang làm, chờ duyệt cho kênh này. */
  approvedUnscheduled: number;
  inProduction: number;
}

export interface ChannelTrend {
  metric: 'reach' | 'views' | 'posts';
  /** 30 ngày lịch theo giờ Việt Nam, từ cũ đến mới. null là thiếu dữ liệu. */
  points: Array<{ day: string; value: number | null }>;
}

export interface ChannelStats {
  trend: ChannelTrend;
  /** Tổng lượt xem 7 ngày của các bài đăng trong 7 ngày qua (Kane + đồng bộ). */
  views7d: number | null;
  /** Mức nền = trung vị lượt xem d7 của 30 bài gần nhất của kênh (cần ≥ 5). */
  baseline: number | null;
  /** views trung bình 7 ngày qua / baseline. */
  lift: number | null;
  /** Tỉ lệ bài ≥ 3× mức nền trong 30 ngày (0–1). */
  winRate: number | null;
  posts30d: number;
  /** Người theo dõi mới nhất (mkt_channel_daily, đồng bộ insights); null khi chưa đồng bộ. */
  followers: number | null;
  /** Người theo dõi tăng thêm trong 7 ngày qua. */
  followersGained7d: number | null;
  /** Tiếp cận 7 ngày của cả kênh (YouTube không có reach: dùng lượt xem kênh). */
  reach7d: number | null;
  /** Lượt tương tác 7 ngày của cả kênh. */
  engagement7d: number | null;
  /** Số video (video, reel, short + video Kane đã đăng) từ trước tới nay và trong 30 ngày. */
  videosTotal: number;
  videos30d: number;
  /** Lần đăng gần nhất (ISO). */
  lastPostAt: string | null;
}

export interface ChannelOverview {
  channel: MktChannel;
  brandId: string | null;
  brandName: string | null;
  profile: ChannelProfile;
  /** Hồ sơ đã lưu lần nào chưa (false = đang dùng mặc định). */
  configured: boolean;
  ownerName: string | null;
  runway: ChannelRunway;
  stats: ChannelStats;
  health: ChannelHealth;
  healthNote: string | null;
  /** Server có tự đăng được lên nền tảng này qua API không (không cần bot trình duyệt). */
  canPublishApi: boolean;
}

export interface ChannelPerson { id: string; name: string }

/** GET /api/channels */
export interface ChannelsResponse {
  channels: ChannelOverview[];
  brands: Array<{ id: string; name: string; channelIds: string[] }>;
  people: ChannelPerson[];
  summary: { total: number; slots: number; filled: number; low: number; reviewWaiting: number; winners7d: number };
}

/** Kênh được coi là sắp hết bài khi còn dưới 2 ngày. */
export const CHANNEL_LOW_DAYS = 2;

/** Khung giờ kế tiếp của kênh từ thời điểm from (không tính from), tối đa count khung, giờ địa phương. Không có slot thì trả []. */
export function nextSlots(slots: ChannelSlot[], from: Date, count: number, horizonDays = 60): Date[] {
  if (!slots.length || count <= 0) return [];
  const out: Date[] = [];
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  for (let d = 0; d < horizonDays && out.length < count; d++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + d);
    const times = slots.filter((s) => s.dow === day.getDay()).map((s) => s.time).sort();
    for (const t of times) {
      const [h, m] = t.split(':').map(Number) as [number, number];
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
      if (at.getTime() > from.getTime()) out.push(at);
      if (out.length >= count) break;
    }
  }
  return out;
}

/** Hạng của một bài so với mức nền của chính kênh: Gold ≥ 3×, Bronze < 1×, còn lại Silver. */
export const CHANNEL_GOLD_RATIO = 3;
export function tierFromRatio(ratio: number): KaneTier {
  return ratio >= CHANNEL_GOLD_RATIO ? 'gold' : ratio < 1 ? 'bronze' : 'silver';
}
export const channelTierSchema = z.enum(KANE_TIERS);

/** Lớp "kênh" trong gói bối cảnh gửi bot (job_bundle_get, channel_brief). */
export interface ChannelBrief {
  id: string;
  name: string;
  platform: string;
  url: string | null;
  topic: string;
  audience: string;
  pillars: string[];
  language: 'vi' | 'en';
  market: ChannelMarket;
  goal: string;
  aspect: (typeof CHANNEL_ASPECTS)[number];
  media: Array<(typeof KANE_MEDIA)[number]>;
  videoMode: (typeof KANE_VIDEO_MODES)[number] | null;
  templateRef: string | null;
  persona: { id: string; name: string; identity: string } | null;
  look: { id: string; name: string; kind: string; description: string } | null;
  voice: { id: string; name: string; provider: string; voiceId: string } | null;
  mode: ChannelMode;
  baseline: number | null;
}

export interface ChannelEntry {
  id: string;
  title: string | null;
  body: string;
  status: string;
  kind: 'video' | 'photo' | 'post';
  isVertical: boolean;
  date: string | null;
  url: string | null;
  thumb: string | null;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  videoId: string | null;
  libraryKols: string[];
  taggedKols: string[];
}

export interface ChannelFeed {
  entries: ChannelEntry[];
  kols: import('./video-library.js').VlKol[];
  brandKols: string[];
  ownerKols: string[];
  channelKols: string[];
}
