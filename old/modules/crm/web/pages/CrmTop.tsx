import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { Link } from 'wouter-preact';
import { PageState } from '@/components/PageState';
import { errorText } from '@/lib/api';
import { useEvents } from '@/lib/sse';
import { pushToast } from '@/lib/toasts';
import { CrmShell, PATH_ALL, pathOfCustomer } from '../components/CrmShell';
import { crmApi } from '../lib/client';
import { CRM_CHANGED, decimal, vnd } from '../lib/money';
import type { CrmApi, TopDto, Weights } from '../lib/types';
import { useCrmStatus } from '../lib/useCrm';

type Row = TopDto['rows'][number];

const BTN = 'control-button !h-11 !px-3.5 !text-[13px] !font-semibold';
const PRIMARY = `${BTN} !border-[var(--color-accent)] !bg-[var(--color-accent)] !text-[var(--color-on-accent)]`;
const RANK_CHIP: Record<string, string> = {
  A: 'bg-[rgba(70,194,138,0.2)] text-[var(--color-status-done)]',
  B: 'bg-[var(--color-accent-soft)] text-[var(--color-accent-hover)]',
  C: 'bg-[rgba(255,255,255,0.07)] text-[var(--color-control-text)]',
};
const BAR: Record<string, string> = { A: 'bg-[var(--color-status-done)]', B: 'bg-[var(--color-accent)]', C: 'bg-[var(--color-text-faint)]' };
const WEIGHT_LABEL: Record<keyof Weights, string> = { revenue: 'Doanh thu', onTime: 'Trả đúng hạn', referral: 'Giới thiệu', ease: 'Dễ phục vụ' };
const GRID = { gridTemplateColumns: '0.5fr 2fr 1fr 1fr 1fr 1fr 1.6fr' };

/** Khách tốt nhất: ranking of the customers who bought, what group A has in common, who looks like them. */
export function CrmTop({ api = crmApi }: { api?: CrmApi }) {
  const status = useCrmStatus(api);
  const [top, setTop] = useState<TopDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const [editing, setEditing] = useState(false);
  const reload = useCallback(() => setN((x) => x + 1), []);

  useEffect(() => {
    let live = true;
    api.top().then((t) => { if (live) { setTop(t); setError(null); } }).catch((e) => { if (live) setError(errorText(e)); });
    return () => { live = false; };
  }, [api, n]);
  useEvents(['custom'], useCallback((e) => { if ((e as { name?: string }).name === CRM_CHANGED) reload(); }, [reload]));

  const aside = (
    <>
      <span class="text-[13px] text-[var(--color-text-muted)]">Tìm ra 20% khách đáng giữ nhất, rồi đi tìm thêm người giống họ.</span>
      {top && top.orderCount > 0 && (
        <Button variant="outline" type="button" className={`${BTN} ml-auto`} aria-expanded={editing} onClick={() => setEditing((v) => !v)} data-testid="crm-edit-weights">Sửa tiêu chí</Button>
      )}
    </>
  );

  return (
    <CrmShell current="top" status={status} aside={aside}>
      <main class="flex flex-1 flex-col gap-5 px-4 py-4 md:px-6 md:py-5">
        {error && <PageState error={error} />}
        {!top && !error && <PageState loading />}
        {top && top.orderCount === 0 && <NoOrders />}
        {top && top.orderCount > 0 && (
          <>
            {editing && <WeightsForm api={api} weights={top.weights} onSaved={() => { setEditing(false); reload(); }} />}
            <div class="flex flex-wrap items-start gap-5">
              <Ranking top={top} />
              <div class="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
                <Traits top={top} />
                <Portrait api={api} top={top} onDone={reload} />
              </div>
            </div>
          </>
        )}
      </main>
    </CrmShell>
  );
}

function NoOrders() {
  return (
    <Card className="card flex max-w-[640px] flex-col gap-3 !px-5 !py-5" data-testid="crm-top-empty">
      <h2 class="m-0 text-[17px] font-semibold">Chưa có đơn hàng nào</h2>
      <p class="m-0 text-[var(--color-control-text)]">
        Xếp hạng tính từ đơn hàng bạn ghi nhận: doanh thu, trả đúng hạn, khách do họ giới thiệu, và điểm dễ phục vụ do bạn chấm. Chưa có đơn thì chưa có gì để xếp, nên màn này chưa hiện con số nào.
      </p>
      <ol class="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-[14px]">
        <li>Mở hồ sơ một khách đã mua (trong Tất cả khách hoặc Giai đoạn).</li>
        <li>Bấm <strong>Ghi nhận đơn</strong>, điền số tiền, ngày đặt, hạn trả và ngày trả nếu có.</li>
        <li>Chấm <strong>Dễ phục vụ</strong> từ 0 đến 10 trên hồ sơ đó.</li>
      </ol>
      <div><Link href={PATH_ALL} class={PRIMARY}>Mở Tất cả khách</Link></div>
    </Card>
  );
}

