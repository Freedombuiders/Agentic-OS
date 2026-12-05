// Second brain: sản phẩm & dịch vụ nằm trong thư mục markdown (tương thích Obsidian), không nằm trong SQLite.
// <brain>/<BRAIN_PATHS.products>/<slug>/index.md (frontmatter YAML + nội dung bán hàng), các file .md khác là tài liệu thêm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import {
  PRODUCT_BOT_STATUSES,
  PRODUCT_CURRENCIES,
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LABEL,
  PRODUCT_TYPE_LABEL,
  type Product,
  type ProductDoc,
  type ProductKnowledgeResponse,
  type ProductListResponse,
  type ProductCurrency,
  type ProductPackage,
  type ProductShop,
  type ProductStatus,
  type ProductTemplate,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BRAIN_PATHS } from '@aios/shared';

/** Lỗi có mã HTTP, route chuyển thẳng thành { error }. */
export class ProductError extends Error {
  constructor(
    message: string,
    public status: 400 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
const SEED_DIR = path.join(import.meta.dirname, 'seed');

/** Thư mục brain: AIOS_BRAIN_DIR (hỗ trợ ~) hoặc <dataDir>/brain. */
export function brainDir(ctx: ServerContext): string {
  const env = process.env.AIOS_BRAIN_DIR?.trim();
  if (env) {
    const expanded = env === '~' ? os.homedir() : env.startsWith('~/') ? path.join(os.homedir(), env.slice(2)) : env;
    return path.resolve(expanded);
  }
  return path.join(ctx.dataDir, 'brain');
}

export function productsDir(ctx: ServerContext): string {
  return path.join(brainDir(ctx), ...BRAIN_PATHS.products.split('/'));
}

/** Lần đầu: chưa có thư mục sản phẩm (BRAIN_PATHS.products) thì chép mẫu + ví dụ trong seed/san-pham vào đó, không ghi đè file nào. */
export function ensureSeeded(ctx: ServerContext, seedDir: string = SEED_DIR): void {
  const dir = productsDir(ctx);
  if (fs.existsSync(dir)) return;
  const src = path.join(seedDir, 'san-pham');
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dir, { recursive: true });
  copyTree(src, dir);
}

/** Chép đệ quy, không ghi đè. Không dùng fs.cpSync: trên Windows nó chép ra rỗng (không báo lỗi) khi đích có ký tự có dấu như "SẢN PHẨM". */
function copyTree(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, e.name);
    const to = path.join(dest, e.name);
    if (e.isDirectory()) copyTree(from, to);
    else if (e.isFile() && !fs.existsSync(to)) fs.copyFileSync(from, to);
  }
}

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug);
}

/** Đường dẫn thư mục sản phẩm đã kiểm tra slug và nằm trong productsDir. */
export function productPath(ctx: ServerContext, slug: string): string {
  if (!isValidSlug(slug)) throw new ProductError('Không tìm thấy sản phẩm.', 404);
  const root = path.resolve(productsDir(ctx));
  const p = path.resolve(root, slug);
  if (!p.startsWith(root + path.sep)) throw new ProductError('Không tìm thấy sản phẩm.', 404);
  return p;
}

/** Tách frontmatter YAML ở đầu file. Ném lỗi nếu YAML hỏng. */
export function parseFrontmatter(raw: string): { data: Record<string, unknown>; body: string; hasFrontmatter: boolean } {
  const text = raw.replace(/^﻿/, '');
  const m = /^---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?^---[ \t]*(?:\r?\n|$)/m.exec(text);
  if (!m || m.index !== 0) return { data: {}, body: text, hasFrontmatter: false };
  let parsed: unknown;
  try {
    parsed = YAML.parse(m[1] ?? '');
  } catch (e) {
    throw new ProductError(shortYamlError(e), 400);
  }
  if (parsed == null) parsed = {};
  if (typeof parsed !== 'object' || Array.isArray(parsed)) throw new ProductError('Frontmatter phải là danh sách khoá: giá trị.', 400);
  return { data: parsed as Record<string, unknown>, body: text.slice(m[0].length).replace(/^\r?\n/, ''), hasFrontmatter: true };
}

function shortYamlError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return `YAML lỗi: ${msg.split('\n')[0]!.slice(0, 160)}`;
}

/** "4.990.000", "4,990,000đ", 4990000 → 4990000; rỗng/không có số → null. */
export function parsePrice(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const digits = v.replace(/\D/g, '');
  return digits ? Number(digits) : null;
}

