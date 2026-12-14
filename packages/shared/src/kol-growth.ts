// Tab Growth của trang KOL (/kol/:id?tab=growth). KOL ở AIOS là nhân vật thư viện (cast, mã ch_…) không có kênh riêng:
// số liệu gộp từ các kênh của mọi thương hiệu có KOL này trong danh sách KOL (brand.kolIds).
// Mượn bố cục tab Growth của Freedom OS (web/src/pages/kol/KolGrowthTab.tsx), bỏ phần chi tiêu studio và trụ cột.

export const KOL_GROWTH_PERIODS = [7, 30, 90] as const;

export interface KolGrowthTotals {
  posts: number;
  /** Bài dạng video hoặc reel. */
  videos: number;
  views: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  /** Thích + bình luận + chia sẻ. */
  interactions: number;
  /** Tương tác ÷ tiếp cận (YouTube: ÷ lượt xem), 0–1; null khi chưa có mẫu số. */
  engagementRate: number | null;
}

export interface KolGrowthChannel {
  id: string;
  platform: string;
  name: string;
  brandName: string | null;
  /** Người theo dõi mới nhất (có thể trước kỳ). */
  followers: number | null;
  /** Người theo dõi mỗi ngày trong kỳ. */
  series: { day: string; followers: number }[];
}

export interface KolGrowthDay {
  day: string;
  posts: number;
  /** Số cả kênh theo ngày (mkt_channel_daily), gộp mọi kênh. */
  views: number;
  reach: number;
  engagements: number;
  followsGained: number;
}

export interface KolGrowthBreakdown { key: string; posts: number; views: number; interactions: number; engagementRate: number | null }

export interface KolGrowthPost {
  id: string;
  title: string;
  channelName: string;
  platform: string;
  format: string;
  permalink: string | null;
  thumbUrl: string | null;
  publishedAt: string;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  engagementRate: number | null;
}

export interface KolGrowthDto {
  kol: { id: string; name: string; role: string; hasImage: boolean };
  brands: { id: string; name: string; main: boolean }[];
  days: number;
  /** Ngày đầu và cuối của kỳ (giờ Việt Nam). */
  start: string;
  end: string;
  channels: KolGrowthChannel[];
  totals: KolGrowthTotals;
  /** Cùng chỉ số cho bài đăng trong kỳ liền trước, cùng độ dài. */
  previous: KolGrowthTotals;
  daily: KolGrowthDay[];
  platforms: KolGrowthBreakdown[];
  formats: KolGrowthBreakdown[];
  /** Giờ đăng (0–23, giờ Việt Nam) → tương tác trung bình của bài đăng giờ đó. */
  hours: { hour: number; posts: number; avgInteractions: number | null }[];
  topPosts: KolGrowthPost[];
  /** Lần chụp số đo bài mới nhất (ISO), null khi chưa có. */
  updatedAt: string | null;
}
