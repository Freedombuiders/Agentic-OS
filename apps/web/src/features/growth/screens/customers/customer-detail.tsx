import { NeedsTop } from '../../ui/needs-wheel'
import { Trash2, X, Plus } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { GROWTH_REGISTRY } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { Callout, DEMO_LABEL, OpenInObsidian, SaveIndicator, Section, useConfirm } from '../../ui/common'
import { FieldForm } from '../../ui/field-form'
import { CUSTOMER_FIELDS } from '../../domain/customers-fields'
import {
  CONTRACT_STATUS,
  EVIDENCE_AUTHOR,
  EVIDENCE_CATEGORY,
  INTAKE_STATUS,
  PROGRESS_STATUS,
  WHO_STATUS,
  buildJourney,
  customerDuplicates,
  customerFinance,
  customerName,
  customerWarnings,
  type JourneyTone,
} from '../../domain/customers'
import { dateVi, money } from '../../lib/format'
import { growthHref } from '../../routes'
import { cn } from '@/lib/utils'

const TONE: Record<JourneyTone, string> = { b0: 'bg-sky-500', zoom: 'bg-violet-500', lead: 'bg-amber-500', ct: 'bg-emerald-500', s2: 'bg-rose-400' }

export function CustomerDetail({ id, onClose, onOpen, onContracts, onSurvey }: { id: string; onClose: () => void; onOpen: (id: string) => void; onContracts: (customerId: string) => void; onSurvey: () => void }) {
  const db = useGrowthDb()!
  const act = useGrowthActions()
  const ed = useRecordEditor('customer', id)
  const { ask, dialog } = useConfirm()
  const navigate = useNavigate()
  const r = ed.record
  if (!r) return null
  const customers = db.list('customer')
  const contracts = db.list('contract').filter((c) => c.customerId === r.id)
  const fin = customerFinance(r.id, contracts, db.settings.defaultRevenueBasis)
  const evidence = db.list('evidence').filter((e) => e.customerId === r.id)
  const whos = db.list('who').filter((w) => (w.linkedCustomerIds ?? []).includes(r.id) || (w.linkedEvidenceIds ?? []).some((x: string) => evidence.some((e) => e.id === x)))
  const research = r.sourceResearchId ? db.get('researchProfile', r.sourceResearchId) : undefined
  const lead = r.sourceLeadId ? db.get('lead', r.sourceLeadId) : research?.convertedLeadId ? db.get('lead', research.convertedLeadId) : undefined
  const offers = db.list('offer').filter((o) => o.customerId === r.id || (!!lead && o.leadId === lead.id))
  const surveys = db.list('surveyResponse').filter((s) => s.customerId === r.id)
  const interviews = db.list('interview').filter((s) => s.customerId === r.id)
  const journey = buildJourney({ research, lead, offers, contracts, surveys, interviews })
  const dups = customerDuplicates(r, customers)
  const warns = customerWarnings(r)
  const remove = async () => {
    const reason = await ask<string>({
      title: `Xoá hồ sơ ${r.id}?`,
      description: 'Hồ sơ được chuyển vào Thùng rác (xoá mềm) và khôi phục được ở Cài đặt → Thùng rác. Dữ liệu liên kết (phiếu, hợp đồng) giữ nguyên.',
      input: { label: 'Lý do xoá' },
      confirmText: 'Chuyển vào thùng rác',
      danger: true,
    })
    if (reason === null) return
    await ed.flush()
    await act.softDelete('customer', r.id, typeof reason === 'string' ? reason : '')
    toast.success('Đã chuyển vào thùng rác')
    onClose()
  }
  const addContract = async () => {
    await act.create('contract', { customerId: r.id }, { summary: 'Thêm hợp đồng nháp' })
    toast.success('Đã tạo hợp đồng nháp')
    onContracts(r.id)
  }
  return (
    <div className="space-y-4">
      {dialog}
      {r.isDemo && <Callout tone="warn">{DEMO_LABEL}</Callout>}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {customerName(r)} <code className="text-xs font-normal text-muted-foreground">{r.id}</code>
          </h2>
          <SaveIndicator state={ed.state} onResolve={ed.resolve} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" onClick={onSurvey}>
            Khảo sát
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate(growthHref('khao-sat', { customerId: r.id, mode: 'interview' }))}>
            Phỏng vấn 45′
          </Button>
          <Button size="sm" variant="outline" onClick={() => void addContract()}>
            <Plus /> Hợp đồng
          </Button>
          <OpenInObsidian vaultPath={`${db.raw.rootInVault}/${GROWTH_REGISTRY.customer.folder}/${r.id}.md`} label="Mở tệp" />
          <Button size="sm" variant="destructive" onClick={() => void remove()}>
            <Trash2 /> Xoá…
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose} aria-label="Đóng">
            <X />
          </Button>
        </div>
      </div>
      {dups.length > 0 && (
        <Callout tone="warn">
          ⚠ Có thể trùng:{' '}
          {dups.map((d) => (
            <button key={d.id} type="button" className="mr-2 underline" onClick={() => onOpen(d.id)}>
              {d.id} ({d.reason})
            </button>
          ))}
        </Callout>
      )}
      {warns.length > 0 && (
        <Callout tone="warn">
          {warns.map((w) => (
            <div key={w}>⚠ {w}</div>
          ))}
        </Callout>
      )}

      <Section
        title="🧭 Hành trình khách"
        actions={
          research && (
            <span className="text-xs text-muted-foreground">
              Hồ sơ Bước 0: <code>{research.id}</code>
              {research.intakeStatus ? ` · ${INTAKE_STATUS[research.intakeStatus] ?? research.intakeStatus}` : ''} ·{' '}
              <button type="button" className="underline" onClick={() => navigate(growthHref('market-research', { id: research.id }))}>
                Mở ›
              </button>
            </span>
          )
        }
      >
        {journey.length ? (
          <ol className="space-y-1.5">
            {journey.map((j, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', TONE[j.tone])} />
                <span className="w-24 shrink-0 text-xs text-muted-foreground">{dateVi(j.date) || '—'}</span>
                <span className="min-w-0">
                  <b>{j.label}</b>
                  {j.detail && <span className="text-xs text-muted-foreground"> {j.detail}</span>}
                  {j.links?.map((l) => (
                    <a key={l} href={l} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs underline">
                      🎥 Xem lại
                    </a>
                  ))}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-muted-foreground">Chưa có sự kiện nào. Khách đến từ Bước 0 sẽ có đủ: form đăng ký, buổi Zoom, link ghi hình, đề xuất, hợp đồng.</p>
        )}
      </Section>

      {research && (research.needs ?? []).some((n: { text: string }) => String(n.text ?? '').trim()) && (
        <Section title="🎯😣😊 Hồ sơ nhu cầu từ Bước 0" actions={<span className="text-xs text-muted-foreground">chỉ đọc · sửa ở hồ sơ Bước 0 {research.id}</span>}>
          <NeedsTop needs={research.needs} />
        </Section>
      )}

      <Section title="Thông tin hồ sơ">
        <FieldForm kind="customer" record={r} fields={CUSTOMER_FIELDS} onChange={ed.set} disabled={ed.readOnly} />
      </Section>

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title={`Hợp đồng tư vấn (${contracts.length})`}>
          {contracts.length ? (
            <ul className="space-y-1 text-sm">
              {contracts.map((c) => (
                <li key={c.id}>
                  <button type="button" className="underline" onClick={() => onContracts(r.id)}>
                    {c.id}
                  </button>{' '}
                  · {dateVi(c.contractDate) || 'chưa có ngày ký'} · {CONTRACT_STATUS[c.contractStatus] ?? c.contractStatus} · phí {money(c.signedDesignFee)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Chưa có.</p>
          )}
          <p className="mt-2 text-xs">
            Đóng góp sau thu hút: <b>{money(fin.contributionAfterAcq)}</b>
            {fin.missing.length > 0 && <span className="text-muted-foreground"> — thiếu: {[...new Set(fin.missing.map((m) => m.label))].join(', ')}</span>}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Ngân sách đầu tư công nghệ – AI {money(r.constructionBudget, 'chưa có')} là tiền của doanh nghiệp khách — không phải doanh thu Tony Hoang.</p>
        </Section>
        <Section title="Khảo sát · phỏng vấn · nguồn">
          <ul className="space-y-1 text-sm">
            {surveys.map((s) => (
              <li key={s.id}>
                Phiếu <code>{s.id}</code> · {s.status === 'da-nop' ? 'đã nộp' : 'nháp'} · mẫu v{s.templateVersion}
              </li>
            ))}
            {interviews.map((s) => (
              <li key={s.id}>
                Phỏng vấn <code>{s.id}</code> · {PROGRESS_STATUS[s.status] ?? s.status}
              </li>
            ))}
            {lead && (
              <li>
                Đến từ lead{' '}
                <button type="button" className="underline" onClick={() => navigate(growthHref('crm', { id: lead.id }))}>
                  {lead.id}
                </button>{' '}
                ({lead.name})
              </li>
            )}
            {r.sourceResearchId && (
              <li>
                Chuyển từ Market Research <code>{r.sourceResearchId}</code>
                {research ? ` (${research.displayName})` : ''}
              </li>
            )}
          </ul>
        </Section>
      </div>

      <Section title={`Bằng chứng (${evidence.length})`}>
        {evidence.length ? (
          <ul className="space-y-1 text-sm">
            {evidence.map((e) => (
              <li key={e.id}>
                <Badge variant={e.author === 'khach-noi-nguyen-van' ? 'default' : 'secondary'}>{EVIDENCE_AUTHOR[e.author] ?? e.author}</Badge> {EVIDENCE_CATEGORY[e.category] ?? e.category}: “{e.content}”{' '}
                <span className="text-xs text-muted-foreground">({e.sourceField})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có bằng chứng.</p>
        )}
      </Section>

      {whos.length > 0 && (
        <Section title="Liên kết với giả thuyết WHO">
          {whos.map((w) => (
            <div key={w.id} className="text-sm">
              {w.code}: {w.name} — {WHO_STATUS[w.status] ?? w.status}
            </div>
          ))}
        </Section>
      )}
    </div>
  )
}
