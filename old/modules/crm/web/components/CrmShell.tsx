import { Button } from '@/components/ui/button';
import '@modules/care/web/styles/care-redesign.css';
import { Input } from '@/components/ui/input';
import { FolderOpen } from 'lucide-preact';
import type { ComponentChildren } from 'preact';
import { Link } from 'wouter-preact';
import type { CrmStatus } from '../lib/types';

export const PATH_STAGES = '/m/crm/stages';
export const PATH_ALL = '/m/crm/all';
export const PATH_TOP = '/m/crm/top';
export const pathOfCustomer = (id: string) => `/m/crm/customer/${encodeURIComponent(id)}`;

/** The screens read the database; this only says why no note exists yet. */
export function NotConfiguredBanner({ status }: { status: CrmStatus | null }) {
  if (!status || status.state !== 'chua-cau-hinh') return null;
  return (
    <div role="status" data-testid="crm-not-configured" class="mx-4 mb-6 flex flex-wrap items-center gap-3 rounded-xl border bg-muted/40 px-4 py-3 text-xs text-muted-foreground md:mx-6">
      <FolderOpen size={16} class="shrink-0" aria-hidden="true" />
      <span class="min-w-0 flex-1"><strong class="font-medium">Chưa chọn thư mục Second Brain cho ghi chú khách.</strong> Hồ sơ và việc chăm sóc vẫn dùng được từ dữ liệu trong máy.</span>
      <Button variant="ghost" size="sm" asChild><Link href="/modules">Chọn thư mục trong Module CRM</Link></Button>
    </div>
  );
}

const TAB = 'inline-flex min-h-[36px] items-center rounded-[7px] px-3 text-[13px] font-semibold';

export function CrmShell(props: {
  current: 'stages' | 'all' | 'top' | 'customer';
  status: CrmStatus | null;
  search?: string;
  onSearch?: (v: string) => void;
  /** extra header content (the best-customers page puts its line and button here) */
  aside?: ComponentChildren;
  children: ComponentChildren;
}) {
  const { current, status, search, onSearch, aside, children } = props;
  return (
    <div class="crm-workspace flex min-h-full min-w-0 flex-col text-sm" data-testid={`crm-${current}`}>
      {current !== 'customer' && <header class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--color-border)] gap-4 px-4 py-6 md:px-6">
        <h1 class="m-0 text-[28px] font-semibold tracking-tight">Khách hàng</h1>
        <nav aria-label="Cách xem khách hàng" class="flex gap-1 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-card)] p-1">
          <Button variant="ghost" asChild><Link href={PATH_STAGES} aria-current={current === 'stages' ? 'page' : undefined} class={`${TAB} ${current === 'stages' ? '!bg-[var(--color-accent)] !text-[var(--color-on-accent)]' : '!text-[var(--color-control-text)]'}`}>Giai đoạn</Link></Button>
          <Button variant="ghost" asChild><Link href={PATH_ALL} aria-current={current === 'all' ? 'page' : undefined} class={`${TAB} ${current === 'all' ? '!bg-[var(--color-accent)] !text-[var(--color-on-accent)]' : '!text-[var(--color-control-text)]'}`}>Tất cả khách</Link></Button>
          <Button variant="ghost" asChild><Link href={PATH_TOP} aria-current={current === 'top' ? 'page' : undefined} class={`${TAB} ${current === 'top' ? '!bg-[var(--color-accent)] !text-[var(--color-on-accent)]' : '!text-[var(--color-control-text)]'}`} data-testid="crm-tab-top">Khách tốt nhất</Link></Button>
        </nav>
        {aside}
        {onSearch && (
          <Input
            type="search"
            className="field ml-auto !h-10 min-w-0 flex-[0_1_260px]"
            aria-label="Tìm khách"
            placeholder="Tên, số điện thoại, thẻ"
            value={search ?? ''}
            onInput={(e) => onSearch((e.target as HTMLInputElement).value)}
            data-testid="crm-search"
          />
        )}
      </header>}
      {children}
      <NotConfiguredBanner status={status} />
    </div>
  );
}