function Ranking({ top }: { top: TopDto }) {
  const ranked = top.rows.filter((r) => r.rank);
  const w = top.weights;
  return (
    <Card aria-labelledby="xep-hang" className="card min-w-0 flex-[2_1_560px] overflow-hidden !p-0" data-testid="crm-ranking">
      <div class="flex flex-wrap items-center gap-2.5 border-b border-[var(--color-border)] px-5 py-3.5">
        <h2 id="xep-hang" class="m-0 text-[16px] font-semibold">Xếp hạng khách đã mua</h2>
        <span class="text-[13px] text-[var(--color-text-muted)]">
          {ranked.length} khách được xếp · A là 20% đứng đầu, B là 30% kế tiếp{top.unranked ? ` · ${top.unranked} khách còn thiếu điểm dễ phục vụ` : ''}
        </span>
      </div>
      <div class="overflow-x-auto">
        <Table role="table" aria-label="Xếp hạng khách đã mua" className="min-w-[640px]">
          <TableHeader><TableRow role="row" className="text-xs" >
            <TableHead role="columnheader">Hạng</TableHead>
            <TableHead role="columnheader">Khách</TableHead>
            <TableHead role="columnheader" className="text-right">Doanh thu<br />×{w.revenue}</TableHead>
            <TableHead role="columnheader" className="text-right">Trả đúng hạn<br />×{w.onTime}</TableHead>
            <TableHead role="columnheader" className="text-right">Giới thiệu<br />×{w.referral}</TableHead>
            <TableHead role="columnheader" className="text-right">Dễ phục vụ<br />×{w.ease}</TableHead>
            <TableHead role="columnheader">Điểm / 10</TableHead>
          </TableRow></TableHeader><TableBody>
          {top.rows.map((r) => <RankRow key={r.id} r={r} referralsKnown={top.referralsKnown} />)}
        </TableBody></Table>
      </div>
      <p class="m-0 px-5 py-3 text-[13px] text-[var(--color-text-muted)]">
        Mỗi tiêu chí chấm 0 đến 10. Doanh thu và trả đúng hạn tự tính từ đơn hàng; giới thiệu đếm số khách có <code>gioi_thieu_boi</code> trỏ tới khách này trong ghi chú; dễ phục vụ do bạn chấm trên hồ sơ.
        {!top.referralsKnown && ' Chưa chọn thư mục ghi chú nên chưa đếm được giới thiệu (tính là 0).'}
      </p>
    </Card>
  );
}

function RankRow({ r, referralsKnown }: { r: Row; referralsKnown: boolean }) {
  const rank = r.rank ?? '';
  return (
    <TableRow role="row" data-testid="crm-rank-row" data-rank={rank} className={`border-b border-border ${rank === 'A' ? 'bg-[rgba(70,194,138,0.06)]' : ''}`} >
      <TableCell role="cell">
        {r.rank
          ? <span class={`inline-flex h-[26px] min-w-[26px] items-center justify-center rounded-lg text-[13px] font-bold ${RANK_CHIP[r.rank]}`}>{r.rank}</span>
          : <span class="text-[var(--color-text-faint)]">—</span>}
      </TableCell>
      <TableCell role="cell" className="flex min-w-0 flex-col">
        <Link href={pathOfCustomer(r.id)} class="truncate font-semibold !text-[var(--color-text)]">{r.ten}</Link>
        <span class="truncate text-[12px] text-[var(--color-text-muted)]">{r.orderCount} đơn · {vnd(r.revenueTotal)}{r.lateCount ? ` · trễ ${r.lateCount}` : ''}</span>
      </TableCell>
      <TableCell role="cell" className="text-right tabular-nums">{decimal(r.revenue)}</TableCell>
      <TableCell role="cell" className="text-right tabular-nums">{decimal(r.onTime)}</TableCell>
      <TableCell role="cell" className="text-right tabular-nums" title={referralsKnown ? undefined : 'Chưa đếm được: chưa chọn thư mục ghi chú'}>{referralsKnown ? decimal(r.referral) : '?'}</TableCell>
      <TableCell role="cell" className="text-right tabular-nums">{r.ease === null ? <span class="text-[12px] text-[var(--color-warning)]">chưa chấm</span> : decimal(r.ease)}</TableCell>
      <TableCell role="cell" className="flex items-center gap-2.5">
        {r.total === null
          ? <span class="text-[12px] text-[var(--color-text-muted)]" data-testid="crm-rank-missing">thiếu 1 tiêu chí</span>
          : (
            <>
              <span aria-hidden="true" class="flex h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]"><span class={`rounded-full ${BAR[rank]}`} style={{ width: `${Math.round(r.total * 10)}%` }} /></span>
              <span class="w-[34px] text-right font-semibold tabular-nums">{decimal(r.total)}</span>
            </>
          )}
      </TableCell>
    </TableRow>
  );
}

