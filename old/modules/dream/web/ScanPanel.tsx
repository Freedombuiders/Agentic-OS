import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
// "Lịch quét": the owner turns the daily scan on, picks where each platform is read from (Apify or Treg; YouTube: free
// RSS or Treg), sets the monthly budgets, runs today's scan now, and sees what the month has cost (one ledger shared with
// Radar). Off by default; nothing here quotes a price per result. A platform set to Treg never falls back to Apify: when
// Dream 100 is not allowed in Kết nối › Treg the panel says so, with the link.
import { useEffect, useState } from 'preact/hooks';
import { apiPost, apiPut, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import type { FetchState } from '@/lib/useFetch';
import { dateTime, num, usdText, type ScanDto, type ScanRun, type ScanSources } from './lib';


const RUN_STATUS: Record<ScanRun['status'], string> = {
  running: 'đang quét', ok: 'xong', partial: 'dừng một phần', budget: 'dừng vì hết ngân sách', failed: 'lỗi', interrupted: 'bị gián đoạn',
};
const SOURCE_CHOICES: { platform: keyof ScanSources; label: string; options: { value: string; label: string }[] }[] = [
  { platform: 'tiktok', label: 'TikTok', options: [{ value: 'ytdlp', label: 'yt-dlp (miễn phí)' }, { value: 'apify', label: 'Apify' }, { value: 'treg', label: 'Treg' }] },
  { platform: 'instagram', label: 'Instagram', options: [{ value: 'apify', label: 'Apify' }, { value: 'treg', label: 'Treg' }] },
  { platform: 'youtube', label: 'YouTube', options: [{ value: 'rss', label: 'RSS (miễn phí)' }, { value: 'treg', label: 'Treg' }] },
];
const MODULE_LABEL: Record<string, string> = { dream: 'Dream 100', radar: 'Radar' };
const PROVIDER_LABEL: Record<string, string> = { apify: 'Apify', treg: 'Treg' };

export function runSummary(r: ScanRun): string {
  const parts = [`quét ${r.scanned}/${r.channels} kênh`, `${r.new_videos} video mới`, `${r.outliers} video nổi bật`];
  if (r.failed) parts.push(`${r.failed} kênh lỗi`);
  if (r.skipped) parts.push(`${r.skipped} kênh chưa quét`);
  parts.push(`tính ${usdText(r.cost_usd)}${r.cost_unknown ? ` (${r.cost_unknown} lượt không báo chi phí, tính bằng số giữ trước)` : ''}`);
  return parts.join(', ');
}

export function ScanPanel({ scan, onChange }: { scan: FetchState<ScanDto>; onChange: () => void }) {
  const s = scan.data;
  const [budget, setBudget] = useState('');
  const [reserve, setReserve] = useState('');
  const [tregBudget, setTregBudget] = useState('');
  const [threshold, setThreshold] = useState('');
  const [minViews, setMinViews] = useState('');
  const [minEng, setMinEng] = useState('');
  const [maxPerDay, setMaxPerDay] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!s) return;
    setBudget(String(s.settings.budgetUsd));
    setReserve(String(s.settings.reserveUsd));
    setTregBudget(String(s.settings.tregBudgetUsd));
    setThreshold(String(s.settings.threshold));
    setMinViews(String(s.settings.minViews));
    setMinEng(String(s.settings.minEngagementPct));
    setMaxPerDay(String(s.settings.maxPerDay));
  }, [s?.settings.budgetUsd, s?.settings.reserveUsd, s?.settings.tregBudgetUsd, s?.settings.threshold, s?.settings.minViews, s?.settings.minEngagementPct, s?.settings.maxPerDay]);
  useEffect(() => {
    if (!s?.running) return;
    const id = setInterval(scan.refresh, 4000);
    return () => clearInterval(id);
  }, [s?.running]);
  if (!s) return null;

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    try {
      await apiPut('/api/m/dream/scan/settings', patch);
      scan.refresh();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa lưu được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function runNow() {
    setBusy(true);
    try {
      await apiPost('/api/m/dream/scan/run');
      pushToast({ tone: 'success', title: 'Đang quét các kênh', description: 'Video nổi bật sẽ được tải, đo và gắn nhãn sau khi quét xong.' });
      scan.refresh();
      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa quét được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const dreamOf = (provider: string) => s.spend.lines.filter((l) => l.module === 'dream' && l.provider === provider).reduce((a, l) => a + l.usd, 0);
  const dream = dreamOf('apify');
  const dreamTreg = dreamOf('treg');
  const others = s.spend.lines.filter((l) => l.module !== 'dream');
  const needBudget = s.settings.enabled && s.channels.needApify > 0 && s.settings.budgetUsd <= 0;
  const noToken = s.settings.enabled && s.channels.needApify > 0 && s.apify.tokens === 0;
  const usesTreg = s.treg.chosen.length > 0;
  const needTregBudget = s.settings.enabled && s.channels.needTreg > 0 && s.settings.tregBudgetUsd <= 0;
  const readVia = SOURCE_CHOICES.map((c) => `${c.label} qua ${c.options.find((o) => o.value === s.settings.sources[c.platform])?.label ?? ''}`).join(', ');
  return (
    <section className="flex min-w-0 flex-col gap-4 border-t pt-6" aria-label="Lịch quét">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-[15px] font-semibold">Lịch quét</h2>
        <Label className="flex items-center gap-2 text-sm">
          <Switch checked={s.settings.enabled} disabled={busy} onCheckedChange={(checked) => void save({ enabled: checked })} />
          <span>Quét mỗi ngày lúc {String(s.settings.hour).padStart(2, '0')}:00</span>
        </Label>
      </div>
      <p className="m-0 text-sm text-muted-foreground">
        {s.settings.enabled
          ? `Mỗi sáng quét ${s.channels.active} kênh đang theo dõi (máy tắt lúc đó thì quét bù khi mở lại trong 6 giờ). Đọc ${readVia}, Facebook qua Apify.`
          : 'Đang tắt: máy không quét kênh nào và không tốn tiền Apify hay Treg. Bạn vẫn dán link video tay ở trang Video nổi bật.'}
      </p>

      <div className="flex flex-wrap items-end gap-x-5 gap-y-3 text-sm" aria-label="Nguồn dữ liệu">
        {SOURCE_CHOICES.map((c) => (
          <Label key={c.platform} className="grid min-w-0 flex-1 gap-2">
            <span className="text-[12px] text-muted-foreground">Đọc kênh {c.label} qua</span>
            <NativeSelect
              
              value={s.settings.sources[c.platform]}
              disabled={busy}
              onChange={(e) => void save({ sources: { [c.platform]: (e.target as HTMLSelectElement).value } })}
            >
              {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </NativeSelect>
          </Label>
        ))}
        {usesTreg && (
          <Label className="grid min-w-0 flex-1 gap-2">
            <span className="text-[12px] text-muted-foreground">Ngân sách Treg mỗi tháng (USD)</span>
            <Input className="w-full sm:w-36" inputMode="decimal" value={tregBudget} onInput={(e) => setTregBudget((e.target as HTMLInputElement).value)} onBlur={() => tregBudget !== String(s.settings.tregBudgetUsd) && void save({ tregBudgetUsd: Number(tregBudget.replace(',', '.')) })} />
          </Label>
        )}
      </div>
      {usesTreg && s.treg.reason && (
        <p className="m-0 text-sm text-foreground" role="alert">
          Bạn chọn đọc {s.treg.chosen.map((p) => SOURCE_CHOICES.find((c) => c.platform === p)?.label ?? p).join(', ')} qua Treg, nhưng Dream 100 chưa dùng được Treg: {s.treg.reason}{' '}
          Các kênh đó sẽ chờ, không chuyển sang Apify.{' '}
          <a href={s.treg.link} className="underline text-[var(--color-accent)]">Mở Kết nối › Treg</a>
        </p>
      )}
      {usesTreg && (
        <p className="m-0 text-xs text-muted-foreground">
          Treg tính tiền theo lượt gọi (khoảng 0,0005–0,002 USD một kênh mỗi lần quét). Mỗi lượt giữ trước 0,01 USD trong ngân sách Treg của Dream 100 và Treg không được tính quá số đó; trần chi ngày, tháng ở Kết nối › Treg vẫn áp dụng. YouTube qua Treg chỉ có lượt xem và ngày đăng gần đúng.
        </p>
      )}
      {needTregBudget && <p className="m-0 text-sm text-foreground">Chưa đặt ngân sách Treg: {s.channels.needTreg} kênh đọc qua Treg sẽ chưa được quét.</p>}

      <div className="flex flex-wrap items-end gap-x-5 gap-y-3 text-sm">
        <Label className="grid min-w-0 flex-1 gap-2">
          <span className="text-[12px] text-muted-foreground">Ngân sách Apify mỗi tháng (USD)</span>
          <Input className="w-full sm:w-36" inputMode="decimal" value={budget} onInput={(e) => setBudget((e.target as HTMLInputElement).value)} onBlur={() => budget !== String(s.settings.budgetUsd) && void save({ budgetUsd: Number(budget.replace(',', '.')) })} />
        </Label>
        <Label className="grid min-w-0 flex-1 gap-2">
          <span className="text-[12px] text-muted-foreground">Giữ trước mỗi lượt (USD)</span>
          <Input className="w-full sm:w-36" inputMode="decimal" value={reserve} onInput={(e) => setReserve((e.target as HTMLInputElement).value)} onBlur={() => reserve !== String(s.settings.reserveUsd) && void save({ reserveUsd: Number(reserve.replace(',', '.')) })} />
        </Label>
        <Label className="grid min-w-0 flex-1 gap-2">
          <span className="text-[12px] text-muted-foreground">Video nổi bật khi gấp (lần trung vị)</span>
          <Input className="w-full sm:w-36" inputMode="decimal" value={threshold} onInput={(e) => setThreshold((e.target as HTMLInputElement).value)} onBlur={() => threshold !== String(s.settings.threshold) && void save({ threshold: Number(threshold.replace(',', '.')) })} />
        </Label>
        <Label className="grid min-w-0 flex-1 gap-2">
          <span className="text-[12px] text-muted-foreground">Lượt xem tối thiểu</span>
          <Input className="w-full sm:w-36" inputMode="numeric" value={minViews} onInput={(e) => setMinViews((e.target as HTMLInputElement).value)} onBlur={() => minViews !== String(s.settings.minViews) && void save({ minViews: Number(minViews.replace(/[.,\s]/g, '')) })} />
        </Label>
        <Label className="grid min-w-0 flex-1 gap-2">
          <span className="text-[12px] text-muted-foreground">Tương tác tối thiểu (%, 0 = không xét)</span>
          <Input className="w-full sm:w-36" inputMode="decimal" value={minEng} onInput={(e) => setMinEng((e.target as HTMLInputElement).value)} onBlur={() => minEng !== String(s.settings.minEngagementPct) && void save({ minEngagementPct: Number(minEng.replace(',', '.')) })} />
        </Label>
        <Label className="grid min-w-0 flex-1 gap-2">
          <span className="text-[12px] text-muted-foreground">Mổ xẻ tối đa mỗi ngày</span>
          <Input className="w-full sm:w-36" inputMode="numeric" value={maxPerDay} onInput={(e) => setMaxPerDay((e.target as HTMLInputElement).value)} onBlur={() => maxPerDay !== String(s.settings.maxPerDay) && void save({ maxPerDay: Number(maxPerDay) })} />
        </Label>
        <Button type="button"  disabled={busy || s.running || (s.run !== null && s.run.status !== 'interrupted' && s.run.status !== 'failed')} onClick={() => void runNow()}>
          {s.running ? 'Đang quét…' : 'Quét ngay'}
        </Button>
      </div>
      <p className="m-0 text-xs text-muted-foreground">
        Trước mỗi lượt chạy Apify, máy giữ số tiền "giữ trước" trong ngân sách và báo Apify không tính quá số đó. Apify không báo chi phí thì tính bằng số giữ trước, không tính 0. Chạm ngân sách thì dừng quét và báo bạn. Giá mỗi actor do Apify đặt: xem trên trang Apify.
      </p>
      {needBudget && <p className="m-0 text-sm text-foreground">Chưa đặt ngân sách Apify: {s.channels.needApify} kênh đọc qua Apify sẽ chưa được quét.</p>}
      {noToken && <p className="m-0 text-sm text-foreground">Chưa có Apify token. Thêm ở Kết nối › Apify.</p>}

      <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm">
        <span>
          <b>Hôm nay:</b>{' '}
          {s.run ? `${RUN_STATUS[s.run.status]}, ${runSummary(s.run)}.` : s.settings.enabled ? 'chưa quét.' : 'không quét (đang tắt).'}
        </span>
        {s.run?.log && (
          <ul className="m-0 flex flex-col gap-0.5 pl-4 text-xs text-muted-foreground">
            {s.run.log.split('\n').slice(0, 8).map((l) => <li key={l}>{l}</li>)}
          </ul>
        )}
        <span>
          <b>Tháng {s.spend.month.slice(5)}:</b> Dream 100 đã tính {usdText(dream)}
          {s.settings.budgetUsd > 0 ? ` trên ngân sách ${usdText(s.settings.budgetUsd)}` : ''}
          {(usesTreg || dreamTreg > 0) && ` cho Apify, ${usdText(dreamTreg)}${s.settings.tregBudgetUsd > 0 ? ` trên ngân sách ${usdText(s.settings.tregBudgetUsd)}` : ''} cho Treg`}
          {others.length > 0 && `; ${others.map((l) => `${MODULE_LABEL[l.module] ?? l.module} (${PROVIDER_LABEL[l.provider] ?? l.provider}) ${usdText(l.usd)}`).join(', ')}`}
          {`; cả app ${usdText(s.spend.totalUsd)}`}
          {s.spend.unknown > 0 ? `, trong đó ${num(s.spend.unknown)} lượt không có số chi phí nên tính bằng số giữ trước` : ''}.
        </span>
        {s.runs.length > 1 && (
          <span className="text-xs text-muted-foreground">
            Các ngày trước: {s.runs.filter((r) => r.day !== s.today).slice(0, 5).map((r) => `${r.day.slice(8)}/${r.day.slice(5, 7)} ${RUN_STATUS[r.status]} (${r.outliers} nổi bật)`).join(' · ')}
          </span>
        )}
        {s.run?.finished_at && <span className="text-[12px] text-muted-foreground">Xong lúc {dateTime(s.run.finished_at)}</span>}
      </div>
    </section>
  );
}
