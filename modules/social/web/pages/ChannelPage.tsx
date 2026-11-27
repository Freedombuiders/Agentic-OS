// Mạng xã hội › YouTube and › Instagram: KPIs, the 12 latest posts as bars, the post table at a chosen milestone,
// and the channel's linking state. Numbers come from /api/m/social; nothing here computes a metric beyond display.
// Comparisons stay inside this channel and this milestone. YouTube has no reach: its ER is "không biết".
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Link } from 'wouter-preact';
import { SERIES, SERIES_HOVER, WARN, finite } from '@/components/fb/charts/chart-utils';
import { apiDelete, apiPost } from '@/lib/api';
import { usePageFocus } from '@/lib/page-context';
import { pushToast } from '@/lib/toasts';
import { invalidateFetchCache, useFetch } from '@/lib/useFetch';
import { fmtPct } from '@modules/marketing/web/lib/fbstudio';
import { Card, KpiTile, SetupNotice } from '@modules/marketing/web/components/fb/common';
import { BTN, BTN_PRIMARY, DashError, DashLoading, LINK_CLASS } from '@modules/marketing/web/components/fb/DashStates';
import { PILL } from '@modules/marketing/web/components/social/ChannelCards';
import { AbsentNote, SocialActions, SocialFrame, SrTable, useSocialDays } from '@modules/marketing/web/components/social/social-ui';
import {
  FORMAT_LABEL,
  MILESTONES,
  PLATFORM_LABEL,
  UNKNOWN,
  apiMessage,
  fmtCount,
  fmtDay,
  fmtDuration,
  fmtWhen,
  kpiText,
  stateTone,
  vsMedianText,
  type ChannelPageDto,
  type ConnectionsDto,
  type KpiDto,
  type Milestone,
  type PostRowDto,
  type SocialPlatform,
} from '@modules/social/web/lib/social';

export function YoutubePage() {
  return <ChannelPage platform="youtube" />;
}

export function InstagramPage() {
  return <ChannelPage platform="instagram" />;
}

