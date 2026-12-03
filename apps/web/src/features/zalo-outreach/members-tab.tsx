import { useEffect, useState } from 'react'
import { Download, Loader2, MessageSquare, Search, UserPlus, UserRoundPlus } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgCampaignKind } from '@aios/shared'
import { ZaloAvatar } from '@/features/care/zalo-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { membersCsvUrl, useGroups, useMembers, useToCrm } from './outreach-api'
import { ScansPanel } from './scans-panel'
import { EmptyState, errText, NotConnected, Pager } from './shared-ui'

const PAGE_SIZE = 50
export interface CampaignPrefill { kind: ZgCampaignKind; uids: string[]; fromScanGroupIds: string[]; onlyNonFriends: boolean }
type Tri = 'all' | 'yes' | 'no'

export function MembersTab({ accountId, connected, onCampaign }: { accountId: string; connected: boolean; onCampaign: (p: CampaignPrefill) => void }) {
  const groups = useGroups(accountId)
  const toCrm = useToCrm()
  const [groupId, setGroupId] = useState('all')
  const [q, setQ] = useState('')
  const [friend, setFriend] = useState<Tri>('all')
  const [admin, setAdmin] = useState<Tri>('all')
  const [page, setPage] = useState(1)
  const [sel, setSel] = useState<Set<string>>(new Set())

  const filter = { accountId, groupId: groupId === 'all' ? undefined : groupId, q: q.trim() || undefined, friend, admin }
  const members = useMembers({ ...filter, page, pageSize: PAGE_SIZE })
  useEffect(() => { setPage(1); setSel(new Set()) }, [accountId, groupId, q, friend, admin])

  if (!connected) return <NotConnected />
  const rows = members.data?.members ?? []
  const total = members.data?.total ?? 0
  const pageAll = rows.length > 0 && rows.every((m) => sel.has(m.uid))
  const toggle = (uid: string) => setSel((s) => { const n = new Set(s); if (n.has(uid)) n.delete(uid); else n.add(uid); return n })
  const picked = [...sel]

  function launch(kind: ZgCampaignKind) {
    if (picked.length) onCampaign({ kind, uids: picked, fromScanGroupIds: [], onlyNonFriends: kind === 'friend_request' })
    else if (groupId !== 'all') onCampaign({ kind, uids: [], fromScanGroupIds: [groupId], onlyNonFriends: kind === 'friend_request' || friend === 'no' })
  }
  const canLaunch = picked.length > 0 || groupId !== 'all'

  return (
    <div className="space-y-4">
      <ScansPanel accountId={accountId} />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={groupId} onValueChange={setGroupId}>
          <SelectTrigger className="h-9 w-56"><SelectValue placeholder="Tất cả nhóm" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả nhóm đã quét</SelectItem>
            {(groups.data?.groups ?? []).filter((g) => g.scannedMembers > 0).map((g) => <SelectItem key={g.groupId} value={g.groupId}>{g.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative w-56">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên" className="h-9 pl-8" />
        </div>
        <Select value={friend} onValueChange={(v) => setFriend(v as Tri)}>
          <SelectTrigger className="h-9 w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Bạn bè: tất cả</SelectItem>
            <SelectItem value="yes">Đã là bạn</SelectItem>
            <SelectItem value="no">Chưa là bạn</SelectItem>
          </SelectContent>
        </Select>
        <Select value={admin} onValueChange={(v) => setAdmin(v as Tri)}>
          <SelectTrigger className="h-9 w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Quản trị: tất cả</SelectItem>
            <SelectItem value="yes">Là quản trị</SelectItem>
            <SelectItem value="no">Không quản trị</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">{picked.length ? `Đã chọn ${picked.length} người` : 'Chưa chọn ai'}</span>
        <Button
          size="sm"
          disabled={!picked.length || toCrm.isPending}
          onClick={() => toCrm.mutate({ accountId, uids: picked, tags: [] }, { onSuccess: (r) => { toast.success(`Đã thêm ${r.created} người vào CRM, ${r.skipped} người đã có`); setSel(new Set()) }, onError: (e) => toast.error(errText(e)) })}
        >
          {toCrm.isPending ? <Loader2 className="animate-spin" /> : <UserPlus />}Thêm vào CRM
        </Button>
        <Button size="sm" variant="outline" asChild>
          <a href={membersCsvUrl(filter)} download><Download />Tải CSV</a>
        </Button>
        <Button size="sm" variant="outline" disabled={!canLaunch} onClick={() => launch('friend_request')}><UserRoundPlus />Kết bạn hàng loạt</Button>
        <Button size="sm" variant="outline" disabled={!canLaunch} onClick={() => launch('message')}><MessageSquare />Nhắn 1-1 hàng loạt</Button>
        {!canLaunch ? <span className="text-xs text-muted-foreground">Chọn người, hoặc chọn một nhóm để gửi cho cả nhóm</span> : null}
      </div>

      {members.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
      ) : !rows.length ? (
        <EmptyState icon={<Search className="size-8" />} title="Chưa có thành viên nào" hint="Vào tab Nhóm, chọn nhóm rồi bấm Quét thành viên. Kết quả sẽ hiện ở đây." />
      ) : (
        <>
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10"><Checkbox checked={pageAll} onCheckedChange={(v) => setSel((s) => { const n = new Set(s); for (const m of rows) { if (v) n.add(m.uid); else n.delete(m.uid) } return n })} aria-label="Chọn cả trang" /></TableHead>
                  <TableHead>Thành viên</TableHead>
                  <TableHead>Nhóm</TableHead>
                  <TableHead>Trạng thái</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <TableRow key={m.uid} data-state={sel.has(m.uid) ? 'selected' : undefined}>
                    <TableCell><Checkbox checked={sel.has(m.uid)} onCheckedChange={() => toggle(m.uid)} aria-label={`Chọn ${m.name}`} /></TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <ZaloAvatar src={m.avatar} name={m.name} size={32} />
                        <div className="min-w-0">
                          <p className="max-w-64 truncate text-sm font-medium">{m.name}</p>
                          {m.zaloName && m.zaloName !== m.name ? <p className="max-w-64 truncate text-xs text-muted-foreground">{m.zaloName}</p> : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-64 text-xs text-muted-foreground">
                      <span className="line-clamp-2">{m.groups.map((g) => g.name).join(', ')}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {m.isFriend ? <Badge variant="secondary">Là bạn</Badge> : <Badge variant="outline">Chưa là bạn</Badge>}
                        {m.isAdmin ? <Badge variant="secondary">Quản trị</Badge> : null}
                        {m.inCrm ? <Badge variant="outline">Đã có trong CRM</Badge> : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
        </>
      )}
    </div>
  )
}
