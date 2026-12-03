import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { StudioTemplate, StudioTemplateDetail } from '@aios/shared'
import { Skeleton } from '@/components/ui/skeleton'

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-md border">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium">
        {title}<ChevronDown className={`size-4 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? <div className="border-t px-3 py-2 text-sm">{children}</div> : null}
    </div>
  )
}

/** Tóm tắt mẫu + gợi ý nội dung (hợp với gì, các ô, mô tả đầy đủ). */
export function TemplateInfo({ t, detail, loading, count }: { t: StudioTemplate; detail?: StudioTemplateDetail; loading: boolean; count: number }) {
  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        <img src={t.thumbUrl} alt="" className="h-28 w-16 shrink-0 rounded-md border object-cover" />
        <div className="min-w-0">
          <p className="font-medium">{count > 1 ? `${count} mẫu đã chọn` : t.name}</p>
          <p className="text-sm text-muted-foreground">{count > 1 ? `Mỗi mẫu ra một video. Mẫu đầu: ${t.name}.` : t.blurb}</p>
        </div>
      </div>
      {count === 1 && loading ? <Skeleton className="h-16 w-full" /> : null}
      {count === 1 && detail ? (
        <>
          {detail.fits.length ? (
            <div>
              <p className="mb-1 text-sm font-medium">Hợp với</p>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">{detail.fits.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          ) : null}
          {detail.slots.length ? (
            <Fold title="Các ô nội dung của mẫu">
              <ul className="space-y-1.5">
                {detail.slots.map((s) => (
                  <li key={s.name}>
                    <span className="font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground"> · {s.required ? 'bắt buộc' : 'không bắt buộc'}{s.limit ? ` · ${s.limit}` : ''}</span>
                    {s.example ? <p className="text-xs text-muted-foreground">Ví dụ: {s.example}</p> : null}
                  </li>
                ))}
              </ul>
            </Fold>
          ) : null}
          {detail.guidance ? <Fold title="Xem mô tả mẫu đầy đủ"><pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs">{detail.guidance}</pre></Fold> : null}
        </>
      ) : null}
    </div>
  )
}
