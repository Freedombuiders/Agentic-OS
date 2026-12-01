import type { ComponentChildren } from 'preact';
import { Button } from './ui/button';

export interface PageHeaderProps {
  title: string;
  breadcrumb?: ComponentChildren;
  actions?: ComponentChildren;
  tabs?: ComponentChildren;
  compact?: boolean;
  description?: ComponentChildren;
  className?: string;
}

export function PageHeader({ title, breadcrumb, actions, tabs, compact, description, className = '' }: PageHeaderProps) {
  return (
    <header className={`${compact ? 'mb-4' : 'mb-6'} ${className}`}>
      {breadcrumb && <div class="hint mb-0.5">{breadcrumb}</div>}
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1 className={`m-0 font-semibold tracking-tight ${compact ? 'text-[26px]' : 'text-[28px]'}`}>{title}</h1>
        {actions && <div class="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {description && <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">{description}</p>}
      {tabs && <div class="mt-3 flex flex-wrap gap-1 border-b border-[var(--color-border)]">{tabs}</div>}
    </header>
  );
}

export type TabProps = { label: string; active?: boolean; count?: number; onClick?: () => void };

const TAB_BASE = '-mb-px cursor-pointer border-0 border-b-2 bg-transparent px-3 py-1.5 text-[12px]';
const TAB_ON = 'border-[var(--color-accent)] font-medium text-[var(--color-text)]';
const TAB_OFF = 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]';

export function Tab(props: TabProps) {
  const { label, active = false, count, onClick } = props;
  const suffix = count === undefined ? null : <span class="ml-1.5 text-[var(--color-text-faint)]">{count}</span>;
  return (
    <Button type="button" variant="ghost" aria-current={active ? 'page' : undefined} className={`${TAB_BASE} rounded-b-none ${active ? TAB_ON : TAB_OFF}`} onClick={onClick}>
      {label}
      {suffix}
    </Button>
  );
}
