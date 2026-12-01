import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ExpertOverview, ExpertRedditSource, ExpertSettingsPatch } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { BotSelect } from '@/features/care/bot-select'
import { errMsg, expertsApi, fmtUsd, useOverview } from './experts-api'

const REDDIT_LABEL: Record<ExpertRedditSource, string> = {
  rss: 'RSS miễn phí (không có điểm, hay bị Reddit chặn)',
  rss_treg: 'RSS trước, bị chặn thì dùng Treg (trả tiền)',
  treg: 'Luôn dùng Treg (trả tiền, có điểm và bình luận)',
}

export function SettingsTab() {
  const o = useOverview().data
  if (!o) return <Skeleton className="h-64 w-full" />
  const s = o.settings
  // key: ô nhập khởi tạo lại khi giá trị đã lưu đổi (do lưu xong hoặc nơi khác đổi)
  return <SettingsForm key={`${s.hour}|${s.outlierRatio}|${s.tregBudgetUsd}|${s.brainFolder}`} o={o} />
}

function SettingsForm({ o }: { o: ExpertOverview }) {
  const qc = useQueryClient()
  const [hour, setHour] = useState(String(o.settings.hour))
  const [ratio, setRatio] = useState(String(o.settings.outlierRatio))
  const [budget, setBudget] = useState(String(o.settings.tregBudgetUsd))
  const [folder, setFolder] = useState(o.settings.brainFolder)
  const [gh, setGh] = useState('')
  const [treg, setTreg] = useState('')
  const save = useMutation({
    mutationFn: (p: ExpertSettingsPatch) => expertsApi.saveSettings(p),
    onSuccess: (r) => { qc.setQueryData(['experts', 'overview'], r); toast.success('Đã lưu.') },
    onError: (e) => toast.error(errMsg(e)),
  })
  const s = o.settings
  const num = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')))
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Quét và báo cáo</CardTitle>
          <CardDescription>Mặc định tắt. Khi bật, mỗi sáng app quét các tài khoản rồi nhờ bot viết báo cáo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <label className="flex items-center gap-2">
            <Switch checked={s.enabled} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ enabled: v })} /> Quét tự động mỗi sáng
          </label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="ex-hour">Giờ quét (0 đến 23)</Label>
              <Input id="ex-hour" inputMode="numeric" value={hour} onChange={(e) => setHour(e.target.value)}
                onBlur={() => { const n = num(hour); if (Number.isInteger(n) && n >= 0 && n <= 23) { if (n !== s.hour) save.mutate({ hour: n }) } else { setHour(String(s.hour)); toast.error('Giờ quét là số nguyên từ 0 đến 23.') } }} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ex-ratio">Bài vượt trội: gấp bao nhiêu lần</Label>
              <Input id="ex-ratio" inputMode="decimal" value={ratio} onChange={(e) => setRatio(e.target.value)}
                onBlur={() => { const n = num(ratio); if (n >= 1.5 && n <= 50) { if (n !== s.outlierRatio) save.mutate({ outlierRatio: n }) } else { setRatio(String(s.outlierRatio)); toast.error('Tỉ lệ từ 1,5 đến 50.') } }} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ex-bot">Bot GenBot viết báo cáo</Label>
            <BotSelect id="ex-bot" value={s.botId} onChange={(v) => save.mutate({ botId: v })} noneLabel="Chưa chọn (dùng bot vai trò Nội dung nếu có)" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ex-folder">Thư mục Kho kiến thức (không bắt buộc)</Label>
            <Input id="ex-folder" value={folder} placeholder="mã thư mục, ví dụ chinh" onChange={(e) => setFolder(e.target.value)}
              onBlur={() => folder.trim() !== s.brainFolder && save.mutate({ brainFolder: folder.trim() })} />
            <p className="text-xs text-muted-foreground">Điền thì báo cáo mỗi ngày cũng được ghi vào chuyen-gia/bao-cao/&lt;ngày&gt;.md trong thư mục đó. Để trống thì không ghi.</p>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <Card>
          <CardHeader>
            <CardTitle>GitHub (miễn phí)</CardTitle>
            <CardDescription>Không cần token: 60 lượt gọi mỗi giờ. Có token: 5.000 lượt. Token chỉ cần quyền đọc dữ liệu công khai.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-2 text-sm">
            <div className="min-w-56 flex-1 space-y-1">
              <Label htmlFor="ex-gh">GitHub token {o.hasGithubToken ? '(đã lưu)' : ''}</Label>
              <Input id="ex-gh" type="password" autoComplete="off" value={gh} onChange={(e) => setGh(e.target.value)} placeholder={o.hasGithubToken ? '••••••••' : 'ghp_…'} />
            </div>
            <Button size="sm" disabled={!gh.trim() || save.isPending} onClick={() => save.mutate({ githubToken: gh.trim() }, { onSuccess: () => setGh('') })}>Lưu</Button>
            {o.hasGithubToken ? <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ githubToken: null })}>Xoá</Button> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Treg (trả tiền, chỉ làm dự phòng)</CardTitle>
            <CardDescription>
              X chỉ đọc được qua Treg. Reddit đọc miễn phí bằng RSS, Treg chỉ dùng khi bạn chọn. App không bao giờ tiêu tiền khi chưa có khoá và ngân sách tháng lớn hơn 0.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-56 flex-1 space-y-1">
                <Label htmlFor="ex-treg">Khoá Treg {o.hasTregKey ? `(đã lưu, đuôi ${o.tregKeyLast4 ?? '····'})` : ''}</Label>
                <Input id="ex-treg" type="password" autoComplete="off" value={treg} onChange={(e) => setTreg(e.target.value)} placeholder={o.hasTregKey ? '••••••••' : 'Dán khoá Treg'} />
              </div>
              <Button size="sm" disabled={!treg.trim() || save.isPending} onClick={() => save.mutate({ tregKey: treg.trim() }, { onSuccess: () => setTreg('') })}>Lưu</Button>
              {o.hasTregKey ? <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ tregKey: null })}>Xoá</Button> : null}
            </div>
            <div className="space-y-1">
              <Label htmlFor="ex-budget">Ngân sách Treg mỗi tháng (USD, 0 = tắt Treg)</Label>
              <Input id="ex-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-40"
                onBlur={() => { const n = num(budget); if (n >= 0 && n <= 10000) { if (n !== s.tregBudgetUsd) save.mutate({ tregBudgetUsd: n }) } else { setBudget(String(s.tregBudgetUsd)); toast.error('Ngân sách từ 0 đến 10.000 USD.') } }} />
              <p className="text-xs text-muted-foreground">
                Tháng này đã chi {fmtUsd(o.tregSpentUsd)}{s.tregBudgetUsd > 0 ? ` trên ${fmtUsd(s.tregBudgetUsd)}` : ''}. Mỗi lượt đọc X khoảng 0,00045 USD, Reddit khoảng 0,0009 USD.
              </p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ex-reddit">Nguồn đọc Reddit</Label>
              <Select value={s.redditSource} onValueChange={(v) => save.mutate({ redditSource: v as ExpertRedditSource })}>
                <SelectTrigger id="ex-reddit" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(REDDIT_LABEL) as ExpertRedditSource[]).map((k) => <SelectItem key={k} value={k}>{REDDIT_LABEL[k]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
