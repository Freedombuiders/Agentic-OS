import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { X } from 'lucide-preact';
import { Button } from './ui/button';
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  width?: number;
  height?: string;
  bodyClassName?: string;
  closeDisabled?: boolean;
  dismissOnBackdrop?: boolean;
  children: ComponentChildren;
  footer?: ComponentChildren;
}

export function Modal({ open, onClose, title, width = 480, height, bodyClassName = '', closeDisabled, dismissOnBackdrop = true, children, footer }: ModalProps) {
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !closeDisabled) onClose(); }}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] min-h-0 flex-col gap-0 overflow-hidden p-0"
        style={{ width: `min(${width}px, calc(100vw - 2rem))`, maxWidth: 'calc(100vw - 2rem)', height }}
        showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={() => { returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
        onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus.current?.focus(); }}
        onEscapeKeyDown={(event) => { if (closeDisabled) event.preventDefault(); }}
        onInteractOutside={(event) => { if (closeDisabled || !dismissOnBackdrop) event.preventDefault(); }}
      >
        <DialogHeader className="flex-row items-center justify-between border-b px-5 py-4 text-left">
          <DialogTitle className="text-lg leading-normal">{title}</DialogTitle>
          <DialogClose asChild><Button type="button" variant="ghost" size="icon" aria-label="Đóng" disabled={closeDisabled}><X size={18} /></Button></DialogClose>
        </DialogHeader>
        <div className={`min-h-0 flex-1 overflow-y-auto p-5 ${bodyClassName}`}>{children}</div>
        {footer && <DialogFooter className="border-t px-5 py-4">{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}
