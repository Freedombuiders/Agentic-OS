// Phục vụ file đính kèm (ảnh, pdf, video, âm thanh) nằm trong thư mục Kho kiến thức, theo cách Obsidian giải đường dẫn.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { BrainError } from './errors.js';
import { isSkippedSegment, normalizeRel } from './text.js';

export const MAX_ASSET_BYTES = 50 * 1024 * 1024;
const INDEX_TTL_MS = 30_000;
const MISS_REFRESH_MS = 2_000;

export const ASSET_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
};

const extOf = (p: string): string => path.extname(p).slice(1).toLowerCase();
const dirOf = (p: string): string => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

interface NameIndex {
  at: number;
  byName: Map<string, string[]>;
}
const indexes = new Map<string, NameIndex>();

/** Quét một lần: tên file (chữ thường) → các đường dẫn tương đối. Bỏ đoạn bắt đầu bằng "." và node_modules, bỏ symlink. */
function buildIndex(root: string): NameIndex {
  const byName = new Map<string, string[]>();
  const visit = (dir: string, prefix: string): void => {
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (e.isSymbolicLink() || isSkippedSegment(e.name)) continue;
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) visit(path.join(dir, e.name), rel);
      else if (e.isFile() && ASSET_TYPES[extOf(e.name)]) {
        const k = e.name.toLowerCase();
        (byName.get(k) ?? byName.set(k, []).get(k)!).push(rel);
      }
    }
  };
  visit(root, '');
  const idx = { at: Date.now(), byName };
  indexes.set(root, idx);
  return idx;
}

function nameIndex(root: string, forceIfOlderThan = INDEX_TTL_MS): NameIndex {
  const have = indexes.get(root);
  return have && Date.now() - have.at < forceIfOlderThan ? have : buildIndex(root);
}

/** Đường dẫn hợp lệ cho file đính kèm: không đoạn ẩn, đuôi được phép. */
function okRel(rel: string | null): rel is string {
  return !!rel && !rel.split('/').some(isSkippedSegment) && !!ASSET_TYPES[extOf(rel)];
}

/** File có thật, là file thường (không symlink), nằm trong root thật, cỡ cho phép. */
function usable(root: string, realRoot: string, rel: string): { abs: string; size: number } | null {
  const abs = path.join(root, ...rel.split('/'));
  try {
    const st = fs.lstatSync(abs);
    if (!st.isFile() || st.isSymbolicLink()) return null;
    const real = fs.realpathSync(abs);
    if (real !== realRoot && !real.startsWith(realRoot + path.sep)) return null;
    return { abs, size: st.size };
  } catch {
    return null;
  }
}

/** Nối `target` (có thể có "..") vào thư mục `base`; null nếu thoát khỏi gốc. */
function joinWithin(base: string, target: string): string | null {
  const parts = base ? base.split('/') : [];
  for (const seg of target.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(seg);
  }
  return parts.join('/');
}

export interface AssetHit {
  abs: string;
  rel: string;
  size: number;
  contentType: string;
}