export function formatVnd(n: number): string {
  return `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

/** Giá theo tiền tệ của sản phẩm: VND "4.990.000đ", còn lại "24.99 USD". */
export function formatPrice(n: number, currency: ProductCurrency = 'VND'): string {
  if (currency === 'VND') return formatVnd(n);
  return `${Number.isInteger(n) ? n : n.toFixed(2)} ${currency}`;
}

/** Giá có thể lẻ (24.99) khi không phải VND: chỉ bỏ ký hiệu, giữ dấu chấm thập phân. */
function parsePriceIn(v: unknown, currency: ProductCurrency): number | null {
  if (currency === 'VND') return parsePrice(v);
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const n = Number(v.replace(/[^\d.]/g, ''));
  return v.replace(/[^\d]/g, '') && Number.isFinite(n) ? n : null;
}

/** `cua_hang: { amazon: url, shopify: url }` hoặc danh sách [{ ten, url }]. Chỉ giữ link http(s). */
function toShops(v: unknown, warnings: string[]): ProductShop[] {
  if (v == null) return [];
  const pairs: Array<[string, unknown]> = Array.isArray(v)
    ? v.map((x) => (x && typeof x === 'object' ? [String((x as Record<string, unknown>).ten ?? ''), (x as Record<string, unknown>).url] : ['', null]))
    : typeof v === 'object' ? Object.entries(v as Record<string, unknown>) : [];
  if (!pairs.length && typeof v !== 'object') { warnings.push('`cua_hang` phải là danh sách nơi bán: link, đã bỏ qua.'); return []; }
  const out: ProductShop[] = [];
  for (const [ten, url] of pairs) {
    const u = str(url);
    if (!ten.trim() || !u) continue;
    if (!/^https?:\/\//i.test(u)) { warnings.push(`Link cửa hàng "${ten}" phải bắt đầu bằng http(s)://, đã bỏ qua.`); continue; }
    out.push({ ten: ten.trim(), url: u });
  }
  return out;
}

function str(v: unknown): string | null {
  if (v == null) return null;
  const s = (Array.isArray(v) ? v.map(String).join(', ') : String(v)).trim();
  return s || null;
}

function toTags(v: unknown): string[] {
  const list = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.split(',') : [];
  return list.map((t) => t.trim()).filter(Boolean);
}

function typeLabel(loai: string, nhan: unknown): string {
  return str(nhan) ?? PRODUCT_TYPE_LABEL[loai] ?? loai;
}

export const COVER_FILE_RE = /^[\w.-]{1,100}\.(png|jpe?g|webp)$/i;
const COVER_AUTO = ['anh-bia.png', 'anh-bia.jpg', 'anh-bia.jpeg', 'anh-bia.webp', 'cover.png', 'cover.jpg', 'cover.jpeg', 'cover.webp'];

function coverExists(dir: string, file: string): boolean {
  if (!COVER_FILE_RE.test(file)) return false;
  try {
    return fs.statSync(path.join(dir, file)).isFile();
  } catch {
    return false;
  }
}

/** Ảnh bìa: frontmatter `anh` nếu hợp lệ và có file, không thì tự tìm anh-bia.* / cover.*. Trả URL kèm ?v=mtime. */
function resolveCover(slug: string, dir: string, raw: unknown, warnings: string[]): string | null {
  let file: string | null = null;
  const want = str(raw);
  if (want) {
    if (coverExists(dir, want)) file = want;
    else warnings.push(`\`anh\` "${want.slice(0, 60)}" không hợp lệ hoặc không có file, đang tự tìm ảnh bìa.`);
  }
  if (!file) file = COVER_AUTO.find((f) => coverExists(dir, f)) ?? null;
  if (!file) return null;
  const v = Math.round(fs.statSync(path.join(dir, file)).mtimeMs);
  return `/api/products/${slug}/anh/${file}?v=${v}`;
}

