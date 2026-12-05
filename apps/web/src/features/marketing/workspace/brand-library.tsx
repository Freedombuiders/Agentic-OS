import { useState } from 'react'
import { Clapperboard, FolderPlus, ImageIcon, Music, X } from 'lucide-react'
import { BRAND_ASSET_KINDS, brandAssetFolderSchema, type BrandAssetKind, type BrandLibrary, type MarketingBrand, type MarketingWorkspace } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { marketingI18n } from '@/i18n/marketing'
import { MultiRefField, SelectField } from './fields'
import { assetFileUrl, useBrandAssets } from './brands-api'

const KIND_KEY = { photo: 'lib.kind.photo', broll: 'lib.kind.broll', music: 'lib.kind.music', other: 'lib.kind.other' } as const
const KIND_ICON = { photo: ImageIcon, broll: Clapperboard, music: Music, other: FolderPlus } as const

/** Bước "Tài sản": ảnh của chủ/sản phẩm, clip B-roll (tải lên Brain) và thư mục trên máy. Bot đọc qua MCP brand_assets. */
export function BrandLibraryStep({ brand, saved, w, onChange }: { brand: MarketingBrand; saved: boolean; w: MarketingWorkspace; onChange: (lib: BrandLibrary) => void }) {
  const t = marketingI18n.useT()
  const lib = brand.library
  const [kind, setKind] = useState<BrandAssetKind>('broll')
  const [dir, setDir] = useState('')
  const [label, setLabel] = useState('')
  const [err, setErr] = useState('')
  const preview = useBrandAssets(saved ? brand.id : null)

  function addFolder() {
    const parsed = brandAssetFolderSchema.safeParse({ kind, path: dir.trim(), label: label.trim() })
    if (!parsed.success) { setErr(parsed.error.issues[0]?.message ?? t('lib.folder.invalid')); return }
    if (lib.folders.some((f) => f.path === parsed.data.path)) { setErr(t('lib.folder.dup')); return }
    onChange({ ...lib, folders: [...lib.folders, parsed.data] })
    setDir(''); setLabel(''); setErr('')
  }

  return <div className="space-y-4 py-3">
    <p className="text-xs leading-relaxed text-muted-foreground">{t('lib.intro')}</p>
    <MultiRefField label={t('lib.photos')} hint={t('lib.photosHint')} value={lib.photos} w={w} onChange={(photos) => onChange({ ...lib, photos })} />
    <MultiRefField label={t('lib.broll')} hint={t('lib.brollHint')} value={lib.broll} w={w} accept="video/mp4,video/quicktime" maxMb={250} uploadLabel={t('lib.uploadBroll')} onChange={(broll) => onChange({ ...lib, broll })} />

    <fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">{t('lib.folders')} ({lib.folders.length})</legend>
      <p className="text-xs leading-relaxed text-muted-foreground">{t('lib.foldersHint')}</p>
      {lib.folders.length > 0 && <ul className="space-y-1.5">{lib.folders.map((f, i) => {
        const Icon = KIND_ICON[f.kind]
        return <li key={f.path} className="flex items-center gap-2 rounded-md border bg-card p-2 text-sm">
          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <Badge variant="secondary">{t(KIND_KEY[f.kind])}</Badge>
          <span className="min-w-0 flex-1"><span className="block truncate">{f.label || f.path}</span>{f.label && <code className="block truncate text-[11px] text-muted-foreground">{f.path}</code>}</span>
          <Button type="button" size="icon-sm" variant="ghost" aria-label={t('lib.folder.removeAria', { name: f.label || f.path })} onClick={() => onChange({ ...lib, folders: lib.folders.filter((_, j) => j !== i) })}><X aria-hidden /></Button>
        </li>
      })}</ul>}
      <div className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)_minmax(0,180px)_auto] sm:items-end">
        <SelectField label={t('lib.folder.kind')} value={kind} onChange={(v) => setKind(v as BrandAssetKind)}>{BRAND_ASSET_KINDS.map((k) => <option key={k} value={k}>{t(KIND_KEY[k])}</option>)}</SelectField>
        <label className="space-y-1.5 text-sm"><span className="font-medium">{t('lib.folder.path')}</span><Input value={dir} onChange={(e) => setDir(e.target.value)} placeholder="/Users/tony/Movies/B-roll" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addFolder() } }} /></label>
        <label className="space-y-1.5 text-sm"><span className="font-medium">{t('lib.folder.label')}</span><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('lib.folder.labelPlaceholder')} /></label>
        <Button type="button" variant="outline" disabled={!dir.trim()} onClick={addFolder}><FolderPlus aria-hidden />{t('common.add')}</Button>
      </div>
      {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
    </fieldset>

    <section aria-label={t('lib.preview.title')} className="space-y-2 rounded-lg bg-muted/50 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{t('lib.preview.title')}</h3>
        <span className="text-xs text-muted-foreground">{t('lib.preview.botNote')}</span>
      </div>
      {!saved ? <p className="text-xs text-muted-foreground">{t('lib.preview.saveFirst')}</p>
        : preview.isPending ? <p className="text-xs text-muted-foreground">{t('common.checking')}</p>
        : preview.isError ? <p className="text-xs text-destructive">{preview.error.message}</p>
        : <>
          <div className="flex flex-wrap gap-1.5">{BRAND_ASSET_KINDS.map((k) => <Badge key={k} variant={preview.data.counts[k] ? 'secondary' : 'outline'}>{t(KIND_KEY[k])}: {preview.data.counts[k]}</Badge>)}</div>
          {preview.data.warnings.map((m) => <p key={m} className="text-xs text-warn-foreground">{m}</p>)}
          {preview.data.assets.some((a) => a.source === 'folder') && <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {preview.data.assets.filter((a) => a.source === 'folder').slice(0, 12).map((a) => <figure key={a.path} className="space-y-0.5" title={a.path}>
              {a.media === 'image' ? <img src={assetFileUrl(brand.id, a.path)} alt={a.name} loading="lazy" className="aspect-square w-full rounded bg-muted object-cover" />
                : a.media === 'video' ? <video src={assetFileUrl(brand.id, a.path)} muted preload="metadata" playsInline aria-label={a.name} className="aspect-square w-full rounded bg-muted object-cover" />
                : <div className="grid aspect-square place-items-center rounded bg-muted"><Music aria-hidden className="size-5 text-muted-foreground" /></div>}
              <figcaption className="truncate text-[10px] text-muted-foreground">{a.name}</figcaption>
            </figure>)}
          </div>}
          <p className="text-[11px] text-muted-foreground">{t('lib.preview.saveNote')}</p>
        </>}
    </section>
  </div>
}
