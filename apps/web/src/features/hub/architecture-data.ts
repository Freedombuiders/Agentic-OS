// Founder Agentic OS architecture diagram. Departments / mock agents / platforms / servers live here.
// Real GenBot bots are mapped onto departments by assignDept(); mock agents fill each department up ("Sample").
import { BRAIN_AREAS } from '@aios/shared'
import type { GenbotBot } from '@/features/genbot/bots-api'
import type { OsTemplate } from './os-template'

export type DeptId = 'sales' | 'marketing' | 'ads' | 'finance' | 'ops' | 'ceo' | 'spa'

export const PLATFORMS = ['zalo', 'facebook', 'messenger', 'tiktok', 'shopee', 'lazada', 'youtube', 'insta', 'gads', 'meta', 'gmail', 'sheet', 'misa', 'kiotviet', 'ghn', 'momo']

export const SYSTEM_OF_RECORD = ['zalo', 'sheet', 'misa', 'shopee', 'kiotviet', 'ghn']
export const OWNER_INPUT = ['zalo', 'tg', 'gmail', 'facebook', 'user']
export const KNOWLEDGE_PATHS = ['/customers', '/products', '/pricing', '/scripts', '/brand', '/orders', '/reports', '/sop']
export const CENTER_APPS = ['zalo', 'meta', 'misa', 'shopee']

// SQL half of the DATA column. Row counts are sample numbers.
export const SQL_DB = {
  label: 'SQL · aios.db',
  file: 'aios.db',
  stat: 'SQLite',
  tables: [
    { name: 'customers', n: '1,284' },
    { name: 'orders', n: '3,906' },
    { name: 'conversations', n: '8,412' },
    { name: 'content', n: '642' },
    { name: 'ledger', n: '5,230' },
    { name: 'agent_tasks', n: '977' },
  ],
}
export const BRAIN_LABEL = 'Brain · Obsidian vault'
// Fallback when the brain API is not reachable.
export const BRAIN_FALLBACK_FOLDERS: string[] = Object.values(BRAIN_AREAS)

export const ERRORS = [
  { label: 'spend', labelVi: 'chi tiêu', icon: 'momo' },
  { label: 'usage', labelVi: 'mức dùng', icon: 'alert' },
  { label: 'approvals', labelVi: 'chờ duyệt', icon: 'tg' },
]

export const SERVERS = [
  { title: 'GenBot', titleVi: 'GenBot', rows: ['bots.run', 'chat.stream', 'live.call'], count: true },
  { title: 'AIOS MCP hub', titleVi: 'AIOS MCP Hub', rows: ['crm.lookup', 'brain.search', 'tasks.queue'] },
  { title: 'Google Flow', titleVi: 'Google Flow', rows: ['image.gen', 'video.gen', 'flow.status'] },
  { title: 'Zalo gateway', titleVi: 'Cổng Zalo', rows: ['inbox.poll', 'msg.send', 'typing.set'] },
]

export type MockAgent = { name: string; nameVi?: string; desc: string; descVi?: string; icons: [string, string] }
export type Dept = {
  id: DeptId; title: string; vi: string; tagline: string; taglineVi?: string; mock: MockAgent[]
  /** Phòng chỉ áp dụng cho một mảng kinh doanh (hiện nhãn "Riêng cho spa" và link tới màn quản lý). */
  scope?: { label: string; labelVi: string; to: string }
}

