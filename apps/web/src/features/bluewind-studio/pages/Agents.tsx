import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Check, X, Clock, Send, Sparkles, Activity, CalendarClock, ListChecks, Network, CircleDot, Bot } from "lucide-react";
import { Card, CardHead, PageHeader, Badge, Button, AgentAvatar, Dot, Tabs } from "@/features/bluewind-studio/components/ui";
import { AGENTS, ROUTINES, agentOf, agentLabel, type AgentId } from "@/features/bluewind-studio/data/agents";
import { APPROVALS, RUN_LOG } from "@/features/bluewind-studio/data/ops";
import { simReply } from "@/features/bluewind-studio/lib/sim";
import { cn } from "@/features/bluewind-studio/lib/utils";

const STATUS: Record<string, { label: string; color: string; tone: "sage" | "amber" | "mute" }> = {
  running: { label: "Đang chạy", color: "#15803D", tone: "sage" },
  waiting: { label: "Chờ đầu vào", color: "#D97706", tone: "amber" },
  idle: { label: "Chờ lịch", color: "#71717A", tone: "mute" },
};

function AgentNode({ id, active, onClick }: { id: AgentId; active: boolean; onClick: () => void }) {
  const a = agentOf(id);
  const s = STATUS[a.status];
  return (
    <motion.button whileHover={{ y: -2 }} onClick={onClick} className={cn("card w-full p-3 text-left cursor-pointer", active && "card-glow ring-1 ring-pink/40")}>
      <div className="flex items-center gap-2.5">
        <div className="relative">
          <AgentAvatar id={id} size={34} />
          <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-card" style={{ background: s.color }} />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-fg">{a.name} <span className="text-[10.5px] font-normal text-dim">· {s.label}</span></div>
          <div className="line-clamp-2 text-[10.5px] leading-tight text-pink-deep">{a.title}</div>
        </div>
      </div>
      <div className="mt-2 line-clamp-2 min-h-[30px] text-[11px] leading-snug text-mute">{a.task}</div>
      <div className="mt-2 flex gap-3 border-t border-line pt-2">
        {a.kpis.slice(0, 2).map((k) => (
          <div key={k.label} className="min-w-0">
            <div className={cn("num text-[13px]", k.good ? "text-sage-bright" : "text-fg")}>{k.value}</div>
            <div className="truncate text-[9.5px] text-dim">{k.label}</div>
          </div>
        ))}
      </div>
    </motion.button>
  );
}

const TEAMS: { name: string; ids: AgentId[] }[] = [
  { name: "Nội dung & video", ids: ["radar", "script", "studio", "qc"] },
  { name: "Bán hàng & tăng trưởng", ids: ["ads", "shop", "live", "koc"] },
  { name: "Thương hiệu & khách hàng", ids: ["brain", "care", "report"] },
];

