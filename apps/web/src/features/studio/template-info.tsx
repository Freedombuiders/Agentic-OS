import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { StudioTemplate, StudioTemplateDetail } from '@aios/shared'
import { Skeleton } from '@/components/ui/skeleton'
import { Thumb } from './thumb'
import { RunsOn, useBotNames } from './runs-on'
import { studioI18n } from '@/i18n/studio'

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
  const tr = studioI18n.useT()
  const botName = useBotNames()[t.kind]
  const wide = !!t.viral || t.flow?.aspect === '16:9'
  const demoSrc = t.previewUrl && t.kind === 'flow' ? `${t.previewUrl}&full=1` : t.previewUrl
  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        {demoSrc && count === 1 ? (
          // video demo: bấm để có tiếng/tua; poster là ảnh mẫu (mẫu Flow dùng ?full=1 để phát demo.mp4 đầy đủ)
          <video key={demoSrc} src={demoSrc} poster={t.thumbUrl} autoPlay muted loop playsInline controls preload="metadata" className={wide ? 'aspect-video w-48 shrink-0 self-start rounded-md border bg-black object-cover' : 'aspect-[9/16] w-36 shrink-0 rounded-md border bg-black object-cover'} />
        ) : (
          <Thumb src={t.thumbUrl} name={t.name} compact className={wide ? 'aspect-video w-44 shrink-0 self-start rounded-md border' : 'h-28 w-16 shrink-0 rounded-md border'} />
        )}
        <div className="min-w-0 space-y-2">
          <p className="font-medium">{count > 1 ? tr('tpl.selectedCount', { count }) : t.name}</p>
          <p className="text-sm text-muted-foreground">{count > 1 ? tr('tpl.multiHint', { name: t.name }) : t.blurb}</p>
          {t.flow && count === 1 ? (
            <div className="space-y-0.5 text-xs text-muted-foreground">
              <p>
                <span className="font-mono font-semibold text-foreground">{t.flow.code}</span>
                {t.flow.steps ? ` · ${tr('gallery.flowSteps', { n: t.flow.steps })}` : ''}
                {t.flow.outputS ? ` · ${tr('gallery.flowSeconds', { n: t.flow.outputS })}` : ''}
                {` · ${t.flow.aspect}`}
              </p>
              {t.flow.skill ? <p>{tr('tpl.flowSkill')}: <span className="font-mono text-foreground">{t.flow.skill}</span></p> : null}
            </div>
          ) : null}
          {t.viral && count === 1 ? (
            <div className="space-y-0.5 text-xs text-muted-foreground">
              <p><span className="font-mono font-semibold text-foreground">{t.viral.code}</span> · {tr('tpl.viralEngine')}: <span className="capitalize">{t.viral.engine}</span> · {t.viral.aspect}</p>
              {t.viral.headline ? <p>{tr('tpl.viralHeadline')}: {t.viral.headline}</p> : null}
              {t.viral.chars ? <p>{tr('tpl.viralChars', { n: Math.round(t.viral.chars / 1000) })}</p> : null}
            </div>
          ) : null}
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">{tr('tpl.runsOn')}</p>
            <RunsOn t={t} botName={botName} />
          </div>
        </div>
      </div>
      {count === 1 && loading ? <Skeleton className="h-16 w-full" /> : null}
      {count === 1 && detail ? (
        <>
          {detail.fits.length ? (
            <div>
              <p className="mb-1 text-sm font-medium">{tr('tpl.goodFor')}</p>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">{detail.fits.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          ) : null}
          {detail.slots.length ? (
            <Fold title={tr('tpl.slots')}>
              <ul className="space-y-1.5">
                {detail.slots.map((s) => (
                  <li key={s.name}>
                    <span className="font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground"> · {s.required ? tr('tpl.required') : tr('tpl.optional')}{s.limit ? ` · ${s.limit}` : ''}</span>
                    {s.example ? <p className="text-xs text-muted-foreground">{tr('tpl.example', { example: s.example })}</p> : null}
                  </li>
                ))}
              </ul>
            </Fold>
          ) : null}
          {detail.guidance ? <Fold title={tr('tpl.fullDesc')}><pre className="max-h-80 overflow-auto whitespace-pre-wrap text-xs">{detail.guidance}</pre></Fold> : null}
        </>
      ) : null}
    </div>
  )
}