export const DEPTS: Dept[] = [
  {
    id: 'sales', title: 'Sales & Zalo Care', vi: 'Kinh doanh & CSKH',
    tagline: 'Answers customers on Zalo and closes orders',
    taglineVi: 'Trả lời khách hàng trên Zalo và chốt đơn tự động',
    mock: [
      { name: 'Order Confirmer', nameVi: 'Xác nhận đơn hàng', desc: 'Confirms address, size and price by Zalo', descVi: 'Xác nhận địa chỉ, size và giá qua Zalo', icons: ['zalo', 'cart'] },
      { name: 'COD Follow-up', nameVi: 'Nhắc đơn COD', desc: 'Calls back unconfirmed COD orders', descVi: 'Gọi xác nhận các đơn COD chưa phản hồi', icons: ['zalo', 'ghn'] },
      { name: 'Lead Qualifier', nameVi: 'Lọc khách tiềm năng', desc: 'Scores new leads hot, warm or cold', descVi: 'Chấm điểm lead mới: nóng, ấm hay lạnh', icons: ['messenger', 'sheet'] },
      { name: 'Review Replier', nameVi: 'Trả lời đánh giá', desc: 'Replies to reviews in your tone', descVi: 'Trả lời đánh giá đúng giọng điệu thương hiệu', icons: ['shopee', 'star'] },
      { name: 'Upsell Suggester', nameVi: 'Gợi ý mua thêm', desc: 'Suggests a combo before checkout', descVi: 'Đề xuất combo phù hợp trước khi chốt đơn', icons: ['zalo', 'spark'] },
      { name: 'Re-engage Sender', nameVi: 'Chăm lại khách cũ', desc: 'Wakes up customers silent for 30 days', descVi: 'Nhắn gợi nhớ khách im lặng quá 30 ngày', icons: ['zalo', 'user'] },
    ],
  },
  {
    id: 'marketing', title: 'Marketing & Content', vi: 'Marketing & Nội dung',
    tagline: 'TikTok, Facebook, YouTube content and video',
    taglineVi: 'Sản xuất nội dung & video cho TikTok, Facebook, YouTube',
    mock: [
      { name: 'Dream 100 Watcher', nameVi: 'Theo dõi Dream 100', desc: 'Tracks top creators in your niche', descVi: 'Theo dõi các nhà sáng tạo hàng đầu trong ngành', icons: ['tiktok', 'trend'] },
      { name: 'Livestream Script Writer', nameVi: 'Viết kịch bản live', desc: 'Writes a run-of-show for each live', descVi: 'Soạn khung kịch bản chi tiết cho từng phiên live', icons: ['tiktok', 'doc'] },
      { name: 'Caption Cutter', nameVi: 'Cắt clip & phụ đề', desc: 'Captions and cuts for Reels and Shorts', descVi: 'Cắt ghép và chèn phụ đề cho Reels, Shorts', icons: ['capcut', 'youtube'] },
      { name: 'Post Scheduler', nameVi: 'Lên lịch đăng bài', desc: 'Queues posts on Facebook and Instagram', descVi: 'Xếp lịch đăng bài trên Facebook và Instagram', icons: ['facebook', 'insta'] },
      { name: 'Hook Writer', nameVi: 'Viết câu mở đầu', desc: 'Writes 10 hooks per idea', descVi: 'Viết 10 hook thu hút cho mỗi ý tưởng', icons: ['tiktok', 'spark'] },
      { name: 'Comment Replier', nameVi: 'Trả lời bình luận', desc: 'Answers comments with the right link', descVi: 'Trả lời bình luận kèm đúng đường dẫn sản phẩm', icons: ['facebook', 'messenger'] },
    ],
  },
  {
    id: 'ads', title: 'Ads', vi: 'Quảng cáo',
    tagline: 'Meta, TikTok and Google ads, watched daily',
    taglineVi: 'Theo dõi quảng cáo Meta, TikTok và Google hằng ngày',
    mock: [
      { name: 'Meta Launcher', nameVi: 'Chạy quảng cáo Meta', desc: 'Builds Facebook and Instagram campaigns', descVi: 'Tạo chiến dịch quảng cáo Facebook & Instagram', icons: ['meta', 'insta'] },
      { name: 'TikTok Ads Pusher', nameVi: 'Đẩy TikTok Spark Ads', desc: 'Boosts winning posts as Spark Ads', descVi: 'Đẩy các video hiệu quả thành Spark Ads', icons: ['tiktok', 'spark'] },
      { name: 'Search Ads Writer', nameVi: 'Viết Google Ads', desc: 'Google Ads copy and keywords', descVi: 'Viết mẫu quảng cáo và bộ từ khoá Google Ads', icons: ['gads', 'doc'] },
      { name: 'Budget Guard', nameVi: 'Gác ngân sách', desc: 'Pauses ads that burn spend', descVi: 'Tự động tạm dừng quảng cáo đốt tiền không ra đơn', icons: ['pause', 'meta'] },
      { name: 'Creative Rotator', nameVi: 'Xoay vòng nội dung', desc: 'Swaps tired creatives for fresh ones', descVi: 'Thay thế mẫu quảng cáo bão hoà bằng mẫu mới', icons: ['meta', 'film'] },
      { name: 'ROAS Reporter', nameVi: 'Báo cáo ROAS', desc: 'Daily ROAS per channel to Sheets', descVi: 'Cập nhật ROAS từng kênh vào Google Sheets mỗi ngày', icons: ['gads', 'sheet'] },
    ],
  },
  {
    id: 'finance', title: 'Finance & Accounting', vi: 'Kế toán & Tài chính',
    tagline: 'Debts, cash in and out, invoices and tax',
    taglineVi: 'Công nợ, dòng tiền thu chi, hoá đơn và thuế',
    mock: [
      { name: 'Invoice Matcher', nameVi: 'Đối chiếu hoá đơn', desc: 'Matches invoices to payments in MISA', descVi: 'Khớp hoá đơn với giao dịch thanh toán trên MISA', icons: ['misa', 'doc'] },
      { name: 'Debt Reminder', nameVi: 'Nhắc công nợ', desc: 'Nudges customers with overdue debt', descVi: 'Nhắn nhắc khéo khách có công nợ quá hạn', icons: ['zalo', 'alert'] },
      { name: 'Cash Logger', nameVi: 'Ghi sổ thu chi', desc: 'Logs MoMo and bank transfers daily', descVi: 'Ghi nhận giao dịch MoMo và chuyển khoản mỗi ngày', icons: ['momo', 'sheet'] },
      { name: 'VAT Prep', nameVi: 'Chuẩn bị thuế GTGT', desc: 'Prepares monthly tax figures', descVi: 'Tổng hợp số liệu kê khai thuế hàng tháng', icons: ['misa', 'bars'] },
      { name: 'Expense Sorter', nameVi: 'Phân loại chi phí', desc: 'Sorts receipts into categories', descVi: 'Phân loại chứng từ chi phí theo từng hạng mục', icons: ['gmail', 'doc'] },
      { name: 'Payout Checker', nameVi: 'Kiểm tra đối soát sàn', desc: 'Checks Shopee and Lazada payouts', descVi: 'Đối soát tiền về từ Shopee và Lazada', icons: ['shopee', 'lazada'] },
    ],
  },
  {
    id: 'ops', title: 'Operations & Orders', vi: 'Vận hành & Đơn hàng',
    tagline: 'Orders, stock and delivery across every channel',
    taglineVi: 'Đơn hàng, tồn kho và giao vận đồng bộ đa kênh',
    mock: [
      { name: 'Order Syncer', nameVi: 'Đồng bộ đơn hàng', desc: 'Pulls Shopee, Lazada, TikTok Shop orders', descVi: 'Kéo đơn tự động từ Shopee, Lazada, TikTok Shop', icons: ['shopee', 'lazada'] },
      { name: 'Stock Watcher', nameVi: 'Cảnh báo tồn kho', desc: 'Warns before an item runs out', descVi: 'Cảnh báo sớm trước khi sản phẩm sắp hết hàng', icons: ['kiotviet', 'box'] },
      { name: 'Shipping Booker', nameVi: 'Đặt đơn vận chuyển', desc: 'Books GHN and GHTK pickups', descVi: 'Tạo đơn lấy hàng tự động qua GHN và GHTK', icons: ['ghn', 'box'] },
      { name: 'Shopee Listing Writer', nameVi: 'Viết mô tả Shopee', desc: 'Writes titles and descriptions', descVi: 'Viết tiêu đề chuẩn SEO và mô tả sản phẩm', icons: ['shopee', 'doc'] },
      { name: 'Return Handler', nameVi: 'Xử lý đổi trả', desc: 'Handles returns and refunds', descVi: 'Tiếp nhận và xử lý yêu cầu đổi trả, hoàn tiền', icons: ['lazada', 'alert'] },
      { name: 'Delivery Tracker', nameVi: 'Theo dõi giao hàng', desc: 'Tells customers where the parcel is', descVi: 'Cập nhật hành trình kiện hàng cho khách qua Zalo', icons: ['ghn', 'zalo'] },
    ],
  },
  {
    id: 'ceo', title: 'CEO Office', vi: 'Văn phòng CEO',
    tagline: 'Reports, KPIs, calendar and Jarvis',
    taglineVi: 'Báo cáo, KPI, lịch trình và trợ lý Jarvis',
    mock: [
      { name: 'Daily KPI Reporter', nameVi: 'Báo cáo KPI mỗi sáng', desc: 'One-page KPI summary at 7:00', descVi: 'Gửi bảng tóm tắt KPI 1 trang lúc 7:00 sáng', icons: ['sheet', 'bars'] },
      { name: 'Weekly Reviewer', nameVi: 'Tổng kết tuần', desc: 'What worked, what to fix next week', descVi: 'Đánh giá việc hiệu quả và điểm cần sửa tuần tới', icons: ['doc', 'trend'] },
      { name: 'Calendar Keeper', nameVi: 'Quản lý lịch họp', desc: 'Books meetings and sends reminders', descVi: 'Sắp xếp lịch hẹn và gửi nhắc lịch tự động', icons: ['gmail', 'user'] },
      { name: 'Approval Router', nameVi: 'Điều phối phê duyệt', desc: 'Sends decisions to you on Zalo or Telegram', descVi: 'Gửi yêu cầu cần duyệt tới Zalo hoặc Telegram của bạn', icons: ['tg', 'tick'] },
      { name: 'Inbox Triage', nameVi: 'Phân loại hộp thư', desc: 'Sorts Gmail into act, read, ignore', descVi: 'Phân loại Gmail theo cần xử lý, cần đọc, bỏ qua', icons: ['gmail', 'spark'] },
    ],
  },
  {
    id: 'spa', title: 'Lenxy Spa', vi: 'Lenxy Spa',
    tagline: '14 bots for the SMP clinic only, from sales to operations',
    taglineVi: '14 bot chỉ phục vụ phòng khám SMP, từ sale đến vận hành',
    scope: { label: 'Spa only', labelVi: 'Riêng cho spa', to: '/spa/bots' },
    mock: [
      { name: 'Morning report', nameVi: 'Báo cáo sáng', desc: 'Revenue, debt, today\'s schedule at 7:30', descVi: 'Doanh thu, công nợ, lịch hôm nay lúc 7:30', icons: ['bars', 'sheet'] },
      { name: 'Schedule coordinator', nameVi: 'Điều phối lịch', desc: 'Technician load, unconfirmed bookings', descVi: 'Lịch theo KTV, lịch chưa xác nhận', icons: ['user', 'tick'] },
      { name: 'Aftercare', nameVi: 'Chăm sóc sau buổi', desc: 'Day 1, 3, 7 check-ins after SMP', descVi: 'Hỏi thăm ngày 1, 3, 7 sau buổi SMP', icons: ['zalo', 'user'] },
      { name: 'SMP consultant', nameVi: 'Tư vấn viên SMP', desc: 'Answers new enquiries with real prices', descVi: 'Trả lời khách mới, báo giá đúng bảng giá', icons: ['zalo', 'messenger'] },
      { name: 'Win-back', nameVi: 'Gọi khách cũ quay lại', desc: 'Unused sessions and lapsed customers', descVi: 'Thẻ còn buổi, khách lâu chưa quay lại', icons: ['zalo', 'spark'] },
      { name: 'Data checker', nameVi: 'Soát dữ liệu', desc: 'Finds data-entry mistakes nightly', descVi: 'Soát lỗi nhập liệu mỗi tối', icons: ['sqlite', 'alert'] },
    ],
  },
]

