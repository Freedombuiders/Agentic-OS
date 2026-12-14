// Hộp thoại "Báo cáo tình trạng" của một buổi: ảnh thực tế, ảnh soi 4 vùng và 5 chỉ số mỗi vùng.
// Bảng điểm xếp theo chỉ số × vùng, đúng cách máy soi trình bày (mỗi tab chỉ số hiện điểm từng vùng),
// để KTV nhìn báo cáo máy soi gõ lại theo từng hàng.
import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import {
  SPA_SCALP_METRICS,
  SPA_SCALP_ZONES,
  spaScalpGrade,
  type SpaScalpMetric,
  type SpaScalpZone,
  type SpaSessionPhoto,
  type SpaSessionPhotoKind,
  type SpaSessionReport,
} from '@aios/shared'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { spaReportI18n } from '@/i18n/spa-report'
import { useDeleteSpaReportPhoto, useSaveSpaReport, useUploadSpaReportPhotos } from './report-api'

type Cell = `${SpaScalpZone}:${SpaScalpMetric}`
const cellKey = (z: SpaScalpZone, m: SpaScalpMetric): Cell => `${z}:${m}`

/** Màu hạng: A tốt, D đáng lo. Dùng biến màu của theme spa. */
export const GRADE_COLOR = { A: 'var(--spa-ok)', B: 'var(--spa-fg-body)', C: 'var(--spa-warn)', D: 'var(--spa-danger)' } as const

export function SpaGradeChip({ score }: { score: number }) {
  const g = spaScalpGrade(score)
  return (
    <span
      className="spa-num inline-flex min-w-5 items-center justify-center rounded-full border px-1 text-[10px] font-semibold"
      style={{ color: GRADE_COLOR[g], borderColor: GRADE_COLOR[g] }}
    >
      {g}
    </span>
  )
}

