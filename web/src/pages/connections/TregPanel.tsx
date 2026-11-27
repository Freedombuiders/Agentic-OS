// Treg inside the Kết nối modal: balance (read live, free), spend against the owner's caps, allowed modules, latest paid calls.
import { PageState } from '@/components/PageState';
import { Pill } from '@/components/Pill';
import { formatRelativeTime } from '@/lib/format';
import { microUsd, type TregOverview } from '@/lib/integrations';
import { useFetch } from '@/lib/useFetch';

function Meter({ label, spent, cap }: { label: string; spent: number; cap: number }) {
  const pct = cap > 0 ? Math.min(100, Math.round((spent / cap) * 100)) : 0;
  const tone = pct >= 100 ? 'var(--color-status-failed)' : pct >= 80 ? 'var(--color-status-queued)' : 'var(--color-accent)';
  return (
    <div class="min-w-0 flex-1">
      <div class="flex items-baseline justify-between gap-2 text-[12px]"><span class="text-[var(--color-text-muted)]">{label}</span><span class="mono">{microUsd(spent)} / {microUsd(cap)}</span></div>
      <div class="mt-1 h-1.5 rounded-full bg-[var(--color-elevated)]" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={cap} aria-valuenow={spent}>
        <div class="h-1.5 rounded-full" style={{ width: `${pct}%`, background: tone }} />
      </div>
    </div>
  );
}

export function TregPanel() {
  const f = useFetch<TregOverview>('/integrations/treg/overview');
  const o = f.data;
  if (!o) return <PageState loading={f.loading} error={f.error} />;
  if (!o.connected) return null;
  return (
    <section class="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--color-border)] p-3" data-testid="treg-panel">
      <div class="flex flex-wrap items-center gap-2 text-[12.5px]">
        <span class="text-[var(--color-text-muted)]">Số dư trên treg.to</span>
        {o.balanceMicro !== null ? <b class="mono">{microUsd(o.balanceMicro)}</b> : <span class="text-[var(--color-status-failed)]">{o.balanceError || 'không đọc được'}</span>}
        {o.team && <Pill>{o.team}</Pill>}
      </div>
      {o.caps && (
        <div class="flex flex-wrap gap-4">
          <Meter label="Hôm nay" spent={o.spent.dayMicro} cap={o.caps.dayMicro} />
          <Meter label="Tháng này" spent={o.spent.monthMicro} cap={o.caps.monthMicro} />
        </div>
      )}
      <div class="hint">
        {o.caps && <>Mỗi lượt gọi tối đa {microUsd(o.caps.callMicro)}; công cụ chưa rõ giá được tính trước bằng mức này. </>}
        {o.modules.length ? <>Module được dùng: <b>{o.modules.join(', ')}</b>. </> : <>Chưa module nào được dùng. </>}
        Agent và bot không dùng được Treg.
      </div>
      {o.recent.length > 0 && (
        <details>
          <summary class="cursor-pointer text-[12.5px] font-medium">Lượt gọi gần đây ({o.recent.length})</summary>
          <ul class="m-0 mt-1 list-none divide-y divide-[var(--color-border)] p-0">
            {o.recent.map((r) => (
              <li key={r.id} class="flex flex-wrap items-center gap-2 py-1 text-[12px]">
                <Pill tone={r.ok ? 'done' : 'failed'}>{r.ok ? 'OK' : r.errorCode || 'lỗi'}</Pill>
                <span class="mono">{r.endpointId}</span>
                <span class="hint">{r.actor.replace(/^module:/, '')}</span>
                <span class="mono ml-auto">{microUsd(r.costMicro)}{r.uncertain ? ' (chưa chắc)' : ''}</span>
                <span class="hint">{formatRelativeTime(r.createdAt)}</span>
                {r.callId && <span class="hint mono" title="Mã lượt gọi trên treg.to">{r.callId}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
