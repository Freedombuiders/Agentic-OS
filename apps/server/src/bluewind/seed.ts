// Dữ liệu khởi tạo cho phòng Bluewind: 2 sản phẩm (German Trainer từ playbook, Compavo từ bluewind.vn) kèm ảnh thật.
// Idempotent theo slug: chạy lại không ghi đè gì. Ảnh gốc ở data/bluewind/seed/photos/ (không có thì bỏ qua ảnh).
import fs from 'node:fs';
import path from 'node:path';
import { bwFold, type BwPhotoRole, type BwProductInput } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { addPhoto, bwDir, createProduct, slugify } from './service.js';

const GT_LOCK =
  "Bluewind German Trainer women's retro sneaker, {{COLORWAY}}, perforated star made of small holes on the side panel, white flat laces, low collar, round toe, BN logo on the suede tongue label and on the heel tab, caramel gum rubber outsole with round studs, glued rubber sole, EVA insole, microfiber lining. Use the provided real product photo as the exact first frame and the only product reference. Preserve the shoe 100% identical: same color, suede texture, perforated star, BN logos, laces and gum outsole in every frame. Do not redesign the shoe.";

const PLAYBOOK_SRC = {
  label: 'Playbook Freedom OS (Mac Mini freedom-mac-mini ~/Github/freedom_os/docs/crew/research/bluewind-ads, 03/12/2026)',
  url: '',
  note: 'Khoá sản phẩm, 10 concept K1–K10, luật thương hiệu.',
};

const germanTrainer: BwProductInput = {
  name: 'Giày German Trainer nữ retro Bluewind',
  slug: 'german-trainer',
  status: 'draft', // chưa xác nhận với site
  priceVnd: 699000,
  sizeRange: '35–40',
  summaryVi:
    'Mẫu giày retro lấy cảm hứng từ giày tập quân đội Đức: mũi chữ T, thân da lộn, đế gum, cổ thấp. Hệ thiết kế FitLift giúp tôn dáng.',
  lockTemplateEn: GT_LOCK,
  soleNoteVi: 'Đế khoảng 4 cm, tôn dáng khoảng 3 cm — luôn nói "khoảng"; số tuyệt đối chưa chốt chính thức',
  materialsVi: 'Mũ da lộn · lót microfiber · lót đế EVA · đế cao su dán keo, mặt đế gum caramel núm tròn',
  colors: [
    {
      id: 'be',
      name: 'Be',
      descriptionVi: 'Trắng ngà phối da lộn xám-be ở mũi chữ T và gót — thanh lịch, hợp đi làm',
      colorwayEn: 'BEIGE colorway: off-white smooth upper, light grey-beige suede T-shaped toe overlay and suede heel panel',
      photos: [],
    },
    {
      id: 'hong',
      name: 'Hồng',
      descriptionVi: 'Hồng phấn phối da lộn hồng đậm hơn ở mũi và gót — nữ tính',
      colorwayEn: 'PINK colorway: pastel pink smooth upper, dusty pink suede T-shaped toe overlay and suede heel panel',
      photos: [],
    },
  ],
  allowedClaimsVi: [
    'Giá 699.000đ',
    'Size 35–40',
    'Đế khoảng 4 phân, tôn dáng khoảng 3 phân',
    'Lót EVA',
    'Đế cao su núm tròn bám đường',
    'Hỗ trợ đổi size lần đầu',
    'Chưa chắc size cứ nhắn shop tư vấn',
  ],
  bannedClaimsVi: ['giày độn đế', 'fit mọi bàn chân', 'không đau chân', 'êm nhất', 'công nghệ độc quyền'],
  limitsVi: [
    'Da lộn kỵ nước: tránh đi mưa lớn, không ngâm nước, không sấy nóng',
    'Không tự thêm khuyến mãi',
    'Bảo hành bong đế chưa được xác nhận — không hứa với khách',
  ],
  policy: {
    sizeExchangeVi: 'Hỗ trợ đổi size lần đầu (Fit Guarantee). KHÔNG nói số ngày: site ghi 7 ngày ở banner nhưng 30 ngày ở trang chính sách.',
    warrantyVi: '',
    shippingVi: '',
  },
  sources: [PLAYBOOK_SRC, { label: 'bluewind.vn (đọc 04/12/2026)', url: 'https://bluewind.vn', note: '' }],
  conflicts: [
    {
      field: 'Sản phẩm đang bán / giá',
      ours: 'German Trainer 699.000đ (playbook)',
      theirs: 'bluewind.vn chỉ hiện Compavo 429.000đ (gốc 599.000đ)',
      note: 'Chủ xác nhận mẫu nào đang bán và giá hiện hành trước khi làm video có giá',
      resolved: false,
    },
    {
      field: 'Thời hạn đổi size',
      ours: 'Hỗ trợ đổi size lần đầu',
      theirs: 'Banner 7 ngày; trang chính sách đổi trả 30 ngày',
      note: 'Chưa chốt: không nói số ngày',
      resolved: false,
    },
    {
      field: 'Bảo hành',
      ours: 'Bảo hành bong đế chưa xác nhận',
      theirs: 'Site ghi bảo hành 3 tháng',
      note: 'Chưa chốt: không hứa bảo hành',
      resolved: false,
    },
    {
      field: 'Số màu',
      ours: '2 màu: Be, Hồng',
      theirs: 'Site Compavo: 8 màu liệt kê nhưng thẻ ghi +28 màu',
      note: '',
      resolved: false,
    },
  ],
  notes: '',
};

