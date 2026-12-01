// Logic thuần của Bước 0 · Market Research (port từ plugin: Gn/Qn/Gf/zf/Vf/AC/RC/_C/jf/Ns/yc/MC/BC/FC, Nd/Sc/Nc, Td/Tc…).
// Không đụng React; trả về dữ liệu hoặc danh sách thao tác batch để màn hình gọi useGrowthActions().batch.
import { contractEcon } from './ranking'
import { MR_BRIEF_DEFAULT, MR_CRITERIA_DEFAULT, MR_INTAKE_FORM_DEFAULT, MR_SCORE_CRITERIA, type GrowthFields, type GrowthRecord } from '@aios/shared'
import type { BatchOp } from '../growth-api'
import { norm, normPhone, today, uid } from '../lib/format'
import { MR_INTAKE_FORM_PRESETS, MR_INTAKE_STAGES, MR_NEED_DEFS, MR_STATUSES } from './market-research-data'
import { GEO_CODE_OVERRIDE, HANOI_DISTRICTS, PACKAGE_CODE, PROVINCES, PROVINCE_ALIASES } from './market-research-geo'

export type Profile = GrowthRecord
export type Criteria = {
  version: number
  weights: Record<string, number>
  thresholdA: number
  thresholdB: number
  at: string
  note: string
}
export type Rank = 'A' | 'B' | 'C'

export const CRITERIA = MR_SCORE_CRITERIA
export const SCORE_MAX = CRITERIA.length * 10

// ---------- tên hiển thị ----------
export const profileName = (p: Profile): string => p.anonymousName || p.displayName || p.id
export const isIntake = (p: Profile): boolean => p.entrySource === 'quang-cao-form' || (p.formSubmissions ?? []).length > 0
export const arr = <T = GrowthFields>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])
export const isImagePath = (s: string) => /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif|svg)$/i.test(s)

// ---------- brief + tiêu chí ----------
export type Brief = typeof MR_BRIEF_DEFAULT
export const briefOf = (meta?: GrowthRecord): Brief => ({ ...MR_BRIEF_DEFAULT, ...(meta?.mrBrief ?? {}) })
export const criteriaHistory = (meta?: GrowthRecord): Criteria[] => {
  const l = meta?.mrCriteria
  return Array.isArray(l) && l.length ? (l as Criteria[]) : [structuredClone(MR_CRITERIA_DEFAULT) as Criteria]
}
export const currentCriteria = (meta?: GrowthRecord): Criteria => {
  const h = criteriaHistory(meta)
  return h[h.length - 1]!
}

/** Điều kiện hợp lệ khi lên phiên bản tiêu chí mới; trả thông báo lỗi hoặc ''. */
export function criteriaError(c: { weights: Record<string, number>; thresholdA: number | null; thresholdB: number | null }): string {
  if (c.thresholdA === null || c.thresholdB === null || c.thresholdB >= c.thresholdA || c.thresholdA > 80 || c.thresholdB < 0)
    return 'Ngưỡng B phải nhỏ hơn A và nằm trong 0–80.'
  if (CRITERIA.some((k) => !(c.weights[k.key]! > 0))) return 'Trọng số mỗi tiêu chí phải lớn hơn 0.'
  return ''
}

