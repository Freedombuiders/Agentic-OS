import seedJson from "@/features/bluewind-studio/data/seed.json";
import { sum } from "./utils";

export const CHANNELS = [
  { id: "tiktokshop", name: "TikTok Shop", color: "#E7BEC5" },
  { id: "shopee", name: "Shopee", color: "#D4B7AD" },
  { id: "lazada", name: "Lazada", color: "#B77F8A" },
  { id: "website", name: "Website bluewind.vn", color: "#E6D9CF" },
  { id: "social", name: "Facebook/IG · Zalo · Messenger", color: "#7FB08C" },
  { id: "pos", name: "Cửa hàng (POS)", color: "#74404A" },
] as const;
export type ChannelId = (typeof CHANNELS)[number]["id"];

export const PLATFORMS = [
  { id: "tiktok", name: "TikTok Ads", color: "#E7BEC5" },
  { id: "meta", name: "Meta Ads", color: "#D4B7AD" },
  { id: "shopee", name: "Shopee Ads", color: "#E2B26B" },
  { id: "google", name: "Google Ads", color: "#7FB08C" },
] as const;
export type PlatformId = (typeof PLATFORMS)[number]["id"];

type AdRow = { spend: number; revenue: number; impressions: number; clicks: number; orders: number };
type RawDay = {
  date: string;
  revenue: Record<ChannelId, number>;
  orders: Record<ChannelId, number>;
  ads: Record<PlatformId, AdRow>;
  videos: number;
  views: number;
  leads: number;
  followers: number;
};
type Seed = {
  start: string;
  osOn: string;
  days: RawDay[];
  skus: { id: string; name: string; share: number; color: string; revenue: number; units: number }[];
  sizes: { size: number; soldBe: number; soldHong: number; stockBe: number; stockHong: number }[];
  heat: number[][];
};
export const SEED = seedJson as unknown as Seed;
export const TODAY = SEED.days[SEED.days.length - 1].date; // 2026-12-07 — ngày giả lập "hôm nay"
export const OS_ON = SEED.osOn;

/** Tỷ lệ doanh thu của ngày đã diễn ra tính tới giờ hiện tại (đường cong mua sắm trong ngày). */
export function dayFraction(now = new Date()) {
  const h = now.getHours() + now.getMinutes() / 60;
  // mật độ theo giờ: thấp ban đêm, đỉnh trưa và tối
  const w = (x: number) => 0.15 + Math.exp(-((x - 12) ** 2) / 8) * 0.9 + Math.exp(-((x - 21) ** 2) / 5) * 1.4;
  let tot = 0, done = 0;
  for (let x = 0; x < 24; x += 0.25) {
    tot += w(x);
    if (x < h) done += w(x);
  }
  return Math.max(0.03, done / tot);
}

export type Day = {
  date: string;
  revenue: number;
  orders: number;
  byChannel: Record<ChannelId, { revenue: number; orders: number }>;
  ads: Record<PlatformId, AdRow>;
  spend: number;
  adRevenue: number;
  videos: number;
  views: number;
  leads: number;
  followers: number;
  partial: boolean;
};

/** Danh sách ngày đã áp tỷ lệ "hôm nay" — mọi màn dùng chung hàm này nên số luôn khớp. */
export function getDays(frac = dayFraction()): Day[] {
  return SEED.days.map((d, i) => {
    const isToday = i === SEED.days.length - 1;
    const f = isToday ? frac : 1;
    const byChannel = Object.fromEntries(
      CHANNELS.map((c) => [c.id, { revenue: Math.round(d.revenue[c.id] * f), orders: Math.round(d.orders[c.id] * f) }]),
    ) as Day["byChannel"];
    const ads = Object.fromEntries(
      PLATFORMS.map((p) => {
        const a = d.ads[p.id];
        return [p.id, { spend: Math.round(a.spend * f), revenue: Math.round(a.revenue * f), impressions: Math.round(a.impressions * f), clicks: Math.round(a.clicks * f), orders: Math.round(a.orders * f) }];
      }),
    ) as Day["ads"];
    return {
      date: d.date,
      byChannel,
      ads,
      revenue: sum(Object.values(byChannel).map((x) => x.revenue)),
      orders: sum(Object.values(byChannel).map((x) => x.orders)),
      spend: sum(Object.values(ads).map((x) => x.spend)),
      adRevenue: sum(Object.values(ads).map((x) => x.revenue)),
      videos: isToday ? Math.max(1, Math.round(d.videos * Math.min(1, frac * 1.6))) : d.videos,
      views: Math.round(d.views * (isToday ? Math.min(1, 0.35 + frac) : 1)),
      leads: Math.round(d.leads * f),
      followers: d.followers,
      partial: isToday,
    };
  });
}

export function totals(days: Day[]) {
  const revenue = sum(days.map((d) => d.revenue));
  const orders = sum(days.map((d) => d.orders));
  const spend = sum(days.map((d) => d.spend));
  return { revenue, orders, spend, roas: revenue / Math.max(1, spend), aov: revenue / Math.max(1, orders), cpa: spend / Math.max(1, orders) };
}

/** So sánh 2 khoảng: % thay đổi */
export const delta = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
