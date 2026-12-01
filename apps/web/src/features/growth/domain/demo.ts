// Bộ dữ liệu demo "CASE GIẢ LẬP – DỮ LIỆU MINH HỌA": port từ plugin (Ad / I2 / i1).
// Dựng sẵn toàn bộ bản ghi trong bộ nhớ (tính xếp hạng bằng reports-calc) rồi gửi một lượt /batch với isDemo=true;
// quan hệ nối bằng "$ref:<ref>". Bản ghi demo mang mã có chữ D (10X-CUS-D00001).
import type { GrowthFields, GrowthKind, GrowthRecord } from '@aios/shared'
import { MR_BRIEF_DEFAULT } from '@aios/shared'
import { growthApi, type BatchOp } from '../growth-api'
import { addDays, norm, normPhone, today, uid } from '../lib/format'
import { DEFAULT_RANK_CRITERIA, LEAD_CRITERIA, LEAD_STAGES, computeRanking, type RankScore, autoScores, rankingContext } from './reports-calc'
import {
  CONSULT_PARTS, CTA_LINK, CTA_TEXT, DEMO_CUSTOMERS, DEMO_FEATURES, DEMO_MR, DEMO_PROVINCE_CODES, DEMO_WHO,
  INTERVIEW_PARTS, JOURNEY_STAGES, SURVEY_SECTIONS, SURVEY_TITLE,
} from './demo-data'

export const DEMO_TAG = 'CASE GIẢ LẬP – DỮ LIỆU MINH HỌA'

/** Mô tả hiển thị ở tab "Dữ liệu demo". */
export const DEMO_DESCRIPTION =
  'Bộ demo gồm 15 khách giả lập (có Anh Minh 44 tuổi, chủ chuỗi 3 quán cà phê, doanh thu năm ~12 tỷ, 25 nhân sự, 4 quy trình muốn tự động hoá, ngân sách đầu tư công nghệ – AI 240 triệu, đã xem 27 giải pháp mẫu, trao đổi 2 đơn vị, dự kiến triển khai trong 8 tuần), hợp đồng minh hoạ, lượt xếp hạng, 6 đặc điểm, 3 WHO, chiến dịch, lead, tư vấn. Mã có chữ D (10X-CUS-D00001). Không bao giờ vào báo cáo thật.'

/** Bộ sinh số giả ngẫu nhiên có hạt giống (C2) — giữ nguyên để số liệu demo giống plugin. */
function lcg(seed: number) {
  let t = seed
  return () => ((t = (t * 1664525 + 1013904223) % 4294967296), t / 4294967296)
}

const ref = (r: string) => `$ref:${r}`

function customerAnon(w: { name: string; land: string }): string {
  const code = DEMO_PROVINCE_CODES[w.land.split('—').pop()!.trim()] ?? 'XX'
  const last = norm(w.name.replace(/\(.*\)/, '').trim().split(' ').pop() ?? '').toUpperCase()
  return `KH-${code}-${last}-SME`
}

