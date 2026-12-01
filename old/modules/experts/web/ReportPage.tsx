// Báo cáo: the day's report (topics with a short-video idea, hook, format and the signals they come from), the list
// of earlier days, and every raw signal. Rendered from structured data, never from markdown or HTML.
import { useEffect, useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { Header, useOverview } from './Header';
import { BTN_SM, CARD, FORMAT_LABEL, MUTED, num, PLATFORM_LABEL, SIGNAL_LABEL, type Report, type Signal } from './lib';

export function ReportPage() {
  const overview = useOverview();
  const list = useFetch<{ items: { day: string; status: string; title: string | null }[] }>('/api/m/experts/reports');
  const [day, setDay] = useState<string | null>(null);
  const days = list.data?.items ?? [];
  const current = day ?? days[0]?.day ?? null;
  const report = useFetch<Report>(current ? `/api/m/experts/reports/${current}` : null);

  // refresh while a scan or a report is running
  useEffect(() => {
    if (!overview.data?.running && report.data?.status !== 'running') return;
    const t = setInterval(() => { overview.refresh(); list.refresh(); report.refresh(); }, 5000);
    return () => clearInterval(t);
  }, [overview.data?.running, report.data?.status]);

  return (
    <div class="flex flex-col gap-4">
      <Header active="report" overview={overview} onRan={() => list.refresh()} />
      {days.length > 1 && (
        <label class="flex items-center gap-2 text-[13px]">
          <span class="text-[var(--color-text-muted)]">Ngày</span>
          <select class="h-9 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-2 text-[13px]" value={current ?? ''} onChange={(e) => setDay((e.target as HTMLSelectElement).value)}>
            {days.map((d) => <option key={d.day} value={d.day}>{d.day}{d.title ? ` · ${d.title}` : ''}</option>)}
          </select>
        </label>
      )}
      {(list.loading || list.error || days.length === 0) && (
        <PageState
          loading={list.loading} error={list.error} empty={!list.loading && !list.error && days.length === 0}
          emptyTitle="Chưa có báo cáo"
          emptyDescription={overview.data?.people ? 'Bấm "Quét ngay" để có báo cáo đầu tiên.' : 'Thêm chuyên gia ở mục Chuyên gia, rồi bấm "Quét ngay".'}
        />
      )}
      {report.data && <ReportView r={report.data} dream={overview.data?.dream ?? false} onRerun={() => { report.refresh(); overview.refresh(); }} />}
    </div>
  );
}

function ReportView({ r, dream, onRerun }: { r: Report; dream: boolean; onRerun: () => void }) {
  const signals = r.data?.signals ?? [];
  const by = new Map(signals.map((s) => [s.id, s]));
  const answer = r.data?.answer ?? null;

  async function rerun() {
    try {
      await apiPost(`/api/m/experts/reports/${r.day}/rerun`);
      pushToast({ tone: 'success', title: 'Bot đang viết lại báo cáo' });
      onRerun();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa viết lại được', description: errorText(e) });
    }
  }

  if (r.status === 'running') return <section class={CARD}><p class={`m-0 ${MUTED}`}>Bot đang viết báo cáo ngày {r.day}…</p></section>;
  if (r.status === 'empty') return <section class={CARD}><h2 class="m-0 text-[16px] font-semibold">{r.title}</h2><p class={`m-0 ${MUTED}`}>Không có bài nào vượt trội, repo nào nhiều chuyên gia cùng star, hay repo mới trong 48 giờ.</p></section>;

  return (
    <>
      <section class={CARD}>
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="flex flex-col gap-1">
            <span class="text-[12px] text-[var(--color-text-faint)]">{r.day}{r.note_path ? ` · Second Brain: ${r.note_path}` : ''}</span>
            <h2 class="m-0 text-[18px] font-bold">{answer?.tieu_de ?? r.title}</h2>
          </div>
          <button type="button" class={BTN_SM} onClick={() => void rerun()}>Viết lại báo cáo</button>
        </div>
        {r.reason && <p class="m-0 text-[13px] text-[var(--color-warning,#b45309)]">{r.reason}</p>}
        {answer?.tom_tat && <p class="m-0 text-[14px] leading-relaxed">{answer.tom_tat}</p>}
      </section>

      {answer?.chu_de.map((t, i) => (
        <section key={t.ten} class={CARD}>
          <h3 class="m-0 text-[15px] font-semibold">{i + 1}. {t.ten}</h3>
          {t.vi_sao && <p class="m-0 text-[13.5px]">{t.vi_sao}</p>}
          <dl class="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            {t.y_tuong_video && <><dt class="text-[var(--color-text-muted)]">Ý tưởng video</dt><dd class="m-0">{t.y_tuong_video}</dd></>}
            {t.hook && <><dt class="text-[var(--color-text-muted)]">Câu mở đầu</dt><dd class="m-0 font-medium">“{t.hook}”</dd></>}
            <dt class="text-[var(--color-text-muted)]">Định dạng</dt><dd class="m-0">{FORMAT_LABEL[t.dinh_dang] ?? t.dinh_dang}</dd>
          </dl>
          <ul class="m-0 flex flex-col gap-1 pl-4 text-[13px]">
            {t.nguon.map((id) => by.get(id)).filter((s): s is Signal => !!s).map((s) => <SignalItem key={s.id} s={s} dream={dream} />)}
          </ul>
        </section>
      ))}

      {signals.length > 0 && (
        <section class={CARD}>
          <h3 class="m-0 text-[15px] font-semibold">Tất cả tín hiệu ({signals.length})</h3>
          <ul class="m-0 flex flex-col gap-1.5 pl-4 text-[13px]">
            {signals.map((s) => <SignalItem key={s.id} s={s} dream={dream} />)}
          </ul>
        </section>
      )}
    </>
  );
}

function SignalItem({ s, dream }: { s: Signal; dream: boolean }) {
  const [sent, setSent] = useState(false);
  async function send() {
    try {
      const r = await apiPost<{ queued: number; reason: string | null }>(`/api/m/experts/posts/${s.postId}/dream`);
      if (r.queued) { setSent(true); pushToast({ tone: 'success', title: 'Đã gửi sang Dream 100', description: 'Dream 100 tải video, đo nhịp cắt, đọc phụ đề rồi gắn nhãn.' }); }
      else pushToast({ tone: 'info', title: 'Không gửi', description: r.reason ?? '' });
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa gửi được', description: errorText(e) });
    }
  }
  const what = [s.title, s.text].filter(Boolean).join(' · ');
  return (
    <li>
      <a href={s.url} target="_blank" rel="noopener noreferrer" class="font-medium">{s.id} · {PLATFORM_LABEL[s.platform]} · {s.people.join(', ')}</a>
      <span class="text-[var(--color-text-muted)]"> · {SIGNAL_LABEL[s.type]}{s.ratio ? ` · gấp ${s.ratio} lần mức thường` : s.type === 'new_repo' && s.engagement !== null ? ` · ${num(s.engagement)} sao` : ''}</span>
      {what && <div class="text-[12.5px] text-[var(--color-text-muted)] line-clamp-2">{what}</div>}
      {s.postId && dream && (
        <button type="button" class={`${BTN_SM} mt-1`} disabled={sent} onClick={() => void send()}>{sent ? 'Đã gửi Dream 100' : 'Phân tích video bằng Dream 100'}</button>
      )}
    </li>
  );
}