function ChannelPage({ platform }: { platform: SocialPlatform }) {
  const [days, setDays] = useSocialDays();
  const [milestone, setMilestone] = useState<Milestone>('latest');
  const [busy, setBusy] = useState(false);
  const path = `/api/m/social/channel/${platform}?days=${days}&milestone=${milestone}`;
  const res = useFetch<ChannelPageDto>(path);
  const dto = res.data;
  const reload = () => {
    invalidateFetchCache('/api/m/social/');
    res.refresh();
  };

  async function refresh() {
    setBusy(true);
    try {
      await apiPost('/api/m/social/refresh');
      pushToast({ tone: 'success', title: 'Đã lấy số liệu mới', description: `Số của ${PLATFORM_LABEL[platform]} đã được cập nhật.` });
      reload();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Chưa lấy được số liệu', description: apiMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const linked = !!dto?.account;
  const wait = dto?.refreshWaitSec ?? 0;
  return (
    <SocialFrame
      active={platform}
      actions={linked && dto?.state !== 'no-key' && (
        <SocialActions
          days={days}
          onDays={setDays}
          onRefresh={refresh}
          refreshing={busy}
          refreshDisabled={wait > 0}
          refreshTitle={wait > 0 ? `Vừa lấy số liệu. Thử lại sau ${Math.ceil(wait / 60)} phút.` : undefined}
        />
      )}
    >
      {res.loading && !dto && <DashLoading />}
      {res.error && !dto && <DashError error={res.error} onRetry={res.refresh} />}
      {dto && <Body dto={dto} milestone={milestone} onMilestone={setMilestone} onChanged={reload} />}
    </SocialFrame>
  );
}

function StatusLine({ dto }: { dto: ChannelPageDto }) {
  const tone = stateTone(dto.state);
  const a = dto.account;
  return (
    <div class="flex flex-wrap items-center gap-2 text-[13px] text-[var(--color-text-muted)]">
      {a && <span class="font-semibold text-[var(--color-text)]">{a.displayName || a.handle}{a.handle && a.displayName ? ` · ${a.handle}` : ''}</span>}
      <span class={PILL} style={{ background: tone.bg, color: tone.fg }}>{dto.stateText}</span>
      {dto.lastSyncAt ? <span>Lấy số liệu lúc {fmtWhen(dto.lastSyncAt)}, {dto.source.id === 'treg' ? 'đọc qua Treg tối đa mỗi giờ một lần' : 'tự cập nhật 30 phút một lần'}.</span> : a ? <span>Chưa lấy số liệu lần nào.</span> : null}
    </div>
  );
}

/** The owner set this platform to Treg: what it gives and costs, and what blocks it (with where to fix it). */
function SourceNotice({ dto }: { dto: ChannelPageDto }) {
  const s = dto.source;
  if (s.id !== 'treg') return null;
  return (
    <div class="flex flex-col gap-1 text-[13px]" aria-label="Nguồn số liệu">
      <span class="text-[var(--color-text-muted)]">{s.note}</span>
      {s.problem && (
        <span role="alert" style={{ color: WARN }}>
          {s.problem}{' '}
          {s.link && <Link href={s.link} class={LINK_CLASS}>{s.link.startsWith('/connections') ? 'Mở Kết nối › Treg' : 'Mở trang Module'}</Link>}
        </span>
      )}
    </div>
  );
}

function Body({ dto, milestone, onMilestone, onChanged }: { dto: ChannelPageDto; milestone: Milestone; onMilestone: (m: Milestone) => void; onChanged: () => void }) {
  usePageFocus({ label: `${dto.label} · ${dto.days} ngày` });

  if (dto.state === 'no-key') {
    return (
      <SetupNotice title="Chưa nhập khoá Composio">
        {dto.help} <Link href="/connections" class={LINK_CLASS}>Mở Kết nối</Link>
      </SetupNotice>
    );
  }
  if (!dto.account) {
    return (
      <>
        <SetupNotice title={`Chưa kết nối ${dto.label}`}>{dto.help}</SetupNotice>
        <Linker platform={dto.platform} onLinked={onChanged} />
      </>
    );
  }

  return (
    <>
      <StatusLine dto={dto} />
      <SourceNotice dto={dto} />
      {dto.state === 'expired' && dto.source.id !== 'treg' && (
        <>
          <SetupNotice title="Kết nối đã hết hạn">{dto.help}</SetupNotice>
          <Linker platform={dto.platform} onLinked={onChanged} relink />
        </>
      )}
      {dto.state === 'error' && <SetupNotice title="Lần đọc gần nhất bị lỗi">{dto.help}</SetupNotice>}
      {dto.budgetStoppedUntil && (
        <div class="text-[13px]" style={{ color: WARN }}>
          Đã dùng hết ngân sách gọi Composio của giờ này. Máy lấy tiếp sau {fmtWhen(dto.budgetStoppedUntil)}.
        </div>
      )}

      <section aria-label="Chỉ số chính" class="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))' }}>
        {dto.kpis.map((k) => <Kpi key={k.key} k={k} days={dto.days} />)}
      </section>

      <div class="flex flex-wrap gap-4 items-start">
        <Bars dto={dto} />
        {dto.platform === 'youtube' ? (
          <Card class="flex-[1_1_300px]" title="Chưa có ở bản này">
            <p class="m-0 text-[13px] text-[var(--color-text)]">Giờ xem, tỷ lệ giữ chân, nguồn truy cập và biểu đồ theo ngày.</p>
            <AbsentNote>
              Kết nối hiện tại chỉ đọc được số công khai của kênh và từng video. Các chỉ số trên nằm trong YouTube Analytics, cần cấp thêm quyền riêng.
              YouTube không có reach nên không có ER theo reach: ô ER ghi “{UNKNOWN}”.
            </AbsentNote>
            <Link href="/connections" class={`${LINK_CLASS} text-[13px] self-start`}>Xem kết nối YouTube</Link>
          </Card>
        ) : (
          <Card class="flex-[1_1_300px]" title="Cách đọc số Instagram">
            <AbsentNote>
              Reach, lượt xem, lưu và chia sẻ lấy từ insights của từng bài, chỉ khi bài tới mốc đo hoặc số đã cũ hơn 12 giờ (mỗi lần tốn một lượt gọi).
              Bài không có reach thì ER là “{UNKNOWN}”, không phải 0.
            </AbsentNote>
          </Card>
        )}
      </div>

      <PostsTable dto={dto} milestone={milestone} onMilestone={onMilestone} />
      <Unlink dto={dto} onDone={onChanged} />
    </>
  );
}

function Kpi({ k, days }: { k: KpiDto; days: number }) {
  const delta = k.delta !== undefined && k.delta !== null && finite(k.delta)
    ? `${k.delta >= 0 ? '+' : '−'}${fmtCount(Math.abs(k.delta))} trong ${days} ngày · `
    : '';
  return <KpiTile label={k.label} value={kpiText(k)} delta={<span>{delta}{k.note}</span>} />;
}

function Bars({ dto }: { dto: ChannelPageDto }) {
  const [hover, setHover] = useState<number | null>(null);
  const isYt = dto.platform === 'youtube';
  const unit = isYt ? 'lượt xem' : 'người thấy (reach)';
  const title = isYt ? 'Lượt xem từng video' : 'Reach từng bài';
  const known = dto.bars.filter((b) => finite(b.value));
  const max = Math.max(1, ...known.map((b) => b.value as number));
  const top = known.reduce<(typeof known)[number] | null>((a, b) => (!a || (b.value as number) > (a.value as number) ? b : a), null);
  const desc = top ? `Cao nhất: “${top.title}”, ${fmtCount(top.value)} ${unit}.` : `Chưa có số ${unit} của bài nào.`;
  return (
    <section aria-labelledby={`bars-${dto.platform}`} class="flex-[2_1_480px] min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-4 flex flex-col gap-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`bars-${dto.platform}`} class="m-0 text-[14px] font-semibold text-[var(--color-text)]">{title}</h2>
        <span class="text-[12px] text-[var(--color-text-muted)]">{dto.bars.length} {isYt ? 'video' : 'bài'} gần nhất, mới nhất bên phải</span>
      </div>
      {dto.bars.length === 0 ? (
        <AbsentNote>Chưa có {isYt ? 'video' : 'bài'} nào. Bấm “Lấy số liệu mới” để đọc danh sách của kênh.</AbsentNote>
      ) : (
        <div role="img" aria-label={`Biểu đồ cột ${unit} của ${dto.bars.length} ${isYt ? 'video' : 'bài'} gần nhất. ${desc}`} class="flex items-end gap-1.5 h-[160px]">
          {dto.bars.map((b) => {
            const has = finite(b.value);
            return (
              <div
                key={b.id}
                title={`${b.title}: ${has ? `${fmtCount(b.value)} ${unit}` : 'chưa có số'}`}
                onMouseEnter={() => setHover(b.id)}
                onMouseLeave={() => setHover(null)}
                class="flex-1 min-w-0 rounded-t-[3px]"
                style={{
                  height: has ? `${Math.max(2, ((b.value as number) / max) * 100)}%` : '2px',
                  background: has ? (hover === b.id ? SERIES_HOVER : SERIES) : 'var(--color-border)',
                }}
              />
            );
          })}
        </div>
      )}
      {dto.bars.length > 0 && (
        <div class="flex justify-between text-[11.5px] text-[var(--color-text-faint)]">
          <span>{fmtDay(dto.bars[0]!.publishedAt)}</span>
          <span>{fmtDay(dto.bars[dto.bars.length - 1]!.publishedAt)}</span>
        </div>
      )}
      <AbsentNote>{desc}</AbsentNote>
      <SrTable caption={title} columns={[isYt ? 'Video' : 'Bài', 'Đăng ngày', isYt ? 'Lượt xem' : 'Reach']} rows={dto.bars.map((b) => [b.title, fmtDay(b.publishedAt), finite(b.value) ? fmtCount(b.value) : null])} />
    </section>
  );
}

const TH = 'px-3 py-2 text-left text-[12px] font-semibold text-[var(--color-text-muted)] whitespace-nowrap';
const TD = 'px-3 py-2 text-[13px] tabular-nums whitespace-nowrap';

function PostsTable({ dto, milestone, onMilestone }: { dto: ChannelPageDto; milestone: Milestone; onMilestone: (m: Milestone) => void }) {
  const isYt = dto.platform === 'youtube';
  const compare = milestone !== 'latest';
  const msLabel = MILESTONES.find((m) => m.key === milestone)?.label ?? milestone;
  const cols: { label: string; cell: (r: PostRowDto) => ComponentChildren }[] = [];
  const measured = (r: PostRowDto, v: ComponentChildren) => (r.capturedAt === null ? '–' : v);
  cols.push({ label: 'Đăng lúc', cell: (r) => fmtWhen(r.publishedAt) });
  if (!isYt) cols.push({ label: 'Reach', cell: (r) => measured(r, r.reach === null ? UNKNOWN : fmtCount(r.reach)) });
  cols.push({ label: 'Lượt xem', cell: (r) => measured(r, fmtCount(r.views)) });
  cols.push({ label: 'Thích', cell: (r) => measured(r, fmtCount(r.likes)) });
  cols.push({ label: 'Bình luận', cell: (r) => measured(r, fmtCount(r.comments)) });
  if (isYt) cols.push({ label: 'Tương tác/lượt xem', cell: (r) => measured(r, fmtPct(r.viewRate)) });
  cols.push({ label: 'ER', cell: (r) => (isYt ? UNKNOWN : measured(r, r.er === null ? UNKNOWN : fmtPct(r.er))) });
  if (compare) cols.push({ label: 'So với trung vị kênh', cell: (r) => vsMedianText(r.vsMedian) });

  const noun = isYt ? 'video' : 'bài';
  return (
    <section aria-labelledby="social-posts" class="rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] overflow-hidden min-w-0">
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-2">
        <h2 id="social-posts" class="m-0 text-[14px] font-semibold text-[var(--color-text)]">{isYt ? 'Video gần đây' : 'Bài gần đây'}</h2>
        <div role="group" aria-label="Mốc đo" class="flex items-center gap-2 text-[13px] text-[var(--color-text-muted)]">
          Mốc đo
          <div class="flex rounded-md border border-[var(--color-border-strong)] overflow-hidden">
            {MILESTONES.map((m, i) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={milestone === m.key}
                onClick={() => onMilestone(m.key)}
                class={`h-8 px-3 text-[12.5px] ${i > 0 ? 'border-l border-[var(--color-border-strong)]' : ''} ${milestone === m.key ? 'bg-[var(--color-accent-soft)] text-[var(--color-text)] font-semibold' : 'bg-[var(--color-card)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p class="m-0 px-4 pb-2 text-[13px] text-[var(--color-text-muted)]">
        {compare
          ? `Số đo ở mốc ${msLabel} sau khi đăng. “So với trung vị kênh” chỉ so với ${noun} cùng kênh ${dto.label}, đo ở cùng mốc ${msLabel}` +
            (dto.median === null ? ` (cần ít nhất 3 ${noun} đã đo ở mốc này, hiện có ${dto.medianPosts}).` : ` (${dto.medianPosts} ${noun}).`)
          : `Số mới nhất; ${noun} đăng ở các thời điểm khác nhau nên không so với nhau. Chọn một mốc để so cùng tuổi ${noun}.`}
      </p>
      {dto.rows.length === 0 ? (
        <p class="m-0 px-4 py-5 text-[13px] text-[var(--color-text-muted)]">Chưa có {noun} nào đăng trong {dto.days} ngày qua.</p>
      ) : (
        <div class="overflow-x-auto">
          <table class="w-full border-collapse">
            <caption class="sr-only">{isYt ? 'Video gần đây' : 'Bài gần đây'} ở mốc {msLabel}</caption>
            <thead>
              <tr class="border-b border-[var(--color-border)]">
                <th scope="col" class={TH}>{isYt ? 'Video' : 'Bài'}</th>
                {cols.map((c) => <th key={c.label} scope="col" class={TH}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {dto.rows.map((r) => (
                <tr key={r.id} class="border-b border-[var(--color-border)] last:border-b-0">
                  <th scope="row" class="px-3 py-2 text-left text-[13px] font-normal max-w-[360px]">
                    <span class="flex flex-col min-w-0">
                      {r.permalink
                        ? <a href={r.permalink} target="_blank" rel="noreferrer" class="truncate text-[var(--color-text)] hover:underline">{r.title}</a>
                        : <span class="truncate">{r.title}</span>}
                      <span class="text-[11.5px] text-[var(--color-text-faint)]">
                        {[FORMAT_LABEL[r.format] ?? r.format, fmtDuration(r.durationS)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </th>
                  {cols.map((c) => <td key={c.label} class={TD}>{c.cell(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div class="px-4 py-2.5 text-[13px] text-[var(--color-text-muted)]">
        {isYt
          ? `Tương tác/lượt xem = (thích + bình luận) ÷ lượt xem, không phải ER. ER cần reach, YouTube không có nên ghi “${UNKNOWN}”.`
          : `ER = (thích + bình luận + chia sẻ) ÷ reach, cùng công thức với Facebook. Không có reach thì ER là “${UNKNOWN}”.`}
        {' '}Dấu “–” là chưa có số liệu, không phải 0.
      </div>
    </section>
  );
}

/** Composio connections of the platform, with "Theo dõi kênh này" for the ACTIVE ones not followed yet. */
function Linker({ platform, onLinked, relink = false }: { platform: SocialPlatform; onLinked: () => void; relink?: boolean }) {
  const res = useFetch<ConnectionsDto>('/api/m/social/connections');
  const [busy, setBusy] = useState<string | null>(null);
  const label = PLATFORM_LABEL[platform];
  async function link(id: string) {
    setBusy(id);
    try {
      await apiPost('/api/m/social/accounts', { platform, connectionId: id });
      pushToast({ tone: 'success', title: `Đã theo dõi kênh ${label}`, description: 'Bấm “Lấy số liệu mới” để đọc video và bài của kênh.' });
      onLinked();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Chưa theo dõi được kênh', description: apiMessage(err) });
    } finally {
      setBusy(null);
    }
  }
  const list = (res.data?.connections ?? []).filter((c) => c.platform === platform && (!relink || !c.linkedAccountId));
  return (
    <Card title={relink ? `Chọn kết nối ${label} mới` : `Kết nối ${label} trong Composio`}>
      {res.loading && !res.data && <AbsentNote>Đang đọc danh sách kết nối…</AbsentNote>}
      {res.error && !res.data && <DashError error={res.error} onRetry={res.refresh} />}
      {res.data?.error && <AbsentNote>{res.data.error}</AbsentNote>}
      {res.data && list.length === 0 && (
        <AbsentNote>
          Chưa có kết nối {label} nào{relink ? ' mới' : ''} trong Composio. Nối {label} ở <Link href="/connections" class={LINK_CLASS}>Kết nối › Composio</Link>, rồi quay lại đây.
        </AbsentNote>
      )}
      {list.length > 0 && (
        <ul class="m-0 p-0 list-none flex flex-col gap-2">
          {list.map((c) => (
            <li key={c.id} class="flex flex-wrap items-center gap-2 text-[13px]">
              <span class="font-mono text-[12px] text-[var(--color-text-muted)]">{c.alias || c.id}</span>
              <span class={PILL} style={{ background: stateTone(c.status === 'ACTIVE' ? 'connected' : 'not-linked').bg, color: stateTone(c.status === 'ACTIVE' ? 'connected' : 'not-linked').fg }}>
                {c.status === 'ACTIVE' ? 'Đang hoạt động' : c.status}
              </span>
              {c.linkedAccountId
                ? <span class="text-[var(--color-text-muted)]">Đang theo dõi</span>
                : c.status === 'ACTIVE'
                  ? <button type="button" class={BTN_PRIMARY} disabled={busy !== null} onClick={() => link(c.id)}>{busy === c.id ? 'Đang nối…' : 'Theo dõi kênh này'}</button>
                  : <span class="text-[var(--color-text-muted)]">Nối lại trong Composio trước</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Unlink({ dto, onDone }: { dto: ChannelPageDto; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  if (!dto.account) return null;
  const id = dto.account.id;
  async function run() {
    if (!window.confirm(`Bỏ theo dõi ${dto.label} ${dto.account?.handle ?? ''}? Số liệu đã lưu của kênh sẽ bị xoá; kết nối Composio giữ nguyên.`)) return;
    setBusy(true);
    try {
      await apiDelete(`/api/m/social/accounts/${encodeURIComponent(id)}`);
      onDone();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Chưa bỏ theo dõi được', description: apiMessage(err) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div class="flex justify-end">
      <button type="button" class={BTN} disabled={busy} onClick={run}>Bỏ theo dõi kênh này</button>
    </div>
  );
}
