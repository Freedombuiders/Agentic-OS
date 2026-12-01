import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
// Video nổi bật: the scan's outliers (when the daily scan is on), and the analysed videos. The owner can also paste
// public video links; each becomes a background job that measures the cuts
// and has a bot label the opening, structure and call to action. Only numbers and labels are kept.
import { useEffect, useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiDelete, apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { DreamHeader, useOverview } from './DreamHeader';
import { dateTime, LABEL_TEXT, lengthText, num, STEP_LABEL, type Channel, type Overview, type Video } from './lib';
import { RemakeButton } from './RemakeButton';
import { VideoFeed } from './VideoFeed';

type Bots = { agents: Overview['agents']; defaultAgent: string | null };


interface QueueResult {
  queued: Video[];
  skipped: { input: string; reason: string }[];
}

export function VideosPage() {
  const overview = useOverview();
  const videos = useFetch<{ items: Video[] }>('/api/m/dream/videos');
  const channels = useFetch<{ items: Channel[] }>('/api/m/dream/channels');
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [text, setText] = useState('');
  const [channelId, setChannelId] = useState('');
  const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState<QueueResult['skipped']>([]);

  const items = videos.data?.items ?? [];
  const working = items.some((v) => v.status === 'queued' || v.status === 'running');
  useEffect(() => {
    if (!working) return;
    const id = setInterval(videos.refresh, 4000);
    return () => clearInterval(id);
  }, [working]);

  async function analyse() {
    setBusy(true);
    setSkipped([]);
    try {
      const r = await apiPost<QueueResult>('/api/m/dream/videos', { text, channelId: channelId || null });
      setSkipped(r.skipped);
      if (r.queued.length) {
        pushToast({ tone: 'success', title: `Đã xếp ${r.queued.length} video để phân tích`, description: 'Máy tải, đo rồi xoá file. Mỗi video mất vài phút.' });
        setText('');
        if (!r.skipped.length) setAnalysisOpen(false);
      }
      videos.refresh();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa phân tích được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const done = items.filter((v) => v.status === 'done').length;
  const bots: Bots = { agents: overview.data?.agents ?? [], defaultAgent: overview.data?.agent?.id ?? null };
  return (
    <div className="flex min-w-0 flex-col gap-6 text-sm">
      <DreamHeader active="videos" overview={overview} aside={`${done} video đã phân tích${working ? ' · đang chạy' : ''}`} actions={
        <Dialog open={analysisOpen} onOpenChange={setAnalysisOpen}>
          <DialogTrigger asChild><Button>Phân tích link video</Button></DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
            <DialogHeader><DialogTitle>Phân tích video công khai</DialogTitle><DialogDescription>Dán tối đa 20 link để thêm vào hàng đợi phân tích. Chỉ đo nhịp và học cấu trúc; không lưu lời thoại, hình hay nhạc.</DialogDescription></DialogHeader>
      <div className="flex flex-col gap-4">
        <Label className="flex flex-col gap-1">
          <span className="text-[12px] text-muted-foreground">Dán link video công khai muốn học, mỗi dòng một link (tối đa 20)</span>
          <Textarea className="min-h-[72px] resize-y" value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} placeholder="https://www.youtube.com/shorts/..." />
        </Label>
        <div className="flex flex-wrap items-end gap-3">
          <Label className="flex flex-col gap-1">
            <span className="text-[12px] text-muted-foreground">Thuộc kênh (không bắt buộc)</span>
            <NativeSelect className="h-10" value={channelId} onChange={(e) => setChannelId((e.target as HTMLSelectElement).value)}>
              <option value="">Không gắn kênh</option>
              {(channels.data?.items ?? []).map((c) => <option key={c.id} value={c.id}>{c.handle}</option>)}
            </NativeSelect>
          </Label>
          <Button type="button"  disabled={busy || !text.trim()} onClick={() => void analyse()}>{busy ? 'Đang xếp hàng…' : 'Phân tích'}</Button>
        </div>
        {skipped.length > 0 && (
          <ul className="m-0 flex flex-col gap-1 pl-4 text-xs text-muted-foreground">
            {skipped.map((s) => <li key={s.input}><code className="break-all">{s.input}</code>: {s.reason}</li>)}
          </ul>
        )}
        <span className="text-xs text-muted-foreground">Máy tải video (tối đa 720p, 200 MB), đo nhịp cắt, rồi xoá file. Video riêng tư hoặc cần đăng nhập sẽ được bỏ qua kèm lý do.</span>
      </div>

          </DialogContent>
        </Dialog>
      } />

      <VideoFeed bots={bots} refreshKey={done} />

      <h2 className="m-0 text-base font-semibold">Video đã mổ xẻ · {items.length}</h2>

      {(videos.loading || videos.error || items.length === 0) && (
        <PageState loading={videos.loading} error={videos.error} empty={!videos.loading && !videos.error && items.length === 0} emptyTitle="Chưa có video đã phân tích" emptyDescription="Chọn Phân tích link video ở đầu trang để thêm video vào hàng đợi." />
      )}
      <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(520px, 100%), 1fr))', alignItems: 'start' }}>
        {items.map((v) => <VideoCard key={v.id} v={v} bots={bots} onChange={videos.refresh} />)}
      </div>

      <span className="text-xs text-muted-foreground">Mỗi video đã phân tích lưu thành một ghi chú ở dream-100/video/. Nhịp cắt đo bằng máy nên chỉ là số xấp xỉ. Lời thoại, hình và nhạc không được lưu.</span>
    </div>
  );
}