/** Tìm file đính kèm: (a) cạnh ghi chú nguồn, (b) từ gốc, (c) theo tên file ở bất kỳ đâu (ưu tiên cùng thư mục, rồi đường dẫn ngắn nhất). */
export function resolveAsset(root: string, o: { from?: string; src?: string; path?: string }): AssetHit {
  const notFound = () => new BrainError('Không tìm thấy file đính kèm.', 404);
  let realRoot: string;
  try {
    realRoot = fs.realpathSync(root);
  } catch {
    throw notFound();
  }
  const hit = (rel: string): AssetHit | null => {
    if (!okRel(rel)) return null;
    const u = usable(root, realRoot, rel);
    if (!u) return null;
    if (u.size > MAX_ASSET_BYTES) throw new BrainError('File quá lớn để xem trực tiếp.', 413);
    return { ...u, rel, contentType: ASSET_TYPES[extOf(rel)]! };
  };

  if (o.path !== undefined) {
    const rel = normalizeRel(o.path);
    if (rel === null) throw new BrainError('Đường dẫn không hợp lệ.');
    if (!okRel(rel)) throw new BrainError('Loại file này không được phép xem.', 400);
    const h = hit(rel);
    if (!h) throw notFound();
    return h;
  }

  let src = (o.src ?? '').trim();
  if (src.startsWith('<') && src.endsWith('>')) src = src.slice(1, -1);
  src = src.replace(/\|.*$/s, '');
  try {
    src = decodeURIComponent(src);
  } catch {
    /* giữ nguyên */
  }
  src = src.replace(/[#?].*$/s, '').replace(/\\/g, '/').trim();
  if (!src || src.includes('\0') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(src) || src.startsWith('//')) throw new BrainError('Thiếu hoặc sai tham số src.');
  const ext = extOf(src);
  if (!ASSET_TYPES[ext]) throw new BrainError('Loại file này không được phép xem.', 400);
  const from = normalizeRel(o.from ?? '');
  if (from === null) throw new BrainError('Đường dẫn ghi chú không hợp lệ.');
  const fromDir = dirOf(from);

  // (a) cạnh ghi chú, (b) từ gốc (src bắt đầu bằng "/" cũng tính từ gốc)
  const a = src.startsWith('/') ? null : joinWithin(fromDir, src);
  const b = joinWithin('', src);
  for (const rel of [a, b]) {
    if (rel === null) continue;
    const h = hit(rel);
    if (h) return h;
  }
  // (c) theo tên file
  if (src.includes('..')) throw notFound();
  const name = src.split('/').pop()!.toLowerCase();
  const find = (idx: NameIndex): string[] => idx.byName.get(name) ?? [];
  let cands = find(nameIndex(root));
  if (!cands.length) cands = find(nameIndex(root, MISS_REFRESH_MS));
  // nếu src có thư mục ("Visuals/x.png") thì đường dẫn phải kết thúc bằng nó
  const suffix = src.replace(/^\/+/, '').toLowerCase();
  const matched = suffix.includes('/') ? cands.filter((p) => p.toLowerCase().endsWith(`/${suffix}`) || p.toLowerCase() === suffix) : cands;
  const sorted = [...matched].sort((x, y) => Number(dirOf(y) === fromDir) - Number(dirOf(x) === fromDir) || x.length - y.length || x.localeCompare(y));
  for (const rel of sorted) {
    const h = hit(rel);
    if (h) return h;
  }
  throw notFound();
}

/** Phản hồi stream (có hỗ trợ Range cho video/âm thanh). */
export function assetResponse(h: AssetHit, rangeHeader: string | undefined): Response {
  const headers: Record<string, string> = {
    'Content-Type': h.contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, max-age=300',
    'Accept-Ranges': 'bytes',
    'Content-Disposition': 'inline',
  };
  if (h.contentType === 'image/svg+xml') headers['Content-Security-Policy'] = "sandbox; default-src 'none'; style-src 'unsafe-inline'; script-src 'none'";
  let start = 0;
  let end = h.size - 1;
  let status = 200;
  const m = rangeHeader && /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
  if (m && (m[1] || m[2]) && h.size > 0) {
    if (m[1]) {
      start = Number(m[1]);
      if (m[2]) end = Math.min(end, Number(m[2]));
    } else {
      start = Math.max(0, h.size - Number(m[2]));
    }
    if (start > end || start >= h.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${h.size}` } });
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${h.size}`;
  }
  headers['Content-Length'] = String(h.size === 0 ? 0 : end - start + 1);
  if (h.size === 0) return new Response(null, { status, headers });
  const body = Readable.toWeb(fs.createReadStream(h.abs, { start, end })) as ReadableStream;
  return new Response(body, { status, headers });
}
