import type { ComponentChildren } from 'preact';

/** The app shell owns Care navigation; this header contains only page actions. */
export function CarePageHeader({ title, actions }: { title: string; actions?: ComponentChildren; breadcrumb?: string; compact?: boolean }) {
  return <header class="care-page-header"><div><p>Chăm sóc khách hàng</p><h1>{title}</h1></div>{actions && <div class="care-page-actions">{actions}</div>}</header>;
}
