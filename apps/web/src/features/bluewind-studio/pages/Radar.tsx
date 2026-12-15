import { Fragment, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Radar as RadarIcon, Flame, TrendingUp, Clock, Swords, ScanLine, Target, Eye } from "lucide-react";
import { Card, CardHead, PageHeader, Tabs, Badge, CountUp, ChartTip, Dot } from "@/features/bluewind-studio/components/ui";
import { RadarCard } from "@/features/bluewind-studio/components/VideoCard";
import { COMPETITORS, type Competitor } from "@/features/bluewind-studio/data/competitors";
import { RADAR, HOOK_PATTERNS, FORMATS } from "@/features/bluewind-studio/data/ops";
import { SEED } from "@/features/bluewind-studio/lib/metrics";
import { compact, fmt, int, cn } from "@/features/bluewind-studio/lib/utils";

function heatColor(g: number) {
  if (g >= 30) return "#EA580C";
  if (g >= 12) return "#D97706";
  if (g >= 5) return "#2563EB";
  return "#71717A";
}

function RadarScope({ list, active, onPick }: { list: Competitor[]; active: string | null; onPick: (id: string) => void }) {
  const R = 150;
  const maxF = Math.log10(Math.max(...list.map((c) => c.followers)));
  const others = list.filter((c) => !c.isUs);
  const pts = list.map((c) => {
    const i = others.indexOf(c);
    const ang = (i / others.length) * Math.PI * 2 - Math.PI / 2;
    const heat = Math.min(1, c.growth / 20);
    const r = c.isUs ? 0 : 40 + (1 - heat) * (R - 54);
    const size = 4 + (Math.log10(c.followers) / maxF) * 8;
    return { c, x: R + Math.cos(ang) * r, y: R + Math.sin(ang) * r, size: c.isUs ? 11 : size };
  });
  return (
    <svg viewBox={`0 0 ${R * 2} ${R * 2}`} className="h-[300px] w-[300px]">
      <defs>
        <radialGradient id="scopebg">
          <stop offset="0%" stopColor="#EA580C" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#EA580C" stopOpacity="0" />
          <stop offset="100%" stopColor="#EA580C" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <circle cx={R} cy={R} r={R - 2} fill="url(#scopebg)" stroke="rgba(234,88,12,0.22)" />
      {[0.33, 0.66].map((k) => <circle key={k} cx={R} cy={R} r={(R - 2) * k} fill="none" stroke="rgba(234,88,12,0.14)" strokeDasharray="2 4" />)}
      <line x1={R} y1={2} x2={R} y2={R * 2 - 2} stroke="var(--border)" />
      <line x1={2} y1={R} x2={R * 2 - 2} y2={R} stroke="var(--border)" />
      <g className="animate-scan" style={{ transformOrigin: `${R}px ${R}px` }}>
        <path d={`M${R},${R} L${R * 2 - 2},${R} A${R - 2},${R - 2} 0 0,0 ${R + Math.cos(-0.7) * (R - 2)},${R + Math.sin(-0.7) * (R - 2)} Z`} fill="url(#sweep)" />
      </g>
      {pts.map(({ c, x, y, size }) => (
        <g key={c.id} onClick={() => onPick(c.id)} className="cursor-pointer">
          <circle cx={x} cy={y} r={size + 5} fill={c.isUs ? "#EA580C" : heatColor(c.growth)} opacity={active === c.id ? 0.35 : 0.12}>
            <animate attributeName="r" values={`${size + 2};${size + 7};${size + 2}`} dur={`${2 + (c.followers % 7) / 4}s`} repeatCount="indefinite" />
          </circle>
          <circle cx={x} cy={y} r={size} fill={c.isUs ? "#EA580C" : heatColor(c.growth)} stroke={active === c.id ? "#fff" : "var(--card)"} strokeWidth={1.5} />
          {c.isUs && <text x={x} y={y + 3} textAnchor="middle" fontSize="8" fontWeight={800} fill="#FFFFFF">MA</text>}
          {!c.isUs && (active === c.id || c.growth > 11) && (
            <text x={x} y={y - size - 5} textAnchor="middle" fontSize="9" fill="var(--muted-foreground)">{c.name.length > 14 ? c.name.slice(0, 13) + "…" : c.name}</text>
          )}
        </g>
      ))}
    </svg>
  );
}

