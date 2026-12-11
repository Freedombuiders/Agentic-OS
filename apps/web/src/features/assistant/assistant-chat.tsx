// [BW] AI Chat bên phải (tab Chat của thanh Jarvis), kiểu AI chat của Whop: hỏi gì cũng được, bot tự làm việc bằng công cụ
// Bluewind, giao việc cho bot khác, và đưa người dùng tới đúng trang. Server chuyển lời qua Bot API (/api/assistant),
// nên dùng được từ máy khác mà không cần đăng nhập GenBot.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowUp, ChevronDown, History, Loader2, SquarePen, Trash2, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { ASSISTANT_OPEN_RE, type AssistantBot, type AssistantMessage, type AssistantPage, type AssistantThread, type AssistantThreadView } from '@aios/shared'
import { api, ApiError } from '@/lib/api'
import { useMe } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EXTRA_PAGES, NAV, findNavEntry, navText } from '@/app/nav'
import { assistantI18n } from '@/i18n/assistant'

const THREAD_KEY = 'assistant.thread'
const POLL_MS = 1500

const readThread = () => {
  try {
    return localStorage.getItem(THREAD_KEY)
  } catch {
    return null
  }
}
const saveThread = (id: string | null) => {
  try {
    if (id) localStorage.setItem(THREAD_KEY, id)
    else localStorage.removeItem(THREAD_KEY)
  } catch {
    /* bỏ qua */
  }
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim()
const basePath = (p: string) => p.split('?')[0] || '/'

/** Các trang người này mở được (ẩn mục chỉ quản trị với thành viên), nhãn tiếng Việt để bot đọc. */
export function pageCatalog(isAdmin: boolean): AssistantPage[] {
  const out = new Map<string, AssistantPage>()
  const add = (path: string, label: string) => {
    if (!out.has(path) && /^\/[\w\-/.?=&%]*$/.test(path)) out.set(path, { path, label: label.slice(0, 80) })
  }
  for (const g of NAV) {
    for (const it of g.items) {
      if (it.adminOnly && !isAdmin) continue
      add(it.to, navText(it.titleKey, 'vi'))
      for (const c of it.children ?? []) {
        const parent = navText(it.titleKey, 'vi')
        const own = navText(c.titleKey, 'vi')
        add(c.to, own === parent ? own : `${parent} › ${own}`)
      }
    }
  }
  for (const p of EXTRA_PAGES) add(p.to, navText(p.titleKey, 'vi'))
  return [...out.values()].slice(0, 200)
}

const OPEN_INTENT = /^(?:hay\s+|giup\s+(?:toi|em|anh|minh)\s+)?(?:mo|di toi|di den|den|toi|vao|chuyen (?:sang|toi|den)|cho (?:anh|em|toi|minh) xem|xem trang|open|go to)\s+(?:trang\s+|man\s+|muc\s+)?(.+?)[\s.!?]*$/

/** "mở CRM", "vào lượt chạy"… → trang khớp nhất, không cần hỏi bot. */
export function matchOpenIntent(text: string, pages: AssistantPage[]): AssistantPage | null {
  const m = OPEN_INTENT.exec(fold(text))
  if (!m) return null
  const q = m[1]!.replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim()
  if (!q || q.length > 40) return null
  let best: { p: AssistantPage; score: number } | null = null
  for (const p of pages) {
    const label = fold(p.label)
    const parts = [label, ...label.split(/\s*›\s*|\s*\(\s*|\s*\)\s*/).filter(Boolean)]
    let score = 0
    for (const t of parts) {
      if (t === q) score = Math.max(score, 100 + t.length)
      else if (t.startsWith(q) || q.startsWith(t)) score = Math.max(score, 60 + Math.min(t.length, q.length))
      else if (t.includes(q) && q.length >= 3) score = Math.max(score, 30 + q.length)
    }
    if (score && (!best || score > best.score)) best = { p, score }
  }
  return best && best.score >= 40 ? best.p : null
}

const OPEN_VERB = /\b(mo|dua|dan|chuyen|vao|cho (?:anh|em|toi|minh|chi) xem|open|go to)\b/

/** Câu hỏi có kèm "đưa anh tới trang X / mở mục X…" ở giữa câu → trang X (tên trang phải xuất hiện nguyên trong câu). */
export function findOpenRequest(text: string, pages: AssistantPage[]): AssistantPage | null {
  const q = fold(text)
  if (!OPEN_VERB.test(q)) return null
  let best: { p: AssistantPage; len: number } | null = null
  for (const p of pages) {
    const label = fold(p.label)
    const parts = [label, ...label.split(/\s*›\s*/), ...label.split(/\s*›\s*/).map((s) => s.replace(/\s*\(.*?\)\s*/g, ' ').trim())]
    for (const part of parts) {
      if (part.length >= 4 && q.includes(part) && (!best || part.length > best.len)) best = { p, len: part.length }
    }
  }
  return best?.p ?? null
}

/** Tách các dòng [[mo:/duong-dan]] ra khỏi lời bot. */
function splitOpen(text: string): { text: string; paths: string[] } {
  const paths: string[] = []
  const rest = text.replace(ASSISTANT_OPEN_RE, (_m, p: string) => {
    paths.push(p)
    return ''
  })
  return { text: rest.replace(/\n{3,}/g, '\n\n').trim(), paths }
}

/** Ghi chú tại chỗ (mở trang không cần hỏi bot), chèn sau tin afterId của luồng (null = đầu cuộc chat). */
interface LocalNote { id: string; text: string; at: number; afterId: string | null }

export function AssistantChat({ active }: { active: boolean }) {
  const t = assistantI18n.useT()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const me = useMe().data
  const isAdmin = (me?.user.role ?? 'member') === 'admin'
  const pages = useMemo(() => pageCatalog(isAdmin), [isAdmin])
  const labelOf = (path: string) => pages.find((p) => p.path === path)?.label ?? pages.find((p) => basePath(p.path) === basePath(path))?.label ?? path

  const [threadId, setThreadId] = useState<string | null>(readThread)
  const [botPick, setBotPick] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState<{ text: string; at: number; userCount: number } | null>(null)
  const [awaitingSince, setAwaitingSince] = useState<number | null>(null)
  const [notes, setNotes] = useState<LocalNote[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const seen = useRef<Set<string> | null>(null)

  const botsQ = useQuery({
    queryKey: ['assistant', 'bots'],
    queryFn: () => api<{ bots: AssistantBot[]; defaultBotId: string | null }>('/assistant/bots'),
    enabled: active,
    staleTime: 60_000,
  })
  const threadsQ = useQuery({
    queryKey: ['assistant', 'threads'],
    queryFn: () => api<{ threads: AssistantThread[] }>('/assistant/threads'),
    enabled: active,
  })
  const viewQ = useQuery({
    queryKey: ['assistant', 'thread', threadId],
    queryFn: () => api<AssistantThreadView>(`/assistant/threads/${threadId}`),
    enabled: !!threadId && active,
    retry: false,
    refetchInterval: (q) => (awaitingSince !== null || q.state.data?.working ? POLL_MS : false),
  })
  // Cuộc chat đã bị xoá/không còn trong GenBot: quay về màn trống.
  useEffect(() => {
    if (viewQ.error instanceof ApiError && viewQ.error.status === 404) {
      setThreadId(null)
      saveThread(null)
    }
  }, [viewQ.error])

  const view = viewQ.data && viewQ.data.thread.id === threadId ? viewQ.data : null
  const messages: AssistantMessage[] = useMemo(() => view?.messages ?? [], [view])
  const userCount = messages.filter((m) => m.role === 'user').length
  const bots = botsQ.data?.bots ?? []
  const currentBot = view ? bots.find((b) => b.id === view.thread.botId) ?? { id: view.thread.botId, name: view.thread.botName, title: null } : bots.find((b) => b.id === (botPick ?? botsQ.data?.defaultBotId)) ?? bots[0] ?? null

  // Tin của mình đã lên luồng thì bỏ bản tạm; bot trả lời xong thì thôi dò.
  useEffect(() => {
    if (pending && userCount > pending.userCount) setPending(null)
    if (awaitingSince !== null && view && !view.working && !pending) {
      const last = messages[messages.length - 1]
      if (last?.role === 'bot' && last.at >= awaitingSince - 5_000) setAwaitingSince(null)
    }
  }, [pending, userCount, awaitingSince, view, messages])
  // Không chờ mãi: 10 phút không có trả lời thì thôi dò liên tục (vẫn đọc lại khi mở khung).
  useEffect(() => {
    if (awaitingSince === null) return
    const id = setTimeout(() => setAwaitingSince(null), 10 * 60_000)
    return () => clearTimeout(id)
  }, [awaitingSince])

  // Bot viết [[mo:/x]] trong tin MỚI (không phải lịch sử) → tự chuyển trang.
  useEffect(() => {
    if (!view) return
    if (!seen.current) {
      seen.current = new Set(messages.map((m) => m.id))
      return
    }
    for (const m of messages) {
      if (seen.current.has(m.id)) continue
      seen.current.add(m.id)
      if (m.role !== 'bot') continue
      const target = splitOpen(m.text).paths.find((p) => pages.some((pg) => basePath(pg.path) === basePath(p)))
      if (target) {
        navigate(target)
        toast(t('opened', { label: labelOf(target) }))
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, messages])
  useEffect(() => {
    seen.current = null
  }, [threadId])

  // Cuộn xuống cuối khi có tin mới.
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, pending, notes.length, awaitingSince])
  useEffect(() => {
    if (active) setTimeout(() => inputRef.current?.focus(), 50)
  }, [active, threadId])

  const pageNow = () => {
    const entry = findNavEntry(pathname)
    return { path: (pathname + search).slice(0, 300), title: (entry ? navText(entry.item.titleKey, 'vi') : document.title).slice(0, 120) }
  }

  const sendM = useMutation({
    mutationFn: (message: string) =>
      api<{ thread: AssistantThread }>('/assistant/send', {
        method: 'POST',
        body: JSON.stringify({
          message,
          page: pageNow(),
          ...(threadId ? { threadId } : { pages, ...(currentBot ? { botId: currentBot.id } : {}) }),
        }),
      }),
    onSuccess: ({ thread }) => {
      if (thread.id !== threadId) {
        setThreadId(thread.id)
        saveThread(thread.id)
      }
      setAwaitingSince(Date.now())
      void qc.invalidateQueries({ queryKey: ['assistant', 'threads'] })
      void qc.invalidateQueries({ queryKey: ['assistant', 'thread', thread.id] })
    },
    onError: (e) => {
      setPending(null)
      toast.error(t('error.send', { error: e instanceof Error ? e.message : '?' }))
    },
  })

  const send = (raw: string) => {
    const text = raw.trim()
    if (!text || sendM.isPending) return
    // "mở CRM" → mở ngay, không cần chờ bot.
    const page = matchOpenIntent(text, pages)
    if (page) {
      navigate(page.path)
      const afterId = messages[messages.length - 1]?.id ?? null
      setNotes((n) => [...n, { id: `u${Date.now()}`, text, at: Date.now(), afterId }, { id: `b${Date.now()}`, text: t('localOpened', { label: page.label }), at: Date.now(), afterId }])
      setDraft('')
      return
    }
    // Câu hỏi kèm "đưa anh tới trang X": mở trang ngay, vẫn gửi câu hỏi cho bot.
    const inline = findOpenRequest(text, pages)
    if (inline && basePath(inline.path) !== pathname) {
      navigate(inline.path)
      toast(t('opened', { label: inline.label }))
    }
    setPending({ text, at: Date.now(), userCount })
    setDraft('')
    sendM.mutate(text)
  }

  const newChat = (botId?: string) => {
    setThreadId(null)
    saveThread(null)
    setNotes([])
    setPending(null)
    setAwaitingSince(null)
    if (botId) setBotPick(botId)
    setTimeout(() => inputRef.current?.focus(), 50)
  }
  const openThread = (id: string) => {
    setThreadId(id)
    saveThread(id)
    setNotes([])
    setPending(null)
    setAwaitingSince(null)
  }
  const delM = useMutation({
    mutationFn: (id: string) => api(`/assistant/threads/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      newChat()
      void qc.invalidateQueries({ queryKey: ['assistant', 'threads'] })
    },
  })

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send(draft)
    }
  }

  const mdComponents: Components = useMemo(
    () => ({
      p: (p) => <p className="my-1.5 leading-relaxed first:mt-0 last:mb-0" {...p} />,
      ul: (p) => <ul className="my-1.5 list-disc space-y-0.5 pl-5" {...p} />,
      ol: (p) => <ol className="my-1.5 list-decimal space-y-0.5 pl-5" {...p} />,
      h1: (p) => <h3 className="mt-2 mb-1 font-semibold" {...p} />,
      h2: (p) => <h3 className="mt-2 mb-1 font-semibold" {...p} />,
      h3: (p) => <h3 className="mt-2 mb-1 font-semibold" {...p} />,
      code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[12px]" {...p} />,
      pre: (p) => <pre className="my-1.5 overflow-x-auto rounded-md bg-muted p-2 text-[12px]" {...p} />,
      table: (p) => (
        <div className="my-1.5 overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]" {...p} />
        </div>
      ),
      th: (p) => <th className="border px-2 py-1 text-left font-medium" {...p} />,
      td: (p) => <td className="border px-2 py-1 align-top" {...p} />,
      a: ({ href, children }) =>
        href && href.startsWith('/') && !href.startsWith('//') ? (
          <button
            type="button"
            onClick={() => navigate(href)}
            className="mx-0.5 inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-1.5 py-px align-baseline text-[12.5px] font-medium text-primary hover:bg-primary/10"
          >
            {children}
            <ArrowRight className="size-3" />
          </button>
        ) : (
          <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            {children}
          </a>
        ),
    }),
    [navigate],
  )

  // Tin hiện ra: luồng + ghi chú mở trang tại chỗ (chèn sau tin tương ứng) + tin đang gửi.
  type Row = { id: string; role: 'user' | 'bot'; text: string }
  const rows: Row[] = []
  const notesAt = (afterId: string | null): Row[] =>
    notes.filter((n) => n.afterId === afterId).map((n) => ({ id: n.id, role: n.id.startsWith('u') ? 'user' : 'bot', text: n.text }))
  rows.push(...notesAt(null))
  for (const m of messages) {
    rows.push({ id: m.id, role: m.role, text: m.text })
    rows.push(...notesAt(m.id))
  }
  if (pending) rows.push({ id: 'pending', role: 'user', text: pending.text })
  const working = (awaitingSince !== null || !!view?.working) && !!threadId
  const longWait = awaitingSince !== null && Date.now() - awaitingSince > 60_000

  const noBot = botsQ.isSuccess && bots.length === 0
  const firstName = me?.user.name?.trim().split(/\s+/).pop()

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Chọn bot + cuộc chat mới + lịch sử */}
      <div className="flex shrink-0 items-center gap-1 border-b px-2 py-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1 text-left text-[12.5px] hover:bg-muted">
              <span className="text-muted-foreground">{t('botLabel')}</span>
              <span className="truncate font-medium">{currentBot ? currentBot.name : '…'}</span>
              {currentBot?.title && <span className="truncate text-muted-foreground">· {currentBot.title}</span>}
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-80 w-72 overflow-y-auto">
            <DropdownMenuLabel>{t('botPick')}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {bots.map((b) => (
              <DropdownMenuItem key={b.id} onSelect={() => newChat(b.id)}>
                <span className="font-medium">{b.name}</span>
                {b.title && <span className="truncate text-muted-foreground">{b.title}</span>}
                {b.id === botsQ.data?.defaultBotId && <span className="ml-auto text-[10px] text-muted-foreground">{t('defaultBadge')}</span>}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" title={t('history')}>
              <History />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 w-72 overflow-y-auto">
            <DropdownMenuLabel>{t('history')}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {(threadsQ.data?.threads ?? []).length === 0 && <div className="px-2 py-1.5 text-sm text-muted-foreground">{t('historyEmpty')}</div>}
            {(threadsQ.data?.threads ?? []).map((th) => (
              <DropdownMenuItem key={th.id} onSelect={() => openThread(th.id)} className={cn(th.id === threadId && 'bg-muted')}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{th.title || '…'}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {th.botName} · {new Date(th.updatedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {threadId && (
          <Button variant="ghost" size="icon-sm" title={t('delete')} onClick={() => delM.mutate(threadId)} disabled={delM.isPending}>
            <Trash2 />
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" title={t('newChat')} onClick={() => newChat()}>
          <SquarePen />
        </Button>
      </div>

      {/* Tin nhắn */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {rows.length === 0 && !working ? (
          <div className="flex h-full flex-col justify-end gap-3 pb-1">
            <div className="px-1">
              <div className="text-base font-semibold">{firstName ? t('empty.hello', { name: firstName }) : t('empty.helloAnon')}</div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                {noBot ? t('noBot') : t('empty.sub', { bot: currentBot?.name ?? 'Bot' })}
              </p>
            </div>
            {!noBot && (
              <>
                <div className="px-1 text-center text-[11.5px] text-muted-foreground">{t('empty.pick')}</div>
                {(['suggest.today', 'suggest.revenue', 'suggest.content', 'suggest.open'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => send(t(k))}
                    className="rounded-lg border bg-card px-3 py-2.5 text-left text-[13px] font-medium hover:border-ring/50 hover:bg-muted/50"
                  >
                    {t(k)}
                  </button>
                ))}
              </>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {viewQ.isError && !(viewQ.error instanceof ApiError && viewQ.error.status === 404) && (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-[12.5px] text-destructive">
                {t('error.read', { error: viewQ.error instanceof Error ? viewQ.error.message : '?' })}
              </div>
            )}
            {rows.map((r) => {
              if (r.role === 'user') {
                return (
                  <div key={r.id} className={cn('ml-8 self-end rounded-2xl rounded-br-md bg-primary px-3 py-2 text-[13px] whitespace-pre-wrap text-primary-foreground', r.id === 'pending' && 'opacity-70')}>
                    {r.text}
                  </div>
                )
              }
              const { text, paths } = splitOpen(r.text)
              return (
                <div key={r.id} className="mr-4 text-[13px]">
                  {text && (
                    <div className="break-words">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
                        {text}
                      </ReactMarkdown>
                    </div>
                  )}
                  {paths.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {paths.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => navigate(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2 py-0.5 text-[12px] font-medium text-primary hover:bg-primary/10"
                        >
                          {t('openPage', { label: labelOf(p) })}
                          <ArrowRight className="size-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
            {working && (
              <div className="flex items-start gap-2 text-[12.5px] text-muted-foreground">
                <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" />
                <span>{longWait ? t('workingLong') : t('working', { bot: currentBot?.name ?? 'Bot' })}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Ô gõ */}
      <div className="shrink-0 border-t p-2">
        <div className="flex items-end gap-2 rounded-xl border bg-card px-2.5 py-2 focus-within:border-ring/60">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            rows={1}
            maxLength={4000}
            placeholder={t('placeholder')}
            disabled={noBot}
            className="max-h-40 min-h-[24px] flex-1 resize-none bg-transparent text-[13px] leading-6 outline-none [field-sizing:content] placeholder:text-muted-foreground"
          />
          <Button size="icon-sm" onClick={() => send(draft)} disabled={!draft.trim() || sendM.isPending || noBot} title={t('send')} className="rounded-full">
            {sendM.isPending ? <Loader2 className="animate-spin" /> : <ArrowUp />}
          </Button>
        </div>
        <div className="mt-1 px-1 text-[10.5px] text-muted-foreground max-md:hidden">{t('hintKeys')}</div>
      </div>
    </div>
  )
}
