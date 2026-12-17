// Khung ảnh minh hoạ cho form sản phẩm/dịch vụ: thêm một hoặc nhiều ảnh (chọn, kéo thả, dán),
// ảnh đầu tiên là ảnh bìa, đổi thứ tự bằng nút trái/phải hoặc "Đặt làm bìa", xoá hai bước.
// Mục đã có mã: tải lên ngay. Mục đang tạo mới: giữ ảnh trong form (staged), form tải lên sau khi Lưu.
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Star, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { SPA_CATALOG_IMAGE_MAX, type SpaCatalogImageKind } from '@aios/shared'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { spaCatalogI18n } from '@/i18n/spa-catalog'
import { useSpaCatalogImages, useSpaImageActions } from './api'

const { useT } = spaCatalogI18n

interface Tile {
  key: string
  url: string
  /** Ảnh đã lưu trên server (có id) hay ảnh đang chờ tải lên. */
  id?: string
  staged?: number
}

const isImage = (f: File) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)

export function SpaImageGallery({
  kind,
  ownerId,
  staged,
  onStagedChange,
}: {
  kind: SpaCatalogImageKind
  /** null = mục chưa lưu; ảnh giữ trong `staged`. */
  ownerId: string | null
  staged: File[]
  onStagedChange: (files: File[]) => void
}) {
  const t = useT()
  const list = useSpaCatalogImages(kind, ownerId)
  const act = useSpaImageActions(kind, ownerId)
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [armed, setArmed] = useState<string | null>(null)
  const [view, setView] = useState<string | null>(null)

  // URL xem trước cho ảnh chưa tải lên; thu hồi khi đổi danh sách để khỏi rò bộ nhớ.
  const stagedUrls = useMemo(() => staged.map((f) => URL.createObjectURL(f)), [staged])
  useEffect(() => () => stagedUrls.forEach((u) => URL.revokeObjectURL(u)), [stagedUrls])
  useEffect(() => {
    if (!armed) return
    const h = setTimeout(() => setArmed(null), 3000)
    return () => clearTimeout(h)
  }, [armed])

  const saved = list.data ?? []
  const tiles: Tile[] = ownerId
    ? saved.map((i) => ({ key: i.id, url: i.url, id: i.id }))
    : stagedUrls.map((u, i) => ({ key: `s${i}`, url: u, staged: i }))
  const room = SPA_CATALOG_IMAGE_MAX - tiles.length
  const busy = act.upload.isPending || act.remove.isPending || act.reorder.isPending

  async function add(files: File[]) {
    const imgs = files.filter(isImage)
    if (imgs.length < files.length) toast.error(t('img.notImage'))
    if (!imgs.length) return
    if (room <= 0) return void toast.error(t('img.full', { n: SPA_CATALOG_IMAGE_MAX }))
    const take = imgs.slice(0, room)
    if (take.length < imgs.length) toast.error(t('img.full', { n: SPA_CATALOG_IMAGE_MAX }))
    if (!ownerId) return onStagedChange([...staged, ...take])
    try {
      await act.upload.mutateAsync(take)
      toast.success(t('img.uploaded', { n: take.length }))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  function move(i: number, to: number) {
    if (to < 0 || to >= tiles.length || i === to) return
    if (!ownerId) {
      const next = [...staged]
      const [f] = next.splice(i, 1)
      next.splice(to, 0, f!)
      return onStagedChange(next)
    }
    const ids = saved.map((s) => s.id)
    const [id] = ids.splice(i, 1)
    ids.splice(to, 0, id!)
    act.reorder.mutate(ids, { onError: (e) => toast.error(e.message) })
  }

  function remove(tile: Tile) {
    if (armed !== tile.key) return setArmed(tile.key)
    setArmed(null)
    if (tile.staged !== undefined) return onStagedChange(staged.filter((_, j) => j !== tile.staged))
    act.remove.mutate(tile.id!, { onError: (e) => toast.error(e.message) })
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    void add([...e.dataTransfer.files])
  }
  const onPaste = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files]
    if (files.length) {
      e.preventDefault()
      void add(files)
    }
  }

  const btn = 'grid size-6 place-items-center rounded-md bg-black/55 text-white transition hover:bg-black/75 disabled:opacity-40'

  return (
    <div onPaste={onPaste}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium" style={{ color: 'var(--spa-fg-label)' }}>
          {t('img.title')} <span className="spa-num">({tiles.length}/{SPA_CATALOG_IMAGE_MAX})</span>
        </span>
        {act.upload.isPending ? (
          <span className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--spa-fg-muted)' }}>
            <Loader2 className="size-3 animate-spin" aria-hidden />
            {t('img.uploading', { n: act.upload.variables?.length ?? 0 })}
          </span>
        ) : null}
      </div>

      {tiles.length ? (
        <ul className="mb-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {tiles.map((tile, i) => (
            <li
              key={tile.key}
              className="group relative aspect-square overflow-hidden rounded-lg border"
              style={{ borderColor: i === 0 ? 'var(--spa-gold)' : 'var(--spa-border-sub)', background: 'var(--spa-surface-2)' }}
            >
              <button type="button" className="block size-full" onClick={() => setView(tile.url)} aria-label={t('img.view')}>
                <img src={tile.url} alt="" loading="lazy" className="size-full object-cover" />
              </button>
              {i === 0 ? (
                <span className="absolute top-1 left-1 inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-black" style={{ background: 'var(--spa-gold-fill)' }}>
                  <Star className="size-2.5" aria-hidden /> {t('img.cover')}
                </span>
              ) : null}
              {tile.staged !== undefined ? (
                <span className="absolute right-1 bottom-1 left-1 truncate rounded bg-black/55 px-1 text-[10px] text-white">{t('img.staged')}</span>
              ) : null}
              {/* Nút thao tác: luôn hiện trên màn cảm ứng, hiện khi rê chuột trên máy tính. */}
              <div className="absolute top-1 right-1 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                {i > 0 ? (
                  <button type="button" className={btn} disabled={busy} onClick={() => move(i, 0)} title={t('img.makeCover')} aria-label={t('img.makeCover')}>
                    <Star className="size-3.5" aria-hidden />
                  </button>
                ) : null}
                <button
                  type="button"
                  className={btn}
                  style={armed === tile.key ? { background: 'var(--spa-danger)' } : undefined}
                  disabled={busy}
                  onClick={() => remove(tile)}
                  title={armed === tile.key ? t('img.deleteConfirm') : t('img.delete')}
                  aria-label={armed === tile.key ? t('img.deleteConfirm') : t('img.delete')}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </div>
              {tiles.length > 1 ? (
                <div className="absolute bottom-1 left-1 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <button type="button" className={btn} disabled={busy || i === 0} onClick={() => move(i, i - 1)} aria-label={t('img.left')}>
                    <ChevronLeft className="size-3.5" aria-hidden />
                  </button>
                  <button type="button" className={btn} disabled={busy || i === tiles.length - 1} onClick={() => move(i, i + 1)} aria-label={t('img.right')}>
                    <ChevronRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {room > 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-3 py-4 text-center text-xs"
          style={{
            borderColor: over ? 'var(--spa-gold)' : 'var(--spa-border)',
            background: over ? 'color-mix(in oklab, var(--spa-gold) 8%, transparent)' : 'transparent',
            color: 'var(--spa-fg-muted)',
          }}
        >
          <ImagePlus className="size-5" aria-hidden />
          <span>
            {t('img.drop')}{' '}
            <button type="button" className="font-medium underline" style={{ color: 'var(--spa-gold)' }} onClick={() => input.current?.click()} disabled={act.upload.isPending}>
              {t('img.pick')}
            </button>
          </span>
          <span>{t('img.hint', { n: SPA_CATALOG_IMAGE_MAX })}</span>
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              void add([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
        </div>
      ) : null}

      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <DialogContent className="max-w-3xl p-2">
          <DialogTitle className="sr-only">{t('img.view')}</DialogTitle>
          {view ? <img src={view} alt="" className="max-h-[80vh] w-full rounded object-contain" /> : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Ảnh bìa nhỏ trong bảng/lưới. Chưa có ảnh thì ô màu kèm chữ cái đầu để vẫn nhận ra được. */
export function SpaThumb({ url, name, size = 36 }: { url?: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState<string>()
  return url && failed !== url ? (
    <img src={url} onError={() => setFailed(url)} alt="" loading="lazy" className="shrink-0 rounded-md object-cover" style={{ width: size, height: size, background: 'var(--spa-surface-2)' }} />
  ) : (
    <span
      className="grid shrink-0 place-items-center rounded-xl text-xs font-semibold"
      style={{ width: size, height: size, background: 'var(--section-wash)', color: 'var(--spa-gold)' }}
      aria-hidden
    >
      {name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase() || '·'}
    </span>
  )
}

/**
 * Ảnh bìa bấm được: mở hộp quản lý ảnh của đúng sản phẩm/dịch vụ đó (dùng ở màn kho, nơi không có form sửa).
 * Chưa có ảnh thì ô hiện dấu "+" để người dùng biết bấm vào là thêm được.
 */
export function SpaThumbEditor({
  kind,
  id,
  name,
  url,
  size = 40,
}: {
  kind: SpaCatalogImageKind
  id: string
  name: string
  url?: string | null
  size?: number
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-md transition hover:brightness-110 focus-visible:outline-2"
        title={url ? t('img.title') : t('img.pick')}
        aria-label={`${t('img.title')} — ${name}`}
      >
        {url ? (
          <SpaThumb url={url} name={name} size={size} />
        ) : (
          <span
            className="grid place-items-center rounded-md border border-dashed"
            style={{ width: size, height: size, borderColor: 'var(--spa-border)', color: 'var(--spa-fg-muted)' }}
          >
            <ImagePlus className="size-4" aria-hidden />
          </span>
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="spa-theme max-w-xl">
          <DialogTitle style={{ color: 'var(--spa-fg)' }}>
            {t('img.title')} · {name}
          </DialogTitle>
          {open ? <SpaImageGallery kind={kind} ownerId={id} staged={[]} onStagedChange={() => {}} /> : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
