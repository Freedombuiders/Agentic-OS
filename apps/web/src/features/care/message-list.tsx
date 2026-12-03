import { AlertCircle, Bot, FileText, Image as ImageIcon, Smartphone, Sticker, Video } from 'lucide-react'
import type { CareMessage, CareThread } from '@aios/shared'
import { cn } from '@/lib/utils'
import { intlLocale, useLocale, type Locale } from '@/lib/i18n'
import { careI18n } from '@/i18n/care'
import { ZaloAvatar } from './zalo-avatar'
import { FileCard, ImageMedia, LinkifiedText, LinkPreviewCard, StickerMedia, VideoMedia, YoutubePreviewCard } from './media-view'
import { MessageActions } from './message-actions'
import { QuoteBlock } from './quote-block'
import { ReactionPill } from './reaction-bar'
import type { ReplyTarget } from './reply-bar'

/** Cuộn tới tin gốc và nháy sáng ngắn. */
function jumpTo(id: number) {
  const el = document.getElementById(`msg-${id}`)
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.classList.add('bg-zalo-soft')
  setTimeout(() => el.classList.remove('bg-zalo-soft'), 1500)
}

const URGENCY = {
  1: { key: 'composer.important' as const, cls: 'text-orange-600 dark:text-orange-400' },
  2: { key: 'composer.urgent' as const, cls: 'text-red-600 dark:text-red-400' },
} as const

function MessageBody({ m, mine }: { m: CareMessage; mine: boolean }) {
  const media = m.media
  const caption = m.text && !(m.kind === 'file' && mine) ? m.text : ''
  if (media && m.kind === 'image' && (media.url || media.thumb)) {
    return <div className="flex flex-col gap-1.5"><ImageMedia media={media} />{caption ? <LinkifiedText text={caption} /> : null}</div>
  }
  if (media && m.kind === 'video' && (media.url || media.thumb)) {
    return <div className="flex flex-col gap-1.5"><VideoMedia media={media} />{caption ? <LinkifiedText text={caption} /> : null}</div>
  }
  if (media && m.kind === 'file') {
    return <div className="flex flex-col gap-1.5"><FileCard media={media} mine={mine} fallbackName={mine ? m.text : undefined} />{caption ? <LinkifiedText text={caption} /> : null}</div>
  }
  if (m.link) {
    return (
      <div className="flex flex-col gap-2">
        {m.text ? <LinkifiedText text={m.text} /> : null}
        {m.link.youtubeId ? <YoutubePreviewCard link={m.link} /> : <LinkPreviewCard link={m.link} />}
      </div>
    )
  }
  if (m.kind === 'text' || m.kind === 'link') return <LinkifiedText text={m.text} />
  return <Attachment m={m} mine={mine} />
}


const GROUP_GAP_MS = 5 * 60_000 // tin cùng phía cách nhau dưới 5 phút gộp một cụm
const DIVIDER_GAP_MS = 60 * 60_000 // cách nhau quá 1 giờ thì chèn mốc thời gian

const hm = (d: Date, locale: Locale) => d.toLocaleTimeString(intlLocale(locale), { hour: '2-digit', minute: '2-digit' })

function dividerLabel(d: Date, locale: Locale): string {
  const now = new Date()
  const y = new Date(now.getTime() - 86_400_000)
  const time = hm(d, locale)
  if (d.toDateString() === now.toDateString()) return careI18n.t('time.dividerToday', { time }, locale)
  if (d.toDateString() === y.toDateString()) return careI18n.t('time.dividerYesterday', { time }, locale)
  return `${time} ${d.toLocaleDateString(intlLocale(locale), { day: '2-digit', month: '2-digit', year: 'numeric' })}`
}

/** Chỉ có emoji (≤ 3): hiện to, không bong bóng — như Zalo. */
const isBigEmoji = (s: string) => {
  const t = s.trim()
  return t.length > 0 && t.length <= 16 && /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+$/u.test(t) && [...t.replace(/\s/g, '')].length <= 6
}

function Attachment({ m, mine }: { m: CareMessage; mine: boolean }) {
  const tr = careI18n.useT()
  const Icon = m.kind === 'image' ? ImageIcon : m.kind === 'sticker' ? Sticker : m.kind === 'video' ? Video : FileText
  const label = m.kind === 'image' ? tr('media.image') : m.kind === 'sticker' ? tr('media.sticker') : m.kind === 'video' ? tr('media.video') : m.kind === 'file' ? tr('media.file') : tr('media.attachment')
  // Tệp do mình gửi lưu tên tệp ở text; ảnh lưu chú thích (có thể rỗng).
  const name = m.kind === 'file' && mine ? m.text : ''
  const caption = m.kind === 'file' && mine ? '' : m.text
  return (
    <div className="flex flex-col gap-1.5">
      <div className={cn('flex items-center gap-2.5 rounded-lg border px-2.5 py-2', mine ? 'border-zalo-mine-border bg-background/60' : 'bg-muted/50')}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-zalo text-white">
          <Icon className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{name || label}</span>
          <span className="block text-xs text-muted-foreground">{mine ? tr('msg.sentViaZalo') : tr('msg.openOnPhone')}</span>
        </span>
      </div>
      {caption ? <span className="whitespace-pre-wrap">{caption}</span> : null}
    </div>
  )
}

function SourceTag({ sender }: { sender: CareMessage['sender'] }) {
  const tr = careI18n.useT()
  if (sender === 'agent') return <span className="inline-flex items-center gap-0.5"><Bot className="size-3" />{tr('common.bot')}</span>
  if (sender === 'self') return <span className="inline-flex items-center gap-0.5"><Smartphone className="size-3" />{tr('msg.sourcePhone')}</span>
  return null
}

