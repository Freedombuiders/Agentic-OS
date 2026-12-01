import { X } from 'lucide-preact';
import { dismissToast, toasts } from '@/lib/toasts';
import { Button } from './ui/button';
import { Card } from './ui/card';

const BAR: Record<string, string> = {
  success: 'var(--color-status-done)',
  error: 'var(--color-status-failed)',
  warn: 'var(--color-status-review)',
  info: 'var(--color-status-running)',
  neutral: 'var(--color-border-strong)',
};

export function ToastHost() {
  return (
    <div class="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite" aria-atomic="false">
      {toasts.value.map((t) => (
        <Card key={t.id} className="pointer-events-auto flex-row items-start gap-3 p-4 shadow-lg" style={{ borderLeft: `3px solid ${BAR[t.tone]}` }}>
          <div class="min-w-0 flex-1">
            <div class="text-sm font-medium">{t.title}</div>
            {t.description && <div class="hint mt-0.5 break-words">{t.description}</div>}
            {t.action && (
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => { const a = t.action; dismissToast(t.id); void a?.onClick(); }}>
                {t.action.label}
              </Button>
            )}
          </div>
          <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label="Đóng" onClick={() => dismissToast(t.id)}>
            <X size={13} />
          </Button>
        </Card>
      ))}
    </div>
  );
}
