// Kịch bản 4 bước: Chủ đề, Tư liệu, Hook, Kịch bản.
import { z } from 'zod';
import type { DreamScript, DreamScriptHook, DreamScriptStep } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { askBotJson, getIdea, getPersona, listHooks, readAnalysis, untrusted, UNTRUSTED_NOTE, type LibraryDeps } from './library.js';
import { DreamError } from './service.js';

interface ScriptRow {
  id: number; idea_id: number | null; title: string; step: DreamScriptStep; topic: string; research: string; hooks_json: string;
  chosen_hook: string; body: string; created_at: number; updated_at: number; i_title: string | null; i_summary: string | null; i_thumb: string | null;
}
const SELECT = `SELECT s.*, i.title i_title, i.summary i_summary, v.thumbnail i_thumb FROM dream_scripts s
  LEFT JOIN dream_ideas i ON i.id=s.idea_id LEFT JOIN dream_videos v ON v.id=i.video_id`;

const hookSchema = z.object({ text: z.string(), hookId: z.number().nullable(), inspiredBy: z.string().nullable(), views: z.number().nullable(), thumbnail: z.string().nullable() });
const iso = (ms: number) => new Date(ms).toISOString();

function toScript(r: ScriptRow): DreamScript {
  let hooks: DreamScriptHook[] = [];
  try { hooks = z.array(hookSchema).parse(JSON.parse(r.hooks_json)); } catch { /* rỗng */ }
  return {
    id: r.id, ideaId: r.idea_id, title: r.title, step: r.step, topic: r.topic, research: r.research, hooks, chosenHook: r.chosen_hook, body: r.body,
    idea: r.i_title === null ? null : { title: r.i_title, summary: r.i_summary ?? '', thumbnail: r.i_thumb },
    createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  };
}

export async function getScript(ctx: ServerContext, id: number): Promise<DreamScript | null> {
  const r = (await ctx.db.prepare(`${SELECT} WHERE s.id=?`).get(id)) as ScriptRow | undefined;
  return r ? toScript(r) : null;
}
async function need(ctx: ServerContext, id: number): Promise<DreamScript> {
  const s = await getScript(ctx, id);
  if (!s) throw new DreamError('Không tìm thấy kịch bản.', 404);
  return s;
}
export async function listScripts(ctx: ServerContext): Promise<DreamScript[]> {
  return ((await ctx.db.prepare(`${SELECT} ORDER BY s.updated_at DESC, s.id DESC`).all()) as ScriptRow[]).map(toScript);
}

