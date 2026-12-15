import team from '../../../../../template/brain-os/team.json'
import legacy from '../../../../../template/bots/manifest.json'
import type { GenbotBot } from '@/features/genbot/bots-api'
import type { OsTemplate, TplAgent, TplDept } from './os-template'

// Nền tảng hệ thống đang nối thật: 3 sàn (adapter commerce), Zalo cá nhân + Zalo OA, mạng xã hội (đọc số liệu),
// Meta Ads, Google Flow (video), Kho kiến thức Obsidian. Biểu tượng mô hình theo bot trong nhóm.
export const PLATFORMS = ['zalo', 'tiktok', 'shopee', 'lazada', 'facebook', 'insta', 'youtube', 'linkedin', 'meta', 'google', 'obsidian']

export const SYSTEM_OF_RECORD = ['tiktok', 'shopee', 'lazada', 'zalo', 'sqlite', 'obsidian']
export const OWNER_INPUT = ['globe', 'mic', 'zalo', 'bot', 'tick']
export const CENTER_APPS = ['zalo', 'tiktok', 'shopee', 'lazada']

// SQL half of the DATA column: bảng thật trong aios.db.
export const SQL_DB = {
  label: 'SQL · aios.db',
  file: 'aios.db',
  stat: 'SQLite',
  tables: [
    { name: 'com_orders', n: '' },
    { name: 'com_skus', n: '' },
    { name: 'crm_contacts', n: '' },
    { name: 'zalo_messages', n: '' },
    { name: 'zalo_oa', n: '' },
    { name: 'agent_tasks', n: '' },
  ],
}
export const BRAIN_LABEL = 'Brain · Obsidian vault'
// Fallback when the brain API is not reachable.
export const BRAIN_FALLBACK_FOLDERS: string[] = ['0 COMPASS', '1 INBOX', '2 REFINE', '3 CORE', '4 LAUNCH', '5 EQUIP', '6 BUSINESS BRAIN']

// Chốt chặn tự động: Brand Guard R1–R7, size sắp hết, việc chờ bạn duyệt.
export const ERRORS = [
  { label: 'brand guard R1–R7', labelVi: 'brand guard R1–R7', icon: 'shield' },
  { label: 'low stock', labelVi: 'size sắp hết', icon: 'box' },
  { label: 'approvals', labelVi: 'chờ duyệt', icon: 'tick' },
]

export const SERVERS = [
  { title: 'GenBot', titleVi: 'GenBot', rows: ['bots.run', 'chat.stream', 'skills.sync'], count: true },
  { title: 'AIOS MCP hub', titleVi: 'AIOS MCP Hub', rows: ['bluewind_tra_don', 'bluewind_ton_kho', 'bluewind_kiem_cau_chu'] },
  { title: 'Marketplace sync', titleVi: 'Cổng 3 sàn', rows: ['tiktok_shop → com_orders', 'shopee → com_orders', 'lazada → com_stock'] },
  { title: 'Zalo gateway', titleVi: 'Cổng Zalo', rows: ['zalo.inbox', 'zalo_oa.send', 'care.drafts'] },
]

export const OBSERVABILITY = ['tiktok', 'facebook', 'youtube', 'insta', 'meta', 'shopee', 'sqlite']
export const HANDOFF = [
  { title: 'You', titleVi: 'Bạn', sub: 'Approve', subVi: 'Phê duyệt', icons: ['globe', 'zalo'] },
  { title: 'Your customers', titleVi: 'Khách hàng', sub: '', icons: ['zalo', 'tiktok'] },
  { title: 'Platforms', titleVi: 'Nền tảng', sub: '', icons: ['shopee', 'meta'] },
]

export const STATUS = {
  command: 'MyAgenticOS · GenBot',
  rows: [
    { k: 'linked bots', kVi: 'bot đã liên kết', v: '—' },
    { k: 'bot runs (7d)', kVi: 'lượt chạy bot (7 ngày)', v: '—' },
    { k: 'zalo need reply', kVi: 'zalo cần trả lời', v: '—' },
    { k: 'social views (7d)', kVi: 'lượt xem MXH (7 ngày)', v: '—' },
    { k: 'brain notes', kVi: 'ghi chú Brain', v: '—' },
    { k: 'needs your review', kVi: 'cần bạn xử lý', v: '—' },
  ],
}

