import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useMutation } from '@tanstack/react-query'
import { ChevronDown, Lock, Shuffle, Sparkles } from 'lucide-react'
import { RECIPE_DIMENSIONS, type AuditRecipe, type ContentAudit, type RecipeDimension } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useLocale } from '@/lib/i18n'
import { auditI18n } from '@/i18n/audit'
import { auditApi, type RecipeLocks } from './audit-api'

/** options/value là mã nhóm; nameOf đổi mã ra nhãn để hiển thị. */
function Pill({ label, value, options, locked, onPick, nameOf }: { label: string; value: string; options: string[]; locked: boolean; onPick: (v: string) => void; nameOf: (k: string) => string }) {
  const t = auditI18n.useT()
  const all = options.includes(value) ? options : [value, ...options]
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{label}</p>
      <DropdownMenu>
        <DropdownMenuTrigger title={locked ? t('formula.locked') : undefined}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-inner px-3.5 py-1.5 text-sm font-semibold outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring data-[locked=true]:border-primary" data-locked={locked}>
          {locked && <Lock className="size-3 text-primary" aria-hidden />}<span className="truncate">{nameOf(value)}</span><ChevronDown className="size-3.5 shrink-0" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
          {all.map((o) => <DropdownMenuItem key={o} onSelect={() => onPick(o)}>{nameOf(o)}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export function FormulaCard({ audit }: { audit: ContentAudit }) {
  const t = auditI18n.useT()
  const locale = useLocale()
  const [recipe, setRecipe] = useState<AuditRecipe | null>(audit.recipe)
  const [locks, setLocks] = useState<RecipeLocks>({})
  const val = (r: AuditRecipe, d: RecipeDimension) => r.parts.find((p) => p.dimension === d)
  const nameOf = (d: RecipeDimension) => (k: string) => audit.buckets[d]?.find((b) => b.key === k)?.label ?? k
  const reroll = useMutation({
    mutationFn: (l: RecipeLocks) => auditApi.recipe(audit.id, Math.floor(Math.random() * 2 ** 31), l),
    onSuccess: setRecipe,
    onError: (e) => toast.error(e instanceof Error ? e.message : t('failed')),
  })
  const ideas = useMutation({
    mutationFn: (r: AuditRecipe) => auditApi.ideas(audit.id, { topic: val(r, 'topic')?.key ?? '', storyFormat: val(r, 'storyFormat')?.key ?? '', hook: val(r, 'hook')?.key ?? '', count: 5 }),
    onSuccess: () => toast.success(t('formula.ideasOk'), { action: { label: t('formula.openIdeas'), onClick: () => { window.location.assign('/content/y-tuong') } } }),
    onError: (e) => toast.error(e instanceof Error ? e.message : t('failed')),
  })
  const pick = (d: RecipeDimension, value: string) => {
    const next = { ...locks, [d]: value }
    setLocks(next)
    reroll.mutate(next)
  }
  return (
    <div className="rounded-[14px] border bg-card p-4 shadow-xs">
      <h3 className="flex items-center gap-2 text-base font-bold"><Sparkles className="size-4 text-primary" aria-hidden />{t('formula.title')}</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">{t('formula.desc')}</p>
      {!recipe || recipe.parts.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t('formula.none')}</p> : (
        <>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-3">
            {RECIPE_DIMENSIONS.map((d) => {
              const p = val(recipe, d)
              return p ? <Pill key={d} label={t(`formula.${d}`)} value={p.key} options={recipe.options[d]} locked={!!locks[d]} onPick={(v) => pick(d, v)} nameOf={nameOf(d)} /> : null
            })}
          </div>
          <p className="mt-4 text-sm"><span className="font-semibold">{t('formula.why')}:</span>{' '}
            {recipe.parts.map((p, i) => (
              <span key={p.dimension}>{i > 0 && ' · '}{t(`formula.short.${p.dimension}`)}{' '}
                <b className={p.upliftPct >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-orange-500'}>{p.upliftPct >= 0 ? '+' : ''}{p.upliftPct.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 0 })}%</b></span>
            ))}{' '}<span className="text-muted-foreground">{t('formula.vsAvg')}</span></p>
          {audit.recipeWhy && <p className="mt-1 text-sm text-muted-foreground">{audit.recipeWhy}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={reroll.isPending} onClick={() => reroll.mutate(locks)}><Shuffle className="size-4" aria-hidden />{t('formula.shuffle')}</Button>
            <Button disabled={ideas.isPending} onClick={() => ideas.mutate(recipe)}>{t('formula.ideas')}</Button>
            <Link to="/content/y-tuong" className="text-sm text-primary hover:underline">{t('formula.openIdeas')}</Link>
          </div>
        </>
      )}
    </div>
  )
}
