import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { MktComment, MktCommentRules, MktCommentSettings, MktCommentTemplate, MktCommentTestResult } from '@aios/shared'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { BotSelect } from '@/features/care/bot-select'
import { ConnectionGate, ErrorCard, PageSkeleton } from './mkt-common'
import { fmtDateTime } from './marketing-api'
import { commentsApi, useCommentAction, useCommentItems, useCommentSettings, type CommentGroup } from './comments-api'

const STATUS_LABEL: Record<string, string> = {
  new: 'Chờ xử lý', draft: 'Nháp', needs_review: 'Cần xem', skipped: 'Bỏ qua', sending: 'Đang gửi', sent: 'Đã gửi', failed: 'Gửi lỗi', discarded: 'Đã bỏ',
}
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)

function CommentRow({ c, children }: { c: MktComment; children?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-2 py-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{c.authorName || 'Khách'}</span>
          <span>{c.channelName}</span>
          <span>{fmtDateTime(c.createdAt)}</span>
          <Badge variant="outline">{STATUS_LABEL[c.status] ?? c.status}</Badge>
          {c.ruleLabel && <Badge variant="secondary">{c.ruleLabel}</Badge>}
        </div>
        <p className="whitespace-pre-wrap text-sm">{c.text}</p>
        {c.reason && <p className="text-xs text-muted-foreground">{c.reason}</p>}
        {c.replyText && c.status !== 'draft' && c.status !== 'failed' && <p className="rounded bg-muted p-2 text-sm">{c.replyText}</p>}
        {c.error && <p className="text-xs text-destructive">{c.error}</p>}
        {children}
      </CardContent>
    </Card>
  )
}

function DraftItem({ c }: { c: MktComment }) {
  const act = useCommentAction()
  const [text, setText] = useState(c.replyText ?? '')
  const run = (f: () => Promise<unknown>, ok: string) =>
    act.mutate(f, { onSuccess: () => toast.success(ok), onError: (e: Error) => toast.error(e.message) })
  return (
    <CommentRow c={c}>
      <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Nội dung trả lời" />
      <div className="flex gap-2">
        <Button size="sm" disabled={act.isPending || !text.trim()} onClick={() => run(() => commentsApi.approve(c.id, text.trim()), 'Đã gửi trả lời')}>
          Duyệt và gửi
        </Button>
        <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => run(() => commentsApi.discard(c.id), 'Đã bỏ nháp')}>Bỏ nháp</Button>
      </div>
    </CommentRow>
  )
}

function ItemList({ group, empty }: { group: CommentGroup; empty: string }) {
  const q = useCommentItems(group)
  const act = useCommentAction()
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  if (!q.data.length) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="space-y-3">
      {q.data.map((c) =>
        group === 'drafts' ? <DraftItem key={c.id} c={c} />
        : group === 'review' ? (
          <CommentRow key={c.id} c={c}>
            <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate(() => commentsApi.discard(c.id))}>Đã xem, bỏ khỏi danh sách</Button>
          </CommentRow>
        ) : <CommentRow key={c.id} c={c} />,
      )}
    </div>
  )
}

type Draft = MktCommentRules & { mode: 'review' | 'auto'; enabled: boolean }
const toDraft = (s: MktCommentSettings): Draft => ({
  spamKeywords: s.spamKeywords, linksAreSpam: s.linksAreSpam, complaintKeywords: s.complaintKeywords, templates: s.templates, minWords: s.minWords,
  questionMark: s.questionMark, botId: s.botId, maxPerHour: s.maxPerHour, maxPerUserPerPost: s.maxPerUserPerPost, mode: s.mode, enabled: s.enabled,
})

function TemplateEditor({ t, onChange, onDelete }: { t: MktCommentTemplate; onChange: (t: MktCommentTemplate) => void; onDelete: () => void }) {
  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <Input value={t.name} onChange={(e) => onChange({ ...t, name: e.target.value })} placeholder="Tên mẫu" aria-label="Tên mẫu" />
        <Switch checked={t.enabled} onCheckedChange={(v) => onChange({ ...t, enabled: v })} aria-label="Bật mẫu" />
        <Button size="icon" variant="ghost" onClick={onDelete} aria-label="Xoá mẫu"><Trash2 className="size-4" /></Button>
      </div>
      <Label className="text-xs">Từ khoá (mỗi dòng một từ)</Label>
      <Textarea rows={2} defaultValue={t.keywords.join('\n')} onChange={(e) => onChange({ ...t, keywords: lines(e.target.value) })} />
      <Select value={t.matchMode} onValueChange={(v) => onChange({ ...t, matchMode: v as 'contains' | 'exact' })}>
        <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="contains">Có chứa từ khoá</SelectItem>
          <SelectItem value="exact">Cả câu đúng bằng từ khoá</SelectItem>
        </SelectContent>
      </Select>
      <Label className="text-xs">Câu trả lời (mỗi dòng một câu, xoay vòng; {'{ten}'} = tên người bình luận)</Label>
      <Textarea rows={3} defaultValue={t.variants.join('\n')} onChange={(e) => onChange({ ...t, variants: lines(e.target.value) })} />
    </div>
  )
}

