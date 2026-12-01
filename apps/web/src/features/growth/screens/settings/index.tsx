// Cài đặt: Chung · Dữ liệu demo · Thùng rác · Kiểm tra dữ liệu · Nhật ký · Trợ lý AI.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { GROWTH_KINDS, GROWTH_REGISTRY, growthTitle, type GrowthKind } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ALL_KEY, growthApi, SETTINGS_KEY, useGrowthActions, useGrowthDb, useGrowthSettings } from '../../growth-api'
import { REVENUE_BASIS_LABELS } from '../../domain/reports-calc'
import { Callout, Empty, Section, useConfirm } from '../../ui/common'
import { dateTimeVi } from '../../lib/format'
import { DemoTab } from './demo-tab'

const SUBS = [
  { id: 'chung', label: 'Chung' },
  { id: 'demo', label: 'Dữ liệu demo' },
  { id: 'thung-rac', label: 'Thùng rác' },
  { id: 'kiem-tra', label: 'Kiểm tra dữ liệu' },
  { id: 'nhat-ky', label: 'Nhật ký' },
  { id: 'ai', label: 'Trợ lý AI' },
] as const

export function SettingsScreen() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('sub')
  const sub = SUBS.some((s) => s.id === raw) ? raw! : 'chung'
  const go = (s: string) => {
    const p = new URLSearchParams(params)
    p.set('sub', s)
    setParams(p)
  }
  return (
    <div className="space-y-4">
      <Tabs value={sub} onValueChange={go}>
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
      {sub === 'chung' && <GeneralTab />}
      {sub === 'demo' && <DemoTab />}
      {sub === 'thung-rac' && <TrashTab />}
      {sub === 'kiem-tra' && <HealthTab />}
      {sub === 'nhat-ky' && <AuditTab />}
      {sub === 'ai' && <AiTab />}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium">{label}</p>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}

function GeneralTab() {
  const qc = useQueryClient()
  const q = useGrowthSettings()
  const s = q.settings
  const vaultRoot = q.data?.vaultRoot ?? ''
  const [userName, setUserName] = useState(s.userName)
  const [rootDir, setRootDir] = useState(s.rootDir)
  const [small, setSmall] = useState(String(s.smallSampleThreshold))
  useEffect(() => {
    setUserName(s.userName)
    setRootDir(s.rootDir)
    setSmall(String(s.smallSampleThreshold))
  }, [s.userName, s.rootDir, s.smallSampleThreshold])
  const save = async (patch: Parameters<typeof growthApi.saveSettings>[0]) => {
    try {
      await growthApi.saveSettings(patch)
      await qc.invalidateQueries({ queryKey: SETTINGS_KEY })
      await qc.invalidateQueries({ queryKey: ALL_KEY })
      toast.success('Đã lưu cài đặt')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không lưu được.')
    }
  }
  return (
    <Section title="Cài đặt chung">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Tên người dùng (ghi vào lịch sử, người phụ trách)">
          <Input value={userName} onChange={(e) => setUserName(e.target.value)} onBlur={() => userName !== s.userName && void save({ userName })} />
        </Field>
        <Field label="Thư mục dữ liệu" hint={`Gốc vault: ${vaultRoot || '(chưa rõ)'}. Đổi thư mục không di chuyển dữ liệu cũ. Có thể là đường dẫn tương đối với vault hoặc tuyệt đối.`}>
          <div className="flex gap-2">
            <Input value={rootDir} onChange={(e) => setRootDir(e.target.value)} />
            <Button size="sm" disabled={!rootDir.trim() || rootDir === s.rootDir} onClick={() => void save({ rootDir: rootDir.trim() })}>
              Áp dụng
            </Button>
          </div>
        </Field>
        <Field label="Cơ sở đo doanh thu mặc định">
          <Select value={s.defaultRevenueBasis} onValueChange={(v) => void save({ defaultRevenueBasis: v as never })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(REVENUE_BASIS_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Ngưỡng mẫu nhỏ (Bước 4)" hint="Nhóm có ít khách có dữ liệu hơn ngưỡng này sẽ bị cảnh báo.">
          <Input type="number" min={1} value={small} onChange={(e) => setSmall(e.target.value)} onBlur={() => { const n = Math.floor(Number(small)); n >= 1 && n !== s.smallSampleThreshold ? void save({ smallSampleThreshold: n }) : setSmall(String(s.smallSampleThreshold)) }} />
        </Field>
      </div>
    </Section>
  )
}

function TrashTab() {
  const db = useGrowthDb()
  const actions = useGrowthActions()
  const { ask, dialog } = useConfirm()
  if (!db) return null
  const items = GROWTH_KINDS.flatMap((k) => db.list(k as GrowthKind, { deleted: true, anyDemo: true }).filter((r) => r.deletedAt).map((r) => ({ kind: k as GrowthKind, record: r })))
    .filter((x) => x.record.isDemo === db.demo)
    .sort((a, b) => String(b.record.deletedAt).localeCompare(String(a.record.deletedAt)))
  const purge = async (kind: GrowthKind, id: string) => {
    const typed = await ask<string>({
      title: `Xoá vĩnh viễn ${id}?`,
      description: 'Tệp chuyển vào thùng rác hệ thống. Hệ thống sao lưu JSON trước. Gõ đúng mã để xác nhận.',
      input: { label: 'Gõ mã bản ghi', required: true },
      danger: true,
      confirmText: 'Xoá vĩnh viễn',
    })
    if (typed === null) return
    if (typed !== id) return void toast.error('Mã gõ không khớp — chưa xoá.')
    try {
      await growthApi.backup('truoc-xoa-vinh-vien')
      await actions.purge(kind, id)
      toast.success('Đã xoá vĩnh viễn (đã sao lưu)')
    } catch {
      /* toast do actions */
    }
  }
  return (
    <Section title={`Thùng rác (${items.length})`}>
      {dialog}
      {items.length ? (
        <ul className="divide-y text-sm">
          {items.map(({ kind, record: r }) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <Badge variant="secondary">{GROWTH_REGISTRY[kind].label}</Badge>
              <code className="text-xs">{r.id}</code>
              <span>{growthTitle(kind, r)}</span>
              <span className="text-xs text-muted-foreground">
                · xoá {dateTimeVi(r.deletedAt)}
                {r.deletedReason ? ` · “${r.deletedReason}”` : ''}
              </span>
              <span className="ml-auto flex gap-1">
                <Button size="xs" variant="outline" onClick={() => void actions.restore(kind, r.id).then(() => toast.success('Đã khôi phục'))}>Khôi phục</Button>
                <Button size="xs" variant="destructive" onClick={() => void purge(kind, r.id)}>Xoá vĩnh viễn…</Button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Trống.</Empty>
      )}
    </Section>
  )
}

function HealthTab() {
  const db = useGrowthDb()
  const qc = useQueryClient()
  if (!db) return null
  const issues = db.raw.issues
  const problems: string[] = []
  for (const r of db.list('contract')) if (r.customerId && !db.get('customer', r.customerId)) problems.push(`Hợp đồng ${r.id} trỏ tới khách không tồn tại ${r.customerId}`)
  for (const r of db.list('evidence')) if (r.customerId && !db.get('customer', r.customerId)) problems.push(`Bằng chứng ${r.id} trỏ tới khách không tồn tại ${r.customerId}`)
  for (const r of db.list('who')) for (const a of r.linkedEvidenceIds ?? []) if (!db.get('evidence', a)) problems.push(`${r.code} liên kết bằng chứng không còn ${a}`)
  for (const r of db.list('lead')) if (r.customerId && !db.get('customer', r.customerId)) problems.push(`Lead ${r.id} trỏ tới khách không tồn tại`)
  const total = GROWTH_KINDS.reduce((n, k) => n + (db.raw.records[k]?.length ?? 0), 0)
  return (
    <Section title="Kiểm tra dữ liệu" actions={<Button size="xs" variant="outline" onClick={() => void qc.invalidateQueries({ queryKey: ALL_KEY })}>Nạp lại từ vault</Button>}>
      <div className="space-y-3 text-sm">
        <p>Đã đọc {total} bản ghi (tính cả dữ liệu demo và thùng rác).</p>
        {issues.length ? (
          <ul className="space-y-1">
            {issues.map((i) => (
              <li key={i.path + i.kind} className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="secondary" className={i.kind === 'migrated' ? 'bg-sky-500/15' : 'bg-amber-500/15'}>{i.kind}</Badge>
                <code>{i.path}</code> — {i.message}
                <button type="button" className="text-primary underline" onClick={() => void growthApi.open(i.path)}>mở</button>
              </li>
            ))}
          </ul>
        ) : (
          <p>✔ Không có tệp hỏng, trùng mã hay chỉ đọc.</p>
        )}
        <h4 className="text-xs font-semibold">Quan hệ dữ liệu</h4>
        {problems.length ? <ul className="space-y-0.5 text-xs">{problems.map((p) => <li key={p}>⚠ {p}</li>)}</ul> : <p>✔ Mọi liên kết đều trỏ tới bản ghi tồn tại.</p>}
      </div>
    </Section>
  )
}

function AuditTab() {
  const db = useGrowthDb()
  const q = useQuery({ queryKey: ['growth', 'audit', 14], queryFn: () => growthApi.audit(14) })
  if (!db) return null
  const events = (q.data ?? []).filter((i) => i.isDemo === db.demo || i.kind === 'system').slice(0, 300)
  return (
    <Section title="Nhật ký thay đổi quan trọng (14 ngày)">
      {q.isLoading ? (
        <p className="text-sm">Đang đọc…</p>
      ) : events.length ? (
        <ul className="space-y-1 text-xs">
          {events.map((i) => (
            <li key={i.id}>
              <b>{dateTimeVi(i.at)}</b> · {i.action} · {i.kind} {i.recordId && <code>{i.recordId}</code>} · {i.summary} <span className="text-muted-foreground">({i.actor})</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có sự kiện.</p>
      )}
    </Section>
  )
}

function AiTab() {
  return (
    <Section title="Trợ lý AI">
      <Callout tone="info">Chưa hỗ trợ trong app. Trợ lý AI của plugin Obsidian (xem trước dữ liệu gửi đi, chạy tác vụ, khoá API) chưa được port; mọi tính năng khác dùng bình thường không cần AI.</Callout>
    </Section>
  )
}
