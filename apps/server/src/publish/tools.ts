// Công cụ MCP "aios" cho cổng brand: bot xác định brand trước, lấy kênh + tài sản của brand, đăng qua AIOS.
// Bot KHÔNG đăng thẳng bằng Rocket/Composio: các công cụ đăng đó bị ẩn ở hub kết nối (shared/publish.ts).
import { z } from 'zod';
import { BRAND_ASSET_KINDS, brandPublishSchema, PUBLISH_ROUTE_LABELS } from '@aios/shared';
import type { Tool } from '../mcp/tools.js';
import { safeCatalog } from '../channels/profiles.js';
import { brandAssets } from './assets.js';
import { listProductsFull, productSection, formatPrice } from '../products/brain.js';
import { getNiche } from '../niches/service.js';
import { brandPublish, brandTargets, listRequests, needBrand, PublishError, refreshRequest } from './service.js';
import { seqMap } from "../lib/seq.js";

const guard = async <T>(f: () => T | Promise<T>): Promise<T | { ok: false; error: string }> => {
  try { return await f(); } catch (e) {
    if (e instanceof PublishError) return { ok: false, error: e.message };
    throw e;
  }
};

export const PUBLISH_TOOLS: Tool[] = [
  {
    name: 'brands_list',
    description: 'BƯỚC 1 của mọi việc nội dung/đăng bài: danh sách thương hiệu (brandId, tên, trạng thái, số kênh, số sản phẩm, số tài sản, ngách nghiên cứu). Mọi video/bài viết phải làm CHO MỘT brand cụ thể; chưa rõ brand nào thì hỏi chủ, không tự đoán.',
    schema: z.object({}),
    run: (async (ctx) => {
      const { catalog } = await safeCatalog(ctx);
      let products: Array<{ brandId: string | null }> = [];
      try { products = listProductsFull(ctx).products; } catch { /* kho sản phẩm lỗi: vẫn liệt kê brand */ }
      return {
        ok: true,
        brands: await seqMap(catalog.brands, async (b) => ({
                          brandId: b.id, name: b.name, status: b.status, kind: b.kind, channels: b.channelIds.length,
                          kolIds: b.kolIds, mainKolId: b.defaultKolId,
                          products: products.filter((p) => p.brandId === b.id).length,
                          niches: await seqMap(b.nicheIds, async (id) => ({ id, name: (await getNiche(ctx, id))?.name ?? id })),
                          photos: b.library?.photos.length ?? 0, broll: b.library?.broll.length ?? 0, assetFolders: b.library?.folders.length ?? 0,
                          defaultPersonaId: b.defaultPersonaId,
                        })),
        next: 'Chọn brand → dream_outliers {brandId} (nghiên cứu ngách) → brand_products {brandId} (sản phẩm cần bán) → brand_targets {brandId} (kênh đăng) → brand_assets {brandId} (ảnh, B-roll) → làm nội dung → brand_publish.',
      };
    }) as Tool['run'],
  },
  {
    name: 'brand_products',
    description: 'Sản phẩm của MỘT brand (Kho sản phẩm trong Brain, khoá `brand`): tên, giá theo tiền tệ, đối tượng, link mua trên từng cửa hàng (Amazon, Shopify, TikTok Shop…) và nội dung bán hàng (USP, bằng chứng, góc quay gợi ý, điều không được nói). Gọi trước khi viết kịch bản/caption bán hàng. Chỉ dùng thông tin ở đây, không bịa giá, tính năng hay đánh giá. Link mua phải khớp thị trường của kênh (brand_targets trả market).',
    schema: z.object({ brandId: z.string().min(1).max(100), slug: z.string().max(100).optional().describe('Một sản phẩm cụ thể'), all: z.boolean().default(false).describe('true: lấy cả sản phẩm tạm dừng/ngừng bán') }),
    run: (async (ctx, a: { brandId: string; slug?: string; all: boolean }) => await guard(async () => {
          await needBrand(ctx, a.brandId);
          const { products } = listProductsFull(ctx);
          const mine = products.filter((p) => p.brandId === a.brandId && (!a.slug || p.slug === a.slug) && (a.all || p.trangThai === 'dang-ban' || p.trangThai === 'sap-mo'));
          return {
            ok: true,
            products: mine.map((p) => ({
              slug: p.slug, name: p.ten, status: p.trangThai, type: p.nhanLoai, currency: p.tienTe,
              price: p.gia != null ? formatPrice(p.gia, p.tienTe) : null, audience: p.doiTuong, short: p.moTaNgan,
              shops: p.cuaHang, link: p.link, cover: p.anh, detail: productSection(p).slice(0, 6000),
            })),
            ...(mine.length ? {} : { note: 'Brand chưa có sản phẩm đang bán. Chủ gắn sản phẩm cho brand ở AIOS › Sản phẩm (chọn brand trên thẻ sản phẩm), hoặc ghi `brand: <brandId>` trong frontmatter.' }),
          };
        })) as Tool['run'],
  },
  {
    name: 'brand_targets',
    description: 'Kênh mạng xã hội của MỘT brand (Facebook, Instagram, YouTube, YouTube Shorts…), thị trường (market: VN, US…) và ngôn ngữ (language) của từng kênh, và đường đăng AIOS dùng (Rocket AI / Composio / chưa đăng được + lý do). Chỉ được đăng lên các channelId trả về ở đây, qua brand_publish. Kênh khác ngôn ngữ/thị trường thì viết bài riêng cho kênh đó (textByChannel), giá và link mua theo thị trường.',
    schema: z.object({ brandId: z.string().min(1).max(100) }),
    run: (async (ctx, a: { brandId: string }) => await guard(async () => {
          const t = await brandTargets(ctx, a.brandId);
          return { ok: true, ...t, targets: t.targets.map((x) => ({ ...x, via: PUBLISH_ROUTE_LABELS[x.route] })) };
        })) as Tool['run'],
  },
  {
    name: 'brand_assets',
    description: 'Kho tài sản của MỘT brand: ảnh của chủ/sản phẩm (photo), clip B-roll/cảnh quay sẵn (broll), nhạc (music). Trả đường dẫn tuyệt đối trên máy để dùng trực tiếp khi dựng video (ghost-editor, LumReels, HyperFrames…). Gọi trước khi dựng video cho brand; chỉ dùng tài sản của đúng brand, không lấy của brand khác.',
    schema: z.object({
      brandId: z.string().min(1).max(100),
      kind: z.enum(BRAND_ASSET_KINDS).optional().describe('photo | broll | music | other'),
      q: z.string().max(120).optional().describe('Lọc theo tên tệp'),
      limit: z.number().int().min(1).max(500).default(100),
    }),
    run: (async (ctx, a: { brandId: string; kind?: (typeof BRAND_ASSET_KINDS)[number]; q?: string; limit: number }) => await guard(async () => {
          const r = brandAssets(ctx, await needBrand(ctx, a.brandId), a);
          return { ok: true, ...r, ...(r.assets.length ? {} : { note: 'Brand chưa có tài sản loại này. Nhờ chủ thêm ở AIOS › Thương hiệu › Tài sản (tải ảnh/B-roll hoặc khai báo thư mục).' }) };
        })) as Tool['run'],
  },
  {
    name: 'brand_publish',
    description: 'CÁCH DUY NHẤT để bot đăng bài lên kênh mạng xã hội. Bot không gọi công cụ đăng của Rocket AI/Composio (đã bị chặn). AIOS kiểm: kênh thuộc brand, việc Kane đã được chủ duyệt (kaneJobId) hoặc chủ đã duyệt trong chat (ownerApproved), rồi tự đăng qua Rocket AI (Page Facebook, Instagram, YouTube/Shorts đã nối Rocket) hoặc Composio (Instagram), ghi nhật ký và ghi link vào Kane/Kho nội dung. Mỗi kênh một kết quả; một kênh lỗi không chặn kênh khác. Gửi lại cùng bài không đăng trùng. Chưa chắc thì dryRun:true trước. file: đường dẫn tuyệt đối tới video/ảnh trên máy (bỏ trống với kaneJobId thì dùng thành phẩm của việc). text bỏ trống với kaneJobId thì dùng caption từng kênh của việc. YouTube cần title. Trả status processing thì gọi brand_publish_status, KHÔNG gọi brand_publish lần nữa.',
    schema: brandPublishSchema,
    run: (async (ctx, a) => guard(() => brandPublish(ctx, a, 'bot'))) as Tool['run'],
  },
  {
    name: 'brand_publish_status',
    description: 'Trạng thái lần đăng qua brand_publish (requestId pr_…), hoặc các lần đăng gần đây của brand/việc Kane. Hỏi lại nền tảng khi bài còn đang xử lý; đăng xong AIOS tự ghi link vào việc Kane và Kho nội dung.',
    schema: z.object({ requestId: z.string().max(100).optional(), brandId: z.string().max(100).optional(), kaneJobId: z.string().max(100).optional() }),
    run: (async (ctx, a: { requestId?: string; brandId?: string; kaneJobId?: string }) => guard(async () => {
      if (a.requestId) return { ok: true, request: await refreshRequest(ctx, a.requestId) };
      return { ok: true, requests: await listRequests(ctx, { brandId: a.brandId, kaneJobId: a.kaneJobId, limit: 20 }) };
    })) as Tool['run'],
  },
];
