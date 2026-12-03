import { useState } from 'react'
import { Brain, Check, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react'
import type { BrainFolderView } from '@aios/shared'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { brainI18n } from '@/i18n/brain'
import { FolderDialog } from './folder-dialog'
import { RemoveFolderDialog } from './remove-folder-dialog'

/**
 * Nút "Brain" trên thanh đầu trang: đổi brain đang xem, thêm brain mới, sửa hoặc gỡ brain đang chọn.
 * Thêm xong thì chuyển sang brain mới; gỡ brain đang xem thì quay về brain đầu tiên còn lại.
 */
export function BrainSwitcher({ folders, current, onSelect }: { folders: BrainFolderView[]; current: BrainFolderView | null; onSelect: (id: string) => void }) {
  const t = brainI18n.useT()
  const [dialog, setDialog] = useState(false)
  const [editing, setEditing] = useState<BrainFolderView | null>(null)
  const [removing, setRemoving] = useState<BrainFolderView | null>(null)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 max-w-56 gap-1.5 rounded-[10px] px-2.5 text-[12.5px]" aria-label={t('switcher.aria')}>
            <Brain className="text-tint-foreground" />
            <span className="truncate">{current?.name ?? t('switcher.none')}</span>
            <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-xs text-muted-foreground">{t('switcher.label')}</DropdownMenuLabel>
          {folders.map((f) => (
            <DropdownMenuItem key={f.id} onSelect={() => onSelect(f.id)} title={f.path}>
              <Check className={f.id === current?.id ? '' : 'invisible'} />
              <span className="truncate">{f.name}</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => { setEditing(null); setDialog(true) }}>
            <Plus /> {t('switcher.add')}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!current} onSelect={() => { setEditing(current); setDialog(true) }}>
            <Pencil /> {t('switcher.edit', { name: current?.name ?? '' })}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" disabled={!current} onSelect={() => setRemoving(current)}>
            <Trash2 /> {t('switcher.remove', { name: current?.name ?? '' })}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <FolderDialog open={dialog} onOpenChange={setDialog} folder={editing} onSaved={(f) => { if (!editing) onSelect(f.id) }} />
      <RemoveFolderDialog
        folder={removing}
        onClose={() => setRemoving(null)}
        onRemoved={(id) => {
          const next = folders.find((f) => f.id !== id)
          if (id === current?.id && next) onSelect(next.id)
        }}
      />
    </>
  )
}