/** A label, or "Thiếu dữ liệu" when the video had no captions (labels are never guessed then). */
function labelOf(v: Video, k: string | null): string {
  if (k) return LABEL_TEXT[k] ?? k;
  return v.has_subtitles === 0 ? 'Thiếu dữ liệu' : '—';
}

function VideoCard({ v, bots, onChange }: { v: Video; bots: Bots; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const tone = v.status === 'done' ? 'success' : v.status === 'failed' ? 'error' : v.status === 'running' ? 'running' : 'queued';
  const statusText = v.status === 'done' ? 'Đã phân tích' : v.status === 'failed' ? 'Lỗi' : v.status === 'running' ? (STEP_LABEL[v.step ?? ''] ?? 'Đang chạy') : 'Đang chờ';

  async function act(kind: 'retry' | 'delete') {
    setBusy(true);
    try {
      if (kind === 'retry') await apiPost(`/api/m/dream/videos/${v.id}/retry`);
      else await apiDelete(`/api/m/dream/videos/${v.id}`);
      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa làm được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const label = (k: string | null) => labelOf(v, k);
  const cuts = v.cuts_per_min === null ? '—' : `Khoảng ${num(v.cuts_per_min, 1)} lần cắt mỗi phút, ${num(v.cuts_first3s)} lần trong 3 giây đầu, cảnh dài nhất ${num(v.longest_scene_s, 1)} giây`;
  const cta = v.keu_goi ? `${label(v.keu_goi)}${v.giay_keu_goi !== null ? `, ở giây ${num(v.giay_keu_goi, 1)}` : ''}` : '—';
  return (
    <Card className="flex flex-col gap-2.5 px-4 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="break-words text-[15px] font-semibold">{v.title ?? <a href={v.url} target="_blank" rel="noreferrer noopener" className="break-all">{v.url}</a>}</span>
          <span className="text-xs text-muted-foreground">
            {[v.channel_handle ?? v.uploader, v.platform, lengthText(v.duration_s)].filter(Boolean).join(' · ')}
          </span>
          {v.views !== null && (
            <span className="text-xs text-muted-foreground">
              {num(v.views)} lượt xem · {num(v.likes)} lượt thích · {num(v.comments)} bình luận · đọc lúc {dateTime(v.captured_at)}
            </span>
          )}
        </div>
        <Badge variant={tone === 'error' ? 'destructive' : 'secondary'}>{statusText}</Badge>
      </div>
      {(v.status === 'done' || v.cuts_per_min !== null) && (
        <dl className="m-0 grid gap-x-3 gap-y-1.5 text-sm" style={{ gridTemplateColumns: '92px minmax(0, 1fr)' }}>
          <dt className="text-muted-foreground">Mở đầu</dt><dd className="m-0">{label(v.mo_dau)}</dd>
          <dt className="text-muted-foreground">Cấu trúc</dt><dd className="m-0">{label(v.cau_truc)}</dd>
          <dt className="text-muted-foreground">Nhịp cắt</dt><dd className="m-0">{cuts}</dd>
          <dt className="text-muted-foreground">Kêu gọi</dt><dd className="m-0">{cta}</dd>
        </dl>
      )}
      {v.label_note && <p className="m-0 text-xs text-muted-foreground">{v.label_note}</p>}
      {v.reason && <p className="m-0 text-xs text-destructive">{v.reason}</p>}
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
        <span className="flex-1 break-all text-[12px] text-muted-foreground">{v.note_path ?? (v.status === 'failed' ? 'Không có ghi chú' : 'Chưa có ghi chú')}</span>
        {v.status === 'failed' && <Button type="button" variant="outline" disabled={busy} onClick={() => void act('retry')}>Chạy lại</Button>}
        {v.status !== 'running' && <Button type="button" variant="outline" disabled={busy} onClick={() => void act('delete')}>Xoá khỏi danh sách</Button>}
      </div>
      {v.status !== 'running' && v.status !== 'queued' && (
        <div className="flex">
          <RemakeButton target={{ videoId: v.id }} agents={bots.agents} defaultAgent={bots.defaultAgent} />
        </div>
      )}
    </Card>
  );
}
