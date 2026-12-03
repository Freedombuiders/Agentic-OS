import { useRef, useState } from 'react'
import { Loader2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import type { StudioUpload } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { fmtSize, uploadClip } from './studio-api'

const NONE = '__none__'

export function Pick({ value, onChange, options, none, id }: { value: string; onChange: (v: string) => void; options: { id: string; name: string }[]; none?: string; id?: string }) {
  return (
    <Select value={value || (none ? NONE : '')} onValueChange={(v) => onChange(v === NONE ? '' : v)}>
      <SelectTrigger id={id} className="w-full"><SelectValue placeholder="Chọn…" /></SelectTrigger>
      <SelectContent>
        {none ? <SelectItem value={NONE}>{none}</SelectItem> : null}
        {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

export function ClipUpload({ value, onChange }: { value: StudioUpload | null; onChange: (u: StudioUpload | null) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [pct, setPct] = useState<number | null>(null)
  async function onFile(f: File | undefined) {
    if (!f) return
    setPct(0)
    try { onChange(await uploadClip(f, setPct)) } catch (e) { toast.error(e instanceof Error ? e.message : 'Không tải lên được.') } finally { setPct(null) }
  }
  return (
    <div className="space-y-2">
      <input ref={ref} type="file" accept="video/*" className="hidden" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
      <Button type="button" variant="outline" onClick={() => ref.current?.click()} disabled={pct !== null}>
        {pct !== null ? <Loader2 className="animate-spin" /> : <Upload />} {value ? 'Chọn clip khác' : 'Chọn clip từ máy'}
      </Button>
      {pct !== null ? <div className="space-y-1"><Progress value={pct} /><p className="text-xs text-muted-foreground">Đang tải lên… {pct}%</p></div> : null}
      {value && pct === null ? <p className="text-sm">{value.name} <span className="text-xs text-muted-foreground">({fmtSize(value.sizeBytes)})</span></p> : null}
    </div>
  )
}
