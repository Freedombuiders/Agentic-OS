import { useSePay } from './order/sepay'
import { useRole } from '@/lib/auth'
// Màn bán hàng (POS). Hai cột: trái chọn khách và hàng hoá, phải là giỏ hàng và tiền.
// Mọi con số tiền trên màn này tính bằng spaComputeTotals — đúng hàm server dùng để lưu,
// nên cái khách nhìn thấy và cái ghi vào sổ không bao giờ lệch nhau.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { CreditCard, Search, UserRound, Wallet, X } from 'lucide-react'
import { spaComputeTotals, type SpaOrderLineKind, type SpaPayMethod } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { spaOrderI18n } from '@/i18n/spa-order'
import { SpaShell } from './spa-shell'
import { Cart, type CartLine } from './order/cart'
import {
  useCatalog, useCreateOrder, useCustomerCards, useCustomerSearch, useCustomerSnapshot, useStaffList,
  type SpaCatalogItem,
} from './order/api'
import { dmy, parseMoney, vnd } from './order/format'
import { SpaThumb } from './catalog/image-gallery'
import {
  EMPTY_ADJ, ErrorState, MethodSelect, MoneyBlock, MoneyRow, Panel, PrepaidCardSelect, SPA, Spinner, TableSkeleton, useSpaErrorText,
  type Adjustments,
} from './order/parts'

const TABS: { kind: Exclude<SpaOrderLineKind, 'tru_buoi'>; }[] = [
  { kind: 'dich_vu' }, { kind: 'san_pham' }, { kind: 'goi_lieu_trinh' }, { kind: 'the_tra_truoc' },
]

interface PickedCustomer { id: string; name: string; phone: string }
/** prepaid_card_id: ví trả trước bị trừ khi method = 'tk_tra_truoc' (bắt buộc). */
interface PayRow { key: string; method: SpaPayMethod; amount: number; prepaid_card_id?: string }

