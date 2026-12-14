// Mẫu sản xuất video/ảnh cho các nền tảng AI cloud nối qua OAuth MCP của AIOS (Higgsfield AI & TopView AI).
// Bot GenBot dùng các công cụ higgsfield__* và topview__* có sẵn trên MCP "aios" sau khi chủ đăng nhập ở /connections.
import path from 'node:path';
import type { StudioSlot, StudioTemplate, StudioTemplateDetail } from '@aios/shared';

export type ExternalMcpKind = 'higgsfield' | 'topview';

interface ExternalMcpSpec {
  kind: ExternalMcpKind;
  ref: string;
  code: string;
  name: string;
  blurb: string;
  genre: string;
  technique: string[];
  difficulty: number;
  narration: boolean;
  durationS: number;
  fits: string[];
  slots: StudioSlot[];
  guidance: string;
  accent: string;
  bgA: string;
  bgB: string;
}

const SPECS: ExternalMcpSpec[] = [
  {
    kind: 'higgsfield',
    ref: 'hf-cinematic-reel',
    code: 'HF-1',
    name: 'Cinematic Reel / B-roll',
    blurb: 'Tạo ảnh keyframe điện ảnh rồi chuyển thành cảnh video chuyển động mượt bằng Higgsfield AI.',
    genre: 'Reel điện ảnh · B-roll',
    technique: ['Keyframe → Video', 'Camera motion', 'Higgsfield MCP'],
    difficulty: 2,
    narration: false,
    durationS: 15,
    fits: [
      'Video ngắn 9:16 cần hình ảnh điện ảnh, ánh sáng đẹp và góc máy chuyển động mượt',
      'B-roll minh hoạ cho kênh thương hiệu, lifestyle, công nghệ hoặc storytelling',
      'Tận dụng gói Higgsfield Unlimited qua OAuth MCP (higgsfield__*)',
    ],
    slots: [
      { name: 'hook_visual', required: true, limit: '1 cảnh mở đầu 2-3 giây', example: 'Cận cảnh bàn làm việc tối giản, ánh nắng sớm chiếu qua ly cà phê' },
      { name: 'scenes', required: true, limit: '2-5 cảnh ngắn', example: 'Mỗi cảnh 1 hành động rõ + góc máy (push-in, pan chậm, tracking)' },
      { name: 'mood', required: false, limit: 'ánh sáng & tông màu', example: 'Warm cinematic, độ sâu trường ảnh mỏng, film grain nhẹ' },
    ],
    guidance: [
      '1. Chia nội dung thành 2–5 cảnh ngắn (mỗi cảnh 3–5 giây), mô tả rõ chủ thể, bối cảnh, ánh sáng và chuyển động camera.',
      '2. Dùng công cụ tạo ảnh trong nhóm `higgsfield__*` tạo ảnh keyframe trước để đồng bộ phong cách & nhân vật.',
      '3. Cho chủ xem ảnh/kế hoạch (`studio_job_update {status:"review"}`) trước khi gọi tạo video hàng loạt.',
      '4. Dùng công cụ tạo video của `higgsfield__*` tạo từng cảnh theo tỉ lệ khung hình yêu cầu, tải MP4 về `<projectDir>/` và ghép thành `<projectDir>/out.mp4`.',
    ].join('\n'),
    accent: '#EA580C',
    bgA: '#18181B',
    bgB: '#431407',
  },
  {
    kind: 'higgsfield',
    ref: 'hf-product-showcase',
    code: 'HF-2',
    name: 'Video sản phẩm từ ảnh',
    blurb: 'Biến ảnh sản phẩm của thương hiệu thành video quảng cáo có góc máy & hiệu ứng studio.',
    genre: 'Thương mại điện tử · Sản phẩm',
    technique: ['Image-to-Video', 'Product motion', 'Higgsfield MCP'],
    difficulty: 2,
    narration: false,
    durationS: 15,
    fits: [
      'Sản phẩm đã có ảnh thật trong Kho tài sản thương hiệu (brand_assets)',
      'Video giới thiệu tính năng, chất liệu hoặc bối cảnh sử dụng sản phẩm',
      'Quảng cáo ngắn trên TikTok, Reels, Shorts',
    ],
    slots: [
      { name: 'product', required: true, limit: 'Tên & USP sản phẩm', example: 'Lấy từ brand_products hoặc ghi rõ điểm nổi bật nhất' },
      { name: 'shots', required: true, limit: '3 góc máy chính', example: 'Góc toàn sản phẩm → cận chất liệu → cảnh sử dụng thực tế' },
      { name: 'cta', required: false, limit: '≤ 12 chữ cuối video', example: 'Xem chi tiết tại giỏ hàng' },
    ],
    guidance: [
      '1. Gọi `brand_products` và `brand_assets` (nếu có brandId) để lấy ảnh thật và đúng thông số sản phẩm (không bịa giá/tính năng).',
      '2. Thiết kế 3–4 shot ngắn làm nổi bật sản phẩm với chuyển động camera chuyên nghiệp (orbit, macro push-in, tabletop slide).',
      '3. Gọi `higgsfield__*` tạo bản nháp/cảnh từ ảnh sản phẩm, gửi `status:"review"` nếu cần chủ chọn góc đẹp nhất.',
      '4. Tải MP4 về `<projectDir>/`, ghép nhạc/nhịp gọn gàng thành `<projectDir>/out.mp4`.',
    ].join('\n'),
    accent: '#F97316',
    bgA: '#09090B',
    bgB: '#3B1D0A',
  },
  {
    kind: 'higgsfield',
    ref: 'hf-visual-story',
    code: 'HF-3',
    name: 'Chuỗi cảnh kể chuyện (Story)',
    blurb: 'Dựng chuỗi ảnh & video đồng nhất nhân vật theo kịch bản ngắn để kể chuyện hoặc minh hoạ.',
    genre: 'Kể chuyện · Minh hoạ',
    technique: ['Consistent style', 'Multi-scene', 'Higgsfield MCP'],
    difficulty: 3,
    narration: true,
    durationS: 30,
    fits: [
      'Video kể chuyện, bài học, tình huống thực tế hoặc video không lộ mặt (faceless)',
      'Kịch bản từ Kho nội dung Kane cần hình ảnh thống nhất từ đầu tới cuối',
    ],
    slots: [
      { name: 'character_style', required: true, limit: 'Ngoại hình & phong cách', example: 'Nam 30 tuổi, áo sơ mi tối màu, phong cách ảnh phim hiện đại' },
      { name: 'beats', required: true, limit: '4-6 nhịp kịch bản', example: 'Hook căng thẳng → tình huống → bước ngoặt → kết mở' },
      { name: 'voiceover', required: false, limit: 'Lời đọc khớp thời lượng', example: 'Ghi rõ câu thoại từng cảnh để căn thời lượng clip' },
    ],
    guidance: [
      '1. Chốt bảng mô tả nhân vật & phong cách hình ảnh nhất quán, lưu vào `<projectDir>/plan.md`.',
      '2. Tạo ảnh đại diện từng nhịp bằng `higgsfield__*`, kiểm độ đồng bộ và báo `status:"review"` cho chủ duyệt.',
      '3. Chuyển các ảnh đã duyệt sang video bằng `higgsfield__*`, căn độ dài khớp lời đọc, ghép thành `<projectDir>/out.mp4`.',
    ].join('\n'),
    accent: '#FB923C',
    bgA: '#18181B',
    bgB: '#27272A',
  },
  {
    kind: 'topview',
    ref: 'tv-avatar-ugc',
    code: 'TV-1',
    name: 'Avatar AI bán hàng (UGC)',
    blurb: 'Tạo video Avatar AI nói kịch bản tự nhiên kèm phụ đề & nhịp cắt bán hàng bằng TopView AI.',
    genre: 'UGC · Avatar AI',
    technique: ['AI Avatar', 'Lip-sync', 'TopView MCP'],
    difficulty: 1,
    narration: true,
    durationS: 30,
    fits: [
      'Video UGC bán hàng, review, giải thích không cần tự quay trước camera',
      'Chuyển trực tiếp kịch bản đã duyệt từ Kho nội dung Kane thành video nói chuyện hoàn chỉnh',
      'Tận dụng gói TopView Unlimited qua OAuth MCP (topview__*)',
    ],
    slots: [
      { name: 'script', required: true, limit: 'Lời thoại hoàn chỉnh (60-150 từ)', example: 'Hook 3 giây → nỗi đau → giải pháp → CTA tự nhiên' },
      { name: 'avatar_style', required: false, limit: 'Độ tuổi, bối cảnh, giọng', example: 'Nữ trẻ trung, bối cảnh phòng sáng tự nhiên, giọng thân thiện' },
      { name: 'product_media', required: false, limit: 'Ảnh/clip sản phẩm chèn thêm', example: 'Lấy từ brand_assets nếu muốn chèn B-roll sản phẩm' },
    ],
    guidance: [
      '1. Kiểm tra `ket_noi_danh_sach` xem `topview` đang chạy; xem danh sách công cụ `topview__*` (avatar, voice, script-to-video, task status).',
      '2. Chốt kịch bản lời thoại rõ nhịp thở, chọn avatar & giọng phù hợp với nhân vật/thương hiệu (gọi `video_context` nếu có brandId).',
      '3. Báo `studio_job_update {status:"review"}` xác nhận kịch bản + avatar/giọng với chủ trước khi render nếu cần chọn avatar mới.',
      '4. Gọi `topview__*` tạo video, theo dõi tới khi xong, tải MP4 về `<projectDir>/out.mp4` và báo `studio_job_update {status:"done", outputPath}`.',
    ].join('\n'),
    accent: '#C2410C',
    bgA: '#0F172A',
    bgB: '#334155',
  },
  {
    kind: 'topview',
    ref: 'tv-product-url',
    code: 'TV-2',
    name: 'Video quảng cáo từ sản phẩm',
    blurb: 'Tạo video quảng cáo ngắn trực tiếp từ link hoặc ảnh & mô tả sản phẩm bằng TopView AI.',
    genre: 'Quảng cáo sản phẩm · E-com',
    technique: ['URL/Product-to-Video', 'Auto edit', 'TopView MCP'],
    difficulty: 1,
    narration: true,
    durationS: 30,
    fits: [
      'Sản phẩm trên Shopify, TikTok Shop, Amazon hoặc landing page bán hàng',
      'Cần ra nhanh video quảng cáo có lời đọc, phụ đề và cảnh giới thiệu sản phẩm',
    ],
    slots: [
      { name: 'product_url_or_assets', required: true, limit: 'Link sản phẩm hoặc ảnh + USP', example: 'Link trang sản phẩm hoặc dữ liệu từ brand_products' },
      { name: 'target_audience', required: false, limit: 'Khách hàng mục tiêu', example: 'Người bận rộn cần giải pháp nhanh gọn' },
      { name: 'offer_cta', required: false, limit: 'Ưu đãi & CTA', example: 'Đặt hôm nay để nhận ưu đãi dùng thử' },
    ],
    guidance: [
      '1. Gọi `brand_products {brandId}` và `brand_assets {brandId}` (nếu có brandId) lấy đúng link mua, giá, USP và ảnh sản phẩm.',
      '2. Dùng công cụ phân tích link/sản phẩm và tạo video của `topview__*`, áp dụng ngôn ngữ & tỉ lệ khung hình theo yêu cầu.',
      '3. Khi TopView dựng xong, tải MP4 về `<projectDir>/out.mp4`, báo `studio_job_update {status:"done", outputPath}` và lưu vào Kho nội dung.',
    ].join('\n'),
    accent: '#EA580C',
    bgA: '#1E293B',
    bgB: '#431407',
  },
  {
    kind: 'topview',
    ref: 'tv-ad-variants',
    code: 'TV-3',
    name: 'Biến thể video Ads (Test Hook)',
    blurb: 'Tạo phiên bản video quảng cáo tập trung test nhiều hook 3 giây đầu bằng TopView AI.',
    genre: 'Performance Ads · A/B Test',
    technique: ['Hook testing', 'UGC Ads', 'TopView MCP'],
    difficulty: 2,
    narration: true,
    durationS: 25,
    fits: [
      'Chạy Meta Ads / TikTok Ads cần test nhiều góc mở đầu khác nhau cho cùng 1 sản phẩm',
      'Áp dụng bài học từ Học từ bài đăng và Kho hook Dream 100',
    ],
    slots: [
      { name: 'hooks', required: true, limit: '2-3 câu hook 3 giây đầu', example: 'Hook 1: Câu hỏi nỗi đau · Hook 2: Con số bất ngờ · Hook 3: So sánh trước/sau' },
      { name: 'body_script', required: true, limit: 'Phần thân & bằng chứng', example: 'Giữ chung phần thân và CTA để so sánh hiệu quả hook' },
    ],
    guidance: [
      '1. Đọc `content_learnings` / `dream_hooks` (nếu có brandId) để viết 2–3 câu hook mở đầu mạnh.',
      '2. Đề xuất bộ hook và xác nhận biến thể cần dựng với chủ (`studio_job_update {status:"review"}`) trước khi gọi render.',
      '3. Gọi `topview__*` dựng video ads theo biến thể đã chọn, tải MP4 về `<projectDir>/out.mp4` và ghi đầy đủ hook vào `content_create`.',
    ].join('\n'),
    accent: '#F97316',
    bgA: '#18181B',
    bgB: '#1E293B',
  },
];

