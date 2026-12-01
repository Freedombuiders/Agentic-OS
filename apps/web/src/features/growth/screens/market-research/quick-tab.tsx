// Tab "Ghi nhanh": ghi một người trong ~30 giây (tên, link, ảnh chụp, vì sao để ý, nguồn săn, tình trạng triển khai + tín hiệu).
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Camera, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { Callout, Section } from '../../ui/common'
import { growthApi } from '../../growth-api'
import { dateVi } from '../../lib/format'
import { channelOf, makeAnonymousName, profileName, quickCaptureData } from '../../domain/market-research'
import { MR_DEPLOY_STATUS, MR_QUICK_PICKS } from '../../domain/market-research-data'
import { Avatar } from './bits'
import { useMr, useOpenProfile } from './mr-hooks'
import { useCreateProfile } from './use-create'

const LS_SOURCE = 'growth.mr.quick-source'
const lsGet = () => { try { return localStorage.getItem(LS_SOURCE) ?? '' } catch { return '' } }
const lsSet = (v: string) => { try { localStorage.setItem(LS_SOURCE, v) } catch { /* không có localStorage */ } }

export function QuickTab() {
  const mr = useMr()
  const { open } = useOpenProfile()
  const create = useCreateProfile()
  const [name, setName] = useState('')
  const [link, setLink] = useState('')
  const [why, setWhy] = useState('')
  const [sourceId, setSourceId] = useState(lsGet)
  const [status, setStatus] = useState('')
  const [picks, setPicks] = useState<string[]>([])
  const [files, setFiles] = useState<{ file: File; url: string }[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), []) // eslint-disable-line react-hooks/exhaustive-deps
  const def = MR_QUICK_PICKS[status || 'sap-xay']!
  const recent = useMemo(() => (mr?.profiles ?? []).filter((p) => p.status === 'moi-them').sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [mr?.profiles])
  if (!mr) return null
  const addFiles = (list: File[]) => setFiles((cur) => [...cur, ...list.filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, 5 - cur.length)).map((file) => ({ file, url: URL.createObjectURL(file) }))])
  const reset = () => { files.forEach((f) => URL.revokeObjectURL(f.url)); setName(''); setLink(''); setWhy(''); setStatus(''); setPicks([]); setFiles([]); setErr(''); nameRef.current?.focus() }
  const save = async (openAfter: boolean) => {
    if (!name.trim()) { setErr('Cần tên hoặc biệt danh.'); nameRef.current?.focus(); return }
    setBusy(true)
    try {
      const anon = makeAnonymousName({ fullName: name, location: '', projectType: '' }, [], 'NC') ?? ''
      const data = quickCaptureData({ name, link, why, sourceId, status, picks, userName: mr.user, criteria: mr.criteria }, def.picks, anon)
      delete data.anonymousName
      const rec = await create(data, 'Ghi nhanh một người')
      if (!rec) return
      if (files.length) {
        const paths: string[] = []
        for (const f of files) paths.push(await growthApi.upload(rec.id, f.file, 'chup-man-hinh'))
        await mr.actions.patch('researchProfile', rec.id, { quickShots: paths })
      }
      if (sourceId) lsSet(sourceId)
      reset()
      if (openAfter) open(rec.id, 'table')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Không lưu được.')
    } finally {
      setBusy(false)
    }
  }
  const ch = channelOf(link)
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="⚡ Ghi nhanh một người" actions={<span className="text-xs text-muted-foreground">Khoảng 30 giây — phân tích sau</span>}>
        <div className="space-y-3" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void save(false) } }}>
          <div>
            <p className="mb-1 text-xs font-medium">Tên / biệt danh <span className="text-destructive">*</span></p>
            <Input ref={nameRef} aria-invalid={!!err} value={name} placeholder="Ví dụ: Hoàng Nam Bảo Lộc" onChange={(e) => { setName(e.target.value); setErr('') }} />
            {err && <p className="text-xs text-destructive">{err}</p>}
          </div>
          <div>
            <p className="mb-1 text-xs font-medium">Link trang cá nhân hoặc bài đăng <span className="font-normal text-muted-foreground">— máy tự nhận ra kênh</span></p>
            <div className="flex items-center gap-2"><Input value={link} placeholder="https://www.facebook.com/…" onChange={(e) => setLink(e.target.value)} />{ch && <Badge variant="secondary">{ch} ✓</Badge>}</div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium">Ảnh chụp màn hình</p>
            <div tabIndex={0} role="button" className="cursor-pointer rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground outline-none hover:bg-muted/40 focus:ring-2 focus:ring-ring" onClick={() => fileRef.current?.click()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click() } }} onPaste={(e) => addFiles([...e.clipboardData.files])}>
              <Camera className="mx-auto mb-1 size-4" /><b>Bấm để chọn ảnh, hoặc bấm vào đây rồi dán bằng Ctrl+V</b><p className="text-xs">Tối đa 5 ảnh · chỉ dùng nghiên cứu nội bộ</p>
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
            {files.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {files.map((f, i) => (
                  <span key={f.url} className="relative"><img src={f.url} alt={f.file.name} className="h-16 rounded object-cover" /><button type="button" aria-label={`Bỏ ảnh ${i + 1}`} className="absolute -right-1 -top-1 rounded-full bg-background p-0.5 shadow" onClick={() => { URL.revokeObjectURL(f.url); setFiles(files.filter((x) => x !== f)) }}><X className="size-3" /></button></span>
                ))}
              </div>
            )}
          </div>
          <div><p className="mb-1 text-xs font-medium">Vì sao để ý người này? (một dòng)</p><Input value={why} placeholder="Ví dụ: Chủ chuỗi 3 quán cà phê Bảo Lộc, vừa đăng tuyển gấp quản lý và hỏi về phần mềm bán hàng" onChange={(e) => setWhy(e.target.value)} /></div>
          <div>
            <p className="mb-1 text-xs font-medium">Nguồn săn <span className="font-normal text-muted-foreground">— nhớ lựa chọn lần trước</span></p>
            <select className="h-8 w-full rounded-lg border bg-transparent px-2 text-sm" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
              <option value="">— Chưa chọn —</option>
              {mr.sources.filter((s) => s.active || s.id === sourceId).map((s) => <option key={s.id} value={s.id}>{s.name || s.id}</option>)}
            </select>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium">Tình trạng triển khai</p>
            <div className="flex flex-wrap gap-1.5" role="group">
              {MR_DEPLOY_STATUS.map((s) => <button key={s.value} type="button" aria-pressed={status === s.value} className={cn('rounded-full border px-2.5 py-1 text-xs', status === s.value && 'border-primary bg-primary/10 text-primary')} onClick={() => { setStatus(status === s.value ? '' : s.value); setPicks([]) }}>{s.label}</button>)}
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium">{def.title}</p>
            <div className="flex flex-wrap gap-1.5">
              {def.picks.map((p) => (
                <button key={p.label} type="button" aria-pressed={picks.includes(p.label)} title={p.buy ? 'Ghi thành tín hiệu mua' : p.partner ? 'Tích “Phù hợp làm Đối tác”' : 'Tích “Phù hợp làm Affiliater”'} className={cn('rounded-full border px-2.5 py-1 text-xs', picks.includes(p.label) && 'border-primary bg-primary/10 text-primary')} onClick={() => setPicks(picks.includes(p.label) ? picks.filter((x) => x !== p.label) : [...picks, p.label])}>
                  {p.label}{!p.buy && <span className="ml-1 text-[10px] text-muted-foreground">{p.partner ? 'Đối tác' : 'Affiliater'}</span>}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{def.hint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={busy} onClick={() => void save(false)}>Lưu và ghi người khác</Button>
            <Button variant="outline" disabled={busy} onClick={() => void save(true)}>Lưu và mở phiếu đầy đủ</Button>
            <span className="text-xs text-muted-foreground">Ctrl+Enter để lưu</span>
          </div>
        </div>
      </Section>
      <div className="space-y-4">
        <Section title="🕘 Vừa ghi gần đây" actions={<span className="text-xs text-muted-foreground">chưa phân tích: {recent.length}</span>}>
          {recent.length ? (
            <ul className="space-y-1">
              {recent.slice(0, 10).map((p) => (
                <li key={p.id}>
                  <button type="button" className="flex w-full items-center gap-2 rounded-md p-1.5 text-left hover:bg-muted/50" onClick={() => open(p.id, 'table')}>
                    <Avatar profile={p} size={36} />
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{profileName(p)}</b><span className="block truncate text-xs text-muted-foreground">{p.whyNoticed || '—'}</span></span>
                    <span className="text-right"><Badge variant="secondary">Mới thêm</Badge><span className="block text-xs text-muted-foreground">{dateVi(p.foundDate)}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Chưa có ai đang chờ phân tích.</p>}
        </Section>
        <Callout>Ghi xong người nào thì người đó vào Bảng Top 100 với trạng thái <b>Mới thêm</b> và hạng <b>–</b> (chưa chấm). Không chặn ô nào: thiếu gì bổ sung sau.</Callout>
      </div>
    </div>
  )
}
