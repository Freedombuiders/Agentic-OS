// Header of the Theo dõi chuyên gia pages: title, the three sections, today's run and the "Quét ngay" button, and
// what is missing before a scan can read everything (Treg not allowed, no budget, no GitHub token).
import { useState } from 'preact/hooks';
import { Link } from 'wouter-preact';
import { apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch, type FetchState } from '@/lib/useFetch';
import { BTN_PRIMARY, MUTED, RUN_LABEL, type Overview } from './lib';

const SEG = 'inline-flex items-center min-h-[36px] px-3 rounded-md text-[13px] font-semibold no-underline';
const SEG_ON = 'bg-[var(--color-accent)] text-[var(--color-on-accent)]';
const SEG_OFF = 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]';

export type Section = 'report' | 'people' | 'posts';
const SECTIONS: [Section, string, string][] = [
  ['report', '/m/experts', 'Báo cáo'],
  ['people', '/m/experts/people', 'Chuyên gia'],
  ['posts', '/m/experts/posts', 'Bài nổi bật'],
];

export const useOverview = (): FetchState<Overview> => useFetch<Overview>('/api/m/experts/overview');

export function Header({ active, overview, onRan }: { active: Section; overview: FetchState<Overview>; onRan?: () => void }) {
  const [busy, setBusy] = useState(false);
  const o = overview.data;

  async function run() {
    setBusy(true);
    try {
      await apiPost('/api/m/experts/scan/run');
      pushToast({ tone: 'success', title: 'Đã bắt đầu quét', description: 'Xong lượt quét thì bot viết báo cáo. Có thể mất vài phút.' });
      overview.refresh();
      onRan?.();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa quét được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const missing: string[] = [];
  if (o) {
    if (!o.treg.ok) missing.push(`X${o.settings.reddit === 'treg' ? ' và Reddit' : ''} đọc qua Treg: ${o.treg.reason ?? 'chưa dùng được'}`);
    else if (o.settings.tregBudgetUsd <= 0) missing.push('Chưa đặt ngân sách Treg mỗi tháng trong cài đặt của module, nên chưa đọc được X.');
    if (!o.githubToken && o.people > 15) missing.push('Hơn 15 chuyên gia mà chưa có GitHub token: GitHub có thể hết 60 lượt/giờ.');
    if (!o.agent) missing.push('Chưa có bot nào để viết báo cáo.');
  }

  return (
    <header class="mb-4 flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <h1 class="m-0 text-[20px] font-bold">Theo dõi chuyên gia</h1>
        <nav aria-label="Các phần của Theo dõi chuyên gia" class="flex flex-wrap gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-1">
          {SECTIONS.map(([key, href, label]) => (
            <Link key={key} href={href} class={`${SEG} ${active === key ? SEG_ON : SEG_OFF}`} aria-current={active === key ? 'page' : undefined}>{label}</Link>
          ))}
        </nav>
        <div class="ml-auto flex flex-wrap items-center gap-3">
          {o && (
            <span class={MUTED}>
              {o.settings.enabled ? `Quét lúc ${o.settings.hour}:00 mỗi sáng` : 'Lịch quét đang tắt'}
              {o.today ? ` · Hôm nay: ${RUN_LABEL[o.today.status]}` : ''}
              {` · Treg tháng này ${o.treg.spentUsd.toFixed(3)} USD`}
            </span>
          )}
          <button type="button" class={BTN_PRIMARY} disabled={busy || !o || o.running || o.people === 0} onClick={() => void run()}>
            {o?.running ? 'Đang quét…' : 'Quét ngay'}
          </button>
        </div>
      </div>
      {missing.length > 0 && (
        <ul class="m-0 flex flex-col gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] px-4 py-3 pl-8 text-[13px]">
          {missing.map((m) => <li key={m}>{m}</li>)}
          {o && !o.treg.ok && <li><a href={o.treg.link}>Mở Kết nối › Treg</a> và ghi <code>experts</code> vào ô Module được dùng Treg.</li>}
        </ul>
      )}
    </header>
  );
}
