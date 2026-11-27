// "Thiết lập lần đầu" on Hôm nay while steps remain and the owner has not hidden the wizard.
import { Link } from 'wouter-preact';
import { apiPut } from '@/lib/api';
import { openSteps, STEP_TITLES, type SetupView } from '@/lib/setup';
import { invalidateFetchCache, useFetch } from '@/lib/useFetch';

export function SetupBanner() {
  const s = useFetch<SetupView>('/setup');
  const v = s.data;
  if (!v || v.wizard.dismissed) return null;
  const open = openSteps(v);
  if (!open.length) return null;
  const hide = async () => {
    try {
      await apiPut('/setup', { dismissed: true });
    } finally {
      invalidateFetchCache('/setup');
      s.refresh();
    }
  };
  return (
    <section class="hd-card mb-3" aria-label="Thiết lập lần đầu">
      <div class="flex flex-wrap items-center gap-3">
        <div class="min-w-0 flex-1">
          <strong>Thiết lập lần đầu: còn {open.length} bước</strong>
          <p class="hint m-0">Tiếp theo: {STEP_TITLES[open[0]!].title}. Bước nào cũng bỏ qua được.</p>
        </div>
        <Link href="/setup" class="hd-btn hd-btn-primary">Tiếp tục thiết lập</Link>
        <button type="button" class="hd-btn" onClick={() => void hide()}>Ẩn</button>
      </div>
    </section>
  );
}
