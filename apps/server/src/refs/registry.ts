// "@ tham chiếu": bảng đăng ký các nguồn (nhân vật, bối cảnh, …). Mỗi nguồn khai báo cách liệt kê mục và cách trả
// chi tiết cho bot; phần tách @, tạo mã, chống trùng và gợi ý dùng chung. Thêm loại mới = thêm một RefProvider vào
// REF_PROVIDERS (bot và lời dặn bot không phải sửa). Tài liệu: docs/REFS.md.
import { parseMentions, refHandle, type RefItem, type RefMention } from '@aios/shared';
import { thumbnail } from './thumbnails.js';
import type { ServerContext } from '../context.js';
import { castProvider } from './providers/cast.js';
import { locationProvider } from './providers/location.js';
import { productProvider } from './providers/product.js';
import { brandProvider } from './providers/brand.js';
import { channelProvider } from './providers/channel.js';

export interface RefEntry {
  id: string;
  name: string;
  summary: string;
  thumbUrl: string | null;
  /** Server only. Never include the local path in RefItem. */
  thumbFile?: string | null | (() => string | null);
  /** Chữ thêm để tìm (vai, mô tả…). */
  search?: string;
}

export interface RefProvider {
  /** Mã loại, không dấu (vd "nhan-vat"). */
  kind: string;
  label: string;
  /** Tên khác chủ có thể ghi trước "/" hoặc ":" (đã refHandle), vd "cast", "nv". */
  aliases: string[];
  list(ctx: ServerContext): Promise<RefEntry[]>;
  /** Dữ liệu đầy đủ cho bot (ảnh đã duyệt, prompt…). */
  detail(ctx: ServerContext, id: string): Promise<unknown>;
  /** Bot làm gì tiếp với loại này. */
  howTo: string;
}

export const REF_PROVIDERS: RefProvider[] = [castProvider, locationProvider, productProvider, brandProvider, channelProvider];

export const REF_RULE =
  'Mỗi @ trong tin nhắn của chủ là một thứ đã lưu trong AIOS mà chủ muốn dùng cho việc này. Thứ được @ THẮNG mặc định trong SOUL/skill của bạn ' +
  '(vd chủ @ một nhân vật thì dùng nhân vật đó, không dùng nhân vật mặc định). Làm theo howTo của từng loại. ' +
  'Còn @ trong unresolved thì hỏi lại chủ (đưa candidates), không tự đoán.';

interface Indexed { p: RefProvider; e: RefEntry; handle: string }

async function index(ctx: ServerContext, kinds?: string[]): Promise<Indexed[]> {
  const ps = kinds?.length ? REF_PROVIDERS.filter((p) => kinds.some((k) => providerMatches(p, refHandle(k)))) : REF_PROVIDERS;
  const lists = await Promise.all(ps.map(async (p) => (await p.list(ctx)).map((e) => ({ p, e, handle: refHandle(e.name) || e.id }))));
  return lists.flat();
}

const providerMatches = (p: RefProvider, kind: string) => p.kind === kind || p.aliases.includes(kind);

function toItem(x: Indexed, all: Indexed[]): RefItem {
  const clash = all.some((o) => o !== x && o.handle === x.handle && o.p.kind !== x.p.kind);
  return {
    kind: x.p.kind, kindLabel: x.p.label, id: x.e.id, name: x.e.name, handle: x.handle,
    mention: clash ? `@${x.p.kind}/${x.handle}` : `@${x.handle}`, summary: x.e.summary, thumbUrl: x.e.thumbUrl,
  };
}

