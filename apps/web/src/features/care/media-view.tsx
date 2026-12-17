import { createElement, Fragment, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, File as FileIcon, FileArchive, FileSpreadsheet, FileText, Play } from 'lucide-react'
import type { CareLink, CareMedia } from '@aios/shared'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'

const sizeText = (n: number | null) => (n == null ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

const ICONS = { sheet: FileSpreadsheet, archive: FileArchive, doc: FileText, other: FileIcon }
function fileKind(name: string | null): keyof typeof ICONS {
  const ext = name?.split('.').pop()?.toLowerCase() ?? ''
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'sheet'
  if (['zip', 'rar', '7z'].includes(ext)) return 'archive'
  if (['pdf', 'doc', 'docx', 'txt', 'ppt', 'pptx'].includes(ext)) return 'doc'
  return 'other'
}

/** Kích thước hiển thị: giữ tỉ lệ, tối đa 260px. */
function box(m: CareMedia) {
  const w = m.width ?? 0
  const h = m.height ?? 0
  if (!w || !h) return { width: 260, height: undefined as number | undefined }
  const k = Math.min(1, 260 / Math.max(w, h))
  return { width: Math.round(w * k), height: Math.round(h * k) }
}

const IMG = { referrerPolicy: 'no-referrer' as const, loading: 'lazy' as const }

export function ImageMedia({ media }: { media: CareMedia }) {
  const t = careI18n.useT()
  const [open, setOpen] = useState(false)
  const src = media.thumb ?? media.url
  const full = media.url ?? media.thumb
  if (!src || !full) return null
  const { width, height } = box(media)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('media.viewImage')} className="block overflow-hidden rounded-lg">
        <img src={src} alt={media.name ?? t('media.image')} {...IMG} width={width} height={height} style={{ width, height, maxWidth: '100%' }} className="bg-muted object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[92vh] w-[94vw] max-w-[94vw] flex-col gap-2 p-3 sm:max-w-[94vw]">
          <DialogTitle className="sr-only">{t('media.viewImage')}</DialogTitle>
          <DialogDescription className="sr-only">{t('media.enlargedImage')}</DialogDescription>
          <img src={full} alt={media.name ?? t('media.image')} {...IMG} className="min-h-0 w-full flex-1 rounded-md object-contain" />
          <a href={full} target="_blank" rel="noopener noreferrer" download className="mx-auto inline-flex items-center gap-1.5 text-sm text-zalo hover:underline">
            <Download className="size-4" /> {t('media.download')}
          </a>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function StickerMedia({ media }: { media: CareMedia }) {
  const t = careI18n.useT()
  const src = media.url ?? media.thumb
  if (!src) return null
  return <img src={src} alt={t('media.sticker')} {...IMG} className="size-[120px] object-contain" />
}

export function VideoMedia({ media }: { media: CareMedia }) {
  const t = careI18n.useT()
  const href = media.url
  const { width, height } = box(media)
  const inner = (
    <span className="relative block overflow-hidden rounded-lg bg-muted" style={{ width, height: height ?? 160, maxWidth: '100%' }}>
      {media.thumb ? <img src={media.thumb} alt={t('media.video')} {...IMG} className="size-full object-cover" /> : null}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-black/55 text-white"><Play className="size-6 fill-current" /></span>
      </span>
    </span>
  )
  return href ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={t('media.openVideo')}>{inner}</a> : inner
}

export function FileCard({ media, mine, fallbackName }: { media: CareMedia; mine: boolean; fallbackName?: string }) {
  const t = careI18n.useT()
  const name = media.name || fallbackName || t('media.file')
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-zalo text-white">{createElement(ICONS[fileKind(name)], { className: 'size-5' })}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{name}</span>
        <span className="block text-xs text-muted-foreground">{sizeText(media.size)}</span>
      </span>
      {media.url ? <Download className="size-4 shrink-0 text-muted-foreground" /> : null}
    </>
  )
  const cls = cn('flex w-60 max-w-full items-center gap-2.5 rounded-lg border px-2.5 py-2', mine ? 'border-zalo-mine-border bg-background/60' : 'bg-muted/50')
  return media.url ? (
    <a href={media.url} target="_blank" rel="noopener noreferrer" download className={cn(cls, 'hover:bg-muted')}>{body}</a>
  ) : (
    <div className={cls}>{body}</div>
  )
}

const URL_SPLIT_RE = /(https?:\/\/[^\s<>"']+)/gi

/** Hiển thị văn bản có link bấm được (màu xanh Zalo #0068ff) giống Zalo Web/PC. */
export function LinkifiedText({ text }: { text: string }) {
  const parts = text.split(URL_SPLIT_RE)
  return (
    <span className="whitespace-pre-wrap">
      {parts.map((part, idx) => {
        if (idx % 2 === 1) {
          const trail = /[.,;:!?)>\]]+$/.exec(part)?.[0] ?? ''
          const href = trail ? part.slice(0, -trail.length) : part
          if (/^https?:\/\/\S+$/i.test(href)) {
            return (
              <Fragment key={idx}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-zalo hover:underline">
                  {href}
                </a>
                {trail}
              </Fragment>
            )
          }
        }
        return <Fragment key={idx}>{part}</Fragment>
      })}
    </span>
  )
}

