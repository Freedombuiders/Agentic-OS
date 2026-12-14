// Các khối tóm tắt một khách, dùng chung cho hồ sơ 360 (cột phải) và ô Xem nhanh ở danh sách.
// Đi kèm link mở thẳng màn Đặt lịch / POS đã chọn sẵn khách (?customer_id=…), như nút
// "thao tác nhanh" trên bản ghi của các CRM lớn: đứng ở đâu cũng làm được việc kế tiếp.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CalendarClock, CreditCard, Phone, ShoppingBag, Sparkles, Wallet } from 'lucide-react'
import type { SpaCustomer, SpaCustomerOverview } from '@aios/shared'
import { spaCustomerI18n } from '@/i18n/spa-customer'
import { SpaCard, SpaLabel, SpaPill, SpaProgress, spaDate, spaDateTime, spaMoney } from './ui'

type Who = Pick<SpaCustomer, 'id' | 'full_name' | 'phone'>

const enc = (p: Record<string, string>) => new URLSearchParams(p).toString()

/** Mở màn Lịch hẹn với form tạo mới đã điền sẵn khách. */
export const spaBookHref = (c: Who) => `/spa/appointments?${enc({ new: '1', customer_id: c.id, customer_name: c.full_name })}`
/** Mở POS đã chọn sẵn khách. */
export const spaSellHref = (c: Who) => `/spa/pos?${enc({ customer_id: c.id, customer_name: c.full_name, customer_phone: c.phone })}`

/** Hàng nút Gọi · Đặt lịch · Bán hàng. Thẻ <a>/<Link> thật, đi được bằng phím Tab. */
export function SpaCustomerActions({ customer }: { customer: Who }) {
  const t = spaCustomerI18n.useT()
  const cls = 'flex h-14 flex-col items-center justify-center gap-1 rounded-[10px] border text-[12px] font-medium'
  const style = { borderColor: 'var(--spa-border)', background: 'var(--spa-surface-2)', color: 'var(--spa-fg)' }
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <a href={`tel:${customer.phone}`} className={cls} style={style}>
        <Phone className="size-4" aria-hidden />
        {t('action.call')}
      </a>
      <Link to={spaBookHref(customer)} className={cls} style={style}>
        <CalendarClock className="size-4" aria-hidden />
        {t('action.book')}
      </Link>
      <Link to={spaSellHref(customer)} className={cls} style={style}>
        <ShoppingBag className="size-4" aria-hidden />
        {t('action.sell')}
      </Link>
    </div>
  )
}

/** Việc nên làm tiếp với khách, suy từ số liệu thật (công nợ, lịch, thẻ, ngày vắng). */
export function SpaNextStepBlock({ overview }: { overview: SpaCustomerOverview }) {
  const t = spaCustomerI18n.useT()
  const lines: { icon: ReactNode; text: string; tone: string }[] = []
  if (overview.debt > 0) {
    lines.push({ icon: <Wallet className="size-4" aria-hidden />, text: t('detail.next.debt', { amount: spaMoney(overview.debt) }), tone: 'var(--spa-warn)' })
  }
  const appt = overview.upcoming_appointments[0]
  if (appt) {
    lines.push({ icon: <CalendarClock className="size-4" aria-hidden />, text: t('detail.next.appt', { code: appt.code, when: spaDateTime(appt.start_at) }), tone: 'var(--spa-fg-body)' })
  }
  const card = overview.active_cards.find((k) => k.total_sessions > k.used_sessions)
  if (card && !appt) {
    lines.push({
      icon: <CreditCard className="size-4" aria-hidden />,
      text: t('detail.next.card', { left: card.total_sessions - card.used_sessions, card: card.package_name ?? card.code }),
      tone: 'var(--spa-fg-body)',
    })
  }
  if (overview.todo === 'moi_quay_lai' && overview.days_since_visit != null) {
    lines.push({ icon: <Sparkles className="size-4" aria-hidden />, text: t('detail.next.invite', { days: overview.days_since_visit }), tone: 'var(--spa-gold)' })
  }
  return (
    <SpaCard>
      <SpaLabel>{t('detail.next.title')}</SpaLabel>
      {lines.length === 0 ? (
        <p className="mt-2 text-[13px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('detail.next.none')}</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {lines.map((l, i) => (
            <li key={i} className="flex items-start gap-2 text-[13px]" style={{ color: l.tone }}>
              <span className="mt-[2px] shrink-0">{l.icon}</span>
              <span>{l.text}</span>
            </li>
          ))}
        </ul>
      )}
    </SpaCard>
  )
}

/** Thẻ liệu trình đang chạy, dạng gọn có thanh tiến độ. */
export function SpaCardsBrief({ overview, customer }: { overview: SpaCustomerOverview; customer: Who }) {
  const t = spaCustomerI18n.useT()
  const cards = overview.active_cards
  return (
    <SpaCard>
      <div className="flex items-center justify-between gap-2">
        <SpaLabel>{t('side.cards', { n: cards.length })}</SpaLabel>
        <Link to={spaSellHref(customer)} className="text-[12px] font-medium" style={{ color: 'var(--spa-gold)' }}>+ {t('side.sellCard')}</Link>
      </div>
      {cards.length === 0 ? (
        <p className="mt-2 text-[13px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('cards.empty')}</p>
      ) : (
        <ul className="mt-1">
          {cards.map((k) => (
            <li key={k.id} className="border-b py-2.5 last:border-0 last:pb-0" style={{ borderColor: 'var(--spa-border-sub)' }}>
              <Link to={`/spa/cards/${k.id}`} className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-[13px] font-medium" style={{ color: 'var(--spa-fg)' }}>{k.package_name ?? k.code}</span>
                <span className="spa-num shrink-0 text-[12px]" style={{ color: 'var(--spa-fg-body)' }}>
                  {k.total_sessions > 0 ? t('cards.progress', { used: k.used_sessions, total: k.total_sessions }) : t('cards.unlimited')}
                </span>
              </Link>
              <div className="mt-1.5"><SpaProgress used={k.used_sessions} total={k.total_sessions} /></div>
              <p className="spa-num mt-1 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>
                {k.expires_at ? t('cards.expires', { date: spaDate(k.expires_at) }) : t('cards.noExpiry')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </SpaCard>
  )
}

/** Lịch hẹn sắp tới, dạng gọn. */
export function SpaApptsBrief({ overview, customer }: { overview: SpaCustomerOverview; customer: Who }) {
  const t = spaCustomerI18n.useT()
  const list = overview.upcoming_appointments
  return (
    <SpaCard>
      <div className="flex items-center justify-between gap-2">
        <SpaLabel>{t('side.appts', { n: list.length })}</SpaLabel>
        <Link to={spaBookHref(customer)} className="text-[12px] font-medium" style={{ color: 'var(--spa-gold)' }}>+ {t('side.book')}</Link>
      </div>
      {list.length === 0 ? (
        <p className="mt-2 text-[13px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('appt.empty')}</p>
      ) : (
        <ul className="mt-1">
          {list.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 last:border-0 last:pb-0" style={{ borderColor: 'var(--spa-border-sub)' }}>
              <div className="min-w-0">
                <p className="spa-num text-[13px]" style={{ color: 'var(--spa-fg)' }}>{spaDateTime(a.start_at)}</p>
                <p className="spa-num truncate text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{a.code}{a.note ? ` · ${a.note}` : ''}</p>
              </div>
              <SpaPill tone="gold">{a.status}</SpaPill>
            </li>
          ))}
        </ul>
      )}
    </SpaCard>
  )
}