/** Tìm/liệt kê mục cho ô gợi ý @ và cho bot. q rỗng = tất cả. */
export async function searchRefs(ctx: ServerContext, q = '', kinds?: string[], limit = 30, inline = false): Promise<RefItem[]> {
  const all = await index(ctx);
  const pool = kinds?.length ? all.filter((x) => kinds.some((k) => providerMatches(x.p, refHandle(k)))) : all;
  const key = refHandle(q);
  const scored = pool
    .map((x) => {
      if (!key) return { x, s: 1 };
      const hay = refHandle(`${x.e.name} ${x.e.search ?? ''}`);
      const s = x.handle === key ? 4 : x.handle.startsWith(key) ? 3 : x.handle.includes(key) ? 2 : hay.includes(key) ? 1 : 0;
      return { x, s };
    })
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.x.e.name.localeCompare(b.x.e.name));
  const hits = scored.slice(0, limit);
  const items = hits.map((r) => toItem(r.x, all));
  if (!inline) return items;

  // GenBot gives ref_search four seconds. Limit concurrent decoders and keep text suggestions on failures.
  let next = 0;
  const deadline = Date.now() + 2200;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      const item = items[i]!;
      if (!item.thumbUrl?.startsWith('/')) continue;
      item.thumbUrl = null;
      if (Date.now() >= deadline) continue;
      try {
        const source = hits[i]!.x.e.thumbFile;
        const file = typeof source === 'function' ? source() : source;
        if (file) item.thumbUrl = await thumbnail(file);
      } catch { /* A missing asset must not hide the other suggestions. */ }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return items;
}

/** Tìm mục khớp một chữ @: khớp đúng mã/tên/id trước, rồi mới tới tiền tố duy nhất. */
function match(m: RefMention, all: Indexed[]): { hit?: Indexed; candidates: Indexed[] } {
  const pool = m.kind ? all.filter((x) => providerMatches(x.p, m.kind!)) : all;
  const key = refHandle(m.key);
  const exact = pool.filter((x) => x.e.id === m.key || x.handle === key || x.e.name.toLowerCase() === m.key.toLowerCase());
  if (exact.length === 1) return { hit: exact[0], candidates: [] };
  if (exact.length > 1) return { candidates: exact };
  const pre = key ? pool.filter((x) => x.handle.startsWith(key)) : [];
  if (pre.length === 1) return { hit: pre[0], candidates: [] };
  const near = pre.length ? pre : key ? pool.filter((x) => x.handle.includes(key) || key.includes(x.handle)) : [];
  return { candidates: near.slice(0, 6) };
}

export interface ResolvedRef extends RefItem { said: string; howTo: string; data: unknown }
export interface RefResolution {
  resolved: ResolvedRef[];
  unresolved: Array<{ said: string; reason: string; candidates: RefItem[] }>;
  rule: string;
}

/** Tách mọi @ trong text (hoặc danh sách mention) rồi trả chi tiết từng thứ cho bot. */
export async function resolveRefs(ctx: ServerContext, text: string): Promise<RefResolution> {
  const mentions = parseMentions(text);
  const all = await index(ctx);
  const out: RefResolution = { resolved: [], unresolved: [], rule: REF_RULE };
  const done = new Set<string>();
  for (const m of mentions) {
    if (m.kind && !REF_PROVIDERS.some((p) => providerMatches(p, m.kind!))) {
      out.unresolved.push({ said: m.raw, reason: `Không có loại "${m.kind}". Loại có: ${REF_PROVIDERS.map((p) => `${p.kind} (${p.label})`).join(', ')}.`, candidates: [] });
      continue;
    }
    const { hit, candidates } = match(m, all);
    if (!hit) {
      out.unresolved.push({
        said: m.raw,
        reason: candidates.length > 1 ? 'Trùng nhiều mục, hỏi chủ chọn.' : candidates.length ? 'Không khớp đúng, có thể là mục này.' : 'Không thấy trong AIOS.',
        candidates: candidates.map((c) => toItem(c, all)),
      });
      continue;
    }
    const k = `${hit.p.kind}:${hit.e.id}`;
    if (done.has(k)) continue;
    done.add(k);
    out.resolved.push({ ...toItem(hit, all), said: m.raw, howTo: hit.p.howTo, data: await hit.p.detail(ctx, hit.e.id) });
  }
  return out;
}

export const refKinds = () => REF_PROVIDERS.map((p) => ({ kind: p.kind, label: p.label, aliases: p.aliases }));