function OrgChart({ sel, setSel }: { sel: AgentId; setSel: (a: AgentId) => void }) {
  const running = AGENTS.filter((a) => a.status === "running").length;
  return (
    <Card>
      <CardHead icon={<Network className="h-4 w-4" />} title="Sơ đồ đội nhân sự AI" sub={`${AGENTS.length} người · ${running} đang làm việc · bấm một người để xem trách nhiệm và trò chuyện`} />
      <div className="px-5 pb-5">
        <div className="mx-auto w-[240px]"><AgentNode id="conductor" active={sel === "conductor"} onClick={() => setSel("conductor")} /></div>
        <div className="mx-auto hidden h-5 w-px bg-line-2 lg:block" />
        <div className="mx-[16.5%] hidden h-px bg-line-2 lg:block" />
        <div className="grid grid-cols-1 gap-4 pt-4 lg:grid-cols-3 lg:pt-5">
          {TEAMS.map((t) => (
            <div key={t.name} className="relative rounded-xl border border-line bg-muted/40 p-3">
              <div className="absolute -top-5 left-1/2 h-5 w-px bg-line-2" />
              <div className="mb-2.5 flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold tracking-wide text-pink uppercase">{t.name}</span>
                <span className="text-[10.5px] text-dim">{t.ids.length} người</span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {t.ids.map((id) => <AgentNode key={id} id={id} active={sel === id} onClick={() => setSel(id)} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

type Msg = { role: "user" | "assistant"; content: string; sim?: boolean };
const SUGGEST: Record<AgentId, string[]> = {
  conductor: ["Hôm nay đội đang làm gì?", "Doanh thu tuần này thế nào?"],
  radar: ["Đối thủ nào đang có video win?", "Format nào đang lên?"],
  brain: ["Viết caption có chữ “giày độn đế êm nhất” được không?", "Kiểm câu: “fit mọi bàn chân”"],
  script: ["Gợi ý kịch bản video mới", "Viết hook cho trụ Tôn dáng"],
  studio: ["Prompt 7 khối là gì?", "Model nào hợp video thoại?"],
  qc: ["QC kiểm những gì?", "Video K12 đạt chưa?"],
  ads: ["ROAS tuần này bao nhiêu?", "Nên tăng ngân sách cho video nào?"],
  shop: ["Size nào sắp hết?", "Tồn kho German Trainer Hồng?"],
  care: ["Chân 23,5 cm đi size nào?", "Có bảo hành bong đế không?", "Đi mưa được không?"],
  live: ["Kịch bản live tối nay?", "Giá trên live bao nhiêu?"],
  koc: ["KOC nào đang chạy tốt?", "Caption KOC bị chặn vì sao?"],
  report: ["Báo cáo nhanh hôm nay", "Việc nào cần CEO quyết?"],
};

function Chat({ agent }: { agent: AgentId }) {
  const a = agentOf(agent);
  const [msgs, setMsgs] = useState<Record<string, Msg[]>>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"checking" | "live" | "sim">("checking");
  const list = msgs[agent] ?? [];
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // [BW] Trong AIOS: trả lời mô phỏng theo Brand Brain. Giao việc thật cho bot ở mục Agents (GenBot).
    setMode("sim");
  }, []);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" }); }, [list.length, busy]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    const next: Msg[] = [...list, { role: "user", content: q }];
    setMsgs((m) => ({ ...m, [agent]: next }));
    setBusy(true);
    let reply: Msg | null = null;
    if (mode === "live") {
      try {
        const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agent, messages: next.map(({ role, content }) => ({ role, content })) }) });
        const j = await r.json();
        if (r.ok && j.text) reply = { role: "assistant", content: j.text };
      } catch { /* rơi xuống mô phỏng */ }
    }
    if (!reply) {
      await new Promise((r) => setTimeout(r, 700 + Math.random() * 600));
      reply = { role: "assistant", content: simReply(agent, q), sim: true };
    }
    setMsgs((m) => ({ ...m, [agent]: [...next, reply!] }));
    setBusy(false);
  }

  return (
    <Card className="flex h-[560px] flex-col">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
        <AgentAvatar id={agent} size={40} ring />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-fg">{a.name} <span className="font-normal text-pink-deep">· {a.title}</span></div>
          <div className="truncate text-[11.5px] text-dim">{a.role}</div>
        </div>
        <Badge tone={mode === "live" ? "sage" : "mute"}>{mode === "live" ? <><Sparkles className="h-3 w-3" />AI thật</> : mode === "sim" ? "Mô phỏng" : "…"}</Badge>
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-1 border-b border-line px-5 py-3 text-[11.5px] sm:grid-cols-2">
        <div><span className="text-dim">Skill:</span> <span className="text-mute">{a.skills.join(", ")}</span></div>
        <div><span className="text-dim">Công cụ:</span> <span className="text-mute">{a.tools.join(", ")}</span></div>
        {a.routine && <div><span className="text-dim">Lịch:</span> <span className="text-mute">{a.routine}</span></div>}
        <div><span className="text-dim">Báo cáo cho:</span> <span className="text-mute">{a.reportsTo ? agentLabel(a.reportsTo) : "CEO"}</span></div>
        <div className="col-span-2 mt-1">
          <span className="text-dim">Phụ trách:</span>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-mute">{a.duties.map((d) => <li key={d}>{d}</li>)}</ul>
        </div>
      </div>
      <div ref={box} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
        {list.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Bot className="h-8 w-8 text-pink/50" />
            <div className="mt-2 text-sm text-mute">Hỏi {a.name} bất cứ điều gì về phần việc {a.name} phụ trách</div>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {SUGGEST[agent].map((s) => (
                <button key={s} onClick={() => send(s)} className="rounded-full border border-pink/25 bg-pink/[0.07] px-3 py-1 text-xs text-pink-soft hover:bg-pink/15 cursor-pointer">{s}</button>
              ))}
            </div>
          </div>
        )}
        {list.map((m, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-2", m.role === "user" && "justify-end")}>
            {m.role === "assistant" && <AgentAvatar id={agent} size={26} />}
            <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap", m.role === "user" ? "rounded-br-md bg-pink/20 text-paper" : "rounded-bl-md border border-line bg-wine/[0.035] text-fg/95")}>
              {m.content}
            </div>
          </motion.div>
        ))}
        {busy && (
          <div className="flex items-center gap-2">
            <AgentAvatar id={agent} size={26} />
            <div className="flex gap-1 rounded-2xl border border-line bg-wine/[0.035] px-3 py-3">
              {[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-pink" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />)}
            </div>
          </div>
        )}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 border-t border-line p-3">
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={`Nhắn ${a.name}…`} className="h-10 flex-1 rounded-xl border border-line bg-wine/[0.035] px-3 text-sm text-fg outline-none placeholder:text-dim focus:border-pink/40" />
        <Button variant="primary" type="submit" disabled={busy || !input.trim()} className="h-10 w-10 px-0"><Send className="h-4 w-4" /></Button>
      </form>
    </Card>
  );
}

function Approvals() {
  const [state, setState] = useState<Record<string, "ok" | "no">>({});
  const pending = APPROVALS.filter((a) => !state[a.id]).length;
  return (
    <Card id="approvals">
      <CardHead icon={<ListChecks className="h-4 w-4" />} title="Hàng chờ phê duyệt" sub="Việc vượt hạn mức tự động hoặc chạm quy tắc cứng — agent dừng lại chờ CEO" right={<Badge tone={pending ? "amber" : "sage"}>{pending ? `${pending} chờ duyệt` : "Đã xử lý hết"}</Badge>} />
      <div className="space-y-2.5 px-5 pb-5">
        {APPROVALS.map((ap) => {
          const s = state[ap.id];
          return (
            <motion.div layout key={ap.id} className={cn("flex gap-3 rounded-2xl border p-3 transition-colors", s === "ok" ? "border-sage/30 bg-sage/[0.06]" : s === "no" ? "border-line bg-wine/[0.035] opacity-60" : ap.risk ? "border-danger/30 bg-danger/[0.04]" : "border-line bg-wine/[0.035]")}>
              {ap.thumb ? <img src={ap.thumb} className="h-[74px] w-[52px] shrink-0 rounded-lg object-cover" /> : <div className="pt-0.5"><AgentAvatar id={ap.agent} size={34} /></div>}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={ap.risk ? "danger" : "wine"}>{ap.type}</Badge>
                  <span className="text-[11px] text-dim">{agentLabel(ap.agent)}</span>
                  {ap.risk && <span className="text-[11px] text-danger">· {ap.risk}</span>}
                </div>
                <div className="mt-1 text-[13.5px] font-semibold text-fg">{ap.title}</div>
                <div className="mt-0.5 text-[12px] leading-relaxed text-mute">{ap.detail}</div>
                <div className="mt-1 text-[11.5px] text-gold">{ap.impact}</div>
              </div>
              <div className="flex w-28 shrink-0 flex-col justify-center gap-1.5">
                <AnimatePresence mode="wait">
                  {s ? (
                    <motion.div key="done" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className={cn("flex items-center justify-center gap-1 text-xs font-semibold", s === "ok" ? "text-sage-bright" : "text-dim")}>
                      {s === "ok" ? <><Check className="h-4 w-4" />Đã duyệt</> : <><X className="h-4 w-4" />Đã từ chối</>}
                    </motion.div>
                  ) : (
                    <motion.div key="btn" className="flex flex-col gap-1.5">
                      <Button variant="primary" size="sm" onClick={() => setState((x) => ({ ...x, [ap.id]: "ok" }))}><Check className="h-3.5 w-3.5" />{ap.risk ? "Dùng bản sửa" : "Duyệt"}</Button>
                      <Button variant="outline" size="sm" onClick={() => setState((x) => ({ ...x, [ap.id]: "no" }))}><X className="h-3.5 w-3.5" />Từ chối</Button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          );
        })}
      </div>
    </Card>
  );
}

function Routines() {
  return (
    <Card>
      <CardHead icon={<CalendarClock className="h-4 w-4" />} title="Lịch chạy tự động" sub="Agent tự thức dậy theo giờ, không cần ai nhắc" />
      <div className="relative px-5 pb-5">
        <div className="absolute top-1 bottom-6 left-[74px] w-px bg-line-2" />
        {ROUTINES.map((r) => (
          <div key={r.time + r.name} className="relative flex items-center gap-3 py-1.5">
            <div className="w-12 text-right text-[12px] font-semibold text-pink-soft tabular">{r.time}</div>
            <span className="relative z-10 h-2.5 w-2.5 rounded-full bg-pink ring-4 ring-card" />
            <AgentAvatar id={r.agent} size={26} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] text-fg">{r.name}</div>
              <div className="truncate text-[10.5px] text-dim">{r.last}</div>
            </div>
            <Check className="h-3.5 w-3.5 text-sage-bright" />
          </div>
        ))}
      </div>
    </Card>
  );
}

function RunLog() {
  const [filter, setFilter] = useState<"all" | "err">("all");
  const rows = RUN_LOG.filter((r) => filter === "all" || !r.ok);
  return (
    <Card>
      <CardHead icon={<Activity className="h-4 w-4" />} title="Nhật ký chạy hôm nay" sub="Mỗi lần agent gọi công cụ đều ghi lại — kiểm tra được" right={<Tabs value={filter} onChange={setFilter} items={[{ id: "all", label: "Tất cả" }, { id: "err", label: "Lỗi đã tự xử lý" }]} />} />
      <div className="px-5 pb-5">
        <table className="w-full text-[12px]">
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                <td className="w-12 py-2 text-dim tabular">{r.time}</td>
                <td className="w-40"><div className="flex items-center gap-2"><AgentAvatar id={r.agent} size={22} /><span className="text-mute">{agentLabel(r.agent)}</span></div></td>
                <td className="font-mono text-[11px] text-pink-soft/90">{r.action}</td>
                <td className={cn(r.ok ? "text-fg/85" : "text-amber")}>{r.result}</td>
                <td className="w-20 text-right text-dim tabular">{r.ms >= 60000 ? `${Math.floor(r.ms / 60000)}m${Math.round((r.ms % 60000) / 1000)}s` : r.ms >= 1000 ? `${(r.ms / 1000).toFixed(1)}s` : `${r.ms}ms`}</td>
                <td className="w-6 text-right">{r.ok ? <CircleDot className="ml-auto h-3 w-3 text-sage-bright" /> : <Clock className="ml-auto h-3 w-3 text-amber" />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function Agents() {
  const [sp, setSp] = useSearchParams();
  const init = (sp.get("a") as AgentId) || "conductor";
  const [sel, setSel] = useState<AgentId>(AGENTS.some((a) => a.id === init) ? init : "conductor");
  const pick = (a: AgentId) => { setSel(a); setSp({ a }, { replace: true }); };
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ngôi sao #4 · Mission Control"
        title="Đội nhân sự AI"
        sub="12 nhân sự AI (mô phỏng), mỗi người một chức danh và phần việc rõ ràng: ai phụ trách gì, đang làm việc gì, cần CEO duyệt gì, và trò chuyện trực tiếp với từng người."
        right={<div className="flex items-center gap-2 rounded-xl border border-line bg-wine/[0.035] px-3 py-2 text-xs text-mute"><Dot />Hệ thống ổn định · uptime 60/60 ngày</div>}
      />
      <OrgChart sel={sel} setSel={pick} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.05fr]">
        <Chat agent={sel} />
        <Approvals />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.6fr]">
        <Routines />
        <RunLog />
      </div>
    </div>
  );
}
