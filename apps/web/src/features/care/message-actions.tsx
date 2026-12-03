import { useState } from 'react'
import { Copy, CornerUpLeft, Ellipsis, SmilePlus, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import type { CareMessage } from '@aios/shared'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { careI18n } from '@/i18n/care'
import { useCareMutations } from './care-api'
import { ReactionBar } from './reaction-bar'

const BTN = 'flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-zalo disabled:pointer-events-none disabled:opacity-40'

function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Thanh công cụ cạnh bong bóng: Reply, React, Copy, ⋯ (Thu hồi). Hiện khi rê chuột hoặc focus bàn phím. */
export function MessageActions({ m, onReply }: { m: CareMessage; onReply: () => void }) {
  const t = careI18n.useT()
  const { react, recall } = useCareMutations()
  const [reactOpen, setReactOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const myReaction = m.reactions.find((r) => r.mine)?.emoji ?? null
  const canCopy = m.text.trim().length > 0

  return (
    <>
      <div className="flex shrink-0 items-center gap-0.5 self-center rounded-lg bg-muted/80 p-0.5 opacity-0 transition-opacity group-hover/msg:opacity-100 group-focus-within/msg:opacity-100 has-[[data-state=open]]:opacity-100">
        <Tip label={t('msg.reply')}>
          <button type="button" aria-label={t('msg.reply')} disabled={!m.canReact} onClick={onReply} className={BTN}><CornerUpLeft className="size-4" /></button>
        </Tip>
        <Popover open={reactOpen} onOpenChange={setReactOpen}>
          <Tip label={t('msg.react')}>
            <PopoverTrigger asChild>
              <button type="button" aria-label={t('msg.react')} disabled={!m.canReact} className={BTN}><SmilePlus className="size-4" /></button>
            </PopoverTrigger>
          </Tip>
          <PopoverContent side="top" className="w-auto rounded-full p-1">
            <ReactionBar
              mine={myReaction}
              onPick={(emoji) => {
                setReactOpen(false)
                react.mutate({ msgId: m.id, emoji: emoji === myReaction ? null : emoji }, { onError: (e) => toast.error(e.message) })
              }}
            />
          </PopoverContent>
        </Popover>
        <Tip label={t('msg.copy')}>
          <button
            type="button"
            aria-label={t('msg.copy')}
            disabled={!canCopy}
            onClick={() => navigator.clipboard.writeText(m.text).then(() => toast.success(t('msg.copied')), () => toast.error(t('msg.copyFailed')))}
            className={BTN}
          >
            <Copy className="size-4" />
          </button>
        </Tip>
        {m.canRecall ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-label={t('msg.more')} className={BTN}><Ellipsis className="size-4" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}><Undo2 /> {t('msg.recall')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('msg.recallTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('msg.recallDesc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('msg.keep')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => recall.mutate(m.id, { onError: (e) => toast.error(e.message) })}>{t('msg.recall')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