interface YoutubeOembed {
  title?: string
  author_name?: string
}

/** Thẻ xem trước video YouTube kiểu Zalo: ảnh 16:9 + nút Play (bấm phát ngay trong khung chat), tiêu đề đậm, mô tả, www.youtube.com. */
export function YoutubePreviewCard({ link }: { link: CareLink }) {
  const t = careI18n.useT()
  const youtubeId = link.youtubeId!
  const aspect = /\/shorts\//i.test(link.url) ? 'aspect-[9/16] max-w-64' : 'aspect-video'
  const [playing, setPlaying] = useState(false)
  const [thumbFailed, setThumbFailed] = useState(false)
  const oembed = useQuery({
    queryKey: ['youtube-oembed', youtubeId],
    queryFn: async (): Promise<YoutubeOembed> => {
      const url = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}&format=json`
      const r = await fetch(url)
      if (!r.ok) throw new Error('oembed failed')
      return (await r.json()) as YoutubeOembed
    },
    enabled: !link.title,
    staleTime: Infinity,
    retry: false,
  })

  const title = link.title ?? oembed.data?.title ?? null
  const desc = link.desc ?? oembed.data?.author_name ?? null
  const domain = link.domain ?? 'www.youtube.com'
  const ytFallback = `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/hqdefault.jpg`
  const thumbSrc = !thumbFailed && link.thumb ? link.thumb : ytFallback
  const embedSrc = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&rel=0${link.youtubeStart ? `&start=${link.youtubeStart}` : ''}`

  return (
    <div className="flex w-[360px] max-w-full flex-col gap-2">
      {playing ? (
        <div className={aspect + ' w-full overflow-hidden rounded-lg bg-black'}>
          <iframe
            title={title ?? t('media.youtubeVideo')}
            src={embedSrc}
            className="size-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          aria-label={title ? t('media.playVideoTitle', { title }) : t('media.playYoutube')}
          className={aspect + ' group/yt relative block w-full overflow-hidden rounded-lg bg-black text-left'}
        >
          <img
            src={thumbSrc}
            alt={title ?? t('media.youtubeVideo')}
            {...IMG}
            onError={() => { if (!thumbFailed) setThumbFailed(true) }}
            className="size-full object-cover transition-transform duration-200 group-hover/yt:scale-[1.02]"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-black/10 transition-colors group-hover/yt:bg-black/25">
            <span className="flex size-14 items-center justify-center rounded-full bg-black/45 text-white shadow-md backdrop-blur-[1px] transition-transform duration-150 group-hover/yt:scale-110 group-hover/yt:bg-black/65">
              <Play className="ml-0.5 size-7 fill-white" />
            </span>
          </span>
        </button>
      )}
      <div className="flex flex-col gap-0.5">
        {title ? (
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="line-clamp-1 text-[14px] font-semibold leading-snug text-foreground hover:text-zalo"
          >
            {title}
          </a>
        ) : null}
        {desc ? <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{desc}</p> : null}
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-0.5 w-fit text-xs text-zalo hover:underline"
        >
          {domain}
        </a>
      </div>
    </div>
  )
}

/** Thẻ xem trước liên kết web thường (khi Zalo gửi kèm tiêu đề / mô tả / ảnh bìa). */
export function LinkPreviewCard({ link }: { link: CareLink }) {
  const t = careI18n.useT()
  const [hideThumb, setHideThumb] = useState(false)
  const showThumb = !!link.thumb && !hideThumb
  if (!showThumb && !link.title && !link.desc) return null
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group/lnk flex w-[360px] max-w-full flex-col gap-2 no-underline"
    >
      {showThumb ? (
        <span className="block aspect-video w-full overflow-hidden rounded-lg bg-muted">
          <img
            src={link.thumb!}
            alt={link.title ?? link.domain ?? t('media.linkPreview')}
            {...IMG}
            onError={() => setHideThumb(true)}
            className="size-full object-cover transition-transform duration-200 group-hover/lnk:scale-[1.02]"
          />
        </span>
      ) : null}
      <span className="flex flex-col gap-0.5">
        {link.title ? <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-foreground group-hover/lnk:text-zalo">{link.title}</span> : null}
        {link.desc ? <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{link.desc}</span> : null}
        {link.domain ? <span className="mt-0.5 text-xs text-zalo group-hover/lnk:underline">{link.domain}</span> : null}
      </span>
    </a>
  )
}
