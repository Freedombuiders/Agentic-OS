// Kênh theo dõi: the reference channels the owner wants to learn from (up to 100), the daily scan's schedule and
// budget, and per channel what the scan saw (median, videos a week, outliers, last scan or error).
import { useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiDelete, apiPatch, apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { DreamHeader, useOverview } from './DreamHeader';
import { ageText, dateTime, num, PLATFORM_LABEL, SOURCE_LABEL, type Channel, type ScanDto } from './lib';
import { MoreHorizontal, Plus } from 'lucide-preact';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';

interface AddResult {
  added: Channel[];
  skipped: { input: string; reason: string }[];
}

export function ChannelsPage() {
  const overview = useOverview();
  const list = useFetch<{ items: Channel[]; max: number }>('/api/m/dream/channels');
  const scan = useFetch<ScanDto>('/api/m/dream/scan');
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [skipped, setSkipped] = useState<AddResult['skipped']>([]);

  const items = list.data?.items ?? [];
  const max = list.data?.max ?? 100;
  const byPlatform = Object.entries(items.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.platform]: (acc[c.platform] ?? 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1])
    .map(([p, n]) => `${PLATFORM_LABEL[p] ?? p} ${n}`)
    .join(' · ');

  async function add() {
    setBusy(true);
    setSkipped([]);
    try {
      const r = await apiPost<AddResult>('/api/m/dream/channels', { text, why });
      setSkipped(r.skipped);
      if (r.added.length) {
        pushToast({ tone: 'success', title: `Đã thêm ${r.added.length} kênh` });
        setText('');
        setWhy('');
        if (!r.skipped.length) setAdding(false);
      }
      list.refresh();
      overview.refresh();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa thêm được kênh', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-6 text-sm">
      <DreamHeader active="channels" overview={overview} onScanChange={list.refresh} actions={
        <Dialog open={adding} onOpenChange={setAdding}>
          <DialogTrigger asChild><Button disabled={items.length >= max}><Plus size={16} />Thêm kênh</Button></DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
            <DialogHeader><DialogTitle>Thêm kênh theo dõi</DialogTitle><DialogDescription>Dán một hoặc nhiều link kênh công khai, mỗi dòng một link. {items.length}/{max} kênh đang theo dõi.</DialogDescription></DialogHeader>
            <Label className="grid gap-2">Link kênh
              <Textarea className="min-h-36" value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} placeholder="https://www.tiktok.com/@kenh-mau" />
            </Label>
            <Label className="grid gap-2">Học gì ở kênh này
              <Input value={why} onInput={(e) => setWhy((e.target as HTMLInputElement).value)} placeholder="Ví dụ: cách mở đầu bằng câu hỏi" />
            </Label>
            {skipped.length > 0 && <ul className="m-0 grid gap-1 pl-4 text-xs text-muted-foreground" aria-label="Link chưa thêm">{skipped.map((s) => <li key={s.input}><code className="break-all">{s.input}</code>: {s.reason}</li>)}</ul>}
            <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setAdding(false)}>Đóng</Button><Button disabled={busy || !text.trim() || items.length >= max} onClick={() => void add()}>{busy ? 'Đang thêm…' : 'Thêm danh sách'}</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      } />
      <Card className="min-w-0 gap-4 py-6">
        <CardHeader className="gap-2">
          <CardTitle>Kênh đang theo dõi <span className="ml-2 text-sm font-normal text-muted-foreground">{items.length} / {max}</span></CardTitle>
          <CardDescription>{byPlatform || 'Bắt đầu với một vài kênh có nội dung bạn muốn học.'}</CardDescription>
        </CardHeader>
        <CardContent className="min-w-0">
          {(list.loading || list.error || items.length === 0) && <PageState loading={list.loading} error={list.error} empty={!list.loading && !list.error && items.length === 0} emptyTitle="Chưa có kênh nào" emptyDescription="Thêm kênh công khai, chọn video nổi bật rồi rút cấu trúc để thử trên kênh của bạn." />}
          {!list.loading && !list.error && items.length === 0 && <Button variant="outline" className="mt-4" onClick={() => setAdding(true)}>Thêm kênh đầu tiên</Button>}
          {items.length >= max && <p className="text-xs text-muted-foreground">Đã đủ {max} kênh. Bỏ theo dõi kênh cũ để thêm kênh mới.</p>}
          {items.length > 0 && <div className="max-w-full overflow-x-auto" role="region" aria-label="Bảng kênh theo dõi" tabIndex={0}>
            <Table className="min-w-[760px]">
              <TableHeader><TableRow>
                <TableHead>Kênh</TableHead><TableHead>Nền tảng</TableHead><TableHead>Trung vị lượt xem</TableHead><TableHead>Nổi bật</TableHead><TableHead>Lần quét</TableHead><TableHead>Trạng thái</TableHead><TableHead><span className="sr-only">Thao tác</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>{items.map((c) => <ChannelRow key={c.id} c={c} onChange={() => { list.refresh(); overview.refresh(); scan.refresh(); }} />)}</TableBody>
            </Table>
          </div>}
        </CardContent>
      </Card>
      <p className="m-0 text-xs text-muted-foreground">Chỉ đọc video công khai. Bot học cấu trúc và nhịp, không chép lời, hình hay nhạc của kênh khác. Lịch quét và ngân sách nằm trong Cấu hình.</p>
    </div>
  );
}

interface TestResult {
  ok: boolean;
  error: string | null;
  videos: { title: string | null; url: string; views: number | null; ageH: number | null }[];
}