export const isExternalMcpKind = (kind: string): kind is ExternalMcpKind => kind === 'higgsfield' || kind === 'topview';

export function externalMcpProjectDir(dataDir: string, kind: ExternalMcpKind, jobId: string): string {
  return path.join(dataDir, 'studio', kind, jobId);
}

function toTemplate(s: ExternalMcpSpec): StudioTemplate {
  return {
    kind: s.kind,
    ref: s.ref,
    name: s.name,
    blurb: s.blurb,
    category: s.kind,
    genre: s.genre,
    technique: s.technique,
    difficulty: s.difficulty,
    narration: s.narration,
    thumbUrl: `/api/studio/thumb?kind=${s.kind}&ref=${encodeURIComponent(s.ref)}`,
    previewUrl: null,
    skill: s.kind === 'higgsfield' ? `MCP aios › higgsfield__* · ${s.code}` : `MCP aios › topview__* · ${s.code}`,
    ready: true,
  };
}

export function externalMcpTemplates(kind?: ExternalMcpKind): StudioTemplate[] {
  return SPECS.filter((s) => !kind || s.kind === kind).map(toTemplate);
}

export function findExternalMcpTemplate(kind: ExternalMcpKind, ref: string): StudioTemplate | null {
  const s = SPECS.find((x) => x.kind === kind && x.ref === ref);
  return s ? toTemplate(s) : null;
}