/** Biến frontmatter + nội dung thành Product (chưa có docs). */
export function buildProduct(slug: string, dir: string, raw: string, data: Record<string, unknown>, body: string): Product {
  const warnings: string[] = [];
  let ten = str(data.ten);
  if (!ten) {
    ten = slug;
    warnings.push('Thiếu `ten`, đang dùng tên thư mục.');
  }
  let loai = str(data.loai);
  if (!loai) {
    loai = 'khac';
    warnings.push('Thiếu `loai`, đang dùng "khac".');
  }
  let trangThai: ProductStatus = 'tam-dung';
  const st = str(data.trang_thai);
  if (st && (PRODUCT_STATUSES as readonly string[]).includes(st)) trangThai = st as ProductStatus;
  else warnings.push(`\`trang_thai\` ${st ? `"${st}" không hợp lệ` : 'đang trống'}, tạm coi là "tam-dung".`);

  let tienTe: ProductCurrency = 'VND';
  const tt = str(data.tien_te)?.toUpperCase();
  if (tt && (PRODUCT_CURRENCIES as readonly string[]).includes(tt)) tienTe = tt as ProductCurrency;
  else if (tt) warnings.push(`\`tien_te\` "${tt}" không hỗ trợ, đang dùng VND.`);
  const brandRaw = str(data.brand);
  const brandId = brandRaw && /^[a-z0-9][a-z0-9-]{0,63}$/.test(brandRaw) ? brandRaw : null;
  if (brandRaw && !brandId) warnings.push(`\`brand\` "${brandRaw.slice(0, 40)}" không phải mã brand hợp lệ (chữ thường, số, "-").`);

  const thongTin: Record<string, string> = {};
  if (data.thong_tin != null) {
    if (typeof data.thong_tin === 'object' && !Array.isArray(data.thong_tin)) {
      for (const [k, v] of Object.entries(data.thong_tin as Record<string, unknown>)) {
        const s = str(v);
        if (s != null) thongTin[k] = s;
      }
    } else warnings.push('`thong_tin` phải là danh sách nhãn: giá trị, đã bỏ qua.');
  }

  const goi: ProductPackage[] = [];
  if (Array.isArray(data.goi)) {
    for (const g of data.goi) {
      if (!g || typeof g !== 'object') continue;
      const o = g as Record<string, unknown>;
      const t = str(o.ten);
      if (!t) continue;
      goi.push({ ten: t, gia: parsePriceIn(o.gia, tienTe), moTa: str(o.mo_ta) });
    }
  }

  const thuTuRaw = typeof data.thu_tu === 'number' ? data.thu_tu : typeof data.thu_tu === 'string' && data.thu_tu.trim() ? Number(data.thu_tu) : null;

  return {
    slug,
    ten,
    loai,
    nhanLoai: typeLabel(loai, data.nhan_loai),
    trangThai,
    gia: parsePriceIn(data.gia, tienTe),
    giaGoc: parsePriceIn(data.gia_goc, tienTe),
    donVi: str(data.don_vi),
    moTaNgan: str(data.mo_ta_ngan),
    doiTuong: str(data.doi_tuong),
    link: str(data.link),
    brandId,
    tienTe,
    cuaHang: toShops(data.cua_hang, warnings),
    tags: toTags(data.tags),
    thuTu: thuTuRaw != null && Number.isFinite(thuTuRaw) ? thuTuRaw : null,
    docCount: 0,
    anh: resolveCover(slug, dir, data.anh, warnings),
    updatedAt: new Date(0).toISOString(),
    warnings,
    thongTin,
    goi,
    body,
    docs: [],
    raw,
    dir,
  };
}

function docTitle(file: string, content: string): string {
  const m = /^#[ \t]+(.+?)[ \t]*$/m.exec(content);
  return m ? m[1]! : file.replace(/\.md$/i, '');
}

function readDocs(dir: string): { docs: ProductDoc[]; mtime: number } {
  let mtime = 0;
  const docs: ProductDoc[] = [];
  const files = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.md') && d.name !== 'index.md' && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));
  for (const file of files) {
    const p = path.join(dir, file);
    const content = fs.readFileSync(p, 'utf8');
    mtime = Math.max(mtime, fs.statSync(p).mtimeMs);
    docs.push({ file, title: docTitle(file, content), content });
  }
  return { docs, mtime };
}

/** Đọc một sản phẩm. null nếu không có; ném ProductError nếu YAML hỏng. */
export function readProduct(ctx: ServerContext, slug: string): Product | null {
  const dir = productPath(ctx, slug);
  const indexPath = path.join(dir, 'index.md');
  if (!fs.existsSync(indexPath)) return null;
  const raw = fs.readFileSync(indexPath, 'utf8');
  const { data, body } = parseFrontmatter(raw);
  const p = buildProduct(slug, dir, raw, data, body);
  const { docs, mtime } = readDocs(dir);
  p.docs = docs;
  p.docCount = docs.length;
  p.updatedAt = new Date(Math.max(mtime, fs.statSync(indexPath).mtimeMs)).toISOString();
  return p;
}

function sortProducts<T extends { thuTu: number | null; ten: string }>(list: T[]): T[] {
  return list.sort((a, b) => {
    if (a.thuTu !== b.thuTu) {
      if (a.thuTu == null) return 1;
      if (b.thuTu == null) return -1;
      return a.thuTu - b.thuTu;
    }
    return a.ten.localeCompare(b.ten, 'vi');
  });
}