function TestBox({ channelId, rules }: { channelId: string; rules: MktCommentRules }) {
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [res, setRes] = useState<MktCommentTestResult | null>(null)
  const m = useMutation({
    mutationFn: () => commentsApi.test({ channelId, text, authorName: name, rules }),
    onSuccess: setRes,
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Thử quy tắc</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-muted-foreground">Dùng đúng hàm của bộ chạy thật, theo quy tắc đang sửa. Không gọi bot, không gửi gì lên Facebook.</p>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên người bình luận (không bắt buộc)" />
        <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán một bình luận để thử" />
        <Button size="sm" disabled={m.isPending} onClick={() => m.mutate()}>Thử</Button>
        {res && (
          <div className="rounded-md bg-muted p-3 text-sm">
            <p className="font-medium">{res.head}</p>
            <p>{res.body}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function RulesEditor({ s }: { s: MktCommentSettings }) {
  const qc = useQueryClient()
  const [d, setD] = useState<Draft>(() => toDraft(s))
  const [confirmAuto, setConfirmAuto] = useState(false)
  const save = useMutation({
    mutationFn: (extra: { confirmAuto?: boolean } = {}) => commentsApi.patch(s.channelId, { ...d, ...extra }),
    onSuccess: () => { toast.success('Đã lưu quy tắc'); void qc.invalidateQueries({ queryKey: ['mkt', 'comments'] }) },
    onError: (e: Error) => toast.error(e.message),
  })
  const num = (k: 'minWords' | 'maxPerHour' | 'maxPerUserPerPost') => (
    <Input type="number" min={1} value={d[k]} onChange={(e) => setD({ ...d, [k]: Math.max(1, Number(e.target.value) || 1) })} className="w-28" />
  )
  const tryAuto = () => (d.mode === 'auto' && s.mode !== 'auto' ? setConfirmAuto(true) : save.mutate({}))
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Bật bình luận AI cho Page này</p>
              <p className="text-xs text-muted-foreground">
                {s.enabledSince ? `Chỉ xử lý bình luận từ ${fmtDateTime(s.enabledSince)} trở đi.` : 'Chỉ xử lý bình luận mới sau lúc bật, bình luận cũ không bao giờ được trả lời.'}
              </p>
              {!s.hasInbox && <p className="text-xs text-destructive">Page chưa có hộp thư trên Rocket AI.</p>}
            </div>
            <Switch checked={d.enabled} disabled={!s.hasInbox} onCheckedChange={(v) => setD({ ...d, enabled: v })} aria-label="Bật" />
          </div>
          <div className="space-y-1.5">
            <Label>Chế độ</Label>
            <Select value={d.mode} onValueChange={(v) => setD({ ...d, mode: v as 'review' | 'auto' })}>
              <SelectTrigger className="w-80"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="review">Duyệt: tạo nháp, bạn bấm gửi (khuyến nghị)</SelectItem>
                <SelectItem value="auto">Tự động: gửi thật không cần duyệt</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Thứ tự xử lý</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs text-muted-foreground">Spam, rồi phàn nàn (không tự trả lời), rồi mẫu theo từ khoá, rồi bot, còn lại bỏ qua.</p>
          <div className="space-y-1.5">
            <Label>Từ khoá spam (mỗi dòng một từ)</Label>
            <Textarea rows={3} defaultValue={d.spamKeywords.join('\n')} onChange={(e) => setD({ ...d, spamKeywords: lines(e.target.value) })} />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={d.linksAreSpam} onCheckedChange={(v) => setD({ ...d, linksAreSpam: v })} /> Bình luận có liên kết coi là spam
            </label>
            <p className="text-xs text-muted-foreground">Spam chỉ được ghi vào danh sách Cần xem, app không ẩn bình luận trên Facebook.</p>
          </div>
          <div className="space-y-1.5">
            <Label>Từ khoá phàn nàn (mỗi dòng một từ)</Label>
            <Textarea rows={3} defaultValue={d.complaintKeywords.join('\n')} onChange={(e) => setD({ ...d, complaintKeywords: lines(e.target.value) })} />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Mẫu trả lời theo từ khoá</Label>
              <Button size="sm" variant="outline" onClick={() => setD({ ...d, templates: [...d.templates, { id: crypto.randomUUID().slice(0, 8), name: 'Mẫu mới', keywords: [], matchMode: 'contains', variants: [], enabled: true, uses: 0 }] })}>
                <Plus className="size-4" /> Thêm mẫu
              </Button>
            </div>
            {d.templates.map((t) => (
              <TemplateEditor key={t.id} t={t} onChange={(n) => setD({ ...d, templates: d.templates.map((x) => (x.id === t.id ? n : x)) })}
                onDelete={() => setD({ ...d, templates: d.templates.filter((x) => x.id !== t.id) })} />
            ))}
          </div>
          <div className="space-y-1.5">
            <Label>Bot trả lời các bình luận còn lại</Label>
            <div className="w-80"><BotSelect value={d.botId} onChange={(v) => setD({ ...d, botId: v })} noneLabel="Không dùng bot (chỉ mẫu)" /></div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              Chỉ khi bình luận từ {num('minWords')} chữ
              <label className="flex items-center gap-2"><Switch checked={d.questionMark} onCheckedChange={(v) => setD({ ...d, questionMark: v })} /> hoặc có dấu hỏi</label>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Giới hạn</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3 text-sm">
          Tối đa {num('maxPerHour')} trả lời mỗi giờ; mỗi người {num('maxPerUserPerPost')} lần mỗi bài.
        </CardContent>
      </Card>

      <Button disabled={save.isPending} onClick={tryAuto}>Lưu quy tắc</Button>
      <TestBox channelId={s.channelId} rules={d} />

      <AlertDialog open={confirmAuto} onOpenChange={setConfirmAuto}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bật chế độ Tự động?</AlertDialogTitle>
            <AlertDialogDescription>
              Từ giờ bình luận của Page "{s.channelName}" sẽ được trả lời thật trên Facebook mà không qua bạn duyệt, trong giới hạn đã đặt. Nên chạy chế độ Duyệt một thời gian trước.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Giữ chế độ Duyệt</AlertDialogCancel>
            <AlertDialogAction onClick={() => save.mutate({ confirmAuto: true })}>Bật Tự động</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function RulesTab() {
  const q = useCommentSettings()
  const [sel, setSel] = useState<string>('')
  if (q.isPending) return <PageSkeleton />
  if (q.isError) return <ErrorCard error={q.error} onRetry={() => void q.refetch()} />
  if (!q.data.length) return <p className="py-8 text-center text-sm text-muted-foreground">Chưa có Page Facebook. Đồng bộ kênh ở Kênh & kết nối.</p>
  const cur = q.data.find((x) => x.channelId === sel) ?? q.data[0]!
  return (
    <div className="space-y-4">
      <Select value={cur.channelId} onValueChange={setSel}>
        <SelectTrigger className="w-80"><SelectValue /></SelectTrigger>
        <SelectContent>
          {q.data.map((x) => <SelectItem key={x.channelId} value={x.channelId}>{x.channelName}{x.enabled ? (x.mode === 'auto' ? ' · Tự động' : ' · Duyệt') : ' · Tắt'}</SelectItem>)}
        </SelectContent>
      </Select>
      <RulesEditor key={cur.channelId} s={cur} />
    </div>
  )
}

export function CommentsPage() {
  const act = useCommentAction()
  return (
    <div className="space-y-4 p-4 lg:p-6">
      <PageHeader title="Bình luận AI" description="Bot soạn trả lời bình luận Facebook. Mặc định chỉ tạo nháp, bạn duyệt rồi mới gửi."
        actions={<Button size="sm" variant="outline" disabled={act.isPending} onClick={() => act.mutate(commentsApi.poll, { onSuccess: () => toast.success('Đang quét bình luận mới') })}>Quét ngay</Button>} />
      <ConnectionGate>
        <Tabs defaultValue="drafts">
          <TabsList>
            <TabsTrigger value="drafts">Chờ duyệt</TabsTrigger>
            <TabsTrigger value="review">Cần xem</TabsTrigger>
            <TabsTrigger value="log">Nhật ký</TabsTrigger>
            <TabsTrigger value="rules">Quy tắc</TabsTrigger>
          </TabsList>
          <TabsContent value="drafts"><ItemList group="drafts" empty="Chưa có nháp nào cần duyệt." /></TabsContent>
          <TabsContent value="review"><ItemList group="review" empty="Không có bình luận spam hay phàn nàn cần xem." /></TabsContent>
          <TabsContent value="log"><ItemList group="log" empty="Chưa có bình luận nào được xử lý." /></TabsContent>
          <TabsContent value="rules"><RulesTab /></TabsContent>
        </Tabs>
      </ConnectionGate>
    </div>
  )
}
