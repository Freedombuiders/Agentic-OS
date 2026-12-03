import { LayoutDashboard } from 'lucide-react'

/** Dashboard agent — để trống, sẽ thêm widget sau. */
export function DashboardPage() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 lg:px-6">
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-center text-muted-foreground">
        <LayoutDashboard className="size-8" />
        <p className="text-sm font-medium text-foreground">Dashboard agent</p>
        <p className="text-xs">Chưa có gì ở đây.</p>
      </div>
    </div>
  )
}
