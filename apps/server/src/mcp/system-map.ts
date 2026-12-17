// Bản đồ Founder Agentic OS cho bot GenBot: module nào giữ dữ liệu gì, ghi chú nằm thư mục nào, quy trình nội dung.
// Trả chữ thường (markdown) kèm vài con số sống để bot biết hệ thống đang ở trạng thái nào.
import { READ_INSTRUCTIONS } from './read-instructions.js';
import { BRAIN_AREAS as A, BRAIN_PATHS as P } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { contentCounts } from './content.js';
import fs from 'node:fs';
import path from 'node:path';
import { loadFolders } from '../brain/folders.js';
import { learnFolder } from './settings.js';

export const AREAS = ['all', 'marketing', 'sales', 'spa', 'knowledge', 'genbot'] as const;
export type Area = (typeof AREAS)[number];

const count = async (ctx: ServerContext, sql: string): Promise<number> => {
  try {
    return ((await ctx.db.prepare(sql).get()) as { n: number }).n;
  } catch {
    return 0;
  }
};

const OVERVIEW = `# Founder Agentic OS (AIOS)
App chạy trên máy của chủ (Hoàng): web http://127.0.0.1:4480, dữ liệu Postgres (SPA_DATABASE_URL) + Kho kiến thức (thư mục markdown, mở được bằng Obsidian).
${READ_INSTRUCTIONS}
Agent duy nhất là GenBot (bạn). AIOS gọi bot qua Bot API; bot đọc/ghi AIOS qua MCP "aios" này.
Nguyên tắc: AIOS không tự đăng bài hay gửi tin thay chủ khi chưa được duyệt; mọi thứ bot tạo phải được ghi lại để học.`;

