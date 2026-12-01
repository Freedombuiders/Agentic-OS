import type { ComponentChildren } from 'preact';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

export function SideDrawer({ title, width = 560, onClose, footer, children, testId }: {
  title: string; width?: number; onClose: () => void; footer?: ComponentChildren; children: ComponentChildren; testId?: string;
}) {
  return <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
    <SheetContent className="care-sheet flex w-full flex-col gap-0 p-0 sm:max-w-none" style={{ maxWidth: `min(${width}px, 100vw)` }} data-testid={testId}>
      <SheetHeader className="border-b p-6 pr-12"><SheetTitle>{title}</SheetTitle><SheetDescription className="sr-only">Xem và cập nhật thông tin</SheetDescription></SheetHeader>
      <div class="cch-drawer-body flex-1 overflow-y-auto p-6">{children}</div>
      {footer && <SheetFooter className="border-t p-4">{footer}</SheetFooter>}
    </SheetContent>
  </Sheet>;
}
export type EditorPresentation = 'modal' | 'drawer';
export function EditorShell({ presentation = 'modal', title, width = 620, onClose, footer, children }: {
  presentation?: EditorPresentation; title: string; width?: number; onClose: () => void; footer: ComponentChildren; children: ComponentChildren;
}) {
  if (presentation === 'drawer') return <SideDrawer title={title} width={width} onClose={onClose} footer={footer} testId="cch-rule-drawer">{children}</SideDrawer>;
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent style={{ maxWidth: `min(${width}px, calc(100vw - 32px))` }}><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription className="sr-only">Cập nhật cấu hình</DialogDescription></DialogHeader><div class="max-h-[65vh] overflow-y-auto">{children}</div><DialogFooter>{footer}</DialogFooter></DialogContent></Dialog>;
}
