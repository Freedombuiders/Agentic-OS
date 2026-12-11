// Gói bối cảnh đóng băng của một việc sản xuất (job_bundle_get): bot đọc bằng mã việc, không tự chọn brand.
// Lớp ưu tiên: brand > kênh > bài học > format > đề bài. Đóng băng lúc giao để viết lại / kiểm duyệt / đăng cùng đọc một bản.
import crypto from 'node:crypto';
import type { KaneBundle, KaneJob } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { latestAudit } from '../marketing/audit/store.js';
import { brandOfChannels, channelBrief, safeCatalog } from '../channels/profiles.js';
import { channelBaseline } from './ranking.js';
import { findFormat, findIdea, listGsb, listHypotheses, nowIso, parseJson } from './store.js';

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Dựng gói từ dữ liệu hiện tại (chưa lưu). Thiếu thứ gì thì ghi vào warnings, không ném. */
export async function buildBundle(ctx: ServerContext, job: KaneJob): Promise<KaneBundle> {
  const warnings: string[] = [];
  const { catalog } = await safeCatalog(ctx);
  const b = job.brandId ? catalog.brands.find((x) => x.id === job.brandId) ?? null : null;
  if (!b) warnings.push(job.brandId ? `Không thấy brand "${job.brandId}" trong hồ sơ Brain: hỏi chủ, không tự chọn brand khác.` : 'Việc chưa gắn brand.');
  const brand: KaneBundle['brand'] = b ? {
    id: b.id, name: b.name, positioning: b.positioning, audience: b.audience, voice: b.voice, speaking: b.speaking, rules: b.rules, cta: b.cta,
    pillars: b.pillars, colors: b.colors, font: b.font, style: b.style as unknown as Record<string, unknown>,
  } : null;

  const brands = await brandOfChannels(ctx, catalog);
  const channels: KaneBundle['channels'] = [];
  for (const id of job.channelIds) {
    const brief = await channelBrief(ctx, id, catalog, await channelBaseline(ctx, id));
    if (!brief) { warnings.push(`Kênh ${id} không còn trong danh sách kênh.`); continue; }
    channels.push(brief);
    if (!brief.topic) warnings.push(`Kênh "${brief.name}" chưa có chủ đề riêng: bám trụ nội dung của brand.`);
    if (!brief.persona) warnings.push(`Kênh "${brief.name}" chưa có nhân vật (kênh và brand đều chưa chọn).`);
    const owner = brands.get(id);
    if (owner && job.brandId && owner.id !== job.brandId) warnings.push(`Kênh "${brief.name}" thuộc brand "${owner.name}", không phải brand của việc.`);
  }

  const f = job.formatId ? await findFormat(ctx, job.formatId) : null;
  const hyps = f ? await listHypotheses(ctx, f.id) : [];
  const verified = hyps.filter((h) => h.status === 'da-kiem-chung').map((h) => `[format ${f!.name}] ${h.code} ${clip(h.text, 300)}${h.evidence ? ` (bằng chứng: ${clip(h.evidence, 200)})` : ''}`);
  const testing = hyps.filter((h) => h.status === 'dang-thu' || h.status === 'gia-thuyet').map((h) => `${h.code} ${clip(h.text, 300)} (${h.status})`);
  const recipes: string[] = [];
  for (const c of channels) {
    try {
      const a = await latestAudit(ctx, c.id, true);
      if (a?.recipe?.parts.length) recipes.push(`[kênh ${c.name}] ${a.recipe.parts.map((p) => `${p.dimension}: ${p.label} (${p.upliftPct >= 0 ? '+' : ''}${Math.round(p.upliftPct)}%)`).join(' × ')}${a.recipeWhy ? `. ${clip(a.recipeWhy, 300)}` : ''}`);
    } catch { /* audit chưa có cho kênh này */ }
  }
  if (!recipes.length && channels.length) warnings.push('Chưa có audit nội dung cho kênh đích: không có công thức thắng riêng của kênh.');
  if (f && !verified.length) warnings.push(`Format "${f.name}" chưa có giả thuyết nào được kiểm chứng.`);

  const idea = job.ideaId ? await findIdea(ctx, job.ideaId) : null;
  if (!idea?.summary && !job.intent.lastDab) warnings.push('Ý tưởng thiếu tóm tắt và câu chốt: hỏi chủ nếu chưa rõ hướng.');
  if (!job.channelIds.length) warnings.push('Việc chưa có kênh đích.');

  const gold = f ? (await listGsb(ctx, f.id)).filter((g) => g.tier === 'gold').slice(0, 3).map((g) => ({ title: g.title, url: g.url, views: g.views })) : [];
  const body: Omit<KaneBundle, 'hash' | 'frozenAt'> = {
    jobId: job.id, brand, channels,
    lessons: { verified, recipes, hypotheses: testing },
    format: f ? { id: f.id, name: f.name, status: f.status, beats: f.beats.map((x) => ({ at: x.at, label: x.label, note: x.note })), skill: job.skill, gold } : null,
    task: {
      title: job.title, summary: idea?.summary ?? '', media: job.media, eov: job.intent.eov, angle: job.intent.angle, lastDab: job.intent.lastDab, hypothesis: job.intent.hypothesis,
      sourceVideo: idea?.video ? { title: idea.video.title, url: idea.video.url, channelName: idea.video.channelName } : null,
    },
    warnings,
  };
  return { ...body, frozenAt: nowIso(), hash: sha(JSON.stringify(body)) };
}

/** Gói đã đóng băng của việc; chưa có (việc cũ) thì dựng và lưu luôn. */
export async function getBundle(ctx: ServerContext, job: KaneJob): Promise<KaneBundle> {
  const r = (await ctx.db.prepare('SELECT bundle_json FROM kane_jobs WHERE id = ?').get(job.id)) as { bundle_json: string | null } | undefined;
  const stored = parseJson<KaneBundle | null>(r?.bundle_json, null);
  return stored ?? await freezeBundle(ctx, job);
}

export async function freezeBundle(ctx: ServerContext, job: KaneJob): Promise<KaneBundle> {
  const bundle = await buildBundle(ctx, job);
  await ctx.db.prepare('UPDATE kane_jobs SET bundle_json = ?, bundle_at = ? WHERE id = ?').run(JSON.stringify(bundle), bundle.frozenAt, job.id);
  return bundle;
}