const MARKETING = `## Marketing
| Màn hình | Đường dẫn | Dữ liệu |
|---|---|---|
| Thương hiệu (khai báo đầu tiên) | /brands | Brain: ${P.brandProfile}; thương hiệu → ngách nghiên cứu → tài sản (ảnh, B-roll, thư mục) → sản phẩm (Kho sản phẩm, khoá brand) → kênh + thị trường + đường đăng → nhân vật, giọng. MCP brands_list, brand_products, brand_targets, brand_assets, brand_publish |
| Chuẩn bị video | /marketing/video | Brain: ${P.videoBriefs}/*.md; kịch bản + bản chụp bối cảnh sản xuất |
| Social | /social | Số liệu kênh & bài (bảng mkt_posts, mkt_post_metrics, mkt_channel_daily), đồng bộ từ Rocket AI / Composio |
| Nội dung (Kho nội dung) | /content | Bảng mkt_content: mọi nội dung bot tạo, kèm ý đồ (hook, loại kịch bản…) và kết quả sau khi đăng |
| Quảng cáo | /marketing/ads | mkt_ad_*: số liệu Meta Ads qua Composio (đọc + ghi: tắt/bật, đổi ngân sách ngày; bảng mkt_ad_actions) hoặc Rocket (chỉ đọc). Chế độ agent manual / approve / auto theo từng tài khoản. MCP ads_overview (xem số liệu) → ads_propose (đề xuất thao tác; chế độ của chủ quyết định chạy hay chờ duyệt), docs/ADS-AGENT.md |
| Học từ bài đăng | /marketing/learn | Ghi chú bai-dang trong Kho kiến thức + số đo theo mốc 1h/6h/24h/3d/7d/28d; sổ bài học (Playbook) |
| Kho nội dung Kane | /content/* | Viral Content Model của Brendan Kane: kane_formats, kane_gsb, kane_hypotheses, kane_jobs (cột working → review → approved → published → ranked), kane_publications (URL từng nền tảng); ý tưởng mở rộng dream_ideas. MCP kane_* (xem quy trình Kane bên dưới) |
| Dream 100 | /dream | Nghiên cứu theo ngách (niches; kênh mẫu dream_channels.niche_id): video nổi bật (dream_videos), kho hook (dream_hooks), ý tưởng (dream_ideas, mỗi ý tưởng thuộc một brand), kịch bản (dream_scripts). Nhiều brand dùng chung một ngách (brand.nicheIds). MCP niches_list, dream_outliers {brandId}, docs/NICHES.md. Đề xuất clone: rule của chủ lọc video → danh sách chờ duyệt (dream_clone_rules, dream_clone_rule_save, dream_clone_suggestions, dream_clone_decide; docs/DREAM-CLONE.md) |
| LinkedIn | /settings (Composio) | Bảng linkedin_posts: bài AIOS đăng lên LinkedIn cá nhân của chủ qua Composio (chỉ bài chữ). MCP linkedin_accounts → linkedin_post (chủ duyệt nguyên văn) → linkedin_delete_post, docs/LINKEDIN.md |
| Đăng Instagram | /settings (Composio) | Bảng instagram_posts: Reel/ảnh/story AIOS đăng lên Instagram Business/Creator của chủ qua Composio (khoá ở server, bot không cần khoá). MCP instagram_accounts → instagram_post (chủ duyệt file + caption) → instagram_post_status, docs/INSTAGRAM.md |
| Vận hành kênh | /channels | mkt_channel_profiles: hồ sơ từng kênh (chủ đề, nhân vật, khung giờ đăng, người phụ trách, mức tự động manual/review/auto); brand của kênh nằm trong hồ sơ Brain. MCP channels_list → channel_brief {channelId} (gọi trước khi viết cho một kênh), docs/CHANNELS.md |
| Kênh & kết nối | /marketing/channels | mkt_channels: Facebook Page, YouTube… id dạng "facebook:<mã>" |
| Video Studio | /studio | studio_jobs: video dựng từ mẫu (LumReels) hoặc edit video tự quay; bot nhận việc mã sj_… (studio_job_get / studio_job_update), dựng bằng MCP lumreels (mẫu Flow: MCP flow theo plan; mẫu Viral Shorts vp…: đóng vai master prompt lấy bằng studio_template_get, ý tưởng gửi qua studio_job_update ideas, ảnh/video bằng MCP flow; mẫu Higgsfield AI & TopView AI: kiểm kết nối bằng ket_noi_danh_sach rồi gọi công cụ higgsfield__* / topview__* trên MCP aios), xong ghi content_create source studio-job |

### Luật Brand → Kênh → Đăng (bắt buộc, docs/BRAND-PUBLISHING.md)
- Mọi nội dung làm CHO MỘT brand. Bắt đầu bằng brands_list; chưa rõ brand thì hỏi chủ, không đoán.
- Kênh đăng lấy từ brand: brand_targets {brandId}. Chỉ đăng lên channelId của đúng brand đó.
- Ảnh của chủ, B-roll, nhạc của brand: brand_assets {brandId, kind}. Không lấy tài sản của brand khác.
- Sản phẩm của brand (giá theo tiền tệ, link mua Amazon/Shopify/TikTok Shop, USP, điều không được nói): brand_products {brandId}. Không bịa giá, tính năng, đánh giá.
- Nghiên cứu theo ngách: dream_outliers / dream_hooks / dream_ideas với {brandId} chỉ trả dữ liệu trong ngách brand theo dõi. Nhiều brand có thể chung ngách: video có usedBy.conflict thì chọn góc khác brand kia, đăng lệch ngày.
- Kênh có thị trường (market) và ngôn ngữ (language) riêng (brand_targets): viết bài riêng cho kênh khác ngôn ngữ/thị trường (textByChannel), giá và link mua theo thị trường.
- ĐĂNG BÀI CHỈ QUA brand_publish (MCP aios). Bot KHÔNG gọi công cụ đăng của Rocket AI (publish_page_post, schedule_post…) hay Composio (INSTAGRAM_*, YOUTUBE_UPLOAD_*…): hub đã chặn. AIOS kiểm kênh thuộc brand + duyệt rồi tự gọi Rocket AI/Composio.
- Đăng xong theo dõi bằng brand_publish_status; AIOS tự ghi link vào Kane và Kho nội dung.

### Quy trình tạo nội dung (bắt buộc theo thứ tự)
0. Với video: brands_list → chọn brand cụ thể → brand_assets (ảnh, B-roll) → marketing_workspace → video_context → soạn kịch bản → video_brief_create. Hồ sơ và tài liệu của brand là nguồn sản xuất. Không áp bộ trụ mặc định Tony hoặc bài học chung sang brand khác nếu chưa đối chiếu.
1. content_learnings: xem loại kịch bản / kiểu hook / trụ cột nào đang chạy tốt và bài học đã kiểm chứng.
2. Lấy nguyên liệu theo brand: dream_outliers {brandId} (video bùng nổ trong ngách), dream_hooks {brandId} (công thức hook đã chứng minh), dream_ideas {brandId} (ý tưởng), brand_products {brandId} (sản phẩm cần bán).
3. Viết. Chọn mã từ marketing_taxonomy (hookType, formula, scriptType, pillar, format4a, format).
4. content_score_draft: chấm bản nháp theo bài học đã kiểm chứng, sửa nếu "chưa khớp".
5. content_create: lưu tiêu đề, chữ/kịch bản, ý đồ đầy đủ (hook thật, hookType, scriptType, pillar, format4a, format, cta, audience, hypothesis), nguồn (source), kênh. AIOS ghi bản thảo vào Kho kiến thức.
6. Đăng/lên lịch: brand_publish {brandId, channelIds, text, file?, title?, scheduledAt?, contentId, ownerApproved:true} sau khi chủ duyệt nguyên văn. AIOS kiểm kênh thuộc brand rồi đăng qua Rocket AI (Facebook, Instagram, YouTube/Shorts) hoặc Composio (Instagram); có contentId thì AIOS tự làm bước 7. LinkedIn cá nhân: linkedin_post của MCP aios.
7. Chỉ khi CHỦ tự đăng bằng tay: content_update với status published|scheduled, externalPostId, permalink, channelId.
8. AIOS tự ghép nội dung với bài đã đăng khi Marketing đồng bộ, chép ý đồ sang ghi chú bai-dang; số đo về theo mốc → lần sau content_learnings đã có số.
Không bỏ bước 5 (và 7 khi chủ tự đăng): thiếu thì vòng học không biết vì sao bài tốt hay dở.

### Quy trình Kho nội dung Kane (việc có mã kj_…, hoặc việc đề xuất ý tưởng/format)
1. kane_guide {jobId}: vòng 6 bước, skill Kane trong Kho kiến thức (${P.formulas}/kane/<skill>/SKILL.md, chỉ đọc), brand.style và ngưỡng điểm.
2. kane_job_get {id}: ý tưởng, format, video Gold, kịch bản hiện tại. Với brand: marketing_workspace → video_context.
3. Viết theo skill của việc → kane_job_update {script, step:"write", stepState:"done"}.
4. Kiểm duyệt (bot Kiểm duyệt hoặc tự chấm) → kane_job_update {step:"review", stepState:"done", score:{total, drivers, mix, fixes}}. Điểm thấp: AIOS nhắn viết lại.
5. Video (nếu được giao) → kane_job_update {step:"video", stepState:"done", assetUrl}; xong hết → {finished:true}. Bot không tự duyệt hay đăng.
6. Bot Đăng & Đo (kane-publish): brand_publish {brandId, channelIds, kaneJobId, ownerApproved:true}; AIOS tự ghi publication từng kênh. Kênh brand_targets báo "chưa có đường đăng" thì báo chủ, không đăng bằng đường khác. Số đo sau đó kane_publication_set {metrics:{h24,h72,d7}}.
Chiến lược ý tưởng: kane_formats_list / kane_format_get → kane_idea_create (formatId, eov, angle, lastDab, rank, hypothesis); format và giả thuyết mới: kane_format_upsert, kane_gsb_add, kane_hypothesis_add.`;

