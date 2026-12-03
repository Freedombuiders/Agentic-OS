import type { BrainFolderView } from '@aios/shared'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { brainI18n } from '@/i18n/brain'

export function FolderSelect({ folders, value, onChange, className }: { folders: BrainFolderView[]; value: string | null; onChange: (id: string) => void; className?: string }) {
  const t = brainI18n.useT()
  return (
    <Select value={value ?? undefined} onValueChange={onChange}>
      <SelectTrigger className={className ?? 'h-11 w-full md:h-9 md:w-56'} aria-label={t('folderSelect.aria')}><SelectValue placeholder={t('folderSelect.placeholder')} /></SelectTrigger>
      <SelectContent>
        {folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

/** Thư mục đang chọn: theo URL nếu hợp lệ, không thì thư mục đầu tiên. */
export function pickFolder(folders: BrainFolderView[] | undefined, id: string | null): BrainFolderView | null {
  if (!folders?.length) return null
  return folders.find((f) => f.id === id) ?? folders[0]!
}
