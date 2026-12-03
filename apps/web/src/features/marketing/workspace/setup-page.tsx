import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Download, FolderOpen, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import type { MarketingPersona, MarketingWorkspace } from '@aios/shared'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorCard } from '../mkt-common'
import { useChannels } from '../marketing-api'
import { BrandWizard } from './brand-wizard'
import { PersonaCard } from './persona-card'
import { PersonaEditor } from './persona-editor'
import { SelectField, selectClass } from './fields'
import { noteUrl, useMarketingWorkspace, workspaceApi, workspaceKey } from './workspace-api'

const TABS = [{ id: 'brands', label: 'Nền móng' }, { id: 'personas', label: 'Thư viện nhân vật' }, { id: 'brain', label: 'Nguồn Brain' }]
const STATUS = { draft: 'Bản nháp', active: 'Đang dùng', paused: 'Tạm ngưng' }

export function MarketingSetupPage() {
  const q = useMarketingWorkspace()
  const channels = useChannels()
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab = rawTab === 'channels' ? 'brands' : TABS.some((t) => t.id === rawTab) ? rawTab! : 'brands'
  const stepParam = Number(params.get('step')) || (rawTab === 'channels' ? 5 : 1)
  const step = Math.min(6, Math.max(1, stepParam))
  const [creating, setCreating] = useState(false)
  const [personaEdit, setPersonaEdit] = useState<{ value: MarketingPersona | null } | null>(null)
  function update(w: MarketingWorkspace) {
    qc.setQueryData(workspaceKey, (old: { canImportTony?: boolean } | undefined) => ({ ...old, workspace: w }))
    void qc.invalidateQueries({ queryKey: ['brain'] })
  }
  const imported = useMutation({ mutationFn: (w: MarketingWorkspace) => workspaceApi.importTony(w), onSuccess: (r) => { update(r.workspace); toast.success(r.added.length ? `Đã nhập: ${r.added.join(', ')}` : 'Các hồ sơ đã có, giữ nguyên dữ liệu anh đã sửa.') }, onError: (e: Error) => toast.error(e.message) })
  const storage = useMutation({ mutationFn: workspaceApi.storage, onSuccess: (r) => { update(r.workspace); setParams({ tab: 'brain' }); toast.success('Đã chọn kho lưu Marketing. Các file ở kho cũ vẫn giữ nguyên.') }, onError: (e: Error) => toast.error(e.message) })
  if (q.isPending) return <div className="p-6"><Skeleton className="h-72" /></div>
  if (q.isError) return <div className="p-6"><ErrorCard error={q.error} onRetry={() => void q.refetch()} /></div>
  const w = q.data.workspace
  const selected = w.catalog.brands.find((b) => b.id === params.get('brand')) ?? w.catalog.brands[0]
  const setTab = (value: string) => setParams((old) => { const p = new URLSearchParams(old); p.set('tab', value); return p })
  const setStep = (n: number) => setParams((old) => { const p = new URLSearchParams(old); p.set('tab', 'brands'); p.set('step', String(n)); return p })
  const openBrand = (id: string) => { setCreating(false); setParams({ tab: 'brands', brand: id }) }
  const importBtn = <Button type="button" size="sm" variant="outline" className="w-full justify-start" disabled={!q.data.canImportTony || imported.isPending} title={q.data.canImportTony ? undefined : 'Không tìm thấy Tony Brain trên máy này'} onClick={() => imported.mutate(w)}>{imported.isPending ? 'Đang nhập…' : 'Nhập từ note Brain'}</Button>
  return <>
    <PageHeader description="Thiết lập một lần. Mọi agent GenBot đọc hồ sơ này trước khi viết, và Bot Kiểm duyệt chấm bài theo các luật ở đây." actions={<>
      {w.catalog.brands.length > 0 && <select aria-label="Chọn thương hiệu" className={`${selectClass} w-auto`} value={creating ? '' : selected?.id ?? ''} onChange={(e) => openBrand(e.target.value)}>{creating && <option value="">Thương hiệu mới</option>}{w.catalog.brands.map((b) => <option key={b.id} value={b.id}>{b.name} · {STATUS[b.status]}</option>)}</select>}
      <Button variant="outline" onClick={() => void q.refetch()} aria-label="Tải lại hồ sơ từ Brain"><RefreshCw aria-hidden />Tải lại</Button>
      {q.data.canImportTony && <Button variant="outline" disabled={imported.isPending} onClick={() => imported.mutate(w)}><Download aria-hidden />{imported.isPending ? 'Đang nhập…' : 'Nhập từ Tony Brain'}</Button>}
      <Button onClick={() => { if (tab === 'personas') setPersonaEdit({ value: null }); else { setCreating(true); setParams({ tab: 'brands', step: '1' }) } }}><Plus aria-hidden />{tab === 'personas' ? 'Thêm nhân vật' : 'Thêm thương hiệu'}</Button></>} />
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 lg:px-6">
      <nav aria-label="Thiết lập Marketing" className="flex flex-wrap gap-1">{TABS.map((t) => <Button key={t.id} variant={tab === t.id ? 'secondary' : 'ghost'} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</Button>)}</nav>
      {tab === 'brands' && (creating || selected ? <BrandWizard key={creating ? '__new' : selected!.id} initial={creating ? null : selected!} w={w} channels={channels.data ?? []} step={step} onStep={setStep} onSaved={(next, id) => { update(next); if (creating || id !== selected?.id) openBrand(id) }} onUpdated={() => void q.refetch()} quickBrain={importBtn} />
        : <Card><CardContent className="space-y-4 p-8"><h2 className="text-xl font-semibold">Bắt đầu từ thương hiệu của anh</h2><p className="max-w-xl text-sm leading-relaxed text-muted-foreground">Tạo hồ sơ để AI biết viết cho ai, nói bằng giọng nào, dùng bộ nhận diện và nhân vật nào. Nếu đã có tài liệu trong Tony Brain, dùng nút nhập phía trên.</p><Button onClick={() => setCreating(true)}><Plus aria-hidden />Tạo thương hiệu đầu tiên</Button></CardContent></Card>)}
      {tab === 'personas' && <div className="space-y-4">{w.catalog.personas.map((p) => <PersonaCard key={p.id} persona={p} w={w} onEdit={() => setPersonaEdit({ value: p })} onSaved={update} />)}{!w.catalog.personas.length && <Empty text="Chưa có nhân vật. Thêm nhân vật thật hoặc ảo, sau đó gán vào thương hiệu ở bước 4." />}</div>}
      {tab === 'brain' && <div className="grid gap-4 lg:grid-cols-2"><Card><CardHeader><CardTitle>Nơi lưu dữ liệu Marketing</CardTitle></CardHeader><CardContent className="space-y-4"><SelectField label="Kho Brain lưu hồ sơ & bản chuẩn bị video" value={w.folderId} disabled={storage.isPending} onChange={(folderId) => storage.mutate(folderId)}>{w.folders.map((f) => <option key={f.id} value={f.id} disabled={!f.exists}>{f.name}{!f.exists ? ' · thư mục chưa tồn tại' : ''}</option>)}</SelectField><p className="text-xs leading-relaxed text-muted-foreground">Đổi kho sẽ mở bộ hồ sơ trong kho được chọn. Các file trong kho cũ vẫn giữ nguyên; không tự di chuyển dữ liệu.</p><div className="space-y-2 rounded-lg bg-muted p-3 text-xs"><p className="break-all">{w.folders.find((f) => f.id === w.folderId)?.path}</p><p><code>marketing/ho-so.md</code> — thương hiệu, kênh, nhân vật</p><p><code>marketing/video/*.md</code> — mục tiêu, kịch bản và phiên bản nguồn</p><p><code>marketing/tai-nguyen/</code> — tệp tải lên</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/brain?tab=folders"><FolderOpen aria-hidden />Quản lý thư mục Brain</Link></Button><Button variant="ghost" asChild><Link to={noteUrl(w.folderId, w.path)}><BookOpen aria-hidden />Mở hồ sơ trong Brain</Link></Button></div></CardContent></Card><Card><CardHeader><CardTitle>Nguồn cho AI tạo video</CardTitle></CardHeader><CardContent className="space-y-4 text-sm"><p>Hồ sơ có thể tham chiếu note ở các kho khác. Mỗi video lưu lại bộ cấu hình và nội dung nguồn lúc tạo để tiếp tục sản xuất đúng phiên bản.</p><p className="text-muted-foreground">Sau khi sửa trực tiếp file trong Brain, bấm Tải lại. App kiểm tra phiên bản trước khi ghi để tránh mất thay đổi.</p><Button asChild><Link to="/marketing/video">Chuẩn bị video<ArrowRight aria-hidden /></Link></Button></CardContent></Card></div>}
    </div>
    {personaEdit && <PersonaEditor initial={personaEdit.value} w={w} onClose={() => setPersonaEdit(null)} onSaved={(next) => { update(next); setPersonaEdit(null); toast.success('Đã lưu nhân vật vào Brain') }} />}
  </>
}

function Empty({ text }: { text: string }) { return <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">{text}</div> }
