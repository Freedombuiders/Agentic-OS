// Quảng cáo › Quản lý: the rule engine's recommendations with the owner's buttons, the permission level
// (read-only or apply on click), targets, the rule switches and the apply log.
// Nothing here runs by itself: "Tắt" and "Tăng ngân sách" call Meta only after the owner clicks and confirms.
import { useState } from 'preact/hooks';
import { ExternalLink } from 'lucide-preact';
import { apiPatch, apiPost, apiPut } from '@/lib/api';
import { errorMessage } from '@/lib/marketing';
import { pushToast } from '@/lib/toasts';
import { invalidateFetchCache, useFetch } from '@/lib/useFetch';
import { fmtInt, fmtMoney, fmtSlot, type AdAccountDto, type AdsDashboardDto, type AdsRecommendationDto } from '@modules/ads/web/lib/fbstudio';
import { BAD, GOOD } from '@/components/fb/charts/chart-utils';
import { ACTION_META, RESULT_META, adsManagerUrl } from './adsMeta';

export interface AdsSettingsDto {
  writeEnabled: boolean;
  minResultsPerWeek: number;
  rulesDisabled: string[];
  scopes: string;
  toggleableRules: string[];
}

export interface AdsActionDto {
  id: number;
  recId: number | null;
  level: string;
  objectId: string;
  kind: 'pause' | 'budget' | string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ok: boolean;
  error: string;
  at: number;
}

const LEVEL: Record<AdsRecommendationDto['level'], string> = { campaign: 'Chiến dịch', adset: 'Nhóm quảng cáo', ad: 'Quảng cáo' };
const BTN = 'min-h-11 px-[16px] rounded-[10px] border border-[var(--color-border-strong)] bg-transparent text-[var(--color-text)] font-semibold disabled:opacity-50';
const BTN_MAIN = 'min-h-11 px-[16px] rounded-[10px] border-0 bg-[var(--color-accent)] text-[var(--color-on-accent)] font-semibold disabled:opacity-50';
const INPUT = 'min-h-11 px-3 rounded-[10px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] text-[var(--color-text)] w-full';

const PANEL = 'rounded-[14px] border border-[var(--color-border)] bg-[var(--color-card)] px-5 py-4 flex flex-col gap-2.5 min-w-0';

function primaryLabel(q: AdsRecommendationDto): string {
  if (q.apply === 'pause') return q.level === 'campaign' ? 'Tắt chiến dịch' : 'Tắt nhóm quảng cáo';
  if (q.apply === 'budget') return 'Tăng ngân sách 20%';
  return '';
}

function confirmText(q: AdsRecommendationDto, currency: string): string {
  if (q.apply === 'pause') return `App sẽ tạm dừng ${LEVEL[q.level].toLowerCase()} “${q.objectName}” trên Meta ngay bây giờ.`;
  const from = q.metrics.dailyBudget;
  return `App sẽ đổi ngân sách ngày của “${q.objectName}”${from !== null ? ` từ ${fmtMoney(from, currency)}` : ''}${q.proposedBudget !== null ? ` lên ${fmtMoney(q.proposedBudget, currency)}` : ' thêm 20%'} trên Meta ngay bây giờ.`;
}

function effectText(q: AdsRecommendationDto, currency: string): string {
  if (q.action === 'off' || q.action === 'off_now') {
    return q.metrics.spendPerDay ? `Ngừng mất ${fmtMoney(q.metrics.spendPerDay, currency)} mỗi ngày` : 'Ngừng tiêu tiền vào đây';
  }
  if (q.action === 'up' && q.metrics.dailyBudget !== null && q.proposedBudget !== null) {
    return `Ngân sách ngày ${fmtMoney(q.metrics.dailyBudget, currency)} lên ${fmtMoney(q.proposedBudget, currency)}`;
  }
  if (q.action === 'up') return 'Thêm 20% ngân sách ngày';
  if (q.action === 'refresh') return 'Thay mẫu quảng cáo mới';
  if (q.action === 'clone') return 'Nhân bản sang nhóm đối tượng khác';
  return '–';
}

function edgeColor(q: AdsRecommendationDto): string {
  return q.action === 'off' || q.action === 'off_now' ? BAD : q.action === 'up' || q.action === 'clone' ? GOOD : 'var(--color-border-strong)';
}