function Share({ label, x, of, tone }: { label: string; x: number; of: number; tone: string }) {
  return (
    <div class="flex items-center gap-2 text-[12px] text-[var(--color-text-muted)]">
      <span class="w-[62px] flex-none">{label}</span>
      <span aria-hidden="true" class="flex h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--color-border)]"><span class={`rounded-full ${tone}`} style={{ width: `${of ? Math.round((x / of) * 100) : 0}%` }} /></span>
      <span class="w-[38px] flex-none text-right tabular-nums">{x}/{of}</span>
    </div>
  );
}

function Traits({ top }: { top: TopDto }) {
  return (
    <Card aria-labelledby="diem-chung" className="card flex flex-col gap-3 !px-5 !py-4" data-testid="crm-traits">
      <div class="flex flex-col gap-0.5">
        <h2 id="diem-chung" class="m-0 text-[16px] font-semibold">Điểm chung của nhóm A</h2>
        <span class="text-[13px] text-[var(--color-text-muted)]">So {top.sizeA} khách hạng A với {top.sizeRest} khách hạng B, C. Chỉ đếm điều dữ liệu có: thẻ, nguồn, được giới thiệu.</span>
      </div>
      {top.traits.length === 0 && <p class="m-0 text-[13px] text-[var(--color-text-muted)]" data-testid="crm-traits-reason">{top.traitsReason ?? 'Chưa có điểm chung rõ.'}</p>}
      {top.traits.map((t, i) => (
        <div key={`${t.source}-${i}`} class="flex flex-col gap-1.5" data-testid="crm-trait">
          <span class="font-semibold">{t.text}{t.source === 'bot' && <span class="ml-2 text-[12px] font-normal text-[var(--color-text-muted)]">bot đề xuất, máy đếm lại</span>}</span>
          <Share label="Nhóm A" x={t.a} of={top.sizeA} tone="bg-[var(--color-status-done)]" />
          <Share label="Còn lại" x={t.b} of={top.sizeRest} tone="bg-[var(--color-text-faint)]" />
        </div>
      ))}
      {top.hypothesis && <span class="text-[13px] text-[var(--color-warning)]" data-testid="crm-hypothesis">{top.hypothesis}</span>}
    </Card>
  );
}

