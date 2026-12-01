import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
// "Video nổi bật" grid: the four numbers, platform chips and filters, and one card per tracked video with its ratio
// to the channel's same-age median. A card opens a side panel with the numbers and "Giao bot làm video".
import { useEffect, useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { useFetch } from '@/lib/useFetch';
import { agoText, lengthText, PLATFORM_LABEL, ratioText, shortNum, type FeedDto, type FeedItem, type Overview } from './lib';
import { RemakeButton } from './RemakeButton';
import '@modules/dream/web/styles/dream-feed.css';

type Bots = { agents: Overview['agents']; defaultAgent: string | null };
type Sort = 'ratio' | 'newest' | 'views';
interface Filter { platform: string; minRatio: string; days: string; sort: Sort; q: string }

const PLATFORMS = ['douyin', 'tiktok', 'youtube', 'instagram', 'facebook'];
const ANALYSIS: Record<string, string> = { queued: 'Chờ mổ xẻ', running: 'Đang mổ xẻ', done: 'Đã mổ xẻ', failed: 'Chưa mổ xẻ được' };

export function feedPath(f: Filter): string {
  const p = new URLSearchParams({ minRatio: f.minRatio, days: f.days });
  if (f.platform !== 'all') p.set('platform', f.platform);
  if (f.sort !== 'ratio') p.set('sort', f.sort);
  if (f.q.trim()) p.set('q', f.q.trim());
  return `/api/m/dream/feed?${p}`;
}

export function VideoFeed({ bots, refreshKey }: { bots: Bots; refreshKey?: number }) {
  const [f, setF] = useState<Filter>({ platform: 'all', minRatio: '0', days: '30', sort: 'ratio', q: '' });
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<FeedItem | null>(null);
  const feed = useFetch<FeedDto>(feedPath(f));
  useEffect(() => { if (refreshKey) feed.refresh(); }, [refreshKey]);
  useEffect(() => {
    const t = setTimeout(() => setF((cur) => (cur.q === q ? cur : { ...cur, q })), 300);
    return () => clearTimeout(t);
  }, [q]);
  const set = (patch: Partial<Filter>) => setF((current) => ({ ...current, ...patch }));
  const k = feed.data?.kpis;
  const items = feed.data?.items ?? [];
  return (
    <div className="dfeed">
      {k && <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Tóm tắt">
        {[
          ['Kênh theo dõi', `${k.channels} / ${k.maxChannels}`, ''],
          ['Video mới 24 giờ', k.new24h, ''],
          [`Nổi bật 7 ngày (từ ×${feed.data?.threshold ?? 3})`, k.outliers7d, `${k.strong7d} video từ ×5`],
          ['Chi phí quét tháng này', k.spentUsd.toLocaleString('vi-VN', { style: 'currency', currency: 'USD' }), 'Apify và Treg của Dream 100'],
        ].map(([label, value, note]) => <Card key={label} className="gap-2 p-4"><span className="text-xs text-muted-foreground">{label}</span><b className="text-2xl font-semibold tabular-nums">{value}</b>{note && <small className="text-xs text-muted-foreground">{note}</small>}</Card>)}
      </section>}
      <Card className="gap-4 p-4" aria-label="Bộ lọc">
        <div className="flex max-w-full gap-2 overflow-x-auto">
          {['all', ...PLATFORMS].map((p) => <Button key={p} type="button" variant={f.platform === p ? 'secondary' : 'ghost'} className="shrink-0" aria-pressed={f.platform === p} onClick={() => set({ platform: f.platform === p && p !== 'all' ? 'all' : p })}>{p === 'all' ? 'Tất cả' : PLATFORM_LABEL[p] ?? p}</Button>)}
        </div>
        <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_1fr]">
          <Label className="grid min-w-0 gap-2"><span>Tìm video</span><Input type="search" placeholder="Tìm theo tiêu đề, kênh…" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} /></Label>
          <FilterSelect label="Điểm nổi bật" value={f.minRatio} onChange={(v) => set({ minRatio: v })} options={[['3', 'Từ ×3'], ['5', 'Từ ×5'], ['10', 'Từ ×10'], ['0', 'Tất cả video']]} />
          <FilterSelect label="Đăng trong" value={f.days} onChange={(v) => set({ days: v })} options={[['1', '24 giờ'], ['7', '7 ngày'], ['30', '30 ngày'], ['90', '90 ngày'], ['0', 'Mọi lúc']]} />
          <FilterSelect label="Sắp xếp" value={f.sort} onChange={(v) => set({ sort: v as Sort })} options={[['ratio', 'Điểm nổi bật'], ['newest', 'Mới nhất'], ['views', 'Lượt xem']]} />
        </div>
      </Card>
      <div className="flex flex-col gap-2 text-xs text-muted-foreground">
        <span>{feed.data ? `${items.length} video` : ''}</span>
        <span>Điểm = lượt xem ÷ trung vị các video cùng độ tuổi của chính kênh đó (Douyin: theo tương tác). Chỉ video từ 1.000 lượt xem mới được chọn để mổ xẻ.</span>
      </div>
      {feed.error ? <PageState error={feed.error} /> : !feed.data ? <PageState loading={feed.loading} /> : items.length === 0 ? (
        <Card className="items-center gap-3 p-8 text-center">
          <h2 className="text-base font-semibold">Chưa có video nào khớp bộ lọc.</h2>
          <p className="max-w-xl text-sm text-muted-foreground">Hạ điểm nổi bật hoặc mở rộng thời gian. Kênh mới cần vài ngày quét để có trung vị theo độ tuổi video.</p>
          <Button variant="outline" onClick={() => { setQ(''); setF({ platform: 'all', minRatio: '0', days: '0', sort: 'ratio', q: '' }); }}>Xem tất cả video</Button>
        </Card>
      ) : <section className="dfeed-grid" aria-label="Danh sách video">{items.map((v) => <FeedCard key={v.id} v={v} onOpen={() => setOpen(v)} />)}</section>}
      <Sheet open={!!open} onOpenChange={(value) => { if (!value) setOpen(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          <SheetHeader><SheetTitle>Chi tiết video</SheetTitle><SheetDescription>Số liệu công khai và điểm so với chính kênh đó ở cùng độ tuổi video.</SheetDescription></SheetHeader>
          {open && <VideoDetails key={open.id} v={open} bots={bots} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return <Label className="grid min-w-0 gap-2"><span>{label}</span><NativeSelect value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</NativeSelect></Label>;
}

function Thumb({ v, big }: { v: FeedItem; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  const [aspect, setAspect] = useState<number | null>(null);
  return (
    <div className={`dfeed-thumb${big ? ' is-big' : ''}`} style={aspect ? { aspectRatio: String(aspect) } : undefined}>
      {v.thumbnail && !broken
        ? <img src={v.thumbnail} alt={v.title ? `Ảnh xem trước: ${v.title}` : 'Ảnh xem trước video'} loading="lazy" referrerpolicy="no-referrer" onLoad={(e) => { const img = e.currentTarget; if (img.naturalWidth && img.naturalHeight) setAspect(img.naturalWidth / img.naturalHeight); }} onError={() => setBroken(true)} />
        : <span>{PLATFORM_LABEL[v.platform] ?? v.platform} · Chưa có ảnh</span>}
    </div>
  );
}

function FeedCard({ v, onOpen }: { v: FeedItem; onOpen: () => void }) {
  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <Button variant="ghost" className="dfeed-hit" onClick={onOpen} aria-label={`Xem chi tiết: ${v.title ?? 'video'}`}>
        <Thumb v={v} />
      </Button>
      <CardContent className="grid gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2"><Badge variant={(v.ratio ?? 0) >= 5 ? 'default' : 'secondary'}>{ratioText(v.ratio)}</Badge><Badge variant="outline">{PLATFORM_LABEL[v.platform] ?? v.platform}</Badge>{v.duration_s != null && <span className="text-xs text-muted-foreground">{lengthText(v.duration_s)}</span>}</div>
        <h3 className="dfeed-title text-sm font-semibold">{v.title ?? '(không có tiêu đề)'}</h3>
        <span className="text-xs text-muted-foreground">{v.channel_handle} · {agoText(v.posted_at)}</span>
        {v.platform === 'douyin'
          ? <span className="text-xs"><b>{shortNum(v.likes)}</b> thích{v.saves != null && <> · {shortNum(v.saves)} lưu</>}</span>
          : <span className="text-xs"><b>{shortNum(v.views)}</b> xem{v.likes != null && <> · {shortNum(v.likes)} thích</>}</span>}
        {v.analysis_status && <span className="text-xs text-muted-foreground">{ANALYSIS[v.analysis_status]}</span>}
        <a className="text-xs text-primary underline underline-offset-4" href={v.url} target="_blank" rel="noreferrer noopener">Mở video gốc ↗</a>
      </CardContent>
    </Card>
  );
}

function VideoDetails({ v, bots }: { v: FeedItem; bots: Bots }) {
  const stats: [string, number | null][] = [['Lượt xem', v.views], ['Thích', v.likes], ['Bình luận', v.comments], ['Chia sẻ', v.shares]];
  return (
    <div className="flex min-w-0 flex-col gap-6 p-6 text-sm">
      <Thumb v={v} big />
      <div className="grid gap-3">
        <Badge className="w-fit">{ratioText(v.ratio)}</Badge>
        <h2 className="break-words text-lg font-semibold">{v.title ?? '(không có tiêu đề)'}</h2>
        <p className="text-xs text-muted-foreground">{v.channel_handle} · {PLATFORM_LABEL[v.platform] ?? v.platform} · {agoText(v.posted_at)}</p>
        <p className="text-sm text-muted-foreground">
          {v.ratio == null ? 'Chưa đủ video cùng độ tuổi của kênh để so sánh.' : v.platform === 'douyin'
            ? <>Douyin không công khai lượt xem: điểm tương tác (thích + 3×bình luận + 4×chia sẻ + 2×lưu) gấp <b>{ratioText(v.ratio).slice(1)} lần</b> trung vị của kênh{v.age_label ? ` (${v.age_label})` : ''}.</>
            : <>Video này có <b>{shortNum(v.views)} lượt xem</b>, gấp <b>{ratioText(v.ratio).slice(1)} lần</b> trung vị {shortNum(v.median_views)} của các video cùng độ tuổi{v.age_label ? ` (${v.age_label})` : ''}.</>}
        </p>
        <a className="text-primary underline" href={v.url} target="_blank" rel="noreferrer noopener">Mở video gốc ↗</a>
      </div>
      <section className="grid gap-4 border-t pt-6"><h3 className="font-semibold">Số liệu công khai</h3><dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{stats.map(([l, n]) => <div key={l}><dt className="text-xs text-muted-foreground">{l}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{shortNum(n)}</dd></div>)}</dl></section>
      <section className="grid gap-4 border-t pt-6">
        <h3 className="font-semibold">Giao bot làm video</h3>
        <p className="text-sm text-muted-foreground">Bot GenBot nhận link mẫu và số liệu, mổ xẻ, viết kịch bản tiếng Việt chuyển thể, lập bảng phân cảnh và prompt Google Flow, rồi gửi bạn duyệt. Không đăng, không tạo video trả phí khi chưa duyệt.</p>
        <RemakeButton target={{ outlierId: v.id }} agents={bots.agents} defaultAgent={bots.defaultAgent} />
      </section>
      {v.analysis_status && <p className="text-xs text-muted-foreground">Mổ xẻ nhịp cắt và cách mở đầu: {ANALYSIS[v.analysis_status]}. Xem kết quả ở phần "Video đã mổ xẻ" bên dưới.</p>}
    </div>
  );
}
