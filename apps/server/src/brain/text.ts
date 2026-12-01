// Hàm chữ dùng chung cho Kho kiến thức: câu truy vấn FTS an toàn, [[liên kết]], đường dẫn tương đối.
import path from 'node:path';

const STOP = new Set(['và', 'của', 'cho', 'các', 'những', 'một', 'là', 'có', 'được', 'trong', 'với', 'the', 'and', 'for', 'that', 'this', 'with']);

export function tokens(text: string): string[] {
  return text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Từ đáng tìm, không trùng. */
export function significantTokens(text: string, max = 16): string[] {
  const seen = new Set<string>();
  for (const t of tokens(text)) {
    if (t.length < 3 || STOP.has(t)) continue;
    seen.add(t);
    if (seen.size >= max) break;
  }
  return [...seen];
}

/** FTS5 bỏ dấu nhưng không bỏ "đ": "dai ly" sẽ trượt "đại lý". Mở mỗi d/đ thành cả hai cách viết (tối đa 3 chữ). */
function dVariants(t: string): string[] {
  const idx = [...t].flatMap((c, i) => (c === 'd' || c === 'đ' ? [i] : []));
  if (!idx.length || idx.length > 3) return [t];
  const out: string[] = [];
  for (let mask = 0; mask < 1 << idx.length; mask++) {
    const chars = [...t];
    idx.forEach((pos, bit) => (chars[pos] = mask & (1 << bit) ? 'đ' : 'd'));
    out.push(chars.join(''));
  }
  return out;
}

/** Truy vấn FTS5 an toàn: mỗi từ đặt trong ngoặc kép (chữ người dùng không phá được cú pháp); chế độ 'and' thêm * cho từ cuối. */
export function ftsQuery(text: string, mode: 'and' | 'or', max = 16): string | null {
  const toks = significantTokens(text, max);
  if (!toks.length) {
    const any = tokens(text).slice(0, max);
    if (!any.length) return null;
    toks.push(...any);
  }
  const q = toks.map((t, i) => {
    const star = mode === 'and' && i === toks.length - 1 ? '*' : '';
    const terms = dVariants(t).map((v) => `"${v}"${star}`);
    return terms.length > 1 ? `(${terms.join(' OR ')})` : terms[0]!;
  });
  return q.join(mode === 'and' ? ' AND ' : ' OR ');
}

export function clip(text: string, max: number): string {
  if (max <= 0) return '';
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

/** Đường dẫn tương đối chuẩn (dấu /). null nếu tuyệt đối, có "..", hoặc có ký tự NUL. '' = gốc. */
export function normalizeRel(p: string): string | null {
  const s = p.replace(/\\/g, '/').replace(/^\.\//, '');
  if (s.startsWith('/') || /^[A-Za-z]:/.test(s) || s.includes('\0')) return null;
  const parts = s.split('/').filter((x) => x !== '' && x !== '.');
  if (parts.includes('..')) return null;
  return parts.join('/');
}

/** Đoạn nào trong đường dẫn bị bỏ qua khi lập chỉ mục: bắt đầu bằng "." (.git, .obsidian, .trash…) hoặc node_modules. */
export const isSkippedSegment = (seg: string): boolean => seg.startsWith('.') || seg === 'node_modules';
export const hasSkippedSegment = (rel: string): boolean => rel.split('/').some(isSkippedSegment);

export const MAX_FILE_BYTES = 1024 * 1024;

/** `[[đích]]`, `[[đích|nhãn]]`, `[[đích#mục]]`, `![[nhúng]]` → đích. */
const WIKI_LINK_RE = /\[\[([^[\]|#\r\n]+)(?:#[^[\]|\r\n]*)?(?:\|[^[\]\r\n]*)?\]\]/g;

/** Đích liên kết như lưu trong brain_links: cắt khoảng trắng, chữ thường, dấu /, bỏ đuôi ".md". */
export function linkSlug(target: string): string {
  return target.trim().replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\.md$/i, '').toLowerCase();
}

export function extractLinks(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(WIKI_LINK_RE)) {
    const slug = linkSlug(m[1]!);
    if (slug) out.add(slug);
  }
  return [...out];
}

export function titleOf(content: string, relPath: string): string {
  const m = content.match(/^#\s+(.+?)\s*$/m);
  if (m?.[1]) return m[1].replace(/\s+#+\s*$/, '').trim();
  return path.basename(relPath, path.extname(relPath));
}

const FRONTMATTER_RE = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const LOAI_RE = /^loai:[ \t]*["']?([^"'\r\n#]*?)["']?[ \t]*(?:#.*)?$/m;

/** `loai` trong frontmatter, không cần parse YAML (đồ thị đọc cả thư mục). */
export function loaiOf(content: string): string | null {
  const fm = FRONTMATTER_RE.exec(content);
  const v = fm ? LOAI_RE.exec(fm[1]!)?.[1]?.trim() : undefined;
  return v || null;
}

/** Giải đích liên kết thành đường dẫn ghi chú như Obsidian: khớp đúng trước, rồi theo đuôi đường dẫn, ưu tiên cùng thư mục. */
export function linkResolver(paths: string[]): (slug: string, from: string) => string | undefined {
  const exact = new Map<string, string>();
  const byBase = new Map<string, string[]>();
  for (const p of paths) {
    const key = linkSlug(p);
    if (!exact.has(key)) exact.set(key, p);
    const base = key.split('/').pop()!;
    (byBase.get(base) ?? byBase.set(base, []).get(base)!).push(p);
  }
  const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  return (slug, from) => {
    const hit = exact.get(slug);
    if (hit) return hit;
    const cands = (byBase.get(slug.split('/').pop()!) ?? []).filter((p) => linkSlug(p).endsWith(`/${slug}`));
    if (!cands.length) return undefined;
    const here = dirOf(from);
    return cands.find((p) => dirOf(p) === here) ?? [...cands].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  };
}

export const GRAPH_MAX_NODES = 5000;
