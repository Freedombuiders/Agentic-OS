// Bluewind Agentic OS architecture diagram (gốc: Founder Agentic OS). Phòng ban / agent / nền tảng / máy chủ ở đây.
// [BW] Khớp hệ thống đang chạy: bot GenBot thật xếp vào phòng theo "section" của bot; 12 nhân sự AI mô phỏng (tên tiếng Việt,
// màn Đội nhân sự AI) điền sau; mỗi phòng kèm các màn hình thật trong menu. Bảng dữ liệu, công cụ MCP, cổng sàn là tên thật.
import { BRAIN_AREAS } from '@aios/shared'
import type { GenbotBot } from '@/features/genbot/bots-api'
import type { OsTemplate, TplModule } from './os-template'

export type DeptId = 'ceo' | 'sales' | 'ads' | 'marketing' | 'finance' | 'tech'

// Nền tảng hệ thống đang nối thật: 3 sàn (adapter commerce), Zalo cá nhân + Zalo OA, mạng xã hội (đọc số liệu),
// Meta Ads, Google Flow (video), GenBot chạy Claude, Kho kiến thức Obsidian.
export const PLATFORMS = ['zalo', 'tiktok', 'shopee', 'lazada', 'facebook', 'insta', 'youtube', 'linkedin', 'meta', 'google', 'claude', 'obsidian']

export const SYSTEM_OF_RECORD = ['tiktok', 'shopee', 'lazada', 'zalo', 'sqlite', 'obsidian']
export const OWNER_INPUT = ['globe', 'mic', 'zalo', 'bot', 'tick']
// Tài liệu thật trong Kho kiến thức (chép sẵn khi cài: DNA, 7 quy tắc cứng, size, khoá sản phẩm, playbook video, CSKH).
export const KNOWLEDGE_PATHS = ['/dna-thuong-hieu', '/quy-tac-R1-R7', '/tu-van-size', '/german-trainer', '/playbook-video', '/kich-ban-cskh', '/com_orders', '/crm_contacts']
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
export const BRAIN_FALLBACK_FOLDERS: string[] = Object.values(BRAIN_AREAS)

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

export type MockAgent = { name: string; nameVi?: string; desc: string; descVi?: string; icons: [string, string] }
export type Dept = { id: DeptId; title: string; vi: string; tagline: string; taglineVi?: string; mock: MockAgent[]; modules: TplModule[] }

