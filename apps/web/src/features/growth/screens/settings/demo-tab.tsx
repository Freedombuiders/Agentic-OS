// Cài đặt › Dữ liệu demo: nạp / xem / xoá bộ "CASE GIẢ LẬP – DỮ LIỆU MINH HỌA".
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ALL_KEY, SETTINGS_KEY, growthApi, useGrowthDb } from '../../growth-api'
import { DEMO_DESCRIPTION, DEMO_TAG, deleteDemo, demoRecords, loadDemo } from '../../domain/demo'
import { Section, useConfirm } from '../../ui/common'

export function DemoTab() {
  const db = useGrowthDb()
  const qc = useQueryClient()
  const { ask, dialog } = useConfirm()
  const [busy, setBusy] = useState('')
  if (!db) return null
  const count = demoRecords(db.raw.records).length
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: SETTINGS_KEY }), qc.invalidateQueries({ queryKey: ALL_KEY })])
  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label)
    try {
      toast.success(await fn())
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Lỗi không rõ.')
    } finally {
      await refresh().catch(() => undefined)
      setBusy('')
    }
  }
  return (
    <Section title={DEMO_TAG}>
      <div className="space-y-3 text-sm">
        <p>{DEMO_DESCRIPTION}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={count ? 'secondary' : 'outline'}>{count} bản ghi demo</Badge>
          <Button
            size="sm"
            disabled={count > 0 || !!busy}
            onClick={() =>
              void run('load', async () => {
                await loadDemo({ revenueBasis: db.settings.defaultRevenueBasis, userName: db.settings.userName })
                await growthApi.saveSettings({ demoMode: true })
                return 'Đã nạp demo và chuyển sang chế độ demo'
              })
            }
          >
            {busy === 'load' && <Loader2 className="animate-spin" />} Nạp bộ demo
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!!busy}
            onClick={() => void run('mode', async () => (await growthApi.saveSettings({ demoMode: !db.demo }), db.demo ? 'Đã về dữ liệu thật' : 'Đang xem dữ liệu demo'))}
          >
            {db.demo ? 'Về dữ liệu thật' : 'Xem dữ liệu demo'}
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={!count || !!busy}
            onClick={async () => {
              const ok = await ask({ title: 'Xoá toàn bộ demo?', description: `Xoá ${count} bản ghi demo (sao lưu trước). Dữ liệu thật không bị đụng.`, confirmText: 'Xoá demo', danger: true })
              if (!ok) return
              void run('del', async () => {
                const n = await deleteDemo()
                await growthApi.saveSettings({ demoMode: false })
                return `Đã xoá bộ demo (${n} bản ghi, đã sao lưu)`
              })
            }}
          >
            {busy === 'del' && <Loader2 className="animate-spin" />} Xoá bộ demo…
          </Button>
        </div>
      </div>
      {dialog}
    </Section>
  )
}
