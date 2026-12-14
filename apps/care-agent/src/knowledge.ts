// Tri thức của agent trực page, đọc từ bộ dữ liệu đã cào (data/pancake-research/<shop>/, gitignore, có thông tin khách).
// - so-tay/*.md: sổ tay xử lý tình huống (A–E + quy trình). Mục lục và luật chính nằm trong lời dặn; phần chi tiết agent
//   đọc bằng công cụ khi cần, không nhét cả 220 KB vào mỗi lượt.
// - quick_replies.md: 187 mẫu trả lời nhanh của page (phím tắt → nội dung). Tìm theo từ khoá.
// - catalog_clean.json: sản phẩm + biến thể (giá, tồn, ảnh) chụp lúc cào. Giá và tồn có thể đã cũ: nói rõ với khách
//   khi không chắc, và chuyển người khi khách chốt mà biến thể hết hàng.
import fs from 'node:fs';
import path from 'node:path';

export interface Variation { id: string; sku: number | string | null; attrs: Record<string, string>; price: number; stock: number; hidden?: boolean; image?: string | null }
export interface Product { id: string; code: string | null; name: string; categories: string[]; attributes: { name: string; values: string[] }[]; image: string | null; price_min: number; price_max: number; total_stock: number; variations: Variation[] }
/** id: mã mẫu trong AIOS (chỉ có với mẫu đã đồng bộ, gửi được kèm ảnh). images: số ảnh của mẫu. */
export interface QuickReply { shortcut: string; text: string; id?: number; images?: number }

export const SECTIONS = {
  A: { file: 'A-khieu-nai-doi-tra-khach-buc.md', title: 'Khiếu nại, đổi trả, hàng lỗi, khách bực' },
  B: { file: 'B-tinh-trang-don-huy-sua-don.md', title: 'Tình trạng đơn, hàng order bao giờ về, huỷ, sửa, gộp đơn, đổi địa chỉ' },
  C: { file: 'C-order-coc-thanh-toan-ship.md', title: 'Hàng order, cọc, thanh toán CK/COD, STK, bill, phí ship, freeship' },
  D: { file: 'D-tu-van-size-suc-khoe-het-hang.md', title: 'Tư vấn size, tuổi, cân nặng, liều dùng, sức khoẻ, hết hàng và thay thế' },
  E: { file: 'E-gia-uy-tin-binh-luan-chot-don.md', title: 'Báo giá, giữ giá, uy tín, Zalo lừa đảo, khách từ bình luận, chốt đơn' },
  Q: { file: 'QUY-TRINH-HIEN-TAI.md', title: 'Quy trình chăm khách và lên đơn hiện tại của nhân viên' },
} as const;
export type SectionKey = keyof typeof SECTIONS;
/** Một mục kiến thức agent đọc bằng công cụ. key: mã ngắn (A–E, Q ở bộ mặc định; id mục khi lấy từ AIOS). */
export interface Doc { key: string; title: string; body: string }

/** Sổ tay đóng gói kèm bộ dữ liệu (bộ mặc định khi AIOS chưa có hồ sơ). */
export function fileDocs(dir: string): Doc[] {
  return (Object.keys(SECTIONS) as SectionKey[]).map((key) => ({ key, title: SECTIONS[key].title, body: readText(path.join(dir, 'so-tay', SECTIONS[key].file)) })).filter((d) => d.body);
}

/** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng: dùng để so khớp từ khoá. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
}
const words = (q: string) => fold(q).split(/[^a-z0-9]+/).filter((w) => w.length >= 2);

/** Đọc mẫu trả lời nhanh từ quick_replies.md (khối "## <phím tắt>" rồi nội dung). */
export function parseQuickReplies(md: string): QuickReply[] {
  const out: QuickReply[] = [];
  for (const block of md.split(/^## /m).slice(1)) {
    const nl = block.indexOf('\n');
    const head = (nl < 0 ? block : block.slice(0, nl)).trim();
    const text = (nl < 0 ? '' : block.slice(nl + 1)).trim();
    if (!text) continue;
    const shortcut = head.startsWith('(không phím tắt)') ? '' : head.split('·')[0]!.trim();
    out.push({ shortcut, text });
  }
  return out;
}

export class Knowledge {
  readonly products: Product[];
  readonly quickReplies: QuickReply[];
  readonly docs: Doc[];
  private readonly productIndex: string[];
  private readonly qrIndex: string[];

  constructor(readonly dir: string, data?: { products?: Product[]; quickReplies?: QuickReply[]; docs?: Doc[] }) {
    this.docs = data?.docs ?? fileDocs(dir);
    this.products = data?.products ?? readJson<Product[]>(path.join(dir, 'catalog_clean.json'), []);
    this.quickReplies = data?.quickReplies ?? parseQuickReplies(readText(path.join(dir, 'quick_replies.md')));
    this.productIndex = this.products.map((p) => fold([p.code ?? '', p.name, ...p.categories, ...p.attributes.flatMap((a) => a.values)].join(' ')));
    this.qrIndex = this.quickReplies.map((q) => fold(`${q.shortcut} ${q.text}`));
  }

  static load(dir: string): Knowledge {
    if (!fs.existsSync(dir)) throw new Error(`Không thấy thư mục dữ liệu shop: ${dir} (đặt CARE_AGENT_DATA_DIR).`);
    return new Knowledge(dir);
  }

  /** Bản sao đổi một phần dữ liệu (mẫu của page, mục kiến thức từ AIOS), giữ phần còn lại. */
  with(data: { products?: Product[]; quickReplies?: QuickReply[]; docs?: Doc[] }): Knowledge {
    return new Knowledge(this.dir, { products: this.products, quickReplies: this.quickReplies, docs: this.docs, ...data });
  }

  /** Luật chính của shop (mục 2 sổ tay) để đặt vào lời dặn. */
  coreRules(): string {
    const md = readText(path.join(this.dir, 'so-tay', '00-MUC-LUC.md'));
    const m = /## 2\. Luật chính[^\n]*\n([\s\S]*?)\n## 3\./.exec(md);
    return (m?.[1] ?? '').trim();
  }

  /** Bảng mức tự động (mục 3 sổ tay): việc nào agent tự làm, việc nào chuyển người. */
  autonomyTable(): string {
    const md = readText(path.join(this.dir, 'so-tay', '00-MUC-LUC.md'));
    const m = /## 3\. Mức tự động[^\n]*\n([\s\S]*?)\n## 4\./.exec(md);
    return (m?.[1] ?? '').trim();
  }

  /** Đọc một mục kiến thức theo mã (hoặc tên mục). Có từ khoá: chỉ trả các đoạn ### khớp nhiều nhất. */
  doc(key: string, query?: string, maxChars = 12_000): string {
    const want = fold(key);
    const d = this.docs.find((x) => fold(x.key) === want) ?? this.docs.find((x) => fold(x.title).includes(want));
    const md = d?.body ?? '';
    if (!md) return `Không có mục kiến thức "${key}". Các mục: ${this.docs.map((x) => x.key).join(', ')}.`;
    if (!query?.trim()) return md.length > maxChars ? `${md.slice(0, maxChars)}\n…(còn tiếp, hỏi kèm từ khoá để đọc đúng đoạn)` : md;
    // Có từ khoá: trả các mục (### …) khớp nhiều từ nhất.
    const ws = words(query);
    const parts = md.split(/^(?=### )/m);
    const scored = parts.map((t) => ({ t, s: ws.reduce((n, w) => n + (fold(t).includes(w) ? 1 : 0), 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
    let out = '';
    for (const x of scored) { if (out.length + x.t.length > maxChars) break; out += `${x.t.trim()}\n\n`; }
    return out.trim() || md.slice(0, Math.min(maxChars, 4000));
  }

  /** Mẫu theo đúng phím tắt (không phân biệt dấu, bỏ "/" đầu). */
  findQuickReply(shortcut: string): QuickReply | null {
    const q = fold(shortcut.replace(/^\//, '')).trim();
    return q ? this.quickReplies.find((r) => r.shortcut && fold(r.shortcut) === q) ?? null : null;
  }

  searchQuickReplies(query: string, limit = 5): QuickReply[] {
    const q = fold(query).trim();
    const exact = this.quickReplies.filter((r) => r.shortcut && fold(r.shortcut) === q);
    if (exact.length) return exact.slice(0, limit);
    const ws = words(query);
    return rank(this.quickReplies, this.qrIndex, ws).slice(0, limit);
  }

  /** Tìm sản phẩm theo tên/mã/thuộc tính, bỏ dấu. Ưu tiên còn hàng. Trả biến thể còn hàng (tối đa 12). */
  searchProducts(query: string, limit = 6): ProductHit[] {
    const ws = words(query);
    if (!ws.length) return [];
    return rank(this.products, this.productIndex, ws, (p) => (p.total_stock > 0 ? 0.5 : 0))
      .slice(0, limit)
      .map((p) => {
        const vis = p.variations.filter((v) => !v.hidden);
        const inStock = vis.filter((v) => v.stock > 0);
        return {
          code: p.code, name: p.name, categories: p.categories,
          price: p.price_min === p.price_max ? `${k(p.price_min)}` : `${k(p.price_min)}–${k(p.price_max)}`,
          totalStock: p.total_stock,
          options: p.attributes.map((a) => `${a.name}: ${a.values.join(', ')}`),
          variants: (inStock.length ? inStock : vis).slice(0, 12).map((v) => ({ variationId: v.id, attrs: v.attrs, price: k(v.price), stock: v.stock })),
          image: p.image,
        };
      });
  }
}

export interface ProductHit { code: string | null; name: string; categories: string[]; price: string; totalStock: number; options: string[]; variants: { variationId: string; attrs: Record<string, string>; price: string; stock: number }[]; image: string | null }

const k = (n: number) => (n >= 1000 && n % 1000 === 0 ? `${n / 1000}k` : `${n}đ`);

function rank<T>(items: T[], index: string[], ws: string[], bonus: (x: T) => number = () => 0): T[] {
  if (!ws.length) return [];
  const phrase = ws.join(' ');
  return items
    .map((x, i) => {
      const hay = index[i]!;
      const toks = new Set(hay.split(/[^a-z0-9]+/));
      // Từ ngắn phải khớp nguyên từ ("ao" không khớp "sao"); từ ≥ 4 chữ cho khớp một phần ("kidst" khớp "kidsten").
      const hits = ws.filter((w) => toks.has(w) || (w.length >= 4 && hay.includes(w))).length;
      return { x, s: hits === 0 ? 0 : hits / ws.length + (ws.length > 1 && hay.includes(phrase) ? 1 : 0) + bonus(x) };
    })
    .filter((r) => r.s >= 0.5)
    .sort((a, b) => b.s - a.s)
    .map((r) => r.x);
}

function readText(file: string): string {
  try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
}
function readJson<T>(file: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return fallback; }
}