export function SpaPosPage() {
  const t = spaOrderI18n.useT()
  const sepay = useSePay()
  const admin = useRole() === 'admin'
  const navigate = useNavigate()

  const [customer, setCustomer] = useState<PickedCustomer | null>(null)
  const [walkinName, setWalkinName] = useState('')
  const [custQuery, setCustQuery] = useState('')
  const [tab, setTab] = useState<Exclude<SpaOrderLineKind, 'tru_buoi'>>('dich_vu')
  const [q, setQ] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [adj, setAdj] = useState<Adjustments>(EMPTY_ADJ)
  const [pays, setPays] = useState<PayRow[]>([{ key: 'p0', method: 'tien_mat', amount: 0 }])
  /** Đổi khách thì bỏ ví đã chọn ở các dòng thanh toán: ví thuộc khách cũ, server sẽ từ chối. */
  const pickCustomer = (c: PickedCustomer | null) => {
    setCustomer(c)
    setPays((prev) => prev.map((x) => (x.prepaid_card_id ? { ...x, prepaid_card_id: undefined } : x)))
  }
  // Mở từ hồ sơ khách (?customer_id=…): chọn sẵn khách, rồi bỏ tham số khỏi URL.
  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const id = params.get('customer_id')
    if (!id) return
    pickCustomer({ id, name: params.get('customer_name') ?? '', phone: params.get('customer_phone') ?? '' })
    setParams({}, { replace: true })
  }, [params])
  const [tendered, setTendered] = useState(0)
  const [manual, setManual] = useState({ name: '', price: '' })

  const staff = useStaffList()
  const custSearch = useCustomerSearch(custQuery)
  const snapshot = useCustomerSnapshot(customer?.id ?? null)
  const cards = useCustomerCards(customer?.id ?? null)
  const catalog = useCatalog(tab, q)
  const create = useCreateOrder()
  const errText = useSpaErrorText()

  // ------------------------------------------------------------ tiền
  const totals = useMemo(
    () =>
      spaComputeTotals({
        lines: cart.map((l) => ({ kind: l.kind, unit_price: l.unit_price, qty: l.qty, discount: l.discount })),
        ...adj,
        payments: pays.map((p) => ({ amount: p.amount })),
      }),
    [cart, adj, pays],
  )
  const paySum = pays.reduce((a, p) => a + p.amount, 0)
  const remaining = Math.max(totals.total - paySum, 0)
  const over = Math.max(paySum - totals.total, 0)
  const onlySessions = cart.length > 0 && cart.every((l) => l.kind === 'tru_buoi')

  // ------------------------------------------------------------ giỏ hàng
  const addItem = (item: SpaCatalogItem) => {
    setCart((prev) => {
      const hit = prev.find((l) => l.refId === item.id && l.kind === item.kind)
      if (hit) return prev.map((l) => (l === hit ? { ...l, qty: l.qty + 1 } : l))
      return [
        ...prev,
        { key: `${item.kind}-${item.id}-${Date.now()}`, kind: item.kind, refId: item.id, name: item.name, unit_price: item.price, qty: 1, discount: 0 },
      ]
    })
  }
  const addManual = () => {
    const price = parseMoney(manual.price)
    if (!manual.name.trim() || price <= 0) return
    setCart((prev) => [
      ...prev,
      { key: `manual-${Date.now()}`, kind: tab, name: manual.name.trim(), unit_price: price, qty: 1, discount: 0 },
    ])
    setManual({ name: '', price: '' })
  }
  const patchLine = (key: string, patch: Partial<CartLine>) =>
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const removeLine = (key: string) => setCart((prev) => prev.filter((l) => l.key !== key))

  // ------------------------------------------------------------ gửi đơn
  const walletMissing = pays.some((p) => p.amount > 0 && p.method === 'tk_tra_truoc' && !p.prepaid_card_id)
  const canSubmit = cart.length > 0 && (!!customer || !!walkinName.trim()) && !create.isPending && over === 0 && !walletMissing
  const submit = (qr = false) => {
    if (!canSubmit) return
    create.mutate(
      {
        customer_id: customer?.id,
        walkin: customer ? undefined : { name: walkinName.trim() },
        lines: cart.map((l) => ({
          kind: l.kind,
          service_id: l.kind === 'dich_vu' ? l.refId : undefined,
          product_id: l.kind === 'san_pham' ? l.refId : undefined,
          package_id: l.kind === 'goi_lieu_trinh' ? l.refId : undefined,
          prepaid_value_id: l.kind === 'the_tra_truoc' ? l.refId : undefined,
          card_item_id: l.card_item_id,
          name_snapshot: l.name,
          unit_price: l.unit_price,
          qty: l.qty,
          discount: l.discount,
          staff_id: l.staff_id,
        })),
        discount_amount: adj.discount_amount,
        discount_percent: adj.discount_percent,
        service_charge_percent: adj.service_charge_percent,
        vat_percent: adj.vat_percent,
        payments: pays
          .filter((p) => p.amount > 0)
          .map((p) => ({ method: p.method, amount: p.amount, prepaid_card_id: p.method === 'tk_tra_truoc' ? p.prepaid_card_id : undefined })),
        // Gửi kèm con số màn hình đang hiện để server đối chiếu; lệch thì nó trả 422.
        expect: { subtotal: totals.subtotal, discount: totals.discount, service_charge: totals.service_charge, vat: totals.vat, total: totals.total },
      },
      {
        onSuccess: (res) => {
          toast.success(t('pos.saved', { code: String(res.order.code) }))
          navigate(`/spa/orders/${res.order.id}`, {state:{sepay:qr}})
        },
        onError: (e) => toast.error(errText(e)),
      },
    )
  }

  const primaryLabel = onlySessions
    ? t('pos.submitFree')
    : remaining > 0
      ? t('pos.submitDebt', { amount: vnd(remaining) })
      : t('pos.submit', { amount: vnd(totals.total) })

  return (
    <SpaShell title={t('pos.title')}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* ---------------------------------------------- cột trái */}
        <div className="space-y-4">
          <Panel title={t('pos.customer')} action={customer ? <Button size="sm" variant="ghost" onClick={() => pickCustomer(null)}>{t('pos.customer.change')}</Button> : null}>
            {customer ? (
              <div>
                <p className="text-sm font-semibold" style={{ color: SPA.fg }}>{customer.name}</p>
                <p className="text-xs" style={{ color: SPA.muted }}>{customer.phone}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <Fact icon={<CreditCard className="size-3.5" />} label={t('pos.customer.cards')}>
                    {cards.isPending ? <Spinner /> : cards.isError ? t('pos.customer.cardsUnknown') : cards.data?.length
                      ? cards.data.map((c) => `${c.code}${c.remaining === null ? '' : ` · ${c.remaining}`}`).join(', ')
                      : t('pos.customer.cardsNone')}
                  </Fact>
                  <Fact icon={<Wallet className="size-3.5" />} label={t('pos.customer.debt')} tone={Number(snapshot.data?.debt ?? 0) > 0 ? SPA.warn : undefined}>
                    {snapshot.isPending ? <Spinner /> : vnd(snapshot.data?.debt ?? 0)}
                  </Fact>
                  <Fact icon={<UserRound className="size-3.5" />} label={t('pos.customer.lastVisit')}>
                    {snapshot.isPending ? <Spinner /> : snapshot.data?.last_at ? dmy(snapshot.data.last_at) : t('pos.customer.never')}
                  </Fact>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-2.5 size-4" style={{ color: SPA.muted }} />
                  <Input className="pl-8" placeholder={t('pos.customer.search')} value={custQuery} onChange={(e) => setCustQuery(e.target.value)} />
                </div>
                {custSearch.isFetching ? <p className="text-xs" style={{ color: SPA.muted }}>{t('common.loading')}</p> : null}
                {custSearch.data?.length ? (
                  <ul className="divide-y rounded-lg border" style={{ borderColor: SPA.border }}>
                    {custSearch.data.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:opacity-80"
                          onClick={() => { pickCustomer(c); setCustQuery('') }}
                        >
                          <span style={{ color: SPA.fg }}>{c.name}</span>
                          <span className="text-xs" style={{ color: SPA.muted }}>{c.phone}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="space-y-1.5 rounded-lg p-3" style={{ background: SPA.surface2 }}>
                  <Label htmlFor="walkin" className="text-xs">{t('pos.customer.walkinName')}</Label>
                  <Input id="walkin" placeholder={t('pos.customer.walkin')} value={walkinName} onChange={(e) => setWalkinName(e.target.value)} />
                  <p className="text-xs" style={{ color: SPA.muted }}>{t('pos.customer.pick')}</p>
                </div>
              </div>
            )}
          </Panel>

          <Panel>
            <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
              <div className="flex flex-wrap items-center gap-2">
                <TabsList className="max-sm:grid max-sm:w-full max-sm:grid-cols-2">
                  {TABS.map((x) => (
                    <TabsTrigger key={x.kind} value={x.kind}>{t(`kind.${x.kind}` as never)}</TabsTrigger>
                  ))}
                </TabsList>
                <div className="relative min-w-48 flex-1">
                  <Search className="pointer-events-none absolute left-2 top-2.5 size-4" style={{ color: SPA.muted }} />
                  <Input className="pl-8" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
              </div>

              {TABS.map((x) => (
                <TabsContent key={x.kind} value={x.kind} className="mt-3">
                  {catalog.isPending ? (
                    <TableSkeleton rows={3} cols={3} />
                  ) : catalog.isError ? (
                    <div className="space-y-3">
                      <ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />
                      <ManualAdd value={manual} onChange={setManual} onAdd={addManual} />
                    </div>
                  ) : (catalog.data ?? []).length === 0 ? (
                    <div className="space-y-3">
                      <p className="text-sm" style={{ color: SPA.muted }}>{q ? t('pos.catalog.empty') : t('pos.catalog.unavailable')}</p>
                      <ManualAdd value={manual} onChange={setManual} onAdd={addManual} />
                    </div>
                  ) : (
                    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {(catalog.data ?? []).map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            className="spa-item h-full w-full rounded-xl border p-3 text-left transition-colors"
                            onClick={() => addItem(item)}
                          >
                            <span className="flex items-center gap-2.5">
                              {tab === 'dich_vu' || tab === 'san_pham' ? <SpaThumb url={item.cover_url} name={item.name} size={44} /> : null}
                              <span className="min-w-0">
                                <p className="line-clamp-2 text-sm font-medium" style={{ color: SPA.fg }}>{item.name}</p>
                                <p className="spa-num mt-1 text-sm" style={{ color: SPA.gold, fontVariantNumeric: 'tabular-nums' }}>{vnd(item.price)}</p>
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </TabsContent>
              ))}
            </Tabs>
          </Panel>
        </div>

        {/* ---------------------------------------------- cột phải */}
        <div className="space-y-4">
          <Panel title={t('pos.cart')}>
            <Cart lines={cart} amounts={totals.lineAmounts} staff={staff.data ?? []} onChange={patchLine} onRemove={removeLine} />
          </Panel>

          <Panel>
            <MoneyBlock totals={totals} adj={adj} onChange={setAdj} />
          </Panel>

          <Panel
            title={t('pay.title')}
            action={
              <Button size="sm" variant="ghost" onClick={() => setPays((p) => [...p, { key: `p${Date.now()}`, method: 'chuyen_khoan', amount: 0 }])}>
                {t('pay.add')}
              </Button>
            }
          >
            <div className="space-y-2">
              {pays.map((p) => (
                <div key={p.key} className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_1fr_auto] max-sm:[&>div:last-child]:col-span-2">
                  <MethodSelect value={p.method} onChange={(m) => setPays((prev) => prev.map((x) => (x.key === p.key ? { ...x, method: m } : x)))} />
                  <Input
                    inputMode="numeric"
                    aria-label={t('detail.payAmount')}
                    value={p.amount || ''}
                    onChange={(e) => setPays((prev) => prev.map((x) => (x.key === p.key ? { ...x, amount: parseMoney(e.target.value) } : x)))}
                  />
                  <div className="flex gap-1">
                    <Button type="button" size="sm" variant="outline" onClick={() => setPays((prev) => prev.map((x) => (x.key === p.key ? { ...x, amount: x.amount + remaining } : x)))}>
                      {t('pay.fill')}
                    </Button>
                    {pays.length > 1 ? (
                      <Button type="button" size="sm" variant="ghost" aria-label={t('pay.remove')} onClick={() => setPays((prev) => prev.filter((x) => x.key !== p.key))}>
                        <X className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>
                  {p.method === 'tk_tra_truoc' ? (
                    <div className="col-span-3">
                      <PrepaidCardSelect
                        customerId={customer?.id}
                        value={p.prepaid_card_id}
                        onChange={(v) => setPays((prev) => prev.map((x) => (x.key === p.key ? { ...x, prepaid_card_id: v } : x)))}
                      />
                    </div>
                  ) : null}
                </div>
              ))}
              {walletMissing ? <p className="text-xs" style={{ color: SPA.warn }}>{t('prepaid.required')}</p> : null}

              <div className="mt-2 border-t pt-2" style={{ borderColor: SPA.border }}>
                <MoneyRow label={t('money.paid')} value={paySum} />
                {remaining > 0 ? (
                  <p className="mt-1 rounded-md px-2 py-1.5 text-xs" style={{ background: 'color-mix(in srgb, var(--spa-warn) 12%, transparent)', color: SPA.warn }}>
                    {t('pay.debtWarning', { amount: vnd(remaining) })}
                  </p>
                ) : null}
                {over > 0 ? (
                  <p className="mt-1 rounded-md px-2 py-1.5 text-xs" style={{ background: 'color-mix(in srgb, var(--spa-danger) 12%, transparent)', color: SPA.danger }}>
                    {t('pay.overWarning', { amount: vnd(over) })}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-2 items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="tendered" className="text-xs">{t('pay.tendered')}</Label>
                  <Input id="tendered" inputMode="numeric" value={tendered || ''} onChange={(e) => setTendered(parseMoney(e.target.value))} />
                </div>
                <MoneyRow label={t('money.change')} value={Math.max(tendered - paySum, 0)} />
              </div>

              {sepay.data?.enabled && remaining > 0 && (
                <Button className="w-full" size="lg" variant="outline" disabled={!canSubmit || pays.some(p=>p.method==='chuyen_khoan' && p.amount>0)} onClick={()=>submit(true)}>
                  Lưu đơn và tạo QR · {vnd(remaining)}
                </Button>
              )}
              {sepay.data?.enabled && pays.some(p=>p.method==='chuyen_khoan' && p.amount>0) &&
                <p className="text-xs">Chỉ nhập tiền chuyển khoản đã nhận. Để tạo QR, để trống số tiền chuyển khoản.</p>}
              {admin && sepay.data?.enabled===false &&
                <button className="text-xs underline" onClick={()=>navigate('/settings?tab=sepay')}>Cài đặt SePay · QR chuyển khoản</button>}
              <Button className="mt-2 w-full" size="lg" disabled={!canSubmit} onClick={() => submit()}>
                {create.isPending ? <Spinner /> : null}
                {primaryLabel}
              </Button>
            </div>
          </Panel>
        </div>
      </div>
    </SpaShell>
  )
}

function Fact({ icon, label, children, tone }: { icon: ReactNode; label: string; children: ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg p-2.5" style={{ background: SPA.surface2 }}>
      <p className="flex items-center gap-1 text-xs" style={{ color: SPA.muted }}>{icon} {label}</p>
      <p className="spa-num mt-0.5 truncate text-sm font-medium" style={{ color: tone ?? SPA.fg, fontVariantNumeric: 'tabular-nums' }}>{children}</p>
    </div>
  )
}

/** Lối thoát khi danh mục chưa sẵn sàng: thu ngân gõ tay tên và giá rồi vẫn bán được. */
function ManualAdd({
  value,
  onChange,
  onAdd,
}: {
  value: { name: string; price: string }
  onChange: (v: { name: string; price: string }) => void
  onAdd: () => void
}) {
  const t = spaOrderI18n.useT()
  return (
    <div className="grid gap-2 rounded-lg p-3 sm:grid-cols-[2fr_1fr_auto]" style={{ background: SPA.surface2 }}>
      <Input placeholder={t('pos.catalog.manualName')} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
      <Input inputMode="numeric" placeholder={t('pos.catalog.manualPrice')} value={value.price} onChange={(e) => onChange({ ...value, price: e.target.value })} />
      <Button type="button" variant="outline" onClick={onAdd}>{t('pos.catalog.manual')}</Button>
    </div>
  )
}
