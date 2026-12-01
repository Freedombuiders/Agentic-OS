import { Inbox, Loader2, TriangleAlert } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { Card, CardContent } from './ui/card';

export interface PageStateProps {
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  /** next-step action shown under an empty state */
  action?: ComponentChildren;
}

/** Renders nothing when there is nothing to show (loading, error and empty are all false). */
export function PageState({ loading, error, empty, emptyTitle = 'Chưa có gì ở đây', emptyDescription, action }: PageStateProps) {
  if (loading) {
    return (
      <div role="status" aria-live="polite" class="flex items-center justify-center gap-2 py-12 text-muted-foreground">
        <Loader2 size={15} class="animate-spin" /> Đang tải…
      </div>
    );
  }
  if (error) {
    return (
      <Alert variant="destructive" role="alert">
        <TriangleAlert size={15} class="mt-0.5 shrink-0" />
        <AlertTitle>Không tải được dữ liệu</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (empty) {
    return (
      <Card className="border-dashed shadow-none">
      <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
        <div className="mb-2 rounded-xl bg-muted p-3"><Inbox size={24} class="text-muted-foreground" /></div>
        <h2 class="text-base font-semibold">{emptyTitle}</h2>
        {emptyDescription && <div class="hint max-w-md">{emptyDescription}</div>}
        {action && <div class="mt-2">{action}</div>}
      </CardContent>
      </Card>
    );
  }
  return null;
}
