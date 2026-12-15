import { useState } from "react";
import { motion } from "framer-motion";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Wallet, TrendingUp, Target, ShoppingBag, Receipt, Megaphone, Filter, PiggyBank, Trophy, Zap, Package, AlertTriangle } from "lucide-react";
import { Card, CardHead, PageHeader, Tabs, Badge, CountUp, DeltaPill, ChartTip, AgentAvatar, Progress } from "@/features/bluewind-studio/components/ui";
import { dayFraction, totals, delta, CHANNELS, PLATFORMS, SEED, type Day } from "@/features/bluewind-studio/lib/metrics";
import { useDays } from "@/features/bluewind-studio/lib/use-days";
import { CREATIVES, AUTO_RULES } from "@/features/bluewind-studio/data/ops";
import { pillarOf } from "@/features/bluewind-studio/data/brand";
import { cn, compact, ddmm, fmt, int, money, pct, sum } from "@/features/bluewind-studio/lib/utils";

type Range = "7" | "30" | "60";
const RANGE_LABEL: Record<Range, string> = { "7": "7 ngày", "30": "30 ngày", "60": "60 ngày" };

function adTotals(days: Day[]) {
  return PLATFORMS.map((p) => {
    const rows = days.map((d) => d.ads[p.id]);
    const spend = sum(rows.map((r) => r.spend));
    const revenue = sum(rows.map((r) => r.revenue));
    const impressions = sum(rows.map((r) => r.impressions));
    const clicks = sum(rows.map((r) => r.clicks));
    const orders = sum(rows.map((r) => r.orders));
    return { ...p, spend, revenue, impressions, clicks, orders, roas: revenue / Math.max(1, spend), cpa: spend / Math.max(1, orders), ctr: (clicks / Math.max(1, impressions)) * 100, cpm: (spend / Math.max(1, impressions)) * 1000 };
  });
}