// Tình huống hệ thống thật sự dừng lại chờ người: mỗi dòng ứng với một màn/bảng đang có.
export const INTERRUPTS: { label: string; labelVi?: string; icons: [string, string] }[] = [
  { label: 'Zalo reply draft to approve', labelVi: 'Bản nháp Zalo chờ duyệt', icons: ['zalo', 'tick'] },
  { label: 'Customer asks for a human', labelVi: 'Khách cần người thật', icons: ['zalo', 'headset'] },
  { label: 'Brand Guard blocked a caption', labelVi: 'Brand Guard chặn câu chữ', icons: ['shield', 'alert'] },
  { label: 'A size running out', labelVi: 'Một size sắp hết hàng', icons: ['box', 'alert'] },
  { label: 'Orders to confirm or pack', labelVi: 'Đơn chờ xác nhận, đóng gói', icons: ['shopee', 'cart'] },
  { label: 'Ad pause / scale suggestion', labelVi: 'Đề xuất tắt / scale quảng cáo', icons: ['meta', 'user'] },
  { label: 'Script or video to approve', labelVi: 'Kịch bản, video chờ duyệt', icons: ['film', 'tick'] },
  { label: 'Overdue receivable', labelVi: 'Công nợ quá hạn', icons: ['bank', 'alert'] },
]

type RealAgent = {
  kind: 'real'
  id: string
  name: string
  desc: string
  title?: string
  manager?: string
  color: string | null
  linked: boolean
}
export type DiagramAgent = RealAgent | ({ kind: 'mock' } & TplAgent) | { kind: 'more'; n: number }
type Department = Omit<TplDept, 'count' | 'agents'>
type LiveDept = TplDept & { members: RealAgent[] }

const departments: Department[] = [
  {
    id: 'executive', title: 'Executive office', vi: 'Điều phối', group: 'Brain OS',
    tagline: 'Priorities & approvals', taglineVi: 'Ưu tiên và phê duyệt',
    modules: [{ label: 'Mission Control', labelVi: 'Điều hành', to: '/mission-control' }, { label: 'Approvals', labelVi: 'Chờ duyệt', to: '/approvals' }],
  },
  {
    id: 'growth', title: 'Growth', vi: 'Tăng trưởng', group: 'Brain OS',
    tagline: 'Marketing, video & ads', taglineVi: 'Marketing, video và quảng cáo',
    modules: [{ label: 'Content', labelVi: 'Nội dung', to: '/content' }, { label: 'Ads', labelVi: 'Quảng cáo', to: '/marketing/ads' }],
  },
  {
    id: 'research', title: 'Research', vi: 'Nghiên cứu', group: 'Brain OS',
    tagline: 'AI research & evaluation', taglineVi: 'Nghiên cứu và đánh giá AI',
    modules: [{ label: 'Knowledge base', labelVi: 'Kho kiến thức', to: '/brain' }],
  },
  {
    id: 'academy', title: 'Academy', vi: 'Đào tạo', group: 'Brain OS',
    tagline: 'Courses & student care', taglineVi: 'Giáo trình và tư vấn học viên',
    modules: [{ label: 'Care', labelVi: 'Chăm sóc', to: '/care' }],
  },
  {
    id: 'tech', title: 'Technology', vi: 'Công nghệ', group: 'Brain OS',
    tagline: 'Engineering & automation', taglineVi: 'Lập trình và tự động hoá',
    modules: [{ label: 'Skills', labelVi: 'Kỹ năng', to: '/skills' }, { label: 'Connections', labelVi: 'Kết nối', to: '/connections' }],
  },
  {
    id: 'operations', title: 'Operations', vi: 'Vận hành', group: 'Brain OS',
    tagline: 'Finance & people', taglineVi: 'Tài chính và nhân sự',
    modules: [{ label: 'Accounting', labelVi: 'Kế toán', to: '/accounting' }, { label: 'Reports', labelVi: 'Báo cáo', to: '/mission-control' }],
  },
  {
    id: 'commerce', title: 'Commerce', vi: 'Kinh doanh', group: legacy.brand,
    tagline: 'Orders, ads & care', taglineVi: 'Đơn hàng, quảng cáo và CSKH',
    modules: [{ label: 'Orders & stock', labelVi: 'Đơn & tồn kho', to: '/sales' }, { label: 'CRM', to: '/crm' }],
  },
  {
    id: 'content', title: 'Content & video', vi: 'Nội dung và video', group: legacy.brand,
    tagline: 'Research to review', taglineVi: 'Nghiên cứu đến kiểm duyệt',
    modules: [{ label: 'Radar', to: '/bluewind/radar' }, { label: 'Studio', to: '/studio' }, { label: 'Brand Guard', to: '/brand-guard' }],
  },
]

