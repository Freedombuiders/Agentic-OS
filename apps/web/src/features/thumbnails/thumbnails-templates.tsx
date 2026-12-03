import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import type { ThumbnailTemplateId } from '@aios/shared'
import { thumbnailsI18n } from '@/i18n/learn'
import { cn } from '@/lib/utils'
import { thumbnailsApi } from './thumbnails-api'

export function useTemplates() {
  return useQuery({ queryKey: ['thumbnails', 'templates'], queryFn: thumbnailsApi.templates, staleTime: 5 * 60_000 })
}

/** Tab "Khuôn Kallaway": chọn nhiều khuôn; không chọn thì bot tự chọn. */
export function TemplatesGrid({ selected, onToggle }: { selected: ThumbnailTemplateId[]; onToggle: (id: ThumbnailTemplateId) => void }) {
  const t = thumbnailsI18n.useT()
  const q = useTemplates()
  return (
    <div>
      <p className="mb-4 rounded-[10px] border bg-inner p-3 text-[12.5px] text-muted-foreground">{t('tpl.note')}</p>
      {q.isLoading ? <p className="text-sm text-muted-foreground">{t('tpl.loading')}</p> : null}
      {q.isError ? <p className="text-sm text-destructive">{q.error instanceof Error ? q.error.message : ''}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(q.data ?? []).map((tp) => {
          const on = selected.includes(tp.id)
          return (
            <button key={tp.id} onClick={() => onToggle(tp.id)} className={cn('relative overflow-hidden rounded-[14px] border bg-card text-left shadow-xs', on && 'ring-2 ring-violet-500')}>
              {on ? <span className="absolute right-2 top-2 z-10 flex size-5 items-center justify-center rounded-full bg-violet-600 text-white"><Check className="size-3" /></span> : null}
              <div className="grid grid-cols-2 gap-px bg-border">
                <figure className="bg-card"><img src={tp.imageUrl} alt="" loading="lazy" className="aspect-video w-full bg-muted object-cover" /><figcaption className="px-2 py-1 text-[10.5px] text-muted-foreground">{t('tpl.sample')}</figcaption></figure>
                <figure className="bg-card">
                  {tp.exampleUrl ? <img src={tp.exampleUrl} alt="" loading="lazy" className="aspect-video w-full bg-muted object-cover" /> : <div className="aspect-video w-full bg-muted" />}
                  <figcaption className="px-2 py-1 text-[10.5px] text-muted-foreground">{t('tpl.approved')}</figcaption>
                </figure>
              </div>
              <div className="p-3">
                <div className="text-[13px] font-medium">{tp.id.slice(1)} · {tp.name}</div>
                <p className="mt-1 text-xs text-muted-foreground">{tp.fits}</p>
                {tp.exampleText ? <p className="mt-1 text-xs font-medium text-violet-700 dark:text-violet-300">“{tp.exampleText}”</p> : null}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
