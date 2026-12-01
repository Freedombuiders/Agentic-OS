// "Khách tốt nhất": group A against the rest (OPEN-AGENTICOS-PLAN.md §5.3.5, T09).
//
// Two sources of traits, both counted by code:
//   - traits.ts compares facts the data holds (tags, referral, nguon). Always on, no agent.
//   - an optional bot pass, run only when the owner asks: one lean turn gets each customer's tags, nguon and
//     "Khách cần gì" wrapped as untrusted data, and must answer JSON { traits: [{ text, inA: [id], inRest: [id] }] }.
//     Ids that are not in the group they are listed under are dropped, a trait with no id left in A is dropped, and the
//     shares shown are always counted from the ids; any number the bot writes is ignored.
// The result is written to khach-hang/_chan-dung-khach-tot.md (managed block; the rest of that note is the owner's).
// With fewer than 5 customers in A the note and the screen say it is a hypothesis.
import type Database from 'better-sqlite3';
import { untrusted } from '../../../src/shared/context.js';
import type { NotesService } from '../../../src/shared/notes.js';
import type { CareCustomerView } from '../../care/server/customers-service.js';
import { NOTE_DIR, vnIso } from './note.js';
import type { NoteFacts } from './ranking.js';
import type { ScoreRow } from './score.js';
import { commonTraits, hypothesisLine, lookalikes, MIN_SOLID, type Match, type TraitCustomer, type TraitSummary } from './traits.js';

export const PORTRAIT_PATH = `${NOTE_DIR}/_chan-dung-khach-tot.md`;
export const BLOCK_PORTRAIT = 'chan-dung';
const MAX_BOT_TRAITS = 5;
const MAX_TEXT = 120;
/** per customer, in the prompt */
const MAX_NEED_CHARS = 400;

export interface BotTrait {
  text: string;
  inA: string[];
  inRest: string[];
}

export interface Groups {
  a: TraitCustomer[];
  rest: TraitCustomer[];
  /** customers who have not bought yet (and are not lost): who looks like group A */
  candidates: TraitCustomer[];
}

export function traitCustomer(v: CareCustomerView, facts: NoteFacts): TraitCustomer {
  return { id: v.id, tags: v.tags, referred: facts.referred.has(v.id), nguon: facts.nguon.get(v.id) ?? null };
}

/** A = ranked A; rest = ranked B and C; candidates = no order yet and not lost. */
export function groupsOf(rows: ScoreRow[], views: Map<string, CareCustomerView>, facts: NoteFacts): Groups {
  const of = (id: string) => views.get(id);
  const a: TraitCustomer[] = [];
  const rest: TraitCustomer[] = [];
  const buyers = new Set(rows.map((r) => r.id));
  for (const r of rows) {
    const v = of(r.id);
    if (!v || !r.rank) continue;
    (r.rank === 'A' ? a : rest).push(traitCustomer(v, facts));
  }
  const candidates = [...views.values()].filter((v) => !buyers.has(v.id) && v.stage !== 'lost').map((v) => traitCustomer(v, facts));
  return { a, rest, candidates };
}

export function summarize(g: Groups): { summary: TraitSummary; matches: Match[] } {
  const summary = commonTraits(g.a, g.rest);
  return { summary, matches: lookalikes(g.candidates, summary.traits) };
}

