// Lenxy SMP — hồ sơ 360 của một khách (artboard KhachHang-HoSo, route /spa/customers/:id).
// Một số chủ đạo duy nhất trên màn: TỔNG CHI TIÊU, luôn kèm ngữ cảnh để con số có nghĩa.
// Bố cục 3 cột kiểu trang bản ghi của HubSpot/Salesforce: trái = khách là ai (thông tin, dị ứng,
// nút Gọi/Đặt lịch/Bán), giữa = số chính + hành trình, phải = việc tiếp theo, thẻ, lịch hẹn.
// Màn hẹp thì ba cột xếp chồng theo đúng thứ tự đó.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { AlertTriangle, ArrowLeft, CalendarClock, FileHeart, Image as ImageIcon, Pencil, Receipt, Sparkles, StickyNote, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import type { SpaCustomer, SpaTimelineItem } from '@aios/shared'
import { spaCustomerI18n } from '@/i18n/spa-customer'
import { SpaShell } from './spa-shell'
import {
  SpaApiError,
  useSpaCustomerOverview,
  useSpaCustomerTimeline,
  useSpaMedical,
  useSaveSpaMedical,
  useUpdateSpaCustomer,
} from './customer/api'
import { SpaCustomerFormSheet } from './customer/customer-form'
import { SpaApptsBrief, SpaCardsBrief, SpaCustomerActions, SpaNextStepBlock } from './customer/summary'
import {
  SpaButton,
  SpaCard,
  SpaEmpty,
  SpaErrorBox,
  SpaLabel,
  SpaPill,
  SpaStat,
  SpaTableSkeleton,
  SpaTextarea,
  spaDate,
  spaDateTime,
  spaMoney,
  spaMoneyShort,
} from './customer/ui'
import { useScreenContext } from '@/features/jarvis/screen-context'

/** Thẻ và lịch hẹn đã ra cột phải, nên cột giữa chỉ còn 3 tab. */
type TabId = 'journey' | 'medical' | 'notes'
const TABS = [
  { id: 'journey', labelKey: 'tab.journey' },
  { id: 'medical', labelKey: 'tab.medical' },
  { id: 'notes', labelKey: 'tab.notes' },
] as const satisfies ReadonlyArray<{ id: TabId; labelKey: 'tab.journey' | 'tab.medical' | 'tab.notes' }>