export function listTemplates(ctx: ServerContext): ProductTemplate[] {
  const dir = path.join(productsDir(ctx), '_mau');
  if (!fs.existsSync(dir)) return [];
  const out: ProductTemplate[] = [];
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.toLowerCase().endsWith('.md') || f.startsWith('.')) continue;
    const loai = f.replace(/\.md$/i, '');
    let nhan: unknown;
    try {
      nhan = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8')).data.nhan_loai;
    } catch {
      /* mẫu hỏng vẫn liệt kê */
    }
    out.push({ loai, nhanLoai: typeLabel(loai, nhan), file: f });
  }
  return out;
}

/** Danh sách đầy đủ (kèm lỗi từng thư mục). Product đầy đủ được hạ về summary ở route nếu cần. */
export function listProductsFull(ctx: ServerContext): { products: Product[]; errors: { slug: string; error: string }[] } {
  ensureSeeded(ctx);
  const root = productsDir(ctx);
  const products: Product[] = [];
  const errors: { slug: string; error: string }[] = [];
  if (!fs.existsSync(root)) return { products, errors };
  for (const d of fs.readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('_') || d.name.startsWith('.')) continue;
    if (!isValidSlug(d.name)) continue;
    try {
      const p = readProduct(ctx, d.name);
      if (p) products.push(p);
    } catch (e) {
      errors.push({ slug: d.name, error: e instanceof Error ? e.message : 'Không đọc được index.md.' });
    }
  }
  return { products: sortProducts(products), errors };
}

export function listProducts(ctx: ServerContext): ProductListResponse {
  ensureSeeded(ctx);
  ensureTemplates(ctx);
  const { products, errors } = listProductsFull(ctx);
  const summaries = products.map((p) => {
    const { thongTin: _t, goi: _g, body: _b, docs: _d, raw: _r, dir: _dir, ...s } = p;
    return s;
  });
  return { dir: productsDir(ctx), products: summaries, templates: listTemplates(ctx), errors };
}

