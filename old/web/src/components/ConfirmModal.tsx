import { useRef } from 'preact/hooks';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './ui/alert-dialog';
import { Button } from './ui/button';

export interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  detail?: string;
}

export function ConfirmModal({ open, onClose, onConfirm, title, body, confirmLabel = 'Xác nhận', cancelLabel = 'Huỷ', destructive = false, loading = false, detail }: ConfirmModalProps) {
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <AlertDialog open={open} onOpenChange={(next) => { if (!next && !loading) onClose(); }}>
      <AlertDialogContent className="sm:max-w-[420px]"
        onOpenAutoFocus={() => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
        onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus.current?.focus(); }}
        onEscapeKeyDown={(event) => { if (loading) event.preventDefault(); }}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body || 'Vui lòng xác nhận trước khi tiếp tục.'}</AlertDialogDescription>
          {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <Button type="button" variant={destructive ? 'destructive' : 'default'} disabled={loading} aria-busy={loading} onClick={onConfirm}>
            {loading ? 'Đang xử lý…' : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