export function SpaCustomerDetailPage() {
  const t = spaCustomerI18n.useT()
  const { id = '' } = useParams()
  const overview = useSpaCustomerOverview(id)
  const [tab, setTab] = useState<TabId>('journey')
  const [editOpen, setEditOpen] = useState(false)
  const cust = overview.data?.customer
  useScreenContext([cust && { kind: 'spa.customer', id: cust.id, label: `${cust.full_name} (${cust.code})` }])

  if (overview.isError) {
    const msg = overview.error instanceof Error ? overview.error.message : undefined
    return (
      <SpaShell title={t('page.detail.title')}>
        <SpaErrorBox title={t('detail.notFound')} message={msg} onRetry={() => void overview.refetch()} retryLabel={t('state.error.retry')} />
      </SpaShell>
    )
  }

  const o = overview.data
  const c = o?.customer

  return (
    <SpaShell title={c?.full_name ?? t('page.detail.title')}>
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/spa/customers" className="inline-flex items-center gap-1.5 text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>
            <ArrowLeft className="size-3.5" aria-hidden />
            {t('detail.back')}
          </Link>
          {c ? (
            <SpaButton variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="size-4" aria-hidden />
              {t('detail.edit')}
            </SpaButton>
          ) : null}
        </div>

        {overview.isLoading || !o || !c ? (
          <SpaCard className="p-0"><SpaTableSkeleton rows={5} cols={4} /></SpaCard>
        ) : (
          <>
            {o.partial ? (
              <p className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('state.partial')}</p>
            ) : null}

            <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_320px]">
              {/* Cột trái: khách là ai */}
              <aside className="flex flex-col gap-3">
                <SpaCard className="flex flex-col gap-3.5">
                  <div className="min-w-0">
                    <h2 className="text-[18px] leading-tight font-semibold" style={{ color: 'var(--spa-fg)' }}>{c.full_name}</h2>
                    <p className="spa-num mt-1 text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>{c.code} · {c.phone}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.group_name ? <SpaPill tone="gold">{c.group_name}</SpaPill> : null}
                      {(c.tags ?? []).map((tag) => <SpaPill key={tag.id}>{tag.name}</SpaPill>)}
                    </div>
                  </div>
                  <SpaCustomerActions customer={c} />
                </SpaCard>
                <AllergyBanner customerId={id} />
                <AboutCard customer={c} />
              </aside>

              {/* Cột giữa: số chính + hành trình */}
              <main className="flex min-w-0 flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                  <SpaCard>
                    <SpaLabel>{t('detail.spend')}</SpaLabel>
                    {/* Con số chủ đạo: vàng kim chỉ xuất hiện ở đây trên màn này. */}
                    <p className="spa-num mt-1 text-[26px] leading-none font-bold" style={{ color: 'var(--spa-gold)' }}>{spaMoneyShort(o.total_spend)}</p>
                    <p className="mt-1.5 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                      {o.order_count > 0
                        ? t('detail.spend.ctx', { orders: o.order_count, avg: spaMoney(o.avg_order_value), first: spaDate(o.first_visit_at) })
                        : t('detail.spend.none')}
                    </p>
                  </SpaCard>
                  <SpaStat label={t('detail.debt')} value={spaMoney(o.debt)} tone={o.debt > 0 ? 'warn' : 'plain'} />
                  <SpaStat label={t('detail.visits')} value={o.visit_count} hint={o.last_visit_at ? spaDate(o.last_visit_at) : t('common.never')} />
                  <SpaStat label={t('detail.prepaid')} value={spaMoney(o.prepaid_balance)} />
                </div>

                <TabBar tab={tab} onChange={setTab} />
                <div role="tabpanel" id={`spa-tabpanel-${tab}`} aria-labelledby={`spa-tab-${tab}`}>
                  {tab === 'journey' ? <JourneyTab customerId={id} /> : null}
                  {tab === 'medical' ? <MedicalTab customerId={id} /> : null}
                  {tab === 'notes' ? <NotesTab customerId={id} note={c.note ?? ''} /> : null}
                </div>
              </main>

              {/* Cột phải: việc tiếp theo + bản ghi liên quan */}
              <aside className="flex flex-col gap-3 lg:col-span-2 lg:grid lg:grid-cols-3 lg:items-start xl:col-span-1 xl:flex">
                <SpaNextStepBlock overview={o} />
                <SpaCardsBrief overview={o} customer={c} />
                <SpaApptsBrief overview={o} customer={c} />
              </aside>
            </div>

            <SpaCustomerFormSheet open={editOpen} onOpenChange={setEditOpen} customer={c} />
          </>
        )}
      </div>
    </SpaShell>
  )
}

// ---------- cột trái ----------

/** Số ngày tới sinh nhật kế tiếp (0 = hôm nay); null khi không có / sai định dạng ngày sinh. */
function daysToBirthday(v: string | null | undefined): number | null {
  const m = v ? /^(\d{4})-(\d{2})-(\d{2})/.exec(v) : null
  if (!m) return null
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  let next = new Date(now.getFullYear(), Number(m[2]) - 1, Number(m[3]))
  if (next < today) next = new Date(now.getFullYear() + 1, Number(m[2]) - 1, Number(m[3]))
  return Math.round((next.getTime() - today.getTime()) / 86_400_000)
}

function AboutCard({ customer: c }: { customer: SpaCustomer }) {
  const t = spaCustomerI18n.useT()
  const bd = daysToBirthday(c.birthday)
  const address = [c.address, c.ward, c.district, c.province].filter(Boolean).join(', ')
  const rows: { label: string; value: ReactNode }[] = []
  if (c.birthday) {
    rows.push({
      label: t('about.birthday'),
      value: (
        <>
          <span className="spa-num">{spaDate(c.birthday)}</span>
          {bd !== null && bd <= 14 ? (
            <span className="ml-1 font-medium" style={{ color: 'var(--spa-gold)' }}>
              · {bd === 0 ? t('about.birthdayToday') : t('about.birthdaySoon', { n: bd })}
            </span>
          ) : null}
        </>
      ),
    })
  }
  if (c.gender) rows.push({ label: t('about.gender'), value: t(`gender.${c.gender}` as 'gender.nam') })
  if (c.email) rows.push({ label: t('about.email'), value: c.email })
  if (c.job) rows.push({ label: t('about.job'), value: c.job })
  if (address) rows.push({ label: t('about.address'), value: address })
  if (c.source_name) rows.push({ label: t('common.source'), value: c.source_name })
  if (c.referrer_code) rows.push({ label: t('about.referrer'), value: c.referrer_code })
  if (c.owner_staff_name) rows.push({ label: t('common.owner'), value: c.owner_staff_name })
  rows.push({ label: t('about.since'), value: <span className="spa-num">{spaDate(c.created_at)}</span> })
  return (
    <SpaCard>
      <SpaLabel>{t('about.title')}</SpaLabel>
      <dl className="mt-2 flex flex-col gap-2.5">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{r.label}</dt>
            <dd className="mt-0.5 text-[13px] break-words" style={{ color: 'var(--spa-fg)' }}>{r.value}</dd>
          </div>
        ))}
      </dl>
    </SpaCard>
  )
}

