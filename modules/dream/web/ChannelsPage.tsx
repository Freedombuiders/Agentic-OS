// Kênh theo dõi: the reference channels the owner wants to learn from (up to 100), the daily scan's schedule and
// budget, and per channel what the scan saw (median, videos a week, outliers, last scan or error).
import { useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiDelete, apiPatch, apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { DreamHeader, useOverview } from './DreamHeader';
import { ageText, dateTime, num, PLATFORM_LABEL, SOURCE_LABEL, type Channel, type ScanDto } from './lib';
import { ScanPanel } from './ScanPanel';

const INPUT =
  'px-3 py-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] text-[13px] text-[var(--color-text)] placeholder:text-[var(--color-text-faint)] focus:border-[var(--color-accent)] focus:outline-none min-w-0';
const BTN_PRIMARY =
  'inline-flex items-center justify-center min-h-[40px] px-4 rounded-md bg-[var(--color-accent)] text-[13px] font-semibold text-[var(--color-on-accent)] hover:bg-[var(--color-accent-hover)] disabled:opacity-40 border-0 cursor-pointer';
const BTN_SM =
  'inline-flex items-center justify-center h-8 px-2.5 rounded-md border border-[var(--color-border-strong)] bg-transparent text-[12px] text-[var(--color-text)] hover:bg-[var(--color-control-hover)] disabled:opacity-40 cursor-pointer';

interface AddResult {
  added: Channel[];
  skipped: { input: string; reason: string }[];
}

export function ChannelsPage() {
  const overview = useOverview();
  const list = useFetch<{ items: Channel[]; max: number }>('/api/m/dream/channels');
  const scan = useFetch<ScanDto>('/api/m/dream/scan');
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
    <div class="flex flex-col gap-4">
      <DreamHeader active="channels" overview={overview} />
      <p class="m-0 text-[13px] text-[var(--color-text-muted)]">Những kênh bạn muốn học theo. Khi bật lịch quét, mỗi sáng máy xem video mới của từng kênh và chọn video vượt trội so với chính kênh đó.</p>

      <section class="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
        <div class="flex flex-wrap items-baseline gap-3">
          <span class="text-[28px] font-bold leading-none">{items.length}</span>
          <span class="text-[var(--color-text-muted)]">/ {max} kênh</span>
          {byPlatform && <span class="text-[13px] text-[var(--color-text-muted)]">{byPlatform}</span>}
        </div>
        <label class="flex flex-col gap-1">
          <span class="text-[12px] text-[var(--color-text-muted)]">Dán link kênh, hoặc dán cả danh sách mỗi dòng một link</span>
          <textarea class={`${INPUT} min-h-[72px] resize-y`} value={text} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} placeholder="https://www.tiktok.com/@kenh-mau" />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-[12px] text-[var(--color-text-muted)]">Học gì ở kênh này</span>
          <input class={`${INPUT} h-10`} value={why} onInput={(e) => setWhy((e.target as HTMLInputElement).value)} placeholder="Ví dụ: cách mở đầu bằng câu hỏi, nhịp cắt nhanh" />
        </label>
        <div class="flex flex-wrap items-center gap-3">
          <button type="button" class={BTN_PRIMARY} disabled={busy || !text.trim() || items.length >= max} onClick={() => void add()}>Thêm kênh</button>
          {items.length >= max && <span class="text-[13px] text-[var(--color-text-muted)]">Đã đủ {max} kênh. Xoá bớt kênh cũ để thêm kênh mới.</span>}
        </div>
        {skipped.length > 0 && (
          <ul class="m-0 flex flex-col gap-1 pl-4 text-[12.5px] text-[var(--color-text-muted)]">
            {skipped.map((s) => <li key={s.input}><code>{s.input}</code>: {s.reason}</li>)}
          </ul>
        )}
      </section>

      <section class="flex flex-col gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="m-0 text-[15px] font-semibold">Kênh đang theo dõi</h2>
          {overview.data?.folder && <code class="text-[12px] text-[var(--color-text-faint)]">{overview.data.folder}/dream-100/kenh/</code>}
        </div>
        {(list.loading || list.error || items.length === 0) && (
          <PageState loading={list.loading} error={list.error} empty={!list.loading && !list.error && items.length === 0} emptyTitle="Chưa có kênh nào" emptyDescription="Dán link kênh muốn học theo ở ô bên trên." />
        )}
        {items.length > 0 && (
          <div class="overflow-x-auto">
            <table class="w-full min-w-[1080px] border-collapse text-[13px]">
              <thead>
                <tr class="text-left text-[12px] text-[var(--color-text-muted)]">
                  <th class="py-2 pr-3 font-medium">Kênh</th>
                  <th class="py-2 pr-3 font-medium">Nền tảng</th>
                  <th class="py-2 pr-3 font-medium">Học gì ở kênh này</th>
                  <th class="py-2 pr-3 font-medium">Trung vị lượt xem</th>
                  <th class="py-2 pr-3 font-medium">Video/tuần</th>
                  <th class="py-2 pr-3 font-medium">Nổi bật</th>
                  <th class="py-2 pr-3 font-medium">Lấy bằng</th>
                  <th class="py-2 pr-3 font-medium">Lần quét gần nhất</th>
                  <th class="py-2 font-medium"><span class="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => <ChannelRow key={c.id} c={c} onChange={() => { list.refresh(); overview.refresh(); scan.refresh(); }} />)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ScanPanel scan={scan} onChange={() => list.refresh()} />

      <p class="m-0 text-[12.5px] text-[var(--color-text-muted)]">Chỉ đọc video công khai. Bot học cấu trúc và nhịp, không chép lời, hình hay nhạc của kênh khác.</p>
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
  const [editing, setEditing] = useState(false);
  const [why, setWhy] = useState(c.why ?? '');
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await apiPatch(`/api/m/dream/channels/${c.id}`, { why });
      setEditing(false);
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
    <tr class="border-t border-[var(--color-border)] align-top">
      <td class="py-2.5 pr-3">
        <a href={c.url} target="_blank" rel="noreferrer noopener" class="font-semibold">{c.handle}</a>
        {c.note_path && <div class="text-[11.5px] text-[var(--color-text-faint)]">{c.note_path}</div>}
      </td>
      <td class="py-2.5 pr-3">{PLATFORM_LABEL[c.platform] ?? c.platform}</td>
      <td class="py-2.5 pr-3">
        {editing ? (
          <div class="flex flex-wrap gap-2">
            <input class={`${INPUT} h-8 flex-1`} value={why} aria-label={`Học gì ở kênh ${c.handle}`} onInput={(e) => setWhy((e.target as HTMLInputElement).value)} />
            <button type="button" class={BTN_SM} disabled={busy} onClick={() => void save()}>Lưu</button>
          </div>
        ) : (
          <button type="button" class="cursor-pointer border-0 bg-transparent p-0 text-left text-[13px] text-[var(--color-text)]" onClick={() => setEditing(true)} title="Bấm để sửa">
            {c.why || <span class="text-[var(--color-text-faint)]">(chưa ghi, bấm để thêm)</span>}
          </button>
        )}
      </td>
      <td class="py-2.5 pr-3">{c.median_views === null ? <span class="text-[var(--color-text-faint)]">chưa đủ video</span> : num(c.median_views)}</td>
      <td class="py-2.5 pr-3">{c.tracked ? c.perWeek : '—'}</td>
      <td class="py-2.5 pr-3">{c.outliers || (c.tracked ? 0 : '—')}</td>
      <td class="py-2.5 pr-3">{c.source ? SOURCE_LABEL[c.source] ?? c.source : <span class="text-[var(--color-text-faint)]">{c.platform === 'youtube' ? 'RSS' : ['tiktok', 'instagram', 'facebook'].includes(c.platform) ? 'Apify' : 'Chưa có nguồn'}</span>}</td>
      <td class="py-2.5 pr-3">
        <ScanState c={c} />
        {tested && (
          <div class="mt-1 text-[12px] text-[var(--color-text-muted)]">
            {tested.ok
              ? `Thử: lấy được ${tested.videos.length} video${tested.videos[0] ? `, mới nhất ${num(tested.videos[0].views)} lượt xem, ${ageText(tested.videos[0].ageH)}` : ''}.`
              : `Thử: ${tested.error}`}
          </div>
        )}
      </td>
      <td class="py-2.5 text-right">
        <div class="flex flex-nowrap justify-end gap-1.5 whitespace-nowrap">
          <button type="button" class={BTN_SM} disabled={busy} onClick={() => void test()}>Thử kênh này</button>
          {c.status === 'active'
            ? <button type="button" class={BTN_SM} disabled={busy} onClick={() => void setStatus('paused')}>Tạm dừng</button>
            : <button type="button" class={BTN_SM} disabled={busy} onClick={() => void setStatus('active')}>Bật lại</button>}
          <button type="button" class={BTN_SM} disabled={busy} onClick={() => void remove()}>Bỏ theo dõi</button>
        </div>
      </td>
    </tr>
  );
}

function ScanState({ c }: { c: Channel }) {
  if (c.status === 'paused') return <span class="text-[var(--color-text-faint)]">Tạm dừng theo dõi</span>;
  if (c.status === 'error') return <span class="text-[var(--color-status-failed)]">Lỗi {c.fail_days} ngày liền, đã ngừng quét: {c.last_error}</span>;
  if (c.last_error) return <span class="text-[var(--color-status-failed)]">Lỗi: {c.last_error}{c.fail_days ? ` (${c.fail_days} ngày)` : ''}</span>;
  return <span>{c.last_scan_at ? dateTime(c.last_scan_at) : <span class="text-[var(--color-text-faint)]">chưa quét</span>}</span>;
}