export function externalMcpTemplateDetail(kind: ExternalMcpKind, ref: string): StudioTemplateDetail | null {
  const s = SPECS.find((x) => x.kind === kind && x.ref === ref);
  if (!s) return null;
  return {
    template: toTemplate(s),
    guidance: s.guidance,
    summary: s.blurb,
    fits: s.fits,
    slots: s.slots,
    durationS: s.durationS,
  };
}

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Ảnh bìa SVG gọn nhẹ (9:16) cho thẻ mẫu Higgsfield & TopView. */
export function externalMcpThumb(kind: ExternalMcpKind, ref: string): { res: Response } | null {
  const s = SPECS.find((x) => x.kind === kind && x.ref === ref);
  if (!s) return null;
  const brand = kind === 'higgsfield' ? 'HIGGSFIELD AI' : 'TOPVIEW AI';
  const words = s.name.split(' ');
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (!last || `${last} ${w}`.length > 16) lines.push(w);
    else lines[lines.length - 1] = `${last} ${w}`;
  }
  const titleY = 300;
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640" width="360" height="640">',
    '<defs>',
    `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${s.bgA}"/><stop offset="100%" stop-color="${s.bgB}"/></linearGradient>`,
    `<radialGradient id="glow" cx="80%" cy="18%" r="60%"><stop offset="0%" stop-color="${s.accent}" stop-opacity="0.45"/><stop offset="100%" stop-color="${s.accent}" stop-opacity="0"/></radialGradient>`,
    '</defs>',
    '<rect width="360" height="640" fill="url(#g)"/>',
    '<rect width="360" height="640" fill="url(#glow)"/>',
    `<rect x="24" y="28" width="128" height="28" rx="14" fill="${s.accent}" fill-opacity="0.22" stroke="${s.accent}" stroke-opacity="0.65"/>`,
    `<text x="88" y="46" text-anchor="middle" fill="#FAFAFA" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="700" letter-spacing="1.2">${brand}</text>`,
    `<rect x="282" y="28" width="54" height="28" rx="8" fill="#000000" fill-opacity="0.45"/>`,
    `<text x="309" y="46" text-anchor="middle" fill="#E4E4E7" font-family="ui-monospace,SFMono-Regular,monospace" font-size="12" font-weight="700">${esc(s.code)}</text>`,
    `<circle cx="180" cy="195" r="46" fill="${s.accent}" fill-opacity="0.18" stroke="${s.accent}" stroke-opacity="0.55" stroke-width="2"/>`,
    `<polygon points="168,175 204,195 168,215" fill="#FAFAFA"/>`,
    ...lines.slice(0, 3).map(
      (line, i) =>
        `<text x="180" y="${titleY + i * 36}" text-anchor="middle" fill="#FAFAFA" font-family="system-ui,-apple-system,sans-serif" font-size="26" font-weight="700">${esc(line)}</text>`,
    ),
    `<text x="180" y="${titleY + Math.min(lines.length, 3) * 36 + 16}" text-anchor="middle" fill="#D4D4D8" font-family="system-ui,-apple-system,sans-serif" font-size="14">${esc(s.genre)}</text>`,
    `<rect x="28" y="556" width="304" height="44" rx="10" fill="#000000" fill-opacity="0.35" stroke="#FFFFFF" stroke-opacity="0.12"/>`,
    `<text x="180" y="583" text-anchor="middle" fill="#F4F4F5" font-family="ui-monospace,SFMono-Regular,monospace" font-size="12">OAuth MCP · ${kind}__*</text>`,
    '</svg>',
  ].join('');
  return { res: new Response(svg, { headers: { 'content-type': 'image/svg+xml; charset=utf-8' } }) };
}
