import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { CrmCustomer } from '../pages/CrmCustomer';
import type { CrmApi } from '../lib/types';

/** Read the same customer detail in context without losing table filters. */
export function CustomerDetailSheet({ id, api, now, onClose }: { id: string; api: CrmApi; now?: () => number; onClose: () => void }) {
  return <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
    <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-[1100px]" data-testid="crm-customer-sheet">
      <SheetHeader className="sr-only"><SheetTitle>Hồ sơ khách hàng</SheetTitle><SheetDescription>Thông tin, lịch sử và việc chăm sóc của khách</SheetDescription></SheetHeader>
      <CrmCustomer api={api} id={id} now={now} />
    </SheetContent>
  </Sheet>;
}
