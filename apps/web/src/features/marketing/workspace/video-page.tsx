import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Copy, Download, FileVideo, Save } from 'lucide-react'
import { toast } from 'sonner'
import { formatVoiceBadge, lookReferences, personaPhotos, videoBriefInputSchema, type MarketingWorkspace, type VideoBrief, type VideoBriefInput, type VideoContext, type VideoSelection } from '@aios/shared'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorCard } from '../mkt-common'
import { useChannels } from '../marketing-api'
import { Field, SelectField } from './fields'
import { assetUrl, noteUrl, useMarketingWorkspace, workspaceApi } from './workspace-api'

export function VideoPreparationPage() {
  const q = useMarketingWorkspace()
  const [params] = useSearchParams()
  if (q.isPending) return <div className="p-6"><Skeleton className="h-72" /></div>
  if (q.isError) return <div className="p-6"><ErrorCard error={q.error} onRetry={() => void q.refetch()} /></div>
  const w = q.data.workspace
  if (!w.catalog.brands.length) return <div className="space-y-4 p-6"><h2 className="text-xl font-semibold">Thiết lập thương hiệu trước khi tạo video</h2><p className="text-sm text-muted-foreground">Chọn nguồn, giọng văn và nhân vật trong Brain để AI tạo video đúng thương hiệu.</p><Button asChild><Link to="/marketing/setup">Thiết lập thương hiệu<ArrowRight aria-hidden /></Link></Button></div>
  return <VideoBuilder key={w.folderId} w={w} requestedBrand={params.get('brand')} />
}