export const OBSERVABILITY = ['sheet', 'gads', 'meta', 'tiktok', 'shopee', 'sqlite', 'globe']
export const HANDOFF = [
  { title: 'You', titleVi: 'Bạn', sub: 'Approve', subVi: 'Phê duyệt', icons: ['zalo', 'tg'] },
  { title: 'Your customers', titleVi: 'Khách hàng', sub: '', icons: ['zalo', 'messenger'] },
  { title: 'Platforms', titleVi: 'Nền tảng', sub: '', icons: ['shopee', 'meta'] },
]

export const STATUS = {
  command: '$ founder status --live',
  rows: [
    { k: 'bots online', kVi: 'bot đang chạy', v: '—' },
    { k: 'bot runs (7d)', kVi: 'lượt chạy bot (7 ngày)', v: '—' },
    { k: 'zalo need reply', kVi: 'zalo cần trả lời', v: '—' },
    { k: 'social views (7d)', kVi: 'lượt xem MXH (7 ngày)', v: '—' },
    { k: 'brain notes', kVi: 'ghi chú Brain', v: '—' },
    { k: 'needs your review', kVi: 'cần bạn xử lý', v: '—' },
  ],
}

export const INTERRUPTS: { label: string; labelVi?: string; icons: [string, string] }[] = [
  { label: 'Customer Asks for Discount', labelVi: 'Khách xin giảm giá thêm', icons: ['zalo', 'user'] },
  { label: 'Big Order Needs Approval', labelVi: 'Đơn lớn cần duyệt', icons: ['shopee', 'user'] },
  { label: 'Bad Review', labelVi: 'Đánh giá xấu', icons: ['star', 'user'] },
  { label: 'Ad Spend Over Budget', labelVi: 'Quảng cáo vượt ngân sách', icons: ['meta', 'user'] },
  { label: 'Invoice Mismatch', labelVi: 'Lệch đối chiếu hoá đơn', icons: ['misa', 'user'] },
  { label: 'Stock Running Out', labelVi: 'Hàng sắp hết tồn kho', icons: ['box', 'user'] },
  { label: 'Zalo Account Locked', labelVi: 'Tài khoản Zalo bị khoá', icons: ['zalo', 'user'] },
  { label: 'New Lead from Ads', labelVi: 'Khách mới từ quảng cáo', icons: ['facebook', 'user'] },
]

