import { useMemo, useState } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Area, AreaChart, CartesianGrid, Line, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceArea } from "recharts";
import { ArrowRight, Wallet, ShoppingBag, Target, Clapperboard, Eye, MessageCircle, Activity, CheckCircle2, XCircle, Sparkles, Flame } from "lucide-react";
import { Card, CardHead, CountUp, DeltaPill, AgentAvatar, Badge, Button, ChartTip, useInterval, Dot } from "@/features/bluewind-studio/components/ui";
import { RadarCard } from "@/features/bluewind-studio/components/VideoCard";
import { totals, OS_ON, CHANNELS, delta } from "@/features/bluewind-studio/lib/metrics";
import { useDays } from "@/features/bluewind-studio/lib/use-days";
import { money, int, compact, fmt, ddmm, cn } from "@/features/bluewind-studio/lib/utils";
import { RADAR, FEED, APPROVALS } from "@/features/bluewind-studio/data/ops";
import { agentOf, agentLabel } from "@/features/bluewind-studio/data/agents";

function greeting(h: number) {
  if (h < 11) return "Chào buổi sáng";
  if (h < 14) return "Chào buổi trưa";
  if (h < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

// [BW] Ngày thật trên đầu trang (trước đây ghi cứng "Chủ nhật, 07/12/2026") và số ngày còn tới 12.12.
function todayLabel(now: Date) {
  const s = now.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function daysTo1212(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), 11, 12);
  if (target < start) target = new Date(now.getFullYear() + 1, 11, 12);
  return Math.round((target.getTime() - start.getTime()) / 86400000);
}

function Spark({ data, color = "#C7808E" }: { data: number[]; color?: string }) {
  const id = useMemo(() => "g" + Math.random().toString(36).slice(2), []);
  return (
    <ResponsiveContainer width="100%" height={36}>
      <AreaChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.45} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.6} fill={`url(#${id})`} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function Hub() {
  const { days, frac, now, real } = useDays();
  const today = days[days.length - 1];
  const yRaw = days[days.length - 2];
  // so với cùng giờ hôm qua; doanh thu/đơn lấy từ sổ đơn (real) là số cả ngày nên so với cả ngày hôm qua
  const fy = real ? 1 : frac;
  const y = { revenue: yRaw.revenue * fy, orders: yRaw.orders * fy, roas: yRaw.revenue / yRaw.spend, views: yRaw.views, leads: yRaw.leads * frac, videos: yRaw.videos };
  const last14 = days.slice(-15, -1);
  const kpis = [
    { label: "Doanh thu hôm nay", icon: Wallet, value: today.revenue, fmt: (n: number) => money(n), d: delta(today.revenue, y.revenue), spark: last14.map((d) => d.revenue) },
    { label: "Đơn hàng", icon: ShoppingBag, value: today.orders, fmt: (n: number) => int(n), d: delta(today.orders, y.orders), spark: last14.map((d) => d.orders) },
    { label: "ROAS blended", icon: Target, value: today.revenue / today.spend, fmt: (n: number) => `${fmt(n, 2)}x`, d: delta(today.revenue / today.spend, y.roas), spark: last14.map((d) => d.revenue / d.spend), color: "#C2862A" },
    { label: "Video mới", icon: Clapperboard, value: today.videos, fmt: (n: number) => int(n), d: delta(today.videos, y.videos), spark: last14.map((d) => d.videos), color: "#A5806F" },
    { label: "View 24h", icon: Eye, value: today.views, fmt: (n: number) => compact(n), d: delta(today.views, y.views), spark: last14.map((d) => d.views), color: "#3F8A59" },
    { label: "Lead Zalo", icon: MessageCircle, value: today.leads, fmt: (n: number) => int(n), d: delta(today.leads, y.leads), spark: last14.map((d) => d.leads) },
  ];

  const chart = days.map((d) => ({ date: d.date, revenue: d.revenue, spend: d.spend, roas: d.revenue / Math.max(1, d.spend) }));
  const before = totals(days.slice(0, 14));
  const after = totals(days.slice(-15, -1));
  const lift = delta(after.revenue / 14, before.revenue / 14);
  const sixty = totals(days);

  // feed realtime
  const [feed, setFeed] = useState(() => FEED.slice(0, 7).map((f, i) => ({ ...f, key: i, at: new Date(now.getTime() - (i + 1) * 97000) })));
  const [cursor, setCursor] = useState(7);
  useInterval(() => {
    const f = FEED[cursor % FEED.length];
    setFeed((xs) => [{ ...f, key: cursor, at: new Date() }, ...xs].slice(0, 9));
    setCursor((c) => c + 1);
  }, 3800);

  const [decided, setDecided] = useState<Record<string, "ok" | "no">>({});
  const wins = RADAR.filter((r) => r.window === "today").sort((a, b) => b.score - a.score).slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card glow className="relative overflow-hidden p-6">
        <div className="absolute inset-0 grid-bg opacity-40" />
        <div className="absolute -top-24 right-10 h-64 w-64 rounded-full bg-pink/15 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs text-mute">
              <Dot />
              <span>{todayLabel(now)} · {now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} · Ngày vận hành thứ 60</span>
            </div>
            <h1 className="mt-2 font-serif text-[34px] leading-tight font-semibold text-paper">
              {greeting(now.getHours())}, <span className="shimmer-text italic">Bluewind</span>.
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px] text-fg/90">
              <Sparkles className="h-4 w-4 text-gold" />
              <span className="text-mute">Hôm nay hệ thống tập trung vào:</span>
              <Badge tone="pink">Scale K7 Before/After</Badge>
              <Badge tone="gold">{daysTo1212(now) === 0 ? "Hôm nay là 12.12" : `Chuẩn bị 12.12 · còn ${daysTo1212(now)} ngày`}</Badge>
              <Badge tone="amber">Bổ sung size 37 Hồng</Badge>
            </div>
          </div>
          <div className="flex gap-6">
            <div>
              <div className="text-[11px] text-dim">Doanh thu 60 ngày</div>
              <div className="num text-[26px] text-paper"><CountUp value={sixty.revenue} format={(n) => money(n)} /></div>
            </div>
            <div>
              <div className="text-[11px] text-dim">Doanh thu/ngày từ khi bật OS</div>
              <div className="num flex items-center text-[26px] text-sage-bright">+<CountUp value={lift} format={(n) => `${fmt(n, 0)}%`} /></div>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI */}
      <div className="grid grid-cols-6 gap-3">
        {kpis.map((k, i) => (
          <motion.div key={k.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="p-4 pb-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11.5px] text-mute"><k.icon className="h-3.5 w-3.5 text-pink-deep" />{k.label}</span>
              </div>
              <div className="num mt-1.5 text-[26px] leading-none text-paper"><CountUp value={k.value} format={k.fmt} /></div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-dim"><DeltaPill value={k.d} /> vs hôm qua</div>
              <div className="mt-1"><Spark data={k.spark} color={k.color} /></div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Wins strip */}
      <Card>
        <CardHead
          icon={<Flame className="h-4 w-4" />}
          title="Video đang win hôm nay"
          sub="Linh (nghiên cứu đối thủ) quét 19 kênh lúc 06:00 · xếp theo điểm win (velocity × hệ số vượt trung bình kênh × độ khớp brand)"
          right={<Link to="/bluewind/radar"><Button variant="outline" size="sm">Mở Radar <ArrowRight className="h-3.5 w-3.5" /></Button></Link>}
        />
        <div className="grid grid-cols-6 gap-3 px-5 pb-5">
          {wins.map((v, i) => <RadarCard key={v.id} v={v} rank={i + 1} compactMode />)}
        </div>
      </Card>

      <div className="grid grid-cols-[1.65fr_1fr] gap-6">
        {/* Revenue chart */}
        <Card>
          <CardHead
            title="Doanh thu 60 ngày & chi tiêu quảng cáo"
            sub={`Trước khi bật OS: ${money(before.revenue / 14)}/ngày, ROAS ${fmt(before.roas, 2)}x → 14 ngày gần nhất: ${money(after.revenue / 14)}/ngày, ROAS ${fmt(after.roas, 2)}x`}
            right={<div className="flex gap-3 text-[11px] text-mute"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-pink" />Doanh thu</span><span className="flex items-center gap-1.5"><span className="h-0.5 w-3 bg-gold" />Chi ads</span></div>}
          />
          <div className="h-[300px] px-2 pb-3">
            <ResponsiveContainer>
              <ComposedChart data={chart} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#C7808E" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#C7808E" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(140,70,85,0.06)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={ddmm} interval={6} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => money(v, { short: true })} axisLine={false} tickLine={false} width={52} />
                <Tooltip content={<ChartTip labelFmt={ddmm} fmtValue={(v) => money(v)} />} />
                <ReferenceArea x1={days[0].date} x2={OS_ON} fill="rgba(91,43,51,0.035)" />
                <ReferenceLine x={OS_ON} stroke="#A5806F" strokeDasharray="4 4" label={{ value: "Bật Agentic OS · 22/10", position: "insideTopLeft", fill: "#A5806F", fontSize: 11, dy: -2, dx: 6 }} />
                <ReferenceLine x="2026-11-11" stroke="rgba(140,70,85,0.25)" label={{ value: "11.11", position: "top", fill: "#85777a", fontSize: 10 }} />
                <ReferenceLine x="2026-11-27" stroke="rgba(140,70,85,0.25)" label={{ value: "Black Friday", position: "top", fill: "#85777a", fontSize: 10 }} />
                <Area type="monotone" dataKey="revenue" name="Doanh thu" stroke="#C7808E" strokeWidth={2} fill="url(#rev)" />
                <Line type="monotone" dataKey="spend" name="Chi ads" stroke="#A5806F" strokeWidth={1.5} dot={false} strokeDasharray="0" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-6 gap-2 border-t border-line px-5 py-3">
            {CHANNELS.map((c) => {
              const v = days.reduce((s, d) => s + d.byChannel[c.id].revenue, 0);
              return (
                <div key={c.id}>
                  <div className="flex items-center gap-1.5 text-[10.5px] text-dim"><span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />{c.name.split(" ·")[0]}</div>
                  <div className="num text-[15px] text-paper">{money(v)}</div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Live feed */}
        <Card className="flex flex-col">
          <CardHead icon={<Activity className="h-4 w-4" />} title="Agent đang làm gì" sub="Luồng hoạt động thời gian thực" right={<Badge tone="sage"><Dot className="scale-75" />LIVE</Badge>} />
          <div className="relative flex-1 overflow-hidden px-3 pb-3">
            <AnimatePresence initial={false}>
              {feed.map((f) => {
                const a = agentOf(f.agent);
                return (
                  <motion.div key={f.key} layout initial={{ opacity: 0, x: -12, height: 0 }} animate={{ opacity: 1, x: 0, height: "auto" }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
                    <div className="flex gap-3 rounded-xl px-2 py-2 hover:bg-wine/[0.03]">
                      <AgentAvatar id={f.agent} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-semibold text-fg">{a.name}</span>
                          <span className="text-dim">{a.title}</span>
                          <span className="text-dim tabular">{f.at.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                        </div>
                        <div className={cn("text-[12.5px] leading-snug", f.tone === "win" ? "text-sage-bright" : f.tone === "warn" ? "text-amber" : "text-fg/85")}>{f.text}</div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-card to-transparent" />
          </div>
        </Card>
      </div>

      {/* Approvals */}
      <Card>
        <CardHead title="Cảnh báo & đề xuất cần duyệt" sub="Agent tự làm trong ngưỡng cho phép; vượt ngưỡng thì hỏi CEO" right={<Link to="/bluewind/team#approvals"><Button variant="ghost" size="sm">Tất cả <ArrowRight className="h-3.5 w-3.5" /></Button></Link>} />
        <div className="grid grid-cols-3 gap-3 px-5 pb-5">
          {APPROVALS.slice(0, 3).map((a) => {
            const st = decided[a.id];
            return (
              <div key={a.id} className={cn("rounded-2xl border p-4 transition-colors", a.risk ? "border-danger/25 bg-danger/[0.04]" : "border-line bg-wine/[0.035]", st && "opacity-70")}>
                <div className="flex items-center gap-2">
                  <AgentAvatar id={a.agent} size={26} />
                  <span className="text-[11.5px] text-mute">{agentLabel(a.agent)}</span>
                  <Badge tone={a.risk ? "danger" : "gold"} className="ml-auto">{a.type}</Badge>
                </div>
                <div className="mt-2.5 text-[13.5px] font-semibold text-paper">{a.title}</div>
                <div className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-mute">{a.detail}</div>
                <div className="mt-2 text-[11.5px] text-gold">{a.impact}</div>
                <div className="mt-3 flex gap-2">
                  {st ? (
                    <div className={cn("flex items-center gap-1.5 text-xs font-medium", st === "ok" ? "text-sage-bright" : "text-danger")}>
                      {st === "ok" ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                      {st === "ok" ? "Đã duyệt — agent đang thực hiện" : "Đã từ chối — agent ghi nhận lý do"}
                    </div>
                  ) : (
                    <>
                      <Button variant="primary" size="sm" onClick={() => setDecided((d) => ({ ...d, [a.id]: "ok" }))}>Duyệt</Button>
                      <Button variant="outline" size="sm" onClick={() => setDecided((d) => ({ ...d, [a.id]: "no" }))}>Từ chối</Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