function VideoBuilder({ w, requestedBrand }: { w: MarketingWorkspace; requestedBrand: string | null }) {
  const [input, setInput] = useState<VideoBriefInput>(() => {
    const b = w.catalog.brands.find((b) => b.id === requestedBrand) ?? w.catalog.brands.find((b) => b.status !== 'paused') ?? w.catalog.brands[0]!
    const defaultPersona = w.catalog.personas.find((p) => p.id === b.defaultPersonaId)
    return { folderId: w.folderId, brandId: b.id, personaId: b.defaultPersonaId, voiceId: defaultPersona?.defaultVoiceId ?? undefined, aspect: '9:16', title: '', goal: '', durationS: 60, script: '' }
  })
  const [error, setError] = useState('')
  const [opened, setOpened] = useState<VideoBrief | null>(null)
  const qc = useQueryClient()
  const channels = useChannels()
  const brand = w.catalog.brands.find((b) => b.id === input.brandId)
  const persona = w.catalog.personas.find((p) => p.id === input.personaId)
  const selection: VideoSelection = { folderId: w.folderId, brandId: input.brandId, channelId: input.channelId, personaId: input.personaId, lookId: input.lookId, voiceId: input.voiceId, aspect: input.aspect }
  const context = useQuery({ queryKey: ['video-context', selection, w.hash], queryFn: () => workspaceApi.context(selection), enabled: !!brand && brand.status !== 'paused', retry: false })
  const briefs = useQuery({ queryKey: ['video-briefs', w.folderId, input.brandId], queryFn: () => workspaceApi.briefs(w.folderId, input.brandId) })
  const save = useMutation({ mutationFn: workspaceApi.createBrief, onSuccess: (item) => { setOpened(item); void qc.invalidateQueries({ queryKey: ['video-briefs'] }); void qc.invalidateQueries({ queryKey: ['brain'] }); toast.success('Đã lưu bản chuẩn bị video và phiên bản nguồn vào Brain') }, onError: (e: Error) => setError(e.message) })
  const load = useMutation({ mutationFn: (id: string) => workspaceApi.brief(w.folderId, id), onSuccess: setOpened, onError: (e: Error) => toast.error(e.message) })
  const set = <K extends keyof VideoBriefInput>(key: K, value: VideoBriefInput[K]) => setInput((v) => ({ ...v, [key]: value }))
  const submit = () => {
    const parsed = videoBriefInputSchema.safeParse(input)
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Kiểm tra các trường bắt buộc'); return }
    setError(''); save.mutate(parsed.data)
  }
  return <>
    <PageHeader description="Chọn nguồn từ Brain, kiểm tra bối cảnh rồi lưu bản chuẩn bị cho AI sản xuất video." actions={<Button variant="outline" asChild><Link to={`/marketing/setup?brand=${input.brandId}`}>Chỉnh hồ sơ thương hiệu<ArrowRight aria-hidden /></Link></Button>} />
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 lg:px-6">
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,.85fr)]">
        <Card><CardHeader><CardTitle>Chuẩn bị video</CardTitle></CardHeader><CardContent><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
          <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Thương hiệu" value={input.brandId} onChange={(brandId) => { const b = w.catalog.brands.find((b) => b.id === brandId)!; const dp = w.catalog.personas.find((p) => p.id === b.defaultPersonaId); setInput((v) => ({ ...v, brandId, personaId: b.defaultPersonaId, channelId: undefined, lookId: undefined, voiceId: dp?.defaultVoiceId ?? undefined })); setError('') }}>{w.catalog.brands.map((b) => <option key={b.id} value={b.id} disabled={b.status === 'paused'}>{b.name}{b.status === 'paused' ? ' · tạm ngưng' : ''}</option>)}</SelectField><SelectField label="Kênh dự định đăng" value={input.channelId ?? ''} onChange={(v) => set('channelId', v || undefined)}><option value="">Chọn sau</option>{(channels.data ?? []).filter((c) => brand?.channelIds.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.platform}</option>)}</SelectField></div>
          <Field label="Tên video" value={input.title} onChange={(v) => set('title', v)} required placeholder="Ví dụ: 3 việc AI giúp chủ doanh nghiệp rảnh hơn" />
          <Field label="Mục tiêu & yêu cầu nội dung" multiline value={input.goal} onChange={(v) => set('goal', v)} required placeholder="Video dành cho ai, cần làm rõ điều gì, người xem nên làm gì sau khi xem?" />
          <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Tỉ lệ khung hình" value={input.aspect} onChange={(v) => set('aspect', v as VideoBriefInput['aspect'])}>{['9:16', '16:9', '1:1', '4:5'].map((v) => <option key={v}>{v}</option>)}</SelectField><Field label="Thời lượng dự kiến (giây)" value={String(input.durationS)} onChange={(v) => set('durationS', Number(v))} /></div>
          <SelectField label="Người xuất hiện" value={input.personaId ?? ''} onChange={(v) => { const np = w.catalog.personas.find((p) => p.id === v); setInput((prev) => ({ ...prev, personaId: v || null, lookId: undefined, voiceId: np?.defaultVoiceId ?? undefined })) }}><option value="">Không có người dẫn</option>{w.catalog.personas.filter((p) => brand?.personaIds.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField>
          {persona && <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Diện mạo" value={input.lookId ?? ''} onChange={(v) => set('lookId', v || undefined)}><option value="">Chọn sau</option>{persona.looks.map((l) => <option key={l.id} value={l.id}>{l.name} · {l.aspect}</option>)}</SelectField><SelectField label="Giọng đọc" value={input.voiceId ?? ''} onChange={(v) => set('voiceId', v || undefined)}><option value="">Chọn sau / dùng âm thanh có sẵn</option>{persona.voices.map((v) => <option key={v.id} value={v.id}>{formatVoiceBadge(v)}{persona.defaultVoiceId === v.id ? ' (mặc định)' : ''}</option>)}</SelectField></div>}
          <Field label="Kịch bản hoặc dàn ý" multiline value={input.script} onChange={(v) => set('script', v)} hint="Có thể để trống để AI viết sau. Bản lưu giữ đúng thương hiệu, nhân vật và phiên bản nguồn đã chọn." />
          {error && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
          <Button disabled={save.isPending || !context.data || context.isFetching || !!context.error}><Save aria-hidden />{save.isPending ? 'Đang lưu vào Brain…' : 'Lưu bản chuẩn bị video'}</Button>
          <p className="text-xs leading-relaxed text-muted-foreground">Bản lưu gồm yêu cầu, kịch bản và nguồn tại thời điểm tạo. Đây là bước chuẩn bị; việc tạo giọng, dựng video và đăng bài thực hiện ở bước sản xuất.</p>
        </form></CardContent></Card>
        <div className="space-y-4">{context.isPending && context.fetchStatus !== 'idle' ? <Skeleton className="h-72" /> : context.isError ? <ErrorCard error={context.error} onRetry={() => void context.refetch()} /> : context.data ? <ContextPreview context={context.data} onRefresh={() => void context.refetch()} refreshing={context.isFetching} /> : <Card><CardContent className="p-5 text-sm text-muted-foreground">Chọn thương hiệu đang dùng để xem nguồn sản xuất video.</CardContent></Card>}</div>
      </div>
      <Card><CardHeader><CardTitle>Bản chuẩn bị đã lưu · {brand?.name}</CardTitle></CardHeader><CardContent>{briefs.isPending ? <Skeleton className="h-20" /> : briefs.isError ? <ErrorCard error={briefs.error} onRetry={() => void briefs.refetch()} /> : briefs.data.length ? <div className="divide-y">{briefs.data.map((b) => <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex items-start gap-3"><FileVideo className="mt-1 size-4 text-muted-foreground" /><div><p className="text-sm font-medium">{b.title}</p><p className="text-xs text-muted-foreground">{new Date(b.createdAt).toLocaleString('vi-VN')} · {b.brandName}</p></div></div><Button variant="outline" disabled={load.isPending} onClick={() => load.mutate(b.id)}>Mở bản đã lưu</Button></div>)}</div> : <p className="text-sm text-muted-foreground">Chưa có bản chuẩn bị video cho thương hiệu này.</p>}</CardContent></Card>
    </div>
    {opened && <SavedBrief item={opened} onClose={() => setOpened(null)} />}
  </>
}

function ContextPreview({ context: c, onRefresh, refreshing = false }: { context: VideoContext; onRefresh?: () => void; refreshing?: boolean }) {
  const images = (c.look ? lookReferences(c.look) : c.persona ? personaPhotos(c.persona) : []).filter((r) => /\.(png|jpe?g|webp)$/i.test(r.path))
  return <Card><CardHeader className="flex flex-row items-center justify-between gap-2"><CardTitle>Nguồn AI sẽ nhận</CardTitle><Badge variant="outline">{c.brand.name}</Badge></CardHeader><CardContent className="space-y-4">
    {images.length > 0 && <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">{images.slice(0, 8).map((img) => <img key={`${img.folderId}:${img.path}`} src={assetUrl(img)} alt={img.label || img.path} loading="lazy" className="h-20 w-full rounded-md border bg-muted object-contain p-1" />)}{images.length > 8 && <div className="grid h-20 place-items-center rounded-md border bg-muted/40 text-xs font-medium text-muted-foreground">+{images.length - 8} ảnh</div>}</div>}
    <dl className="space-y-3 text-sm">{[['Người xem', c.brand.audience], ['Giọng văn', c.brand.voice], ['Nhân vật', c.persona?.name ?? 'Không có người dẫn'], ['Diện mạo', c.look?.name ?? 'Chọn sau'], ['Giọng đọc', c.voice ? formatVoiceBadge(c.voice) : 'Chọn sau / âm thanh có sẵn'], ['Lời kêu gọi hành động', c.brand.cta]].map(([label, value]) => <div key={label}><dt className="text-xs font-medium text-muted-foreground">{label}</dt><dd className="mt-1 whitespace-pre-wrap">{value || 'Chưa thiết lập'}</dd></div>)}</dl>
    {c.warnings.length > 0 && <div className="rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed"><p className="mb-1 font-medium">Cần kiểm tra trước khi sản xuất</p><ul className="list-disc space-y-1 pl-4">{c.warnings.map((v, i) => <li key={i}>{v}</li>)}</ul></div>}
    <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">Xem toàn bộ bối cảnh & nguồn ({c.sources.length})</summary><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words text-xs leading-relaxed">{c.markdown}</pre></details>
    <Button variant="outline" onClick={() => { void navigator.clipboard.writeText(c.markdown).then(() => toast.success('Đã chép nguồn sản xuất video'), () => toast.error('Không chép được. Mở bối cảnh để chép thủ công.')) }}><Copy aria-hidden />Chép bối cảnh cho AI</Button>
    {onRefresh && <Button variant="ghost" disabled={refreshing} onClick={onRefresh}>{refreshing ? 'Đang đọc lại Brain…' : 'Cập nhật nguồn từ Brain'}</Button>}
  </CardContent></Card>
}

function SavedBrief({ item, onClose }: { item: VideoBrief; onClose: () => void }) {
  const qc = useQueryClient()
  const [contentId, setContentId] = useState<string | null>(null)
  const toContent = useMutation({ mutationFn: () => workspaceApi.toContent(item), onSuccess: (r) => { setContentId(r.item.id); void qc.invalidateQueries({ queryKey: ['content'] }); toast.success(r.created ? 'Đã thêm kịch bản vào Kho nội dung, giữ liên kết tới bản nguồn trong Brain' : 'Kịch bản này đã có trong Kho nội dung') }, onError: (e: Error) => toast.error(e.message) })
  function download() {
    const text = `# ${item.title}\n\nMục tiêu: ${item.input.goal}\nThời lượng: ${item.input.durationS} giây\n\n## Kịch bản\n${item.script || 'Chưa viết'}\n\n${item.context.markdown}`
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `${item.id}.md`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <Dialog open onOpenChange={(v) => { if (!v) onClose() }}><DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl"><DialogHeader><DialogTitle>{item.title}</DialogTitle><DialogDescription>{item.brandName} · bản nguồn lưu lúc {new Date(item.createdAt).toLocaleString('vi-VN')}</DialogDescription></DialogHeader><div className="min-h-0 space-y-4 overflow-y-auto"><p className="whitespace-pre-wrap text-sm">{item.input.goal}</p>{item.script && <div className="rounded-lg border p-4"><h3 className="mb-2 font-medium">Kịch bản đã lưu</h3><p className="whitespace-pre-wrap text-sm leading-relaxed">{item.script}</p></div>}<ContextPreview context={item.context} /></div><div className="flex flex-wrap gap-2 border-t pt-3"><Button variant="outline" asChild><Link to={noteUrl(item.folderId, item.path)}><BookOpen aria-hidden />Mở trong Brain</Link></Button><Button variant="outline" onClick={download}><Download aria-hidden />Tải bản nguồn</Button>{contentId ? <Button asChild><Link to="/content">Mở Kho nội dung<ArrowRight aria-hidden /></Link></Button> : <Button disabled={!item.script.trim() || toContent.isPending} onClick={() => toContent.mutate()}>{toContent.isPending ? 'Đang thêm…' : 'Đưa kịch bản vào Kho nội dung'}</Button>}</div></DialogContent></Dialog>
}