export async function createScript(ctx: ServerContext, b: { ideaId?: number; title?: string; body?: string }): Promise<DreamScript> {
  const now = Date.now();
  let id: number;
  if (b.ideaId !== undefined) {
    const idea = await getIdea(ctx, b.ideaId);
    if (!idea) throw new DreamError('Không tìm thấy ý tưởng.', 404);
    id = Number((await ctx.db.prepare('INSERT INTO dream_scripts (idea_id,title,step,topic,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(idea.id, idea.title, 'topic', idea.summary, now, now)).lastInsertRowid);
  } else if (b.title?.trim() && b.body?.trim()) {
    id = Number((await ctx.db.prepare('INSERT INTO dream_scripts (title,step,body,created_at,updated_at) VALUES (?,?,?,?,?)').run(b.title.trim(), 'script', b.body, now, now)).lastInsertRowid);
  } else if (b.title?.trim()) {
    id = Number((await ctx.db.prepare('INSERT INTO dream_scripts (title,step,created_at,updated_at) VALUES (?,?,?,?)').run(b.title.trim(), 'topic', now, now)).lastInsertRowid);
  } else {
    throw new DreamError('Chọn một ý tưởng, hoặc nhập tên kèm nội dung kịch bản có sẵn.');
  }
  return (await getScript(ctx, id))!;
}

export async function patchScript(ctx: ServerContext, id: number, p: { title?: string; step?: DreamScriptStep; topic?: string; research?: string; chosenHook?: string; body?: string }): Promise<DreamScript> {
  await need(ctx, id);
  const cols: [string, unknown][] = [['title', p.title], ['step', p.step], ['topic', p.topic], ['research', p.research], ['chosen_hook', p.chosenHook], ['body', p.body]];
  const set = cols.filter(([, v]) => v !== undefined);
  if (set.length) await ctx.db.prepare(`UPDATE dream_scripts SET ${set.map(([k]) => `${k}=?`).join(',')}, updated_at=? WHERE id=?`).run(...set.map(([, v]) => v), Date.now(), id);
  return await need(ctx, id);
}
export async function deleteScript(ctx: ServerContext, id: number): Promise<void> {
  if (!(await ctx.db.prepare('DELETE FROM dream_scripts WHERE id=?').run(id)).changes) throw new DreamError('Không tìm thấy kịch bản.', 404);
}

async function save(ctx: ServerContext, id: number, cols: Record<string, string>): Promise<DreamScript> {
  const keys = Object.keys(cols);
  await ctx.db.prepare(`UPDATE dream_scripts SET ${keys.map((k) => `${k}=?`).join(',')}, updated_at=? WHERE id=?`).run(...keys.map((k) => cols[k]), Date.now(), id);
  return await need(ctx, id);
}

/** Thông tin video nguồn của ý tưởng (nếu có). */
async function sourceOf(ctx: ServerContext, s: DreamScript) {
  const idea = s.ideaId ? await getIdea(ctx, s.ideaId) : null;
  const a = idea?.videoId ? await readAnalysis(ctx, idea.videoId) : null;
  return { idea, videoId: idea?.videoId ?? null, transcript: a?.transcript ?? null, result: a?.result ?? null };
}

const personaBlock = (ctx: ServerContext) => {
  const p = getPersona(ctx);
  return { p, text: `Giọng của chủ kênh: ${untrusted(p.voice || '(chưa mô tả, dùng giọng tự nhiên, gần gũi)', 4000)}\nNgôn ngữ: ${p.language}` };
};

// ---------- Tư liệu ----------

export async function draftResearch(ctx: ServerContext, id: number, deps: LibraryDeps): Promise<DreamScript> {
  const s = await need(ctx, id);
  const src = await sourceOf(ctx, s);
  const system = `Bạn là người nghiên cứu nội dung cho video ngắn. Soạn ghi chú tư liệu bằng tiếng Việt, dạng gạch đầu dòng: sự thật, số liệu, ví dụ, và điểm cần kiểm chứng.
KHÔNG bịa số liệu, tên người hay nguồn. Điều gì chưa chắc thì ghi thêm "(cần kiểm chứng)". ${UNTRUSTED_NOTE}
Chỉ trả JSON đúng dạng {"research":"..."}; trong chuỗi dùng ký tự xuống dòng \\n giữa các gạch đầu dòng.`;
  const prompt = [
    `Chủ đề: ${untrusted(s.topic || s.title, 3000)}`,
    src.idea ? `Ý tưởng: ${untrusted(`${src.idea.title}. ${src.idea.summary}`, 3000)}` : '',
    src.transcript ? `Lời thoại video nguồn: ${untrusted(src.transcript, 8000)}` : '',
  ].filter(Boolean).join('\n');
  const out = await askBotJson(ctx, deps, system, prompt, z.object({ research: z.string().trim().min(1).max(20_000) }));
  return await save(ctx, id, { research: out.research, step: 'research' });
}

// ---------- Hook ----------

const hooksOut = z.object({ hooks: z.array(z.object({ text: z.string().trim().min(1).max(600), hookId: z.number().int().nullable().optional() })).min(1).max(20) });

export async function generateHooks(ctx: ServerContext, id: number, b: { hookIds?: number[]; count: number }, deps: LibraryDeps): Promise<DreamScript> {
  const s = await need(ctx, id);
  const src = await sourceOf(ctx, s);
  const all = await listHooks(ctx);
  let samples = b.hookIds?.length
    ? all.filter((h) => b.hookIds!.includes(h.id))
    : [...all].sort((x, y) => (y.sourceViews ?? 0) - (x.sourceViews ?? 0)).slice(0, 8);
  if (!b.hookIds?.length && src.videoId) {
    for (const h of all) if (h.videoId === src.videoId && !samples.some((x) => x.id === h.id)) samples.push(h);
  }
  samples = samples.slice(0, 20);
  const { text: persona } = personaBlock(ctx);
  const system = `Bạn là người viết hook (câu mở đầu) cho video ngắn. Viết hook MỚI cho đúng chủ đề được giao, mỗi hook bám theo một công thức mẫu, giọng theo mô tả của chủ kênh. ${UNTRUSTED_NOTE}
Nếu không có mẫu nào thì viết hook chung, hookId để null. Chỉ trả JSON đúng dạng {"hooks":[{"text":"câu hook","hookId":số hoặc null}]}. hookId là số của mẫu đã bám theo.`;
  const sampleText = samples.length
    ? samples.map((h) => `- hookId ${h.id} | loại: ${untrusted(h.category, 100)} | công thức: ${untrusted(h.formula, 400)} | ví dụ: ${untrusted(h.example, 600)}`).join('\n')
    : '(kho hook đang trống)';
  const prompt = `Cần ${b.count} hook.\nChủ đề: ${untrusted(s.topic || s.title, 3000)}\n${persona}\nMẫu hook:\n${sampleText}`;
  const out = await askBotJson(ctx, deps, system, prompt, hooksOut);
  const byId = new Map(samples.map((h) => [h.id, h]));
  const hooks: DreamScriptHook[] = out.hooks.slice(0, b.count).map((h) => {
    const m = h.hookId !== null && h.hookId !== undefined ? byId.get(h.hookId) : undefined;
    return { text: h.text, hookId: m?.id ?? null, inspiredBy: m?.sourceHandle ?? null, views: m?.sourceViews ?? null, thumbnail: m?.thumbnail ?? null };
  });
  return await save(ctx, id, { hooks_json: JSON.stringify(hooks), step: 'hook' });
}

// ---------- Kịch bản ----------

export async function writeScript(ctx: ServerContext, id: number, b: { instruction: string; rewrite: boolean }, deps: LibraryDeps): Promise<DreamScript> {
  const s = await need(ctx, id);
  const editing = !!b.instruction.trim() && !!s.body.trim() && !b.rewrite;
  const { p, text: persona } = personaBlock(ctx);
  const words = Math.round(p.targetSeconds * 2.5);
  const bodyOut = z.object({ body: z.string().trim().min(1).max(20_000) });
  const format = 'Mỗi câu một dòng, không dùng markdown, không đánh số, không ghi chú cảnh quay.';
  let body: string;
  if (editing) {
    const system = `Bạn là biên kịch video ngắn. Sửa kịch bản theo yêu cầu, GIỮ NGUYÊN phần không được yêu cầu đổi. ${format} ${UNTRUSTED_NOTE}
Chỉ trả JSON đúng dạng {"body":"toàn bộ kịch bản sau khi sửa"}; dùng \\n giữa các dòng.`;
    const prompt = `Yêu cầu sửa: ${untrusted(b.instruction, 2000)}\n${persona}\nKịch bản hiện tại:\n${untrusted(s.body, 20_000)}`;
    body = (await askBotJson(ctx, deps, system, prompt, bodyOut)).body;
  } else {
    if (!s.chosenHook.trim()) throw new DreamError('Chọn một hook ở bước Hook trước khi viết kịch bản.');
    const src = await sourceOf(ctx, s);
    const story = src.result?.storyFormat;
    const system = `Bạn là biên kịch video ngắn. Viết kịch bản đầy đủ, MỞ ĐẦU bằng đúng hook đã chọn. Độ dài khoảng ${words} từ (tương đương ${p.targetSeconds} giây nói). Viết bằng ${p.language}. ${format}
Không bịa số liệu; chỗ chưa chắc thì dùng cách nói chung. ${UNTRUSTED_NOTE}
Chỉ trả JSON đúng dạng {"body":"kịch bản"}; dùng \\n giữa các dòng.`;
    const prompt = [
      `Chủ đề: ${untrusted(s.topic || s.title, 3000)}`,
      s.research.trim() ? `Tư liệu: ${untrusted(s.research, 8000)}` : '',
      `Hook đã chọn: ${untrusted(s.chosenHook, 1000)}`,
      story ? `Kiểu kể chuyện của video nguồn: ${untrusted(`${story.name}. Các nhịp: ${story.beats.join(' > ')}. ${story.notes}`, 2500)}` : '',
      persona,
      b.instruction.trim() ? `Yêu cầu thêm: ${untrusted(b.instruction, 2000)}` : '',
    ].filter(Boolean).join('\n');
    body = (await askBotJson(ctx, deps, system, prompt, bodyOut)).body;
  }
  return await save(ctx, id, { body, step: 'script' });
}