export function MessageList({ thread: t, messages, onReply }: { thread: CareThread; messages: CareMessage[]; onReply: (r: ReplyTarget) => void }) {
  const locale = useLocale()
  const tr = careI18n.useT()
  if (messages.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <ZaloAvatar src={t.avatar} name={t.name} isGroup={t.kind === 'group'} collage={t.memberAvatars} memberCount={t.memberCount} size={72} />
        <div className="font-medium">{t.name}</div>
        <p className="text-sm text-muted-foreground">{tr('msg.empty')}</p>
      </div>
    )
  }
  const lastMineIdx = messages.findLastIndex((m) => m.sender !== 'customer')
  const isGroup = t.kind === 'group'
  return (
    <div className="flex flex-col px-4 py-3">
      {messages.map((m, i) => {
        const prev = messages[i - 1]
        const next = messages[i + 1]
        const at = new Date(m.sentAt)
        const mine = m.sender !== 'customer'
        // Cùng một người nói: phía mình gộp chung; phía khách trong nhóm tách theo tên người gửi.
        const sameSide = (a?: CareMessage) => !!a && (a.sender !== 'customer') === mine && (mine || a.senderName === m.senderName)
        const who = isGroup && m.senderName ? m.senderName : t.name
        const gapPrev = prev ? at.getTime() - new Date(prev.sentAt).getTime() : Infinity
        const gapNext = next ? new Date(next.sentAt).getTime() - at.getTime() : Infinity
        const divider = !prev || gapPrev > DIVIDER_GAP_MS || new Date(prev.sentAt).toDateString() !== at.toDateString()
        const first = divider || !sameSide(prev) || gapPrev > GROUP_GAP_MS
        const last = !next || !sameSide(next) || gapNext > GROUP_GAP_MS || gapNext > DIVIDER_GAP_MS
        const recalled = m.recalled
        const sticker = !recalled && m.kind === 'sticker' && !!m.media?.url
        const big = !recalled && !m.link && (sticker || (m.kind === 'text' && isBigEmoji(m.text)))
        const urgency = !recalled && (m.urgency === 1 || m.urgency === 2) ? URGENCY[m.urgency] : null
        const preview = m.text || m.link?.title || m.link?.url || (m.kind === 'image' ? tr('msg.preview.image') : m.kind === 'sticker' ? tr('msg.preview.sticker') : m.kind === 'video' ? tr('msg.preview.video') : m.kind === 'file' ? tr('msg.preview.file') : m.kind === 'link' ? tr('msg.preview.link') : '')
        return (
          <div key={m.id} className="flex flex-col">
            {divider ? (
              <div className="my-3 flex justify-center">
                <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-medium text-white dark:bg-white/15">{dividerLabel(at, locale)}</span>
              </div>
            ) : null}
            <div id={`msg-${m.id}`} className={cn('group/msg flex items-end gap-2 rounded-md transition-colors duration-700', mine ? 'justify-end' : 'justify-start', first ? 'mt-2' : 'mt-0.5', m.reactions.length > 0 && 'mb-3')}>
              {!mine ? (
                <span className="w-9 shrink-0 self-start">
                  {first ? (isGroup && m.senderName ? <ZaloAvatar src={m.senderAvatar} name={who} size={36} /> : <ZaloAvatar src={t.avatar} name={t.name} isGroup={isGroup} collage={t.memberAvatars} memberCount={t.memberCount} size={36} />) : null}
                </span>
              ) : null}
              {mine && !recalled ? <MessageActions m={m} onReply={() => onReply({ id: m.id, name: tr('common.you'), text: preview })} /> : null}
              <div
                className={cn(
                  'relative max-w-[75%] text-[15px] leading-[1.4] break-words',
                  recalled
                    ? 'rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground italic'
                    : big
                      ? 'px-1 text-4xl leading-tight'
                      : cn(
                          'rounded-lg border px-3 py-2 shadow-[0_1px_1px_rgb(0_0_0/0.04)]',
                          mine ? 'border-zalo-mine-border bg-zalo-mine' : 'border-transparent bg-zalo-other',
                        ),
                )}
              >
                {!mine && isGroup && first && m.senderName && !big ? <div className="mb-0.5 text-xs font-medium text-muted-foreground">{m.senderName}</div> : null}
                {recalled ? (
                  tr('msg.recalled')
                ) : (
                  <>
                    {urgency && m.urgency ? (
                      <div className={cn('mb-1 flex items-center gap-1 text-xs font-semibold', urgency.cls)}><AlertCircle className="size-3.5" />{tr(urgency.key)}</div>
                    ) : null}
                    {m.quote ? <QuoteBlock quote={m.quote} onJump={jumpTo} /> : null}
                    {sticker && m.media ? <StickerMedia media={m.media} /> : <MessageBody m={m} mine={mine} />}
                  </>
                )}
                {last && !big && !recalled ? (
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {hm(at, locale)}
                    {m.sender === 'agent' || m.sender === 'self' ? <span className="opacity-80">·</span> : null}
                    <SourceTag sender={m.sender} />
                  </div>
                ) : null}
                {!recalled ? <ReactionPill reactions={m.reactions} /> : null}
              </div>
              {!mine && !recalled ? <MessageActions m={m} onReply={() => onReply({ id: m.id, name: isGroup && m.senderName ? m.senderName : t.name, text: preview })} /> : null}
            </div>
            {big && last ? (
              <div className={cn('mt-0.5 text-[11px] text-muted-foreground', mine ? 'self-end' : 'ml-11')}>{hm(at, locale)}</div>
            ) : null}
            {i === lastMineIdx && i === messages.length - 1 ? (
              <span className="mt-1 self-end rounded-full bg-black/20 px-2 py-px text-[11px] text-white dark:bg-white/15">{tr('msg.sent')}</span>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
