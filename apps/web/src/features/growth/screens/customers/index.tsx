// B1 · Khách hàng: danh sách + hồ sơ, hợp đồng và thanh toán, kiểm tra dữ liệu (màn CE của plugin).
import { useSearchParams } from 'react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CheckPane } from './check-pane'
import { ContractsPane } from './contracts-pane'
import { CustomersPane } from './customers-pane'

const SUBS = [
  { id: 'danh-sach', label: '1. Danh sách khách hàng' },
  { id: 'hop-dong', label: '2. Hợp đồng và thanh toán' },
  { id: 'kiem-tra', label: '3. Kiểm tra dữ liệu' },
] as const

export function CustomersScreen() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('sub')
  const sub = SUBS.some((s) => s.id === raw) ? raw! : 'danh-sach'
  const go = (s: string, extra: Record<string, string> = {}) => {
    const next = new URLSearchParams(params)
    next.set('sub', s)
    next.delete('id')
    next.delete('contract')
    for (const [k, v] of Object.entries(extra)) next.set(k, v)
    setParams(next)
  }
  const open = (key: 'id' | 'contract', id: string) => {
    const next = new URLSearchParams(params)
    if (id) next.set(key, id)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  return (
    <div className="space-y-4">
      <Tabs value={sub} onValueChange={(v) => go(v)}>
        <div className="overflow-x-auto">
          <TabsList>
            {SUBS.map((s) => (
              <TabsTrigger key={s.id} value={s.id} className="text-xs">
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      {sub === 'danh-sach' && <CustomersPane selected={params.get('id') ?? ''} onOpen={(id) => open('id', id)} onContracts={(cid) => go('hop-dong', { contract: cid })} />}
      {sub === 'hop-dong' && <ContractsPane selected={params.get('contract') ?? ''} focusCustomer={params.get('id') ?? ''} onOpen={(id) => open('contract', id)} />}
      {sub === 'kiem-tra' && <CheckPane onOpen={(id) => go('danh-sach', { id })} />}
    </div>
  )
}
