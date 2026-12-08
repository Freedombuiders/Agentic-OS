// One "Agentic OS" blueprint = one industry diagram (same layout as Founder Agentic OS).
// Founder Agentic OS is the live one (real GenBot bots + real Brain). All others are showcase-only sample data.
import type { Locale } from '@/lib/i18n'

export type TplAgent = {
  name: string
  nameVi?: string
  desc: string
  descVi?: string
  icons: [string, string]
}

export type TplDept = {
  id: string
  group?: string // optional super-team, e.g. 'Marketing' / 'Sales' when the source groups departments
  groupVi?: string
  title: string // English, short: 'Sales & Test Drives'
  vi?: string // Vietnamese name, shown small in EN and as title in VI
  tagline: string // one short line
  taglineVi?: string
  count: number // agents this department claims (>= agents.length); extra shows as "+N more agents"
  agents: TplAgent[] // 5–6 shown in the card
  /** [BW] Màn hình thật của phòng này (chip bấm được ở cuối thẻ). Chỉ sơ đồ đang chạy có. */
  modules?: TplModule[]
}

export type TplModule = { label: string; labelVi?: string; to: string }

export type OsCategory =
  | 'Retail & E-commerce'
  | 'Services'
  | 'Health & Beauty'
  | 'Education'
  | 'Real estate & Construction'
  | 'Hospitality & Food'
  | 'Professional'
  | 'Media & Creators'
  | 'Finance'

export type OsTemplate = {
  id: string // kebab-case, unique, used in the URL /templates/:id
  name: string // centre box, e.g. 'The Dealership OS'
  nameVi?: string
  industry: string // 'Car dealership'
  industryVi: string // 'Đại lý ô tô'
  region: 'vn' | 'global'
  category: OsCategory
  headline: string // big title, '{n}' is replaced by the total agent count: 'How {n} AI agents run an entire car dealership'
  headlineVi?: string
  pitch: string // one sentence for the gallery card
  pitchVi?: string
  live?: boolean // only Founder Agentic OS
  ref?: string // internal note: which reference video this blueprint follows (never shown)
  platforms: string[] // 12–16 logo keys on the top bus
  systemOfRecord: string[] // 5–6 logo keys
  ownerInput: string[] // 4–5 logo keys (how the owner talks to the OS)
  knowledgePaths: string[] // 8 short folder paths, '/customers'
  centerApps: string[] // 4 logo keys inside the centre box
  sql: { file: string; tables: { name: string; n: string }[] } // 6 tables, sample row counts
  brain: { vault: string; vaultVi?: string; notes: string; notesVi?: string; folders: string[] } // Obsidian-style vault, 8 folders
  errors: { label: string; labelVi?: string; icon: string }[] // 3
  servers: { title: string; titleVi?: string; rows: string[] }[] // exactly 4, 3 rows each (mono 'tool.verb' names)
  depts: TplDept[] // 3–9 (laid out 3 per row)
  observability: string[] // 6–7 logo keys
  handoff: { title: string; titleVi?: string; sub: string; subVi?: string; icons: string[] }[] // exactly 3: You / customers / partners
  status: { command: string; rows: { k: string; kVi?: string; v: string; vVi?: string; hot?: boolean }[] } // 6 rows, last one usually hot
  interrupts: { label: string; labelVi?: string; icons: [string, string] }[] // exactly 8, second icon usually 'user'
}

export const totalAgents = (t: Pick<OsTemplate, 'depts'>) => t.depts.reduce((n, d) => n + Math.max(d.count, d.agents.length), 0)

export const headlineOf = (t: Pick<OsTemplate, 'depts' | 'headline' | 'headlineVi'>, locale: Locale = 'en') =>
  (locale === 'vi' && t.headlineVi ? t.headlineVi : t.headline).replace('{n}', String(totalAgents(t)))

export const pickVi = (locale: Locale, en: string, vi?: string) => (locale === 'vi' && vi ? vi : en)
