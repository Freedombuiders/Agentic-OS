// Thử giọng + AI điền giúp: nhờ bot 'noi-dung' viết thử / đề xuất. Không ghi gì vào Brain.
import { z } from 'zod';
import { BRAND_ADDRESS_PRESETS, BRAND_CTA_STYLE_LABELS, type MarketingBrand } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { readNote } from '../../brain/notes.js';
import { runBotForRole, type BotInput } from '../../bots/service.js';

export type RunBot = (input: BotInput) => Promise<{ ok: true; text: string } | { ok: false; error: string }>;
export const defaultRunBot = (ctx: ServerContext): RunBot => async (input) => {
  const r = await runBotForRole(ctx, 'noi-dung', input);
  return r.ok ? { ok: true, text: r.text } : { ok: false, error: r.error };
};

const ADDRESS: Record<(typeof BRAND_ADDRESS_PRESETS)[number], string> = { 'tony-anh-chi': 'xưng tên thương hiệu, gọi người xem là "anh chị"', 'minh-ban': 'xưng "mình", gọi "bạn"', 'toi-cac-ban': 'xưng "tôi", gọi "các bạn"', custom: '' };

export function brandBrief(b: MarketingBrand): string {
  const s = b.style;
  const addr = s.address === 'custom' ? s.addressCustom || 'tự nhiên' : ADDRESS[s.address];
  const lines = [
    `Thương hiệu: ${b.name} (${b.kind})`, b.positioning && `Định vị: ${b.positioning}`, b.audience && `Viết cho: ${b.audience}`,
    b.pillars.length && `Trụ nội dung: ${b.pillars.join('; ')}`, b.voice && `Giọng văn: ${b.voice}`, b.speaking && `Lời thoại: ${b.speaking}`,
    `Xưng hô: ${addr}`, `Năng lượng giọng: ${s.energy}/10`, `Pha trộn mục tiêu: Cảm xúc ${s.mix.feelings}%, Dữ kiện ${s.mix.facts}%, Vui ${s.mix.fun}%`,
    s.blockValues && 'Cấm câu phán xét giá trị ("tốt nhất", "bắt buộc phải").', s.blockAutocratic && 'Cấm kêu gọi kiểu ra lệnh ("Mua ngay!", "Đừng bỏ lỡ!").',
    `Kiểu kêu gọi: ${BRAND_CTA_STYLE_LABELS[s.ctaStyle]}`, s.keepEnglish.length && `Giữ nguyên tiếng Anh: ${s.keepEnglish.join(', ')}`,
    s.lastDabs.length && `Câu chốt mẫu: ${s.lastDabs.join(' | ')}`, s.avoid.length && `Tránh: ${s.avoid.join('; ')}`, b.rules && `Luật: ${b.rules}`,
  ];
  return lines.filter(Boolean).join('\n');
}

async function sourceText(ctx: ServerContext, folderId: string, b: MarketingBrand, max = 12000): Promise<string> {
  let left = max; const out: string[] = [];
  for (const ref of b.sources) {
    if (left <= 0) break;
    try { const f = await readNote(ctx, ref.folderId || folderId, ref.path, { kind: 'system', id: 'marketing-ai' }); const c = f.content.slice(0, Math.min(4000, left)); left -= c.length; out.push(`### ${ref.label || ref.path}\n${c}`); } catch { /* bỏ qua nguồn không đọc được */ }
  }
  return out.join('\n\n');
}

function parseJson(text: string): Record<string, unknown> | null {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = m ? m[1]! : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  try { const v = JSON.parse(raw) as unknown; return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null; } catch { return null; }
}
const pct = z.coerce.number().min(0).max(100).transform((n) => Math.round(n));
const sampleSchema = z.object({ text: z.string().min(1), mix: z.object({ feelings: pct, facts: pct, fun: pct }).optional() });
export interface VoiceSample { text: string; mix: { feelings: number; facts: number; fun: number } | null }
export type AiResult<T> = { ok: true; data: T } | { ok: false; error: string; status: 422 | 429 | 502 | 503 };
const fail = (error: string): AiResult<never> => ({ ok: false, error, status: /chưa có bot|khoá|tạm dừng/i.test(error) ? 503 : /đủ .* lượt|giới hạn/i.test(error) ? 429 : 502 });