// ---- real GenBot bots -> departments ----
const RULES: [DeptId, RegExp][] = [
  ['ceo', /jarvis|ceo|10xos|bao-cao|bao cao|kpi/],
  ['finance', /ke-toan|accounting|misa|cong-no|thu-chi|hoa-don|thue/],
  ['ads', /\bads\b|-ads|ads-|quang-cao/],
  ['sales', /zalo|cskh|ban-hang|crm|cham-soc|sale/],
  ['ops', /don-hang|order|kho(?!-canh)|ship|web-builder|van-hanh/],
  ['marketing', /video|studio|clone|content|kich-ban|mkt|bds|reel|edit|flow|y-tuong|dang-da/],
]

/** Department GenBot của đội Lenxy Spa (khớp SPA_BOT_SECTION ở @aios/shared). */
const SPA_SECTION = 'lenxy-spa'

export function assignDept(bot: Pick<GenbotBot, 'name' | 'section' | 'description'>): DeptId {
  // Bot của đội spa luôn về phòng Lenxy Spa, kể cả khi tên trùng luật của phòng chung (bao-cao, cong-no, kho…).
  if (bot.section === SPA_SECTION || bot.name.toLowerCase().startsWith(`${SPA_SECTION}-`)) return 'spa'
  const hay = `${bot.name} ${bot.section ?? ''}`.toLowerCase()
  for (const [id, re] of RULES) if (re.test(hay)) return id
  const d = (bot.description ?? '').toLowerCase()
  for (const [id, re] of RULES) if (re.test(d)) return id
  return 'marketing'
}

