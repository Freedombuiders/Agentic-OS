import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent } from '@/components/ui/dropdown-menu';

/** Business menu shared by the assignee and snooze controls. */
export function PopoverMenu({ label, className, content, children, testId, disabled, align = 'right', menuLabel }: {
  label: string; className?: string; content: ComponentChildren;
  children: (close: () => void) => ComponentChildren; testId?: string; disabled?: boolean;
  align?: 'left' | 'right'; menuLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return <DropdownMenu open={open} onOpenChange={setOpen}>
    <DropdownMenuTrigger asChild><Button variant="outline" className={className} aria-label={label} disabled={disabled} data-testid={testId}>{content}</Button></DropdownMenuTrigger>
    <DropdownMenuContent align={align === 'right' ? 'end' : 'start'} aria-label={menuLabel ?? label} className="care-shared-menu">{children(() => setOpen(false))}</DropdownMenuContent>
  </DropdownMenu>;
}
