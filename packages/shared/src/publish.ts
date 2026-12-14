import { z } from 'zod';
import { actionClass } from './connections.js';
import type { BrandAssetKind } from './marketing-workspace.js';

// Cổng đăng bài theo brand (docs/BRAND-PUBLISHING.md).
// Luật: bot KHÔNG đăng thẳng lên kênh. Bot gọi MCP "aios" brand_publish {brandId, channelIds}; AIOS kiểm kênh thuộc brand,
// kiểm duyệt, rồi tự gọi Rocket AI (hoặc Composio) để đăng. Công cụ đăng của Rocket/Composio bị ẩn khỏi bot ở hub kết nối.

/** rocket: đăng qua Rocket AI (Page Facebook, Instagram, YouTube/Shorts đã nối trong Rocket) · composio-instagram: Instagram nối qua Composio · none: chưa đăng được. */
export const PUBLISH_ROUTES = ['rocket', 'composio-instagram', 'none'] as const;
export type PublishRoute = (typeof PUBLISH_ROUTES)[number];
export const PUBLISH_ROUTE_LABELS: Record<PublishRoute, string> = {
  rocket: 'Rocket AI',
  'composio-instagram': 'Composio',
  none: 'Chưa có đường đăng',
};

/** Một kênh của brand và đường đăng AIOS sẽ dùng. */
export interface PublishTarget {
  channelId: string;
  name: string;
  platform: string;
  url: string | null;
  route: PublishRoute;
  /** true: AIOS đăng được ngay lên kênh này. */
  ready: boolean;
  /** Vì sao chưa đăng được / cần làm gì. */
  reason: string | null;
  /** Thị trường và ngôn ngữ của kênh (hồ sơ kênh): viết bài, giá, link mua theo đây. */
  market?: string;
  language?: string;
}

export interface BrandPublishTargets {
  brandId: string;
  brandName: string;
  targets: PublishTarget[];
}

export const PUBLISH_STATUSES = ['sending', 'scheduled', 'posted', 'processing', 'failed'] as const;
export type PublishStatus = (typeof PUBLISH_STATUSES)[number];

/** Một lần đăng đi qua cổng (bảng publish_requests): nhật ký minh bạch bài nào, brand nào, kênh nào, đường nào. */
export interface PublishRequest {
  id: string;
  brandId: string;
  brandName: string | null;
  channelId: string;
  channelName: string | null;
  platform: string;
  route: PublishRoute;
  kaneJobId: string | null;
  contentId: string | null;
  status: PublishStatus;
  /** Mã bài phía Rocket (post id) hoặc mã lần đăng Instagram của AIOS. */
  providerPostId: string | null;
  permalink: string | null;
  error: string | null;
  scheduledAt: string | null;
  text: string;
  /** bot | owner */
  by: string;
  createdAt: string;
  updatedAt: string;
}

export const PUBLISH_POST_TYPES = ['auto', 'text', 'photo', 'video', 'reel'] as const;

/** POST /api/brands/:id/publish và MCP brand_publish. */
export const brandPublishSchema = z.object({
  brandId: z.string().min(1, 'Chọn thương hiệu').max(100),
  channelIds: z.array(z.string().min(1).max(200)).min(1, 'Chọn ít nhất một kênh của brand').max(20),
  /** Việc Kane đã duyệt (kj_…). Có thì AIOS kiểm duyệt phía máy chủ và lấy caption từng kênh của việc. */
  kaneJobId: z.string().max(100).optional(),
  /** Nội dung trong Kho nội dung (content_create trả về): AIOS tự ghi permalink sau khi đăng. */
  contentId: z.string().max(100).optional(),
  /** Video trong Kho video (vd_…): đăng xong AIOS tự ghi link bài vào Kho video. */
  videoId: z.string().max(100).optional(),
  /** Nội dung bài (caption / mô tả YouTube). Có kaneJobId mà để trống thì lấy caption từng kênh của việc. */
  text: z.string().max(10000).default(''),
  /** Chữ riêng từng kênh: {"facebook:123": "…"}. */
  textByChannel: z.record(z.string(), z.string().max(10000)).default({}),
  /** Đường dẫn tuyệt đối tới video .mp4/.mov hoặc ảnh .jpg/.png trên máy chủ AIOS. Có kaneJobId mà bỏ trống thì dùng thành phẩm của việc. */
  file: z.string().max(2000).optional(),
  /** Tiêu đề (bắt buộc với YouTube; Facebook video dùng làm tiêu đề). */
  title: z.string().max(100).optional(),
  postType: z.enum(PUBLISH_POST_TYPES).default('auto'),
  /** ISO có múi giờ. Bỏ trống = đăng ngay. */
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  /** Chỉ đặt true khi chủ đã duyệt đúng file và nguyên văn chữ (hoặc có kaneJobId đã duyệt). */
  ownerApproved: z.literal(true, { message: 'Cần chủ duyệt: đặt ownerApproved:true chỉ sau khi chủ đồng ý đúng file và nguyên văn chữ.' }),
  /** true: chỉ kiểm (kênh, duyệt, đường đăng), không đăng. */
  dryRun: z.boolean().default(false),
});
export type BrandPublishInput = z.infer<typeof brandPublishSchema>;

