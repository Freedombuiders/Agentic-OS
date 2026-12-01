// Quảng cáo › Tổng quan for one ad account: eight numbers, spend per day, the month's budget pace and the
// campaigns table. Recommendations are only labelled here; acting on them happens in Quản lý.
import { useState } from 'preact/hooks';
import { fmtDec, fmtInt, fmtMoney, fmtPct, type AdAccountDto, type AdsDashboardDto } from '@modules/ads/web/lib/fbstudio';
import { Card, KpiTile } from '@modules/ads/web/components/fb/common';
import { DailyBars } from '@/components/fb/charts/DailyBars';
import { BAD, GOOD, SERIES, TRACK, WARN, dayLabel, deltaLabel, finite, toneColor, type Tone } from '@/components/fb/charts/chart-utils';
import { ACTION_META, RESULT_META, moneyAxis, pctChange, statusLabel } from './adsMeta';

function vsPrev(cur: number | null, prev: number | null, goodWhen: 'up' | 'down' | 'none'): { text: string; tone: Tone } {
  if (prev === 0 && finite(cur) && cur > 0) return { text: 'Kỳ trước chưa chạy', tone: 'neutral' };
  const d = deltaLabel(pctChange(cur, prev), 'pct');
  if (!d) return { text: 'Chưa có kỳ trước để so', tone: 'neutral' };
  const tone: Tone = goodWhen === 'none' || d.sign === 0 ? 'neutral' : (d.sign > 0) === (goodWhen === 'up') ? 'good' : 'bad';
  return { text: `${d.text} so với kỳ trước`, tone };
}

function Note({ v }: { v: { text: string; tone: Tone } }) {
  return <span style={{ color: v.tone === 'neutral' ? 'var(--color-text-muted)' : toneColor(v.tone) }}>{v.text}</span>;
}

/** "thấp hơn 25%" / "cao hơn 73%" against the target, coloured. */
function vsTarget(cpa: number | null, target: number | null, results: number): { text: string; color: string } {
  if (!finite(target) || target <= 0) return { text: '–', color: 'var(--color-text-muted)' };
  if (results === 0 || !finite(cpa)) return { text: `Chưa có kết quả`, color: WARN };
  const pct = Math.round(((cpa - target) / target) * 100);
  if (pct === 0) return { text: 'Đúng mục tiêu', color: GOOD };
  return pct < 0 ? { text: `▼ thấp hơn ${-pct}%`, color: GOOD } : { text: `▲ cao hơn ${pct}%`, color: BAD };
}