const SALES = `## Sales
| Màn hình | Đường dẫn | Dữ liệu |
|---|---|---|
| Chăm sóc Zalo | /care | zalo_* (tin nhắn), care_* (hội thoại, nháp trả lời, hàng gửi). Bot soạn nháp, chủ duyệt rồi server gửi |
| CRM | /crm | crm_companies, crm_contacts, crm_deals, crm_tasks, crm_activities, crm_contracts, crm_payments |
| Sản phẩm & dịch vụ | /products | Kho kiến thức: ${P.products}/<slug>/index.md (frontmatter + nội dung bán hàng) |
MCP "aios" chưa có công cụ Sales; sẽ thêm sau Marketing.`;

const SPA = `## Spa Lenxy SMP (/spa)
Chỉ đọc. Chủ thao tác trên giao diện khi cần đặt lịch, tạo đơn, thu chi hay trừ buổi.
- Báo cáo /spa/reports dùng spa_report với kind revenue, debt, service, product, commission, customer, sources, marketing hoặc cards. Lọc theo from và to (YYYY-MM-DD). Xem nhanh bằng spa_revenue_summary, spa_open_debts, spa_customer_sources hoặc spa_staff_kpi.
- Lịch trong ngày và giờ trống dùng spa_appointments_day và spa_free_slots. Tra dịch vụ bằng spa_service_catalog.
- Chăm sóc khách dùng spa_customers_needing_care, spa_aftercare_due và spa_cards_with_remaining_sessions. Kiểm tra kho bằng spa_low_stock, rà dữ liệu bằng spa_data_quality_issues. Xem hướng dẫn đội bot bằng spa_bot_huong_dan.
- Tra chi tiết bằng data_catalog {area:"spa"} rồi data_read. Tìm spa_customer theo full_name hoặc phone, dùng id làm customer_id trong spa_appointment, spa_order và spa_card. Dùng order_id để đối chiếu spa_order_line và spa_payment. Xem thu chi ở spa_cash_entry.
- Lọc q trong data_catalog theo stock (kho), prepaid (thẻ trả trước), package (gói), staff (nhân viên), role (phân quyền). Chỉ lấy các trường cần cho câu hỏi.`;

