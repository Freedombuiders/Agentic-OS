// Bố cục Kho kiến thức chính (docs/KHO-CHINH.md). Mọi đường dẫn app đọc/ghi trong kho đều lấy từ đây;
// đổi tên thư mục thì sửa một chỗ này rồi chạy `npm run brain:migrate`.
// Số có nghĩa (kiểu Johnny Decimal): hàng chục là khu, hàng đơn vị là mục. `x0 …` là file tổng quan của khu.

export const BRAIN_AREAS = {
  start: '00 BẮT ĐẦU',
  business: '10 MÔ HÌNH KINH DOANH',
  customers: '20 KHÁCH HÀNG & THỊ TRƯỜNG',
  products: '30 SẢN PHẨM & OFFER',
  brand: '40 THƯƠNG HIỆU',
  marketing: '50 MARKETING',
  content: '60 NỘI DUNG',
  sales: '70 BÁN HÀNG & CHĂM SÓC KHÁCH HÀNG',
  ops: '80 VẬN HÀNH & TÀI CHÍNH',
  ai: '90 BỘ NÃO AI',
  templates: '98 MẪU',
  archive: '99 LƯU TRỮ',
} as const;

const A = BRAIN_AREAS;

/** Đường dẫn (tương đối gốc kho) mà code AIOS dùng. */
export const BRAIN_PATHS = {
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
