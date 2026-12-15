// Kho video: thương hiệu và KOL độc lập, gặp nhau qua video; mỗi lần đăng là một bài đăng (video × kênh + link).
// Kênh (page) thuộc một thương hiệu hoặc một KOL. Tài liệu: docs/KHO-VIDEO.md.
import { z } from 'zod';

export const VL_PLATFORMS = ['youtube', 'tiktok', 'instagram', 'threads', 'facebook'] as const;
export type VlPlatform = (typeof VL_PLATFORMS)[number];
export const VL_OWNER_KINDS = ['brand', 'kol'] as const;
export type VlOwnerKind = (typeof VL_OWNER_KINDS)[number];
export const VL_SOURCES = ['ugc', 'studio', 'kane', 'upload', 'other'] as const;
export type VlSource = (typeof VL_SOURCES)[number];
export const VL_KOL_ROLES = ['main', 'second', 'extra'] as const;
export type VlKolRole = (typeof VL_KOL_ROLES)[number];

const id = z.string().trim().min(1).max(120);
const url = z.string().trim().url('Link không hợp lệ').max(1000);

export const vlChannelInputSchema = z.object({
  platform: z.enum(VL_PLATFORMS),
  name: z.string().trim().min(1, 'Nhập tên kênh').max(120),
  handle: z.string().trim().max(120).default(''),
  url: url.nullable().default(null),
  ownerKind: z.enum(VL_OWNER_KINDS),
  ownerId: id,
});
export type VlChannelInput = z.infer<typeof vlChannelInputSchema>;
export const vlChannelPatchSchema = vlChannelInputSchema.partial();

export const vlVideoKolSchema = z.object({ id, role: z.enum(VL_KOL_ROLES).default('main') });
export const vlVideoInputSchema = z.object({
  title: z.string().trim().min(1, 'Nhập tên video').max(200),
  filePath: z.string().trim().max(1000).nullable().default(null),
  brandId: id.nullable().default(null),
  kols: z.array(vlVideoKolSchema).max(8).default([]),
  source: z.enum(VL_SOURCES).default('upload'),
  sourceId: z.string().trim().max(120).nullable().default(null),
  note: z.string().trim().max(2000).default(''),
});
export type VlVideoInput = z.infer<typeof vlVideoInputSchema>;
export const vlVideoPatchSchema = vlVideoInputSchema.partial();

export const vlPostInputSchema = z.object({
  channelId: id,
  url,
  postedAt: z.string().trim().max(40).nullable().default(null),
  views: z.number().int().min(0).nullable().default(null),
  likes: z.number().int().min(0).nullable().default(null),
  comments: z.number().int().min(0).nullable().default(null),
  /** Đăng lên kênh không thuộc thương hiệu/KOL của video: phải xác nhận. */
  force: z.boolean().default(false),
});
export type VlPostInput = z.infer<typeof vlPostInputSchema>;
export const vlPostPatchSchema = vlPostInputSchema.omit({ channelId: true, force: true }).partial();

/** Bot ghi bài đã đăng: chỉ ra kênh bằng channelId, hoặc bằng nền tảng + handle/link page (chưa có thì AIOS tạo kênh). */
export const vlBotPostSchema = z.object({
  videoId: id,
  url,
  channelId: id.optional(),
  platform: z.enum(VL_PLATFORMS).optional(),
  handle: z.string().trim().max(120).optional(),
  channelName: z.string().trim().max(120).optional(),
  channelUrl: url.optional(),
  /** Chủ kênh khi phải tạo kênh mới; bỏ trống = thương hiệu của video, không có thì KOL nói chính. */
  ownerKind: z.enum(VL_OWNER_KINDS).optional(),
  ownerId: id.optional(),
  postedAt: z.string().trim().max(40).nullable().default(null),
  views: z.number().int().min(0).nullable().default(null),
  likes: z.number().int().min(0).nullable().default(null),
  comments: z.number().int().min(0).nullable().default(null),
  force: z.boolean().default(false),
});
export type VlBotPost = z.infer<typeof vlBotPostSchema>;

export interface VlBrand { id: string; name: string; colors: string[]; logoUrl: string | null; kolIds: string[]; mainKolId: string | null }
export interface VlKol { id: string; name: string; role: string; thumbUrl: string | null }
export interface VlChannel { id: string; platform: VlPlatform; name: string; handle: string; url: string | null; ownerKind: VlOwnerKind; ownerId: string }
export interface VlVideo {
  id: string;
  title: string;
  filePath: string | null;
  hasFile: boolean;
  brandId: string | null;
  kols: { id: string; role: VlKolRole }[];
  source: VlSource;
  sourceId: string | null;
  note: string;
  createdAt: string;
}
export interface VlPost {
  id: string;
  videoId: string;
  channelId: string;
  url: string;
  postedAt: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  /** Số đo tự đồng bộ (bài khớp với bài Marketing Facebook/Instagram/YouTube); null khi chưa ghép được. */
  shares: number | null;
  reach: number | null;
  mktPostId: string | null;
  /** Lần đo mới nhất của số đồng bộ; null = số đang hiện là số ghi tay. */
  syncedAt: string | null;
  createdAt: string;
}
/** Toàn bộ dữ liệu cho màn phễu (lọc ở trình duyệt). */
export interface VlGraph { brands: VlBrand[]; kols: VlKol[]; channels: VlChannel[]; videos: VlVideo[]; posts: VlPost[] }

export const VL_PLATFORM_LABEL: Record<VlPlatform, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram', threads: 'Threads', facebook: 'Facebook' };

/** Đoán nền tảng từ link bài đăng. */
export function platformOfUrl(u: string): VlPlatform | null {
  const h = (() => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  if (/youtube\.com$|youtu\.be$/.test(h)) return 'youtube';
  if (/tiktok\.com$/.test(h)) return 'tiktok';
  if (/instagram\.com$/.test(h)) return 'instagram';
  if (/threads\.(net|com)$/.test(h)) return 'threads';
  if (/facebook\.com$|fb\.watch$/.test(h)) return 'facebook';
  return null;
}