const RULES: { id: string; name: string; when: (min: number, noun: string) => string; locked?: boolean }[] = [
  { id: 'R1', name: 'Tắt ngay', when: (_m, noun) => `Đã chi từ 2 lần giá mục tiêu mà chưa có ${noun} nào.` },
  { id: 'R2', name: 'Tắt', when: () => 'Đã chi từ 3 lần giá mục tiêu và giá mỗi kết quả cao hơn 1,5 lần mục tiêu.' },
  { id: 'R3', name: 'Làm mới mẫu quảng cáo', when: () => 'Tần suất trên 3 và CTR giảm hơn 30%.' },
  { id: 'R4', name: 'Tăng 20% ngân sách', when: (min, noun) => `Giá mỗi ${noun} dưới 80% mục tiêu 3 ngày liền, có từ ${min} ${noun} mỗi tuần. Nhiều nhất 3 ngày một lần.` },
  { id: 'R5', name: 'Đang học thì giữ nguyên', when: () => 'Chưa đủ dữ liệu thì không đề xuất tăng giảm, trừ khi chạm luật Tắt ngay. Luôn bật.', locked: true },
  { id: 'CLONE', name: 'Nhân bản mẫu tốt nhất', when: () => 'Mẫu quảng cáo rẻ nhất, đủ kết quả: gợi ý nhân bản sang nhóm khác.' },
];

function numOrNull(v: string): number | null {
  const n = Number(v.replace(/[\s.](?=\d{3}\b)/g, '').replace(/[^\d,.-]/g, '').replace(',', '.'));
  return v.trim() === '' || !Number.isFinite(n) || n <= 0 ? null : n;
}

function describeAction(a: AdsActionDto, currency: string): string {
  const what = a.kind === 'pause' ? 'Tạm dừng' : 'Ngân sách ngày';
  const b = a.before ?? {};
  const f = a.after ?? {};
  const val = (o: Record<string, unknown>) => (a.kind === 'pause' ? String(o.status ?? '–') : typeof o.dailyBudget === 'number' ? fmtMoney(o.dailyBudget, currency) : '–');
  return `${what} ${a.objectId}: ${val(b)} → ${val(f)}`;
}

