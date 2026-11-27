// Cài đặt › Thiết lập lần đầu: every wizard step with its state and a way to do it again.
import { Link, useLocation } from 'wouter-preact';
import { PageState } from '@/components/PageState';
import { Pill } from '@/components/Pill';
import { Card } from '@/components/ui';
import { apiPut, errorText } from '@/lib/api';
import { STEP_TITLES, type SetupView, type WizardStepId } from '@/lib/setup';
import { pushToast } from '@/lib/toasts';
import { invalidateFetchCache, useFetch } from '@/lib/useFetch';

const WORD = { todo: 'chưa làm', done: 'xong', skipped: 'đã bỏ qua' } as const;
const TONE = { todo: 'neutral', done: 'success', skipped: 'neutral' } as const;

export function SetupSettings() {
  const s = useFetch<SetupView>('/setup');
  const [, nav] = useLocation();
  const v = s.data;
  async function redo(step: WizardStepId) {
    try {
      await apiPut(`/setup/steps/${step}`, { status: 'todo' });
      await apiPut('/setup', { dismissed: false });
      invalidateFetchCache('/setup');
      nav(`/setup?step=${step}`);
    } catch (e) {
      pushToast({ tone: 'error', title: 'Không mở lại được', description: errorText(e) });
    }
  }
  return (
    <Card title="Thiết lập lần đầu" class="mb-3" actions={<Link href="/setup" class="control-button control-sm no-underline">Mở trình thiết lập</Link>}>
      <PageState loading={s.loading && !v} error={s.error} />
      {v && (
        <ul class="m-0 grid gap-1.5 p-0">
          {v.steps.filter((st) => st !== 'zalo' || v.zaloAvailable).map((st, i) => (
            <li key={st} class="flex list-none items-center gap-2 text-[12.5px]">
              <span class="min-w-0 flex-1">{i + 1}. {STEP_TITLES[st].title}{STEP_TITLES[st].optional ? ' (tuỳ chọn)' : ''}</span>
              <Pill tone={TONE[v.wizard.steps[st].status]}>{WORD[v.wizard.steps[st].status]}</Pill>
              <button type="button" class="control-button control-sm" onClick={() => void redo(st)}>Làm lại</button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
