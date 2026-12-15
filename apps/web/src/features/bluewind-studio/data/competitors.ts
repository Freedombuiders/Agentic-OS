// Dream 100 / Radar. Handle chỉ ghi khi đã kiểm bằng web search (07/12/2026) hoặc khách cung cấp;
// brand chưa xác minh handle thì để null — không bịa. Follower/view là số mô phỏng theo quy mô brand.

export type Competitor = {
  id: string;
  name: string;
  handle: string | null;
  handleSource?: string;
  market: "VN" | "Quốc tế";
  segment: string;
  followers: number;
  videosPerWeek: number;
  avgViews: number;
  engagement: number; // %
  growth: number; // % follower 30 ngày
  color: string;
  isUs?: boolean;
};

export const COMPETITORS: Competitor[] = [
  { id: "bluewind", name: "MyAgenticOS", handle: "@myagenticos", handleSource: "Template mẫu", market: "VN", segment: "Thương hiệu mẫu D2C", followers: 48600, videosPerWeek: 21, avgViews: 38400, engagement: 6.8, growth: 41.2, color: "#EA580C", isUs: true },
  { id: "sheii", name: "Sheii Height", handle: "@sheii_height_vn", handleSource: "Khách cung cấp", market: "VN", segment: "Giày tăng chiều cao", followers: 186000, videosPerWeek: 14, avgViews: 52000, engagement: 5.9, growth: 12.4, color: "#2563EB" },
  { id: "juno", name: "Juno", handle: "@junoofficial", handleSource: "tiktok.com/@junoofficial", market: "VN", segment: "Giày túi nữ đại trà", followers: 512000, videosPerWeek: 10, avgViews: 41000, engagement: 3.1, growth: 3.2, color: "#64748B" },
  { id: "vascara", name: "Vascara", handle: "@vascara.official", handleSource: "tiktok.com/@vascara.official", market: "VN", segment: "Giày túi nữ", followers: 104000, videosPerWeek: 6, avgViews: 12500, engagement: 2.4, growth: 1.8, color: "#71717A" },
  { id: "ananas", name: "Ananas", handle: "@ananassneaker", handleSource: "tiktok.com/@ananassneaker", market: "VN", segment: "Sneaker local", followers: 3650, videosPerWeek: 2, avgViews: 2100, engagement: 4.1, growth: 2.6, color: "#D97706" },
  { id: "bitis", name: "Biti's Hunter", handle: null, market: "VN", segment: "Sneaker đại trà", followers: 690000, videosPerWeek: 8, avgViews: 64000, engagement: 2.9, growth: 2.1, color: "#52525B" },
  { id: "mwc", name: "MWC", handle: null, market: "VN", segment: "Giày nữ bình dân", followers: 820000, videosPerWeek: 18, avgViews: 47000, engagement: 3.6, growth: 4.4, color: "#0891B2" },
  { id: "hapas", name: "Hapas", handle: null, market: "VN", segment: "Túi giày nữ", followers: 265000, videosPerWeek: 9, avgViews: 21000, engagement: 3.3, growth: 3.9, color: "#6366F1" },
  { id: "zucia", name: "Zucia", handle: null, market: "VN", segment: "Giày nữ công sở", followers: 158000, videosPerWeek: 7, avgViews: 18000, engagement: 3.8, growth: 5.6, color: "#0D9488" },
  { id: "erosska", name: "Erosska", handle: null, market: "VN", segment: "Giày nữ Shopee", followers: 72000, videosPerWeek: 12, avgViews: 15500, engagement: 4.6, growth: 8.9, color: "#15803D" },
  { id: "shop-tang-cao", name: "Shop tăng chiều cao nữ (TikTok Shop)", handle: null, market: "VN", segment: "Nhóm 6 shop affiliate", followers: 240000, videosPerWeek: 35, avgViews: 29000, engagement: 5.2, growth: 18.7, color: "#C2410C" },
  { id: "onitsuka", name: "Onitsuka Tiger", handle: null, market: "Quốc tế", segment: "Mexico 66 · retro", followers: 1450000, videosPerWeek: 5, avgViews: 210000, engagement: 4.4, growth: 6.1, color: "#EA580C" },
  { id: "adidas", name: "adidas Originals", handle: null, market: "Quốc tế", segment: "Samba / Gazelle · T-toe", followers: 4100000, videosPerWeek: 6, avgViews: 380000, engagement: 3.2, growth: 2.3, color: "#2563EB" },
  { id: "puma", name: "Puma", handle: null, market: "Quốc tế", segment: "Palermo / Speedcat", followers: 2600000, videosPerWeek: 7, avgViews: 240000, engagement: 3.0, growth: 3.4, color: "#D97706" },
  { id: "veja", name: "Veja", handle: null, market: "Quốc tế", segment: "Sneaker da tối giản", followers: 390000, videosPerWeek: 3, avgViews: 46000, engagement: 3.7, growth: 2.9, color: "#15803D" },
  { id: "margiela", name: "Maison Margiela Replica", handle: null, market: "Quốc tế", segment: "GAT gốc (German Army Trainer)", followers: 880000, videosPerWeek: 2, avgViews: 95000, engagement: 3.9, growth: 1.7, color: "#64748B" },
  { id: "ck", name: "Charles & Keith", handle: null, market: "Quốc tế", segment: "Giày nữ thời trang", followers: 1200000, videosPerWeek: 9, avgViews: 120000, engagement: 2.8, growth: 3.1, color: "#0891B2" },
  { id: "kr-height", name: "Brand giày tăng cao Hàn Quốc", handle: null, market: "Quốc tế", segment: "Nhóm 3 kênh K-height", followers: 560000, videosPerWeek: 11, avgViews: 135000, engagement: 6.3, growth: 14.2, color: "#F59E0B" },
  { id: "cn-height", name: "Brand giày tăng cao Trung Quốc", handle: null, market: "Quốc tế", segment: "Nhóm 4 kênh Douyin/TikTok", followers: 930000, videosPerWeek: 24, avgViews: 175000, engagement: 5.1, growth: 11.5, color: "#52525B" },
];

export const competitorOf = (id: string) => COMPETITORS.find((c) => c.id === id)!;
