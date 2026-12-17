import { SePaySection } from './sepay-section'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Page, PageTitle } from '@/components/page-header'
import { LanguageSwitcher } from '@/components/language-switcher'
import { shellI18n } from '@/i18n/shell'
import { api } from '@/lib/api'
import type { HealthResponse } from '@/lib/api'
import { cn } from '@/lib/utils'
import { ComposioCard } from './composio-card'
import { SubscriptionsSection } from './subscriptions-section'
import { PasscodesSection } from './passcodes-section'
import { AppNameBlock } from './app-name-block'
import { DEFAULT_APP_NAME } from '@aios/shared'
import { useRole } from '@/lib/auth'

const GROUPS = [
  { titleKey: 'settings.group.you', items: [{ id: 'general', labelKey: 'settings.tab.general' }] },
  {
    titleKey: 'settings.group.workspace',
    items: [
      { id: 'engine', labelKey: 'settings.tab.engine' },
      { id: 'integrations', labelKey: 'settings.tab.integrations' },
      { id: 'sepay', labelKey: 'settings.tab.sepay' },
    ],
  },
  {
    titleKey: 'settings.group.accountData',
    items: [
      { id: 'subscriptions', labelKey: 'settings.tab.subscriptions' },
      { id: 'passcodes', labelKey: 'settings.tab.passcodes' },
      { id: 'data', labelKey: 'settings.tab.data' },
    ],
  },
] as const
const IDS: string[] = GROUPS.flatMap((g) => g.items.map((i) => i.id))
const LEGACY: Record<string, string> = { system: 'engine' }

const CARD = 'rounded-[14px] border bg-card shadow-xs'

function Block({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className={cn(CARD, 'space-y-3 p-5')}>
      <div>
        <p className="font-semibold">{title}</p>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </div>
  )
}

export function SettingsPage() {
  const t = shellI18n.useT()
  const isAdmin = useRole() === 'admin'
  const [params, setParams] = useSearchParams()
  const raw = LEGACY[params.get('tab') ?? ''] ?? params.get('tab') ?? ''
  const tab = IDS.includes(raw) ? raw : 'general'
  const pick = (id: string) => setParams(id === 'general' ? {} : { tab: id })

  const [url, setUrl] = useState('http://127.0.0.1:8800')
  const [checking, setChecking] = useState(false)

  async function check() {
    setChecking(true)
    try {
      const h = await api<HealthResponse>('/health')
      if (h.genbot.reachable) toast.success(t('settings.engine.ok', { url: h.genbot.baseUrl }))
      else toast.error(h.genbot.error ?? t('settings.engine.unreachable'))
    } catch (e) {
      toast.error(e instanceof Error ? t('settings.engine.serverDownMsg', { msg: e.message }) : t('settings.engine.serverDown'))
    } finally {
      setChecking(false)
    }
  }

  return (
    <Page>
      <PageTitle title={t('settings.title')} description={t('settings.description')} />
      <div className="flex flex-wrap items-start gap-[22px]">
        <nav aria-label={t('settings.navAria')} className={cn(CARD, 'w-full shrink-0 space-y-4 p-3 md:w-[220px]')}>
          {GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !['passcodes', 'sepay'].includes(i.id) || isAdmin) })).map((g) => (
            <div key={g.titleKey} className="space-y-0.5">
              <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{t(g.titleKey)}</p>
              {g.items.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => pick(it.id)}
                  aria-current={tab === it.id ? 'page' : undefined}
                  className={cn('block w-full rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors', tab === it.id ? 'bg-tint font-semibold text-tint-foreground' : 'font-medium text-muted-foreground hover:bg-muted hover:text-foreground')}
                >
                  {t(it.labelKey)}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="min-w-0 flex-[1_1_480px] space-y-4">
          {tab === 'general' && (
            <>
              <div>
                <h2 className="text-lg font-semibold">{t('settings.tab.general')}</h2>
                <p className="text-sm text-muted-foreground">{t('settings.general.sub')}</p>
              </div>
              <Block title={t('settings.general.appNameTitle')} description={t('settings.general.appNameDesc', { default: DEFAULT_APP_NAME })}>
                <AppNameBlock isAdmin={isAdmin} />
              </Block>
              <Block title={t('settings.general.languageTitle')} description={t('settings.general.languageDesc')}>
                <LanguageSwitcher className="w-fit" />
              </Block>
              <Block title={t('settings.general.brandTitle')} description={t('settings.general.brandDesc')}>
                <Button variant="outline" asChild><Link to="/brands">{t('settings.general.brandBtn')}</Link></Button>
              </Block>
            </>
          )}

          {tab === 'engine' && (
            <>
              <div>
                <h2 className="text-lg font-semibold">{t('settings.tab.engine')}</h2>
                <p className="text-sm text-muted-foreground">{t('settings.engine.sub')}</p>
              </div>
              <Block title={t('settings.engine.connTitle')} description={t('settings.engine.connDesc')}>
                <Label htmlFor="genbot-url">{t('settings.engine.address')}</Label>
                <div className="flex gap-2">
                  <Input id="genbot-url" value={url} onChange={(e) => setUrl(e.target.value)} />
                  <Button onClick={check} disabled={checking}>{checking ? t('settings.engine.checking') : t('settings.engine.check')}</Button>
                </div>
              </Block>
            </>
          )}

          {tab === 'integrations' && (
            <>
              <div>
                <h2 className="text-lg font-semibold">{t('settings.tab.integrations')}</h2>
                <p className="text-sm text-muted-foreground">{t('settings.int.sub')}</p>
              </div>
              <Block title={t('settings.int.toolsTitle')} description={t('settings.int.toolsDesc')}>
                <Button variant="outline" asChild><Link to="/connections">{t('settings.int.toolsBtn')}</Link></Button>
              </Block>
              <ComposioCard />
              <Block title="Zalo" description={t('settings.int.zaloDesc')}>
                <div className="flex items-center gap-3">
                  <Switch id="zalo-consent" disabled />
                  <Label htmlFor="zalo-consent">{t('settings.int.zaloTerms')}</Label>
                </div>
              </Block>
            </>
          )}

          {tab === 'sepay' && isAdmin && <SePaySection />}
          {tab === 'subscriptions' && <SubscriptionsSection />}
          {tab === 'passcodes' && isAdmin && <PasscodesSection />}

          {tab === 'data' && (
            <>
              <div><h2 className="text-lg font-semibold">{t('settings.tab.data')}</h2></div>
              <Block title={t('settings.tab.data')} description={t('settings.data.desc')} />
            </>
          )}
        </div>
      </div>
    </Page>
  )
}