// ---------- chấm điểm ----------
export const scoreOf = (p: Profile, key: string): number | null => {
  const v = p[`score_${key}`]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

export interface Total {
  total: number | null
  scored: number
  evidenced: number
  noReason: number
}
/** Tổng điểm quy về thang 80; chỉ có khi chấm đủ 8 tiêu chí. */
export function totalOf(p: Profile, c: Criteria): Total {
  let sum = 0
  let wsum = 0
  let scored = 0
  let evidenced = 0
  let noReason = 0
  for (const k of CRITERIA) {
    const v = scoreOf(p, k.key)
    if (v === null) continue
    scored++
    const n = p.scoreNotes?.[k.key]
    if (n?.reason?.trim()) {
      if (n.evidence === 'bang-chung') evidenced++
    } else noReason++
    const w = c.weights[k.key] ?? 1
    sum += v * w
    wsum += w
  }
  return { total: scored === CRITERIA.length && wsum > 0 ? Math.round((sum / wsum) * CRITERIA.length * 10) / 10 : null, scored, evidenced, noReason }
}
export const rankOf = (total: number | null, c: Criteria): Rank | null => (total === null ? null : total >= c.thresholdA ? 'A' : total >= c.thresholdB ? 'B' : 'C')
export function evaluate(p: Profile, c: Criteria) {
  const t = totalOf(p, c)
  return { ...t, rank: rankOf(t.total, c) }
}
/** Số sao lệch ≥ 2 so với tổng/16. */
export const starsMismatch = (stars: number | null | undefined, total: number | null): boolean =>
  stars == null || total === null ? false : Math.abs(stars - total / 16) >= 2

export function rankCounts(list: Profile[], c: Criteria) {
  const n = { A: 0, B: 0, C: 0, none: 0 }
  for (const p of list) {
    const r = rankOf(totalOf(p, c).total, c)
    if (r) n[r]++
    else n.none++
  }
  return n
}

export function sourceStats(profiles: Profile[], sources: Profile[], c: Criteria) {
  return sources.map((s) => {
    const mine = profiles.filter((p) => p.sourceId === s.id)
    const ranks = mine.map((p) => rankOf(totalOf(p, c).total, c))
    const scored = ranks.filter((r) => r !== null).length
    const rankA = ranks.filter((r) => r === 'A').length
    const rankAB = ranks.filter((r) => r === 'A' || r === 'B').length
    return { sourceId: s.id, found: mine.length, rankA, rankAB, scored, effectiveness: scored ? rankAB / scored : null }
  })
}

/** Số người cần tìm mỗi tuần để kịp hạn; null nếu chưa đặt hạn / đã quá hạn. */
export function weeklyNeeded(count: number, target: number, deadline: string, day: string): number | null {
  if (!deadline || deadline < day) return null
  const weeks = Math.max(1, (Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / (7 * 864e5))
  return Math.max(0, Math.round(((target - count) / weeks) * 10) / 10)
}

/** late = quá hạn, today, soon (≤3 ngày), ok, '' = chưa đặt. */
export function contactState(date: string | null | undefined, day: string): 'late' | 'today' | 'soon' | 'ok' | '' {
  if (!date) return ''
  if (date < day) return 'late'
  if (date === day) return 'today'
  return (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 864e5 <= 3 ? 'soon' : 'ok'
}
export const socialStale = (checked: string | null | undefined, day: string): boolean =>
  !!checked && Date.parse(`${day}T00:00:00Z`) - Date.parse(`${checked}T00:00:00Z`) > 183 * 864e5

// ---------- phễu ----------
export const FUNNEL_STATUSES = MR_STATUSES.filter((s) => s !== 'loai')
export function funnelCounts(list: Profile[]) {
  const counts = FUNNEL_STATUSES.map((s) => list.filter((p) => p.status === s).length)
  const reached = counts.map((_, i) => counts.slice(i).reduce((a, b) => a + b, 0))
  return FUNNEL_STATUSES.map((status, i) => ({ status, count: counts[i]!, reached: reached[i]!, rateFromPrev: i && reached[i - 1] ? reached[i]! / reached[i - 1]! : null }))
}
const INTAKE_FUNNEL = MR_INTAKE_STAGES.filter((s) => s !== 'khong-chot')
export const intakeStage = (p: Profile): string => p.intakeStatus || 'moi-dang-ky'
export function intakeFunnelCounts(list: Profile[]) {
  const counts = INTAKE_FUNNEL.map((s) => list.filter((p) => intakeStage(p) === s).length)
  const reached = counts.map((_, i) => counts.slice(i).reduce((a, b) => a + b, 0))
  return INTAKE_FUNNEL.map((status, i) => ({ status, count: counts[i]!, reached: reached[i]!, rateFromPrev: i && reached[i - 1] ? reached[i]! / reached[i - 1]! : null }))
}
const intakeIdx = (s: string) => (s ? MR_INTAKE_STAGES.indexOf(s as never) : -1)
/** Chặng đơn đăng ký chỉ tiến, không lùi; đã chốt/không chốt thì giữ. */
export const advanceIntake = (cur: string, to: string): string => (cur === 'khong-chot' || cur === 'da-chot' ? cur : intakeIdx(to) > intakeIdx(cur) ? to : cur)

// ---------- đếm cho tab Tổng hợp ----------
function dedupe(items: string[]): Map<string, string> {
  const m = new Map<string, string>()
  for (const x of items) if (!m.has(norm(x))) m.set(norm(x), x)
  return m
}
export const splitPlus = (v: unknown): string[] => String(v ?? '').split(/\s*\+\s*/).map((t) => t.trim()).filter(Boolean)
export type Counted = { label: string; count: number }
const byCount = (a: Counted, b: Counted) => b.count - a.count || a.label.localeCompare(b.label, 'vi')

export function countMulti(list: Profile[], get: (p: Profile) => unknown): Counted[] {
  const m = new Map<string, Counted>()
  for (const p of list)
    for (const [k, label] of dedupe(splitPlus(get(p)))) {
      const o = m.get(k)
      if (o) o.count++
      else m.set(k, { label, count: 1 })
    }
  return [...m.values()].sort(byCount)
}
export function countNeeds(list: Profile[], kind: string): Counted[] {
  const m = new Map<string, Counted>()
  for (const p of list) {
    const seen = new Map<string, string>()
    for (const n of arr(p.needs)) if (n.kind === kind && String(n.text ?? '').trim() && !seen.has(norm(n.text))) seen.set(norm(n.text), String(n.text).trim())
    for (const [k, label] of seen) {
      const o = m.get(k)
      if (o) o.count++
      else m.set(k, { label, count: 1 })
    }
  }
  return [...m.values()].sort(byCount)
}
/** Đau/Sướng mà giải pháp "Chưa giải" — cơ hội. */
export function unmetNeeds(list: Profile[]) {
  const m = new Map<string, { label: string; kind: string; count: number; starred: number }>()
  for (const p of list)
    for (const n of arr(p.needs)) {
      if (n.fit !== 'chua-giai' || !String(n.text ?? '').trim()) continue
      const k = `${n.kind}|${norm(n.text)}`
      const o = m.get(k) ?? { label: String(n.text).trim(), kind: n.kind as string, count: 0, starred: 0 }
      o.count++
      if (n.star) o.starred++
      m.set(k, o)
    }
  return [...m.values()].sort((a, b) => b.starred - a.starred || b.count - a.count)
}
export function criteriaAverages(list: Profile[]) {
  return CRITERIA.map((k) => {
    const v = list.map((p) => scoreOf(p, k.key)).filter((x): x is number => x !== null)
    return { key: k.key, avg: v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null, n: v.length }
  })
}
export function builderStats(list: Profile[], builderLabel: (k: string) => string) {
  const m = new Map<string, { name: string; houses: number; praise: string[]; regret: string[] }>()
  for (const p of list)
    for (const h of arr(p.houses)) {
      const name = h.builder === 'don-vi-khac' ? String(h.builderName ?? '').trim() || 'Đơn vị khác (chưa ghi tên)' : h.builder ? builderLabel(h.builder) : 'Không rõ'
      const o = m.get(norm(name)) ?? { name, houses: 0, praise: [], regret: [] }
      o.houses++
      if (String(h.praise ?? '').trim()) o.praise.push(String(h.praise).trim())
      if (String(h.regret ?? '').trim()) o.regret.push(String(h.regret).trim())
      m.set(norm(name), o)
    }
  return [...m.values()].sort((a, b) => b.houses - a.houses)
}

// ---------- kiểm chứng (Điểm lúc nghiên cứu ↔ kết quả thật) ----------
export const MIN_VERIFY = 10
export const SIGNED_STATUSES = ['da-ky', 'dang-thuc-hien', 'hoan-thanh', 'tam-dung']
export interface VerifyCtx {
  contracts: GrowthRecord[]
  rankingRun?: GrowthRecord
}
export function verifyRows(profiles: Profile[], ctx: VerifyCtx) {
  return profiles
    .filter((p) => p.convertedAs)
    .map((p) => {
      const cid = p.convertedCustomerId as string
      const cs = cid ? ctx.contracts.filter((c) => c.customerId === cid && SIGNED_STATUSES.includes(c.contractStatus)) : []
      const signed = cs.length > 0
      // Giống plugin (Yn → co): thiếu phí, giảm trừ hay hoàn tiền thì phí sau giảm trừ = chưa đủ dữ liệu.
      const fees = cs.map((c) => contractEcon(c, 'signed-net').signedNet)
      const value = signed && fees.every((f) => f !== null) ? (fees as number[]).reduce((a, b) => a + b, 0) : null
      const res = cid && ctx.rankingRun ? arr(ctx.rankingRun.results).find((r) => r.customerId === cid) : undefined
      const rank = p.rankAtConversion as string
      const correct = signed || p.status === 'loai' ? (signed ? rank === 'A' || rank === 'B' : rank === 'C') : null
      return { profileId: p.id, profile: p, score: p.scoreAtConversion as number | null, rank, convertedAs: p.convertedAs as string, customerId: cid, signed, contractValue: value, inTop: res ? !!res.inTop : null, correct }
    })
}
export function criteriaDiff(profiles: Profile[], signedIds: Set<string>) {
  const done = profiles.filter((p) => p.convertedAs || p.status === 'loai')
  const yes = done.filter((p) => signedIds.has(p.id))
  const no = done.filter((p) => !signedIds.has(p.id))
  const avg = (l: Profile[], k: string) => {
    const v = l.map((p) => scoreOf(p, k)).filter((x): x is number => x !== null)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  }
  return {
    locked: yes.length < MIN_VERIFY || no.length === 0,
    successCount: yes.length,
    rows: CRITERIA.map((k) => {
      const s = avg(yes, k.key)
      const o = avg(no, k.key)
      return { key: k.key, signedAvg: s, otherAvg: o, diff: s !== null && o !== null ? Math.round((s - o) * 10) / 10 : null }
    }),
  }
}

// ---------- mặc định phần tử con ----------
export const newNeed = (kind: string, text = '') => ({ id: uid(kind), kind, text, type: '', weight: null as number | null, star: false, jobId: '', currentWay: '', satisfied: '', tried: '', evidence: '', link: '', fit: '', fitHow: '', contentId: '' })
export const newHouse = (id = uid('nha')) => ({ id, name: '', forWhom: '', year: '', place: '', houseType: '', style: '', floors: null as number | null, status: '', builder: '', builderName: '', cost: null as number | null, costSource: '', praise: '', regret: '', photos: [] as string[], link: '', landWidth: null, landDepth: null, landArea: null, landShape: '', landDirection: '', terrain: '', view: '', buildArea: null, floorArea: null, bedrooms: null, bathrooms: null, specialSpaces: '', floorPlans: [], interiorStyle: '', materials: '', mainColors: '', landscape: '', roomPhotos: [], landscapeShots: [] })
export const newMilestone = () => ({ id: uid('ms'), year: '', event: '', link: '' })
export const newStoryLink = () => ({ id: uid('lk'), title: '', url: '', channel: '' })
export const newSocial = () => ({ id: uid('soc'), channel: '', url: '', followers: null as number | null, activity: '', shots: [] as string[] })
export const newQuote = () => ({ id: uid('q'), text: '', link: '', kind: 'ho-tu-noi', contentId: '' })
export const newContent = () => ({ id: uid('ct'), title: '', link: '', channel: '', date: '', topics: '', viewpoint: '', likes: null as number | null, views: null as number | null, shots: [] as string[] })
export const newSignal = (type = '', date = today(), link = '', note = '') => ({ id: uid('sig'), type, date, link, note })
export const newContact = () => ({ id: uid('lh'), date: today(), channel: '', content: '', response: '' })
export const newZoom = (host: string) => ({ id: uid('zoom'), scheduledAt: '', bookedVia: 'Calendly', joinLink: '', host, status: 'da-dat', recordings: [] as string[], notes: '', consultationId: '' })

const yearOf = (s: string) => {
  const m = /(\d{4})/.exec(s)
  return m ? Number(m[1]) : Number.POSITIVE_INFINITY
}
export const sortMilestones = <T extends { year: string }>(l: T[]): T[] => l.map((m, i) => ({ m, i })).sort((a, b) => yearOf(a.m.year) - yearOf(b.m.year) || a.i - b.i).map((x) => x.m)
export const milestonesSorted = (l: { year: string }[]) => l.every((m, i) => i === 0 || yearOf(l[i - 1]!.year) <= yearOf(m.year))

/** Nhận ra kênh từ link. */
export function channelOf(url: string): string {
  const u = url.toLowerCase()
  const map: [RegExp, string][] = [[/facebook\.com|fb\.com|fb\.watch/, 'Facebook'], [/tiktok\.com/, 'TikTok'], [/youtube\.com|youtu\.be/, 'YouTube'], [/instagram\.com/, 'Instagram'], [/zalo\.me|zalo\.com/, 'Zalo'], [/linkedin\.com/, 'LinkedIn']]
  for (const [re, name] of map) if (re.test(u)) return name
  return ''
}

/** Đọc "948/51K" → thích/xem. */
export function parseLikesViews(text: string): { likes: number | null; views: number | null } | { error: string } {
  const t = text.trim()
  if (!t) return { likes: null, views: null }
  const nums = [...t.matchAll(/(\d[\d.,]*)\s*(nghìn|nghin|ngàn|ngan|triệu|trieu|tỷ|tỉ|ty|tr|k|n|m|b)?/giu)]
  const vals = nums.map((m) => {
    const raw = m[1]!.replace(/[.,]+$/, '')
    const unit = (m[2] ?? '').toLowerCase()
    const mul = !unit ? 1 : /^(nghìn|nghin|ngàn|ngan|k|n)$/.test(unit) ? 1e3 : /^(triệu|trieu|tr|m)$/.test(unit) ? 1e6 : 1e9
    const n = !unit && /^\d{1,3}([.,]\d{3})+$/.test(raw) ? Number(raw.replace(/[.,]/g, '')) : Number(raw.replace(',', '.'))
    return Number.isFinite(n) ? Math.round(n * mul) : NaN
  })
  if (!vals.length) return { error: 'Không thấy số — gõ kiểu 948/51000' }
  if (vals.some(Number.isNaN)) return { error: 'Không đọc được — gõ kiểu 948/51000' }
  if (vals.length > 2) return { error: 'Chỉ ghi 2 số: lượt thích / lượt xem' }
  return { likes: vals[0] ?? null, views: vals[1] ?? null }
}

// ---------- tên ẩn danh NC-… / KH-… ----------
const ba = (s: string) => norm(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
function initials(s: string): string {
  return s.split(/[\s-]+/).filter(Boolean).map((t) => { const c = t[0]!.toUpperCase(); return c === 'Đ' ? 'Đ' : norm(c).toUpperCase() }).join('').replace(/[^A-ZĐ]/g, '')
}
const geoCode = (name: string) => GEO_CODE_OVERRIDE[ba(name)] ?? initials(name)
function findWhole(hay: string, needle: string): number {
  let at = -1
  let from = 0
  for (;;) {
    const i = hay.indexOf(needle, from)
    if (i < 0) return at
    if ((i === 0 || hay[i - 1] === ' ') && (i + needle.length === hay.length || hay[i + needle.length] === ' ')) at = i
    from = i + 1
  }
}
function locationCode(loc: string): string | null {
  const t = loc.trim()
  if (!t) return null
  const h = ba(t)
  let best: { name: string; at: number; code: string } | null = null
  const all: [string, string][] = [...PROVINCES.map((u): [string, string] => [ba(u), u]), ...PROVINCE_ALIASES]
  for (const [key, name] of all) {
    const at = findWhole(h, key)
    if (at >= 0 && (!best || at > best.at || (at === best.at && name.length > best.name.length))) best = { name, at, code: geoCode(name) }
  }
  if (!best) for (const d of HANOI_DISTRICTS) { const at = findWhole(h, ba(d)); if (at >= 0 && (!best || at > best.at)) best = { name: d, at, code: 'HN' } }
  if (best) return best.code
  const last = (t.split(/[—–,-]/).map((x) => x.trim()).filter(Boolean).pop() ?? t).replace(/^(thành phố|tỉnh|tp\.?|huyện|quận|thị xã|xã|phường|thị trấn)\s+/i, '').trim()
  const code = initials(last).slice(0, 4)
  return code.length < 2 ? null : code
}
function packageCode(type: string): string | null {
  const t = type.trim()
  if (!t) return null
  const h = ba(t)
  for (const [k, v] of Object.entries(PACKAGE_CODE)) if (findWhole(h, k) >= 0) return v
  const words = h.split(' ').filter((w) => w && !/^\d/.test(w) && !['tang', 'm2', 'phong'].includes(w))
  if (!words.length) return null
  return (words[0]![0]! + (words[1] ?? words[0]!.slice(1))).toUpperCase().replace(/[^A-Z0-9]/g, '')
}
/** NC-<tỉnh>-<tên gọi>-<gói> (hoặc KH-); tự thêm -2, -3… nếu trùng. null nếu thiếu thành phần. */
export function makeAnonymousName(input: { fullName: string; location: string; projectType: string }, existing: string[], prefix = 'NC'): string | null {
  const loc = locationCode(input.location)
  const nm = input.fullName.replace(/\(.*?\)/g, ' ').trim().split(/\s+/).filter(Boolean)
  const nameCode = nm.length ? norm(nm[nm.length - 1]!).toUpperCase().replace(/[^A-Z0-9]/g, '') : ''
  const pkg = packageCode(input.projectType)
  if (!loc || !nameCode || !pkg) return null
  const base = `${prefix}-${loc}-${nameCode}-${pkg}`
  const used = new Set(existing.map((x) => x.trim().toUpperCase()).filter(Boolean))
  let out = base
  for (let i = 2; used.has(out); i++) out = `${base}-${i}`
  return out
}

// ---------- chuyển đổi (batch) ----------
function freeze(p: Profile, c: Criteria) {
  const e = evaluate(p, c)
  return { scoreAtConversion: e.total, rankAtConversion: e.rank ?? '', convertedAt: today(), status: 'da-chuyen-doi' }
}
export function findDuplicateLead(leads: GrowthRecord[], x: { phone?: string; email?: string; name?: string; area?: string }): GrowthRecord | undefined {
  const ph = normPhone(x.phone ?? '')
  const em = (x.email ?? '').trim().toLowerCase()
  return leads.find((l) => !l.deletedAt && ((ph.length >= 9 && normPhone(l.phone ?? '') === ph) || (em && String(l.email ?? '').trim().toLowerCase() === em)))
}

export function convertToLeadOps(p: Profile, c: Criteria, ctx: { user: string; leads: GrowthRecord[] }): BatchOp[] {
  const dup = findDuplicateLead(ctx.leads, { phone: p.phone, email: p.email })
  const stage = 'tiep-can'
  return [
    {
      op: 'create',
      kind: 'lead',
      ref: 'lead',
      data: {
        name: p.anonymousName || p.displayName,
        phone: p.phone ?? '',
        email: p.email ?? '',
        area: p.nextPlace || p.residence || '',
        owner: p.owner || ctx.user,
        sourceResearchId: p.id,
        stage,
        duplicateOf: dup?.id ?? '',
        stageHistory: [{ id: uid('st'), from: '', to: stage, date: today(), by: ctx.user, condition: '', note: dup ? `Trùng với ${dup.id}` : '', evidence: '' }],
        notes: [`Từ Market Research ${p.id}${p.whyNoticed ? ` — ${p.whyNoticed}` : ''}.`, p.profileLink ? `Link: ${p.profileLink}` : ''].filter(Boolean).join('\n'),
      },
    },
    { op: 'save', kind: 'researchProfile', record: { ...p, ...(p.convertedAs ? {} : freeze(p, c)), convertedAs: p.convertedAs === 'customer' ? 'customer' : 'lead', convertedLeadId: '$ref:lead' } },
  ]
}

/** Tên ẩn danh khách: NC-xxx → KH-xxx (không trùng); chưa có thì sinh mới. */
export function customerAnonymousName(p: Profile, existing: string[]): string {
  const used = new Set(existing.map((x) => x.trim().toUpperCase()).filter(Boolean))
  const uniq = (b: string) => { let o = b; for (let i = 2; used.has(o.toUpperCase()); i++) o = `${b}-${i}`; return o }
  if ((p.anonymousName ?? '').startsWith('NC-')) return uniq(`KH-${p.anonymousName.slice(3)}`)
  if (p.anonymousName) return p.anonymousName
  return makeAnonymousName({ fullName: p.displayName ?? '', location: p.nextPlace || p.hometown || p.residence || '', projectType: String(p.nextProjectTypes ?? '').split(' + ')[0] ?? '' }, existing, 'KH') ?? ''
}

export function convertToCustomerOps(p: Profile, c: Criteria, ctx: { user: string; customers: GrowthRecord[]; extra?: GrowthFields }): BatchOp[] {
  const type = String(p.nextProjectTypes ?? '').split(' + ')[0] ?? ''
  const year = new Date().getFullYear()
  const ops: BatchOp[] = [
    {
      op: 'create',
      kind: 'customer',
      ref: 'customer',
      data: {
        fullName: p.displayName ?? '',
        anonymousName: customerAnonymousName(p, ctx.customers.map((x) => x.anonymousName)),
        birthYear: p.ageEstimated ? null : (p.birthYear ?? null),
        ageRange: p.ageEstimated && p.birthYear ? `khoảng ${year - p.birthYear} (ước)` : '',
        occupation: String(p.fields ?? '').split(/\r?\n/)[0]?.replace(/^[•\-\s]+/, '') ?? '',
        residenceArea: p.residence ?? '',
        landLocation: p.nextPlace ?? '',
        projectType: type,
        constructionTimeline: p.nextTimeline ?? '',
        assignedStaff: p.owner || ctx.user,
        sourceLeadId: p.convertedLeadId ?? '',
        sourceResearchId: p.id,
        phone: p.phone ?? '',
        phoneConsent: !!p.phoneConsent,
        initialContactDate: p.foundDate ?? '',
        ...ctx.extra,
        acquisitionSource: [p.entrySource === 'quang-cao-form' ? 'Quảng cáo – form' : 'Market Research', ctx.extra?.acquisitionSource].filter(Boolean).join(' · '),
        notes: `Chuyển từ hồ sơ Bước 0 ${p.id}.${arr(p.formSubmissions).length ? ' Thông tin dự án điền sẵn từ đơn đăng ký — kiểm lại khi gặp khách.' : ''} Ngân sách ở hồ sơ Bước 0 là ước đoán — chưa chép sang.`,
      },
    },
  ]
  const keep = p.convertedAs
    ? { convertedAt: p.convertedAt || today(), scoreAtConversion: p.scoreAtConversion ?? null, rankAtConversion: p.rankAtConversion ?? '', status: 'da-chuyen-doi' }
    : freeze(p, c)
  ops.push({ op: 'save', kind: 'researchProfile', record: { ...p, ...keep, convertedAs: 'customer', convertedCustomerId: '$ref:customer' } })
  return ops
}
/** Gắn customerId vào lead đã tạo từ hồ sơ (gọi kèm convertToCustomerOps). */
export function linkLeadToCustomerOp(lead: GrowthRecord): BatchOp {
  return { op: 'save', kind: 'lead', record: { ...lead, customerId: '$ref:customer' } }
}

export function markFitPatch(p: Profile, c: Criteria, as: 'doi-tac' | 'affiliater'): GrowthFields {
  return { ...(p.convertedAs ? {} : freeze(p, c)), status: 'da-chuyen-doi', convertedAs: p.convertedAs === 'customer' || p.convertedAs === 'lead' ? p.convertedAs : as, ...(as === 'doi-tac' ? { fitPartner: true } : { fitAffiliate: true }) }
}

// ---------- mẫu đơn đăng ký ----------
export interface IntakeQuestion {
  id: string
  text: string
  type: string
  required?: boolean
  mapTo?: string
  options?: string[]
  page?: string
  help?: string
}
export interface IntakeForm {
  version: number
  title: string
  at: string
  note: string
  questions: IntakeQuestion[]
  preset?: string
  variant?: string
}
export function intakeForms(meta?: GrowthRecord): IntakeForm[] {
  const saved = meta?.mrIntakeForms
  let list = (Array.isArray(saved) && saved.length ? saved : [MR_INTAKE_FORM_DEFAULT]) as IntakeForm[]
  for (const preset of MR_INTAKE_FORM_PRESETS as unknown as IntakeForm[]) {
    if (!list.some((f) => f.preset === preset.preset)) list = [...list, { ...preset, version: Math.max(...list.map((f) => f.version)) + 1 }]
  }
  return list
}
export function formByVersion(forms: IntakeForm[], version?: number, variant = 'nha-vuon'): IntakeForm {
  if (version !== undefined) { const f = forms.find((x) => x.version === version); if (f) return f }
  const same = forms.filter((f) => (f.variant ?? 'nha-vuon') === variant)
  const pool = same.length ? same : forms
  return pool[pool.length - 1]!
}

const stripOther = (s: string) => s.replace(/^\s*khác\s*:\s*/i, '').replace(/\s*\+\s*/g, ' và ').trim()
const asText = (v: unknown): string => (v == null ? '' : Array.isArray(v) ? v.map((t) => stripOther(String(t))).filter(Boolean).join(' + ') : stripOther(String(v))).trim()
const asNumber = (v: unknown): number | null => {
  const t = asText(v)
  const n = Number(t.replace(/\./g, '').replace(',', '.'))
  if (t && Number.isFinite(n)) return n
  const m = /\d+(?:,\d+)?/.exec(t)
  return m ? Number(m[0].replace(',', '.')) : null
}
const asBool = (v: unknown): boolean => { const t = norm(asText(v)); return !!t && !['khong', 'no', 'false', '0'].includes(t) }

/** Đáp án đơn → trường hồ sơ + trường khách (mapTo "kh.xxx") + nhu cầu (mapTo "need.job|pain|gain"). */
export function applyForm(form: IntakeForm, answers: Record<string, unknown>): { profile: GrowthFields; customer: GrowthFields } {
  const profile: GrowthFields = {}
  const customer: GrowthFields = {}
  const needs: ReturnType<typeof newNeed>[] = []
  for (const q of form.questions) {
    const a = answers[q.id]
    if (a == null || asText(a) === '') continue
    for (const target of (q.mapTo ?? '').split(',').map((s) => s.trim()).filter(Boolean)) {
      if (target.startsWith('need.')) {
        const kind = target.slice(5)
        const items = Array.isArray(a) ? a.map((x) => stripOther(String(x))) : q.type === 'multi' ? asText(a).split(' + ') : [asText(a)]
        items.map((s) => s.trim()).filter((s) => s && norm(s) !== 'khac').forEach((s, i) => needs.push({ ...newNeed(kind, s), id: `${kind}-form-${q.id}-${i}`, star: q.type === 'longtext', evidence: 'ho-tu-noi' }))
        continue
      }
      const kind = q.type === 'number' || q.type === 'scale' ? 'number' : q.type === 'consent' ? 'bool' : 'text'
      const v = target === 'birthYear' || target === 'staffCount' || target === 'readinessScore' ? asNumber(a) : kind === 'number' && !target.startsWith('kh.') ? asNumber(a) : target === 'phoneConsent' || kind === 'bool' ? asBool(a) : asText(a)
      if (v === null || v === '') continue
      if (target === 'fears') {
        needs.push({ ...newNeed('pain', String(v)), id: `pain-form-${q.id}`, star: true, evidence: 'ho-tu-noi' })
        continue
      }
      if (target.startsWith('kh.')) customer[target.slice(3)] = kind === 'number' ? asNumber(a) : v
      else profile[target] = v
    }
  }
  if (needs.length) profile.needs = needs
  return { profile, customer }
}

export function findProfileByContact(profiles: Profile[], phone: string, email: string, externalId?: string): { profile: Profile; sameSubmission: boolean } | null {
  const ph = normPhone(phone)
  const em = email.trim().toLowerCase()
  if (externalId) for (const p of profiles) if (arr(p.formSubmissions).some((s) => s.externalId === externalId)) return { profile: p, sameSubmission: true }
  for (const p of profiles) if ((ph.length >= 9 && normPhone(p.phone ?? '') === ph) || (em.includes('@') && String(p.email ?? '').trim().toLowerCase() === em)) return { profile: p, sameSubmission: false }
  return null
}

export interface IntakeInput {
  form: IntakeForm
  answers: Record<string, unknown>
  via: string
  submittedAt?: string
  externalId?: string
  campaignId?: string
  channelId?: string
}
/** Nhập một đơn: tạo hồ sơ mới (+ lead "dang-ky") hoặc thêm đơn vào hồ sơ trùng SĐT/email. */
export function intakeOps(input: IntakeInput, ctx: { profiles: Profile[]; leads: GrowthRecord[]; user: string; criteria: Criteria }): { ops: BatchOp[]; error?: string; duplicate?: boolean; created?: boolean; linkLead?: boolean } {
  const { profile: prof } = applyForm(input.form, input.answers)
  const name = String(prof.displayName ?? '').trim()
  const phone = String(prof.phone ?? '')
  const email = String(prof.email ?? '')
  if (!name && !phone && !email) return { ops: [], error: 'Đơn cần ít nhất tên, số điện thoại hoặc email.' }
  const now = new Date().toISOString()
  const sub = { id: uid('don'), formVersion: input.form.version, submittedAt: input.submittedAt || now, via: input.via, externalId: input.externalId ?? '', answers: input.answers, extra: {} }
  const hit = findProfileByContact(ctx.profiles, phone, email, sub.externalId)
  if (hit?.sameSubmission) return { ops: [], duplicate: true }
  const day = sub.submittedAt.slice(0, 10) || today()
  const leadOp = (p: { name: string; phone: string; email: string; area: string; campaignId: string; channelId: string; owner: string; id: string }): BatchOp => {
    const dup = findDuplicateLead(ctx.leads, { phone: p.phone, email: p.email })
    return { op: 'create', kind: 'lead', ref: 'lead', data: { name: p.name, phone: p.phone, email: p.email, area: p.area, campaignId: p.campaignId, channelId: p.channelId, owner: p.owner, sourceResearchId: p.id, stage: 'dang-ky', duplicateOf: dup?.id ?? '', stageHistory: [{ id: uid('st'), from: '', to: 'dang-ky', date: day, by: ctx.user, condition: '', note: dup ? `Trùng với ${dup.id}` : '', evidence: '' }], notes: `Đơn đăng ký Zoom 1-1 (${input.via}) — hồ sơ Bước 0 ${p.id}.` } }
  }
  if (hit) {
    const d = hit.profile
    const fill = Object.fromEntries(Object.entries(prof).filter(([k]) => k !== 'needs' && (d[k] === '' || d[k] === null || d[k] === false || (Array.isArray(d[k]) && !d[k].length))))
    const needs = [...arr(d.needs), ...arr(prof.needs).filter((n) => !arr(d.needs).some((k) => k.kind === n.kind && norm(k.text) === norm(n.text))).map((n) => ({ ...n, id: uid(n.kind) }))]
    const next: Profile = { ...d, ...fill, needs, formSubmissions: [...arr(d.formSubmissions), sub], entrySource: d.entrySource || 'quang-cao-form', intakeStatus: advanceIntake(d.intakeStatus ?? '', 'moi-dang-ky'), campaignId: d.campaignId || input.campaignId || '', channelId: d.channelId || input.channelId || '' }
    const ops: BatchOp[] = []
    if (!d.convertedLeadId || !ctx.leads.some((l) => l.id === d.convertedLeadId)) {
      ops.push(leadOp({ name: next.anonymousName || next.displayName, phone: next.phone ?? '', email: next.email ?? '', area: next.nextPlace || next.residence || '', campaignId: next.campaignId, channelId: next.channelId, owner: next.owner || ctx.user, id: d.id }))
      next.convertedLeadId = '$ref:lead'
    }
    ops.push({ op: 'save', kind: 'researchProfile', record: next })
    return { ops, created: false }
  }
  const anon = makeAnonymousName({ fullName: name, location: String(prof.nextPlace ?? prof.residence ?? ''), projectType: String(prof.nextProjectTypes ?? '').split(' + ')[0] ?? '' }, ctx.profiles.map((p) => p.anonymousName), 'NC') ?? ''
  const ops: BatchOp[] = [
    {
      op: 'create',
      kind: 'researchProfile',
      ref: 'profile',
      data: { foundDate: day, researcher: ctx.user, owner: ctx.user, criteriaVersion: ctx.criteria.version, ...prof, anonymousName: anon, displayName: name || phone || email, entrySource: 'quang-cao-form', intakeStatus: 'moi-dang-ky', formSubmissions: [sub], campaignId: input.campaignId ?? '', channelId: input.channelId ?? '', whyNoticed: `Đăng ký tư vấn qua ${input.via}` },
    },
    leadOp({ name: anon || name || phone, phone, email, area: String(prof.nextPlace ?? prof.residence ?? ''), campaignId: input.campaignId ?? '', channelId: input.channelId ?? '', owner: ctx.user, id: '$ref:profile' }),
  ]
  // Lead tạo sau hồ sơ nên không tham chiếu ngược được trong cùng batch: người gọi patch convertedLeadId sau (linkLead).
  return { ops, created: true, linkLead: true }
}

// ---------- Zoom ----------
export function upcomingZooms(profiles: Profile[], day: string, to: string) {
  return profiles
    .flatMap((p) => arr(p.zoomSessions).filter((z) => z.status === 'da-dat' && z.scheduledAt && String(z.scheduledAt).slice(0, 10) >= day && String(z.scheduledAt).slice(0, 10) <= to).map((z) => ({ p, z })))
    .sort((a, b) => String(a.z.scheduledAt).localeCompare(String(b.z.scheduledAt)))
}
export function missingRecordings(profiles: Profile[]) {
  return profiles.flatMap((p) => arr(p.zoomSessions).filter((z) => z.status === 'da-dien-ra' && !arr(z.recordings).length).map((z) => ({ p, z })))
}
export const nextZoom = (p: Profile) => arr(p.zoomSessions).filter((z) => z.status === 'da-dat' && z.scheduledAt).sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt)))[0]
export const latestSubmission = (p: Profile) => [...arr(p.formSubmissions)].sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)))[0]
export const recordingKind = (url: string) => { const t = url.toLowerCase(); return t.includes('youtube.com') || t.includes('youtu.be') ? 'YouTube' : t.includes('zoom.us') || t.includes('zoom.com') ? 'Zoom cloud' : 'Link khác' }