export function AdsSummary({ dto, account, days, onOpenManage }: {
  dto: AdsDashboardDto;
  account: AdAccountDto;
  days: number;
  onOpenManage: () => void;
}) {
  const [hd, setHd] = useState<number | null>(null);
  const cur = account.currency;
  const r = RESULT_META[account.resultType];
  const k = dto.kpis;
  const target = account.targetCpa;
  const open = dto.queue.filter((q) => q.state === 'open').length;

  const cpaGap = finite(target) && finite(k.cpa) && target > 0 ? Math.round((k.cpa / target - 1) * 100) : null;
  const cpaNote: { text: string; tone: Tone } = cpaGap === null
    ? vsPrev(k.cpa, k.cpaPrev, 'down')
    : cpaGap === 0 ? { text: 'Bằng mục tiêu', tone: 'good' }
      : cpaGap < 0 ? { text: `Thấp hơn mục tiêu ${-cpaGap}%`, tone: 'good' } : { text: `Cao hơn mục tiêu ${cpaGap}%`, tone: 'bad' };

  // Daily spend (14 days)
  const daily = dto.daily;
  const spendVals = daily.map((d) => d.spend);
  const avg = daily.length ? spendVals.reduce((s, v) => s + v, 0) / daily.length : 0;

  // Month pace
  const pace = k.pacing;
  const projected = pace && pace.elapsedPct > 0 ? k.spendMonth / (pace.elapsedPct / 100) : null;
  const left = finite(projected) && finite(account.monthlyBudget) ? account.monthlyBudget - projected : null;
  const month = Number(dto.range.to.slice(5, 7));

  const campaigns = dto.tree.filter((t) => t.level === 'campaign');

  return (
    <>
      <section aria-label="Chỉ số chính" class="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }}>
        <KpiTile label={`Chi tiêu ${days} ngày`} value={fmtMoney(k.spend, cur)} delta={<Note v={vsPrev(k.spend, k.spendPrev, 'none')} />} />
        <KpiTile label="Chi hôm nay (đến giờ)" value={fmtMoney(k.spendToday, cur)} delta={<span class="text-[var(--color-text-muted)]">Cập nhật mỗi giờ</span>} />
        <KpiTile label={r.name} value={fmtInt(k.results)} delta={<Note v={vsPrev(k.results, k.resultsPrev, 'up')} />} />
        <KpiTile label={`Giá mỗi ${r.noun}`} value={fmtMoney(k.cpa, cur)} delta={<Note v={cpaNote} />} />
        <KpiTile label="CTR link" value={fmtPct(k.ctr, 1)} delta={<span class="text-[var(--color-text-muted)]">Lượt bấm link chia lượt hiển thị</span>} />
        <KpiTile label="CPM" value={fmtMoney(k.cpm, cur)} delta={<span class="text-[var(--color-text-muted)]">Giá mỗi 1.000 lượt hiển thị</span>} />
        <KpiTile label="Tần suất" value={fmtDec(k.frequency, 1)} delta={<span class="text-[var(--color-text-muted)]">{finite(k.frequency) ? `Mỗi người thấy trung bình ${fmtDec(k.frequency, 1)} lần mỗi ngày` : 'Meta chưa trả số người tiếp cận'}</span>} />
        <KpiTile
          label="ROAS"
          value={finite(k.roas) ? fmtDec(k.roas, 2) : '–'}
          delta={finite(k.roas)
            ? <span class="text-[var(--color-text-muted)]">Doanh thu chia chi tiêu</span>
            : <span style={{ color: WARN }}>Chưa có giá trị mua hàng nên chưa tính được</span>}
        />
      </section>

      <div class="flex flex-wrap gap-4 items-stretch">
        <Card class="flex-[2_1_520px]" title="Chi tiêu mỗi ngày" aside={<span role="status" class="tabular-nums">{hd !== null && daily[hd] ? `${dayLabel(daily[hd].day)}: ${fmtMoney(daily[hd].spend, cur)}` : `Trung bình ${fmtMoney(avg, cur)} một ngày`}</span>}>
          {daily.length === 0 ? (
            <p class="m-0 text-[13px] text-[var(--color-text-muted)]">Chưa có số liệu theo ngày.</p>
          ) : (
            <DailyBars
              groupLabel={`Chi tiêu quảng cáo ${daily.length} ngày, trung bình ${fmtMoney(avg, cur)} một ngày`}
              height={130}
              values={spendVals}
              labels={daily.map((d) => dayLabel(d.day))}
              active={hd}
              onActive={setHd}
              formatAxis={(v) => moneyAxis(v, cur)}
              ariaOf={(i) => `${dayLabel(daily[i].day)}: chi ${fmtMoney(daily[i].spend, cur)}`}
            />
          )}
        </Card>

        <Card class="flex-[1_1_300px]" title={`Ngân sách tháng ${month}`}>
          <div class="flex flex-wrap items-baseline gap-2">
            <span class="text-[24px] font-semibold tabular-nums text-[var(--color-text)]">{fmtMoney(k.spendMonth, cur)}</span>
            {finite(account.monthlyBudget) && <span class="text-[var(--color-text-muted)]">trên {fmtMoney(account.monthlyBudget, cur)}</span>}
          </div>
          {pace ? (
            <>
              <div class="relative h-3 rounded" style={{ background: TRACK }} role="img" aria-label={`Đã chi ${fmtDec(pace.spentPct, 0)}% ngân sách tháng khi tháng đã qua ${fmtDec(pace.elapsedPct, 0)}%`}>
                <div class="h-3 rounded" style={{ width: `${Math.min(100, pace.spentPct)}%`, background: SERIES }} />
                <div class="absolute" title={`Hôm nay: tháng đã qua ${fmtDec(pace.elapsedPct, 0)}%`} style={{ left: `${Math.min(100, pace.elapsedPct)}%`, top: '-4px', width: '2px', height: '20px', background: 'var(--color-text)' }} />
              </div>
              <p class="m-0 text-[13px] text-[var(--color-text)]">
                Đã chi {fmtDec(pace.spentPct, 0)}%, tháng đã qua {fmtDec(pace.elapsedPct, 0)}%.
                {finite(left) && (left >= 0
                  ? ` Với nhịp này cuối tháng còn dư khoảng ${fmtMoney(left, cur)}.`
                  : ` Với nhịp này cuối tháng vượt khoảng ${fmtMoney(-left, cur)}.`)}
              </p>
            </>
          ) : (
            <p class="m-0 text-[13px] text-[var(--color-text-muted)]">Đặt ngân sách tháng ở “Quản lý” để theo dõi nhịp chi.</p>
          )}
          <button type="button" class="self-start min-h-11 font-semibold underline text-[var(--color-accent)] bg-transparent border-0 p-0 cursor-pointer" onClick={onOpenManage}>
            {open > 0 ? `Xem ${open} đề xuất đang chờ` : 'Mở Quản lý'}
          </button>
        </Card>
      </div>

      <section aria-labelledby="ads-campaigns-h" class="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden min-w-0">
        <div class="flex flex-wrap items-center gap-2.5 px-[16px] py-3 border-b border-[var(--color-border)]">
          <h2 id="ads-campaigns-h" class="m-0 text-[14px] font-semibold text-[var(--color-text)]">Chiến dịch</h2>
          <span class="ml-auto text-[12.5px] text-[var(--color-text-muted)]">
            {finite(target) ? `Giá mục tiêu: ${fmtMoney(target, cur)} cho một ${r.noun}` : 'Chưa đặt giá mục tiêu nên chưa có đề xuất'}
          </span>
        </div>
        {campaigns.length === 0 ? (
          <p class="m-0 px-[16px] py-3 text-[13px] text-[var(--color-text-muted)]">Chưa có chiến dịch nào chạy trong {days} ngày.</p>
        ) : (
          <div class="overflow-x-auto">
            <table class="w-full min-w-[1000px] text-[13px] border-collapse">
              <thead>
                <tr class="text-left text-[12px] text-[var(--color-text-muted)]">
                  <th class="px-[16px] py-2 font-semibold">Tên</th>
                  <th class="px-2 py-2 font-semibold">Trạng thái</th>
                  <th class="px-2 py-2 font-semibold text-right">Chi</th>
                  <th class="px-2 py-2 font-semibold text-right">Hôm nay</th>
                  <th class="px-2 py-2 font-semibold text-right">{r.noun.charAt(0).toUpperCase() + r.noun.slice(1)}</th>
                  <th class="px-2 py-2 font-semibold text-right">Giá mỗi {r.noun}</th>
                  <th class="px-2 py-2 font-semibold">So với mục tiêu</th>
                  <th class="px-2 py-2 font-semibold text-right">CTR</th>
                  <th class="px-2 py-2 font-semibold text-right">CPM</th>
                  <th class="px-2 py-2 font-semibold text-right">Tần suất</th>
                  <th class="px-[16px] py-2 font-semibold">Đề xuất</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => {
                  const st = statusLabel(c.status);
                  const vs = vsTarget(c.cpa, target, c.results);
                  const rec = c.recommendation ? ACTION_META[c.recommendation.action] : null;
                  return (
                    <tr key={c.id} class="border-t border-[var(--color-border)]">
                      <td class="px-[16px] py-2 font-semibold text-[var(--color-text)] max-w-[280px] truncate" title={c.name}>{c.name}</td>
                      <td class="px-2 py-2"><span class="whitespace-nowrap text-[12px] font-semibold px-2 py-0.5 rounded-full" style={{ background: st.warn ? 'var(--color-elevated)' : 'color-mix(in srgb, #22c55e 16%, transparent)', color: st.warn ? 'var(--color-text-muted)' : GOOD }}>{st.text}</span></td>
                      <td class="px-2 py-2 text-right tabular-nums">{fmtMoney(c.spend, cur)}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{fmtMoney(c.spendToday, cur)}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{fmtInt(c.results)}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{fmtMoney(c.cpa, cur)}</td>
                      <td class="px-2 py-2 whitespace-nowrap" style={{ color: vs.color }}>{vs.text}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{fmtPct(c.ctr, 1)}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{fmtMoney(c.cpm, cur)}</td>
                      <td class="px-2 py-2 text-right tabular-nums">{fmtDec(c.frequency, 1)}</td>
                      <td class="px-[16px] py-2">
                        {rec
                          ? <button type="button" title={c.recommendation!.reason} onClick={onOpenManage} class="whitespace-nowrap text-[12px] font-semibold px-2.5 py-0.5 rounded-full border-0 cursor-pointer" style={{ background: rec.bg, color: rec.fg }}>{rec.label}</button>
                          : <span class="text-[var(--color-text-muted)]">–</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