export type DiagramAgent =
  | { kind: 'real'; id: string; name: string; desc: string; color: string | null; live: boolean }
  | { kind: 'mock'; name: string; nameVi?: string; desc: string; descVi?: string; icons: [string, string] }
  | { kind: 'more'; n: number }

export const MAX_AGENTS = 7
export const MIN_AGENTS = 6

/** Real bots first (live first), then Sample agents up to MIN_AGENTS; overflow collapses into "+N more". */
export function buildDept(dept: Dept, bots: GenbotBot[]): DiagramAgent[] {
  const real = bots
    .filter((b) => assignDept(b) === dept.id)
    .sort((a, b) => Number(b.botApi === 'on' || b.linked) - Number(a.botApi === 'on' || a.linked))
    .map<DiagramAgent>((b) => ({
      kind: 'real', id: b.id, name: b.name, desc: (b.description || '').replace(/\s+/g, ' '), color: b.color,
      live: b.botApi === 'on' || b.linked,
    }))
  if (real.length > MAX_AGENTS) return [...real.slice(0, MAX_AGENTS - 1), { kind: 'more', n: real.length - (MAX_AGENTS - 1) }]
  const out: DiagramAgent[] = [...real]
  for (const m of dept.mock) {
    if (out.length >= Math.max(MIN_AGENTS, real.length)) break
    out.push({ kind: 'mock', ...m })
  }
  return out
}

