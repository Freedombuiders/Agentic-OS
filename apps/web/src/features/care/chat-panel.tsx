import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bot, CheckCircle2, MessagesSquare, PanelRight, RotateCcw, Upload } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useLocale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { modeLabel, useCareMutations, useThreadDetail } from './care-api'
import { ThreadBotControls } from './thread-bot-controls'
import { DraftReview } from './draft-review'
import { ChatComposer, type ChatComposerHandle } from './chat-composer'
import { MessageList } from './message-list'
import type { ReplyTarget } from './reply-bar'
import { ZaloAvatar } from './zalo-avatar'
import { nickName, useNickMap } from './nick-utils'
import { ThreadTagBar } from './thread-tag-bar'
import { PancakeCrm } from './pancake-crm'

function HeaderButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={active}
          onClick={onClick}
          className={cn(
            'flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
            active && 'bg-zalo-soft text-zalo hover:bg-zalo-soft hover:text-zalo',
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function ChatPanel({
  conversationId,
  onBack,
  infoOpen,
  onToggleInfo,
}: {
  conversationId: number | null
  onBack: () => void
  infoOpen: boolean
  onToggleInfo: () => void
}) {
  const locale = useLocale()
  const tr = careI18n.useT()
  const detail = useThreadDetail(conversationId)
  const nicks = useNickMap()
  const { markRead, patchThread } = useCareMutations()
  const endRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<ChatComposerHandle>(null)
  const [dragging, setDragging] = useState(false)
  const [reply, setReply] = useState<{ threadId: number | null; target: ReplyTarget } | null>(null)
  const replyTo = reply && reply.threadId === conversationId ? reply.target : null
  const setReplyTo = (target: ReplyTarget | null) => setReply(target && { threadId: conversationId, target })
  const data = detail.data
  const lastId = data?.messages.at(-1)?.id

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [lastId, conversationId, data?.draft?.id])
  useEffect(() => {
    if (conversationId != null && data && data.thread.unread > 0) markRead.mutate(conversationId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, data?.thread.unread])

  if (conversationId == null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-zalo-chat p-6 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-zalo-soft text-zalo">
          <MessagesSquare className="size-8" />
        </span>
        <div className="font-medium">{tr('chat.welcomeTitle')}</div>
        <p className="max-w-xs text-sm text-muted-foreground">{tr('chat.welcomeDesc')}</p>
      </div>
    )
  }
  if (!data) {
    return <div className="flex h-full items-center justify-center bg-zalo-chat p-6 text-sm text-muted-foreground">{detail.isError ? tr('chat.loadError') : tr('common.loading')}</div>
  }
  const t = data.thread
  const e = t.effective
  const nick = nicks.byId.get(t.accountId)
  const isPancake = t.kind === 'dm' && t.accountId.startsWith('pk:')

  return (
    <div
      className="relative flex h-full min-h-0 flex-col"
      onDragOver={(ev) => { if (ev.dataTransfer.types.includes('Files') && !t.optedOut) { ev.preventDefault(); setDragging(true) } }}
      onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node)) setDragging(false) }}
      onDrop={(ev) => {
        ev.preventDefault()
        setDragging(false)
        composerRef.current?.addFiles([...ev.dataTransfer.files])
      }}
    >
      <header className="flex min-h-16 shrink-0 items-center gap-3 border-b bg-card px-3 py-1.5">
        <button type="button" className="rounded-md p-1.5 hover:bg-muted lg:hidden" onClick={onBack} aria-label={tr('chat.backToList')}>
          <ArrowLeft className="size-5" />
        </button>
        <button type="button" onClick={onToggleInfo} className="flex min-w-0 items-center gap-3 text-left">
          <ZaloAvatar src={t.avatar} name={t.name} isGroup={t.kind === 'group'} collage={t.memberAvatars} memberCount={t.memberCount} size={44} />
          <span className="min-w-0">
            <span className="block truncate text-base font-semibold">{t.name}</span>
            <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              {t.kind === 'group' ? (t.memberCount ? tr('chat.membersCount', { count: t.memberCount }) : tr('chat.zaloGroup')) : t.phone || (isPancake ? 'Pancake' : tr('chat.zaloCustomer'))}
              {nick && nicks.list.length > 1 ? <><span>·</span>{tr('chat.viaNick', { name: nickName(nick) })}</> : null}
              <span>·</span>
              <Bot className="size-3" />
              {tr('chat.autoReplyStatus', { bot: e.botName ?? tr('chat.noBot'), mode: modeLabel(e.mode, locale) })}
            </span>
            {t.pancake && (t.pancake.assignees.length || t.pancake.lastSentBy || t.pancake.adIds.length) ? (
              <span className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                {t.pancake.assignees.length ? <span>{tr('pk.assigned', { names: t.pancake.assignees.map((a) => a.name).join(', ') })}</span> : null}
                {t.pancake.lastSentBy ? <><span>·</span><span>{tr('pk.lastBy', { name: t.pancake.lastSentBy })}</span></> : null}
                {t.pancake.adIds.length ? <><span>·</span><span className="rounded bg-amber-500/15 px-1 text-amber-700 dark:text-amber-400">{tr('pk.fromAd')}</span></> : null}
              </span>
            ) : null}
          </span>
        </button>
        {t.needsHuman ? <span className="shrink-0 rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-600 dark:text-red-400">{tr('list.needsYou')}</span> : null}
        <div className="ml-auto flex items-center gap-0.5">
          {isPancake && <PancakeCrm key={t.id} thread={t} pageName={nick ? nickName(nick) : t.accountId} />}
          <Popover>
            <Tooltip>
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>
                  <button type="button" aria-label={tr('chat.botForConversation')} className="flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                    <Bot className="size-5" />
                  </button>
                </PopoverTrigger>
              </TooltipTrigger>
              <TooltipContent>{tr('chat.botForConversation')}</TooltipContent>
            </Tooltip>
            <PopoverContent align="end" className="w-96 p-0">
              <ThreadBotControls thread={t} />
            </PopoverContent>
          </Popover>
          <HeaderButton
            label={t.status === 'done' ? tr('chat.reopen') : tr('chat.markDone')}
            onClick={() => patchThread.mutate({ id: t.id, patch: { status: t.status === 'done' ? 'reply' : 'done' } })}
          >
            {t.status === 'done' ? <RotateCcw className="size-5" /> : <CheckCircle2 className="size-5" />}
          </HeaderButton>
          <span className="hidden lg:block">
            <HeaderButton label={tr('chat.info')} active={infoOpen} onClick={onToggleInfo}>
              <PanelRight className="size-5" />
            </HeaderButton>
          </span>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto bg-zalo-chat">
        <MessageList thread={t} messages={data.messages} onReply={(r) => { setReplyTo(r); composerRef.current?.focus() }} />
        {data.draft ? <DraftReview key={`${data.draft.id}-${data.draft.revision}`} draft={data.draft} /> : null}
        <div ref={endRef} />
      </div>

      {t.kind === 'dm' ? <ThreadTagBar thread={t} /> : null}
      <ChatComposer key={t.id} ref={composerRef} thread={t} replyTo={replyTo} onClearReply={() => setReplyTo(null)} />

      {dragging ? (
        <div className="pointer-events-none absolute inset-2 z-10 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zalo bg-zalo-soft/90 text-zalo">
          <Upload className="size-8" />
          <span className="text-sm font-medium">{tr('chat.dropFiles')}</span>
        </div>
      ) : null}
    </div>
  )
}
