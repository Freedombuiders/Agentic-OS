import { useEffect, useRef, useState, type ReactNode, type HTMLAttributes, type ButtonHTMLAttributes } from "react";
import { animate, motion, AnimatePresence } from "framer-motion";
import { X, TrendingUp, TrendingDown } from "lucide-react";
import { cn, fmt } from "@/features/bluewind-studio/lib/utils";
import { agentOf, type AgentId } from "@/features/bluewind-studio/data/agents";

export function Card({ className, glow, children, ...rest }: HTMLAttributes<HTMLDivElement> & { glow?: boolean }) {
  return (
    <div className={cn("card", glow && "card-glow", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHead({ title, sub, right, icon }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[13px] font-semibold tracking-wide text-fg">
          {icon && <span className="text-pink">{icon}</span>}
          {title}
        </div>
        {sub && <div className="mt-0.5 text-xs text-dim">{sub}</div>}
      </div>
      {right}
    </div>
  );
}

type Tone = "pink" | "gold" | "sage" | "amber" | "danger" | "mute" | "wine";
const toneCls: Record<Tone, string> = {
  pink: "bg-pink/12 text-pink-soft ring-pink/25",
  gold: "bg-gold/12 text-gold ring-gold/25",
  sage: "bg-sage/20 text-sage-bright ring-sage/35",
  amber: "bg-amber/12 text-amber ring-amber/25",
  danger: "bg-danger/12 text-danger ring-danger/30",
  mute: "bg-wine/5 text-mute ring-wine/10",
  wine: "bg-wine/10 text-wine ring-wine/20",
};
export function Badge({ tone = "mute", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap", toneCls[tone], className)}>
      {children}
    </span>
  );
}

export function Button({ variant = "ghost", size = "md", className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline" | "danger"; size?: "sm" | "md" }) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors duration-150 active:translate-y-px disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        size === "sm" ? "h-8 px-2.5 text-xs" : "h-9 px-3.5 text-[13px]",
        variant === "primary" && "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        variant === "ghost" && "text-mute hover:bg-muted hover:text-fg",
        variant === "outline" && "border border-line-2 bg-card text-fg hover:bg-muted",
        variant === "danger" && "border border-danger/30 text-danger hover:bg-danger/10",
        className,
      )}
      {...rest}
    />
  );
}

export function Dot({ color = "#15803D", pulse = true, className }: { color?: string; pulse?: boolean; className?: string }) {
  return (
    <span className={cn("relative inline-flex h-2 w-2", className)}>
      {pulse && <span className="absolute inset-0 rounded-full animate-pulse-soft" style={{ background: color, opacity: 0.5 }} />}
      <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
    </span>
  );
}

/** Số đếm chạy */
export function CountUp({ value, format = (n: number) => fmt(n), duration = 1.2, className }: { value: number; format?: (n: number) => string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const ctrl = animate(prev.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => (node.textContent = format(v)),
    });
    prev.current = value;
    return () => ctrl.stop();
  }, [value, duration, format]);
  return <span ref={ref} className={className}>{format(0)}</span>;
}

export function DeltaPill({ value, suffix = "%", invert }: { value: number; suffix?: string; invert?: boolean }) {
  const good = invert ? value < 0 : value >= 0;
  const Icon = value >= 0 ? TrendingUp : TrendingDown;
  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular", good ? "bg-sage/20 text-sage-bright" : "bg-danger/15 text-danger")}>
      <Icon className="h-3 w-3" />
      {value >= 0 ? "+" : ""}
      {fmt(value, 1)}
      {suffix}
    </span>
  );
}

export function AgentAvatar({ id, size = 32, ring }: { id: AgentId; size?: number; ring?: boolean }) {
  const a = agentOf(id);
  const Icon = a.icon;
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center justify-center rounded-xl", ring && "ring-2 ring-pink/40")}
      style={{ width: size, height: size, background: `linear-gradient(145deg, ${a.hue}26, ${a.hue}10)`, border: `1px solid ${a.hue}55` }}
      title={`${a.name} · ${a.title}`}
    >
      <Icon style={{ width: size * 0.5, height: size * 0.5, color: a.hue }} strokeWidth={1.8} />
    </span>
  );
}

export function Progress({ value, className, color }: { value: number; className?: string; color?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <motion.div
        className="h-full rounded-full"
        style={{ background: color ?? "linear-gradient(90deg,#EA580C,#FC9C4E)" }}
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(100, value)}%` }}
        transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cn("inline-flex max-w-full flex-wrap rounded-lg border border-line bg-muted p-0.5", className)}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          onClick={() => onChange(it.id)}
          className={cn("relative rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", value === it.id ? "text-tint-foreground" : "text-mute hover:text-fg")}
        >
          {value === it.id && <motion.span layoutId={`tab-${items.map((i) => i.id).join()}`} className="absolute inset-0 rounded-[7px] border border-tint-border bg-tint" transition={{ type: "spring", bounce: 0.15, duration: 0.35 }} />}
          <span className="relative">{it.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, children, className }: { open: boolean; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className={cn("card relative max-h-[90vh] overflow-auto", className)}
            initial={{ scale: 0.96, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 8 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" aria-label="Đóng" onClick={onClose} className="absolute top-3 right-3 z-10 inline-flex size-8 items-center justify-center rounded-lg text-mute transition-colors hover:bg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer">
              <X className="h-4 w-4" />
            </button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PageHeader({ title, sub, right }: { eyebrow?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.015em] text-foreground text-balance">{title}</h1>
        {sub && <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-mute">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function useInterval(fn: () => void, ms: number) {
  const saved = useRef(fn);
  saved.current = fn;
  useEffect(() => {
    const id = setInterval(() => saved.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}

export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useInterval(() => setNow(new Date()), ms);
  return now;
}

export function ChartTip({ active, payload, label, fmtValue, labelFmt }: { active?: boolean; payload?: { name: string; value: number; color: string; dataKey: string }[]; label?: string; fmtValue?: (v: number, key: string) => string; labelFmt?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line-2 bg-card/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      {label != null && <div className="mb-1 text-dim">{labelFmt ? labelFmt(String(label)) : label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-mute">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold text-fg tabular">{fmtValue ? fmtValue(p.value, p.dataKey) : fmt(p.value)}</span>
        </div>
      ))}
    </div>
  );
}