/** Ghi nhận ký hợp đồng tư vấn: khách (nếu chưa có) + hợp đồng; khách lên Bước 1. */
export function signContractOps(p: Profile, c: Criteria, ctx: { user: string; customers: GrowthRecord[]; lead?: GrowthRecord; date: string; fee: number | null; formExtra: GrowthFields }): BatchOp[] {
  const ops: BatchOp[] = []
  const haveCustomer = !!p.convertedCustomerId && ctx.customers.some((x) => x.id === p.convertedCustomerId)
  const cust = haveCustomer ? p.convertedCustomerId : '$ref:customer'
  const base: Profile = { ...p }
  if (!haveCustomer) {
    ops.push(...convertToCustomerOps(p, c, { user: ctx.user, customers: ctx.customers, extra: ctx.formExtra }))
    ops.pop()
    Object.assign(base, p.convertedAs ? { convertedAt: p.convertedAt || today(), scoreAtConversion: p.scoreAtConversion ?? null, rankAtConversion: p.rankAtConversion ?? '' } : freeze(p, c), { convertedAs: 'customer', convertedCustomerId: '$ref:customer' })
  }
  ops.push({ op: 'create', kind: 'contract', ref: 'contract', data: { customerId: cust, contractDate: ctx.date, signedDesignFee: ctx.fee, contractStatus: 'da-ky' } })
  if (haveCustomer) ops.push({ op: 'save', kind: 'customer', record: { ...(ctx.customers.find((x) => x.id === cust) as GrowthRecord), contractStatus: 'da-ky' } })
  if (ctx.lead && ctx.lead.stage !== 'ky-hop-dong') {
    ops.push({ op: 'save', kind: 'lead', record: { ...ctx.lead, customerId: ctx.lead.customerId || cust, stage: 'ky-hop-dong', stageHistory: [...arr(ctx.lead.stageHistory), { id: uid('st'), from: ctx.lead.stage, to: 'ky-hop-dong', date: ctx.date, by: ctx.user, condition: 'Hợp đồng tư vấn đã ký', note: '$ref:contract', evidence: '$ref:contract' }] } })
  }
  ops.push({ op: 'save', kind: 'researchProfile', record: { ...base, intakeStatus: isIntake(p) ? 'da-chot' : p.intakeStatus, status: 'da-chuyen-doi' } })
  return ops
}
/** Trường khách điền sẵn từ mọi đơn của hồ sơ (kh.*). */
export function customerExtraFromForms(p: Profile, forms: IntakeForm[]): GrowthFields {
  let out: GrowthFields = {}
  for (const s of [...arr(p.formSubmissions)].sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)))) out = { ...out, ...applyForm(formByVersion(forms, s.formVersion), s.answers ?? {}).customer }
  return out
}