function Funnel({ days }: { days: Day[] }) {
  const impressions = sum(days.flatMap((d) => PLATFORMS.map((p) => d.ads[p.id].impressions)));
  const clicks = sum(days.flatMap((d) => PLATFORMS.map((p) => d.ads[p.id].clicks)));
  const views = sum(days.map((d) => d.views)) + impressions;
  const orders = sum(days.map((d) => d.orders));
  const atc = Math.round(orders * 3.4);
  const visits = Math.max(clicks, Math.round(atc * 4.6));
  const repeat = Math.round(orders * 0.19);
  const steps = [
    { name: "Lượt xem (video + ads)", v: views },
    { name: "Click vào sản phẩm", v: visits },
    { name: "Thêm vào giỏ", v: atc },
    { name: "Đặt hàng", v: orders },
    { name: "Mua lại (≤ 60 ngày)", v: repeat },
  ];
  return (
    <Card>
      <CardHead icon={<Filter className="h-4 w-4" />} title="Phễu chuyển đổi" sub="Gộp mọi kênh · tỷ lệ là so với bước ngay trước" />
      <div className="space-y-2 px-5 pb-5">
        {steps.map((s, i) => {
          const w = 100 * Math.pow(s.v / steps[0].v, 0.28);
          const conv = i ? (s.v / steps[i - 1].v) * 100 : null;
          return (
            <div key={s.name} className="flex items-center gap-3">
              <div className="w-40 shrink-0 text-[12px] text-mute">{s.name}</div>
              <div className="relative h-9 flex-1">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${w}%` }}
                  transition={{ duration: 0.9, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="flex h-full items-center rounded-xl px-3"
                  style={{ background: `linear-gradient(90deg, rgba(234,88,12,${0.55 - i * 0.07}), rgba(194,65,12,${0.4 - i * 0.05}))` }}
                >
                  <span className="num text-[15px] text-paper">{compact(s.v)}</span>
                </motion.div>
              </div>
              <div className="w-16 text-right text-[12px] tabular">{conv != null ? <span className={conv > 20 ? "text-sage-bright" : "text-fg"}>{pct(conv, conv < 1 ? 2 : 1)}</span> : <span className="text-dim">—</span>}</div>
            </div>
          );
        })}
        <div className="pt-1 text-[11px] text-dim">Điểm rơi lớn nhất: giỏ hàng → đặt hàng ở Shopee (khách so giá). Mai (CSKH) nhắn lại giỏ bỏ quên qua Zalo OA, chốt thêm ~6% đơn.</div>
      </div>
    </Card>
  );
}

function Pacing({ days }: { days: Day[] }) {
  const dec = days.filter((d) => d.date >= "2026-12-01");
  const prevAvg = sum(days.slice(-15, -8).map((d) => d.spend)) / 7;
  const budget = Math.round((prevAvg * 31 * 1.18) / 50e6) * 50e6;
  let cum = 0;
  const rows = Array.from({ length: 31 }, (_, i) => {
    const date = `2026-12-${String(i + 1).padStart(2, "0")}`;
    const d = dec.find((x) => x.date === date);
    if (d) cum += d.spend;
    return { date, plan: Math.round((budget * (i + 1)) / 31), actual: d ? cum : null };
  });
  const usedPct = (cum / budget) * 100;
  const elapsed = (dec.length - 1 + dayFraction()) / 31 * 100;
  return (
    <Card>
      <CardHead icon={<PiggyBank className="h-4 w-4" />} title="Nhịp ngân sách tháng 12" sub={`Ngân sách ads tháng: ${money(budget)} · Tuấn (quảng cáo) giữ nhịp theo kế hoạch, dồn 12.12`} right={<Badge tone={Math.abs(usedPct - elapsed) < 4 ? "sage" : "amber"}>{Math.abs(usedPct - elapsed) < 4 ? "Đúng nhịp" : usedPct > elapsed ? "Tiêu nhanh" : "Tiêu chậm"}</Badge>} />
      <div className="px-5">
        <div className="flex items-end justify-between">
          <div>
            <div className="num text-[26px] text-paper">{money(cum)}</div>
            <div className="text-[11px] text-dim">đã chi · {pct(usedPct)} ngân sách · đã qua {pct(elapsed, 0)} tháng</div>
          </div>
          <div className="text-right text-[11px] text-dim">Còn lại<div className="num text-lg text-fg">{money(budget - cum)}</div></div>
        </div>
        <Progress value={usedPct} className="mt-3 h-2" />
      </div>
      <div className="h-[170px] px-2 pt-3 pb-3">
        <ResponsiveContainer>
          <AreaChart data={rows} margin={{ left: 0, right: 12, top: 6 }}>
            <defs>
              <linearGradient id="pace" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#EA580C" stopOpacity={0.38} /><stop offset="100%" stopColor="#EA580C" stopOpacity={0} /></linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" vertical={false} />
            <XAxis dataKey="date" tickFormatter={ddmm} interval={5} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={(v) => money(v, { short: true })} axisLine={false} tickLine={false} width={50} />
            <Tooltip content={<ChartTip fmtValue={(v) => money(v)} labelFmt={ddmm} />} />
            <ReferenceLine x="2026-12-12" stroke="#D97706" strokeDasharray="3 3" label={{ value: "12.12", fill: "#D97706", fontSize: 10, position: "insideTopRight" }} />
            <Area type="monotone" dataKey="plan" name="Kế hoạch" stroke="var(--muted-foreground)" strokeDasharray="4 4" fill="none" />
            <Area type="monotone" dataKey="actual" name="Thực chi" stroke="#EA580C" strokeWidth={2} fill="url(#pace)" connectNulls={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function SkuSize() {
  const skus = SEED.skus;
  const [color, setColor] = useState<"be" | "hong">("hong");
  return (
    <Card>
      <CardHead icon={<Package className="h-4 w-4" />} title="Sản phẩm · màu · size (60 ngày)" sub="German Trainer chiếm 72% doanh thu · Hải (sàn & kho) cảnh báo tồn theo tốc độ bán" right={<Tabs value={color} onChange={setColor} items={[{ id: "be", label: "Be" }, { id: "hong", label: "Hồng" }]} />} />
      <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:px-5 md:grid-cols-[200px_1fr]">
        <div>
          <div className="relative h-[170px]">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={skus} dataKey="revenue" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none">
                  {skus.map((s) => <Cell key={s.id} fill={s.color} />)}
                </Pie>
                <Tooltip content={<ChartTip fmtValue={(v) => money(v)} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <div className="num text-lg text-paper">{money(sum(skus.map((s) => s.revenue)))}</div>
              <div className="text-[10px] text-dim">doanh thu</div>
            </div>
          </div>
          <div className="mt-2 space-y-1">
            {skus.map((s) => (
              <div key={s.id} className="flex items-center gap-2 text-[11.5px]">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                <span className="truncate text-mute">{s.name}</span>
                <span className="ml-auto tabular text-fg">{pct(s.share * 100, 0)}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[360px] text-[12.5px]">
            <thead className="text-[10.5px] tracking-wider text-dim uppercase">
              <tr><th className="py-1.5 text-left font-medium">Size</th><th className="text-left font-medium">Đã bán</th><th className="text-right font-medium">Tồn</th><th className="text-right font-medium">Đủ bán</th></tr>
            </thead>
            <tbody>
              {SEED.sizes.map((s) => {
                const sold = color === "be" ? s.soldBe : s.soldHong;
                const stock = color === "be" ? s.stockBe : s.stockHong;
                const perDay = (sold / 60) * 2.5; // tốc độ tuần trước 12.12 (~2,5x trung bình 60 ngày)
                const daysLeft = stock / Math.max(0.1, perDay);
                const maxSold = Math.max(...SEED.sizes.map((x) => (color === "be" ? x.soldBe : x.soldHong)));
                return (
                  <tr key={s.size} className="border-t border-line">
                    <td className="py-2 font-medium text-fg">{s.size}</td>
                    <td><div className="flex items-center gap-2"><div className="h-1.5 w-32 rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${(sold / maxSold) * 100}%`, background: color === "be" ? "#64748B" : "#EA580C" }} /></div><span className="tabular text-mute">{int(sold)}</span></div></td>
                    <td className="text-right tabular text-fg">{int(stock)}</td>
                    <td className="text-right">
                      <span className={cn("tabular", daysLeft < 3 ? "font-semibold text-danger" : daysLeft < 7 ? "text-amber" : "text-sage-bright")}>
                        {daysLeft < 3 && <AlertTriangle className="mr-1 inline h-3 w-3" />}{fmt(daysLeft, 1)} ngày
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-2 text-[11px] text-dim">Size 36–38 chiếm 74% lượng bán. Đề xuất nhập thêm đang chờ CEO duyệt ở Agent Team.</div>
        </div>
      </div>
    </Card>
  );
}

function Leaderboard() {
  const rows = [...CREATIVES].sort((a, b) => b.revenue / b.spend - a.revenue / a.spend);
  return (
    <Card>
      <CardHead icon={<Trophy className="h-4 w-4" />} title="Creative leaderboard · 30 ngày" sub="Video chạy ads · Tuấn (quảng cáo) tự chia nhóm scale / giữ / tắt" right={<AgentAvatar id="ads" size={28} />} />
      <div className="overflow-x-auto px-4 pb-5 sm:px-5">
        <table className="w-full min-w-[760px] text-[12.5px]">
          <thead className="text-[10.5px] tracking-wider text-dim uppercase">
            <tr>
              <th className="py-1.5 text-left font-medium">#</th>
              <th className="text-left font-medium">Video</th>
              <th className="text-right font-medium">View</th>
              <th className="text-right font-medium">CTR</th>
              <th className="text-right font-medium">Chi</th>
              <th className="text-right font-medium">Đơn</th>
              <th className="text-right font-medium">Doanh thu</th>
              <th className="text-right font-medium">ROAS</th>
              <th className="text-right font-medium">CPA</th>
              <th className="pl-3 text-left font-medium">Quyết định</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c, i) => {
              const roas = c.revenue / c.spend;
              return (
                <motion.tr key={c.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="border-t border-line hover:bg-wine/[0.02]">
                  <td className="py-2 text-dim">{i + 1}</td>
                  <td>
                    <div className="flex items-center gap-2.5">
                      <img src={c.thumb} alt={c.name} loading="lazy" className="h-11 w-8 rounded-md object-cover" />
                      <div>
                        <div className="font-medium text-fg">{c.name}</div>
                        <div className="flex items-center gap-1 text-[10.5px] text-dim"><span className="h-1.5 w-1.5 rounded-full" style={{ background: pillarOf(c.pillar).color }} />{pillarOf(c.pillar).name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="text-right tabular text-mute">{compact(c.views)}</td>
                  <td className="text-right tabular text-mute">{pct(c.ctr)}</td>
                  <td className="text-right tabular text-mute">{money(c.spend)}</td>
                  <td className="text-right tabular text-mute">{int(c.orders)}</td>
                  <td className="text-right tabular text-fg">{money(c.revenue)}</td>
                  <td className="text-right"><span className={cn("num tabular", roas >= 6 ? "text-sage-bright" : roas >= 4 ? "text-fg" : "text-amber")}>{fmt(roas, 1)}x</span></td>
                  <td className="text-right tabular text-mute">{int(c.spend / c.orders / 1000)}k</td>
                  <td className="pl-3">
                    <Badge tone={c.status === "scale" ? "sage" : c.status === "giữ" ? "gold" : "danger"}>{c.status === "scale" ? "▲ Scale" : c.status === "giữ" ? "Giữ" : "Tắt"}</Badge>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Rules() {
  const [rules, setRules] = useState(AUTO_RULES);
  return (
    <Card id="rules">
      <CardHead icon={<Zap className="h-4 w-4" />} title="Luật tự động" sub="Tuấn (quảng cáo) chạy mỗi 2 giờ · vượt hạn mức thì gửi CEO duyệt" />
      <div className="space-y-2 px-5 pb-5">
        {rules.map((r) => (
          <div key={r.id} className={cn("flex items-center gap-3 rounded-2xl border p-3 transition-colors", r.on ? "border-line bg-wine/[0.035]" : "border-line/60 bg-transparent opacity-60")}>
            <button
              onClick={() => setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x)))}
              className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer", r.on ? "bg-sage" : "bg-wine/10")}
              aria-label={r.on ? "Tắt luật" : "Bật luật"}
            >
              <motion.span layout className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-paper", r.on ? "right-0.5" : "left-0.5")} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium text-fg">{r.name}</div>
              <div className="text-[11.5px] text-dim"><span className="text-mute">Khi</span> {r.cond} <span className="text-mute">→</span> {r.action}</div>
            </div>
            <div className="text-right text-[11px] text-dim">Đã chạy<div className="num text-sm text-fg">{r.fired}×</div></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function Ads() {
  const { days: all } = useDays();
  const [range, setRange] = useState<Range>("30");
  const n = Number(range);
  const days = all.slice(-n);
  const prev = all.slice(-2 * n, -n);
  const t = totals(days);
  const p = totals(prev.length ? prev : days);
  const ads = adTotals(days);
  const adSpend = sum(ads.map((a) => a.spend));
  const adRev = sum(ads.map((a) => a.revenue));

  const kpis = [
    { l: "Doanh thu", v: t.revenue, f: (x: number) => money(x), d: delta(t.revenue, p.revenue), i: Wallet },
    { l: "Chi phí ads", v: t.spend, f: (x: number) => money(x), d: delta(t.spend, p.spend), i: Megaphone, invert: true },
    { l: "ROAS blended", v: t.roas, f: (x: number) => `${fmt(x, 2)}x`, d: delta(t.roas, p.roas), i: TrendingUp },
    { l: "CPA", v: t.cpa, f: (x: number) => `${int(x / 1000)}k`, d: delta(t.cpa, p.cpa), i: Target, invert: true },
    { l: "AOV", v: t.aov, f: (x: number) => `${int(x / 1000)}k`, d: delta(t.aov, p.aov), i: Receipt },
    { l: "Đơn hàng", v: t.orders, f: (x: number) => int(x), d: delta(t.orders, p.orders), i: ShoppingBag },
  ];

  const chart = days.map((d) => ({
    date: d.date,
    ...Object.fromEntries(PLATFORMS.map((pf) => [pf.id, d.ads[pf.id].spend])),
    roas: +(d.revenue / Math.max(1, d.spend)).toFixed(2),
  }));
  const byChannel = CHANNELS.map((c) => ({ ...c, revenue: sum(days.map((d) => d.byChannel[c.id].revenue)), orders: sum(days.map((d) => d.byChannel[c.id].orders)) })).sort((a, b) => b.revenue - a.revenue);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ads & Revenue Command"
        sub="Chi tiêu, doanh thu và hiệu quả theo từng nền tảng, kênh bán, sản phẩm và size. Mọi con số khớp với Command Center."
        right={<Tabs value={range} onChange={setRange} items={(["7", "30", "60"] as Range[]).map((r) => ({ id: r, label: RANGE_LABEL[r] }))} />}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((k) => (
          <Card key={k.l} className="p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-[11.5px] text-mute"><span className="truncate">{k.l}</span><k.i className="h-3.5 w-3.5 shrink-0 text-pink/70" /></div>
            <div className="num mt-1.5 text-[22px] leading-none font-semibold text-foreground sm:text-[24px]"><CountUp key={range + k.l} value={k.v} format={k.f} /></div>
            <div className="mt-2 flex flex-wrap items-center gap-1 text-[10.5px] text-dim"><DeltaPill value={k.d} invert={k.invert} /><span>vs {RANGE_LABEL[range]} trước</span></div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.55fr_1fr]">
        <Card>
          <CardHead icon={<Megaphone className="h-4 w-4" />} title="Chi ads theo nền tảng & ROAS blended" sub="Cột chồng: chi/ngày · đường: ROAS blended (doanh thu tất cả kênh / chi ads)" />
          <div className="h-[290px] px-2 pb-4">
            <ResponsiveContainer>
              <ComposedChart data={chart} margin={{ left: 0, right: 8, top: 6 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={ddmm} interval={Math.max(0, Math.floor(n / 8) - 1)} axisLine={false} tickLine={false} />
                <YAxis yAxisId="l" tickFormatter={(v) => money(v, { short: true })} axisLine={false} tickLine={false} width={50} />
                <YAxis yAxisId="r" orientation="right" tickFormatter={(v) => `${v}x`} axisLine={false} tickLine={false} width={34} domain={[0, 6]} />
                <Tooltip content={<ChartTip fmtValue={(v, k) => (k === "roas" ? `${fmt(v, 2)}x` : money(v))} labelFmt={ddmm} />} />
                {PLATFORMS.map((pf, i) => (
                  <Bar key={pf.id} yAxisId="l" dataKey={pf.id} name={pf.name} stackId="s" fill={pf.color} fillOpacity={0.8} radius={i === PLATFORMS.length - 1 ? [4, 4, 0, 0] : 0} />
                ))}
                <Line yAxisId="r" dataKey="roas" name="ROAS" stroke="var(--foreground)" strokeWidth={2} dot={false} type="monotone" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHead icon={<Wallet className="h-4 w-4" />} title="Doanh thu theo kênh bán" sub={`${RANGE_LABEL[range]} · tổng ${money(t.revenue)}`} />
          <div className="h-[290px] px-2 pb-4">
            <ResponsiveContainer>
              <BarChart data={byChannel} layout="vertical" margin={{ left: 8, right: 56 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={150} axisLine={false} tickLine={false} tick={{ fontSize: 11.5, fill: "var(--muted-foreground)" }} />
                <Tooltip cursor={{ fill: "rgba(234,88,12,0.06)" }} content={<ChartTip fmtValue={(v) => money(v)} />} />
                <Bar dataKey="revenue" name="Doanh thu" radius={[0, 6, 6, 0]} barSize={20} label={{ position: "right", fill: "var(--foreground)", fontSize: 11, formatter: (v: unknown) => money(Number(v)) }}>
                  {byChannel.map((c) => <Cell key={c.id} fill={c.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card>
        <CardHead icon={<TrendingUp className="h-4 w-4" />} title="Hiệu quả từng nền tảng quảng cáo" sub={`${RANGE_LABEL[range]} · chi ${money(adSpend)} · doanh thu ghi nhận trên nền tảng ${money(adRev)}`} />
        <div className="grid grid-cols-1 gap-3 px-4 pb-5 sm:grid-cols-2 sm:px-5 xl:grid-cols-4">
          {ads.map((a) => (
            <div key={a.id} className="rounded-xl border border-line bg-muted/40 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-fg"><span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />{a.name}</div>
                <span className={cn("num text-lg", a.roas >= 4 ? "text-sage-bright" : a.roas >= 3 ? "text-fg" : "text-amber")}>{fmt(a.roas, 2)}x</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-y-2 text-[11.5px]">
                <div><div className="text-dim">Chi</div><div className="tabular text-fg">{money(a.spend)}</div></div>
                <div><div className="text-dim">Doanh thu</div><div className="tabular text-fg">{money(a.revenue)}</div></div>
                <div><div className="text-dim">CPA</div><div className="tabular text-fg">{int(a.cpa / 1000)}k</div></div>
                <div><div className="text-dim">CTR</div><div className="tabular text-fg">{pct(a.ctr, 2)}</div></div>
                <div><div className="text-dim">CPM</div><div className="tabular text-fg">{int(a.cpm / 1000)}k</div></div>
                <div><div className="text-dim">Tỷ trọng chi</div><div className="tabular text-fg">{pct((a.spend / adSpend) * 100, 0)}</div></div>
              </div>
              <div className="mt-3 h-10">
                <ResponsiveContainer>
                  <AreaChart data={days.map((d) => ({ v: d.ads[a.id].revenue / Math.max(1, d.ads[a.id].spend) }))}>
                    <Area type="monotone" dataKey="v" stroke={a.color} fill={a.color} fillOpacity={0.12} strokeWidth={1.5} dot={false} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Funnel days={days} />
        <Pacing days={all} />
      </div>

      <Leaderboard />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
        <SkuSize />
        <Rules />
      </div>
    </div>
  );
}