const NC_PLACE: Record<string, string> = { 'ha noi': 'HN', 'ha nam': 'HNA', 'nam dinh': 'NĐ', 'thai binh': 'TB' }
/** Tên ẩn danh hồ sơ MR: NC-<nơi>-<tên>-<gói> (gần giống xa() của plugin). */
function mrAnon(fullName: string, place: string, types: string): string {
  const seg = (place.split(/[—–,-]/).map((s) => s.trim()).filter(Boolean).pop() ?? place).trim()
  const key = norm(seg)
  const initials = seg.split(/[\s-]+/).filter(Boolean).map((t) => (t[0] === 'Đ' || t[0] === 'đ' ? 'Đ' : norm(t[0]).toUpperCase())).join('').replace(/[^A-ZĐ]/g, '').slice(0, 4)
  const pc = NC_PLACE[key] ?? initials
  const name = norm(fullName.replace(/\(.*?\)/g, ' ').trim().split(/\s+/).pop() ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const t0 = (types.split(' + ')[0] ?? '').trim()
  const tc = norm(t0).includes('doanh nghiep nho') ? 'SME' : norm(t0).split(' ').filter(Boolean).slice(0, 2).map((s, _i, a) => (a.length === 1 ? s.slice(0, 2) : s[0])).join('').toUpperCase()
  return `NC-${pc}-${name}-${tc}`
}

interface Patch {
  ref: string
  kind: GrowthKind
  patch: GrowthFields
}

export interface DemoPlan {
  ops: BatchOp[]
  /** Sửa bản ghi vừa tạo khi cần mã của bản ghi tạo sau (vòng quan hệ lead ↔ khách). */
  patches: Patch[]
  runRef: string
  brief: GrowthFields
}

/** Dựng toàn bộ bản ghi demo. */
export function buildDemoPlan(o: { revenueBasis: string; userName: string; now?: Date }): DemoPlan {
  const now = o.now ?? new Date()
  const n = today(now)
  const iso = now.toISOString()
  const by = o.userName
  const t = lcg(20261116)
  const ops: BatchOp[] = []
  const patches: Patch[] = []
  let seq = 0
  const add = (kind: GrowthKind, data: GrowthFields, name?: string) => {
    const r = name ?? `${kind}-${seq++}`
    ops.push({ op: 'create', kind, data, isDemo: true, ref: r, origin: 'demo' })
    return r
  }
  const patch = (r: string, kind: GrowthKind, p: GrowthFields) => patches.push({ ref: r, kind, patch: p })

  // ---- mẫu khảo sát ----
  const tpl = add('surveyTemplate', { name: SURVEY_TITLE, version: 1, sections: SURVEY_SECTIONS, serviceLine: 'nha-vuon-1-2-tang' }, 'tpl')

  // ---- khách + hợp đồng + phiếu + phỏng vấn + bằng chứng ----
  const custRefs: string[] = []
  const localContracts: GrowthRecord[] = []
  for (let g = 0; g < DEMO_CUSTOMERS.length; g++) {
    const w = DEMO_CUSTOMERS[g]
    const cr0 = add('customer', {
      fullName: w.name,
      anonymousName: customerAnon(w),
      birthYear: now.getFullYear() - Number(w.age),
      occupation: w.job,
      landLocation: w.land,
      landArea: w.area,
      landStatus: w.tier === 'low' && g % 2 ? 'Có quy trình nhưng còn rời rạc' : 'Đã có quy trình, dữ liệu rõ ràng',
      projectType: `Dự án tăng trưởng ${w.floors} phòng ban`,
      numberOfFloors: w.floors,
      numberOfBedrooms: w.beds,
      householdMembers: w.members,
      intendedUsers: w.users,
      constructionTimeline: w.timeline,
      constructionBudget: w.budget,
      decisionRole: w.role,
      designProblem: w.problem,
      acquisitionSource: w.source,
      initialContactDate: addDays(n, -200 + g * 7),
      contractStatus: 'hoan-thanh',
      surveyStatus: g < 12 ? 'hoan-thanh' : 'chua-bat-dau',
      interviewStatus: g < 6 ? 'hoan-thanh' : 'chua-bat-dau',
      notes: `CASE GIẢ LẬP – DỮ LIỆU MINH HỌA. ${g === 0 ? 'Dự kiến tự động hoá ~17 quy trình. Đã thử 27 công cụ, trao đổi 2 đơn vị.' : ''}`.trim(),
    }, `cust${g}`)
    const cr = ref(cr0)
    custRefs.push(cr)
    const b = w.tier === 'top' ? 6e7 + Math.round(t() * 20) * 1e6 : w.tier === 'mid' ? 4e7 + Math.round(t() * 15) * 1e6 : 28e6 + Math.round(t() * 10) * 1e6
    const x = Math.round(b * (w.tier === 'low' ? 0.55 : 0.38))
    const S = addDays(n, -180 + g * 7)
    const A = w.tier === 'top' ? 0 : w.tier === 'mid' ? (g % 3 === 0 ? 1 : 0) : 2
    const inst = [0.5, 0.3, 0.2].map((I, N) => {
      const od = addDays(S, N * 30)
      const paid = !(w.tier === 'low' && N === 2)
      return { id: uid('inst'), label: `Đợt ${N + 1}`, dueDate: od, amountDue: Math.round(b * I), paidDate: paid ? addDays(od, N < A ? 12 : 0) : '', amountPaid: paid ? Math.round(b * I) : null }
    })
    const con: GrowthFields = {
      customerId: cr,
      contractDate: S,
      signedDesignFee: b,
      discounts: w.tier === 'low' ? 2e6 : 0,
      refunds: 0,
      contractStatus: 'hoan-thanh',
      recognizedRevenue: b - (w.tier === 'low' ? 2e6 : 0),
      installments: inst,
      directDesignCost: g === 14 ? null : x,
      additionalServiceCost: w.tier === 'low' ? 6e6 : 15e5,
      acquisitionCostAllocated: 3e6,
      salesCostAllocated: 2e6,
      deliveryStatus: 'Đã bàn giao',
      completionDate: addDays(S, 75),
      satisfactionScore: w.tier === 'top' ? 9 + Math.round(t()) : w.tier === 'mid' ? 7 + Math.round(t()) : 5 + Math.round(t() * 2),
      verifiedReferrals: w.tier === 'top' ? 1 + Math.round(t() * 2) : w.tier === 'mid' ? Math.round(t()) : 0,
      complaints: w.tier === 'low' ? 2 : 0,
      latePayments: A,
      notes: 'CASE GIẢ LẬP – DỮ LIỆU MINH HỌA. Phí và chi phí là số minh hoạ.',
    }
    const conRef = add('contract', con, `con${g}`)
    localContracts.push({ id: conRef, deletedAt: null, ...con } as GrowthRecord)
    if (g < 12) {
      const I: GrowthFields = {
        A1: w.problem,
        A2: w.users.includes('Toàn công ty') ? ['Nhiều bộ phận cùng dùng'] : w.users.includes('Đội bán hàng') ? ['Đội bán hàng'] : ['Chủ doanh nghiệp'],
        A3: w.land,
        A4: 'Đã có quy trình, dữ liệu rõ ràng',
        A5: `${w.floors} phòng ban`,
        A6: w.members,
        A7: w.timeline.includes('tuần') ? 'Dưới 3 tháng' : w.timeline,
        A8: w.budget,
        C1: w.problem,
        C2: g === 0 ? 27 : Math.round(5 + t() * 30),
        C4: g % 4 === 0 ? 'Có' : 'Không',
        D1: ['Tự tìm công cụ trên Internet', 'Tự sắp xếp quy trình'],
        'D-internet-ketqua': 'Có nhiều ý tưởng nhưng rối',
        'D-internet-lydo': 'Công cụ không hợp quy mô và cách làm của công ty',
        E1: w.source,
        E2: g === 0 ? 2 : Math.round(1 + t() * 3),
        E3: 'Phương pháp rõ, hiểu cách vận hành của công ty',
        F4: w.tier === 'top' ? 9 : 7,
        F5: w.tier === 'top' ? 9 : w.tier === 'mid' ? 7 : 4,
        G1: w.tier === 'top' ? 'Lần đầu có người hỏi kỹ công ty vận hành thế nào rồi mới đề xuất công cụ.' : '',
      }
      if (I.C4 === 'Có') I.C4b = 'Hai đồng sáng lập muốn ưu tiên khác nhau'
      add('surveyResponse', { customerId: cr, templateId: ref(tpl), templateVersion: 1, answers: I, status: 'da-nop', respondedAt: addDays(n, -40 + g), collectedBy: 'Nhân viên A (giả lập)', channel: 'Gọi điện' })
    }
    if (g < 6) {
      const parts: GrowthFields[] = INTERVIEW_PARTS.map((e: GrowthFields) => ({ partId: e.id, verbatim: '', interpretation: '', painTags: [], behaviorTags: [], triggerTags: [], needsVerification: false, probesAsked: [] }))
      parts[0].verbatim = g % 2 ? 'Tôi ôm hết việc, nghỉ một ngày là cửa hàng rối nên phải tính chuyện làm lại hệ thống.' : 'Nghe nói về AI lâu rồi mà cứ để đó vì không biết bắt đầu từ đâu.'
      parts[0].triggerTags = g % 2 ? ['Chủ quá tải, cần người đỡ việc'] : ['Vừa mở thêm chi nhánh']
      parts[1].verbatim = 'Xem cả chục phần mềm nhưng cái nào cũng có chỗ không hợp công ty mình.'
      parts[1].painTags = ['Xem nhiều công cụ không chọn được', 'Công cụ khó với nhân sự lớn tuổi']
      parts[1].interpretation = 'Khách cần phương pháp chọn lộ trình hơn là thêm công cụ.'
      parts[2].behaviorTags = ['Tự tìm công cụ trên mạng', 'So sánh nhiều đơn vị']
      parts[4].verbatim = 'Ai làm chủ mà đang ôm hết việc thì nên vẽ bản đồ vận hành trước rồi mới mua công cụ.'
      const ir = add('interview', {
        customerId: cr, interviewer: 'Nhân viên A (giả lập)', startedAt: addDays(n, -30 + g) + 'T09:00:00.000Z', elapsedSec: 45 * 60 - g * 60,
        status: 'hoan-thanh', currentPart: 'p5', parts, recordingConsent: false, summary: 'Tóm tắt giả lập.',
      })
      const ev = (sourceField: string, category: string, content: string, verification: string, verifiedBy?: string) =>
        add('evidence', { customerId: cr, sourceType: 'interview', sourceId: ref(ir), sourceField, category, content, author: 'khach-noi-nguyen-van', verification, ...(verifiedBy ? { verifiedBy } : {}) })
      ev('Phần 2 · nguyên văn', 'pain', parts[1].verbatim, 'da-xac-minh', 'Nhân viên A (giả lập)')
      ev('Phần 1 · nguyên văn', 'trigger', parts[0].verbatim, 'chua-xac-minh')
      ev('Phần 5 · nguyên văn', 'referral-signal', parts[4].verbatim, 'chua-xac-minh')
    }
  }

  // ---- tiêu chí + lượt xếp hạng đã chốt ----
  const revenueBasis = o.revenueBasis
  const crs = add('criteriaSet', { name: 'Bộ tiêu chí Tony Hoang mặc định', versionId: 'v1', criteria: DEFAULT_RANK_CRITERIA, missingDataRule: 'loai-khoi-xep-hang', revenueBasis, locked: true }, 'crs')
  const setRec = { id: ref(crs), criteria: DEFAULT_RANK_CRITERIA, missingDataRule: 'loai-khoi-xep-hang', revenueBasis } as unknown as GrowthRecord
  const custRecs = custRefs.map((id) => ({ id, deletedAt: null }) as unknown as GrowthRecord)
  const runBase = { periodFrom: '', periodTo: '', topPercent: 20, absoluteMinScore: null, tieRule: 'lay-het-dong-diem', scores: [] as RankScore[] }
  const rc = rankingContext(runBase as unknown as GrowthRecord, setRec, custRecs, localContracts)
  const auto = autoScores(rc.ids, DEFAULT_RANK_CRITERIA as unknown as GrowthRecord[], { econ: rc.econ, contracts: localContracts })
  const manual: RankScore[] = []
  custRefs.forEach((cr, g) => {
    const tier = DEMO_CUSTOMERS[g].tier
    manual.push({ customerId: cr, key: 'ease-of-service', value: tier === 'top' ? 9 : tier === 'mid' ? 7 : 4, source: 'manual', note: 'Giả lập' })
    manual.push({ customerId: cr, key: 'positioning-fit', value: tier === 'top' ? 9 : tier === 'mid' ? 6 : 3, source: 'manual', note: 'Giả lập' })
  })
  const runRec = { ...runBase, scores: [...auto, ...manual] } as unknown as GrowthRecord
  const ranked = computeRanking(runRec, setRec, custRecs, localContracts)
  const topSet = new Set(ranked.rows.filter((r) => r.inTop).map((r) => r.customerId))
  const run = add('rankingRun', {
    name: 'Lượt giả lập Top 20%', criteriaSetId: ref(crs), criteriaVersionId: 'v1', ...runBase, scores: [...auto, ...manual],
    status: 'da-chot', finalizedAt: iso, results: ranked.rows, topCount: ranked.topCount, eligibleCount: ranked.eligibleCount,
  }, 'run')

  // ---- đặc điểm ----
  const feaRefs: string[] = []
  DEMO_FEATURES.forEach((g: GrowthFields, k: number) => {
    const obs: GrowthFields[] = []
    const fr = `fea${k}`
    custRefs.forEach((cr, c) => {
      if (c === 13) return
      const x = topSet.has(cr) ? g.pTop : g.pRest
      const v = t() < 0.08 ? 'chua-ro' : t() < x ? 'co' : 'khong'
      obs.push({ id: uid('obs'), customerId: cr, featureId: '', value: v, evidenceIds: [], note: '', createdAt: iso, updatedAt: iso, origin: 'user' })
    })
    const assessments = k < 3 ? [{ rankingRunId: ref(run), stability: 4, observableBeforeSale: 5, fitCapability: 5, marketingUsability: 4, confidence: 3, selected: true, note: 'Giả lập', updatedAt: iso }] : []
    add('feature', { name: g.name, category: g.category, description: 'CASE GIẢ LẬP', dataType: 'boolean', identificationRule: g.rule, evidenceSource: 'Phiếu khảo sát + phỏng vấn', observableBeforePurchase: true, observations: obs, assessments }, fr)
    patch(fr, 'feature', { observations: obs.map((x) => ({ ...x, featureId: ref(fr) })) })
    feaRefs.push(fr)
  })
  const featNames = DEMO_FEATURES.slice(0, 3).map((f: GrowthFields) => f.name)

  // ---- WHO + thử nghiệm ----
  const whoRefs: string[] = []
  DEMO_WHO.forEach((w: GrowthFields, g: number) => {
    const st = g === 0 ? 'dang-thu-nghiem' : 'cho-nghien-cuu'
    const wr = add('who', {
      ...w,
      context: 'CASE GIẢ LẬP — ' + w.whoIs,
      trigger: g === 0 ? 'Chủ quá tải, mọi việc dồn về một người' : 'Có quy trình, có ngân sách, đội ngũ đã lớn',
      urgentProblem: 'Không biết công cụ nào hợp công ty',
      desiredOutcome: 'Lộ trình hợp cách vận hành, ít phải sửa khi triển khai',
      triedSolutions: 'Xem công cụ trên mạng, hỏi người quen',
      financialCondition: 'Ngân sách đầu tư 300–500 triệu',
      decisionAuthority: 'Chủ doanh nghiệp là người quyết định',
      buyingTimeline: '3–6 tháng',
      whyKisato: 'Có phương pháp xác định nhu cầu trước khi mua công cụ',
      top20Evidence: "Giả lập: 3/3 khách Top có đặc điểm 'đội bán hàng là người dùng chính'",
      interviewEvidence: 'Giả lập: câu nói phần 2 phỏng vấn',
      unverifiedAssumptions: 'Tỷ lệ chuyển đổi qua kênh online',
      approach: 'Nội dung về giải phóng chủ khỏi việc vặt',
      testMessage: 'Chủ quá tải: vẽ quy trình trước, chọn công cụ sau',
      validationCriteria: '≥ 10 lead A/B và ≥ 2 hợp đồng trong 60 ngày',
      owner: 'Tony Hoang (giả lập)',
      status: st,
      priority: g === 0 ? 'uu-tien' : g === 1 ? 'du-phong' : '',
      linkedFeatureIds: feaRefs.slice(0, 3).map(ref),
      linkedCustomerIds: custRefs.filter((c) => topSet.has(c)),
      rankingRunId: ref(run),
      history: [{ at: iso, by: 'demo', action: 'Tạo giả thuyết (CASE GIẢ LẬP)', toStatus: st, note: DEMO_TAG }],
    }, `who${g}`)
    whoRefs.push(wr)
  })
  add('experiment', { whoId: ref(whoRefs[0]), whoVersion: 1, name: 'Thử 60 ngày — nội dung chủ quá tải', metric: 'Lead A/B, hợp đồng', successCriteria: '≥ 10 lead A/B và ≥ 2 hợp đồng', startDate: addDays(n, -30), endDate: addDays(n, 30), result: 'chua-co' })

  // ---- chiến dịch, thông điệp, kênh, nội dung ----
  const journey = JOURNEY_STAGES.map((s: GrowthFields) => ({ ...s, customerAction: '', customerQuestion: '', fear: '', needToBelieve: '', proofNeeded: '', kisatoAction: '', exitCondition: '' }))
  journey[0].customerAction = 'Chủ ốm một tuần, công ty rối, bàn chuyện làm lại hệ thống'
  journey[1].customerAction = 'Lướt video AI cho doanh nghiệp trên mạng'
  journey[2].customerQuestion = 'Công cụ nào nhân viên dùng được ngay?'
  const w0 = DEMO_WHO[0]
  const cmp = add('campaign', {
    name: 'Chiến dịch giả lập — Chủ quá tải',
    whoHypothesisId: ref(whoRefs[0]),
    whoSnapshot: {
      whoId: ref(whoRefs[0]), version: 1, takenAt: iso, code: w0.code, name: w0.name, features: featNames,
      pain: 'Không biết công cụ nào hợp công ty', trigger: 'Chủ quá tải, mọi việc dồn về một người',
      decisionCondition: ['Ngân sách đầu tư 300–500 triệu', 'Chủ doanh nghiệp là người quyết định', '3–6 tháng'].join(' · '),
      evidence: ["Giả lập: 3/3 khách Top có đặc điểm 'đội bán hàng là người dùng chính'", 'Giả lập: câu nói phần 2 phỏng vấn'].join('\n'),
      unknowns: 'Tỷ lệ chuyển đổi qua kênh online',
    },
    journey, startDate: n, budget: 3e7,
    costEntries: [
      { id: uid('cost'), date: addDays(n, -25), type: 'marketing', amount: 8e6, channelId: '', note: 'Quảng cáo (giả lập)' },
      { id: uid('cost'), date: addDays(n, -10), type: 'marketing', amount: 6e6, channelId: '', note: 'Quảng cáo (giả lập)' },
      { id: uid('cost'), date: addDays(n, -8), type: 'sales', amount: 4e6, channelId: '', note: 'Thời gian tư vấn (giả lập)' },
    ],
  }, 'cmp')
  add('message', {
    campaignId: ref(cmp), whoHypothesisId: ref(whoRefs[0]), label: 'Phiên bản 1', version: 1,
    who: 'Chủ doanh nghiệp đang ôm hết việc, sắp đầu tư AI', context: 'Chủ làm 14 tiếng mỗi ngày, việc gì cũng chờ chủ duyệt.',
    pain: 'Xem hàng chục công cụ vẫn không biết cái nào hợp công ty.', consequence: 'Mua xong mới thấy nhân viên không dùng thì bỏ rất phí.',
    mechanism: 'Bản đồ vận hành trước — quy trình sau — công cụ cuối cùng.', desiredOutcome: 'Một hệ thống chạy được khi chủ vắng mặt, cả đội cùng dùng.',
    cta: CTA_TEXT, link: CTA_LINK, approval: 'da-duyet', approvedBy: 'giả lập',
  })
  const chn = add('channel', { name: 'Facebook (giả lập)', reason: 'Khách Top đến nhiều từ Facebook', whoHypothesisId: ref(whoRefs[0]), customerBehavior: 'Đọc bài dài buổi tối', budget: 2e7, timeframe: '60 ngày', owner: 'Nhân viên B (giả lập)', kpi: '10 lead A/B', priority: 1 }, 'chn')
  add('channel', { name: 'Giới thiệu từ khách cũ (giả lập)', reason: 'Khách Top có tín hiệu giới thiệu', whoHypothesisId: ref(whoRefs[0]), customerBehavior: 'Hỏi người quen đã làm', budget: 5e6, timeframe: '60 ngày', owner: 'Nhân viên A (giả lập)', kpi: '3 lead A', priority: 2 })
  const topics = [
    'Hệ thống chạy khi chủ vắng mặt', 'Vì sao thử 27 công cụ vẫn chưa chọn được', '3 lỗi khi mua phần mềm cho nhân viên', 'Chuỗi 3 quán cà phê cắt 40% việc tay nhờ AI Agent',
    'Bản đồ vận hành trước khi mua công cụ', 'Hỏi đáp: bao giờ nên thuê tư vấn', 'Checklist chuẩn bị trước khi gặp chuyên gia tăng trưởng',
    'Case giả lập: thay đổi khi đang triển khai', 'Biểu đồ: chi phí sửa theo giai đoạn', 'Reel: một ngày của chủ khi có AI Agent',
  ]
  const formats = ['bai-viet', 'bai-viet', 'visual-insight', 'illustration', 'bai-viet', 'qa', 'checklist', 'case-study', 'graph', 'reel']
  topics.forEach((topic, g) =>
    add('content', {
      linkedCampaignId: ref(cmp), whoHypothesisId: ref(whoRefs[0]), order: g + 1, topic, format: formats[g], pain: 'Không biết công cụ nào hợp công ty',
      cta: CTA_TEXT, channel: 'Facebook (giả lập)', status: g < 4 ? 'da-dang' : 'y-tuong', publishDate: addDays(n, -28 + g * 4),
    }),
  )

  // ---- lead → tư vấn → đề xuất → khách + hợp đồng ----
  const leadsSpec = [
    { name: 'Lead GL 01', phone: '0900000001', stage: 'thu-phi', sc: [2, 2, 2, 2, 2], verified: true },
    { name: 'Lead GL 02', phone: '0900000002', stage: 'de-xuat', sc: [2, 2, 1, 2, 2], verified: true },
    { name: 'Lead GL 03', phone: '0900000003', stage: 'tu-van', sc: [2, 1, 1, 2, 1], verified: false },
    { name: 'Lead GL 04', phone: '0900000004', stage: 'lead-phu-hop', sc: [2, 2, 2, 2, 1], verified: false },
    { name: 'Lead GL 05', phone: '0900000005', stage: 'sang-loc', sc: [1, 0, 1, 1, 1], verified: false },
    { name: 'Lead GL 06', phone: '0900000006', stage: 'dang-ky', sc: [0, 0, 1, 0, 0], verified: false },
    { name: 'Lead GL 07', phone: '0900000007', stage: 'dang-ky', sc: [2, 1, 2, 1, 2], verified: true },
    { name: 'Lead GL 01 (trùng)', phone: '+84 900 000 001', stage: 'dang-ky', sc: [2, 2, 2, 2, 2], verified: false },
  ]
  const seenPhone = new Map<string, string>()
  const stageIdx = (s: string) => (LEAD_STAGES as readonly string[]).indexOf(s)
  leadsSpec.forEach((w, g) => {
    const C = addDays(n, -26 + g * 3)
    const pk = normPhone(w.phone)
    const dupOf = seenPhone.get(pk)
    if (!dupOf) seenPhone.set(pk, `lead${g}`)
    const criteria: GrowthFields = {}
    LEAD_CRITERIA.forEach((k, i) => (criteria[k] = { score: w.sc[i], verified: w.verified, note: '' }))
    const history: GrowthFields[] = [{ id: uid('st'), from: '', to: 'dang-ky', date: C, by, condition: '', note: dupOf ? `Trùng với ${dupOf}` : '', evidence: '' }]
    let cur = 'dang-ky'
    const S = stageIdx(w.stage)
    const lr = `lead${g}`
    const later: (() => void)[] = []
    for (let A = stageIdx('dang-ky') + 1; A <= S; A++) {
      const M = LEAD_STAGES[A]
      const E = addDays(C, A * 2)
      if (M === 'tu-van') later.push(() => {
        add('consultation', {
          leadId: ref(lr), customerId: '', scheduledAt: `${addDays(C, A * 2 - 1)}T09:00:00`, consultant: by, status: 'da-dien-ra', heldAt: `${E}T09:00:00`,
          diagnosis: 'Giả lập: cần AI chăm sóc khách 24/7, báo cáo gửi chủ mỗi sáng.', nextStep: 'Gửi đề xuất trong 3 ngày',
          parts: CONSULT_PARTS.map((N: GrowthFields) => ({ partId: N.id, notes: 'Ghi chú giả lập', verified: Object.fromEntries((N.checks ?? []).map((c: string) => [c, true])), probesAsked: [] })),
        })
      })
      if (M === 'de-xuat') later.push(() => {
        add('offer', { leadId: ref(lr), context: 'Giả lập', problem: 'Vẽ quy trình cho chủ quá tải', scope: 'Tư vấn & triển khai AI Agent chăm sóc khách', designFee: 65e6, status: 'da-gui', sentAt: E })
      })
      if (M === 'ky-hop-dong') later.push(() => {
        const cu = add('customer', {
          fullName: w.name, anonymousName: `KH-NĐ-LEAD${String(g + 1).padStart(2, '0')}-SME`, landLocation: 'Tỉnh — Nam Định', sourceLeadId: ref(lr),
          acquisitionSource: 'Phễu WHO 10X', contractStatus: 'da-ky', notes: DEMO_TAG,
        })
        patch(lr, 'lead', { customerId: ref(cu) })
        add('contract', {
          customerId: ref(cu), leadId: ref(lr), contractDate: E, signedDesignFee: 65e6, discounts: 0, refunds: 0, contractStatus: 'da-ky', recognizedRevenue: 325e5,
          directDesignCost: 22e6, additionalServiceCost: 0, acquisitionCostAllocated: 14e6, salesCostAllocated: 4e6,
          installments: [
            { id: uid('inst'), label: 'Đợt 1', dueDate: E, amountDue: 325e5, paidDate: addDays(E, 1), amountPaid: 325e5 },
            { id: uid('inst'), label: 'Đợt 2', dueDate: addDays(E, 30), amountDue: 325e5, paidDate: '', amountPaid: null },
          ], notes: DEMO_TAG,
        })
      })
      history.push({ id: uid('st'), from: cur, to: M, date: E, by, condition: 'Giả lập', note: '', evidence: '' })
      cur = M
      pendingLater.push(...later.splice(0))
    }
    add('lead', {
      name: w.name, phone: w.phone, area: 'Tỉnh (giả lập)', campaignId: ref(cmp), channelId: ref(chn), whoHypothesisId: ref(whoRefs[0]), notes: DEMO_TAG,
      stage: cur, stageHistory: history, duplicateOf: dupOf ? ref(dupOf) : '',
      score: { id: uid('ls'), version: 1, scoredAt: iso, scoredBy: 'demo', criteria }, scoreHistory: [],
    }, lr)
    pendingLater.splice(0).forEach((f) => f())
  })

  // ---- Market Research (I2) ----
  const brief = { ...MR_BRIEF_DEFAULT, portrait: 'CASE GIẢ LẬP — Chủ doanh nghiệp SME 30–50 tuổi ở ngành mãi xanh, doanh thu 5–100 tỷ/năm, đang ôm nhiều việc và muốn dùng AI để tinh gọn, tăng trưởng.', signals: ['Tuổi 30–50', 'Doanh thu 5–100 tỷ/năm', 'Ngành mãi xanh (F&B, bán lẻ, giáo dục, y tế…)', 'Đã / sắp đầu tư AI, phần mềm'], queries: '"AI cho chủ doanh nghiệp" · Facebook, YouTube\n#chudoanhnghiep #aiagent · TikTok', target: 100, deadline: addDays(n, 220) }
  const srcRows = [
    ['Hội nhóm “Chủ doanh nghiệp SME” (giả lập)', 'Facebook', 'Nhiều chủ F&B, bán lẻ'],
    ['#chudoanhnghiep · #aiagent (giả lập)', 'TikTok', 'Người trẻ, hay quay vlog'],
    ['“Hành trình tăng trưởng” (giả lập)', 'YouTube', 'Video dài, đủ câu chuyện'],
    ['Sự kiện 10X New Rich (giả lập)', 'Sự kiện', 'Học viên khoá học'],
  ]
  const srcRefs = srcRows.map(([name, channel, note], i) => add('huntSource', { name, channel, note, active: true }, `src${i}`))
  const emptyHouse = () => ({ id: '', name: '', forWhom: '', year: '', place: '', houseType: '', style: '', floors: null, status: '', builder: '', builderName: '', cost: null, costSource: '', praise: '', regret: '', photos: [], link: '', landWidth: null, landDepth: null, landArea: null, landShape: '', landDirection: '', terrain: '', view: '', buildArea: null, floorArea: null, bedrooms: null, bathrooms: null, specialSpaces: '', floorPlans: [], interiorStyle: '', materials: '', mainColors: '', landscape: '', roomPhotos: [], landscapeShots: [] })
  const need = (id: string, kind: string, text: string) => ({ id, kind, text, type: '', weight: null, star: false, jobId: '', currentWay: '', satisfied: '', tried: '', evidence: '', link: '', fit: '', fitHow: '', contentId: '' })
  const mrRefs: string[] = []
  DEMO_MR.forEach((l: GrowthFields, s: number) => {
    const [pain, pay, growth, energy, compete, reach, ltv, value] = l.sc
    const quote = !!l.quote
    const mr = add('researchProfile', {
      foundDate: addDays(n, -40 + s * 3), researcher: by, owner: by, criteriaVersion: 1,
      displayName: l.n, anonymousName: mrAnon(l.n, l.next || l.res, l.types.split(' + ')[0]), fields: l.f, businessModels: l.models, residence: l.res, nextPlace: l.next, nextProjectTypes: l.types,
      potentialStars: l.stars, motivations: l.mot, sourceId: ref(srcRefs[l.src]), storySummary: l.story, whyNoticed: DEMO_TAG,
      score_pain: pain, score_pay: pay, score_growth: growth, score_energy: energy, score_compete: compete, score_reach: reach, score_ltv: ltv, score_value: value,
      scoreNotes: l.sc[0] === null ? {} : { pain: { reason: 'Giả lập: tự kể đang khá, chưa vội', evidence: 'bang-chung' }, pay: { reason: 'Giả lập: đã tự triển khai 2 phần mềm', evidence: 'bang-chung' } },
      fitCustomer: l.fit.includes('kh'), fitPartner: l.fit.includes('dt'), fitAffiliate: l.fit.includes('af'),
      nextContactDate: l.due === null ? '' : addDays(n, l.due),
      houses: (l.houses ?? []).map((g: GrowthFields, w: number) => ({ ...emptyHouse(), id: `nha-demo-${s}-${w}`, houseType: 'Doanh nghiệp nhỏ (SME)', floors: 1, ...g })),
      quotes: quote ? [{ id: `q-demo-${s}`, text: l.quote, link: '', kind: 'ho-tu-noi', contentId: '' }] : [],
      needs: quote ? [
        { ...need(`job-demo-${s}-1`, 'job', 'Bớt ôm việc để có thời gian cho gia đình'), type: 'Chức năng', weight: 5, star: true, currentWay: 'Giả lập: tự tìm freelancer', satisfied: 'chua-hai-long' },
        { ...need(`job-demo-${s}-2`, 'job', 'Đi nghỉ dài ngày mà công ty vẫn chạy'), type: 'Xã hội', weight: 4 },
        { ...need(`pain-demo-${s}-1`, 'pain', 'Vượt ngân sách'), type: 'Rủi ro', weight: 5, star: true, jobId: `job-demo-${s}-1`, evidence: 'ho-tu-noi', fit: 'giai-tot', fitHow: 'Giả lập: báo giá trọn gói chốt trước' },
        { ...need(`pain-demo-${s}-2`, 'pain', 'Không có thời gian kèm đội triển khai'), type: 'Trở ngại', weight: 4, star: true, fit: s % 2 ? 'giai-mot-phan' : 'chua-giai' },
        { ...need(`gain-demo-${s}-1`, 'gain', 'Đội ngũ làm việc vui, gắn bó'), type: 'Bắt buộc phải có', weight: 5, star: true, fit: 'giai-tot' },
        { ...need(`gain-demo-${s}-2`, 'gain', 'Về nhà đúng giờ với gia đình'), type: 'Mong muốn', weight: 4, fit: 'giai-tot' },
      ] : [],
      contents: quote ? [
        { id: `ct-demo-${s}-1`, title: 'Giả lập: Một ngày chủ không phải trực Zalo', link: 'https://www.facebook.com/', channel: 'Facebook', date: addDays(n, -30), topics: 'Gia đình + Báo hiếu + Quản trị doanh nghiệp', viewpoint: 'Giả lập: coi trọng thời gian bên bố mẹ hơn công việc.', likes: 1200, views: 18500, shots: [] },
        ...(s % 2 ? [] : [{ id: `ct-demo-${s}-2`, title: 'Giả lập: Vì sao tôi chọn sống chậm', link: 'https://www.tiktok.com/', channel: 'TikTok', date: addDays(n, -12), topics: 'Phát triển bản thân + Tâm linh / thiền', viewpoint: 'Giả lập: tin vào sống chậm, gần thiên nhiên.', likes: 5400, views: 96e3, shots: [] }]),
      ] : [],
      signals: (l.sig ?? []).map((g: string, w: number) => ({ id: `sig-demo-${s}-${w}`, type: g, date: addDays(n, -10 + w), link: '', note: 'Giả lập' })),
      contacts: ['da-ket-noi', 'da-tro-chuyen', 'da-gap'].includes(l.st) ? [{ id: `lh-demo-${s}`, date: addDays(n, -3), channel: 'Messenger', content: 'Kết bạn, hỏi thăm dự án (giả lập)', response: 'Hẹn nói chuyện cuối tuần' }] : [],
      status: l.st === 'loai' ? 'loai' : l.st,
      dropReason: l.st === 'loai' ? 'Giả lập: chưa có quy trình, không có kế hoạch đầu tư' : '',
      notes: DEMO_TAG,
    }, `mr${s}`)
    mrRefs.push(mr)
  })
  const mrScore = (l: GrowthFields) => {
    const ok = l.sc.every((x: number | null) => x !== null)
    const total = ok ? (l.sc as number[]).reduce((a, b) => a + b, 0) : null
    return { total, rank: total === null ? '' : total >= 64 ? 'A' : total >= 48 ? 'B' : 'C' }
  }
  // r[1] → khách + hợp đồng đã ký; r[3] → lead; r[2] → đối tác
  {
    const l = DEMO_MR[1]
    const sc = mrScore(l)
    const cu = add('customer', {
      fullName: l.n, anonymousName: `KH-${mrAnon(l.n, l.next || l.res, l.types.split(' + ')[0]).slice(3)}`, occupation: String(l.f).split(/\r?\n/)[0], residenceArea: l.res, landLocation: l.next,
      projectType: l.types.split(' + ')[0], assignedStaff: by, sourceResearchId: ref(mrRefs[1]), initialContactDate: addDays(n, -37), acquisitionSource: 'Market Research',
      contractStatus: 'da-ky', notes: `Chuyển từ hồ sơ Bước 0. ${DEMO_TAG}`,
    })
    add('contract', { customerId: ref(cu), contractDate: addDays(n, -5), signedDesignFee: 55e6, discounts: 0, refunds: 0, contractStatus: 'da-ky', notes: DEMO_TAG })
    patch(mrRefs[1], 'researchProfile', { status: 'da-chuyen-doi', convertedAs: 'customer', convertedCustomerId: ref(cu), convertedAt: n, scoreAtConversion: sc.total, rankAtConversion: sc.rank })
  }
  {
    const l = DEMO_MR[3]
    const sc = mrScore(l)
    const ld = add('lead', {
      name: mrAnon(l.n, l.next || l.res, l.types.split(' + ')[0]), area: l.next || l.res, owner: by, sourceResearchId: ref(mrRefs[3]), stage: 'tiep-can',
      stageHistory: [{ id: uid('st'), from: '', to: 'tiep-can', date: n, by, condition: '', note: '', evidence: '' }], notes: `Từ Market Research — ${DEMO_TAG}.`,
    })
    patch(mrRefs[3], 'researchProfile', { status: 'da-chuyen-doi', convertedAs: 'lead', convertedLeadId: ref(ld), convertedAt: n, scoreAtConversion: sc.total, rankAtConversion: sc.rank })
  }
  {
    const sc = mrScore(DEMO_MR[2])
    patch(mrRefs[2], 'researchProfile', { status: 'da-chuyen-doi', convertedAs: 'doi-tac', fitPartner: true, convertedAt: n, scoreAtConversion: sc.total, rankAtConversion: sc.rank })
  }
  // 4 đơn đăng ký tư vấn Zoom (khách quảng cáo)
  const intake = [
    { n: 'Chị Mai (giả lập)', ph: '0901000101', place: 'Ý Yên, Nam Định', type: ['Doanh nghiệp nhỏ (SME)'], land: 420, d: -1, stage: 'moi' },
    { n: 'Anh Tuấn (giả lập)', ph: '0901000102', place: 'Kiến Xương, Thái Bình', type: ['Doanh nghiệp nhỏ (SME)', 'Làng nghề, nghề truyền thống'], land: 650, d: -4, stage: 'hen' },
    { n: 'Anh Dũng (giả lập)', ph: '0901000103', place: 'Sóc Sơn, Hà Nội', type: ['Doanh nghiệp vừa nhiều chi nhánh'], land: 800, d: -9, stage: 'tuvan' },
    { n: 'Chị Hoa (giả lập)', ph: '0901000104', place: 'Phủ Lý, Hà Nam', type: ['Doanh nghiệp nhỏ (SME)'], land: 360, d: -20, stage: 'ky' },
  ]
  intake.forEach((l, s) => {
    const submittedAt = addDays(n, l.d)
    const answers = {
      'ho-ten': l.n, sdt: l.ph, 'vi-tri-dat': l.place, 'loai-cong-trinh': l.type, 'dien-tich': l.land, 'tinh-trang-dat': 'Đã có quy trình, dữ liệu rõ ràng', 'thoi-diem': '3–6 tháng',
      'ngan-sach': '300–500 triệu', 'tran-tro': 'Giả lập: sợ vượt ngân sách, không có thời gian kèm đội', 'biet-qua': 'Facebook', 'dong-y': 'Có',
    }
    const zoomId = uid('zoom')
    const zoom = l.stage === 'moi' ? [] : [{
      id: zoomId, scheduledAt: `${addDays(n, l.stage === 'hen' ? 2 : l.d + 2)}T19:30`, bookedVia: 'Calendly', joinLink: 'https://zoom.us/j/0000000000', host: by,
      status: l.stage === 'hen' ? 'da-dat' : 'da-dien-ra', recordings: l.stage === 'hen' ? [] : ['https://www.youtube.com/watch?v=GIALAP0000'],
      notes: l.stage === 'hen' ? '' : 'Giả lập: cần AI chăm sóc khách 24/7, báo cáo về cho chủ mỗi sáng.', consultationId: '',
    }]
    const intakeStatus = l.stage === 'moi' ? 'moi-dang-ky' : l.stage === 'hen' ? 'da-hen-zoom' : l.stage === 'tuvan' ? 'da-tu-van' : 'da-chot'
    const pr = add('researchProfile', {
      foundDate: submittedAt, researcher: by, owner: by, criteriaVersion: 1, displayName: l.n, phone: l.ph, phoneConsent: true,
      anonymousName: mrAnon(l.n, l.place, l.type[0]), nextPlace: l.place, nextProjectTypes: l.type.join(' + '), nextTimeline: '3–6 tháng', budgetRange: '300–500 triệu',
      obstacleDetail: 'Giả lập: sợ vượt ngân sách, không có thời gian kèm đội', entrySource: 'quang-cao-form', intakeStatus,
      formSubmissions: [{ id: uid('don'), formVersion: 1, submittedAt, via: 'Nhập file Jotform', externalId: `DEMO-JF-${s + 1}`, answers, extra: {} }],
      zoomSessions: zoom, whyNoticed: 'Đăng ký tư vấn qua Nhập file Jotform', notes: DEMO_TAG,
      status: l.stage === 'ky' ? 'da-chuyen-doi' : 'moi-them',
    })
    if (l.stage === 'ky') {
      const cu = add('customer', { fullName: l.n, anonymousName: `KH-${mrAnon(l.n, l.place, l.type[0]).slice(3)}`, phone: l.ph, phoneConsent: true, landLocation: l.place, projectType: l.type[0], sourceResearchId: ref(pr), acquisitionSource: 'Quảng cáo – form', contractStatus: 'da-ky', notes: DEMO_TAG })
      add('contract', { customerId: ref(cu), contractDate: addDays(n, l.d + 10), signedDesignFee: 6e7, contractStatus: 'da-ky', notes: DEMO_TAG })
      patch(pr, 'researchProfile', { convertedAs: 'customer', convertedCustomerId: ref(cu), convertedAt: n })
    }
  })
  return { ops, patches, runRef: run, brief }
}
const pendingLater: (() => void)[] = []

async function firstMeta(): Promise<GrowthRecord | undefined> {
  const all = await growthApi.all()
  return [...(all.records.meta ?? [])].filter((r) => !r.deletedAt).sort((a, b) => a.id.localeCompare(b.id))[0]
}

/** Nạp bộ demo. Trả số bản ghi đã tạo. Phải gọi khi chưa có bản ghi demo nào. */
export async function loadDemo(o: { revenueBasis: string; userName: string }): Promise<number> {
  const all = await growthApi.all()
  if (GROWTH_ANY_DEMO(all.records)) throw new Error('Bộ demo đã được nạp. Xoá bộ demo trước nếu muốn nạp lại.')
  const plan = buildDemoPlan(o)
  const results = await growthApi.batch(plan.ops, `Nạp ${DEMO_TAG}`)
  const ids = new Map<string, GrowthRecord>()
  plan.ops.forEach((op, i) => {
    if (op.op === 'create' && op.ref && results[i]?.record) ids.set(op.ref, results[i].record!)
  })
  const sub = (v: unknown): unknown => {
    if (typeof v === 'string' && v.startsWith('$ref:')) return ids.get(v.slice(5))?.id ?? v
    if (Array.isArray(v)) return v.map(sub)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sub(x)]))
    return v
  }
  // Gộp các sửa theo bản ghi rồi lưu một lượt.
  const merged = new Map<string, { kind: GrowthKind; patch: GrowthFields }>()
  for (const p of plan.patches) {
    const cur = merged.get(p.ref)
    merged.set(p.ref, { kind: p.kind, patch: { ...(cur?.patch ?? {}), ...(sub(p.patch) as GrowthFields) } })
  }
  const saves: BatchOp[] = [...merged].map(([r, m]) => ({ op: 'save', kind: m.kind, record: { ...ids.get(r)!, ...m.patch } as GrowthRecord }))
  if (saves.length) await growthApi.batch(saves)
  // meta: lượt xếp hạng đang dùng + brief Market Research
  const meta = await firstMeta()
  const runId = ids.get(plan.runRef)!.id
  if (meta) await growthApi.save('meta', { ...meta, activeRankingRunId: runId, mrBrief: { ...(meta.mrBrief ?? {}), ...plan.brief } }, { summary: 'Chọn lượt xếp hạng demo làm lượt đang dùng' })
  await growthApi.logAudit({ action: 'nap-demo', kind: 'system', summary: `Nạp ${DEMO_TAG}`, isDemo: true })
  return plan.ops.length
}

