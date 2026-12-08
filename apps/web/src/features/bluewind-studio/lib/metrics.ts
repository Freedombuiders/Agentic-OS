import seedJson from "@/features/bluewind-studio/data/seed.json";
import { sum } from "./utils";

export const CHANNELS = [
  { id: "tiktokshop", name: "TikTok Shop", color: "#C7808E" },
  { id: "shopee", name: "Shopee", color: "#A5806F" },
  { id: "lazada", name: "Lazada", color: "#B77F8A" },
  { id: "website", name: "Website bluewind.vn", color: "#A8927F" },
  { id: "social", name: "Facebook/IG · Zalo · Messenger", color: "#3F8A59" },
  { id: "pos", name: "Cửa hàng (POS)", color: "#74404A" },
] as const;
export type ChannelId = (typeof CHANNELS)[number]["id"];

export const PLATFORMS = [
  { id: "tiktok", name: "TikTok Ads", color: "#C7808E" },
  { id: "meta", name: "Meta Ads", color: "#A5806F" },
  { id: "shopee", name: "Shopee Ads", color: "#C2862A" },
  { id: "google", name: "Google Ads", color: "#3F8A59" },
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

/** Ngày theo giờ máy, dạng YYYY-MM-DD. */
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const nextIso = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return isoDay(d);
};

/**
 * [BW] Seed kết thúc 07/12/2026. Sang ngày thật sau đó thì nối thêm ngày (chép ngày cùng thứ của tuần trước)
 * để ngày cuối biểu đồ luôn là hôm nay; giữ đúng số ngày của seed để các mốc 11.11, Black Friday không bị xô.
 */
function rawDays(now: Date): RawDay[] {
  const today = isoDay(now);
  const days = SEED.days.slice();
  for (let guard = 0; days[days.length - 1].date < today && guard < 120; guard++) {
    const last = days[days.length - 1];
    const prev = days[days.length - 2];
    days.push({ ...days[days.length - 7], date: nextIso(last.date), followers: last.followers + Math.max(0, last.followers - prev.followers) });
  }
  return days.slice(-SEED.days.length);
}

/**
 * [BW] Số thật từ sổ đơn (GET /api/commerce/summary): cùng nguồn với tab Hôm nay, màn Bán hàng và bot báo cáo.
 * Có thì doanh thu/đơn của mọi màn Studio khớp sổ đơn: hôm nay lấy đúng số trong sổ, các ngày trước co theo tỷ lệ
 * giữa 29 ngày đã chốt trong sổ và 29 ngày tương ứng của seed (giữ dáng biểu đồ, ROAS, các mốc).
 */
export type Calibration = {
  today: { revenue: number; orders: number };
  d30: { revenue: number; orders: number };
  todayByChannel?: Partial<Record<string, number>>;
};
let lastCal: Calibration | undefined;
/** Màn nào đã tải sổ đơn thì ghi lại, để chỗ không có hook (trả lời mô phỏng của agent) dùng cùng số. */
export const rememberCalibration = (c: Calibration | undefined) => {
  if (c) lastCal = c;
};

function dayFromRaw(d: RawDay, f: number, isToday: boolean, frac: number, kRev = 1, kOrd = 1): Day {
  const byChannel = Object.fromEntries(
    CHANNELS.map((c) => [c.id, { revenue: Math.round(d.revenue[c.id] * f * kRev), orders: Math.round(d.orders[c.id] * f * kOrd) }]),
  ) as Day["byChannel"];
  const ads = Object.fromEntries(
    PLATFORMS.map((p) => {
      const a = d.ads[p.id];
      const k = f * kRev;
      return [p.id, { spend: Math.round(a.spend * k), revenue: Math.round(a.revenue * k), impressions: Math.round(a.impressions * k), clicks: Math.round(a.clicks * k), orders: Math.round(a.orders * f * kOrd) }];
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
    leads: Math.round(d.leads * (isToday ? frac : 1)),
    followers: d.followers,
    partial: isToday,
  };
}

/** Danh sách ngày đã áp tỷ lệ "hôm nay" (và khớp sổ đơn nếu có) — mọi màn dùng chung hàm này nên số luôn khớp. */
export function getDays(frac = dayFraction(), now = new Date(), cal: Calibration | undefined = lastCal): Day[] {
  const raw = rawDays(now);
  const n = raw.length;
  if (!cal || cal.d30.revenue <= 0) return raw.map((d, i) => dayFromRaw(d, i === n - 1 ? frac : 1, i === n - 1, frac));

  // 29 ngày đã chốt (không tính hôm nay) để so tỷ lệ.
  const ref = raw.slice(-30, -1);
  const simRev = sum(ref.map((d) => sum(CHANNELS.map((c) => d.revenue[c.id]))));
  const simOrd = sum(ref.map((d) => sum(CHANNELS.map((c) => d.orders[c.id]))));
  const kRev = simRev ? Math.max(0, cal.d30.revenue - cal.today.revenue) / simRev : 1;
  const kOrd = simOrd ? Math.max(0, cal.d30.orders - cal.today.orders) / simOrd : 1;
  const days = raw.slice(0, -1).map((d) => dayFromRaw(d, 1, false, frac, kRev, kOrd));

  // Hôm nay: đúng số trong sổ; chia kênh theo sổ nếu có, không thì theo tỷ trọng của seed.
  const t = raw[n - 1];
  const tRev = sum(CHANNELS.map((c) => t.revenue[c.id]));
  const tOrd = sum(CHANNELS.map((c) => t.orders[c.id]));
  const today = dayFromRaw(t, 1, true, frac, tRev ? cal.today.revenue / tRev : 0, tOrd ? cal.today.orders / tOrd : 0);
  const real = cal.todayByChannel;
  const realTot = real ? sum(Object.values(real).map((v) => v ?? 0)) : 0;
  if (real && realTot > 0) {
    const map: Record<ChannelId, number> = {
      tiktokshop: real.tiktokshop ?? 0, shopee: real.shopee ?? 0, lazada: real.lazada ?? 0,
      website: real.website ?? 0, social: (real.facebook ?? 0) + (real.zalo ?? 0) + (real.social ?? 0), pos: real.pos ?? 0,
    };
    for (const c of CHANNELS) {
      today.byChannel[c.id] = { revenue: map[c.id], orders: Math.round((cal.today.orders * map[c.id]) / realTot) };
    }
  }
  // Giữ tổng đúng bằng sổ (làm tròn theo kênh có thể lệch 1 đơn / vài đồng).
  today.revenue = cal.today.revenue;
  today.orders = cal.today.orders;
  return [...days, today];
}

export function totals(days: Day[]) {
  const revenue = sum(days.map((d) => d.revenue));
  const orders = sum(days.map((d) => d.orders));
  const spend = sum(days.map((d) => d.spend));
  return { revenue, orders, spend, roas: revenue / Math.max(1, spend), aov: revenue / Math.max(1, orders), cpa: spend / Math.max(1, orders) };
}

/** So sánh 2 khoảng: % thay đổi */
export const delta = (a: number, b: number) => (b ? ((a - b) / b) * 100 : 0);
