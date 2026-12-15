import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ExternalLink } from 'lucide-react'
import type { CareAssignment, ZaloAccount } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useGenbotBots } from '@/features/genbot/bots-api'
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { BotSelect, ModeSelect } from './bot-select'
import { GroupAssign } from './group-assign'
import { AgentFields, CareAgentsCard, EngineToggle, FieldRow, PosField, useRouteDraft } from './agents-panel'
import { modeLabel, useAccounts, useAssignment, useCareAgentMutations, useCareMutations, useOverrideThreads } from './care-api'

/** Nút dẫn tới bot trong GenBot (khung nhúng đọc ?bot=). Chỉ hiện khi biết id GenBot của bot đang dùng. */
function OpenInGenbot({ rowId }: { rowId: string | null }) {
  const t = careI18n.useT()
  const bots = useGenbotBots()
  const g = rowId ? bots.data?.find((b) => b.linkedId === rowId) : null
  if (!g) return null
  return (
    <Button variant="link" size="sm" className="h-auto p-0" asChild>
      <Link to={`/genbot?bot=${encodeURIComponent(g.id)}`}><ExternalLink /> {t('bots.openInGenbot')}</Link>
    </Button>
  )
}

function AccountCard({ account }: { account: ZaloAccount }) {
  const t = careI18n.useT()
  const q = useAssignment(account.id)
  const { saveAssignment } = useCareMutations()
  const { saveRoute } = useCareAgentMutations()
  const route = useRouteDraft(account.id)
  const [v, setV] = useState<CareAssignment | null>(null)
  const [cap, setCap] = useState('20')
  useEffect(() => {
    if (q.data) { setV(q.data); setCap(String(q.data.group.dailyCap)) }
  }, [q.data])

  // Một nút lưu cho cả thẻ: phân công bot (chế độ, nhóm) và định tuyến chat 1-1.
  const save = async () => {
    if (!v) return
    const n = Math.round(Number(cap))
    if (!Number.isFinite(n) || n < 1 || n > 500) { toast.error(t('bots.capRangeError')); return }
    try {
      await saveAssignment.mutateAsync({ accountId: account.id, value: { ...v, group: { ...v.group, dailyCap: n } } })
      const r = route.build()
      if (r) await saveRoute.mutateAsync({ accountId: account.id, route: r })
      toast.success(t('bots.saved'))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }
  const saving = saveAssignment.isPending || saveRoute.isPending
  const sdk = route.v?.engine === 'sdk'

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {account.label}
          {account.channel === 'pancake' ? <Badge variant="outline" className="font-normal">Facebook</Badge> : <Badge variant="outline" className="font-normal">Zalo</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {!v ? (
          <p className="py-4 text-sm text-muted-foreground">{q.isError ? t('bots.loadError') : t('common.loading')}</p>
        ) : (
          <>
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">{t('bots.directChats')}</h3>
              <EngineToggle d={route} />
              {sdk ? <AgentFields d={route} accountId={account.id} /> : (
                <FieldRow label={t('bots.genbotBot')} htmlFor={`dm-bot-${account.id}`}>
                  <BotSelect id={`dm-bot-${account.id}`} value={v.dm.botId} onChange={(botId) => setV({ ...v, dm: { ...v.dm, botId } })} noneLabel={t('bots.defaultSupportBot')} />
                  <OpenInGenbot rowId={v.dm.botId} />
                </FieldRow>
              )}
              <FieldRow label={t('bots.autoReply')}>
                <ModeSelect value={v.dm.mode} onChange={(m) => m && setV({ ...v, dm: { ...v.dm, mode: m } })} />
              </FieldRow>
              <PosField d={route} />
            </section>
            <section className="space-y-3 border-t pt-5">
              <h3 className="text-sm font-semibold">{t('bots.groupChats')}</h3>
              <FieldRow label={t('bots.unassignedGroupsBot')} htmlFor={`gr-bot-${account.id}`}>
                <BotSelect id={`gr-bot-${account.id}`} value={v.group.botId} onChange={(botId) => setV({ ...v, group: { ...v.group, botId } })} noneLabel={t('bots.noBotAssignedOnly')} />
                <OpenInGenbot rowId={v.group.botId} />
              </FieldRow>
              <FieldRow label={t('bots.autoReply')}>
                <ModeSelect value={v.group.mode} onChange={(m) => m && setV({ ...v, group: { ...v.group, mode: m } })} />
              </FieldRow>
              <FieldRow label={t('bots.maxGroupReplies')} htmlFor={`gr-cap-${account.id}`} hint={t('bots.groupHint')}>
                <Input id={`gr-cap-${account.id}`} type="number" min={1} max={500} value={cap} onChange={(e) => setCap(e.target.value)} className="w-28" />
              </FieldRow>
            </section>
          </>
        )}
      </CardContent>
      <CardFooter className="border-t">
        <Button disabled={!v || saving || route.noAgent} onClick={() => void save()}>{saving ? t('common.saving') : t('common.save')}</Button>
      </CardFooter>
    </Card>
  )
}

function OverrideTable() {
  const locale = useLocale()
  const tr = careI18n.useT()
  const q = useOverrideThreads()
  const { patchThread } = useCareMutations()
  const list = (q.data?.threads ?? []).filter((t) => t.kind === 'dm')
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr('bots.overrideTitle')}</CardTitle>
        <CardDescription>{tr('bots.overrideDesc')}</CardDescription>
      </CardHeader>
      <CardContent>
        {q.isLoading ? <p className="text-sm text-muted-foreground">{tr('common.loading')}</p> : list.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tr('bots.overrideEmpty')}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>{tr('bots.colName')}</TableHead><TableHead>{tr('bots.colType')}</TableHead><TableHead>{tr('bots.colBot')}</TableHead><TableHead>{tr('bots.colMode')}</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {list.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">{t.name}</TableCell>
                  <TableCell><Badge variant="outline">{t.kind === 'group' ? tr('common.group') : tr('common.direct')}</Badge></TableCell>
                  <TableCell><span className="mr-2">{t.effective.botName ?? tr('bots.defaultSupportBot')}</span><OpenInGenbot rowId={t.effective.botId} /></TableCell>
                  <TableCell>{modeLabel(t.aiMode, locale)}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm" variant="outline" disabled={patchThread.isPending}
                      onClick={() => patchThread.mutate({ id: t.id, patch: { botId: null, aiMode: null } }, { onSuccess: () => toast.success(tr('bots.resetToast')), onError: (e) => toast.error(e.message) })}
                    >
                      {tr('bots.followAccount')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

export function BotsTab() {
  const t = careI18n.useT()
  const accounts = useAccounts()
  const list = accounts.data?.accounts ?? []
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <CareAgentsCard />
      {list.length === 0 ? <p className="text-sm text-muted-foreground">{accounts.isLoading ? t('common.loading') : t('bots.noAccounts')}</p> : null}
      {list.map((a) => <AccountCard key={a.id} account={a} />)}
      {list.map((a) => <GroupAssign key={`g-${a.id}`} account={a} />)}
      <OverrideTable />
    </div>
  )
}