export function slugify(ten: string): string {
  return ten
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

function writeAtomic(file: string, content: string): void {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}

export function createProduct(ctx: ServerContext, input: { ten: string; loai: string }, seedDir?: string): Product {
  ensureSeeded(ctx, seedDir);
  const root = productsDir(ctx);
  const loai = input.loai.trim();
  if (!/^[a-z0-9-]{1,40}$/.test(loai)) throw new ProductError('Không có mẫu cho loại này.', 400);
  const tpl = path.join(root, '_mau', `${loai}.md`);
  if (!fs.existsSync(tpl)) throw new ProductError('Không có mẫu cho loại này.', 400);

  const base = slugify(input.ten) || 'san-pham';
  let slug = base;
  for (let i = 2; fs.existsSync(path.join(root, slug)); i++) slug = `${base}-${i}`;

  const rawTpl = fs.readFileSync(tpl, 'utf8').replace(/^﻿/, '');
  const m = /^---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?^---[ \t]*(?:\r?\n|$)/m.exec(rawTpl);
  let content: string;
  if (m && m.index === 0) {
    const doc = YAML.parseDocument(m[1] ?? '');
    doc.set('ten', input.ten.trim());
    content = `---\n${doc.toString().trimEnd()}\n---\n${rawTpl.slice(m[0].length)}`;
  } else {
    content = `---\nten: ${JSON.stringify(input.ten.trim())}\nloai: ${loai}\n---\n${rawTpl}`;
  }
  const dir = productPath(ctx, slug);
  fs.mkdirSync(dir, { recursive: true });
  writeAtomic(path.join(dir, 'index.md'), content);
  const p = readProduct(ctx, slug);
  if (!p) throw new ProductError('Không tạo được sản phẩm.', 400);
  return p;
}

export function saveProductRaw(ctx: ServerContext, slug: string, raw: string): Product {
  const dir = productPath(ctx, slug);
  const indexPath = path.join(dir, 'index.md');
  if (!fs.existsSync(indexPath)) throw new ProductError('Không tìm thấy sản phẩm.', 404);
  const { hasFrontmatter } = parseFrontmatter(raw); // ném 400 nếu YAML hỏng
  if (!hasFrontmatter) throw new ProductError('Thiếu khối frontmatter (--- … ---) ở đầu file.', 400);
  writeAtomic(indexPath, raw);
  const p = readProduct(ctx, slug);
  if (!p) throw new ProductError('Không tìm thấy sản phẩm.', 404);
  return p;
}

/** Đổi một khoá frontmatter của index.md, giữ nguyên chú thích và phần còn lại. value null = xoá khoá. */
export function setProductKey(ctx: ServerContext, slug: string, key: 'brand', value: string | null): Product {
  const dir = productPath(ctx, slug);
  const indexPath = path.join(dir, 'index.md');
  if (!fs.existsSync(indexPath)) throw new ProductError('Không tìm thấy sản phẩm.', 404);
  const raw = fs.readFileSync(indexPath, 'utf8').replace(/^\uFEFF/, '');
  const m = /^---[ \t]*\r?\n([\s\S]*?)(?:\r?\n)?^---[ \t]*(?:\r?\n|$)/m.exec(raw);
  if (!m || m.index !== 0) throw new ProductError('Thiếu khối frontmatter (--- … ---) ở đầu file.', 400);
  const doc = YAML.parseDocument(m[1] ?? '');
  if (doc.errors.length) throw new ProductError(shortYamlError(doc.errors[0]), 400);
  if (value === null) doc.delete(key); else doc.set(key, value);
  writeAtomic(indexPath, `---\n${doc.toString().trimEnd()}\n---\n${raw.slice(m[0].length)}`);
  const p = readProduct(ctx, slug);
  if (!p) throw new ProductError('Không tìm thấy sản phẩm.', 404);
  return p;
}

/** Mẫu mới thêm sau lần chép đầu (vd hang-hoa): chép vào _mau nếu chưa có, không ghi đè. */
const LATER_TEMPLATES = ['hang-hoa.md'];
export function ensureTemplates(ctx: ServerContext, seedDir: string = SEED_DIR): void {
  const dest = path.join(productsDir(ctx), '_mau');
  if (!fs.existsSync(dest)) return;
  for (const f of LATER_TEMPLATES) {
    const from = path.join(seedDir, 'san-pham', '_mau', f);
    const to = path.join(dest, f);
    if (fs.existsSync(from) && !fs.existsSync(to)) fs.copyFileSync(from, to);
  }
}

function stripFirstH1(content: string): string {
  return content.replace(/^\s*#[ \t]+.*\r?\n?/, '').trim();
}

/** Một mục markdown cho bot cho một sản phẩm. */
export function productSection(p: Product): string {
  const lines: string[] = [`## ${p.ten} (${p.nhanLoai}, ${PRODUCT_STATUS_LABEL[p.trangThai]})`];
  if (p.gia != null) lines.push(`- Giá: ${formatPrice(p.gia, p.tienTe)}`);
  if (p.giaGoc != null) lines.push(`- Giá gốc: ${formatPrice(p.giaGoc, p.tienTe)}`);
  if (p.donVi) lines.push(`- Đơn vị: ${p.donVi}`);
  if (p.doiTuong) lines.push(`- Đối tượng: ${p.doiTuong}`);
  if (p.link) lines.push(`- Link: ${p.link}`);
  for (const sh of p.cuaHang) lines.push(`- Mua trên ${sh.ten}: ${sh.url}`);
  for (const [k, v] of Object.entries(p.thongTin)) lines.push(`- ${k}: ${v}`);
  if (p.goi.length) {
    lines.push('- Gói:');
    for (const g of p.goi) lines.push(`  - ${g.ten}${g.gia != null ? `: ${formatPrice(g.gia, p.tienTe)}` : ''}${g.moTa ? ` — ${g.moTa}` : ''}`);
  }
  const body = p.body.trim();
  if (body) lines.push('', body);
  for (const d of p.docs) {
    const c = stripFirstH1(d.content);
    if (c) lines.push('', `### ${d.title}`, c);
  }
  return lines.join('\n');
}

export function buildKnowledge(ctx: ServerContext, maxChars = 15000, brandId?: string): ProductKnowledgeResponse {
  const { products } = listProductsFull(ctx);
  const sections = products.filter((p) => (PRODUCT_BOT_STATUSES as readonly string[]).includes(p.trangThai) && (!brandId || p.brandId === brandId)).map(productSection);
  if (!sections.length) return { text: '', count: 0, chars: 0, truncated: false };
  const sep = '\n\n';
  let text = sections.join(sep);
  let truncated = false;
  let count = sections.length;
  if (text.length > maxChars) {
    truncated = true;
    // Cắt ở ranh giới mục nếu được; mục đầu quá dài thì cắt cứng.
    const kept: string[] = [];
    let len = 0;
    for (const s of sections) {
      const add = (kept.length ? sep.length : 0) + s.length;
      if (len + add > maxChars) break;
      kept.push(s);
      len += add;
    }
    if (kept.length) text = kept.join(sep);
    else text = sections[0]!.slice(0, maxChars);
    count = Math.max(kept.length, 1);
  }
  return { text, count, chars: text.length, truncated };
}