export const teams = [
  { id: 'brain-os', label: 'Brain OS' },
  { id: 'myagenticos', label: legacy.brand },
  { id: 'marketing', label: 'Marketing & Video' },
  { id: 'genbot', label: 'GenBot' },
]
export function teamId(bot: GenbotBot) {
  const section = bot.section?.trim().toLowerCase()
  if (section === 'brain os') return 'brain-os'
  if (section === legacy.section) return 'myagenticos'
  if (section?.startsWith('marketing · ')) return 'marketing'
  return 'genbot'
}

// Only the GenBot API determines membership. Manifests supply roles and order for known bots.
export function liveDepartments(bots: GenbotBot[]): LiveDept[] {
  const byId = new Map<string, LiveDept>()
  const add = (dept: Department) => {
    const entry: LiveDept = { ...dept, count: 0, agents: [], members: [] }
    byId.set(dept.id, entry)
    return entry
  }
  departments.forEach(add)
  const roster = [...team, ...legacy.bots]
  const order = new Map(roster.map((m, i) => [m.name, i]))
  for (const bot of bots) {
    const group = teamId(bot)
    const members = group === 'brain-os' ? team : group === 'myagenticos' ? legacy.bots : []
    const spec = members.find((m) => m.name === bot.name)
    const section = bot.section?.trim() || 'GenBot'
    const id = spec?.department ?? 'section-' + section
    const dept = byId.get(id) ?? add({
      id, title: section, tagline: 'GenBot workspace', taglineVi: 'Không gian GenBot',
      modules: [{ label: 'GenBot', to: '/genbot' }],
    })
    dept.members.push({
      kind: 'real', id: bot.id, name: bot.name, desc: (bot.description || '').replace(/\s+/g, ' '),
      title: spec?.title ?? bot.title, manager: spec && 'manager' in spec ? spec.manager : undefined,
      color: bot.color, linked: bot.linked,
    })
    dept.count++
  }
  const result = [...byId.values()].filter((d) => d.count)
  for (const d of result) d.members.sort((a, b) => (order.get(a.name) ?? Infinity) - (order.get(b.name) ?? Infinity))
  return result
}

export const FOUNDER: OsTemplate = {
  id: 'founder',
  name: 'MyAgenticOS',
  nameVi: 'MyAgenticOS',
  industry: 'Agentic OS Template (live)',
  industryVi: 'Mẫu hệ điều hành AI (đang chạy)',
  region: 'vn',
  category: 'Retail & E-commerce',
  headline: 'Your team of {n} GenBot bots',
  headlineVi: 'Đội ngũ {n} bot trong GenBot',
  pitch: 'View your GenBot teams, inspect each role and open a chat directly from the diagram.',
  pitchVi: 'Xem từng phòng ban, vai trò và người phụ trách. Bấm vào bot trên sơ đồ để mở cuộc trò chuyện.',
  live: true,
  platforms: PLATFORMS,
  systemOfRecord: SYSTEM_OF_RECORD,
  ownerInput: OWNER_INPUT,
  knowledgePaths: [],
  centerApps: CENTER_APPS,
  sql: { file: SQL_DB.file, tables: SQL_DB.tables },
  brain: { vault: 'Brain vault', vaultVi: 'Kho Brain', notes: '', folders: BRAIN_FALLBACK_FOLDERS },
  errors: ERRORS,
  servers: SERVERS,
  depts: [],
  observability: OBSERVABILITY,
  handoff: HANDOFF,
  status: STATUS,
  interrupts: INTERRUPTS,
}
