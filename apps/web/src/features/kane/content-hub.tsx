import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useBoard, useIdeas } from './kane-api'

export const HUB_TABS = [
  { id: 'dream100', label: '1 · Dream 100' },
  { id: 'format', label: '2 · Format' },
  { id: 'y-tuong', label: '3 · Ý tưởng' },
  { id: 'san-xuat', label: '4 · Sản xuất' },
  { id: 'ket-qua', label: '5 · Kết quả & học' },
] as const

export function ContentHub() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const ideas = useIdeas()
  const board = useBoard()
  const current = HUB_TABS.find((t) => pathname === `/content/${t.id}`)?.id ?? 'san-xuat'
  const inbox = (ideas.data ?? []).filter((i) => i.status === 'inbox').length
  const active = (board.data?.jobs ?? []).filter((j) => j.stage !== 'ranked' && j.stage !== 'discarded').length
  const count: Record<string, number> = { 'y-tuong': inbox, 'san-xuat': active }
  return (
    <>
      <div className="shrink-0 px-4 pt-3 lg:px-6">
        <Tabs value={current} onValueChange={(t) => navigate(`/content/${t}`)}>
          <TabsList className="h-9 max-w-full overflow-x-auto">
            {HUB_TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id}>
                {t.label}
                {count[t.id] ? <span className="ml-1.5 rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground" aria-label={`${count[t.id]} mục`}>{count[t.id]}</span> : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 lg:px-6 [&>*]:min-h-0">
        <Outlet />
      </div>
    </>
  )
}

/** /dream cũ → /content/dream100, giữ nguyên query string. */
export function DreamRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/content/dream100${search}`} replace />
}
