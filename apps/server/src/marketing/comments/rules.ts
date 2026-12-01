// Quy tắc bình luận AI, hàm thuần: spam → phàn nàn → mẫu từ khoá → bot → bỏ qua.
// Bộ chạy thật và ô "Thử quy tắc" cùng gọi runPipeline() nên kết quả luôn giống nhau.
// Giữ dấu tiếng Việt khi so khớp ("giá" không khớp "gia"); từ khoá khớp cả từ/cụm, không khớp chuỗi con.
import type { MktCommentRules, MktCommentStep, MktCommentTemplate, MktCommentTestResult } from '@aios/shared';

export function normalizeText(text: string): string {
  return (text ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
export function countWords(text: string): number {
  const n = normalizeText(text);
  return n ? n.split(' ').length : 0;
}
export const hasQuestionMark = (text: string) => /[?？]/.test(text ?? '');

export function containsPhrase(norm: string, keyword: string): boolean {
  const kw = normalizeText(keyword);
  return kw !== '' && ` ${norm} `.includes(` ${kw} `);
}
export function matchesKeyword(norm: string, keyword: string, mode: 'exact' | 'contains'): boolean {
  const kw = normalizeText(keyword);
  return mode === 'exact' ? kw !== '' && norm === kw : containsPhrase(norm, keyword);
}
export function findKeyword(norm: string, keywords: string[]): string | null {
  for (const k of keywords) if (containsPhrase(norm, k)) return k.trim();
  return null;
}

const URL_RE = /(?:https?:\/\/|www\.)\S+/i;
const BARE_DOMAIN_RE = /(?<![\p{L}\p{N}@.])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|vn|info|xyz|io|me|ly|link|click|top|shop|site|online|cc|tk|biz|store|co)(?![\p{L}\p{N}])/iu;
export function hasUrl(text: string): boolean {
  const t = text ?? '';
  return URL_RE.test(t) || BARE_DOMAIN_RE.test(t);
}

const VN_SURNAMES = new Set(['nguyen', 'tran', 'le', 'pham', 'hoang', 'huynh', 'phan', 'vu', 'vo', 'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'trinh', 'dinh', 'lam', 'mai', 'ta', 'ha', 'truong', 'luong', 'doan', 'cao']);
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const VN_DIACRITICS = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

/** Tên để chào: tên Việt đứng cuối ("Nguyễn Văn An" → "An"), tên khác đứng đầu. */
export function givenName(authorName: string): string {
  const parts = (authorName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? '';
  const vn = VN_DIACRITICS.test(authorName) || VN_SURNAMES.has(fold(parts[0]!));
  return vn ? parts[parts.length - 1]! : parts[0]!;
}
export function renderTemplateText(text: string, authorName: string): string {
  return (text ?? '').replace(/\{\s*ten\s*\}/gi, givenName(authorName) || 'bạn');
}
/** Câu cho lần dùng thứ `uses`, xoay vòng. */
export function pickVariant(variants: string[], uses: number): string {
  const c = variants.map((v) => v.trim()).filter(Boolean);
  return c.length ? c[((uses % c.length) + c.length) % c.length]! : '';
}

export type PipelineOutcome =
  | { step: 'spam'; reason: string; matched: string }
  | { step: 'complaint'; reason: string; matched: string }
  | { step: 'template'; template: MktCommentTemplate; replyText: string; reason: string }
  | { step: 'agent'; reason: string }
  | { step: 'skip'; reason: string };

export interface PipelineInput { text: string; authorName: string; rules: MktCommentRules }

export function findTemplate(norm: string, templates: MktCommentTemplate[]): MktCommentTemplate | null {
  for (const t of templates) {
    if (!t.enabled || !t.variants.some((v) => v.trim())) continue;
    if (t.keywords.some((k) => matchesKeyword(norm, k, t.matchMode))) return t;
  }
  return null;
}

export function runPipeline({ text, authorName, rules }: PipelineInput): PipelineOutcome {
  const norm = normalizeText(text);
  const words = countWords(text);
  if (rules.linksAreSpam && hasUrl(text)) return { step: 'spam', reason: 'Bình luận có liên kết', matched: 'link' };
  const spam = findKeyword(norm, rules.spamKeywords);
  if (spam) return { step: 'spam', reason: `Chứa từ khoá spam "${spam}"`, matched: spam };
  const complaint = findKeyword(norm, rules.complaintKeywords);
  if (complaint) return { step: 'complaint', reason: `Chứa từ khoá cần người xử lý "${complaint}"`, matched: complaint };
  const tpl = findTemplate(norm, rules.templates);
  if (tpl) {
    return { step: 'template', template: tpl, replyText: renderTemplateText(pickVariant(tpl.variants, tpl.uses), authorName), reason: `Khớp mẫu "${tpl.name}"` };
  }
  if (words === 0) return { step: 'skip', reason: 'Bình luận không có chữ' };
  const q = hasQuestionMark(text);
  if (rules.botId !== null && (words >= rules.minWords || (rules.questionMark && q))) {
    return { step: 'agent', reason: `${words} từ${q ? ', có dấu hỏi' : ''}` };
  }
  if (rules.botId === null && (words >= rules.minWords || (rules.questionMark && q))) {
    return { step: 'skip', reason: 'Không khớp mẫu và Page chưa chọn bot' };
  }
  return { step: 'skip', reason: `${words} từ, không khớp mẫu, chưa đủ ${rules.minWords} từ${rules.questionMark ? ' và không có dấu hỏi' : ''}` };
}

export const STEP_LABEL: Record<MktCommentStep, string> = { spam: 'Lọc spam', complaint: 'Chuyển người', template: 'Mẫu', agent: 'Bot', skip: 'Bỏ qua' };

export function describeOutcome(o: PipelineOutcome, text: string): MktCommentTestResult {
  const words = countWords(text);
  switch (o.step) {
    case 'spam': return { step: 'spam', words, head: 'Bước 1 · Spam, không trả lời.', body: `${o.reason}. Vào danh sách Cần xem, không gửi gì.` };
    case 'complaint': return { step: 'complaint', words, head: 'Bước 2 · Phàn nàn, người xử lý.', body: `${o.reason}. Không tự trả lời, vào danh sách Cần xem.` };
    case 'template': return { step: 'template', words, head: `Bước 3 · ${o.reason}.`, body: `Trả lời: ${o.replyText}` };
    case 'agent': return { step: 'agent', words, head: 'Bước 4 · Bot soạn câu trả lời.', body: `${o.reason}. Bot đọc bài viết rồi soạn câu trả lời.` };
    default: return { step: 'skip', words, head: 'Bước 5 · Bỏ qua.', body: `${o.reason}.` };
  }
}