const oneLine = (s: string, max: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** The bot's input: ids and data only, wrapped as untrusted. */
export function buildBotPrompt(g: Groups, views: Map<string, CareCustomerView>): { prompt: string; moduleContext: string } {
  const describe = (c: TraitCustomer) => {
    const v = views.get(c.id);
    const need = v ? [...v.need.map((n) => `${n.field}: ${n.value}`), ...(v.careNote ? [`ghi chú: ${v.careNote}`] : [])].join('; ') : '';
    return JSON.stringify({ id: c.id, the: c.tags, nguon: c.nguon, duoc_gioi_thieu: c.referred, khach_can_gi: oneLine(need, MAX_NEED_CHARS) });
  };
  const moduleContext = [
    untrusted('Nhóm A (khách tốt nhất)', 'NHOM_A', g.a.map(describe).join('\n')),
    untrusted('Các khách còn lại đã mua', 'CON_LAI', g.rest.map(describe).join('\n')),
  ].join('\n\n');
  const prompt = [
    'Tìm tối đa 5 đặc điểm mà nhiều khách nhóm A có, còn nhóm còn lại ít có hơn.',
    'Chỉ dựa vào dữ liệu đã cho (thẻ, nguồn, được giới thiệu, khách cần gì). Không đoán điều dữ liệu không nói.',
    'Với mỗi đặc điểm, liệt kê đúng id của các khách có đặc điểm đó ở từng nhóm. Không ghi tỷ lệ hay con số nào khác.',
    'Trả về đúng một khối JSON, không thêm chữ nào: {"traits":[{"text":"…","inA":["id"],"inRest":["id"]}]}',
  ].join('\n');
  return { prompt, moduleContext };
}

/** First JSON object in the answer (fenced or bare). */
function firstJson(raw: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(raw);
  const tries = fenced ? [fenced[1]!] : [];
  const s = raw.indexOf('{');
  const e = raw.lastIndexOf('}');
  if (s >= 0 && e > s) tries.push(raw.slice(s, e + 1));
  for (const t of tries) {
    try {
      return JSON.parse(t.trim());
    } catch {
      /* next */
    }
  }
  return undefined;
}

/**
 * Keep what the bot answered only where code can check it: ids must belong to the group they are listed under, a
 * trait needs at least one id left in A, texts are one short line. Counts are never taken from the bot.
 */
export function parseBotTraits(raw: string, idsA: Set<string>, idsRest: Set<string>): BotTrait[] {
  const v = firstJson(raw) as { traits?: unknown } | undefined;
  if (!v || typeof v !== 'object' || !Array.isArray(v.traits)) return [];
  const out: BotTrait[] = [];
  for (const t of v.traits) {
    if (!t || typeof t !== 'object') continue;
    const o = t as Record<string, unknown>;
    if (typeof o.text !== 'string' || !o.text.trim()) continue;
    const ids = (x: unknown, allowed: Set<string>) => (Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string' && allowed.has(i)))] : []);
    const inA = ids(o.inA, idsA);
    if (!inA.length) continue;
    out.push({ text: oneLine(o.text.replace(/<[^>]*>/g, ''), MAX_TEXT), inA, inRest: ids(o.inRest, idsRest) });
    if (out.length >= MAX_BOT_TRAITS) break;
  }
  return out;
}

/** Bot traits as shown now: ids re-filtered against today's groups (a customer may have changed rank since). */
export function recount(bot: BotTrait[], g: Groups): Array<BotTrait & { a: number; b: number }> {
  const A = new Set(g.a.map((c) => c.id));
  const R = new Set(g.rest.map((c) => c.id));
  return bot
    .map((t) => {
      const inA = t.inA.filter((i) => A.has(i));
      const inRest = t.inRest.filter((i) => R.has(i));
      return { text: t.text, inA, inRest, a: inA.length, b: inRest.length };
    })
    .filter((t) => t.a > 0);
}

export function createPortraitStore(db: Database.Database) {
  return {
    get(): { computedAt: number; agentId: string | null; bot: BotTrait[] } | null {
      const r = db.prepare('SELECT computed_at, agent_id, bot_traits FROM crm_portrait WHERE id = 1').get() as
        | { computed_at: number; agent_id: string | null; bot_traits: string }
        | undefined;
      if (!r) return null;
      let bot: BotTrait[] = [];
      try {
        const parsed = JSON.parse(r.bot_traits);
        if (Array.isArray(parsed)) bot = parsed;
      } catch {
        /* keep [] */
      }
      return { computedAt: r.computed_at, agentId: r.agent_id, bot };
    },
    save(at: number, agentId: string | null, bot: BotTrait[]) {
      db.prepare(
        `INSERT INTO crm_portrait (id, computed_at, agent_id, bot_traits) VALUES (1, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET computed_at = excluded.computed_at, agent_id = excluded.agent_id, bot_traits = excluded.bot_traits`,
      ).run(at, agentId, JSON.stringify(bot));
    },
  };
}

const pct = (x: number, n: number) => (n ? `${x}/${n}` : '0/0');

/** The managed block of the portrait note. Names, not ids; counts as "x/n". */
export function portraitBlock(input: {
  summary: TraitSummary;
  bot: Array<BotTrait & { a: number; b: number }>;
  matches: Match[];
  nameOf(id: string): string;
  atMs: number;
}): string {
  const { summary: s } = input;
  const lines = ['## Chân dung khách tốt nhất', ''];
  lines.push(`Cập nhật ${vnIso(input.atMs).slice(0, 16).replace('T', ' ')}. Nhóm A: ${s.sizeA} khách. Còn lại (hạng B, C): ${s.sizeRest} khách.`);
  if (s.hypothesis) lines.push('', hypothesisLine(s.sizeA));
  lines.push('', '### Điểm chung đếm từ dữ liệu', '');
  if (!s.traits.length) lines.push(s.reason ?? 'Chưa có điểm chung rõ.');
  for (const t of s.traits) lines.push(`- ${t.text}: nhóm A ${pct(t.inA.length, s.sizeA)}, còn lại ${pct(t.inRest.length, s.sizeRest)}`);
  if (input.bot.length) {
    lines.push('', '### Bot đề xuất (máy đếm lại theo danh sách khách bot nêu)', '');
    for (const t of input.bot) lines.push(`- ${t.text}: nhóm A ${pct(t.a, s.sizeA)}, còn lại ${pct(t.b, s.sizeRest)}`);
  }
  lines.push('', '### Khách chưa mua giống nhóm A', '');
  if (!input.matches.length) lines.push('Chưa có.');
  for (const m of input.matches.slice(0, 10)) lines.push(`- ${input.nameOf(m.id)}: giống ${m.matched}/${m.of}`);
  return lines.join('\n') + '\n';
}

/** Write (or update) the portrait note through the notes service. Returns its path. */
export function writePortraitNote(notes: NotesService, folderId: string, block: string, meta: { atMs: number; sizeA: number; sizeRest: number }): string {
  const ref = { folderId, relPath: PORTRAIT_PATH };
  const message = 'CRM: cập nhật chân dung khách tốt nhất';
  const data = { loai: 'chan-dung-khach', cap_nhat: vnIso(meta.atMs), nhom_a: meta.sizeA, con_lai: meta.sizeRest, gia_thuyet: meta.sizeA < MIN_SOLID };
  const cur = notes.read(ref);
  if (!cur) {
    notes.create(ref, data, '# Chân dung khách tốt nhất\n\nPhần dưới do máy ghi. Bạn viết thêm ở ngoài khối đó.\n', { message });
  } else {
    notes.patch(ref, data, { message, expectHash: cur.hash });
  }
  const after = notes.read(ref)!;
  notes.setBlock(ref, BLOCK_PORTRAIT, block, { message, expectHash: after.hash });
  return PORTRAIT_PATH;
}