// [BW] 6 phòng theo menu hệ thống. mock = 12 nhân sự AI mô phỏng (màn Đội nhân sự AI), không còn agent bịa.
export const DEPTS: Dept[] = [
  {
    id: 'ceo', title: 'Executive office', vi: 'Ban Điều hành',
    tagline: 'Coordinates 4 departments, reports at 08:00 & 21:00',
    taglineVi: 'Điều phối 4 phòng, báo cáo 08:00 & 21:00',
    mock: [
      { name: 'Bảo', desc: 'Lead coordinator: daily task split, deadlines, flags delays to the CEO', descVi: 'Trưởng điều phối: chia việc hằng ngày, giữ hạn, báo CEO việc trễ', icons: ['tick', 'users'] },
      { name: 'Đức', desc: 'Reporting: 08:00 & 21:00 CEO report on revenue, video, ads', descVi: 'Chuyên viên báo cáo: 08:00 & 21:00 gửi CEO doanh thu, video, ads', icons: ['bars', 'tg'] },
    ],
    modules: [
      { label: 'Command Center', to: '/' },
      { label: 'Mission Control', labelVi: 'Điều hành', to: '/mission-control' },
      { label: 'Approvals', labelVi: 'Chờ duyệt', to: '/approvals' },
    ],
  },
  {
    id: 'sales', title: 'Sales & Customer Care', vi: 'Bán hàng & CSKH',
    tagline: 'Zalo OA + personal Zalo, size advice, orders from 3 marketplaces',
    taglineVi: 'Zalo OA + Zalo cá nhân, tư vấn size, đơn 3 sàn',
    mock: [
      { name: 'Mai', desc: 'Customer care: answers Zalo/Messenger, Fit Guarantee sizing', descVi: 'Chuyên viên CSKH: trả lời Zalo/Messenger, tư vấn size Fit Guarantee', icons: ['zalo', 'messenger'] },
      { name: 'Hải', desc: 'Marketplace & stock: syncs 3 marketplaces, stock by size, restock', descVi: 'Quản lý sàn & kho: đồng bộ 3 sàn, tồn theo size, đề xuất nhập', icons: ['shopee', 'lazada'] },
      { name: 'Trang', desc: 'Livestream lead: scripts, schedule, session targets', descVi: 'Phụ trách livestream: kịch bản, lịch, chỉ tiêu từng phiên', icons: ['tiktok', 'shopee'] },
      { name: 'Nhi', desc: 'KOC & affiliate: finds KOCs, sends briefs, checks captions', descVi: 'Quản lý KOC & affiliate: tìm KOC, gửi brief, kiểm caption', icons: ['tiktok', 'users'] },
    ],
    modules: [
      { label: 'Orders & stock', labelVi: 'Đơn & tồn kho', to: '/sales' },
      { label: 'Zalo Care', labelVi: 'Chăm sóc Zalo', to: '/care' },
      { label: 'CRM', to: '/crm' },
    ],
  },
  {
    id: 'ads', title: 'Ads', vi: 'Quảng cáo',
    tagline: 'Meta, TikTok, Shopee ads, suggestions you approve',
    taglineVi: 'Meta, TikTok, Shopee Ads, chỉ đề xuất, bạn duyệt',
    mock: [
      { name: 'Tuấn', desc: 'Ads specialist: camps, creative tests, keeps ROAS and budget pace', descVi: 'Chuyên viên quảng cáo: lên camp, test creative, giữ ROAS và ngân sách', icons: ['meta', 'tiktok'] },
    ],
    modules: [
      { label: 'Facebook Ads', to: '/marketing/ads' },
      { label: 'Ads & Revenue', labelVi: 'Ads & Doanh thu', to: '/bluewind/ads' },
    ],
  },
  {
    id: 'marketing', title: 'Content, Video & Brand', vi: 'Nội dung, Video & Thương hiệu',
    tagline: 'Radar → script → video → QC → Brand Guard before posting',
    taglineVi: 'Radar → kịch bản → video → QC → Brand Guard trước khi đăng',
    mock: [
      { name: 'Linh', desc: 'Competitor research: 06:00 Dream 100 scan, scores winning videos', descVi: 'Nghiên cứu đối thủ: 06:00 quét Dream 100, chấm video đang win', icons: ['tiktok', 'trend'] },
      { name: 'Thảo', desc: 'Scriptwriter: 5-scene 40–60s scripts on the 5 pillars', descVi: 'Biên kịch: kịch bản 5 cảnh 40–60 giây theo 5 trụ nội dung', icons: ['doc', 'spark'] },
      { name: 'Hưng', desc: 'AI video editor: 7-block prompts, renders, final cut', descVi: 'Dựng video AI: prompt 7 khối, render, ghép bản final', icons: ['film', 'google'] },
      { name: 'Lan', desc: 'Video QC: checks product, captions, audio before export', descVi: 'Kiểm định video: sản phẩm, phụ đề, âm thanh trước khi xuất', icons: ['tick', 'film'] },
      { name: 'Ngọc', desc: 'Brand reviewer: Brand Guard, blocks R1–R7 violations', descVi: 'Kiểm duyệt thương hiệu: Brand Guard, chặn vi phạm R1–R7', icons: ['obsidian', 'shield'] },
    ],
    modules: [
      { label: 'Radar', to: '/bluewind/radar' },
      { label: 'Content', labelVi: 'Nội dung', to: '/content' },
      { label: 'Video Studio', labelVi: 'Xưởng Video', to: '/studio' },
      { label: 'Brand Guard', to: '/brand-guard' },
    ],
  },
  {
    id: 'finance', title: 'Finance & Accounting', vi: 'Tài chính – Kế toán',
    tagline: 'Cash in and out, receivables, cash flow',
    taglineVi: 'Sổ thu chi, công nợ, dòng tiền',
    mock: [],
    modules: [
      { label: 'Accounting', labelVi: 'Kế toán', to: '/accounting' },
      { label: 'Receivables', labelVi: 'Công nợ', to: '/accounting/receivables' },
    ],
  },
  {
    id: 'tech', title: 'Technology', vi: 'Công nghệ',
    tagline: 'Connections, skills, routines and system health',
    taglineVi: 'Kết nối, kỹ năng, lịch chạy, sức khoẻ hệ thống',
    mock: [],
    modules: [
      { label: 'Connections', labelVi: 'Kết nối', to: '/connections' },
      { label: 'Skills', labelVi: 'Kỹ năng', to: '/skills' },
      { label: 'Routines', labelVi: 'Lịch chạy', to: '/routines' },
    ],
  },
]

