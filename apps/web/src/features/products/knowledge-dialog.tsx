import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { errMsg, useKnowledge } from './products-api'

export function KnowledgeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const q = useKnowledge(open)
  const k = q.data

  const copy = async () => {
    if (!k) return
    try {
      await navigator.clipboard.writeText(k.text)
      toast.success('Đã sao chép.')
    } catch {
      toast.error('Không sao chép được, hãy bôi đen và sao chép thủ công.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Kiến thức cho bot</DialogTitle>
          <DialogDescription>
            Bot Zalo tự đọc phần này khi soạn nháp. Với Facebook/Messenger: sao chép và dán vào kiến thức của bot.
          </DialogDescription>
        </DialogHeader>
        {q.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : q.isError ? (
          <p className="text-sm text-destructive">{errMsg(q.error)}</p>
        ) : k && k.count === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có sản phẩm nào ở trạng thái Đang bán hoặc Sắp mở nên bot chưa có gì để đọc.</p>
        ) : k ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{k.count} sản phẩm · {k.chars.toLocaleString('vi-VN')} ký tự</p>
              <Button size="sm" onClick={() => void copy()}>Sao chép</Button>
            </div>
            {k.truncated ? (
              <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-sm">
                Nội dung quá dài nên đã bị cắt bớt khi đưa cho bot. Hãy rút gọn các file .md.
              </p>
            ) : null}
            <Textarea readOnly value={k.text} className="h-96 font-mono text-xs" />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