// ---------- nhập nhanh ----------
export function quickCaptureData(x: { name: string; link: string; why: string; sourceId: string; status: string; picks: string[]; userName: string; criteria: Criteria; quickShots?: string[] }, picksDef: { label: string; buy?: boolean; partner?: boolean; affiliate?: boolean }[], anonymous: string): GrowthFields {
  const day = today()
  const chosen = picksDef.filter((p) => x.picks.includes(p.label))
  const out: GrowthFields = { foundDate: day, researcher: x.userName, owner: x.userName, criteriaVersion: x.criteria.version, entrySource: 'tu-nghien-cuu', anonymousName: anonymous, displayName: x.name.trim(), profileLink: x.link.trim(), whyNoticed: x.why.trim(), sourceId: x.sourceId }
  out.signals = chosen.filter((p) => p.buy).map((p) => newSignal(p.label, day, x.link.trim(), x.status === 'da-xay' ? 'Đã triển khai xong một dự án' : ''))
  const partner = chosen.filter((p) => p.partner)
  const aff = chosen.filter((p) => p.affiliate)
  if (partner.length) { out.fitPartner = true; out.fitPartnerNote = partner.map((p) => p.label).join('; ') }
  if (aff.length) { out.fitAffiliate = true; out.fitAffiliateNote = aff.map((p) => p.label).join('; ') }
  if (x.status === 'da-xay' || x.status === 'dang-xay')
    out.houses = [{ ...newHouse(), name: x.status === 'da-xay' ? 'Dự án đã triển khai (ghi nhanh — bổ sung sau)' : 'Dự án đang triển khai (ghi nhanh — bổ sung sau)', status: x.status === 'da-xay' ? 'da-xong' : 'dang-xay', link: x.link.trim() }]
  const ch = channelOf(x.link)
  out.socials = x.link.trim() && ch ? [{ ...newSocial(), channel: ch, url: x.link.trim() }] : []
  if (x.quickShots?.length) out.quickShots = x.quickShots
  return out
}