export function AdsManage({ dto, account, onChanged }: { dto: AdsDashboardDto; account: AdAccountDto; onChanged?: () => void }) {
  const settingsRes = useFetch<AdsSettingsDto>('/api/m/ads/settings');
  const actionsRes = useFetch<{ actions: AdsActionDto[] }>(`/api/m/ads/actions?account=${encodeURIComponent(account.id)}`);
  const settings = settingsRes.data;
  const write = settings?.writeEnabled === true;
  const cur = account.currency;
  const r = RESULT_META[account.resultType];

  const [busy, setBusy] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [acted, setActed] = useState<Partial<Record<number, 'done' | 'snoozed'>>>({});
  const [savingPerm, setSavingPerm] = useState(false);

  const items = dto.queue.map((q) => ({ q, state: acted[q.id] ?? q.state }));
  const openCount = items.filter((i) => i.state === 'open').length;

  function refreshAll() {
    invalidateFetchCache('/api/m/ads/');
    settingsRes.refresh();
    actionsRes.refresh();
    onChanged?.();
  }

  async function mark(id: number, state: 'done' | 'snoozed') {
    setBusy(id);
    setActed((a) => ({ ...a, [id]: state }));
    try {
      await apiPost(`/api/m/ads/recommendations/${id}`, { state });
      invalidateFetchCache('/api/m/ads/');
      onChanged?.();
    } catch (err) {
      setActed((a) => { const n = { ...a }; delete n[id]; return n; });
      pushToast({ tone: 'error', title: 'Không cập nhật được đề xuất', description: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function apply(q: AdsRecommendationDto) {
    setBusy(q.id);
    setConfirming(null);
    try {
      await apiPost(`/api/m/ads/recommendations/${q.id}/apply`, {});
      setActed((a) => ({ ...a, [q.id]: 'done' }));
      pushToast({ tone: 'success', title: q.apply === 'pause' ? 'Đã tạm dừng trên Meta' : 'Đã đổi ngân sách trên Meta', description: 'Đã ghi vào nhật ký: ai bấm, lúc nào, giá trị trước và sau.' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Chưa áp dụng được', description: errorMessage(err) });
    } finally {
      setBusy(null);
      refreshAll();
    }
  }

  async function setPermission(on: boolean) {
    if (on === write) return;
    setSavingPerm(true);
    try {
      await apiPut('/api/m/ads/settings', { writeEnabled: on });
      settingsRes.refresh();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Không đổi được mức quyền', description: errorMessage(err) });
    } finally {
      setSavingPerm(false);
    }
  }

  async function toggleRule(id: string, on: boolean) {
    if (!settings) return;
    const next = on ? settings.rulesDisabled.filter((x) => x !== id) : [...settings.rulesDisabled, id];
    try {
      await apiPut('/api/m/ads/settings', { rulesDisabled: next });
      refreshAll();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Không đổi được luật', description: errorMessage(err) });
    }
  }

  const actions = actionsRes.data?.actions ?? [];

  return (
    <div class="flex flex-wrap gap-5 items-start">
      <section aria-labelledby="ads-recs-h" class="flex-[2_1_520px] min-w-0 flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <h2 id="ads-recs-h" class="m-0 text-[16px] font-semibold text-[var(--color-text)]">Đề xuất hôm nay</h2>
          <span class="text-[12px] font-semibold px-2 py-0.5 rounded-full" style={{ background: 'color-mix(in srgb, #f59e0b 16%, transparent)', color: 'color-mix(in srgb, #f59e0b 70%, var(--color-text))' }}>{openCount}</span>
          <span class="ml-auto text-[13px] text-[var(--color-text-muted)]">Soát lại mỗi giờ · xét trên 7 và 14 ngày</span>
        </div>

        {!account.targetCpa && (
          <div role="note" class="rounded-[14px] border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-[16px] py-3 text-[13px] text-[var(--color-text)]">
            Chưa đặt giá mục tiêu nên máy luật chưa đề xuất gì. Nhập giá mục tiêu ở ô “Mục tiêu” bên cạnh
            {dto.suggestedTargetCpa ? <> (gợi ý {fmtMoney(dto.suggestedTargetCpa, cur)}, bằng giá trung bình 14 ngày qua)</> : null}.
          </div>
        )}

        {items.length === 0 && (
          <div class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-card)] px-[16px] py-3 text-[13px] text-[var(--color-text-muted)]">
            {account.targetCpa ? 'Hôm nay chưa có đề xuất nào. Máy soát lại sau mỗi lần kéo số liệu.' : 'Chưa đặt giá mục tiêu nên máy chưa đề xuất gì.'}
          </div>
        )}

        {items.map(({ q, state }) => {
          const m = ACTION_META[q.action];
          const pending = state === 'open';
          const canApply = write && q.apply !== null;
          return (
            <article key={q.id} aria-label={`${m.label}: ${q.objectName}`} class="rounded-[14px] border border-[var(--color-border)] bg-[var(--color-card)] px-[18px] py-3.5 flex flex-col gap-2" style={{ borderLeft: `3px solid ${edgeColor(q)}`, opacity: pending ? 1 : 0.6 }}>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[12px] font-semibold px-2.5 py-0.5 rounded-md" style={{ background: m.bg, color: m.fg }}>{m.label}</span>
                <span class="font-semibold text-[15px] text-[var(--color-text)] break-words">{q.objectName}</span>
                <span class="text-[12px] text-[var(--color-text-muted)]">{LEVEL[q.level]}</span>
              </div>
              <span class="text-[13.5px] text-[var(--color-text)]">{q.reason}</span>
              <div class="flex flex-wrap gap-[18px] text-[13px]">
                <span class="flex flex-col"><span class="text-[var(--color-text-muted)]">Đã chi 7 ngày</span><span class="font-semibold tabular-nums">{fmtMoney(q.metrics.spend7, cur)}</span></span>
                <span class="flex flex-col"><span class="text-[var(--color-text-muted)]">{r.noun.charAt(0).toUpperCase() + r.noun.slice(1)}</span><span class="font-semibold tabular-nums">{fmtInt(q.metrics.results7)}</span></span>
                <span class="flex flex-col"><span class="text-[var(--color-text-muted)]">Giá mỗi {r.noun}</span><span class="font-semibold tabular-nums">{fmtMoney(q.metrics.cpa7, cur)}</span></span>
                <span class="flex flex-col"><span class="text-[var(--color-text-muted)]">Nếu làm theo</span><span class="font-semibold">{effectText(q, cur)}</span></span>
              </div>
              {!pending ? (
                <span class="text-[13px] text-[var(--color-text-muted)]">{state === 'done' ? 'Đã xử lý' : 'Đã bỏ qua 24 giờ'}</span>
              ) : confirming === q.id ? (
                <div role="group" aria-label="Xác nhận áp dụng" class="flex flex-wrap items-center gap-2 rounded-[10px] border border-[var(--color-border-strong)] px-3 py-2">
                  <span class="text-[13px] text-[var(--color-text)] flex-[1_1_260px]">{confirmText(q, cur)}</span>
                  <button type="button" class={BTN_MAIN} disabled={busy === q.id} onClick={() => apply(q)}>Xác nhận</button>
                  <button type="button" class={BTN} onClick={() => setConfirming(null)}>Thôi</button>
                </div>
              ) : (
                <div class="flex flex-wrap gap-2 pt-0.5">
                  {canApply ? (
                    <button type="button" class={BTN_MAIN} disabled={busy === q.id} onClick={() => setConfirming(q.id)}>{busy === q.id ? 'Đang áp dụng…' : primaryLabel(q)}</button>
                  ) : (
                    <a href={adsManagerUrl(account.id)} target="_blank" rel="noopener noreferrer" class={`${BTN_MAIN} inline-flex items-center gap-1.5 no-underline`}>
                      Mở Ads Manager <ExternalLink size={13} />
                    </a>
                  )}
                  <button type="button" class={BTN} disabled={busy === q.id} onClick={() => mark(q.id, 'done')}>Tôi đã tự xử lý</button>
                  <button type="button" class={BTN} disabled={busy === q.id} onClick={() => mark(q.id, 'snoozed')}>Bỏ qua 24 giờ</button>
                </div>
              )}
            </article>
          );
        })}
        <span class="text-[13px] text-[var(--color-text-muted)]">Đề xuất không ai đụng tới sẽ tự hết hạn sau 48 giờ. Chưa đặt giá mục tiêu thì máy không đề xuất gì.</span>
      </section>

      <div class="flex-[1_1_340px] min-w-0 flex flex-col gap-4">
        <section aria-labelledby="ads-perm-h" class={PANEL}>
          <h2 id="ads-perm-h" class="m-0 text-[16px] font-semibold text-[var(--color-text)]">App được làm gì với quảng cáo</h2>
          <div role="group" aria-label="Quyền với quảng cáo" class="grid grid-cols-2 gap-1 p-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)]">
            {([[false, 'Chỉ đọc và đề xuất'], [true, 'Áp dụng khi tôi bấm']] as const).map(([on, label]) => (
              <button
                key={label}
                type="button"
                aria-pressed={write === on}
                disabled={savingPerm || !settings}
                onClick={() => setPermission(on)}
                class="min-h-11 px-1.5 rounded-[7px] border-0 text-[13px] font-semibold cursor-pointer"
                style={{ background: write === on ? 'var(--color-accent)' : 'transparent', color: write === on ? 'var(--color-on-accent)' : 'var(--color-text-muted)' }}
              >{label}</button>
            ))}
          </div>
          <span class="text-[13px] text-[var(--color-text)]">
            {write
              ? 'Đang ở mức được áp dụng. Bấm nút rồi xác nhận là app tắt hoặc đổi ngân sách ngay, và ghi lại ai bấm, lúc nào. Mức này cần cấp thêm quyền quản lý quảng cáo (ads_management): kết nối lại Meta Ads sau khi bật.'
              : 'Đang ở mức chỉ đọc. App chỉ nêu đề xuất, bạn sang Ads Manager tự làm rồi bấm “Tôi đã tự xử lý”.'}
          </span>
          <span class="text-[13px] text-[var(--color-text-muted)]">Dù ở mức nào, app không bao giờ tự tắt hay tự tăng ngân sách khi bạn chưa bấm. App không tạo chiến dịch, không sửa đối tượng hay mẫu quảng cáo.</span>
        </section>

        <GoalsPanel account={account} onSaved={refreshAll} />

        <section aria-labelledby="ads-rules-h" class={PANEL}>
          <h2 id="ads-rules-h" class="m-0 mb-1 text-[16px] font-semibold text-[var(--color-text)]">Luật đang bật</h2>
          {RULES.map((rule) => {
            const on = rule.locked || !(settings?.rulesDisabled ?? []).includes(rule.id);
            return (
              <label key={rule.id} class="flex items-start gap-2.5 min-h-11 py-1.5 border-t border-[var(--color-border)]">
                <input type="checkbox" checked={on} disabled={rule.locked || !settings} onChange={(e) => toggleRule(rule.id, (e.target as HTMLInputElement).checked)} class="mt-1" />
                <span class="flex flex-col">
                  <span class="font-semibold text-[var(--color-text)]">{rule.name}</span>
                  <span class="text-[13px] text-[var(--color-text-muted)]">{rule.when(settings?.minResultsPerWeek ?? 10, r.noun)}</span>
                </span>
              </label>
            );
          })}
          {settings && <MinResults value={settings.minResultsPerWeek} noun={r.noun} onSaved={refreshAll} />}
        </section>

        <section aria-labelledby="ads-log-h" class={PANEL}>
          <h2 id="ads-log-h" class="m-0 text-[16px] font-semibold text-[var(--color-text)]">Nhật ký áp dụng</h2>
          {actions.length === 0 ? (
            <span class="text-[13px] text-[var(--color-text-muted)]">Chưa áp dụng gì lên Meta.</span>
          ) : (
            <ul class="m-0 p-0 list-none flex flex-col gap-1.5">
              {actions.slice(0, 8).map((a) => (
                <li key={a.id} class="text-[13px] flex flex-col">
                  <span style={{ color: a.ok ? 'var(--color-text)' : BAD }}>{a.ok ? '' : 'Lỗi · '}{describeAction(a, cur)}</span>
                  <span class="text-[12px] text-[var(--color-text-muted)]">{fmtSlot(a.at)} · chủ bấm</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function GoalsPanel({ account, onSaved }: { account: AdAccountDto; onSaved: () => void }) {
  const r = RESULT_META[account.resultType];
  const [cpa, setCpa] = useState(account.targetCpa ? String(account.targetCpa) : '');
  const [budget, setBudget] = useState(account.monthlyBudget ? String(account.monthlyBudget) : '');
  const [saving, setSaving] = useState(false);
  const cpaN = numOrNull(cpa);
  const budgetN = numOrNull(budget);
  const bad = (cpa.trim() !== '' && cpaN === null) || (budget.trim() !== '' && budgetN === null);

  async function save() {
    setSaving(true);
    try {
      await apiPatch(`/api/m/ads/accounts/${encodeURIComponent(account.id)}`, { targetCpa: cpaN, monthlyBudget: budgetN });
      pushToast({ tone: 'success', title: 'Đã lưu mục tiêu', description: 'Đề xuất được tính lại ngay.' });
      invalidateFetchCache('/api/m/ads/');
      onSaved();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Không lưu được mục tiêu', description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="ads-goals-h" class={PANEL}>
      <h2 id="ads-goals-h" class="m-0 text-[16px] font-semibold text-[var(--color-text)]">Mục tiêu</h2>
      <div class="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(140px, 100%), 1fr))' }}>
        <label class="flex flex-col gap-1.5 text-[13px] font-semibold text-[var(--color-text)]">
          Giá mục tiêu mỗi {r.noun} ({account.currency})
          <input class={INPUT} inputMode="decimal" value={cpa} onInput={(e) => setCpa((e.target as HTMLInputElement).value)} />
        </label>
        <label class="flex flex-col gap-1.5 text-[13px] font-semibold text-[var(--color-text)]">
          Ngân sách mỗi tháng ({account.currency})
          <input class={INPUT} inputMode="decimal" value={budget} onInput={(e) => setBudget((e.target as HTMLInputElement).value)} />
        </label>
      </div>
      <button type="button" class={`${BTN} self-start`} disabled={saving || bad} onClick={save}>{saving ? 'Đang lưu…' : 'Lưu mục tiêu'}</button>
    </section>
  );
}

function MinResults({ value, noun, onSaved }: { value: number; noun: string; onSaved: () => void }) {
  const [v, setV] = useState(String(value));
  const n = Number(v);
  const ok = Number.isInteger(n) && n >= 1 && n <= 1000;
  async function save() {
    try {
      await apiPut('/api/m/ads/settings', { minResultsPerWeek: n });
      onSaved();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Không lưu được ngưỡng', description: errorMessage(err) });
    }
  }
  return (
    <div class="flex flex-wrap items-end gap-2 pt-2 border-t border-[var(--color-border)]">
      <label class="flex flex-col gap-1.5 text-[13px] text-[var(--color-text-muted)] w-[200px]">
        Số {noun} mỗi tuần để đề xuất tăng ngân sách
        <input class={INPUT} inputMode="numeric" value={v} onInput={(e) => setV((e.target as HTMLInputElement).value)} />
      </label>
      <button type="button" class={BTN} disabled={!ok || n === value} onClick={save}>Lưu</button>
    </div>
  );
}
