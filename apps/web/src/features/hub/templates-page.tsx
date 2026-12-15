import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { categoryLabel, hubI18n } from '@/i18n/hub'
import { Logo } from './brand-logos'
import { pickVi, totalAgents, type OsTemplate } from './os-template'
import { OS_TEMPLATES } from './templates'
import { liveDepartments } from './architecture-data'
import { useGenbotBots } from '@/features/genbot/bots-api'

type Region = 'all' | 'vn' | 'global'

/** Poster card in the style of the reference shorts: big agent count, uppercase headline, real logos, department chips. */
function TemplateCard({ t: tpl }: { t: OsTemplate }) {
  const locale = useLocale()
  const t = hubI18n.useT()
  const n = totalAgents(tpl)
  const headline = pickVi(locale, tpl.headline, tpl.headlineVi).replace('{n}', String(n))
  const industry = locale === 'vi' ? tpl.industryVi : tpl.industry
  const pitch = pickVi(locale, tpl.pitch, tpl.pitchVi)
  const footerMeta = locale === 'vi' ? categoryLabel(tpl.category, locale) : tpl.industryVi
  return (
    <Link
      to={`/structure?os=${tpl.id}`}
      className="group flex flex-col overflow-hidden rounded-[14px] border bg-card shadow-xs transition-[border-color,box-shadow] hover:border-tint-border hover:shadow-sm"
    >
      <div className="relative flex flex-col gap-3 bg-ink-tile p-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] font-medium text-white/80">
            {tpl.region === 'vn' ? t('tpl.region.vn') : t('tpl.region.global')} · {industry}
          </span>
          {tpl.live && <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">{t('tpl.liveYours')}</span>}
        </div>
        <div className="flex items-end gap-3">
          <span className="text-[44px] leading-none font-extrabold tracking-[-0.03em] text-orange-300">{n}</span>
          <span className="pb-1 text-[11px] font-semibold tracking-[0.12em] text-white/60 uppercase">{t('tpl.aiAgents')}</span>
        </div>
        <p className="line-clamp-2 min-h-[38px] text-[14px] leading-snug font-bold uppercase">{headline}</p>
        <div className="flex flex-wrap gap-1.5">{tpl.platforms.slice(0, 9).map((k, i) => <Logo key={k + i} k={k} size={20} />)}</div>
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <p className="line-clamp-2 text-[13px] text-muted-foreground">{pitch}</p>
        <div className="flex flex-wrap gap-1">
          {tpl.depts.map((d) => (
            <span key={d.id} className="rounded-full border bg-inner px-2 py-0.5 text-[11px]">{pickVi(locale, d.title, d.vi)}</span>
          ))}
        </div>
        <div className="mt-auto flex items-center justify-between pt-1 text-[12px]">
          <span className="text-muted-foreground">{t('tpl.deptsCount', { n: tpl.depts.length })} · {footerMeta}</span>
          <span className="font-medium text-primary group-hover:underline dark:text-tint-foreground">{t('tpl.open')}</span>
        </div>
      </div>
    </Link>
  )
}

/** Lưới template trong tab Templates của Hub. */
export function TemplateGallery() {
  const t = hubI18n.useT()
  const bots = useGenbotBots(30_000)
  const [region, setRegion] = useState<Region>('all')
  const [q, setQ] = useState('')
  const regions: { id: Region; label: string }[] = [
    { id: 'all', label: t('tpl.region.all') },
    { id: 'vn', label: t('tpl.region.vn') },
    { id: 'global', label: t('tpl.region.global') },
  ]
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return OS_TEMPLATES.map((tpl) => tpl.live ? { ...tpl, depts: liveDepartments(bots.data ?? []) } : tpl)
      .filter((tpl) => region === 'all' || tpl.region === region || tpl.live).filter(
      (tpl) =>
        !s ||
        [
          tpl.name,
          tpl.nameVi,
          tpl.industry,
          tpl.industryVi,
          tpl.headline,
          tpl.headlineVi,
          tpl.pitch,
          tpl.pitchVi,
          tpl.category,
          categoryLabel(tpl.category, 'vi'),
          ...tpl.depts.flatMap((d) => [d.group, d.title, d.vi, d.tagline, d.taglineVi]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(s),
    )
  }, [region, q, bots.data])
  const counts = { all: OS_TEMPLATES.length, vn: OS_TEMPLATES.filter((tpl) => tpl.region === 'vn').length, global: OS_TEMPLATES.filter((tpl) => tpl.region === 'global').length }

  return (
    <>
      <p className="-mt-2 text-sm text-muted-foreground">{t('tpl.galleryDesc')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-0.5 rounded-[10px] border bg-muted p-[3px] text-[13px]">
          {regions.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRegion(r.id)}
              className={cn('h-7 rounded-[7px] px-3 font-medium', region === r.id ? 'bg-card shadow-xs' : 'text-muted-foreground hover:text-foreground')}
            >
              {r.label} <span className="text-muted-foreground tabular-nums">{counts[r.id]}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full max-w-[320px]">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('tpl.searchPlaceholder')} className="h-9 pl-8" />
        </div>
      </div>
      {list.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {list.map((tpl) => <TemplateCard key={tpl.id} t={tpl} />)}
        </div>
      ) : (
        <div className="rounded-[14px] border border-dashed p-10 text-center text-sm text-muted-foreground">{t('tpl.noMatch', { q })}</div>
      )}
    </>
  )
}

/** Chọn nhanh template để xem sơ đồ ngay trong Hub. */
export function TemplateSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const locale = useLocale()
  const t = hubI18n.useT()
  const groups = [
    { key: 'vn', label: t('tpl.region.vn'), items: OS_TEMPLATES.filter((x) => x.region === 'vn') },
    { key: 'global', label: t('tpl.region.global'), items: OS_TEMPLATES.filter((x) => x.region === 'global') },
  ]
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className="h-8 w-[220px] text-[12px]"><SelectValue /></SelectTrigger>
      <SelectContent>
        {groups.map((g) => (
          <SelectGroup key={g.key}>
            <SelectLabel>{g.label}</SelectLabel>
            {g.items.map((x) => {
              const name = pickVi(locale, x.name, x.nameVi)
              return <SelectItem key={x.id} value={x.id}>{x.live ? t('tpl.yoursSuffix', { name }) : name}</SelectItem>
            })}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}