function ChannelRow({ c, onChange }: { c: Channel; onChange: () => void }) {
  const [tested, setTested] = useState<TestResult | null>(null);
  const [details, setDetails] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [why, setWhy] = useState(c.why ?? '');
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await apiPatch(`/api/m/dream/channels/${c.id}`, { why });

      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa lưu được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const r = await apiPost<TestResult>(`/api/m/dream/channels/${c.id}/test`);
      setTested(r);
      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa thử được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(status: 'active' | 'paused') {
    setBusy(true);
    try {
      await apiPost(`/api/m/dream/channels/${c.id}/status`, { status });
      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa đổi được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await apiDelete(`/api/m/dream/channels/${c.id}`);
      pushToast({ tone: 'info', title: `Đã bỏ theo dõi ${c.handle}`, description: 'Ghi chú của kênh vẫn còn trong Second Brain.' });
      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa xoá được', description: errorText(e) });
      setBusy(false);
    }
  }

  return (
    <>
      <TableRow>
        <TableCell><Button variant="link" className="h-auto justify-start px-0 text-left font-semibold" onClick={() => setDetails(true)}>{c.handle}</Button></TableCell>
        <TableCell>{PLATFORM_LABEL[c.platform] ?? c.platform}</TableCell>
        <TableCell>{c.median_views === null ? <span className="text-muted-foreground">Chưa đủ video</span> : num(c.median_views)}</TableCell>
        <TableCell>{c.outliers || (c.tracked ? 0 : '—')}</TableCell>
        <TableCell className="text-xs">{c.last_scan_at ? dateTime(c.last_scan_at) : 'Chưa quét'}</TableCell>
        <TableCell><Badge variant={c.status === 'error' || c.last_error ? 'destructive' : 'secondary'}>{c.status === 'paused' ? 'Tạm dừng' : c.status === 'error' ? 'Đã ngừng vì lỗi' : c.last_error ? 'Lỗi lần quét' : 'Đang theo dõi'}</Badge></TableCell>
        <TableCell className="text-right">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={busy} aria-label={`Thao tác kênh ${c.handle}`}><MoreHorizontal size={18} /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setDetails(true)}>Xem chi tiết</DropdownMenuItem>
              <DropdownMenuItem disabled={busy} onSelect={() => { setDetails(true); void test(); }}>Thử kênh này</DropdownMenuItem>
              <DropdownMenuItem disabled={busy} onSelect={() => void setStatus(c.status === 'active' ? 'paused' : 'active')}>{c.status === 'active' ? 'Tạm dừng' : 'Bật lại'}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onSelect={() => setConfirm(true)}>Bỏ theo dõi</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      </TableRow>
      <Sheet open={details} onOpenChange={setDetails}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>{c.handle}</SheetTitle><SheetDescription>Thông tin kênh, mục tiêu học và kết quả lấy dữ liệu gần nhất.</SheetDescription></SheetHeader>
          <div className="flex min-w-0 flex-col gap-6 p-6 text-sm">
            <a className="break-all text-primary underline" href={c.url} target="_blank" rel="noreferrer noopener">Mở kênh gốc ↗</a>
            <Label className="grid gap-2">Học gì ở kênh này<Input value={why} onInput={(e) => setWhy((e.target as HTMLInputElement).value)} /></Label>
            <Button variant="outline" disabled={busy || why === (c.why ?? '')} onClick={() => void save()}>Lưu mục tiêu học</Button>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3">
              <dt className="text-muted-foreground">Nền tảng</dt><dd>{PLATFORM_LABEL[c.platform] ?? c.platform}</dd>
              <dt className="text-muted-foreground">Nguồn thực tế</dt><dd>{c.source ? SOURCE_LABEL[c.source] ?? c.source : 'Chưa có dữ liệu nguồn'}</dd>
              <dt className="text-muted-foreground">Video/tuần</dt><dd>{c.tracked ? c.perWeek : '—'}</dd>
              <dt className="text-muted-foreground">Trạng thái quét</dt><dd className="break-words"><ScanState c={c} /></dd>
              <dt className="text-muted-foreground">Ghi chú</dt><dd className="break-all text-xs">{c.note_path ?? 'Chưa có ghi chú'}</dd>
            </dl>
            <Button variant="outline" disabled={busy} onClick={() => void test()}>Thử kênh này</Button>
            <p className="text-xs text-muted-foreground">Thử kênh sẽ gọi nguồn dữ liệu đã cấu hình; ngân sách và quyền của chủ vẫn áp dụng.</p>
            {tested && <p role="status" className="text-sm">{tested.ok ? `Thử: lấy được ${tested.videos.length} video${tested.videos[0] ? `, mới nhất ${num(tested.videos[0].views)} lượt xem, ${ageText(tested.videos[0].ageH)}` : ''}.` : `Thử: ${tested.error}`}</p>}
          </div>
        </SheetContent>
      </Sheet>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Bỏ theo dõi {c.handle}?</AlertDialogTitle><AlertDialogDescription>Kênh sẽ không được quét nữa. Ghi chú đã lưu trong Second Brain vẫn được giữ.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={busy}>Giữ kênh</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={() => void remove()}>Bỏ theo dõi</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ScanState({ c }: { c: Channel }) {
  if (c.status === 'paused') return <span className="text-muted-foreground">Tạm dừng theo dõi</span>;
  if (c.status === 'error') return <span className="text-destructive">Lỗi {c.fail_days} ngày liền, đã ngừng quét: {c.last_error}</span>;
  if (c.last_error) return <span className="text-destructive">Lỗi: {c.last_error}{c.fail_days ? ` (${c.fail_days} ngày)` : ''}</span>;
  return <span>{c.last_scan_at ? dateTime(c.last_scan_at) : <span className="text-muted-foreground">chưa quét</span>}</span>;
}