export interface BrandPublishResult {
  ok: boolean;
  dryRun: boolean;
  results: Array<{ channelId: string; name: string | null; route: PublishRoute; ok: boolean; status: PublishStatus | 'checked'; requestId: string | null; permalink: string | null; error: string | null; note: string | null }>;
}

/** Một tệp trong kho tài sản của brand. path là đường dẫn tuyệt đối trên máy chủ AIOS (bot dùng trực tiếp khi dựng video). */
export interface BrandAsset {
  kind: BrandAssetKind;
  media: 'image' | 'video' | 'audio';
  name: string;
  path: string;
  size: number;
  /** brain: tải lên kho Brain · folder: nằm trong thư mục đã khai báo của brand. */
  source: 'brain' | 'folder';
  folderId: string | null;
  rel: string | null;
}

export interface BrandAssetsResponse {
  brandId: string;
  assets: BrandAsset[];
  /** Thư mục khai báo nhưng không đọc được. */
  warnings: string[];
  counts: Record<BrandAssetKind, number>;
}

// ── Chặn đăng thẳng ─────────────────────────────────────────────────────────

/** Công cụ của Rocket AI làm thay đổi bài trên kênh. Bot không thấy, không gọi được; AIOS tự gọi bên trong brand_publish. */
export const ROCKET_DIRECT_PUBLISH_TOOLS = ['publish_page_post', 'schedule_post', 'edit_page_post', 'update_post', 'cancel_post', 'delete_page_post'] as const;

const SOCIAL_APPS = /^(FACEBOOK|INSTAGRAM|YOUTUBE|TIKTOK|LINKEDIN|TWITTER|THREADS|PINTEREST|META)_/;
const POSTING_WORDS = /(^|_)(POST|POSTS|PUBLISH|UPLOAD|MEDIA|REEL|REELS|VIDEO|VIDEOS|PHOTO|PHOTOS|STORY|STORIES|SHORT|SHORTS|SCHEDULE|TWEET|THREAD|CAROUSEL|CONTAINER)(_|$)/;

/** Hành động Composio đăng/sửa bài lên mạng xã hội (vd INSTAGRAM_POST_IG_USER_MEDIA, YOUTUBE_UPLOAD_VIDEO). Đọc (GET/LIST) không tính. */
export function isSocialPublishAction(slug: string): boolean {
  const s = slug.trim().toUpperCase();
  if (!SOCIAL_APPS.test(s)) return false;
  if (actionClass(s) === 'read') return false;
  return POSTING_WORDS.test(s.replace(SOCIAL_APPS, ''));
}

/** Tool của một kết nối hub có phải là đăng thẳng lên kênh không. connectorId: mã mẫu (rocket, composio…), url: địa chỉ MCP. */
export function isDirectPublishTool(connectorId: string | null, url: string | null, tool: string): boolean {
  const isRocket = connectorId === 'rocket' || /(^|\/\/)[^/]*rocketai\.dev\//i.test(url ?? '');
  if (isRocket) return (ROCKET_DIRECT_PUBLISH_TOOLS as readonly string[]).includes(tool);
  const isComposio = connectorId === 'composio' || /composio\.dev/i.test(url ?? '');
  if (isComposio) return isSocialPublishAction(tool);
  return false;
}

export const DIRECT_PUBLISH_BLOCKED_MESSAGE =
  'Bị chặn: bot không được đăng thẳng lên kênh. Đăng qua MCP "aios": brand_targets {brandId} để xem kênh của brand, rồi brand_publish {brandId, channelIds, kaneJobId? | text, file?, ownerApproved:true}. AIOS kiểm kênh thuộc brand, kiểm duyệt, rồi tự đăng qua Rocket AI/Composio.';