export function SpaSessionReportDialog({
  cardId,
  orderId,
  seq,
  report,
  open,
  onOpenChange,
}: {
  cardId: string
  orderId: string
  seq: number | null
  /** Báo cáo đã có của buổi; null = chưa có, tạo khi lưu hoặc khi tải ảnh đầu tiên. */
  report: SpaSessionReport | null
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const t = spaReportI18n.useT()
  const save = useSaveSpaReport(cardId, orderId)
  const [scanCode, setScanCode] = useState('')
  const [scanScore, setScanScore] = useState('')
  const [scanType, setScanType] = useState('')
  const [note, setNote] = useState('')
  const [cells, setCells] = useState<Partial<Record<Cell, string>>>({})

  // Nạp lại form mỗi lần mở (hoặc đổi buổi). Không nạp lại khi report đổi do tải ảnh, để không xoá chữ đang gõ.
  useEffect(() => {
    if (!open) return
    setScanCode(report?.scan_code ?? '')
    setScanScore(report?.scan_score === null || report?.scan_score === undefined ? '' : String(report.scan_score))
    setScanType(report?.scan_type ?? '')
    setNote(report?.note ?? '')
    const c: Partial<Record<Cell, string>> = {}
    for (const m of report?.metrics ?? []) c[cellKey(m.zone, m.metric)] = String(m.score)
    setCells(c)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId])

  const parseScore = (s: string): number | null | 'bad' => {
    const v = s.trim()
    if (!v) return null
    if (!/^\d{1,3}$/.test(v)) return 'bad'
    const n = Number(v)
    return n >= 0 && n <= 100 ? n : 'bad'
  }
  const badCells = new Set(Object.entries(cells).filter(([, v]) => parseScore(v ?? '') === 'bad').map(([k]) => k))
  const badTotal = parseScore(scanScore) === 'bad'
  const invalid = badCells.size > 0 || badTotal

  const submit = () => {
    if (invalid) return
    const metrics = SPA_SCALP_ZONES.flatMap((zone) =>
      SPA_SCALP_METRICS.flatMap((metric) => {
        const s = parseScore(cells[cellKey(zone, metric)] ?? '')
        return typeof s === 'number' ? [{ zone, metric, score: s }] : []
      }),
    )
    const total = parseScore(scanScore)
    save.mutate({
      scan_code: scanCode.trim() || null,
      scan_score: typeof total === 'number' ? total : null,
      scan_type: scanType.trim() || null,
      note: note.trim() || null,
      metrics,
    })
  }

  const photos = report?.photos ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t('dialog.title', { seq: seq ?? '—' })}</DialogTitle>
          <DialogDescription>{t('dialog.desc')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Kết quả máy soi */}
          <section>
            <h3 className="mb-2 text-xs font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('scan.title')}</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="spa-rep-code">{t('scan.code')}</Label>
                <Input id="spa-rep-code" value={scanCode} onChange={(e) => setScanCode(e.target.value)} placeholder={t('scan.codeHint')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="spa-rep-score">{t('scan.score')}</Label>
                <Input
                  id="spa-rep-score"
                  inputMode="numeric"
                  value={scanScore}
                  onChange={(e) => setScanScore(e.target.value)}
                  aria-invalid={badTotal || undefined}
                  placeholder="0–100"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="spa-rep-type">{t('scan.type')}</Label>
                <Input id="spa-rep-type" value={scanType} onChange={(e) => setScanType(e.target.value)} placeholder={t('scan.typeHint')} />
              </div>
            </div>
          </section>

          {/* Chỉ số × vùng, kèm ảnh soi từng vùng */}
          <section>
            <h3 className="text-xs font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('grid.title')}</h3>
            <p className="mt-0.5 mb-2 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('grid.desc')}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="w-28" />
                    {SPA_SCALP_ZONES.map((z) => (
                      <th key={z} className="px-1 pb-2 text-left font-medium" style={{ color: 'var(--spa-fg-label)' }}>
                        {t(`zone.${z}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SPA_SCALP_METRICS.map((m) => (
                    <tr key={m}>
                      <td className="py-1 pr-2" style={{ color: 'var(--spa-fg)' }}>{t(`metric.${m}`)}</td>
                      {SPA_SCALP_ZONES.map((z) => {
                        const k = cellKey(z, m)
                        const v = cells[k] ?? ''
                        const s = parseScore(v)
                        return (
                          <td key={z} className="px-1 py-1">
                            <div className="flex items-center gap-1.5">
                              <Input
                                aria-label={`${t(`metric.${m}`)} · ${t(`zone.${z}`)}`}
                                inputMode="numeric"
                                className="spa-num h-8 w-16"
                                value={v}
                                aria-invalid={badCells.has(k) || undefined}
                                onChange={(e) => setCells((c) => ({ ...c, [k]: e.target.value }))}
                              />
                              {typeof s === 'number' && <SpaGradeChip score={s} />}
                            </div>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                  <tr>
                    <td className="pt-3 pr-2 align-top" style={{ color: 'var(--spa-fg)' }}>{t('grid.scanPhotos')}</td>
                    {SPA_SCALP_ZONES.map((z) => (
                      <td key={z} className="px-1 pt-3 align-top">
                        <PhotoStrip
                          cardId={cardId}
                          orderId={orderId}
                          kind="soi"
                          zone={z}
                          photos={photos.filter((p) => p.kind === 'soi' && p.zone === z)}
                          compact
                        />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            {invalid && <p className="mt-1 text-[11px]" style={{ color: 'var(--spa-danger)' }}>{t('grid.invalid')}</p>}
          </section>

          {/* Ảnh thực tế */}
          <section>
            <h3 className="text-xs font-semibold" style={{ color: 'var(--spa-fg)' }}>{t('photos.actual')}</h3>
            <p className="mt-0.5 mb-2 text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{t('photos.actualDesc')}</p>
            <PhotoStrip cardId={cardId} orderId={orderId} kind="thuc_te" zone={null} photos={photos.filter((p) => p.kind === 'thuc_te')} />
          </section>

          <section className="space-y-1.5">
            <Label htmlFor="spa-rep-note">{t('note')}</Label>
            <Textarea id="spa-rep-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('close')}</Button>
          <Button onClick={submit} disabled={invalid || save.isPending}>
            {save.isPending && <Loader2 className="size-3.5 animate-spin" aria-hidden />} {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Dãy ảnh nhỏ + nút thêm ảnh. Bấm ảnh mở bản đầy đủ ở tab mới. */
function PhotoStrip({
  cardId,
  orderId,
  kind,
  zone,
  photos,
  compact = false,
}: {
  cardId: string
  orderId: string
  kind: SpaSessionPhotoKind
  zone: SpaScalpZone | null
  photos: SpaSessionPhoto[]
  compact?: boolean
}) {
  const t = spaReportI18n.useT()
  const upload = useUploadSpaReportPhotos(cardId, orderId)
  const remove = useDeleteSpaReportPhoto(cardId)
  const input = useRef<HTMLInputElement>(null)
  const size = compact ? 'size-14' : 'size-24'

  return (
    <div className="flex flex-wrap gap-2">
      {photos.map((p) => (
        <div key={p.id} className={`group relative ${size} overflow-hidden rounded-lg border`} style={{ borderColor: 'var(--spa-border)' }}>
          <a href={p.url} target="_blank" rel="noreferrer">
            <img src={p.url} alt="" loading="lazy" className="size-full object-cover" />
          </a>
          <button
            type="button"
            aria-label={t('photos.delete')}
            className="absolute top-0.5 right-0.5 hidden rounded-full bg-black/60 p-0.5 text-white group-hover:block focus:block"
            disabled={remove.isPending}
            onClick={() => window.confirm(t('photos.deleteConfirm')) && remove.mutate(p.id)}
          >
            <X className="size-3" aria-hidden />
          </button>
        </div>
      ))}
      <button
        type="button"
        className={`${size} flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-[10px]`}
        style={{ borderColor: 'var(--spa-border)', color: 'var(--spa-fg-muted)' }}
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
        title={t('photos.add')}
      >
        {upload.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />}
        {!compact && (upload.isPending ? t('photos.uploading') : t('photos.add'))}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length) upload.mutate({ kind, zone, files })
        }}
      />
    </div>
  )
}