// ---- the live template (real GenBot bots + real Brain fill it in the card) ----

export const FOUNDER: OsTemplate = {
  id: 'founder',
  name: 'Founder Agentic OS',
  nameVi: 'Founder Agentic OS',
  industry: 'Vietnamese SME (live)',
  industryVi: 'Doanh nghiệp nhỏ Việt Nam (đang chạy)',
  region: 'vn',
  category: 'Retail & E-commerce',
  headline: 'How {n} AI agents run your whole business',
  headlineVi: 'Cách {n} AI agent vận hành toàn bộ doanh nghiệp của bạn',
  pitch: 'Your real setup: GenBot agents in six shared departments plus the spa-only Lenxy Spa team, Zalo first, data in SQL + the Brain vault.',
  pitchVi: 'Hệ thống thật của bạn: đội ngũ bot GenBot chia theo 6 phòng ban chung và đội riêng Lenxy Spa, ưu tiên Zalo, dữ liệu lưu tại SQL + kho Brain.',
  live: true,
  platforms: PLATFORMS,
  systemOfRecord: SYSTEM_OF_RECORD,
  ownerInput: OWNER_INPUT,
  knowledgePaths: KNOWLEDGE_PATHS,
  centerApps: CENTER_APPS,
  sql: { file: SQL_DB.file, tables: SQL_DB.tables },
  brain: { vault: 'Brain vault', vaultVi: 'Kho Brain', notes: '', folders: BRAIN_FALLBACK_FOLDERS },
  errors: ERRORS,
  servers: SERVERS,
  depts: DEPTS.map((d) => ({ id: d.id, title: d.title, vi: d.vi, tagline: d.tagline, taglineVi: d.taglineVi, scope: d.scope, count: d.mock.length, agents: d.mock })),
  observability: OBSERVABILITY,
  handoff: HANDOFF,
  status: STATUS,
  interrupts: INTERRUPTS,
}