export default function RadarPage() {
  const [market, setMarket] = useState<"all" | "VN" | "Quốc tế">("all");
  const [win, setWin] = useState<"today" | "week">("today");
  const [active, setActive] = useState<string | null>("sheii");
  const list = COMPETITORS.filter((c) => market === "all" || c.market === market || c.isUs);
  const wins = RADAR.filter((r) => r.window === win).sort((a, b) => b.score - a.score);

  const compare = useMemo(() => {
    const top = ["bluewind", "sheii", "mwc", "juno", "shop-tang-cao", "erosska", "vascara"];
    return top.map((id) => {
      const c = COMPETITORS.find((x) => x.id === id)!;
      return { name: c.id === "shop-tang-cao" ? "Shop tăng cao" : c.name, views: c.avgViews, us: !!c.isUs };
    });
  }, []);
  const dayNames = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const sel = COMPETITORS.find((c) => c.id === active);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ngôi sao #1 · Linh (nghiên cứu đối thủ)"
        title={<span className="flex items-center gap-3">Winning Video Radar <Badge tone="sage" className="text-xs"><Dot className="scale-75" />Quét lúc 06:00 · lần tới 06:00 mai</Badge></span>}
        sub="Dream 100 theo dõi đối thủ trong và ngoài nước mỗi ngày, chấm điểm video win, rút ra hook và format, rồi đẩy thẳng sang AI Video Factory để làm phiên bản mới."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { l: "Kênh đang theo dõi", v: COMPETITORS.length, i: ScanLine, s: "11 trong nước · 8 quốc tế" },
          { l: "Video mới quét 24h", v: 412, i: Eye, s: "trung bình 21,7 video/kênh/tuần" },
          { l: "Video win hôm nay", v: RADAR.filter((r) => r.window === "today").length, i: Flame, s: "ngưỡng: ≥ x3 trung bình kênh" },
          { l: "Độ chính xác dự báo win", v: 78, i: Target, s: "dự báo 24h so với kết quả 72h", suf: "%" },
        ].map((k) => (
          <Card key={k.l} className="flex items-center gap-4 p-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pink/10 ring-1 ring-pink/20"><k.i className="h-5 w-5 text-pink" /></div>
            <div>
              <div className="text-[11.5px] text-mute">{k.l}</div>
              <div className="num text-[26px] leading-none text-paper"><CountUp value={k.v} format={(n) => int(n) + (k.suf ?? "")} /></div>
              <div className="mt-1 text-[10.5px] text-dim">{k.s}</div>
            </div>
          </Card>
        ))}
      </div>

      {/* Win grid */}
      <Card>
        <CardHead
          icon={<Flame className="h-4 w-4" />}
          title={win === "today" ? "Win hôm nay" : "Win tuần này"}
          sub="Bấm vào video để xem phân tích vì sao win · video thương hiệu dùng thumbnail thật, video đối thủ hiển thị hook dạng thẻ"
          right={<Tabs value={win} onChange={setWin} items={[{ id: "today", label: "Hôm nay" }, { id: "week", label: "Tuần này" }]} />}
        />
        <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
          {wins.map((v, i) => <RadarCard key={v.id} v={v} rank={i + 1} />)}
        </div>
      </Card>

      {/* Dream 100 */}
      <Card>
        <CardHead
          icon={<RadarIcon className="h-4 w-4" />}
          title="Dream 100 · bản đồ đối thủ"
          sub="Thương hiệu ở tâm · càng gần tâm = tăng trưởng 30 ngày càng nóng · chấm càng to = càng nhiều follower"
          right={<Tabs value={market} onChange={setMarket} items={[{ id: "all", label: "Tất cả" }, { id: "VN", label: "Trong nước" }, { id: "Quốc tế", label: "Quốc tế" }]} />}
        />
        <div className="grid grid-cols-1 gap-4 px-4 pb-5 sm:px-5 lg:grid-cols-[340px_1fr]">
          <div className="flex flex-col items-center">
            <RadarScope list={list} active={active} onPick={setActive} />
            {sel && (
              <motion.div key={sel.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 w-full rounded-2xl border border-line bg-wine/[0.035] p-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-paper">{sel.name}</div>
                  <Badge tone={sel.isUs ? "pink" : "mute"}>{sel.market}</Badge>
                </div>
                <div className="text-[11.5px] text-dim">{sel.handle ?? "Theo dõi theo tên brand"} · {sel.segment}</div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  <div><div className="num text-lg text-paper">{compact(sel.followers)}</div><div className="text-[10px] text-dim">follower</div></div>
                  <div><div className="num text-lg text-paper">{compact(sel.avgViews)}</div><div className="text-[10px] text-dim">view TB</div></div>
                  <div><div className="num text-lg" style={{ color: heatColor(sel.growth) }}>+{fmt(sel.growth, 1)}%</div><div className="text-[10px] text-dim">30 ngày</div></div>
                </div>
              </motion.div>
            )}
          </div>
          <div className="max-h-[470px] overflow-auto rounded-2xl border border-line">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 bg-card text-[10.5px] tracking-wider text-dim uppercase">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Kênh</th>
                  <th className="px-2 py-2 text-right font-medium">Follower</th>
                  <th className="px-2 py-2 text-right font-medium">Video/tuần</th>
                  <th className="px-2 py-2 text-right font-medium">View TB</th>
                  <th className="px-2 py-2 text-right font-medium">Engagement</th>
                  <th className="px-3 py-2 text-left font-medium">Nhiệt độ tăng trưởng</th>
                </tr>
              </thead>
              <tbody>
                {list.slice().sort((a, b) => b.growth - a.growth).map((c) => (
                  <tr key={c.id} onClick={() => setActive(c.id)} className={cn("cursor-pointer border-t border-line transition-colors hover:bg-wine/[0.03]", active === c.id && "bg-pink/[0.07]", c.isUs && "bg-pink/[0.04]")}>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: c.color }}>{c.isUs ? "MA" : c.name.slice(0, 2).toUpperCase()}</span>
                        <div className="min-w-0 leading-tight">
                          <div className={cn("truncate font-medium", c.isUs ? "text-pink-soft" : "text-fg")}>{c.name}</div>
                          <div className="truncate text-[10.5px] text-dim">{c.handle ?? c.segment}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 text-right tabular text-fg">{compact(c.followers)}</td>
                    <td className="px-2 text-right tabular text-mute">{c.videosPerWeek}</td>
                    <td className="px-2 text-right tabular text-mute">{compact(c.avgViews)}</td>
                    <td className="px-2 text-right tabular text-mute">{fmt(c.engagement, 1)}%</td>
                    <td className="px-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-wine/5">
                          <div className="h-full rounded-full" style={{ width: `${Math.min(100, (c.growth / 42) * 100)}%`, background: `linear-gradient(90deg, #C2410C, ${heatColor(c.growth)})` }} />
                        </div>
                        <span className="tabular text-[11.5px]" style={{ color: heatColor(c.growth) }}>+{fmt(c.growth, 1)}%</span>
                        {c.growth >= 12 && <Flame className="h-3.5 w-3.5 text-pink" />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHead icon={<TrendingUp className="h-4 w-4" />} title="Bảng xếp hạng hook pattern" sub="Từ 412 video quét · tỷ lệ win = % video dùng hook này vượt x3 trung bình kênh" />
          <div className="space-y-2 px-5 pb-5">
            {HOOK_PATTERNS.map((h, i) => (
              <div key={h.pattern} className="rounded-xl border border-line bg-wine/[0.035] px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="num w-5 text-lg text-pink-deep">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-fg">{h.pattern}</div>
                    <div className="truncate text-[11px] text-dim">{h.example}</div>
                  </div>
                  <div className="w-28">
                    <div className="flex justify-between text-[10.5px] text-dim"><span>tỷ lệ win</span><span className="text-fg tabular">{h.winRate}%</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-wine/5"><div className="h-full rounded-full bg-gradient-to-r from-pink-deep to-pink" style={{ width: `${h.winRate * 2.6}%` }} /></div>
                  </div>
                  <Badge tone={h.trend >= 0 ? "sage" : "danger"} className="w-14 justify-center">{h.trend >= 0 ? "▲" : "▼"} {Math.abs(h.trend)}%</Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHead icon={<Clock className="h-4 w-4" />} title="Heatmap giờ đăng" sub="Chỉ số tương tác theo giờ · 19 kênh · 30 ngày — đỉnh 20:00–22:00, phụ 11:30–12:30" />
            <div className="overflow-x-auto px-4 pb-5 sm:px-5">
              <div className="grid min-w-[440px] grid-cols-[28px_repeat(24,1fr)] gap-[3px]">
                <div />
                {Array.from({ length: 24 }, (_, h) => <div key={h} className="text-center text-[9px] text-dim">{h % 3 === 0 ? h : ""}</div>)}
                {SEED.heat.map((row, d) => (
                  <Fragment key={d}>
                    <div className="flex items-center text-[10px] text-dim">{dayNames[d]}</div>
                    {row.map((v, h) => (
                      <div key={h} title={`${dayNames[d]} ${h}:00 · chỉ số ${v}`} className="aspect-square rounded-[3px] transition-transform hover:scale-125" style={{ background: `rgba(234,88,12,${0.05 + (v / 100) * 0.85})`, boxShadow: v > 85 ? "0 0 8px rgba(234,88,12,.55)" : undefined }} />
                    ))}
                  </Fragment>
                ))}
              </div>
              <div className="mt-4 text-[11px] font-semibold tracking-wide text-dim uppercase">Format đang lên</div>
              <div className="mt-2 flex flex-wrap gap-2">
                {FORMATS.map((f) => <Badge key={f.name} tone={f.trend > 20 ? "pink" : f.trend > 0 ? "mute" : "danger"}>{f.name} · {f.trend > 0 ? "+" : ""}{f.trend}%</Badge>)}
              </div>
            </div>
          </Card>

          <Card>
            <CardHead icon={<Swords className="h-4 w-4" />} title="Video thương hiệu tuần này so với đối thủ" sub="View trung bình/video · 7 ngày · tăng trưởng follower nhanh nhất nhóm (+41%)" />
            <div className="h-[230px] px-3 pb-4">
              <ResponsiveContainer>
                <BarChart data={compare} layout="vertical" margin={{ left: 10, right: 40 }}>
                  <CartesianGrid stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" tickFormatter={(v) => compact(v)} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={96} axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                  <Tooltip content={<ChartTip fmtValue={(v) => compact(v)} />} />
                  <Bar dataKey="views" name="View TB" radius={[0, 6, 6, 0]} barSize={16} label={{ position: "right", fill: "var(--muted-foreground)", fontSize: 10, formatter: (v: unknown) => compact(Number(v)) }}>
                    {compare.map((c) => <Cell key={c.name} fill={c.us ? "#EA580C" : "#52525B"} stroke={c.us ? "#C2410C" : "var(--border)"} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
