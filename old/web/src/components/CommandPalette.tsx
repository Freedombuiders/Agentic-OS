import { useEffect, useMemo, useState } from 'preact/hooks';
import { useLocation } from 'wouter-preact';
import { BOTTOM_NAV, CORE_NAV, GROUP_LABEL, normalizeNavSearch } from '@/lib/nav';
import { paletteOpen } from '@/lib/palette';
import { navItems } from '@/module-host/host';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from '@/components/ui/command';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function CommandPalette() {
  const [, navigate] = useLocation();
  const [query, setQuery] = useState('');
  const open = paletteOpen.value;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        paletteOpen.value = !paletteOpen.value;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { if (open) setQuery(''); }, [open]);
  const modules = navItems.value;
  const entries = useMemo(() => [
    ...CORE_NAV.map((item) => ({ ...item, section: 'Không gian làm việc' })),
    ...modules.map((item) => ({ ...item, section: GROUP_LABEL[item.group] ?? 'Module' })),
    ...BOTTOM_NAV.map((item) => ({ ...item, section: 'Hệ thống' })),
  ].filter((item, index, all) => all.findIndex((other) => other.path === item.path) === index), [modules]);
  const hits = entries.filter((item) => normalizeNavSearch(`${item.label} ${item.section} ${item.path}`).includes(normalizeNavSearch(query.trim())));
  const sections = [...new Set(hits.map((item) => item.section))];
  return (
    <Dialog open={open} onOpenChange={(value) => { paletteOpen.value = value; }}>
      <DialogContent className="shell-palette">
      <DialogHeader className="sr-only"><DialogTitle>Tìm nhanh trang</DialogTitle><DialogDescription>Tìm theo tên trang hoặc đường dẫn. Dùng phím mũi tên để chọn và Enter để mở.</DialogDescription></DialogHeader>
      <Command shouldFilter={false}>
      <CommandInput placeholder="Tìm trang, công việc, tri thức…" aria-label="Tìm nhanh trang" value={query} onValueChange={setQuery} />
      <CommandList>
        <CommandEmpty>Không có trang nào khớp “{query}”.</CommandEmpty>
        {sections.map((section) => (
          <CommandGroup key={section} heading={section}>
            {hits.filter((item) => item.section === section).map((item) => (
              <CommandItem key={item.path} value={item.path} onSelect={() => { paletteOpen.value = false; navigate(item.path); }}>
                <span>{item.label}</span>
                <CommandShortcut>{item.path}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      </Command>
      </DialogContent>
    </Dialog>
  );
}
