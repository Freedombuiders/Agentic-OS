// Brain OS là vault duy nhất. Đường dẫn tương đối tính từ gốc vault.
export const BUSINESS_BRAIN = '6 BUSINESS BRAIN (Não Công Ty)';
export const BRAIN_DRAFTS = `${BUSINESS_BRAIN}/00 Nháp`;

export const BRAIN_AREAS = {
  start: `${BUSINESS_BRAIN}/06 Vận hành/Khởi tạo AIOS`,
  business: `${BUSINESS_BRAIN}/02 Mục tiêu công ty`,
  customers: `${BUSINESS_BRAIN}/04 Bán hàng/Khách hàng`,
  products: `${BUSINESS_BRAIN}/03 Offer & Sản Phẩm`,
  brand: `${BUSINESS_BRAIN}/01 Bản sắc công khai`,
  marketing: `${BUSINESS_BRAIN}/05 Marketing & Nội dung`,
  content: `${BUSINESS_BRAIN}/05 Marketing & Nội dung/Nội dung`,
  sales: `${BUSINESS_BRAIN}/04 Bán hàng`,
  ops: `${BUSINESS_BRAIN}/06 Vận hành`,
  ai: `${BUSINESS_BRAIN}/09 Bộ Não AI`,
  templates: `${BUSINESS_BRAIN}/06 Vận hành/Mẫu AIOS`,
  archive: `${BUSINESS_BRAIN}/06 Vận hành/Lưu trữ AIOS`,
} as const;

const A = BRAIN_AREAS;

/** Đường dẫn (tương đối gốc kho) mà code AIOS dùng. */
export const BRAIN_PATHS = {
  kol: `${A.marketing}/45 KOL AI`,
  /** Sản phẩm & dịch vụ: <dir>/<slug>/index.md; `_mau/` bên trong là mẫu. */
  products: `${A.products}/31 Danh mục sản phẩm`,
  /** Hồ sơ thương hiệu, kênh, nhân vật, giọng đọc do Marketing › Thương hiệu & nhân vật quản lý. */
  brandProfile: `${A.brand}/40 Hồ sơ thương hiệu.md`,
  /** Ảnh, file tải lên cho thương hiệu/nhân vật. */
  brandAssets: `${A.brand}/44 Nhận diện hình ảnh/tai-nguyen`,
  hookTaxonomy: `${A.marketing}/57 Phân loại hook & format.md`,
  drafts: `${A.content}/64 Bản thảo`,
  videoBriefs: `${A.content}/65 Video`,
  posts: `${A.content}/67 Bài đã đăng`,
  weekly: `${A.content}/68 Tổng kết tuần`,
  /** Giọng trả lời của bot chăm sóc khách (Zalo, Messenger), chủ viết. */
  careVoice: `${A.sales}/77 Kịch bản CSKH/Giọng CSKH.md`,
  /** Công thức (skill) đi kèm app: chỉ chủ sửa, bot chỉ đọc. */
  formulas: `${A.ai}/91 Công thức`,
  skills: `${A.ai}/92 Skills`,
  memory: `${A.ai}/93 Bộ nhớ`,
  lessons: `${A.ai}/94 Bài học`,
} as const;

/** So sánh đường dẫn an toàn với tên có dấu: macOS/Obsidian có thể trả tên dạng NFD. */
export const nfc = (p: string): string => p.normalize('NFC');

/** `rel` nằm trong thư mục `dir` (hoặc chính là `dir`), không phân biệt hoa thường, không phân biệt NFC/NFD. */
export function inBrainDir(rel: string, dir: string): boolean {
  const r = nfc(rel).toLowerCase().replace(/\/+$/, '');
  const d = nfc(dir).toLowerCase().replace(/\/+$/, '');
  return r === d || r.startsWith(`${d}/`);
}