function Portrait({ api, top, onDone }: { api: CrmApi; top: TopDto; onDone: () => void }) {
  const [busy, setBusy] = useState<'note' | 'bot' | null>(null);
  const [bot, setBot] = useState<string>(top.defaultBot ?? top.bots[0]?.id ?? '');
  async function run(withBot: boolean) {
    if (busy) return;
    setBusy(withBot ? 'bot' : 'note');
    try {
      const r = await api.refreshPortrait(withBot ? bot || null : null);
      if (r.botError) pushToast({ tone: 'error', title: 'Bot chưa tìm thêm được điểm chung', description: r.botError });
      else pushToast({ tone: 'success', title: r.path ? `Đã cập nhật ${r.path}` : 'Đã cập nhật chân dung' });
      onDone();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa cập nhật được chân dung', description: errorText(e) });
    } finally {
      setBusy(null);
    }
  }
  return (
    <Card aria-labelledby="chan-dung" className="card flex flex-col gap-2.5 !border-[rgba(70,194,138,0.4)] !px-5 !py-4" data-testid="crm-portrait">
      <h2 id="chan-dung" class="m-0 text-[16px] font-semibold">Chân dung khách tốt nhất</h2>
      <span class="font-[var(--font-mono)] text-[12px] text-[var(--color-text-muted)]">{top.portraitPath ?? (top.folderConfigured ? 'Chưa ghi ghi chú chân dung' : 'Chưa chọn thư mục ghi chú')}</span>
      <div class="flex flex-col gap-1 border-t border-[var(--color-border)] pt-2.5">
        <span class="text-[12px] font-semibold uppercase text-[var(--color-text-muted)]">
          {top.lookalikes.length ? `Đang có ${top.lookalikes.length} khách chưa mua giống nhóm này` : 'Chưa có khách chưa mua nào giống nhóm này'}
        </span>
        {top.lookalikes.map((m) => (
          <Link key={m.id} href={pathOfCustomer(m.id)} class="flex min-h-[44px] items-center gap-2 !text-[var(--color-text)]" data-testid="crm-lookalike">
            <span class="flex-1 font-semibold">{m.ten}</span>
            <span class="text-[13px] text-[var(--color-status-done)]">giống {m.matched}/{m.of}</span>
          </Link>
        ))}
      </div>
      <div class="flex flex-wrap items-center gap-2 pt-1">
        <Button variant="default" type="button" className={PRIMARY} disabled={!!busy || !top.folderConfigured} onClick={() => void run(false)} data-testid="crm-portrait-write">{busy === 'note' ? 'Đang ghi…' : 'Cập nhật chân dung'}</Button>
        {top.bots.length > 0 && top.sizeA > 0 && (
          <>
            <NativeSelect className="field !h-11 !w-auto" aria-label="Bot đọc ghi chú khách" value={bot} onChange={(e) => setBot((e.target as HTMLSelectElement).value)}>
              {top.bots.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </NativeSelect>
            <Button variant="outline" type="button" className={BTN} disabled={!!busy || !bot} onClick={() => void run(true)} data-testid="crm-portrait-bot">{busy === 'bot' ? 'Bot đang đọc…' : 'Nhờ bot tìm thêm điểm chung'}</Button>
          </>
        )}
      </div>
      <span class="text-[12px] text-[var(--color-text-muted)]">Bot chỉ đọc thẻ, nguồn và phần “Khách cần gì”. Máy kiểm từng khách bot nêu và tự đếm lại, không dùng con số bot tự đưa.</span>
    </Card>
  );
}

function WeightsForm({ api, weights, onSaved }: { api: CrmApi; weights: Weights; onSaved: () => void }) {
  const [w, setW] = useState<Weights>(weights);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sum = w.revenue + w.onTime + w.referral + w.ease;
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      await api.setWeights(w);
      pushToast({ tone: 'success', title: 'Đã lưu tiêu chí, xếp hạng tính lại' });
      onSaved();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card aria-label="Sửa tiêu chí" className="card flex flex-col gap-3 !px-5 !py-4" data-testid="crm-weights">
      <h2 class="m-0 text-[15px] font-semibold">Trọng số của từng tiêu chí</h2>
      <div class="flex flex-wrap gap-3">
        {(Object.keys(WEIGHT_LABEL) as Array<keyof Weights>).map((k) => (
          <Label key={k} className="flex flex-col gap-1 text-[13px]">
            <span class="text-[var(--color-text-muted)]">{WEIGHT_LABEL[k]}</span>
            <Input
              type="number" min={0} max={100} step={1} inputMode="numeric" className="field !h-11 !w-[110px]" value={w[k]} data-testid={`crm-weight-${k}`}
              onInput={(e) => { const v = Number((e.target as HTMLInputElement).value); setW((cur) => ({ ...cur, [k]: Number.isFinite(v) ? Math.round(v) : 0 })); }}
            />
          </Label>
        ))}
      </div>
      <span class={`text-[13px] ${sum === 100 ? 'text-[var(--color-text-muted)]' : 'text-[var(--color-warning)]'}`} data-testid="crm-weight-sum">Tổng: {sum}{sum === 100 ? '' : ' (phải bằng 100)'}</span>
      {err && <span role="alert" class="text-[13px] text-[var(--color-danger)]">{err}</span>}
      <div><Button variant="default" type="button" className={PRIMARY} disabled={busy || sum !== 100} onClick={() => void save()} data-testid="crm-weight-save">Lưu</Button></div>
    </Card>
  );
}
