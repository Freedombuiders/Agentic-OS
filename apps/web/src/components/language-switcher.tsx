import { setLocale, useLocale, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'

function FlagIcon({ code }: { code: Locale }) {
  if (code === 'vi') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 16"
        className="h-[13px] w-[19px] shrink-0 rounded-[2.5px] ring-1 ring-black/10 dark:ring-white/15"
      >
        <rect width="24" height="16" fill="#DA251D" />
        <polygon
          fill="#FFCD00"
          points="12,3.1 13.18,6.73 17,6.73 13.91,8.97 15.09,12.6 12,10.36 8.91,12.6 10.09,8.97 7,6.73 10.82,6.73"
        />
      </svg>
    )
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 16"
      className="h-[13px] w-[19px] shrink-0 rounded-[2.5px] ring-1 ring-black/10 dark:ring-white/15"
    >
      <rect width="24" height="16" fill="#FFFFFF" />
      <g fill="#B22234">
        <rect y="0" width="24" height="1.23" />
        <rect y="2.46" width="24" height="1.23" />
        <rect y="4.92" width="24" height="1.23" />
        <rect y="7.38" width="24" height="1.23" />
        <rect y="9.85" width="24" height="1.23" />
        <rect y="12.31" width="24" height="1.23" />
        <rect y="14.77" width="24" height="1.23" />
      </g>
      <rect width="10.5" height="8.61" fill="#3C3B6E" />
      <g fill="#FFFFFF">
        <circle cx="2" cy="1.8" r="0.55" />
        <circle cx="4.2" cy="1.8" r="0.55" />
        <circle cx="6.4" cy="1.8" r="0.55" />
        <circle cx="8.6" cy="1.8" r="0.55" />
        <circle cx="3.1" cy="3.5" r="0.55" />
        <circle cx="5.3" cy="3.5" r="0.55" />
        <circle cx="7.5" cy="3.5" r="0.55" />
        <circle cx="2" cy="5.2" r="0.55" />
        <circle cx="4.2" cy="5.2" r="0.55" />
        <circle cx="6.4" cy="5.2" r="0.55" />
        <circle cx="8.6" cy="5.2" r="0.55" />
        <circle cx="3.1" cy="6.9" r="0.55" />
        <circle cx="5.3" cy="6.9" r="0.55" />
        <circle cx="7.5" cy="6.9" r="0.55" />
      </g>
    </svg>
  )
}

const OPTIONS: readonly [Locale, string, string][] = [
  ['en', 'EN', 'English'],
  ['vi', 'VI', 'Tiếng Việt'],
]

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale()
  return (
    <div
      role="group"
      aria-label={locale === 'vi' ? 'Ngôn ngữ' : 'Language'}
      className={cn('flex gap-0.5 rounded-[9px] border bg-muted p-[2px]', className)}
    >
      {OPTIONS.map(([code, short, full]) => (
        <button
          key={code}
          type="button"
          title={full}
          aria-label={full}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
          className={cn(
            'inline-flex h-[26px] items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium transition-colors',
            locale === code ? 'bg-card text-foreground shadow-xs dark:bg-[#2C2839]' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <FlagIcon code={code} />
          <span>{short}</span>
        </button>
      ))}
    </div>
  )
}
