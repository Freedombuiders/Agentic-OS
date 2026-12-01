// B2 · Khảo sát: biểu mẫu, phỏng vấn sâu, mã hoá bằng chứng, tổng hợp, kiểm tra (màn pE của plugin).
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { GROWTH_ROUTES } from '../../routes'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { ensureInterview, ensureSurvey } from './ensure'
import { CheckTab } from './check-tab'
import { EvidenceTab } from './evidence-tab'
import { InterviewTab } from './interview-tab'
import { SubTabs, useSub } from './bits'
import { SurveyTab } from './survey-tab'
import { SynthesisTab } from './synthesis-tab'

const SUBS = [
  { id: 'survey', label: '1. Biểu mẫu khảo sát' },
  { id: 'interview', label: '2. Phỏng vấn chuyên sâu' },
  { id: 'coding', label: '3. Mã hoá câu trả lời' },
  { id: 'synthesis', label: '4. Tổng hợp phát hiện' },
  { id: 'check', label: '5. Kiểm tra & xác nhận' },
] as const

export function SurveysScreen() {
  const [sub, setSub] = useSub(SUBS.map((s) => s.id), 'survey')
  const [params, setParams] = useSearchParams()
  const db = useGrowthDb()
  const act = useGrowthActions()
  const handled = useRef('')
  const navigate = useNavigate()
  const [cid, setCid] = useState(params.get('customer') ?? '')
  // Từ tab Khách hàng: ?customerId=…&mode=interview → tạo (nếu chưa có) rồi mở, sau đó bỏ tham số khỏi URL.
  const qCid = params.get('customerId')
  const qMode = params.get('mode')
  useEffect(() => {
    if (!qCid || !db || handled.current === `${qCid}|${qMode}`) return
    handled.current = `${qCid}|${qMode}`
    setCid(qCid)
    const interview = qMode === 'interview'
    void (interview ? ensureInterview(db, act, qCid) : ensureSurvey(db, act, qCid)).finally(() => {
      const next = new URLSearchParams(params)
      next.delete('customerId')
      next.delete('mode')
      next.set('sub', interview ? 'interview' : 'survey')
      setParams(next, { replace: true })
    })
  }, [qCid, qMode, db]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-4">
      <SubTabs items={SUBS} value={sub} onChange={(v) => setSub(v as (typeof SUBS)[number]['id'])} />
      <p className="text-xs text-muted-foreground">
        Danh sách và hồ sơ khách nằm ở{' '}
        <button type="button" className="underline" onClick={() => navigate(GROWTH_ROUTES.customers)}>
          Bước 1 · Danh sách khách hàng
        </button>
        . Chọn khách cần khảo sát / phỏng vấn ở ô “Khách” trong từng tab.
      </p>
      {sub === 'survey' && <SurveyTab cid={cid} setCid={setCid} />}
      {sub === 'interview' && <InterviewTab cid={cid} setCid={setCid} />}
      {sub === 'coding' && <EvidenceTab />}
      {sub === 'synthesis' && <SynthesisTab />}
      {sub === 'check' && <CheckTab />}
    </div>
  )
}
