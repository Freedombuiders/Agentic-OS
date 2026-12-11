// Hàm chữ dùng chung cho Kho kiến thức: câu truy vấn tìm kiếm (Postgres tsquery) an toàn, [[liên kết]], đường dẫn tương đối.
import path from 'node:path';
import { fold } from './fold.js';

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

/**
 * Câu truy vấn tsquery (Postgres) an toàn: mỗi từ bỏ dấu (brain/fold.ts, khớp cột brain_docs.fts) và chỉ giữ [a-z0-9],
 * nên chữ người dùng không phá được cú pháp. Chế độ 'and' nối bằng &, thêm :* (tìm tiền tố) cho từ cuối; 'or' nối bằng |.
 */
export function ftsQuery(text: string, mode: 'and' | 'or', max = 16): string | null {
  const pick = (ts: string[]) => [...new Set(ts.flatMap((t) => fold(t).match(/[a-z0-9]+/g) ?? []))].slice(0, max);
  let toks = pick(significantTokens(text, max));
  if (!toks.length) toks = pick(tokens(text));
  if (!toks.length) return null;
  const q = toks.map((t, i) => (mode === 'and' && i === toks.length - 1 ? `${t}:*` : t));
  return q.join(mode === 'and' ? ' & ' : ' | ');
}

/** Đoạn trích quanh chỗ khớp đầu tiên (so trên bản bỏ dấu, cắt trên bản gốc), khoảng `words` từ. */
export function snippetOf(content: string, terms: string[], words: number): string {
  const src = content.normalize('NFC');
  const folded = fold(src); // cùng độ dài UTF-16 với src: vị trí khớp dùng thẳng được trên src
  let at = -1;
  for (const t of terms) {
    const m = new RegExp(`(^|[^a-z0-9])${t}`).exec(folded);
    if (m && (at < 0 || m.index < at)) at = m.index + m[1]!.length;
  }
  const spans = [...src.matchAll(/\S+/g)].map((m) => ({ start: m.index, text: m[0] }));
  if (!spans.length) return '';
  const k = Math.max(0, at < 0 ? 0 : spans.findIndex((s, i) => s.start <= at && (spans[i + 1]?.start ?? Infinity) > at));
  const from = Math.max(0, k - Math.floor(words / 3));
  const to = Math.min(spans.length, from + words);
  return `${from > 0 ? '…' : ''}${spans.slice(from, to).map((s) => s.text).join(' ')}${to < spans.length ? '…' : ''}`;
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

/** Đuôi file không phải ghi chú (ảnh, pdf, video, âm thanh): `![[x.png]]` không thành liên kết ghi chú. */
const MEDIA_EXT_RE = /\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico|pdf|mp4|webm|mov|mp3|m4a|wav|ogg)$/i;

/** Bỏ khối code ```...``` / ~~~...~~~ và `code` trong dòng (thay bằng khoảng trắng) để không bắt liên kết trong code. */
function stripCode(text: string): string {
  return text
    .replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[`~]*[ \t]*$|(?![\s\S]))/gm, ' ')
    .replace(/(`+)[^`\n]*?\1/g, ' ');
}

/** `[nhãn](đích.md)`, `[nhãn](<đích có cách>.md#mục "tiêu đề")`; không bắt ảnh `![..](..)`. */
const MD_LINK_RE = /(?<!!)\[[^\]\n]*\]\(\s*(<[^>\n]+>|[^()\s]+(?:\([^()\s]*\)[^()\s]*)*)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;

/** Giải đích liên kết markdown tương đối theo thư mục ghi chú nguồn. null nếu ngoài (URL, #mục), không phải .md, hoặc thoát khỏi gốc. */
export function resolveMdLink(rawTarget: string, fromRel: string): string | null {
  let t = rawTarget.trim();
  if (t.startsWith('<') && t.endsWith('>')) t = t.slice(1, -1).trim();
  if (!t || t.startsWith('#') || t.startsWith('//') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(t)) return null;
  t = t.replace(/[#?].*$/s, '');
  try {
    t = decodeURIComponent(t);
  } catch {
    /* giữ nguyên nếu mã hoá hỏng */
  }
  t = t.replace(/\\/g, '/');
  if (!/\.md$/i.test(t)) return null;
  const parts: string[] = t.startsWith('/') ? [] : fromRel.split('/').slice(0, -1);
  for (const seg of t.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.length ? parts.join('/') : null;
}

/** Liên kết trong ghi chú: [[wiki]] (đích như viết) và [nhãn](đường/dẫn.md) (đã giải theo thư mục của `fromRel`, lưu dạng đường dẫn đầy đủ). */
export function extractLinks(text: string, fromRel = ''): string[] {
  const out = new Set<string>();
  const body = stripCode(text);
  for (const m of body.matchAll(WIKI_LINK_RE)) {
    if (MEDIA_EXT_RE.test(m[1]!.trim())) continue;
    const slug = linkSlug(m[1]!);
    if (slug) out.add(slug);
  }
  for (const m of body.matchAll(MD_LINK_RE)) {
    const rel = resolveMdLink(m[1]!, fromRel);
    if (rel) out.add(linkSlug(rel));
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

export const GRAPH_MAX_NODES = 15000;