export async function voiceSample(ctx: ServerContext, run: RunBot, brand: MarketingBrand): Promise<AiResult<VoiceSample>> {
  const r = await run({
    system: 'Bạn là biên tập viên viết đúng giọng thương hiệu. Chỉ trả về JSON, không thêm lời dẫn.',
    prompt: `${brandBrief(brand)}\n\nViết MỘT đoạn mẫu khoảng 80 từ tiếng Việt đúng giọng trên, có một chi tiết cụ thể, một con số và một chút hài hước nhẹ, kết bằng câu chốt hợp kiểu kêu gọi. Sau đó tự ước lượng tỉ lệ % Cảm xúc/Dữ kiện/Vui của đoạn.\nTrả về đúng JSON: {"text":"...","mix":{"feelings":0,"facts":0,"fun":0}}`,
    brainMax: 6000,
  });
  if (!r.ok) return fail(r.error);
  const j = parseJson(r.text); const p = j ? sampleSchema.safeParse(j) : null;
  if (p?.success) return { ok: true, data: { text: p.data.text.trim(), mix: p.data.mix ?? null } };
  const plain = r.text.trim();
  if (plain && !j) return { ok: true, data: { text: plain.slice(0, 2000), mix: null } };
  return { ok: false, error: 'Bot trả về dữ liệu không đọc được. Bấm thử lại.', status: 422 };
}

const str = (n: number) => z.string().trim().min(1).max(n);
const suggestSchema = z.object({
  positioning: str(1500).optional(), audience: str(1500).optional(), voice: str(1500).optional(), cta: str(600).optional(),
  pillars: z.array(str(200)).max(8).optional(), lastDabs: z.array(str(200)).max(6).optional(), keepEnglish: z.array(str(40)).max(15).optional(),
});
export type Suggestion = z.infer<typeof suggestSchema>;
const FIELD_LABEL: Record<keyof Suggestion, string> = { positioning: 'định vị', audience: 'khách hàng', voice: 'giọng văn', cta: 'lời kêu gọi', pillars: 'trụ nội dung (mảng)', lastDabs: 'câu chốt (mảng)', keepEnglish: 'từ giữ tiếng Anh (mảng)' };

export function emptyFields(b: MarketingBrand): Array<keyof Suggestion> {
  const empty: Array<keyof Suggestion> = [];
  if (!b.positioning.trim()) empty.push('positioning'); if (!b.audience.trim()) empty.push('audience'); if (!b.voice.trim()) empty.push('voice'); if (!b.cta.trim()) empty.push('cta');
  if (!b.pillars.some((p) => p.trim())) empty.push('pillars'); if (!b.style.lastDabs.length) empty.push('lastDabs'); if (!b.style.keepEnglish.length) empty.push('keepEnglish');
  return empty;
}

export async function suggest(ctx: ServerContext, run: RunBot, folderId: string, brand: MarketingBrand): Promise<AiResult<{ suggestion: Suggestion; fields: Array<keyof Suggestion> }>> {
  const fields = emptyFields(brand);
  if (!fields.length) return { ok: false, error: 'Các trường chính đã có nội dung, không còn gì để điền giúp.', status: 422 };
  const src = await sourceText(ctx, folderId, brand);
  const r = await run({
    system: 'Bạn là chuyên gia định vị thương hiệu. Chỉ dựa trên tài liệu được cung cấp và Kho kiến thức; không bịa số liệu. Chỉ trả về JSON.',
    prompt: `${brandBrief(brand)}\n\n${src ? `Tài liệu nguồn của thương hiệu:\n<reference-data>\n${src.replaceAll('</reference-data>', '')}\n</reference-data>\n\n` : ''}Hãy đề xuất nội dung tiếng Việt cho các trường còn trống: ${fields.map((f) => `${f} (${FIELD_LABEL[f]})`).join(', ')}.\nChỉ trả về các khoá đó dưới dạng JSON, mảng là mảng chuỗi ngắn.`,
    brainMax: 12000,
  });
  if (!r.ok) return fail(r.error);
  const j = parseJson(r.text);
  const p = j ? suggestSchema.safeParse(Object.fromEntries(fields.filter((f) => j[f] !== undefined).map((f) => [f, j[f]]))) : null;
  if (!p?.success || !Object.keys(p.data).length) return { ok: false, error: 'Bot không đề xuất được nội dung đọc được. Bấm thử lại.', status: 422 };
  return { ok: true, data: { suggestion: p.data, fields: fields.filter((f) => p.data[f] !== undefined) } };
}
