import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Link } from 'wouter-preact';
import { DreamLearningSteps } from './DreamLearningSteps';
// Đề xuất hôm nay (DailyIdeas.dc.html): each morning code picks up to 2 formulas that fit the channel and 1 never
// tried, a bot words each pick. The owner gives one to the content bot (an idea in Kho nội dung with its lineage),
// leaves it for later, or drops it with a short reason (three drops lower that formula's priority).
import { useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { DreamHeader, useOverview } from './DreamHeader';
import { num, PLATFORM_LABEL, vsMedianText, type Idea, type IdeasDto } from './lib';


const TAGS = {
  sure: { tag: 'Công thức đã hợp', bg: 'rgba(70,194,138,0.16)', fg: '#46c28a', edge: '#46c28a' },
  test: { tag: 'Đang thử', bg: 'rgba(109,141,255,0.18)', fg: '#a9bbff', edge: '#6d8dff' },
  fresh: { tag: 'Thử cái mới', bg: 'rgba(240,178,74,0.16)', fg: '#f0b24a', edge: '#f0b24a' },
};

function tagOf(i: Idea) {
  if (i.kind === 'thu') return TAGS.fresh;
  return i.formula?.state === 'hop' ? TAGS.sure : TAGS.test;
}

const STATUS_TEXT: Record<Idea['status'], string> = { new: '', later: 'Để mai', given: 'Đã giao Bot Nội dung', rejected: 'Đã bỏ' };

function dayText(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  const wd = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][dt.getUTCDay()];
  return `${wd} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

export function IdeasPage() {
  const overview = useOverview();
  const ideas = useFetch<IdeasDto>('/api/m/dream/ideas');
  const [running, setRunning] = useState(false);
  const d = ideas.data;

  async function runNow() {
    setRunning(true);
    try {
      const r = await apiPost<{ written: number; state: string }>('/api/m/dream/ideas/run');
      pushToast({ tone: r.written ? 'success' : 'info', title: r.written ? `Có ${r.written} đề xuất` : 'Chưa có đề xuất nào', description: r.written ? undefined : 'Xem lý do ở đầu trang.' });
      ideas.refresh();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa chạy được', description: errorText(e) });
    } finally {
      setRunning(false);
    }
  }

  const aside = d ? dayText(d.day) : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-6 text-sm">
      <DreamHeader active="ideas" overview={overview} aside={aside} actions={d && !d.run ? <Button disabled={running} onClick={() => void runNow()}>{running ? 'Đang tạo…' : 'Tạo đề xuất hôm nay'}</Button> : undefined} />
      {(ideas.loading || ideas.error) && <PageState loading={ideas.loading} error={ideas.error} />}
      {d && <>
        {!d.run && <p className="text-sm text-muted-foreground">Đề xuất hôm nay chưa chạy. Máy tự chạy lúc 7 giờ sáng, hoặc khi mở app sau giờ đó.</p>}
        {d.run?.log && <Card className="p-4"><ul className="m-0 grid gap-1 pl-4 text-xs text-muted-foreground">{d.run.log.split('\n').map((l) => <li key={l}>{l}</li>)}</ul></Card>}
        {d.items.length === 0 && <Card className="gap-6 p-6">
          <div className="grid gap-2"><h2 className="text-lg font-semibold">{d.run ? 'Hôm nay không có đề xuất' : 'Chuẩn bị ý tưởng đầu tiên'}</h2><p className="max-w-2xl text-sm text-muted-foreground">Ý tưởng cần công thức từ video đã phân tích. Không đủ công thức thì máy không bịa thêm đề xuất. Tạo một công thức, rồi quay lại nhận ý tưởng.</p></div>
          <DreamLearningSteps current="ideas" />
          <Button asChild variant="outline" className="w-fit"><Link href="/m/dream/formulas">Xem và tạo công thức</Link></Button>
        </Card>}
        <div className="grid min-w-0 gap-6 lg:grid-cols-2">{d.items.map((i) => <IdeaCard key={`${i.day}-${i.slot}`} i={i} onChange={ideas.refresh} />)}</div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6">
          <p className="m-0 text-xs text-muted-foreground">Trong 30 ngày: {d.history.suggested} đề xuất · {d.history.given} đã giao · {d.history.rejected} đã bỏ · {d.history.later} để lại.</p>
          <Sheet>
            <SheetTrigger asChild><Button variant="outline">Cách chọn và đo ý tưởng</Button></SheetTrigger>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
              <SheetHeader><SheetTitle>Cách chọn và đo ý tưởng</SheetTitle><SheetDescription>Đề xuất dựa trên công thức có thật và cần bạn duyệt trước khi đăng.</SheetDescription></SheetHeader>
              <div className="grid gap-6 p-6 text-sm">
                <section className="grid gap-3"><h2 className="font-semibold">Máy chọn đề xuất thế nào</h2><ul className="grid gap-2 pl-4 text-muted-foreground">
                  <li>Hai bài theo công thức đã hợp hoặc có vẻ hợp với kênh mình.</li><li>Một bài thử công thức chưa từng làm.</li><li>Không lặp một trụ cột đã có bài trong 7 ngày.</li><li>Ưu tiên công thức vừa có video mới hôm nay; công thức bị bỏ ba lần xếp sau.</li><li>Ít công thức thì ít đề xuất. Chỉ lấy cấu trúc; lời, hình, nhạc là của mình.</li>
                </ul></section>
                <section className="grid gap-3 border-t pt-6"><h2 className="font-semibold">Sau khi đăng</h2><p className="text-muted-foreground">Bài được lưu kèm tên công thức, phiên bản, video đã học theo và kỳ vọng cố định lúc đề xuất. Sau 24 giờ và 7 ngày, máy so bài với các bài khác của kênh ở cùng mốc rồi cập nhật công thức.</p></section>
                {d.run?.note_path && <p className="break-all text-xs text-muted-foreground">Ghi chú: {d.run.note_path}</p>}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </>}
    </div>
  );
}

function IdeaCard({ i, onChange }: { i: Idea; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const t = tagOf(i);
  const base = `/api/m/dream/ideas/${i.day}/${i.slot}`;
  const open = i.status === 'new' || i.status === 'later';

  async function act(kind: 'give' | 'later' | 'reject') {
    setBusy(true);
    try {
      await apiPost(`${base}/${kind}`, kind === 'reject' ? { reason } : undefined);
      if (kind === 'give') pushToast({ tone: 'success', title: 'Đã giao Bot Nội dung viết', description: 'Ý tưởng nằm trong Kho nội dung. Bài cần bạn duyệt trước khi đăng.' });
      setAsking(false);
      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa làm được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const f = i.formula;
  const formulaNote = !f ? '' : f.made === 0 ? 'chưa làm bài nào' : `${f.made} bài của mình, ${vsMedianText(f.ratio)}${f.exploratory ? ' (thăm dò)' : ''}`;
  return (
    <Card className="flex min-w-0 flex-col gap-4 p-6" aria-label={i.tieu_de}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={i.kind === 'thu' ? 'outline' : 'secondary'}>{t.tag}</Badge>
        <span className="text-xs text-muted-foreground">{PLATFORM_LABEL[i.nen_tang] ?? i.nen_tang}{i.tru_cot ? ` · ${i.tru_cot}` : ''}</span>
        {STATUS_TEXT[i.status] && <span className="ml-auto text-[12px] font-semibold text-muted-foreground">{STATUS_TEXT[i.status]}{i.content_id ? ` · bài #${i.content_id}` : ''}</span>}
      </div>
      <span className="text-[16px] font-bold">{i.tieu_de}</span>
      <dl className="m-0 grid gap-x-3 gap-y-3 text-sm [&_dd]:break-words [&_dd]:min-w-0" style={{ gridTemplateColumns: '100px minmax(0, 1fr)' }}>
        <dt className="text-muted-foreground">Công thức</dt>
        <dd className="m-0">{f?.name ?? i.formula_slug}{formulaNote && <span className="text-muted-foreground"> · {formulaNote}</span>}</dd>
        <dt className="text-muted-foreground">Học từ</dt><dd className="m-0">{i.source_video_slug ?? 'chưa có video'}</dd>
        <dt className="text-muted-foreground">Câu mở đầu</dt><dd className="m-0">“{i.cau_mo_dau}”</dd>
        <dt className="text-muted-foreground">Bạn cần làm</dt><dd className="m-0">{i.viec_can_lam}</dd>
        <dt className="text-muted-foreground">Kỳ vọng</dt><dd className="m-0">Gấp {num(i.expected_ratio, 2)} lần ER trung vị của kênh, cố định lúc đề xuất</dd>
      </dl>
      {i.status === 'rejected' && i.reject_reason && <p className="m-0 text-xs text-muted-foreground">Lý do bỏ: {i.reject_reason}</p>}
      {open && !asking && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
          <Button type="button"  disabled={busy} onClick={() => void act('give')}>Giao Bot Nội dung viết</Button>
          {i.status === 'new' && <Button type="button" variant="outline" disabled={busy} onClick={() => void act('later')}>Để mai</Button>}
          <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(true)}>Bỏ, không hợp</Button>
        </div>
      )}
      {open && asking && (
        <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <Label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[12px] text-muted-foreground">Vì sao không hợp? (một câu ngắn)</span>
            <Input  value={reason} maxLength={200} onInput={(e) => setReason((e.target as HTMLInputElement).value)} placeholder="Ví dụ: tuần này đang tập trung bán sỉ" />
          </Label>
          <Button type="button"  disabled={busy || reason.trim().length < 2} onClick={() => void act('reject')}>Bỏ đề xuất</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(false)}>Thôi</Button>
        </div>
      )}
    </Card>
  );
}
