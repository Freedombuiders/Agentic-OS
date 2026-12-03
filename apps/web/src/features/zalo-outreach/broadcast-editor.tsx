import { useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ZgGroupBroadcast, ZgGroupBroadcastInput, ZgMedia, ZgScheduleKind } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { GroupPicker } from './group-picker'
import { useGroups, useSaveGroupBroadcast } from './outreach-api'
import { isoToLocalInput } from './schedule'
import { DOW, errText, Field, ImagePicker } from './shared-ui'

const KINDS: { id: ZgScheduleKind; label: string }[] = [
  { id: 'now', label: 'Gửi ngay' }, { id: 'once', label: 'Một lần' }, { id: 'daily', label: 'Hằng ngày' }, { id: 'weekly', label: 'Hằng tuần' },
]

export function BroadcastEditor({ accountId, initial, prefillGroupIds, onClose }: {
  accountId: string; initial: ZgGroupBroadcast | null; prefillGroupIds: string[]; onClose: () => void
}) {
  const groups = useGroups(accountId)
  const save = useSaveGroupBroadcast()
  const [name, setName] = useState(initial?.name ?? '')
  const [text, setText] = useState(initial?.text ?? '')
  const [media, setMedia] = useState<ZgMedia[]>(initial?.media ?? [])
  const [mentionAll, setMentionAll] = useState(initial?.mentionAll ?? false)
  const [groupIds, setGroupIds] = useState<string[]>(initial?.groups.map((g) => g.id) ?? prefillGroupIds)
  const [kind, setKind] = useState<ZgScheduleKind>(initial?.scheduleKind ?? 'now')
  const [runAt, setRunAt] = useState(isoToLocalInput(initial?.runAt ?? null))
  const [times, setTimes] = useState<string[]>(initial?.timesOfDay ?? [])
  const [newTime, setNewTime] = useState('09:00')
  const [days, setDays] = useState<string[]>((initial?.daysOfWeek ?? []).map(String))
  const [endDate, setEndDate] = useState(initial?.endDate ?? '')
  const [minD, setMinD] = useState(initial?.minDelaySec ?? 20)
  const [maxD, setMaxD] = useState(initial?.maxDelaySec ?? 45)

  const addTime = () => { if (newTime && !times.includes(newTime)) setTimes([...times, newTime].sort()) }

  function submit(activate: boolean) {
    const body: ZgGroupBroadcastInput = {
      name, accountId, text, mediaIds: media.map((m) => m.id), mentionAll, groupIds, scheduleKind: kind,
      runAt: kind === 'once' && runAt ? new Date(runAt).toISOString() : null,
      timesOfDay: kind === 'daily' || kind === 'weekly' ? times : [],
      daysOfWeek: kind === 'weekly' ? days.map(Number) : [],
      endDate: (kind === 'daily' || kind === 'weekly') && endDate ? endDate : null,
      minDelaySec: minD, maxDelaySec: maxD, activate,
    }
    save.mutate({ id: initial?.id, body }, {
      onSuccess: () => { toast.success(activate ? 'Đã lưu và bật' : 'Đã lưu nháp'); onClose() },
      onError: (e) => toast.error(errText(e)),
    })
  }

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose() }}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{initial ? 'Sửa tin gửi vào nhóm' : 'Tin mới gửi vào nhóm'}</SheetTitle>
          <SheetDescription>Một tin, gửi lần lượt vào nhiều nhóm, nghỉ ngẫu nhiên giữa các nhóm.</SheetDescription>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1">
          <div className="space-y-4 px-4 pb-4">
            <Field label="Tên"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Khuyến mãi cuối tuần" /></Field>
            <Field label="Nội dung" hint={`${text.length}/4000 ký tự`}>
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={4000} placeholder="Nội dung tin nhắn" />
            </Field>
            <Field label="Ảnh"><ImagePicker value={media} onChange={setMedia} /></Field>
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="text-sm font-medium">Gắn @All cả nhóm</p>
                <p className="text-xs text-muted-foreground">Cần là quản trị nhóm mới gắn được. Dùng ít thôi vì dễ bị báo xấu.</p>
              </div>
              <Switch checked={mentionAll} onCheckedChange={setMentionAll} />
            </label>
            <Field label="Nhóm nhận tin">
              <GroupPicker groups={groups.data?.groups ?? []} value={groupIds} onChange={setGroupIds} />
            </Field>

            <Field label="Lịch gửi">
              <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(v) => { if (v) setKind(v as ZgScheduleKind) }} className="flex-wrap">
                {KINDS.map((k) => <ToggleGroupItem key={k.id} value={k.id} className="px-3 text-xs">{k.label}</ToggleGroupItem>)}
              </ToggleGroup>
            </Field>
            {kind === 'once' ? (
              <Field label="Thời điểm gửi"><Input type="datetime-local" value={runAt} onChange={(e) => setRunAt(e.target.value)} className="w-56" /></Field>
            ) : null}
            {kind === 'daily' || kind === 'weekly' ? (
              <>
                <Field label="Giờ gửi (giờ Việt Nam)">
                  <div className="flex flex-wrap items-center gap-2">
                    {times.map((t) => (
                      <span key={t} className="inline-flex items-center gap-1 rounded-full border bg-muted px-2.5 py-1 text-xs tabular-nums">
                        {t}
                        <button type="button" aria-label={`Bỏ ${t}`} onClick={() => setTimes(times.filter((x) => x !== t))}><X className="size-3" /></button>
                      </span>
                    ))}
                    <Input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className="h-8 w-28" />
                    <Button type="button" size="sm" variant="outline" className="h-8" onClick={addTime}><Plus />Thêm giờ</Button>
                  </div>
                </Field>
                {kind === 'weekly' ? (
                  <Field label="Các ngày trong tuần">
                    <ToggleGroup type="multiple" variant="outline" value={days} onValueChange={setDays} className="flex-wrap">
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => <ToggleGroupItem key={d} value={String(d)} className="w-10 text-xs">{DOW[d]}</ToggleGroupItem>)}
                    </ToggleGroup>
                  </Field>
                ) : null}
                <Field label="Ngày kết thúc (có thể bỏ trống)"><Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-44" /></Field>
              </>
            ) : null}

            <Field label="Nghỉ giữa các nhóm (giây)" hint="Máy chọn ngẫu nhiên trong khoảng này. Nghỉ lâu hơn thì an toàn hơn.">
              <div className="flex items-center gap-2">
                <Input type="number" min={5} value={minD} onChange={(e) => setMinD(Number(e.target.value))} className="h-9 w-24" />
                <span className="text-sm text-muted-foreground">đến</span>
                <Input type="number" min={5} value={maxD} onChange={(e) => setMaxD(Number(e.target.value))} className="h-9 w-24" />
              </div>
            </Field>
          </div>
        </ScrollArea>
        <SheetFooter className="flex-row justify-end gap-2 border-t">
          <Button variant="outline" disabled={save.isPending} onClick={() => submit(false)}>Lưu nháp</Button>
          <Button disabled={save.isPending} onClick={() => submit(true)}>{save.isPending ? <Loader2 className="animate-spin" /> : null}Lưu và bật</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