/** Dị ứng phải luôn nhìn thấy, không nằm khuất trong tab. Thiếu quyền xem hồ sơ y tế thì ẩn. */
function AllergyBanner({ customerId }: { customerId: string }) {
  const t = spaCustomerI18n.useT()
  const med = useSpaMedical(customerId)
  const text = med.data?.allergies?.trim()
  if (!text) return null
  return (
    <div
      role="note"
      className="flex items-start gap-2 rounded-[10px] border px-3 py-2.5 text-[13px] font-medium"
      style={{ borderColor: 'color-mix(in srgb, var(--spa-danger) 40%, transparent)', background: 'color-mix(in srgb, var(--spa-danger) 10%, transparent)', color: 'var(--spa-danger)' }}
    >
      <AlertTriangle className="mt-[2px] size-4 shrink-0" aria-hidden />
      <span>{t('allergy.label', { text })}</span>
    </div>
  )
}

// ---------- thanh tab ----------

function TabBar({ tab, onChange }: { tab: TabId; onChange: (v: TabId) => void }) {
  const t = spaCustomerI18n.useT()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const move = (dir: 1 | -1) => {
    const i = TABS.findIndex((x) => x.id === tab)
    const next = TABS[(i + dir + TABS.length) % TABS.length]!
    onChange(next.id)
    refs.current[next.id]?.focus()
  }
  return (
    <div role="tablist" aria-label={t('page.detail.title')} className="flex flex-wrap gap-1 border-b" style={{ borderColor: 'var(--spa-border)' }}>
      {TABS.map((x) => {
        const on = x.id === tab
        return (
          <button
            key={x.id}
            id={`spa-tab-${x.id}`}
            ref={(el) => { refs.current[x.id] = el }}
            role="tab"
            type="button"
            aria-selected={on}
            aria-controls={`spa-tabpanel-${x.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(x.id)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') { e.preventDefault(); move(1) }
              if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1) }
            }}
            className="-mb-px border-b-2 px-3 py-2 text-[13px] font-medium"
            style={{ borderColor: on ? 'var(--spa-gold)' : 'transparent', color: on ? 'var(--spa-fg)' : 'var(--spa-fg-muted)' }}
          >
            {t(x.labelKey)}
          </button>
        )
      })}
    </div>
  )
}

// ---------- tab Hành trình ----------

const TIMELINE_ICON = {
  order: Receipt,
  payment: Wallet,
  session: Sparkles,
  appointment: CalendarClock,
  photo: ImageIcon,
  note: StickyNote,
} as const

function JourneyTab({ customerId }: { customerId: string }) {
  const t = spaCustomerI18n.useT()
  const [page, setPage] = useState(1)
  const [all, setAll] = useState<SpaTimelineItem[]>([])
  const qr = useSpaCustomerTimeline(customerId, page, 30)

  // Trang sau nối vào danh sách đang có thay vì thay thế.
  useEffect(() => {
    if (!qr.data) return
    setAll((prev) => (qr.data.page === 1 ? qr.data.items : [...prev, ...qr.data.items]))
  }, [qr.data])

  if (qr.isError) {
    return <SpaErrorBox title={t('state.error.title')} message={qr.error instanceof Error ? qr.error.message : undefined} onRetry={() => void qr.refetch()} retryLabel={t('state.error.retry')} />
  }
  if (qr.isLoading && all.length === 0) return <SpaCard className="p-0"><SpaTableSkeleton rows={5} cols={3} /></SpaCard>
  if (all.length === 0) return <SpaEmpty title={t('timeline.empty')} />

  const hasMore = (qr.data?.total ?? 0) > all.length
  return (
    <SpaCard>
      <ol className="space-y-3">
        {all.map((it) => {
          const Icon = TIMELINE_ICON[it.kind] ?? StickyNote
          return (
            <li key={it.id} className="flex items-start gap-3 border-b pb-3 last:border-0 last:pb-0" style={{ borderColor: 'var(--spa-border-sub)' }}>
              <Icon className="mt-[3px] size-4 shrink-0" aria-hidden style={{ color: 'var(--spa-fg-muted)' }} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[13px] font-medium" style={{ color: 'var(--spa-fg)' }}>{it.title}</span>
                  <span className="spa-num text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{spaDateTime(it.at)}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>
                  <SpaPill>{t(`timeline.kind.${it.kind}` as 'timeline.kind.order')}</SpaPill>
                  {it.detail ? <span className="truncate">{it.detail}</span> : null}
                  {it.staff_name ? <span>· {it.staff_name}</span> : null}
                  {it.amount ? <span className="spa-num" style={{ color: 'var(--spa-fg-body)' }}>{spaMoney(it.amount)}</span> : null}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {hasMore ? (
        <div className="mt-3 flex justify-center">
          <SpaButton variant="outline" disabled={qr.isFetching} onClick={() => setPage((p) => p + 1)}>
            {qr.isFetching ? t('common.loading') : t('timeline.more')}
          </SpaButton>
        </div>
      ) : null}
    </SpaCard>
  )
}

// ---------- tab Hồ sơ y tế ----------

const MED_FIELDS = [
  { key: 'conditions', labelKey: 'med.conditions' },
  { key: 'allergies', labelKey: 'med.allergies' },
  { key: 'current_need', labelKey: 'med.current_need' },
  { key: 'symptoms', labelKey: 'med.symptoms' },
  { key: 'consult_guidance', labelKey: 'med.consult_guidance' },
  { key: 'consult_target', labelKey: 'med.consult_target' },
  { key: 'extra', labelKey: 'med.extra' },
] as const satisfies ReadonlyArray<{
  key: 'conditions' | 'allergies' | 'current_need' | 'symptoms' | 'consult_guidance' | 'consult_target' | 'extra'
  labelKey: 'med.conditions' | 'med.allergies' | 'med.current_need' | 'med.symptoms' | 'med.consult_guidance' | 'med.consult_target' | 'med.extra'
}>

function MedicalTab({ customerId }: { customerId: string }) {
  const t = spaCustomerI18n.useT()
  const qr = useSpaMedical(customerId)
  const save = useSaveSpaMedical(customerId)
  const [draft, setDraft] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!qr.data) return
    const d: Record<string, string> = {}
    for (const f of MED_FIELDS) d[f.key] = String(qr.data[f.key] ?? '')
    setDraft(d)
  }, [qr.data])

  // 403 = không có customer.medical.view; nói thẳng thay vì hiện form rỗng.
  if (qr.isError) {
    const forbidden = qr.error instanceof SpaApiError && qr.error.status === 403
    return forbidden ? (
      <SpaEmpty title={t('med.forbidden')} />
    ) : (
      <SpaErrorBox title={t('state.error.title')} message={qr.error instanceof Error ? qr.error.message : undefined} onRetry={() => void qr.refetch()} retryLabel={t('state.error.retry')} />
    )
  }
  if (qr.isLoading) return <SpaCard className="p-0"><SpaTableSkeleton rows={4} cols={2} /></SpaCard>

  const empty = MED_FIELDS.every((f) => !draft[f.key])
  return (
    <SpaCard>
      <div className="flex items-center gap-2">
        <FileHeart className="size-4" aria-hidden style={{ color: 'var(--spa-fg-muted)' }} />
        <SpaLabel>{t('tab.medical')}</SpaLabel>
      </div>
      {empty ? <p className="mt-2 text-[12px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('med.empty')}</p> : null}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {MED_FIELDS.map((f) => (
          <div key={f.key}>
            <label htmlFor={`med-${f.key}`} className="mb-1 block"><SpaLabel>{t(f.labelKey)}</SpaLabel></label>
            <SpaTextarea
              id={`med-${f.key}`}
              rows={3}
              value={draft[f.key] ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <SpaButton
          disabled={save.isPending}
          onClick={() => {
            save.mutate(draft, { onSuccess: () => toast.success(t('med.saved')) })
          }}
        >
          {save.isPending ? t('common.saving') : t('med.save')}
        </SpaButton>
      </div>
    </SpaCard>
  )
}

// ---------- tab Ghi chú ----------

function NotesTab({ customerId, note }: { customerId: string; note: string }) {
  const t = spaCustomerI18n.useT()
  const update = useUpdateSpaCustomer(customerId)
  const [text, setText] = useState(note)
  useEffect(() => { setText(note) }, [note])
  return (
    <SpaCard>
      <SpaLabel>{t('tab.notes')}</SpaLabel>
      <SpaTextarea
        className="mt-2"
        rows={6}
        value={text}
        placeholder={t('notes.placeholder')}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="mt-3 flex justify-end">
        <SpaButton
          disabled={update.isPending || text === note}
          onClick={() => {
            update.mutate({ note: text }, {
              onSuccess: () => toast.success(t('form.updated')),
              onError: (e: Error) => toast.error(e.message),
            })
          }}
        >
          {update.isPending ? t('common.saving') : t('notes.save')}
        </SpaButton>
      </div>
    </SpaCard>
  )
}