export const NEED_DEFS = MR_NEED_DEFS

/** Dòng đầu của ô nhiều dòng, bỏ gạch đầu dòng (dùng làm mô tả ngắn). */
export const firstLine = (v: unknown): string => String(v ?? '').split(/\r?\n/)[0]?.replace(/^[•\-\s]+/, '') ?? ''

// ---------- nhóm ý cho vòng tròn chủ đề (PC/yc của plugin) ----------
export interface GroupItem { label: string; ids: string[] }
export interface IdeaGroup { key: 'job' | 'pain' | 'gain' | 'motivation' | 'topic'; items: GroupItem[] }
function groupBy(list: Profile[], get: (p: Profile) => string[]): GroupItem[] {
  const m = new Map<string, GroupItem>()
  for (const p of list)
    for (const [k, label] of dedupe(get(p).map((s) => s.trim()).filter(Boolean))) {
      const o = m.get(k)
      if (o) o.ids.push(p.id)
      else m.set(k, { label, ids: [p.id] })
    }
  return [...m.values()].sort((a, b) => b.ids.length - a.ids.length || a.label.localeCompare(b.label, 'vi'))
}
export function ideaGroups(list: Profile[]): IdeaGroup[] {
  const need = (kind: string) => (p: Profile) => arr(p.needs).filter((n) => n.kind === kind).map((n) => String(n.text ?? ''))
  return [
    { key: 'job', items: groupBy(list, need('job')) },
    { key: 'pain', items: groupBy(list, need('pain')) },
    { key: 'gain', items: groupBy(list, need('gain')) },
    { key: 'motivation', items: groupBy(list, (p) => splitPlus(p.motivations)) },
    { key: 'topic', items: groupBy(list, (p) => arr(p.contents).flatMap((c) => splitPlus(c.topics))) },
  ]
}
