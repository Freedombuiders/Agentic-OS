import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { CornerDownLeft, Search } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { NAV, EXTRA_PAGES } from '@/app/nav'
import { useRole } from '@/lib/auth'
import { SKILLS } from '@/features/skills/catalog'
import { shellI18n } from '@/i18n/shell'
import { useLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

const EVENT = 'aios:command-palette'

/** Mở ô tìm ⌘K từ bất kỳ đâu. */
export function openCommandPalette() {
  window.dispatchEvent(new Event(EVENT))
}

interface Entry {
  id: string
  label: string
  hint: string
  searchText: string
  to: string
  kind: 'Page' | 'Skill'
}

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [idx, setIdx] = useState(0)
  const navigate = useNavigate()
  const locale = useLocale()
  const role = useRole()
  const t = shellI18n.useT()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener(EVENT, onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(EVENT, onOpen)
    }
  }, [])

  const all = useMemo<Entry[]>(() => {
    const pages: Entry[] = NAV.flatMap((g) => {
      const gLabel = shellI18n.t(g.labelKey, undefined, locale)
      return g.items.filter((it) => !it.adminOnly || role === 'admin').flatMap((it) => {
        const title = shellI18n.t(it.titleKey, undefined, locale)
        return [
          {
            id: it.to,
            label: title,
            hint: gLabel,
            searchText: `${title} ${it.title} ${gLabel} ${g.label}`,
            to: it.to,
            kind: 'Page' as const,
          },
          ...(it.children ?? [])
            .filter((c) => c.to !== it.to)
            .map((c) => {
              const subTitle = shellI18n.t(c.titleKey, undefined, locale)
              return {
                id: c.to,
                label: `${title} › ${subTitle}`,
                hint: gLabel,
                searchText: `${title} ${subTitle} ${it.title} ${c.title} ${gLabel} ${g.label}`,
                to: c.to,
                kind: 'Page' as const,
              }
            }),
        ]
      })
    })
    const extra: Entry[] = EXTRA_PAGES.map((p) => {
      const title = shellI18n.t(p.titleKey, undefined, locale)
      const parent = p.parentKey ? shellI18n.t(p.parentKey, undefined, locale) : (p.parent ?? '')
      return {
        id: p.to,
        label: title,
        hint: parent,
        searchText: `${title} ${p.title} ${parent} ${p.parent ?? ''}`,
        to: p.to,
        kind: 'Page',
      }
    })
    const skills: Entry[] = SKILLS.map((s) => {
      const name = locale === 'vi' && s.nameVi ? s.nameVi : s.name
      const summary = locale === 'vi' && s.summaryVi ? s.summaryVi : s.summary
      return {
        id: `skill:${s.id}`,
        label: name,
        hint: summary,
        searchText: `${name} ${s.name} ${summary} ${s.summary}`,
        to: s.to ?? `/skills/${s.id}`,
        kind: 'Skill',
      }
    })
    return [...pages, ...extra, ...skills]
  }, [locale, role])

  const list = useMemo(() => {
    const query = q.trim().toLowerCase()
    const r = query ? all.filter((e) => e.searchText.toLowerCase().includes(query)) : all
    return r.slice(0, 40)
  }, [all, q])

  const go = (e?: Entry) => {
    if (!e) return
    setOpen(false)
    setQ('')
    navigate(e.to)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setQ('') }}>
      <DialogContent showCloseButton={false} className="top-[18%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">{t('cmd.title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('cmd.description')}</DialogDescription>
        <div className="flex items-center gap-2 border-b px-4">
          <Search className="size-4 text-muted-foreground" />
          <input
            autoFocus
            value={q}
            onChange={(e) => { setQ(e.target.value); setIdx(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(list.length - 1, i + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)) }
              if (e.key === 'Enter') { e.preventDefault(); go(list[idx]) }
            }}
            placeholder={t('cmd.placeholder')}
            aria-label={t('cmd.placeholder')}
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border px-1.5 text-[10.5px] text-muted-foreground">esc</kbd>
        </div>
        <div className="max-h-[380px] overflow-y-auto p-1.5">
          {list.length === 0 && <p className="px-3 py-8 text-center text-sm text-muted-foreground">{t('cmd.noMatch', { q })}</p>}
          {list.map((e, i) => (
            <button
              key={e.id}
              type="button"
              onMouseEnter={() => setIdx(i)}
              onClick={() => go(e)}
              className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm', i === idx && 'bg-accent text-accent-foreground')}
            >
              <span className={cn('rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold', e.kind === 'Skill' ? 'bg-tint text-tint-foreground' : 'bg-muted text-muted-foreground')}>
                {e.kind === 'Skill' ? t('cmd.kindSkill') : t('cmd.kindPage')}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{e.label}</span>
              <span className="hidden max-w-[45%] truncate text-xs text-muted-foreground sm:inline">{e.hint}</span>
              {i === idx && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
