// Nguồn @ "sản phẩm": Kho sản phẩm trong Brain (AIOS › Sản phẩm). Trả ảnh thật trong thư mục sản phẩm (đường dẫn tuyệt
// đối trên máy) để làm ảnh tham chiếu keyframe, kèm giá, link mua và nội dung bán hàng (USP, điều không được nói).
import fs from 'node:fs';
import path from 'node:path';
import { formatPrice, listProductsFull, productSection, productsDir } from '../../products/brain.js';
import type { RefProvider } from '../registry.js';

const IMG = /\.(png|jpe?g|webp)$/i;

/** Ảnh trong thư mục sản phẩm (và thư mục con một tầng), ảnh bìa đứng đầu. */
function productImages(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    let entries: fs.Dirent[] = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 1) walk(p, depth + 1);
      else if (e.isFile() && IMG.test(e.name)) out.push(p);
    }
  };
  walk(dir, 0);
  const cover = (p: string) => (/^(anh-bia|cover)\./i.test(path.basename(p)) ? 0 : 1);
  return out.sort((a, b) => cover(a) - cover(b) || a.localeCompare(b)).slice(0, 12);
}

export const productProvider: RefProvider = {
  kind: 'san-pham',
  label: 'Sản phẩm',
  aliases: ['product', 'sp', 'hang', 'mon'],
  async list(ctx) {
    return listProductsFull(ctx).products.map((p) => ({
      id: p.slug, name: p.ten,
      summary: [p.nhanLoai, p.gia != null ? formatPrice(p.gia, p.tienTe) : null, p.trangThai === 'dang-ban' ? null : p.trangThai].filter(Boolean).join(' · '),
      thumbFile: p.anh ? path.join(p.dir, path.basename(p.anh.split('?')[0]!)) : null,
      thumbUrl: p.anh, search: `${p.slug} ${p.moTaNgan ?? ''}`,
    }));
  },
  async detail(ctx, id) {
    const p = listProductsFull(ctx).products.find((x) => x.slug === id);
    if (!p) return null;
    return {
      slug: p.slug, name: p.ten, brandId: p.brandId ?? null, status: p.trangThai, type: p.nhanLoai,
      price: p.gia != null ? formatPrice(p.gia, p.tienTe) : null, audience: p.doiTuong, short: p.moTaNgan,
      shops: p.cuaHang, link: p.link, images: productImages(path.join(productsDir(ctx), p.slug)),
      detail: productSection(p).slice(0, 6000),
    };
  },
  howTo:
    'Sản phẩm trong video: images là ẢNH THẬT (đường dẫn trên máy), đưa 2–3 ảnh rõ chi tiết nhất làm ảnh tham chiếu keyframe cùng ảnh nhân vật ' +
    '(Codex Image nhận nhiều ảnh; Flow tối đa 3 ảnh: ưu tiên mặt nhân vật + sản phẩm), prompt ghi "product must match the reference photos exactly". ' +
    'Kịch bản chỉ dùng USP, giá, link trong detail/shops (không bịa tính năng, giá, đánh giá; tôn trọng mục điều không được nói). ' +
    'images rỗng thì lấy ảnh từ link sản phẩm hoặc frame video mẫu, và nhắc chủ thêm ảnh vào thư mục sản phẩm để lần sau dùng lại.',
};
