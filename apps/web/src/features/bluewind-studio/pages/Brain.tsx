import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Brain, ShieldAlert, ShieldCheck, Footprints, Users, Workflow, HelpCircle, Building2, Sparkles, Target } from "lucide-react";
import { Card, CardHead, PageHeader, Badge, AgentAvatar } from "@/features/bluewind-studio/components/ui";
import { BRAND, PILLARS, HARD_RULES, HERO, PHOTOS, PLAYBOOK_STEPS, PERSONAS, FAQ_SIZE } from "@/features/bluewind-studio/data/brand";
import { SCRIPTS } from "@/features/bluewind-studio/data/videos";
import { cn, vnd } from "@/features/bluewind-studio/lib/utils";

const SAMPLE = "Giày độn đế êm nhất, fit mọi bàn chân! Cô nàng lùn mang vào là cao hẳn 5 cm, giảm 50% hôm nay.";

function Guard() {
  const [text, setText] = useState(SAMPLE);
  const hits = useMemo(() => {
    const low = text.toLowerCase();
    const found = HARD_RULES.flatMap((r) => r.block.filter((w) => low.includes(w)).map((w) => ({ rule: r.id, word: w })));
    // bỏ từ nằm gọn trong một từ dài hơn đã bắt ("độn đế" trong "giày độn đế")
    return found.filter((h) => !found.some((o) => o.word !== h.word && o.word.includes(h.word)));
  }, [text]);
  const extra = /cao (hẳn|thêm) ?\d/.test(text.toLowerCase()) ? [{ rule: "R5", word: "con số chiều cao không có “khoảng”" }] : [];
  const all = [...hits, ...extra];
  const rules = new Set(all.map((h) => h.rule));
  const highlighted = useMemo(() => {
    const words = HARD_RULES.flatMap((r) => r.block).sort((a, b) => b.length - a.length);
    if (!words.length) return text;
    const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
    return text.split(re).map((part, i) => (words.some((w) => w.toLowerCase() === part.toLowerCase()) ? <mark key={i} className="rounded bg-danger/25 px-0.5 text-danger">{part}</mark> : <span key={i}>{part}</span>));
  }, [text]);
  return (
    <Card id="rules">
      <CardHead icon={<ShieldAlert className="h-4 w-4" />} title="7 quy tắc cứng · Brand Guard" sub="Ngọc (kiểm duyệt thương hiệu) kiểm mọi caption, kịch bản, bài KOC trước khi đăng — thử gõ một câu bên dưới" right={<AgentAvatar id="brain" size={28} />} />
      <div className="grid grid-cols-[1fr_1fr] gap-5 px-5 pb-5">
        <div className="space-y-2">
          {HARD_RULES.map((r) => (
            <div key={r.id} className={cn("flex gap-3 rounded-xl border p-2.5 transition-colors", rules.has(r.id) ? "border-danger/40 bg-danger/[0.07]" : "border-line bg-wine/[0.035]")}>
              <span className={cn("flex h-6 w-8 shrink-0 items-center justify-center rounded-md text-[11px] font-bold", rules.has(r.id) ? "bg-danger/25 text-danger" : "bg-pink/12 text-pink")}>{r.id}</span>
              <div>
                <div className="text-[12.5px] text-fg">{r.rule}</div>
                <div className="text-[11px] text-dim">{r.why}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col">
          <div className="text-[11px] font-semibold tracking-wide text-pink uppercase">Thử Brand Guard</div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="mt-2 w-full resize-none rounded-xl border border-line bg-wine/[0.035] p-3 text-[13px] text-fg outline-none focus:border-pink/40" />
          <div className="mt-2 rounded-xl border border-line bg-wine/[0.035] p-3 text-[13px] leading-relaxed text-fg/90">{highlighted}</div>
          <div className={cn("mt-3 rounded-xl border p-3", all.length ? "border-danger/30 bg-danger/[0.06]" : "border-sage/30 bg-sage/[0.08]")}>
            {all.length ? (
              <>
                <div className="flex items-center gap-2 text-[13px] font-semibold text-danger"><ShieldAlert className="h-4 w-4" />Chặn · {all.length} vi phạm ({[...rules].join(", ")})</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">{all.map((h, i) => <Badge key={i} tone="danger">{h.rule}: {h.word}</Badge>)}</div>
                <div className="mt-3 text-[11px] font-semibold tracking-wide text-sage-bright uppercase">Bản sửa đề xuất</div>
                <div className="mt-1 text-[13px] leading-relaxed text-fg">“German Trainer đế khoảng 4 cm, tôn dáng khoảng 3 cm — mang vào là thấy dáng khác. Lót EVA, đi làm cả ngày vẫn ổn. 699.000đ, size 35–40, chưa chắc size nhắn shop để được tư vấn.”</div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-[13px] font-semibold text-sage-bright"><ShieldCheck className="h-4 w-4" />Đạt · không chạm quy tắc cứng</div>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function BrainPage() {
  const [color, setColor] = useState(0);
  const c = HERO.colors[color];
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Hệ thống · Ngọc (kiểm duyệt thương hiệu)" title="Brand Brain" sub="Bộ não chung mọi agent đọc trước khi làm việc: định vị, 5 trụ nội dung, quy tắc cứng, sự thật sản phẩm, quy trình và khách hàng." />

      <Card glow className="relative overflow-hidden p-7">
        <div className="pointer-events-none absolute -top-24 -right-20 h-72 w-72 rounded-full bg-pink/10 blur-3xl" />
        <div className="relative grid grid-cols-[1.4fr_1fr] gap-8">
          <div>
            <Badge tone="pink"><Brain className="h-3 w-3" />DNA thương hiệu</Badge>
            <div className="mt-3 font-serif text-[34px] leading-tight text-paper">“{BRAND.hook}”</div>
            <p className="mt-3 text-[14px] leading-relaxed text-fg/85">{BRAND.positioning}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {BRAND.promise.map((p, i) => (
                <span key={p} className="rounded-full border border-pink/30 bg-pink/10 px-3 py-1 text-[13px] font-medium text-pink-soft">{i + 1}. {p}</span>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 text-[12.5px]">
              <div className="rounded-xl border border-line bg-wine/[0.035] p-3"><div className="text-[10.5px] tracking-wide text-dim uppercase">Insight</div><div className="mt-1 text-fg/90">{BRAND.insight}</div></div>
              <div className="rounded-xl border border-line bg-wine/[0.035] p-3"><div className="text-[10.5px] tracking-wide text-dim uppercase">Nỗi đau</div><div className="mt-1 text-fg/90">{BRAND.pain}</div></div>
            </div>
          </div>
          <div className="space-y-3 text-[12.5px]">
            {[
              ["Lãnh thổ", BRAND.territory],
              ["Tagline", `${BRAND.tagline} — ${BRAND.taglineVi}`],
              ["Khách hàng", BRAND.audience],
              ["Hệ thiết kế", BRAND.system],
              ["Dịch vụ", BRAND.service],
              ["Giọng & hình", BRAND.tone],
            ].map(([k, v]) => (
              <div key={k} className="border-b border-line pb-2.5 last:border-0"><div className="text-[10.5px] tracking-wide text-dim uppercase">{k}</div><div className="mt-0.5 text-fg/90">{v}</div></div>
            ))}
          </div>
        </div>
      </Card>

      <Card>
        <CardHead icon={<Target className="h-4 w-4" />} title="5 trụ nội dung" sub="Mọi kịch bản phải thuộc đúng một trụ · K1–K10 đã phủ đủ 5 trụ" />
        <div className="grid grid-cols-5 gap-3 px-5 pb-5">
          {PILLARS.map((p, i) => {
            const ks = SCRIPTS.filter((s) => s.pillar === p.id);
            return (
              <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-line bg-wine/[0.035] p-4">
                <div className="h-1 w-10 rounded-full" style={{ background: p.color }} />
                <div className="mt-3 font-serif text-lg text-paper">{p.name}</div>
                <div className="mt-1 text-[12px] leading-relaxed text-mute">{p.desc}</div>
                <div className="mt-3 flex flex-wrap gap-1">{ks.map((k) => <span key={k.id} className="rounded-md bg-wine/5 px-1.5 py-0.5 text-[10.5px] text-fg/80">{k.code}</span>)}</div>
              </motion.div>
            );
          })}
        </div>
      </Card>

      <Guard />

      <Card>
        <CardHead icon={<Footprints className="h-4 w-4" />} title={`Sản phẩm hero · ${HERO.name}`} sub="Sự thật sản phẩm — agent chỉ được nói những điều ở đây" />
        <div className="grid grid-cols-[1fr_1.2fr] gap-6 px-5 pb-5">
          <div>
            <div className="grid grid-cols-3 gap-2">
              {PHOTOS.filter((p) => p.cap.includes(color === 0 ? "Be" : "Hồng")).slice(0, 6).map((p) => (
                <img key={p.src} src={p.src} alt={p.cap} title={p.cap} className="aspect-square w-full rounded-xl border border-line object-cover" loading="lazy" />
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              {HERO.colors.map((x, i) => (
                <button key={x.id} onClick={() => setColor(i)} className={cn("flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs cursor-pointer", color === i ? "border-pink/40 bg-pink/10 text-fg" : "border-line text-mute")}>
                  <span className="h-3.5 w-3.5 rounded-full ring-1 ring-wine/20" style={{ background: x.hex }} />{x.name}
                </button>
              ))}
            </div>
            <div className="mt-2 text-[12px] text-mute">{c.desc}</div>
          </div>
          <div>
            <div className="flex items-end gap-4">
              <div className="num text-[34px] text-paper">{vnd(HERO.price)}</div>
              <div className="pb-1.5 text-[12px] text-dim">Size {HERO.sizes[0]}–{HERO.sizes[HERO.sizes.length - 1]} · 2 màu Be & Hồng</div>
            </div>
            <div className="mt-3 space-y-2">
              {HERO.specs.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[110px_1fr] gap-3 border-b border-line pb-2 text-[12.5px] last:border-0">
                  <div className="text-dim">{k}</div>
                  <div className={cn("text-fg/90", k === "Phải nói thật" && "text-amber")}>{v}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 text-[11.5px] text-dim">Dòng khác: {BRAND.lines.join(" · ")} · Lookbook: {BRAND.lookbook.join(" · ")}</div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-[1.25fr_1fr] gap-6">
        <Card>
          <CardHead icon={<Workflow className="h-4 w-4" />} title="Playbook sản xuất video 8 bước" sub="Quy trình Bluewind đã chạy cho K1–K11 · AI Video Factory đi đúng thứ tự này" />
          <div className="grid grid-cols-2 gap-2 px-5 pb-5">
            {PLAYBOOK_STEPS.map((s) => (
              <div key={s.n} className="flex gap-3 rounded-xl border border-line bg-wine/[0.035] p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-pink/12 text-[12px] font-bold text-pink">{s.n}</span>
                <div><div className="text-[13px] font-medium text-fg">{s.full}</div><div className="text-[11.5px] text-dim">→ {s.out}</div></div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <CardHead icon={<Users className="h-4 w-4" />} title="Chân dung khách hàng" sub="Tỷ trọng theo đơn 60 ngày (mô phỏng)" />
          <div className="space-y-2.5 px-5 pb-5">
            {PERSONAS.map((p) => (
              <div key={p.name} className="rounded-xl border border-line bg-wine/[0.035] p-3">
                <div className="flex items-center justify-between">
                  <div className="text-[13px] font-semibold text-fg">{p.name} <span className="font-normal text-dim">· {p.h}</span></div>
                  <span className="num text-sm text-pink-soft">{p.share}%</span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-wine/5"><div className="h-full rounded-full bg-gradient-to-r from-pink-deep to-pink" style={{ width: `${p.share * 2}%` }} /></div>
                <div className="mt-2 text-[12px] text-mute">{p.need}</div>
                <div className="mt-0.5 text-[11.5px] text-dim"><Sparkles className="mr-1 inline h-3 w-3 text-gold" />{p.trigger}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-[1.25fr_1fr] gap-6">
        <Card>
          <CardHead icon={<HelpCircle className="h-4 w-4" />} title="Câu trả lời chuẩn về size & chăm sóc" sub="Mai (CSKH) dùng nguyên văn — khớp Fit Guarantee" />
          <div className="divide-y divide-line px-5 pb-3">
            {FAQ_SIZE.map((f) => (
              <details key={f.q} className="group py-2.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] text-fg">{f.q}<span className="text-dim transition-transform group-open:rotate-45">+</span></summary>
                <div className="mt-1.5 text-[12.5px] leading-relaxed text-mute">{f.a}</div>
              </details>
            ))}
          </div>
        </Card>
        <Card>
          <CardHead icon={<Building2 className="h-4 w-4" />} title="Thông tin doanh nghiệp" />
          <div className="space-y-2 px-5 pb-5 text-[12.5px]">
            {[["Công ty", BRAND.company], ["Mã số thuế", BRAND.taxCode], ["Địa chỉ", BRAND.address], ["Hotline", `${BRAND.hotline} · ${BRAND.hours}`], ["Email", BRAND.email], ["Kênh", `${BRAND.channels.web} · TikTok ${BRAND.channels.tiktok} · ${BRAND.channels.facebook}`]].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[90px_1fr] gap-3"><div className="text-dim">{k}</div><div className="text-fg/90">{v}</div></div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