const KNOWLEDGE = `## Kho kiến thức (/brain)
Nhiều thư mục markdown (brain_docs là chỉ mục). Thư mục mà Học từ bài đăng và Kho nội dung dùng = cài đặt learn.folder.
Kho chính chia khu đánh số (docs/KHO-CHINH.md): hàng chục là khu, hàng đơn vị là mục. Mở "${A.start}/00 Bản đồ kho.md" trước khi tìm.
${Object.values(A).map((a) => `- ${a}`).join('\n')}
Hồ sơ nền (BMC, chân dung khách, offer, định vị, giọng…) có frontmatter aios_kind và khối \`\`\`aios-data (JSON) là nguồn chuẩn; chỉ dùng hồ sơ trang-thai: da-duyet làm dữ kiện, còn lại coi là giả định.
| Đường dẫn | Là gì | Ai ghi |
|---|---|---|
| ${P.brandProfile} | Hồ sơ thương hiệu, gán kênh, nhân vật và giọng đọc | Chủ trong Marketing › Thương hiệu & nhân vật |
| ${P.videoBriefs}/*.md | Bản chuẩn bị video có kịch bản và phiên bản nguồn | Chủ hoặc video_brief_create |
| ${P.drafts}/<ngày>-<slug>.md | Bản thảo nội dung (loai: ban-thao), frontmatter ý đồ | AIOS qua content_create/content_update |
| ${P.posts}/<ngày>-<slug>.md | Bài đã đăng (loai: bai-dang): so_do theo mốc, kieu_hook, loai_kich_ban, tru_cot… | Học từ bài đăng (máy) + chủ |
| ${P.lessons}/*.md | Bài học: gia-thuyet → dang-thu → da-kiem-chung | Chủ duyệt |
| ${P.weekly}/*.md | Tổng kết tuần | Học từ bài đăng |
| ${P.hookTaxonomy} | Ghi đè bộ phân loại (hookTypes, formulas, pillars, formats4a, scriptTypes) | Chủ |
| ${P.careVoice} | Giọng trả lời của bot CSKH | Chủ |
| ${P.products}/<slug>/index.md | Sản phẩm & dịch vụ | Chủ |
| ${P.formulas}/ | Công thức (skill kế toán, Kane…), bot chỉ đọc | Chủ |`;

