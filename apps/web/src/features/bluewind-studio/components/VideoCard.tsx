import { useState } from "react";
import { motion } from "framer-motion";
import { Flame, Zap, Copy, Play, Eye, Check } from "lucide-react";
import { useNavigate } from "react-router";
import { cn, compact, fmt } from "@/features/bluewind-studio/lib/utils";
import { competitorOf } from "@/features/bluewind-studio/data/competitors";
import { pillarOf } from "@/features/bluewind-studio/data/brand";
import type { RadarVideo } from "@/features/bluewind-studio/data/ops";
import { Badge, Modal } from "./ui";

/** Khung 9:16 — video Bluewind dùng ảnh thật; video đối thủ dùng thẻ chữ (không dùng lại hình của brand khác). */
export function Frame916({ v, className }: { v: RadarVideo; className?: string }) {
  const ch = competitorOf(v.channel);
  if (v.thumb)
    return <img src={v.thumb} alt={v.title} className={cn("h-full w-full object-cover", className)} loading="lazy" />;
  return (
    <div className={cn("relative flex h-full w-full flex-col justify-center overflow-hidden p-4", className)} style={{ background: `radial-gradient(120% 80% at 20% 10%, ${ch.color}55, transparent 60%), linear-gradient(160deg, #2a2021, #171112)` }}>
      <div className="absolute inset-0 grid-bg opacity-40" />
      <div className="absolute -right-6 -bottom-6 h-28 w-28 rounded-full blur-2xl" style={{ background: `${ch.color}40` }} />
      <div className="relative font-serif text-[15px] leading-snug font-semibold text-paper/95">“{v.hook}”</div>
      <div className="relative mt-3 text-[10px] tracking-[0.18em] text-paper/50 uppercase">{v.format}</div>
    </div>
  );
}

export function RadarCard({ v, rank, compactMode }: { v: RadarVideo; rank?: number; compactMode?: boolean }) {
  const ch = competitorOf(v.channel);
  const p = pillarOf(v.pillar);
  const [open, setOpen] = useState(false);
  const [cloned, setCloned] = useState(false);
  const nav = useNavigate();
  return (
    <>
      <motion.div whileHover={{ y: -3 }} className={cn("card group overflow-hidden", ch.isUs && "card-glow")}>
        <button onClick={() => setOpen(true)} className="relative block aspect-[9/16] w-full overflow-hidden cursor-pointer">
          <Frame916 v={v} className="transition-transform duration-700 group-hover:scale-[1.04]" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/40" />
          <div className="absolute top-2 left-2 flex items-center gap-1.5">
            {rank != null && <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-black/60 text-[11px] font-bold text-paper backdrop-blur">#{rank}</span>}
            <span className="flex items-center gap-1 rounded-lg bg-pink px-1.5 py-0.5 text-[11px] font-bold text-wine">
              <Flame className="h-3 w-3" />x{fmt(v.multiplier, 1)}
            </span>
          </div>
          <div className="absolute top-2 right-2 rounded-lg bg-black/55 px-1.5 py-0.5 text-[10px] text-paper/80 backdrop-blur">{Math.round(v.duration)}s</div>
          <div className="absolute inset-x-0 bottom-0 p-3 text-left">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-paper/90">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: ch.color }} />
              {ch.name}
              {ch.isUs && <Badge tone="pink" className="py-0 text-[9px]">Bluewind</Badge>}
            </div>
            <div className="mt-0.5 line-clamp-2 text-[13px] leading-snug font-semibold text-paper">{v.title}</div>
            <div className="mt-2 flex items-center gap-3 text-[11px] text-paper/80 tabular">
              <span className="flex items-center gap-1"><Eye className="h-3 w-3" />{compact(v.views24h)}</span>
              <span className="flex items-center gap-1 text-amber"><Zap className="h-3 w-3" />{compact(v.velocity)}/giờ</span>
            </div>
          </div>
          <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
            <span className="rounded-full bg-black/50 p-3 backdrop-blur"><Play className="h-5 w-5 text-paper" /></span>
          </div>
        </button>
        {!compactMode && (
          <div className="space-y-2.5 p-3">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="mute"><span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />{p.name}</Badge>
              <Badge tone="gold">Điểm {v.score}</Badge>
            </div>
            <div className="text-[11.5px] leading-relaxed text-mute"><span className="text-pink-soft">Hook 3s:</span> “{v.hook}”</div>
            <button
              onClick={() => {
                setCloned(true);
                setTimeout(() => nav("/bluewind/factory-demo?clone=" + v.id), 650);
              }}
              className={cn("flex w-full items-center justify-center gap-1.5 rounded-xl border py-1.5 text-xs font-semibold transition-colors cursor-pointer", cloned ? "border-sage/40 bg-sage/15 text-sage-bright" : "border-pink/30 bg-pink/10 text-pink-soft hover:bg-pink/20")}
            >
              {cloned ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {cloned ? "Đã giao Thảo (biên kịch)" : "Clone vào Factory"}
            </button>
          </div>
        )}
      </motion.div>
      <Modal open={open} onClose={() => setOpen(false)} className="w-[760px]">
        <div className="grid grid-cols-[260px_1fr]">
          <div className="aspect-[9/16] overflow-hidden rounded-l-[18px]"><Frame916 v={v} /></div>
          <div className="space-y-4 p-6">
            <div>
              <div className="text-xs text-dim">{ch.name}{ch.handle ? ` · ${ch.handle}` : ""} · đăng {v.postedAgo} trước</div>
              <div className="mt-1 font-serif text-xl font-semibold text-paper">{v.title}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[["View 24h", compact(v.views24h)], ["Velocity", `${compact(v.velocity)}/giờ`], ["Vượt TB kênh", `x${fmt(v.multiplier, 1)}`]].map(([k, val]) => (
                <div key={k} className="rounded-xl border border-line bg-wine/[0.035] p-2.5">
                  <div className="text-[10.5px] text-dim">{k}</div>
                  <div className="num text-lg text-paper">{val}</div>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-pink/20 bg-pink/[0.06] p-3">
              <div className="text-[11px] font-semibold tracking-wide text-pink uppercase">Linh (nghiên cứu đối thủ) phân tích vì sao win</div>
              <p className="mt-1 text-[13px] leading-relaxed text-fg/90">{v.reason}</p>
            </div>
            <div className="text-[13px] text-mute"><span className="text-pink-soft">Hook 3 giây:</span> “{v.hook}”</div>
            <div className="flex gap-2">
              <Badge tone="mute">{pillarOf(v.pillar).name}</Badge>
              <Badge tone="mute">{v.format}</Badge>
            </div>
            <button onClick={() => nav("/bluewind/factory-demo?clone=" + v.id)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-pink-soft to-pink py-2.5 text-sm font-semibold text-wine cursor-pointer">
              <Copy className="h-4 w-4" />Clone vào Factory — viết bản Bluewind đúng Brand Brain
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function VideoPlayer({ src, poster, className }: { src: string; poster?: string; className?: string }) {
  return <video src={src} poster={poster} controls autoPlay playsInline className={cn("h-full w-full bg-black object-contain", className)} />;
}
