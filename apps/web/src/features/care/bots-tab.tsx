import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ExternalLink } from 'lucide-react'
import type { CareAssignment, ZaloAccount } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useGenbotBots } from '@/features/genbot/bots-api'
import { BotSelect, ModeSelect } from './bot-select'
import { GroupAssign } from './group-assign'
import { MODE_LABEL, useAccounts, useAssignment, useCareMutations, useOverrideThreads } from './care-api'

/** Nút dẫn tới bot trong GenBot (khung nhúng đọc ?bot=). Chỉ hiện khi biết id GenBot của bot đang dùng. */
function OpenInGenbot({ rowId }: { rowId: string | null }) {
  const bots = useGenbotBots()
  const g = rowId ? bots.data?.find((b) => b.linkedId === rowId) : null
  if (!g) return null
  return (
    <Button variant="link" size="sm" className="h-auto p-0" asChild>
      <Link to={`/genbot?bot=${encodeURIComponent(g.id)}`}><ExternalLink /> Mở trong GenBot</Link>
    </Button>
  )
}

function AccountCard({ account }: { account: ZaloAccount }) {
  const q = useAssignment(account.id)
  const { saveAssignment } = useCareMutations()
  const [v, setV] = useState<CareAssignment | null>(null)
  const [cap, setCap] = useState('20')
  useEffect(() => {
    if (q.data) { setV(q.data); setCap(String(q.data.group.dailyCap)) }
  }, [q.data])

  const save = () => {
    if (!v) return
    const n = Math.round(Number(cap))
    if (!Number.isFinite(n) || n < 1 || n > 500) { toast.error('Trần câu mỗi ngày phải từ 1 đến 500.'); return }
    saveAssignment.mutate(
      { accountId: account.id, value: { ...v, group: { ...v.group, dailyCap: n } } },
      { onSuccess: () => toast.success('Đã lưu thiết lập bot.'), onError: (e) => toast.error(e.message) },
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{account.label}</CardTitle>
        <CardDescription>Chat cá nhân: áp cho mọi khách của nick, trừ khách có bot riêng. Nhóm: giao từng nhóm ở bảng bên dưới.</CardDescription>
      </CardHeader>
      <CardContent>
        {!v ? (
          <p className="py-4 text-sm text-muted-foreground">{q.isError ? 'Không tải được thiết lập.' : 'Đang tải…'}</p>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            <section className="space-y-3">
              <h3 className="text-sm font-medium">Chat cá nhân</h3>
              <div className="space-y-1.5">
                <Label htmlFor={`dm-bot-${account.id}`}>Bot GenBot</Label>
                <BotSelect id={`dm-bot-${account.id}`} value={v.dm.botId} onChange={(botId) => setV({ ...v, dm: { ...v.dm, botId } })} noneLabel="Bot CSKH mặc định" />
                <OpenInGenbot rowId={v.dm.botId} />
              </div>
              <div className="space-y-1.5">
                <Label>Bot tự trả lời</Label>
                <ModeSelect value={v.dm.mode} onChange={(m) => m && setV({ ...v, dm: { ...v.dm, mode: m } })} />
              </div>
            </section>
            <section className="space-y-3">
              <h3 className="text-sm font-medium">Chat nhóm</h3>
              <div className="space-y-1.5">
                <Label htmlFor={`gr-bot-${account.id}`}>Bot cho nhóm chưa giao</Label>
                <BotSelect id={`gr-bot-${account.id}`} value={v.group.botId} onChange={(botId) => setV({ ...v, group: { ...v.group, botId } })} noneLabel="Không bot (chỉ nhóm đã giao)" />
                <OpenInGenbot rowId={v.group.botId} />
              </div>
              <div className="space-y-1.5">
                <Label>Bot tự trả lời</Label>
                <ModeSelect value={v.group.mode} onChange={(m) => m && setV({ ...v, group: { ...v.group, mode: m } })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`gr-cap-${account.id}`}>Tối đa số câu bot trả lời mỗi nhóm mỗi ngày</Label>
                <Input id={`gr-cap-${account.id}`} type="number" min={1} max={500} value={cap} onChange={(e) => setCap(e.target.value)} className="w-28" />
              </div>
              <p className="text-xs text-muted-foreground">Chỉ trả lời khi có người @nhắc nick hoặc trả lời tin của nick. Bật = bot tự trả lời lên Zalo (trong giới hạn tin/ngày, giờ nghỉ); Tắt = bot không trả lời. Mặc định là Bật.</p>
            </section>
          </div>
        )}
      </CardContent>
      <CardFooter>
        <Button disabled={!v || saveAssignment.isPending} onClick={save}>{saveAssignment.isPending ? 'Đang lưu…' : 'Lưu'}</Button>
      </CardFooter>
    </Card>
  )
}

function OverrideTable() {
  const q = useOverrideThreads()
  const { patchThread } = useCareMutations()
  const list = (q.data?.threads ?? []).filter((t) => t.kind === 'dm')
  return (
    <Card>
      <CardHeader>
        <CardTitle>Khách dùng bot riêng</CardTitle>
        <CardDescription>Chat cá nhân bạn đã chọn bot hoặc chế độ riêng, không theo thiết lập nick. Nhóm xem ở bảng Phân nhóm cho bot.</CardDescription>
      </CardHeader>
      <CardContent>
        {q.isLoading ? <p className="text-sm text-muted-foreground">Đang tải…</p> : list.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có hội thoại nào dùng bot riêng.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Tên</TableHead><TableHead>Loại</TableHead><TableHead>Bot</TableHead><TableHead>Chế độ</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {list.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">{t.name}</TableCell>
                  <TableCell><Badge variant="outline">{t.kind === 'group' ? 'Nhóm' : 'Cá nhân'}</Badge></TableCell>
                  <TableCell><span className="mr-2">{t.effective.botName ?? 'Bot CSKH mặc định'}</span><OpenInGenbot rowId={t.effective.botId} /></TableCell>
                  <TableCell>{MODE_LABEL[t.aiMode]}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm" variant="outline" disabled={patchThread.isPending}
                      onClick={() => patchThread.mutate({ id: t.id, patch: { botId: null, aiMode: null } }, { onSuccess: () => toast.success('Đã chuyển về theo nick.'), onError: (e) => toast.error(e.message) })}
                    >
                      Theo nick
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
  const accounts = useAccounts()
  const list = accounts.data?.accounts ?? []
  return (
    <div className="space-y-4">
      {list.length === 0 ? <p className="text-sm text-muted-foreground">{accounts.isLoading ? 'Đang tải…' : 'Chưa có nick Zalo. Thêm nick ở tab Nick Zalo.'}</p> : null}
      {list.map((a) => <AccountCard key={a.id} account={a} />)}
      {list.map((a) => <GroupAssign key={`g-${a.id}`} account={a} />)}
      <OverrideTable />
    </div>
  )
}
