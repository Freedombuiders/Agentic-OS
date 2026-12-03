import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { productsI18n } from '@/i18n/products'
import { intlLocale, useLocale } from '@/lib/i18n'
import { errMsg, useKnowledge } from './products-api'

export function KnowledgeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const locale = useLocale()
  const t = productsI18n.useT()
  const q = useKnowledge(open)
  const k = q.data

  const copy = async () => {
    if (!k) return
    try {
      await navigator.clipboard.writeText(k.text)
      toast.success(t('products.knowledge.copied'))
    } catch {
      toast.error(t('products.knowledge.copyError'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('products.knowledge.title')}</DialogTitle>
          <DialogDescription>{t('products.knowledge.description')}</DialogDescription>
        </DialogHeader>
        {q.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : q.isError ? (
          <p className="text-sm text-destructive">{errMsg(q.error)}</p>
        ) : k && k.count === 0 ? (
          <p className="text-sm text-muted-foreground">{t('products.knowledge.empty')}</p>
        ) : k ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                {t('products.knowledge.stats', { count: k.count, chars: k.chars.toLocaleString(intlLocale(locale)) })}
              </p>
              <Button size="sm" onClick={() => void copy()}>{t('products.knowledge.copy')}</Button>
            </div>
            {k.truncated ? (
              <p className="rounded-md border border-warn-border bg-warn text-warn-foreground p-2 text-sm">
                {t('products.knowledge.truncated')}
              </p>
            ) : null}
            <Textarea readOnly value={k.text} className="h-96 font-mono text-xs" />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