const GROWTH_ANY_DEMO = (records: Record<string, GrowthRecord[]>) => Object.entries(records).some(([k, l]) => k !== 'meta' && l.some((r) => r.isDemo && !r.deletedAt))

/** Mọi bản ghi demo (kể cả đã xoá mềm) trong kho. */
export function demoRecords(records: Record<string, GrowthRecord[]>): { kind: GrowthKind; record: GrowthRecord }[] {
  return Object.entries(records).flatMap(([k, l]) => (k === 'meta' ? [] : l.filter((r) => r.isDemo).map((record) => ({ kind: k as GrowthKind, record }))))
}

/** Xoá toàn bộ demo (sao lưu trước). Trả số bản ghi đã xoá. */
export async function deleteDemo(): Promise<number> {
  const all = await growthApi.all()
  const list = demoRecords(all.records)
  if (!list.length) return 0
  await growthApi.backup('truoc-xoa-demo')
  for (let i = 0; i < list.length; i += 500)
    await growthApi.batch(list.slice(i, i + 500).map(({ kind, record }) => ({ op: 'purge', kind, id: record.id }) as BatchOp))
  const meta = await firstMeta()
  if (meta) {
    const demoIds = new Set(list.map((x) => x.record.id))
    const patch: GrowthFields = {}
    if (demoIds.has(meta.activeRankingRunId)) patch.activeRankingRunId = ''
    if (String(meta.mrBrief?.portrait ?? '').startsWith('CASE GIẢ LẬP')) patch.mrBrief = structuredClone(MR_BRIEF_DEFAULT)
    if (Object.keys(patch).length) await growthApi.save('meta', { ...meta, ...patch })
  }
  await growthApi.logAudit({ action: 'xoa-demo', kind: 'system', summary: `Xoá ${list.length} bản ghi demo (đã sao lưu)`, isDemo: true })
  return list.length
}
