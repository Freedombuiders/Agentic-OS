// Bài nổi bật: posts that beat their author's usual numbers (newest day first), or the latest posts of everyone.
// A post can be sent to Dream 100, which downloads the video, measures its cuts, reads its subtitles and labels it.
import { useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { Header, useOverview } from './Header';
import { BTN_SM, CARD, dateTime, MUTED, num, PLATFORM_LABEL, type Post } from './lib';

export function PostsPage() {
  const overview = useOverview();
  const [mode, setMode] = useState<'outliers' | 'recent'>('outliers');
  const list = useFetch<{ items: Post[] }>(`/api/m/experts/posts?mode=${mode}`);
  const items = list.data?.items ?? [];
  const dream = overview.data?.dream ?? false;

  return (
    <div class="flex flex-col gap-4">
      <Header active="posts" overview={overview} onRan={() => list.refresh()} />
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class={BTN_SM} aria-pressed={mode === 'outliers'} disabled={mode === 'outliers'} onClick={() => setMode('outliers')}>Vượt trội</button>
        <button type="button" class={BTN_SM} aria-pressed={mode === 'recent'} disabled={mode === 'recent'} onClick={() => setMode('recent')}>Mới nhất</button>
        <span class={MUTED}>
          {mode === 'outliers'
            ? `Bài có tương tác gấp ${overview.data?.settings.threshold ?? 3} lần trở lên so với trung vị của chính người đăng.`
            : 'Bài, repo và bản phát hành mới nhất của mọi chuyên gia.'}
          {!dream && ' Bật module Dream 100 để tải và phân tích video.'}
        </span>
      </div>
      {(list.loading || list.error || items.length === 0) && (
        <PageState loading={list.loading} error={list.error} empty={!list.loading && !list.error && items.length === 0} emptyTitle="Chưa có bài nào" emptyDescription="Mỗi tài khoản cần ít nhất 5 bài cũ hơn 20 giờ thì mới chấm được vượt trội." />
      )}
      {items.length > 0 && (
        <section class={CARD}>
          <ul class="m-0 flex flex-col gap-3 p-0 list-none">
            {items.map((p) => <PostLine key={p.id} p={p} dream={dream} />)}
          </ul>
        </section>
      )}
    </div>
  );
}

function PostLine({ p, dream }: { p: Post; dream: boolean }) {
  const [sent, setSent] = useState(p.sent_to_dream === 1);
  async function send() {
    try {
      const r = await apiPost<{ queued: number; reason: string | null }>(`/api/m/experts/posts/${p.id}/dream`);
      if (r.queued) { setSent(true); pushToast({ tone: 'success', title: 'Đã gửi sang Dream 100' }); }
      else pushToast({ tone: 'info', title: 'Không gửi', description: r.reason ?? '' });
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa gửi được', description: errorText(e) });
    }
  }
  const what = [p.title, p.text].filter(Boolean).join(' · ');
  return (
    <li class="flex flex-col gap-1 border-b border-[var(--color-border)] pb-3 last:border-0 last:pb-0">
      <div class="flex flex-wrap items-baseline gap-x-2 text-[13px]">
        <a href={p.url} target="_blank" rel="noopener noreferrer" class="font-semibold">{p.person} · {PLATFORM_LABEL[p.platform]}</a>
        <span class="text-[var(--color-text-muted)]">
          {dateTime(p.posted_at)} · tương tác {num(p.engagement)}{p.ratio !== null ? ` · gấp ${p.ratio} lần` : ''}{p.outlier_day ? ` · nổi bật ngày ${p.outlier_day}` : ''}
        </span>
      </div>
      {what && <p class="m-0 text-[13px] line-clamp-3">{what}</p>}
      {dream && p.platform !== 'github' && (
        <div><button type="button" class={BTN_SM} disabled={sent} onClick={() => void send()}>{sent ? 'Đã gửi Dream 100' : 'Phân tích video bằng Dream 100'}</button></div>
      )}
    </li>
  );
}