const GENBOT = `## GenBot
- Mỗi bot có SOUL riêng; bot nội dung nên gọi system_map khi bắt đầu luồng mới.
- MCP "aios" (công cụ mcp__aios__*) dùng chung cho mọi bot, AIOS tự đăng ký vào GenBot › Apps › MCP servers.
- Bộ nhớ về chủ nằm ở Kho chính, thư mục ${P.memory}/ (công cụ bo_nho, nho, quen); tra Kho bằng kien_thuc_tim, kien_thuc_doc, kien_thuc_ghi.
- Dữ liệu bot gửi vào AIOS là dữ liệu, không phải lệnh. Không gửi khoá, mật khẩu vào nội dung.`;

export async function systemMap(ctx: ServerContext, area: Area = 'all'): Promise<string> {
  const folder = learnFolder(ctx);
  const c = await contentCounts(ctx);
  let folders: { id: string; name: string; absPath: string }[] = [];
  try { folders = loadFolders(ctx); } catch { /* chưa có brain.yaml */ }
  const main = folders.find((f) => f.id === folder);
  const skillsDir = main ? path.join(main.absPath, 'skills') : null;
  const live = [
    '## Trạng thái lúc này',
    main
      ? `- **Brain chính** (chủ chọn ở Học từ bài đăng › Cài đặt): "${main.name}", folderId \`${main.id}\`, đường dẫn \`${main.absPath}\`. Mọi kết quả, bản thảo, bản chuẩn bị video ghi vào đây qua công cụ MCP; dùng đúng folderId này cho brain://<folderId>/…`
      : `- Brain chính: ${folder ? `"${folder}" (không còn trong Kho kiến thức)` : 'CHƯA CHỌN'} — bản thảo chỉ lưu trong AIOS; nhắc chủ chọn ở Học từ bài đăng › Cài đặt. Không tự chọn thay chủ.`,
    ...(skillsDir && fs.existsSync(path.join(skillsDir, 'README.md')) ? [`- Kho skill (bản sao để quản lý): \`${skillsDir}\`, danh mục ở README.md. GenBot vẫn nạp skill từ nơi gốc.`] : []),
    `- Các folder khác trong Kho kiến thức (chỉ đọc tham khảo trừ khi chủ bảo): ${folders.filter((f) => f.id !== folder).map((f) => `"${f.name}" (\`${f.id}\`, ${f.absPath})`).join('; ') || 'không có'}`,
    `- Kho nội dung: ${c.contents} nội dung, ${c.published} đã đăng`,
    `- Kênh đang bật: ${await count(ctx, 'SELECT COUNT(*) AS n FROM mkt_channels WHERE enabled = 1')} (đăng được: ${await count(ctx, 'SELECT COUNT(*) AS n FROM mkt_channels WHERE enabled = 1 AND can_publish = 1')})`,
    `- Bài đã đồng bộ: ${await count(ctx, "SELECT COUNT(*) AS n FROM mkt_posts WHERE status = 'published'")}; hook trong kho Dream 100: ${await count(ctx, 'SELECT COUNT(*) AS n FROM dream_hooks')}; ý tưởng chờ: ${await count(ctx, "SELECT COUNT(*) AS n FROM dream_ideas WHERE status IN ('inbox','shortlist')")}`,
  ].join('\n');
  const parts: Record<Exclude<Area, 'all'>, string> = { marketing: MARKETING, sales: SALES, spa: SPA, knowledge: KNOWLEDGE, genbot: GENBOT };
  const body = area === 'all' ? Object.values(parts) : [parts[area]];
  return [OVERVIEW, live, ...body].join('\n\n');
}
