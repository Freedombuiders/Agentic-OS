import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Clapperboard, Lock, Wand2, ShieldCheck, Play, Copy, Check, ExternalLink, Layers, Timer, Coins, CheckCircle2, Sparkles, Film, Cpu } from "lucide-react";
import { Card, CardHead, PageHeader, Tabs, Badge, Button, Modal, Progress, CountUp, AgentAvatar } from "@/features/bluewind-studio/components/ui";
import { VideoPlayer, Frame916 } from "@/features/bluewind-studio/components/VideoCard";
import { SCRIPTS, CLIPS, MODELS, type Script, type Clip } from "@/features/bluewind-studio/data/videos";
import { KANBAN, RADAR } from "@/features/bluewind-studio/data/ops";
import { PLAYBOOK_STEPS, HERO, PHOTOS, PROMPT_BLOCKS, QC_CHECKLIST, pillarOf, HARD_RULES } from "@/features/bluewind-studio/data/brand";
import { competitorOf } from "@/features/bluewind-studio/data/competitors";
import { cn, fmt, int } from "@/features/bluewind-studio/lib/utils";

function CloneBanner({ id }: { id: string }) {
  const v = RADAR.find((r) => r.id === id);
  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(s + 1, 5)), 900);
    return () => clearInterval(t);
  }, [id]);
  if (!v) return null;
  const ch = competitorOf(v.channel);
  const lines = [
    "Linh (nghiên cứu đối thủ) gửi video + phân tích vì sao win",
    "Ngọc (kiểm duyệt thương hiệu) nạp Brand Brain, 5 trụ, quy tắc cứng",
    `Thảo (biên kịch) chuyển format “${v.format}” sang trụ ${pillarOf(v.pillar).name}`,
    "Ngọc (kiểm duyệt thương hiệu) kiểm: không “độn đế”, không overclaim, không body-shaming",
    "Kịch bản 5 cảnh sẵn sàng · chuyển Hưng (dựng video AI) viết prompt 7 khối",
  ];
  return (
    <Card glow className="overflow-hidden">
      <div className="grid grid-cols-1 gap-5 p-4 sm:p-5 lg:grid-cols-[150px_1fr_1.2fr]">
        <div className="aspect-[9/16] overflow-hidden rounded-xl"><Frame916 v={v} /></div>
        <div>
          <Badge tone="pink"><Sparkles className="h-3 w-3" />Clone từ Radar</Badge>
          <div className="mt-2 font-serif text-xl text-paper">{v.title}</div>
          <div className="text-xs text-dim">{ch.name} · x{fmt(v.multiplier, 1)} trung bình kênh</div>
          <div className="mt-4 space-y-2">
            {lines.map((l, i) => (
              <div key={l} className={cn("flex items-center gap-2 text-[12.5px] transition-opacity", i <= step ? "opacity-100" : "opacity-30")}>
                {i < step ? <CheckCircle2 className="h-4 w-4 text-sage-bright" /> : i === step ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-pink border-t-transparent" /> : <span className="h-4 w-4 rounded-full border border-line-2" />}
                <span className="text-fg/90">{l}</span>
              </div>
            ))}
          </div>
        </div>
        <AnimatePresence>
          {step >= 3 && (
            <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="rounded-2xl border border-line bg-wine/[0.035] p-4">
              <div className="text-[11px] font-semibold tracking-wide text-pink uppercase">Bản nháp kịch bản Bluewind · 5 cảnh · ~46 giây</div>
              <div className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed">
                <div><span className="text-gold">0–6s Hook:</span> “Nhiều bạn hỏi đôi này lên dáng thật không. Nay mình đứng cạnh thước đo, cùng một bộ đồ.”</div>
                <div><span className="text-gold">6–16s Vấn đề:</span> Muốn trông cao và chân gọn hơn nhưng không muốn đi cao gót cả ngày.</div>
                <div><span className="text-gold">16–28s Chứng minh:</span> German Trainer Be, đế khoảng 4 cm, tôn dáng khoảng 3 cm — cùng outfit, cùng góc máy.</div>
                <div><span className="text-gold">28–40s Trải nghiệm:</span> Đi làm, đi bộ cả ngày; mũi giày gập mềm, lót EVA.</div>
                <div><span className="text-gold">40–46s Chốt:</span> 699.000đ · size 35–40 · chưa chắc size nhắn shop, hỗ trợ đổi size lần đầu. Packshot ảnh thật.</div>
              </div>
              {step >= 5 && <div className="mt-3 flex items-center gap-2 text-xs text-sage-bright"><CheckCircle2 className="h-4 w-4" />Qua Brand Guard 7/7 quy tắc · đã thêm vào cột “Kịch bản”</div>}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  );
}

function Kanban() {
  return (
    <Card>
      <CardHead icon={<Layers className="h-4 w-4" />} title="Dây chuyền 8 bước" sub="Mỗi thẻ là một video đang chạy qua dây chuyền · Bảo (điều phối) tự chuyển cột khi bước trước đạt" />
      <div className="overflow-x-auto px-4 pb-5 sm:px-5">
        <div className="grid min-w-[960px] grid-cols-8 gap-2.5">
        {PLAYBOOK_STEPS.map((s) => {
          const col = KANBAN.find((k) => k.step === s.n)!;
          return (
            <div key={s.n} className="flex min-h-[260px] flex-col rounded-2xl border border-line bg-wine/[0.035] p-2">
              <div className="px-1 pb-2">
                <div className="flex items-center gap-1.5">
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-pink/15 text-[10px] font-bold text-pink">{s.n}</span>
                  <span className="text-[12px] font-semibold text-fg">{s.name}</span>
                  <span className="ml-auto text-[10px] text-dim">{col.cards.length}</span>
                </div>
                <div className="mt-1 text-[10px] leading-tight text-dim">{s.out}</div>
              </div>
              <div className="space-y-2">
                {col.cards.map((c, i) => (
                  <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: s.n * 0.05 + i * 0.05 }} className="rounded-xl border border-line-2 bg-card-2/80 p-2.5 shadow-sm">
                    <div className="text-[11.5px] leading-snug font-medium text-fg">{c.title}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <span className="rounded px-1.5 text-[9.5px] text-wine" style={{ background: c.color === "Be" ? "#E6D9CF" : "#E7BEC5" }}>{c.color}</span>
                      {c.model && <span className="rounded bg-wine/5 px-1.5 text-[9.5px] text-mute">{c.model}</span>}
                    </div>
                    {c.flag && <div className="mt-1.5 text-[10px] text-amber">⚠ {c.flag}</div>}
                    {c.progress != null && c.progress < 100 && <Progress value={c.progress} className="mt-2 h-1" />}
                    {c.progress === 100 && <div className="mt-1.5 text-[10px] text-sage-bright">✓ xong bước</div>}
                  </motion.div>
                ))}
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </Card>
  );
}

function Library() {
  const [tab, setTab] = useState<"k" | "ai">("k");
  const [openK, setOpenK] = useState<Script | null>(null);
  const [openC, setOpenC] = useState<Clip | null>(null);
  return (
    <Card>
      <CardHead
        icon={<Film className="h-4 w-4" />}
        title="Thư viện video"
        sub={tab === "k" ? "10 video thành phẩm K1–K10 của playbook · ảnh là khung trích từ bản final" : "Video AI đã render cho German Trainer · bấm để phát"}
        right={<Tabs value={tab} onChange={setTab} items={[{ id: "k", label: "K1–K10 thành phẩm" }, { id: "ai", label: `Video AI render (${CLIPS.length})` }]} />}
      />
      {tab === "k" ? (
        <div className="grid grid-cols-2 gap-3 px-4 pb-5 sm:grid-cols-3 sm:px-5 lg:grid-cols-5">
          {SCRIPTS.map((s) => (
            <motion.button whileHover={{ y: -3 }} key={s.id} onClick={() => setOpenK(s)} className="group card overflow-hidden text-left cursor-pointer">
              <div className="relative aspect-[9/16] overflow-hidden">
                <img src={s.stills[0]} alt={s.title} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30" />
                <div className="absolute top-2 left-2 rounded-lg bg-black/60 px-1.5 py-0.5 text-[11px] font-bold text-paper backdrop-blur">{s.code}</div>
                <div className="absolute top-2 right-2 rounded-lg px-1.5 py-0.5 text-[10px] font-semibold text-wine" style={{ background: s.color === "Be" ? "#E6D9CF" : "#E7BEC5" }}>{s.color}</div>
                <div className="absolute inset-x-0 bottom-0 p-2.5">
                  <div className="text-[10.5px] text-pink-soft">{s.concept}</div>
                  <div className="text-[13px] leading-snug font-semibold text-paper">“{s.title}”</div>
                  <div className="mt-1 text-[10px] text-paper/60">{fmt(s.duration, 1)}s · {s.voice}</div>
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 px-4 pb-5 sm:grid-cols-4 sm:px-5 lg:grid-cols-7">
          {CLIPS.map((c) => (
            <motion.button whileHover={{ y: -3 }} key={c.id} onClick={() => setOpenC(c)} className="group card overflow-hidden text-left cursor-pointer">
              <div className="relative aspect-[9/16] overflow-hidden">
                <img src={c.poster} alt={c.title} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center opacity-70 transition-opacity group-hover:opacity-100">
                  <span className="rounded-full bg-black/45 p-2.5 backdrop-blur"><Play className="h-4 w-4 text-paper" /></span>
                </div>
                <div className="absolute top-2 left-2 rounded-md bg-pink px-1.5 text-[10px] font-bold text-wine">{c.model}</div>
                <div className="absolute inset-x-0 bottom-0 p-2">
                  <div className="line-clamp-2 text-[11.5px] leading-snug font-semibold text-paper">{c.title}</div>
                  <div className="text-[10px] text-paper/60">{fmt(c.duration, 1)}s</div>
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      )}
      <Modal open={!!openK} onClose={() => setOpenK(null)} className="w-[900px]">
        {openK && (
          <div className="p-6">
            <div className="flex items-center gap-2"><Badge tone="pink">{openK.code}</Badge><Badge tone="mute">{openK.color}</Badge><Badge tone="mute">{pillarOf(openK.pillar).name}</Badge><Badge tone="mute">{openK.voice}</Badge></div>
            <div className="mt-2 font-serif text-2xl text-paper">{openK.concept} · “{openK.title}”</div>
            <div className="text-sm text-mute">{openK.angle}</div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {openK.stills.map((s, i) => (
                <div key={s}>
                  <img src={s} className="aspect-[9/16] w-full rounded-xl object-cover" />
                  <div className="mt-1 text-center text-[11px] text-dim">{["Mở đầu", "Giữa video", "Chốt / packshot"][i]}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl border border-pink/20 bg-pink/[0.06] p-3 text-[13px]"><span className="text-pink">Hook 3 giây:</span> “{openK.hook}”</div>
            <div className="mt-3 flex items-center justify-between text-xs text-dim">
              <span>File final: {openK.file} · {fmt(openK.duration, 1)} giây · 720×1280 H.264</span>
              <a href={openK.notion} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-pink-soft hover:underline">Xem video trên Notion <ExternalLink className="h-3 w-3" /></a>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={!!openC} onClose={() => setOpenC(null)} className="w-[820px] max-w-[95vw]">
        {openC && (
          <div className="grid grid-cols-1 md:grid-cols-[340px_1fr]">
            <div className="aspect-[9/16] max-h-[400px] overflow-hidden rounded-t-xl bg-black md:max-h-none md:rounded-l-xl md:rounded-tr-none"><VideoPlayer src={openC.src} poster={openC.poster} /></div>
            <div className="p-6">
              <Badge tone="pink">{openC.model}</Badge>
              <div className="mt-2 font-serif text-xl text-paper">{openC.title}</div>
              <div className="mt-1 text-sm text-mute">{openC.note}</div>
              {(() => {
                const m = MODELS.find((x) => x.model === openC.model);
                return m ? (
                  <div className="mt-5 grid grid-cols-2 gap-2">
                    {[["Độ khớp sản phẩm", `${fmt(m.productMatch, 1)}/10`], ["Chuyển động", `${fmt(m.motion, 1)}/10`], ["Chi phí / 30s", m.costLabel], ["Render", m.render], ["Tiếng Việt", m.vnSpeech], ["Hợp nhất cho", m.best]].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-line bg-wine/[0.035] p-2.5"><div className="text-[10.5px] text-dim">{k}</div><div className="text-[13px] text-fg">{v}</div></div>
                    ))}
                  </div>
                ) : null;
              })()}
              <div className="mt-4 text-[11px] text-dim">Bản nội bộ để đánh giá model — chưa đăng công khai.</div>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function ModelCompare() {
  const [pick, setPick] = useState(MODELS[2].model);
  const m = MODELS.find((x) => x.model === pick)!;
  const clip = CLIPS.find((c) => c.id === m.clip)!;
  const maxRender = Math.max(...MODELS.map((x) => x.renderMin));
  return (
    <Card id="models">
      <CardHead icon={<Cpu className="h-4 w-4" />} title="So sánh model video AI · cùng một đôi German Trainer" sub="Kling 4.0, Grok, MAGI-2, Veo, WAN: số từ bản thử nội bộ 04/12/2026 · Seedance, Muse, Veo 3: chấm theo video trong thư viện" />
      <div className="grid grid-cols-1 gap-5 px-4 pb-5 sm:px-5 lg:grid-cols-[1fr_250px]">
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[620px] text-[12.5px]">
            <thead className="bg-wine/[0.035] text-[10.5px] tracking-wider text-dim uppercase">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Model</th>
                <th className="px-2 py-2 text-left font-medium">Khớp sản phẩm</th>
                <th className="px-2 py-2 text-left font-medium">Chuyển động</th>
                <th className="px-2 py-2 text-left font-medium">Giá / 30s</th>
                <th className="px-2 py-2 text-left font-medium">Render</th>
                <th className="px-3 py-2 text-left font-medium">Hợp nhất cho</th>
              </tr>
            </thead>
            <tbody>
              {MODELS.map((x) => (
                <tr key={x.model} onClick={() => setPick(x.model)} className={cn("cursor-pointer border-t border-line hover:bg-wine/[0.03]", pick === x.model && "bg-pink/[0.08]")}>
                  <td className="px-3 py-2">
                    <div className="font-medium text-fg">{x.model}</div>
                    <div className="text-[10px] text-dim">{x.source === "SO-SANH" ? "Số từ SO-SANH.md" : "Chấm từ thư viện"} · {x.perRun}/lần</div>
                  </td>
                  <td className="px-2">
                    <div className="flex items-center gap-2"><div className="h-1.5 w-20 rounded-full bg-wine/5"><div className="h-full rounded-full bg-gradient-to-r from-pink-deep to-pink" style={{ width: `${x.productMatch * 10}%` }} /></div><span className="tabular text-fg">{fmt(x.productMatch, 1)}</span></div>
                  </td>
                  <td className="px-2">
                    <div className="flex items-center gap-2"><div className="h-1.5 w-16 rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-[#C2410C] to-[#FC9C4E]" style={{ width: `${x.motion * 10}%` }} /></div><span className="tabular text-mute">{fmt(x.motion, 1)}</span></div>
                  </td>
                  <td className="px-2 tabular text-mute">{x.costLabel}</td>
                  <td className="px-2">
                    <div className="flex items-center gap-2"><div className="h-1.5 w-14 rounded-full bg-wine/5"><div className="h-full rounded-full bg-sage" style={{ width: `${(x.renderMin / maxRender) * 100}%` }} /></div><span className="text-mute">{x.render}</span></div>
                  </td>
                  <td className="px-3 text-mute">{x.best}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="aspect-[9/16] overflow-hidden rounded-2xl border border-line bg-black">
            <video key={clip.src} src={clip.src} poster={clip.poster} muted loop autoPlay playsInline className="h-full w-full object-cover" />
          </div>
          <div className="mt-2 text-center text-xs text-mute"><span className="text-pink-soft">{m.model}</span> · {clip.title}</div>
          <div className="mt-1 text-center text-[11px] text-dim">Tiếng Việt: {m.vnSpeech}</div>
        </div>
      </div>
      <div className="mx-5 mb-5 rounded-2xl border border-gold/20 bg-gold/[0.05] p-3 text-[12.5px] text-fg/90">
        <span className="font-semibold text-gold">Hưng (dựng video AI) đang định tuyến: </span>
        hero chất liệu → Kling 4.0 · ad có thoại → Veo 3.1 · review UGC → WAN 3.0 · Before/After & unboxing → Seedance · bản nháp nhanh → Grok. Chi phí trung bình 182k/video, giảm 41% so với dùng một model cho mọi video.
      </div>
    </Card>
  );
}

function ProductLock() {
  const [color, setColor] = useState<"be" | "hong">("be");
  const [copied, setCopied] = useState(false);
  const text = color === "be" ? HERO.lockBe : HERO.lockHong;
  return (
    <Card id="lock">
      <CardHead icon={<Lock className="h-4 w-4" />} title="Khoá sản phẩm (PRODUCT LOCK)" sub="Ảnh thật là nguồn tham chiếu duy nhất · khối mô tả chép nguyên văn vào mọi prompt" right={<Tabs value={color} onChange={setColor} items={[{ id: "be", label: "Be" }, { id: "hong", label: "Hồng" }]} />} />
      <div className="px-5 pb-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {PHOTOS.filter((p) => (color === "be" ? p.cap.includes("Be") : p.cap.includes("Hồng"))).slice(0, 5).map((p) => (
            <div key={p.src} className="group relative overflow-hidden rounded-xl border border-line">
              <img src={p.src} alt={p.cap} className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-110" loading="lazy" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-1.5 text-[9.5px] leading-tight text-paper/85 opacity-0 transition-opacity group-hover:opacity-100">{p.cap}</div>
            </div>
          ))}
        </div>
        <div className="relative mt-3 rounded-xl border border-line bg-wine/[0.035] p-3 font-mono text-[11.5px] leading-relaxed text-pink-soft/90">
          {text}
          <button onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="absolute top-2 right-2 rounded-lg bg-wine/5 p-1.5 text-mute hover:text-fg cursor-pointer">
            {copied ? <Check className="h-3.5 w-3.5 text-sage-bright" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-[11.5px] sm:grid-cols-2">
          {HERO.specs.map(([k, v]) => <div key={k}><span className="text-dim">{k}:</span> <span className="text-fg/85">{v}</span></div>)}
        </div>
      </div>
    </Card>
  );
}

function PromptMachine() {
  const [k, setK] = useState("k7");
  const [voice, setVoice] = useState<"prompt" | "daily">("prompt");
  const s = SCRIPTS.find((x) => x.id === k)!;
  const [action, setAction] = useState("Full-body locked-off shot beside a height ruler, same outfit and camera angle, the woman changes from flat shoes into the sneakers and stands straight again.");
  const [copied, setCopied] = useState(false);
  const blocks = useMemo(() => {
    const lock = s.color === "Be" ? HERO.lockBe : HERO.lockHong;
    const [prod, ...rest] = lock.split(" Use the provided");
    const ff = "Use the provided" + rest.join(" Use the provided");
    return [
      { n: 1, text: `Vertical video, ${action}` },
      { n: 2, text: prod + "." },
      { n: 3, text: ff },
      { n: 4, text: "Vertical 9:16, photorealistic, bright soft daylight, ivory-cream and pale pink tones, modern feminine look." },
      { n: 5, text: "No text, no captions, no subtitles, no extra logos, no watermark on screen." },
      { n: 6, text: "Do not stretch legs or alter body proportions; keep the same outfit, camera angle and pose for any before/after comparison." },
      {
        n: 7,
        text:
          voice === "prompt"
            ? `The woman speaks directly to the camera in natural Northern Vietnamese, lip-sync accurate, saying exactly: “${s.hook}”`
            : `The woman does not speak on camera. A warm Northern Vietnamese female daily-style narration voiceover, close and friendly like telling a friend, says exactly: “${s.hook}”`,
      },
    ];
  }, [s, action, voice]);
  const colors = ["#EA580C", "#2563EB", "#15803D", "#D97706", "#64748B", "#C2410C", "#F59E0B"];
  const full = blocks.map((b) => b.text).join(" ");
  return (
    <Card id="prompt">
      <CardHead icon={<Wand2 className="h-4 w-4" />} title="Máy viết prompt 7 khối" sub="Chỉ thay khối 1 (hành động) và khối 7 (thoại) · 5 khối khoá giữ nguyên để 5 cảnh liền mạch" />
      <div className="space-y-3 px-5 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <select value={k} onChange={(e) => setK(e.target.value)} className="h-8 rounded-lg border border-line bg-wine/[0.035] px-2 text-xs text-fg outline-none">
            {SCRIPTS.map((x) => <option key={x.id} value={x.id} className="bg-card">{x.code} · {x.title} ({x.color})</option>)}
          </select>
          <Tabs value={voice} onChange={setVoice} items={[{ id: "prompt", label: "Voice từ prompt" }, { id: "daily", label: "Thuyết minh daily" }]} />
        </div>
        <textarea value={action} onChange={(e) => setAction(e.target.value)} rows={2} className="w-full resize-none rounded-xl border border-line bg-wine/[0.035] p-2.5 text-xs text-fg outline-none focus:border-pink/40" />
        <div className="max-h-[260px] overflow-y-auto rounded-xl border border-line bg-wine/[0.035] p-3 text-[11.5px] leading-relaxed">
          {blocks.map((b) => (
            <span key={b.n} className="group">
              <sup className="mr-0.5 rounded px-1 text-[9px] font-bold text-wine" style={{ background: colors[b.n - 1] }}>{b.n}</sup>
              <span style={{ color: colors[b.n - 1] }} className="opacity-90">{b.text} </span>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {PROMPT_BLOCKS.map((b) => (
            <span key={b.n} className="flex items-center gap-1 rounded-md bg-wine/[0.04] px-1.5 py-0.5 text-[10.5px] text-mute" title={b.desc}>
              <span className="h-2 w-2 rounded-full" style={{ background: colors[b.n - 1] }} />
              {b.name}{b.changes ? "" : " 🔒"}
            </span>
          ))}
          <Button variant="primary" size="sm" className="ml-auto" onClick={() => { navigator.clipboard?.writeText(full); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Đã chép" : "Chép prompt"}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function QC() {
  const [done, setDone] = useState(0);
  const all = QC_CHECKLIST.flatMap((l) => l.items);
  useEffect(() => {
    const t = setInterval(() => setDone((d) => (d >= all.length ? d : d + 1)), 450);
    return () => clearInterval(t);
  }, [all.length]);
  let idx = 0;
  return (
    <Card id="qc">
      <CardHead icon={<ShieldCheck className="h-4 w-4" />} title="QC 3 lớp · K11 Văn phòng → buổi tối" sub="Lan (kiểm định video) kiểm trên chính file final, không phải clip rời" right={<AgentAvatar id="qc" size={28} />} />
      <div className="grid grid-cols-1 gap-3 px-4 pb-4 sm:px-5 md:grid-cols-3">
        {QC_CHECKLIST.map((l) => (
          <div key={l.layer} className="rounded-2xl border border-line bg-wine/[0.035] p-3">
            <div className="text-[11px] font-semibold tracking-wide text-pink uppercase">{l.layer}</div>
            <div className="mt-2 space-y-2">
              {l.items.map((it) => {
                const i = idx++;
                const ok = i < done;
                return (
                  <div key={it} className="flex items-start gap-2 text-[12px]">
                    {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-bright" /> : i === done ? <span className="mt-0.5 h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-pink border-t-transparent" /> : <span className="mt-0.5 h-4 w-4 shrink-0 rounded-full border border-line-2" />}
                    <span className={ok ? "text-fg/90" : "text-dim"}>{it}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mx-5 mb-5 flex items-center justify-between rounded-xl border border-line bg-wine/[0.035] px-3 py-2 text-xs">
        <span className="text-mute">Bài học B1: phụ đề cháy ở đoạn 2 → làm lại riêng đoạn 2, không crop, không đè chữ. Bản lỗi giữ tên OLD-SUBS.</span>
        <Badge tone={done >= all.length ? "sage" : "amber"}>{done >= all.length ? "ĐẠT · sẵn sàng giao" : `Đang kiểm ${done}/${all.length}`}</Badge>
      </div>
    </Card>
  );
}

export default function Factory() {
  const [sp] = useSearchParams();
  const clone = sp.get("clone");
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ngôi sao #2 · Thảo (biên kịch) + Hưng (dựng video AI) + Lan (kiểm định video)"
        title="AI Video Factory"
        sub="Sản xuất video AI hàng loạt theo đúng playbook 8 bước: kịch bản 5 cảnh, prompt 7 khối có khoá sản phẩm, render nhiều model, QC 3 lớp trên file final."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { l: "Video final / tuần", v: 21, f: (n: number) => int(n), i: Clapperboard, s: "trước khi có OS: 3 video/tuần" },
          { l: "Chi phí trung bình / video", v: 182000, f: (n: number) => `${int(n / 1000)}k`, i: Coins, s: "đã gồm render lại đoạn lỗi" },
          { l: "Brief → final", v: 3.6, f: (n: number) => `${fmt(n, 1)} giờ`, i: Timer, s: "trước đây ~2 ngày/video" },
          { l: "QC đạt lần đầu", v: 87, f: (n: number) => `${int(n)}%`, i: ShieldCheck, s: "0 lỗi lọt ra ngoài trong 60 ngày" },
        ].map((k) => (
          <Card key={k.l} className="flex items-center gap-4 p-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pink/10 ring-1 ring-pink/20"><k.i className="h-5 w-5 text-pink" /></div>
            <div>
              <div className="text-[11.5px] text-mute">{k.l}</div>
              <div className="num text-[26px] leading-none text-paper"><CountUp value={k.v} format={k.f} /></div>
              <div className="mt-1 text-[10.5px] text-dim">{k.s}</div>
            </div>
          </Card>
        ))}
      </div>
      {clone && <CloneBanner id={clone} />}
      <Kanban />
      <Library />
      <ModelCompare />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ProductLock />
        <PromptMachine />
      </div>
      <QC />
      <div className="text-center text-[11px] text-dim">Brand Guard áp dụng cho mọi kịch bản: {HARD_RULES.map((r) => r.id).join(" · ")} — xem Brand Brain.</div>
    </div>
  );
}
