// Bluewind Agentic OS architecture diagram (gốc: Founder Agentic OS). Departments / mock agents / platforms / servers live here.
// Real GenBot bots are mapped onto departments by assignDept(); mock agents fill each department up ("Sample").
import { BRAIN_AREAS } from '@aios/shared'
import type { GenbotBot } from '@/features/genbot/bots-api'
import type { OsTemplate } from './os-template'

export type DeptId = 'sales' | 'marketing' | 'ads' | 'finance' | 'ops' | 'ceo'

export const PLATFORMS = ['zalo', 'tiktok', 'shopee', 'lazada', 'facebook', 'messenger', 'insta', 'youtube', 'meta', 'gads', 'gmail', 'sheet', 'misa', 'ghn', 'momo', 'kiotviet']

export const SYSTEM_OF_RECORD = ['tiktok', 'shopee', 'lazada', 'zalo', 'ghn', 'sheet']
export const OWNER_INPUT = ['zalo', 'tg', 'gmail', 'facebook', 'user']
export const KNOWLEDGE_PATHS = ['/customers', '/products', '/pricing', '/scripts', '/brand', '/orders', '/reports', '/sop']
export const CENTER_APPS = ['zalo', 'tiktok', 'shopee', 'lazada']

// SQL half of the DATA column. Row counts are sample numbers.
export const SQL_DB = {
  label: 'SQL · aios.db',
  file: 'aios.db',
  stat: 'SQLite',
  tables: [
    { name: 'crm_contacts', n: '—' },
    { name: 'com_orders', n: '—' },
    { name: 'com_skus', n: '12' },
    { name: 'zalo_messages', n: '—' },
    { name: 'content', n: '—' },
    { name: 'agent_tasks', n: '—' },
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
export type Dept = { id: DeptId; title: string; vi: string; tagline: string; taglineVi?: string; mock: MockAgent[] }

// [BW] Đội Wind của Bluewind (12 agent) chia vào 6 phòng; bot GenBot thật được xếp lên trước.
export const DEPTS: Dept[] = [
  {
    id: 'sales', title: 'Sales & Customer Care', vi: 'Bán hàng & CSKH',
    tagline: 'Zalo OA + personal Zalo, size advice, closing orders',
    taglineVi: 'Zalo OA + Zalo cá nhân, tư vấn size, chốt đơn',
    mock: [
      { name: 'Wind Care', nameVi: 'Wind Care', desc: 'Answers Zalo/Messenger, Fit Guarantee size advice', descVi: 'CSKH Zalo/Messenger, tư vấn size Fit Guarantee', icons: ['zalo', 'messenger'] },
      { name: 'Wind Live', nameVi: 'Wind Live', desc: 'Livestream scripts and schedule', descVi: 'Kịch bản & lịch livestream TikTok/Shopee', icons: ['tiktok', 'shopee'] },
      { name: 'Wind Affiliate', nameVi: 'Wind Affiliate', desc: 'Finds KOCs, sends briefs, checks captions', descVi: 'Tìm KOC, gửi brief, kiểm caption trước khi đăng', icons: ['tiktok', 'user'] },
      { name: 'COD Confirmer', nameVi: 'Xác nhận đơn COD', desc: 'Confirms size, colour, address before shipping', descVi: 'Xác nhận size, màu, địa chỉ trước khi giao', icons: ['zalo', 'cart'] },
      { name: 'Review Replier', nameVi: 'Trả lời đánh giá sàn', desc: 'Replies to Shopee/TikTok reviews on-brand', descVi: 'Trả lời đánh giá Shopee/TikTok đúng giọng Bluewind', icons: ['shopee', 'star'] },
      { name: 'Re-engage Sender', nameVi: 'Chăm lại khách cũ', desc: 'Saves size, suggests the next pair', descVi: 'Lưu size đã mua, gợi ý đôi tiếp theo', icons: ['zalo', 'user'] },
    ],
  },
  {
    id: 'marketing', title: 'Content & Video', vi: 'Nội dung & Video',
    tagline: '5 pillars, 40–60s videos, Brand Guard before posting',
    taglineVi: '5 trụ nội dung, video 40–60s, Brand Guard trước khi đăng',
    mock: [
      { name: 'Wind Radar', nameVi: 'Wind Radar', desc: 'Scans Dream 100, scores winning videos daily', descVi: 'Quét Dream 100, chấm video win mỗi sáng', icons: ['tiktok', 'trend'] },
      { name: 'Wind Script', nameVi: 'Wind Script', desc: '5-scene scripts on the 5 pillars', descVi: 'Kịch bản 5 cảnh theo 5 trụ nội dung', icons: ['doc', 'spark'] },
      { name: 'Wind Studio', nameVi: 'Wind Studio', desc: '7-block prompts with product lock, renders', descVi: 'Prompt 7 khối khoá sản phẩm, render, nối final', icons: ['film', 'youtube'] },
      { name: 'Wind QC', nameVi: 'Wind QC', desc: '3-layer QC: product, captions, audio', descVi: 'Kiểm 3 lớp: sản phẩm, phụ đề, âm thanh', icons: ['tick', 'film'] },
      { name: 'Wind Brain', nameVi: 'Wind Brain', desc: 'Brand Guard: blocks R1–R7 violations', descVi: 'Brand Guard: chặn vi phạm quy tắc R1–R7', icons: ['doc', 'alert'] },
      { name: 'Hook Writer', nameVi: 'Viết hook tôn dáng', desc: '10 hooks per idea, no body-shaming', descVi: '10 hook mỗi ý tưởng, không body-shaming', icons: ['tiktok', 'spark'] },
    ],
  },
  {
    id: 'ads', title: 'Ads', vi: 'Quảng cáo',
    tagline: 'TikTok, Meta, Shopee ads, watched every 2 hours',
    taglineVi: 'TikTok, Meta, Shopee Ads, theo dõi mỗi 2 giờ',
    mock: [
      { name: 'Wind Ads', nameVi: 'Wind Ads', desc: 'Launches camps, tests creatives, scales winners', descVi: 'Lên camp, test creative, scale mẫu thắng', icons: ['tiktok', 'meta'] },
      { name: 'Spark Ads Pusher', nameVi: 'Đẩy Spark Ads', desc: 'Boosts Before/After winners', descVi: 'Đẩy video Before/After hiệu quả thành Spark Ads', icons: ['tiktok', 'spark'] },
      { name: 'Shopee Ads Bidder', nameVi: 'Đấu giá Shopee Ads', desc: 'Keyword bids for German Trainer', descVi: 'Đặt giá từ khoá cho German Trainer', icons: ['shopee', 'bars'] },
      { name: 'Budget Guard', nameVi: 'Gác ngân sách', desc: 'Pauses ads that burn spend', descVi: 'Tạm dừng quảng cáo đốt tiền không ra đơn', icons: ['pause', 'meta'] },
      { name: 'Creative Rotator', nameVi: 'Xoay vòng creative', desc: 'Swaps tired creatives', descVi: 'Thay creative bão hoà bằng mẫu mới', icons: ['meta', 'film'] },
      { name: 'ROAS Reporter', nameVi: 'Báo cáo ROAS', desc: 'Daily ROAS per channel', descVi: 'ROAS từng kênh mỗi ngày', icons: ['gads', 'sheet'] },
    ],
  },
  {
    id: 'finance', title: 'Finance & Accounting', vi: 'Kế toán & Tài chính',
    tagline: 'Marketplace payouts, COD, cash in and out, tax',
    taglineVi: 'Đối soát sàn, tiền COD, thu chi, thuế',
    mock: [
      { name: 'Payout Checker', nameVi: 'Đối soát tiền sàn', desc: 'Checks TikTok Shop, Shopee, Lazada payouts', descVi: 'Đối soát tiền về từ TikTok Shop, Shopee, Lazada', icons: ['shopee', 'lazada'] },
      { name: 'COD Reconciler', nameVi: 'Đối soát COD', desc: 'Matches COD with carrier statements', descVi: 'Khớp tiền COD với bảng kê đơn vị vận chuyển', icons: ['ghn', 'sheet'] },
      { name: 'Cash Logger', nameVi: 'Ghi sổ thu chi', desc: 'Logs MoMo and bank transfers daily', descVi: 'Ghi giao dịch MoMo và chuyển khoản mỗi ngày', icons: ['momo', 'sheet'] },
      { name: 'Margin Watcher', nameVi: 'Theo dõi biên lãi', desc: 'Margin per pair after fees and ads', descVi: 'Lãi mỗi đôi sau phí sàn và quảng cáo', icons: ['bars', 'trend'] },
      { name: 'VAT Prep', nameVi: 'Chuẩn bị thuế', desc: 'Prepares monthly tax figures', descVi: 'Tổng hợp số liệu kê khai thuế hằng tháng', icons: ['misa', 'bars'] },
    ],
  },
  {
    id: 'ops', title: 'Orders & Stock', vi: 'Đơn hàng & Tồn kho',
    tagline: 'Orders from every marketplace, stock by size 35–40',
    taglineVi: 'Đơn từ mọi sàn, tồn kho theo size 35–40',
    mock: [
      { name: 'Wind Shop', nameVi: 'Wind Shop', desc: 'Syncs TikTok Shop / Shopee / Lazada + POS', descVi: 'Đồng bộ TikTok Shop / Shopee / Lazada + POS', icons: ['shopee', 'lazada'] },
      { name: 'Size Stock Watcher', nameVi: 'Canh tồn theo size', desc: 'Warns before a size runs out', descVi: 'Cảnh báo trước khi một size hết hàng', icons: ['box', 'alert'] },
      { name: 'Shipping Booker', nameVi: 'Đặt đơn vận chuyển', desc: 'Books GHN/GHTK pickups', descVi: 'Tạo đơn lấy hàng GHN/GHTK', icons: ['ghn', 'box'] },
      { name: 'Exchange Handler', nameVi: 'Xử lý đổi size', desc: 'Fit Guarantee: first size swap in 7 days', descVi: 'Fit Guarantee: đổi size lần đầu trong 7 ngày', icons: ['zalo', 'box'] },
      { name: 'Listing Writer', nameVi: 'Viết mô tả sàn', desc: 'Titles and descriptions, R1–R7 checked', descVi: 'Tiêu đề, mô tả sản phẩm đã qua R1–R7', icons: ['shopee', 'doc'] },
      { name: 'Delivery Tracker', nameVi: 'Báo hành trình đơn', desc: 'Tells customers where the parcel is', descVi: 'Báo khách đơn đang ở đâu qua Zalo', icons: ['ghn', 'zalo'] },
    ],
  },
  {
    id: 'ceo', title: 'CEO Office', vi: 'Văn phòng CEO',
    tagline: 'Wind Conductor routes work, Wind Report at 08:00 & 21:00',
    taglineVi: 'Wind Conductor điều phối, Wind Report báo cáo 08:00 & 21:00',
    mock: [
      { name: 'Wind Conductor', nameVi: 'Wind Conductor', desc: 'Routes work to the whole Wind team', descVi: 'Điều phối, giao việc cho cả đội Wind', icons: ['tick', 'user'] },
      { name: 'Wind Report', nameVi: 'Wind Report', desc: 'Morning & evening report for the CEO', descVi: 'Báo cáo sáng/tối: doanh thu, video, ads', icons: ['sheet', 'bars'] },
      { name: 'Approval Router', nameVi: 'Điều phối phê duyệt', desc: 'Sends decisions to you on Zalo or Telegram', descVi: 'Gửi việc cần duyệt tới Zalo hoặc Telegram', icons: ['tg', 'tick'] },
      { name: 'Weekly Reviewer', nameVi: 'Tổng kết tuần', desc: 'What sold, what to fix next week', descVi: 'Bán gì tốt, tuần tới sửa gì', icons: ['doc', 'trend'] },
      { name: 'Inbox Triage', nameVi: 'Phân loại hộp thư', desc: 'Sorts Gmail into act, read, ignore', descVi: 'Phân loại Gmail: cần xử lý, cần đọc, bỏ qua', icons: ['gmail', 'spark'] },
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
  command: '$ bluewind status --live',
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
  { label: 'A Size Running Out', labelVi: 'Một size sắp hết hàng', icons: ['box', 'user'] },
  { label: 'Brand Guard Blocked a Caption', labelVi: 'Brand Guard chặn caption', icons: ['alert', 'user'] },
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

export function assignDept(bot: Pick<GenbotBot, 'name' | 'section' | 'description'>): DeptId {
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
  name: 'Bluewind Agentic OS',
  nameVi: 'Bluewind Agentic OS',
  industry: 'Women\'s footwear · Bluewind (live)',
  industryVi: 'Giày nữ thời trang · Bluewind (đang chạy)',
  region: 'vn',
  category: 'Retail & E-commerce',
  headline: 'How {n} AI agents run your whole business',
  headlineVi: 'Cách {n} AI agent vận hành toàn bộ doanh nghiệp của bạn',
  pitch: 'The Wind team: GenBot agents in six departments, orders from every marketplace, Zalo OA care, Brand Guard on every word.',
  pitchVi: 'Đội Wind: bot GenBot chia 6 phòng, đơn từ mọi sàn, chăm sóc khách qua Zalo OA, Brand Guard kiểm từng câu chữ.',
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
  depts: DEPTS.map((d) => ({ id: d.id, title: d.title, vi: d.vi, tagline: d.tagline, taglineVi: d.taglineVi, count: d.mock.length, agents: d.mock })),
  observability: OBSERVABILITY,
  handoff: HANDOFF,
  status: STATUS,
  interrupts: INTERRUPTS,
}