const COMPAVO_COLORS = [
  'Trắng Hồng', 'Xanh Xương Cá', 'Trắng Đen', 'Trắng Xanh', 'Xám Xương Cá', 'Đen Full', 'Trắng Full', 'Hồng Xương Cá',
];

const compavo: BwProductInput = {
  name: 'Giày Bluewind Compavo (mã 68406)',
  slug: 'compavo',
  status: 'draft',
  priceVnd: 429000,
  sizeRange: '35–40',
  summaryVi:
    'Sneaker đi làm đế FitLift 4 cm, form Nhỏ/Chuẩn/Rộng; vải lưới thoáng, da PU mềm, lót êm chân, đế cao su đúc nguyên khối. Đã bán 2.691 (theo site 04/12).',
  lockTemplateEn: '',
  soleNoteVi: '',
  materialsVi: '',
  colors: COMPAVO_COLORS.map((name) => ({ id: slugify(name), name, descriptionVi: '', colorwayEn: '', photos: [] })),
  allowedClaimsVi: [],
  bannedClaimsVi: [],
  limitsVi: [],
  policy: { sizeExchangeVi: '', warrantyVi: '', shippingVi: '' },
  sources: [{ label: 'Trang sản phẩm Compavo trên bluewind.vn (đọc 04/12/2026)', url: 'https://bluewind.vn/san-pham/giay-the-thao-bluewind-68406', note: '' }],
  conflicts: [
    {
      field: 'Giá',
      ours: 'Compavo 429.000đ (site, gốc 599.000đ)',
      theirs: 'German Trainer 699.000đ (playbook)',
      note: 'Hai mẫu khác giá: chủ xác nhận mẫu nào chạy video',
      resolved: false,
    },
  ],
  notes: 'Chưa có ảnh thật và khối khoá tiếng Anh: cần chủ gửi ảnh brand thật trước khi tạo video.',
};

/** [file gốc, màu, vai trò, nhãn] */
const GT_PHOTOS: [string, string, BwPhotoRole, string][] = [
  ['image1', 'be', 'hero', '3/4 phía trước, đủ một đôi (ảnh hero)'],
  ['image3', 'be', 'profile', 'Ngang hông'],
  ['image4', 'be', 'top', 'Từ trên xuống'],
  ['image5', 'be', 'heel', 'Cận gót sau, logo BN'],
  ['image6', 'be', 'sole', 'Đế gum + thân giày 3/4'],
  ['image7', 'be', 'macro', 'Macro lưỡi gà & dây'],
  ['image8', 'hong', 'collage', 'Collage tổng hợp ngang, đủ các góc (ảnh khoá chính)'],
  ['image9', 'hong', 'collage', 'Collage vuông (trùng nội dung ảnh trên)'],
  ['image2', 'hong', 'lifestyle', 'Collage lifestyle: túi kem, hoa khô, sáng cửa sổ (khung đầu K5, K10)'],
];

const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

function findSeedFile(dir: string, stem: string): string | null {
  for (const ext of Object.keys(MIME)) {
    const f = path.join(dir, `${stem}${ext}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

/** Tạo sản phẩm mẫu nếu chưa có (so theo slug). Trả slug đã tạo và đã bỏ qua. */
export function seedBluewind(ctx: ServerContext): { created: string[]; skipped: string[] } {
  const created: string[] = [];
  const skipped: string[] = [];
  const photoSrc = path.join(bwDir(ctx), 'seed', 'photos');
  const exists = (slug: string) => !!ctx.db.prepare('SELECT 1 FROM bw_products WHERE slug = ?').get(slug);

  for (const input of [germanTrainer, compavo]) {
    const slug = input.slug ?? bwFold(input.name);
    if (exists(slug)) {
      skipped.push(slug);
      continue;
    }
    const product = createProduct(ctx, input);
    if (slug === 'german-trainer' && fs.existsSync(photoSrc)) {
      for (const [stem, colorId, role, label] of GT_PHOTOS) {
        const f = findSeedFile(photoSrc, stem);
        if (!f) continue;
        addPhoto(ctx, product.id, colorId, { role, label, mime: MIME[path.extname(f).toLowerCase()], bytes: fs.readFileSync(f) });
      }
    }
    created.push(slug);
  }
  return { created, skipped };
}