export const OBSERVABILITY = ['tiktok', 'facebook', 'youtube', 'insta', 'meta', 'shopee', 'sqlite']
export const HANDOFF = [
  { title: 'You', titleVi: 'Bạn', sub: 'Approve', subVi: 'Phê duyệt', icons: ['globe', 'zalo'] },
  { title: 'Your customers', titleVi: 'Khách hàng', sub: '', icons: ['zalo', 'tiktok'] },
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

// ---- bot GenBot thật -> phòng ----
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')

// Theo "section" của bot trong GenBot (Ban Điều hành, Phòng Kinh doanh, Phòng Marketing, Phòng Tài chính – Kế toán, Phòng Công nghệ).
const SECTION_RULES: [DeptId, RegExp][] = [
  ['ceo', /dieu hanh|giam doc|ceo|lanh dao/],
  ['finance', /tai chinh|ke toan|finance|accounting/],
  ['tech', /cong nghe|ky thuat|\bit\b|tech|r&d/],
  ['sales', /kinh doanh|ban hang|cskh|cham soc|sales/],
  ['marketing', /marketing|truyen thong|noi dung|content|thuong hieu/],
]
// Bot không có section: đoán theo tên + mô tả.
const NAME_RULES: [DeptId, RegExp][] = [
  ['tech', /genbot|dev|cto|ky thuat/],
  ['ceo', /jarvis|ceo|10xos|bao cao|kpi/],
  ['finance', /ke toan|accounting|misa|cong no|thu chi|hoa don|thue/],
  ['ads', /\bads\b|quang cao|roas|cpl/],
  ['sales', /zalo|cskh|ban hang|crm|cham soc|sale|chot don/],
  ['marketing', /video|studio|content|kich ban|mkt|reel|edit|flow|y tuong/],
]

export function assignDept(bot: Pick<GenbotBot, 'name' | 'section' | 'description'>): DeptId {
  const section = fold(bot.section ?? '')
  const desc = fold(`${bot.name} ${bot.description ?? ''}`)
  for (const [id, re] of SECTION_RULES) {
    if (!re.test(section)) continue
    // Trong Phòng Marketing, bot tối ưu ROAS/CPL là người chạy quảng cáo.
    if (id === 'marketing' && /roas|cpl/.test(desc)) return 'ads'
    return id
  }
  for (const [id, re] of NAME_RULES) if (re.test(desc)) return id
  return 'marketing'
}

export type DiagramAgent =
  | { kind: 'real'; id: string; name: string; desc: string; color: string | null; live: boolean }
  | { kind: 'mock'; name: string; nameVi?: string; desc: string; descVi?: string; icons: [string, string] }
  | { kind: 'more'; n: number }

export const MAX_AGENTS = 9

/** Bot thật trước (đang chạy lên đầu), rồi nhân sự mô phỏng; quá MAX_AGENTS thì gộp thành "+N". */
export function buildDept(dept: Dept, bots: GenbotBot[]): DiagramAgent[] {
  const real = bots
    .filter((b) => assignDept(b) === dept.id)
    .sort((a, b) => Number(b.botApi === 'on' || b.linked) - Number(a.botApi === 'on' || a.linked))
    .map<DiagramAgent>((b) => ({
      kind: 'real', id: b.id, name: b.name, desc: (b.description || '').replace(/\s+/g, ' '), color: b.color,
      live: b.botApi === 'on' || b.linked,
    }))
  const all: DiagramAgent[] = [...real, ...dept.mock.map<DiagramAgent>((m) => ({ kind: 'mock', ...m }))]
  if (all.length > MAX_AGENTS) return [...all.slice(0, MAX_AGENTS - 1), { kind: 'more', n: all.length - (MAX_AGENTS - 1) }]
  return all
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
  headlineVi: 'Cách {n} nhân sự AI vận hành toàn bộ doanh nghiệp của bạn',
  pitch: 'GenBot bots in six departments plus 12 simulated AI staff, orders from 3 marketplaces, Zalo OA care, Brand Guard on every word.',
  pitchVi: 'Bot GenBot chia 6 phòng cùng 12 nhân sự AI mô phỏng, đơn từ 3 sàn, chăm sóc khách qua Zalo OA, Brand Guard kiểm từng câu chữ.',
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
  depts: DEPTS.map((d) => ({ id: d.id, title: d.title, vi: d.vi, tagline: d.tagline, taglineVi: d.taglineVi, count: d.mock.length, agents: d.mock, modules: d.modules })),
  observability: OBSERVABILITY,
  handoff: HANDOFF,
  status: STATUS,
  interrupts: INTERRUPTS,
}
