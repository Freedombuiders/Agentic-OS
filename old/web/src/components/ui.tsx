// Existing page API, composed from the shared shadcn foundation.
import type { ComponentChildren } from 'preact';
import { Card as UiCard, CardHeader, CardTitle, CardContent } from './ui/card';
import { Label } from './ui/label';
import { cn } from '@/lib/utils';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ComponentChildren }) {
  return (
    <Label className="block space-y-1.5 text-sm leading-normal">
      <span className="block">{label}</span>
      {children}
      {hint && <span class="hint mt-1 block">{hint}</span>}
    </Label>
  );
}

export function Card({ title, actions, children, class: cls, className }: { title?: string; actions?: ComponentChildren; children: ComponentChildren; class?: string; className?: string }) {
  return (
    <UiCard className={cn('gap-4 py-5', cls, className)}>
      {(title || actions) && (
        <CardHeader className="flex-row items-center justify-between gap-3 px-5">
          {title && <CardTitle className="text-base">{title}</CardTitle>}
          {actions}
        </CardHeader>
      )}
      <CardContent className="px-5">{children}</CardContent>
    </UiCard>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ComponentChildren; sub?: string }) {
  return (
    <UiCard className="gap-0 p-5">
      <div class="hint">{label}</div>
      <div class="mt-0.5 text-[22px] font-semibold leading-tight">{value}</div>
      {sub && <div class="hint mt-0.5">{sub}</div>}
    </UiCard>
  );
}

export function Markdown({ html, class: cls = '' }: { html: string; class?: string }) {
  return <div class={`md ${cls}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
