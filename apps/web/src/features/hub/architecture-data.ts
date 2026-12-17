// Live OS map. Department assignments are inferred from GenBot metadata.
import { BRAIN_AREAS } from '@aios/shared'
import type { GenbotBot } from '@/features/genbot/bots-api'
import type { OsTemplate } from './os-template'

export type DeptId = 'sales' | 'marketing' | 'ads' | 'finance' | 'ops' | 'ceo' | 'spa' | 'other'

export const PLATFORMS = ['zalo', 'facebook', 'messenger', 'tiktok', 'youtube', 'insta', 'meta', 'linkedin']
export const SYSTEM_OF_RECORD = ['postgres']
export const OWNER_INPUT = ['globe', 'spark', 'user']
export const KNOWLEDGE_PATHS = ['Brain (.md)', 'data/cast/', 'data/studio/']
export const CENTER_APPS = ['postgres', 'obsidian', 'zalo', 'meta']

// Representative tables from the core PostgreSQL migrations. No synthetic row counts.
export const SQL_DB = {
  database: 'AIOS + Spa',
  tables: ['crm_contacts', 'mkt_channels', 'mkt_content', 'studio_jobs', 'bots', 'bot_runs'].map((name) => ({ name })),
}
// Fallback when the brain API is not reachable.
export const BRAIN_FALLBACK_FOLDERS: string[] = Object.values(BRAIN_AREAS)

export const ERRORS = [
  { label: 'spend', labelVi: 'chi tiêu', icon: 'momo' },
  { label: 'usage', labelVi: 'mức dùng', icon: 'alert' },
  { label: 'approvals', labelVi: 'chờ duyệt', icon: 'tg' },
]

export const SERVERS = [
  { title: 'GenBot', rows: ['Bot API', '/api/genbot/bots', '/api/agent-tasks'] },
  { title: 'AIOS Web & API', rows: ['React · Vite', 'Node.js · Hono', 'Kysely · pg'] },
  { title: 'AIOS MCP', rows: ['/api/mcp', 'system_map', 'studio_jobs_list'] },
  { title: 'Care & Studio', rows: ['Zalo · Pancake', 'Google Flow', 'Higgsfield · TopView'] },
]

export type Dept = {
  id: DeptId; title: string; vi: string; tagline: string; taglineVi?: string
  /** Phòng chỉ áp dụng cho một mảng kinh doanh (hiện nhãn "Riêng cho spa" và link tới màn quản lý). */
  scope?: { label: string; labelVi: string; to: string }
}

export const DEPTS: Dept[] = [
  {
    id: 'sales', title: 'Sales & Zalo Care', vi: 'Kinh doanh & CSKH',
    tagline: '/api/crm · /api/care',
  },
  {
    id: 'marketing', title: 'Marketing & Content', vi: 'Marketing & Nội dung',
    tagline: '/api/channels · /api/studio',
  },
  {
    id: 'ads', title: 'Ads', vi: 'Quảng cáo',
    tagline: '/api/marketing/ads/accounts',
  },
  {
    id: 'finance', title: 'Finance & Accounting', vi: 'Kế toán & Tài chính',
    tagline: '/api/accounting · /api/ke-toan',
  },
  {
    id: 'ops', title: 'Operations & Orders', vi: 'Vận hành & Đơn hàng',
    tagline: '/api/products · /api/agent-tasks',
  },
  {
    id: 'ceo', title: 'CEO Office', vi: 'Văn phòng CEO',
    tagline: '/api/jarvis · /api/mission-control',
  },
  {
    id: 'spa', title: 'Lenxy Spa', vi: 'Lenxy Spa',
    tagline: '/api/spa',
    scope: { label: 'Spa only', labelVi: 'Riêng cho spa', to: '/spa/bots' },
  },
  { id: 'other', title: 'Unassigned', vi: 'Chưa phân nhóm', tagline: '/api/genbot/bots' },
]

export const OBSERVABILITY = ['postgres', 'obsidian', 'zalo', 'meta', 'tiktok', 'youtube', 'insta']
export const HANDOFF = [
  { title: 'You', titleVi: 'Bạn', sub: 'Approve', subVi: 'Phê duyệt', icons: ['user', 'globe'] },
  { title: 'Your customers', titleVi: 'Khách hàng', sub: '', icons: ['zalo', 'messenger'] },
  { title: 'Platforms', titleVi: 'Nền tảng', sub: '', icons: ['youtube', 'meta'] },
]

export const STATUS = {
  command: 'Mission Control · 7d',
  rows: [
    { k: 'bots linked', kVi: 'bot đã liên kết', v: '—' },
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
  return 'other'
}

export type DiagramAgent =
  | { kind: 'real'; id: string; name: string; desc: string; color: string | null; live: boolean }
  | { kind: 'mock'; name: string; nameVi?: string; desc: string; descVi?: string; icons: [string, string] }
  | { kind: 'more'; n: number }

export const MAX_AGENTS = 7

export function buildDept(dept: Dept, bots: GenbotBot[]): DiagramAgent[] {
  const real = bots
    .filter((b) => assignDept(b) === dept.id)
    .sort((a, b) => Number(b.linked) - Number(a.linked))
    .map<DiagramAgent>((b) => ({
      kind: 'real', id: b.id, name: b.name, desc: (b.description || '').replace(/\s+/g, ' '), color: b.color,
      live: b.linked,
    }))
  if (real.length > MAX_AGENTS) return [...real.slice(0, MAX_AGENTS - 1), { kind: 'more', n: real.length - (MAX_AGENTS - 1) }]
  return real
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
  headline: 'AIOS architecture · GenBot ({n})',
  headlineVi: 'Kiến trúc AIOS · {n} bot GenBot',
  pitch: 'AIOS and Spa share PostgreSQL. Brain stores Markdown notes. GenBot uses MCP to access AIOS tools.',
  pitchVi: 'AIOS và Spa dùng chung PostgreSQL. Brain lưu ghi chú Markdown. GenBot gọi công cụ AIOS qua MCP.',
  live: true,
  platforms: PLATFORMS,
  systemOfRecord: SYSTEM_OF_RECORD,
  ownerInput: OWNER_INPUT,
  knowledgePaths: KNOWLEDGE_PATHS,
  centerApps: CENTER_APPS,
  sql: SQL_DB,
  brain: { vault: 'Brain vault', vaultVi: 'Kho Brain', notes: '', folders: BRAIN_FALLBACK_FOLDERS },
  errors: ERRORS,
  servers: SERVERS,
  depts: DEPTS.map((d) => ({ id: d.id, title: d.title, vi: d.vi, tagline: d.tagline, taglineVi: d.taglineVi, scope: d.scope, count: 0, agents: [] })),
  observability: OBSERVABILITY,
  handoff: HANDOFF,
  status: STATUS,
  interrupts: INTERRUPTS,
}
