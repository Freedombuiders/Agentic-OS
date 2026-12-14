import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { AlertCircle, Bell, FileText, Image as ImageIcon, LoaderCircle, Paperclip, SendHorizontal, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import type { CareMember, CareQuickReply, CareThread } from '@aios/shared'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'
import { ALL_MEMBER, newRequestId, useCareMutations, useMembers, useQuickReplies, type CareMention } from './care-api'
import { MentionList } from './mention-popover'
import { ReplyBar, type ReplyTarget } from './reply-bar'
import { StickerPicker } from './sticker-picker'
import { EmojiPicker } from './emoji-picker'
import { QuickReplies, rankSlash, SlashReplyList } from './quick-replies'

const MAX_BYTES = 25 * 1024 * 1024
const MAX_FILES = 10
const IMAGE_RE = /^image\/(png|jpe?g|gif|webp)$/

/** fromTemplate: ảnh lấy từ tin nhắn mẫu; khi có, chữ gửi trước rồi tới ảnh (như shop gửi mẫu trên Pancake). */
interface Pending { key: string; file: File; url: string | null; requestId: string; fromTemplate?: boolean }

export interface ChatComposerHandle { addFiles: (files: File[]) => void; focus: () => void }

function ToolButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
          className="flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-zalo disabled:pointer-events-none disabled:opacity-40"
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

const sizeText = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

/** Ô soạn kiểu Zalo Web: thanh công cụ (ảnh, tệp, tin nhanh, nhờ bot) + ô nhập + emoji + nút gửi/👍. */
const URGENCY_CHIP = [
  null,
  { key: 'composer.important' as const, cls: 'bg-orange-500/15 text-orange-600 dark:text-orange-400' },
  { key: 'composer.urgent' as const, cls: 'bg-red-500/15 text-red-600 dark:text-red-400' },
] as const
const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()

/** Tìm lại vị trí các @tên đã chọn theo thứ tự trong chữ cuối cùng; tên bị xoá thì bỏ. */
function resolveMentions(body: string, picked: CareMember[]): CareMention[] {
  const out: CareMention[] = []
  let from = 0
  for (const m of picked) {
    const token = `@${m.name}`
    const pos = body.indexOf(token, from)
    if (pos < 0) continue
    out.push({ uid: m.uid, pos, len: token.length })
    from = pos + token.length
  }
  return out
}

export function ChatComposer({ ref, thread: t, replyTo, onClearReply }: { ref?: Ref<ChatComposerHandle>; thread: CareThread; replyTo: ReplyTarget | null; onClearReply: () => void }) {
  const tr = careI18n.useT()
  const { send, sendAttachment, askBot, sendSticker } = useCareMutations()
  const isGroup = t.kind === 'group'
  const [urgency, setUrgency] = useState<0 | 1 | 2>(0)
  const [picked, setPicked] = useState<CareMember[]>([])
  const [mention, setMention] = useState<{ at: number; q: string } | null>(null)
  const [mentionIdx, setMentionIdx] = useState(0)
  const members = useMembers(t.id, isGroup)
  // Gõ "/" đầu dòng hoặc sau dấu cách: hiện tin nhắn mẫu, gõ tiếp để lọc theo ký tự tắt/nội dung.
  const [slash, setSlash] = useState<{ at: number; q: string } | null>(null)
  const [slashIdx, setSlashIdx] = useState(0)
  const quick = useQuickReplies(t.accountId)
  const [text, setText] = useState('')
  const [requestId, setRequestId] = useState(newRequestId)
  const [files, setFiles] = useState<Pending[]>([])
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const imageRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const filesRef = useRef(files)
  useEffect(() => { filesRef.current = files }, [files])

  // Nơi gọi đặt key={thread.id}: đổi hội thoại là dựng lại ô soạn (xoá chữ + tệp chờ). Desktop thì đưa con trỏ vào ô nhập.
  useEffect(() => { if (window.innerWidth >= 768) inputRef.current?.focus() }, [])
  useEffect(() => () => filesRef.current.forEach((p) => p.url && URL.revokeObjectURL(p.url)), [])

  const locked = t.optedOut
  const busy = send.isPending || uploading

  const addFiles = (list: File[], fromTemplate = false) => {
    if (locked) return
    const ok: Pending[] = []
    for (const f of list) {
      if (f.size === 0) continue
      if (f.size > MAX_BYTES) { toast.error(tr('composer.fileTooBig', { name: f.name })); continue }
      ok.push({ key: crypto.randomUUID(), file: f, url: IMAGE_RE.test(f.type) ? URL.createObjectURL(f) : null, requestId: newRequestId(), fromTemplate })
    }
    setFiles((prev) => {
      const next = [...prev, ...ok]
      if (next.length > MAX_FILES) toast.info(tr('composer.maxFiles', { max: MAX_FILES }))
      next.slice(MAX_FILES).forEach((p) => p.url && URL.revokeObjectURL(p.url))
      return next.slice(0, MAX_FILES)
    })
    inputRef.current?.focus()
  }
  useImperativeHandle(ref, () => ({ addFiles: (list: File[]) => addFiles(list), focus: () => inputRef.current?.focus() }))

  const removeFile = (key: string) =>
    setFiles((prev) => prev.filter((p) => { if (p.key === key && p.url) URL.revokeObjectURL(p.url); return p.key !== key }))

  /** Mẫu có ảnh: tải ảnh qua AIOS rồi đưa vào hàng chờ gửi (xem trước, bỏ được từng ảnh; chữ đi trước, ảnh sau). */
  const attachReplyImages = async (r: CareQuickReply) => {
    const count = Math.min(r.parts.reduce((n, p) => n + p.images.length, 0), MAX_FILES)
    if (!count) return
    const list: File[] = []
    for (let i = 0; i < count; i++) {
      try {
        const res = await fetch(`/api/care/quick-replies/${r.id}/images/${i}`)
        if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `HTTP ${res.status}`)
        const blob = await res.blob()
        const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? `mau-${r.id}-${i + 1}.jpg`
        list.push(new File([blob], name, { type: blob.type }))
      } catch (e) {
        toast.error(tr('composer.quickImageFailed', { n: i + 1, error: e instanceof Error ? e.message : '' }))
      }
    }
    addFiles(list, true)
  }

  const pickReply = (r: CareQuickReply) => { insert(r.text); void attachReplyImages(r) }

  const insert = (s: string) => {
    const el = inputRef.current
    if (!el) { setText((v) => v + s); return }
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? text.length
    const next = text.slice(0, start) + s + text.slice(end)
    setText(next)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + s.length, start + s.length) })
  }

  const mentionItems = mention
    ? [ALL_MEMBER, ...(members.data ?? [])].filter((m) => fold(m.name).includes(fold(mention.q))).slice(0, 30)
    : []

  const slashItems = slash ? rankSlash(quick.data?.quickReplies ?? [], slash.q) : []

  /** Cập nhật gợi ý @ và gợi ý "/" theo chữ và vị trí con trỏ. */
  const detectMention = (value: string, caret: number) => {
    const sm = /(^|\s)\/([^\s/]{0,40})$/.exec(value.slice(0, caret))
    if (sm) { setSlash({ at: caret - sm[2].length - 1, q: sm[2] }); setSlashIdx(0) } else setSlash(null)
    if (!isGroup) return
    const m = /(^|\s)@([^\s@]{0,30})$/.exec(value.slice(0, caret))
    if (m) { setMention({ at: caret - m[2].length - 1, q: m[2] }); setMentionIdx(0) } else setMention(null)
  }

  const pickSlash = (r: CareQuickReply) => {
    const el = inputRef.current
    if (!slash || !el) return
    const caret = el.selectionStart ?? text.length
    setText(text.slice(0, slash.at) + r.text + text.slice(caret))
    setSlash(null)
    void attachReplyImages(r)
    const pos = slash.at + r.text.length
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos, pos) })
  }

  const pickMention = (m: CareMember) => {
    const el = inputRef.current
    if (!mention || !el) return
    const caret = el.selectionStart ?? text.length
    const token = `@${m.name} `
    setText(text.slice(0, mention.at) + token + text.slice(caret))
    setPicked((p) => [...p, m])
    setMention(null)
    const pos = mention.at + token.length
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos, pos) })
  }

  const sendText = (body: string, rid: string, onDone?: () => void, extra?: { mentions?: CareMention[]; withMeta?: boolean }) =>
    send.mutate(
      { id: t.id, text: body, requestId: rid, ...(extra?.withMeta ? { replyToId: replyTo?.id, mentions: isGroup ? extra.mentions : undefined, urgency } : {}) },
      {
        onSuccess: () => { onDone?.(); setRequestId(newRequestId()); if (extra?.withMeta) { setUrgency(0); setPicked([]); onClearReply() } },
        // Lỗi (chặn, từ chối): đổi requestId để lần bấm sau là một yêu cầu mới.
        onError: (e) => { toast.error(e.message); setRequestId(newRequestId()) },
      },
    )

  const submit = async () => {
    if (busy || locked) return
    const body = text.trim()
    if (files.length === 0) {
      if (body) sendText(body, requestId, () => setText(''), { withMeta: true, mentions: resolveMentions(body, picked) })
      return
    }
    // Có tệp: gửi lần lượt; chữ đi kèm làm chú thích của tệp cuối. Có ảnh mẫu: chữ gửi trước thành một tin riêng.
    setUploading(true)
    let caption = body
    try {
      if (body && files.some((f) => f.fromTemplate)) {
        try {
          await send.mutateAsync({ id: t.id, text: body, requestId, replyToId: replyTo?.id, mentions: isGroup ? resolveMentions(body, picked) : undefined, urgency })
        } catch (e) {
          toast.error(e instanceof Error ? e.message : tr('composer.sendFailed'))
          setRequestId(newRequestId())
          return
        }
        setText(''); setRequestId(newRequestId()); setUrgency(0); setPicked([]); onClearReply()
        caption = ''
      }
      for (let i = 0; i < files.length; i++) {
        const p = files[i]
        const last = i === files.length - 1
        try {
          await sendAttachment.mutateAsync({ id: t.id, file: p.file, caption: last && caption ? caption : undefined, requestId: p.requestId })
        } catch (e) {
          toast.error(`${p.file.name}: ${e instanceof Error ? e.message : tr('composer.sendFailed')}`)
          // Tệp lỗi và các tệp sau giữ lại, mỗi tệp một requestId mới để bấm gửi lại.
          setFiles((prev) => prev.map((x) => ({ ...x, requestId: newRequestId() })))
          return
        }
        removeFile(p.key)
        if (last && caption) setText('')
      }
    } finally {
      setUploading(false)
    }
  }

  const hasContent = text.trim().length > 0 || files.length > 0

  if (locked) {
    return (
      <div className="border-t bg-background px-4 py-4 text-center text-sm text-muted-foreground">
        {tr('composer.lockedBanner')}
      </div>
    )
  }

  return (
    <div className="border-t bg-background">
      <div className="flex items-center gap-0.5 border-b px-2 py-1">
        <ToolButton label={tr('composer.sendImage')} disabled={busy} onClick={() => imageRef.current?.click()}>
          <ImageIcon className="size-[18px]" />
        </ToolButton>
        <ToolButton label={tr('composer.attachFile')} disabled={busy} onClick={() => fileRef.current?.click()}>
          <Paperclip className="size-[18px]" />
        </ToolButton>
        <QuickReplies disabled={busy} onPick={insert} onPickReply={pickReply} accountId={t.accountId} />
        <StickerPicker
          disabled={busy}
          onPick={(sticker) => sendSticker.mutate({ id: t.id, sticker, requestId: newRequestId() }, { onError: (e) => toast.error(e.message) })}
        />
        <ToolButton
          label={urgency === 0 ? tr('composer.markUrgency') : tr('composer.nextMessageUrgency', { label: tr(URGENCY_CHIP[urgency]!.key) })}
          disabled={busy}
          onClick={() => setUrgency(((urgency + 1) % 3) as 0 | 1 | 2)}
        >
          {urgency === 2 ? <AlertCircle className="size-[18px] text-red-600 dark:text-red-400" /> : <Bell className={cn('size-[18px]', urgency === 1 && 'text-orange-600 dark:text-orange-400')} />}
        </ToolButton>
        <div className="mx-1 h-5 w-px bg-border" />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              disabled={askBot.isPending || t.kind === 'group'}
              onClick={() =>
                askBot.mutate(t.id, {
                  onSuccess: (r) => (r.ok ? (r.action === 'reply' ? toast.success(tr('composer.botDrafted')) : toast.info(r.reason ?? tr('composer.botDidNotDraft'))) : toast.error(r.reason ?? tr('composer.botDraftFailed'))),
                  onError: (e) => toast.error(e.message),
                })
              }
              className="flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-zalo transition-colors hover:bg-zalo-soft disabled:pointer-events-none disabled:opacity-40"
            >
              {askBot.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {askBot.isPending ? tr('composer.botDrafting') : tr('composer.askBotDraft')}
            </button>
          </TooltipTrigger>
          <TooltipContent>{t.kind === 'group' ? tr('composer.askBotGroupTip') : tr('composer.askBotDmTip')}</TooltipContent>
        </Tooltip>
        <input ref={imageRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
      </div>

      {replyTo ? <ReplyBar target={replyTo} onClear={onClearReply} /> : null}
      {urgency > 0 && URGENCY_CHIP[urgency] ? (
        <div className="px-3 pt-2">
          <button type="button" onClick={() => setUrgency(0)} title={tr('composer.clickToRemove')} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', URGENCY_CHIP[urgency].cls)}>
            <AlertCircle className="size-3" />{tr(URGENCY_CHIP[urgency].key)}<X className="size-3" />
          </button>
        </div>
      ) : null}

      {files.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto px-3 pt-3">
          {files.map((p) => (
            <div key={p.key} className="group relative shrink-0">
              {p.url ? (
                <img src={p.url} alt={p.file.name} className="size-16 rounded-lg border object-cover" />
              ) : (
                <div className="flex h-16 w-44 items-center gap-2 rounded-lg border bg-muted/50 px-2">
                  <FileText className="size-7 shrink-0 text-zalo" />
                  <div className="min-w-0 text-xs">
                    <div className="truncate font-medium">{p.file.name}</div>
                    <div className="text-muted-foreground">{sizeText(p.file.size)}</div>
                  </div>
                </div>
              )}
              <button
                type="button"
                aria-label={tr('composer.removeFile', { name: p.file.name })}
                disabled={uploading}
                onClick={() => removeFile(p.key)}
                className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-foreground/80 text-background shadow hover:bg-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="relative flex items-end gap-1 px-3 py-2">
        {slash && !mention ? <SlashReplyList items={slashItems} active={Math.min(slashIdx, Math.max(0, slashItems.length - 1))} onPick={pickSlash} onHover={setSlashIdx} /> : null}
        {mention ? <MentionList items={mentionItems} active={Math.min(mentionIdx, mentionItems.length - 1)} onPick={pickMention} onHover={setMentionIdx} /> : null}
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          placeholder={tr('composer.placeholder', { name: t.name })}
          onChange={(e) => { setText(e.target.value); detectMention(e.target.value, e.target.selectionStart) }}
          onClick={(e) => detectMention(text, e.currentTarget.selectionStart)}
          onBlur={() => { setMention(null); setSlash(null) }}
          onPaste={(e) => {
            const pasted = [...e.clipboardData.files]
            if (pasted.length > 0) { e.preventDefault(); addFiles(pasted) }
          }}
          onKeyDown={(e) => {
            if (mention && mentionItems.length > 0) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setMentionIdx((i) => (i + 1) % mentionItems.length); return }
              if (e.key === 'ArrowUp') { e.preventDefault(); setMentionIdx((i) => (i - 1 + mentionItems.length) % mentionItems.length); return }
              if ((e.key === 'Enter' || e.key === 'Tab') && !e.nativeEvent.isComposing) { e.preventDefault(); pickMention(mentionItems[Math.min(mentionIdx, mentionItems.length - 1)]); return }
            }
            if (slash && !mention && slashItems.length > 0) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIdx((i) => (i + 1) % slashItems.length); return }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSlashIdx((i) => (i - 1 + slashItems.length) % slashItems.length); return }
              if ((e.key === 'Enter' || e.key === 'Tab') && !e.nativeEvent.isComposing) { e.preventDefault(); pickSlash(slashItems[Math.min(slashIdx, slashItems.length - 1)]); return }
            }
            if (e.key === 'Escape' && slash) { setSlash(null); return }
            if (e.key === 'Escape' && mention) { setMention(null); return }
            // Enter gửi, Shift+Enter xuống dòng (như Zalo). Bỏ qua khi bộ gõ tiếng Việt đang ghép chữ.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault()
              void submit()
            }
          }}
          className="max-h-40 min-h-9 min-w-0 flex-1 resize-none bg-transparent py-2 text-[15px] leading-5 outline-none field-sizing-content placeholder:text-muted-foreground"
        />
        <EmojiPicker onPick={insert} />
        {hasContent ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={tr('common.send')}
                disabled={busy}
                onClick={() => void submit()}
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-full text-zalo transition-colors hover:bg-zalo-soft disabled:opacity-50',
                )}
              >
                {busy ? <LoaderCircle className="size-5 animate-spin" /> : <SendHorizontal className="size-5" />}
              </button>
            </TooltipTrigger>
            <TooltipContent>{tr('composer.sendTip')}</TooltipContent>
          </Tooltip>
        ) : (
          <button
            type="button"
            aria-label={tr('composer.sendLikeAria')}
            title={tr('composer.sendLikeTitle')}
            disabled={busy}
            onClick={() => sendText('👍', requestId)}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-[22px] leading-none transition-transform hover:scale-110 hover:bg-muted disabled:opacity-50"
          >
            👍
          </button>
        )}
      </div>
    </div>
  )
}
