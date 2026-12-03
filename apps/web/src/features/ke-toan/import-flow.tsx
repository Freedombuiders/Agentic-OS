import { useRef, useState } from 'react'
import { FileSpreadsheet, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { type KtImportMapping, type KtImportPreview, type KtImportResult } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { keToanI18n, type KeToanKey } from '@/i18n/ke-toan'
import { useLocale } from '@/lib/i18n'
import { useKtLabels } from './labels'
import { errMsg, previewImport, useCommitImport, useDeleteImport, useKtImports } from './ke-toan-api'
import { dmy } from './format'
import { EmptyState, Panel } from './parts'

type Field = keyof KtImportMapping
const FIELDS: { k: Field; labelKey: KeToanKey }[] = [
  { k: 'date', labelKey: 'import.field.date' },
  { k: 'description', labelKey: 'import.field.description' },
  { k: 'amount', labelKey: 'import.field.amount' },
  { k: 'inflow', labelKey: 'import.field.inflow' },
  { k: 'outflow', labelKey: 'import.field.outflow' },
  { k: 'counterparty', labelKey: 'import.field.counterparty' },
  { k: 'docNo', labelKey: 'import.field.docNo' },
  { k: 'account', labelKey: 'import.field.account' },
]
const NONE = '-'
const EMPTY_MAP: KtImportMapping = { date: 0, description: null, amount: null, inflow: null, outflow: null, counterparty: null, docNo: null, account: null }

export function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = keToanI18n.useT()
  const labels = useKtLabels()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [pv, setPv] = useState<KtImportPreview | null>(null)
  const [map, setMap] = useState<KtImportMapping>(EMPTY_MAP)
  const [source, setSource] = useState<'sao-ke' | 'so-misa'>('sao-ke')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<KtImportResult | null>(null)
  const commit = useCommitImport()

  const close = () => { setFile(null); setPv(null); setResult(null); setMap(EMPTY_MAP); onClose() }
  const load = async (f: File, opts: { sheet?: string; headerRow?: number } = {}) => {
    setBusy(true)
    try {
      const p = await previewImport(f, opts)
      setPv(p)
      setMap(p.mapping ?? EMPTY_MAP)
      setSource(p.source)
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setBusy(false)
    }
  }
  const hasAmount = map.amount !== null || map.inflow !== null || map.outflow !== null
  const setCol = (k: Field, v: string) => setMap((m) => ({ ...m, [k]: v === NONE ? (k === 'date' ? m.date : null) : Number(v) }))

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('import.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('import.dialogDesc')}</DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  [t('import.stat.added'), result.added],
                  [t('import.stat.duplicates'), result.duplicates],
                  [t('import.stat.skipped'), result.skipped],
                  [t('import.stat.matchedCrm'), result.matchedCrm],
                ] as const
              ).map(([l, v]) => (
                <div key={l} className="rounded-lg border p-3 text-center"><p className="text-xl font-semibold tabular-nums">{v}</p><p className="text-xs text-muted-foreground">{l}</p></div>
              ))}
            </div>
            {result.errors.length ? <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-700 dark:text-amber-300">{result.errors.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul> : null}
            <DialogFooter><Button onClick={close}>{t('import.done')}</Button></DialogFooter>
          </div>
        ) : !pv ? (
          <div className="grid gap-3">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-sm text-muted-foreground transition-colors hover:border-primary hover:bg-muted/30">
              <Upload className="size-6" />
              {busy ? t('import.reading') : file ? file.name : t('import.choosePrompt')}
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label={t('import.chooseFileAria')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setFile(f); void load(f) } }} />
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <FileSpreadsheet className="size-4 text-muted-foreground" /><span className="font-medium">{pv.fileName}</span>
              {pv.sheets.length > 1 ? (
                <Select value={pv.sheet} onValueChange={(s) => file && load(file, { sheet: s })}>
                  <SelectTrigger size="sm" className="w-44" aria-label={t('import.chooseSheetAria')}><SelectValue /></SelectTrigger>
                  <SelectContent>{pv.sheets.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                </Select>
              ) : null}
              <div className="flex items-center gap-1.5">
                <Label htmlFor="imp-hdr" className="text-xs text-muted-foreground">{t('import.headerRow')}</Label>
                <input id="imp-hdr" type="number" min={1} className="h-8 w-16 rounded-md border bg-transparent px-2 text-sm" value={pv.headerRow + 1} onChange={(e) => file && e.target.value && load(file, { sheet: pv.sheet, headerRow: Math.max(0, Number(e.target.value) - 1) })} />
              </div>
            </div>

            <fieldset className="flex flex-wrap gap-4 text-sm">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">{t('import.fileType')}</legend>
              {(['sao-ke', 'so-misa'] as const).map((s) => (
                <label key={s} className="flex items-center gap-2"><input type="radio" name="imp-source" checked={source === s} onChange={() => setSource(s)} />{labels.txSource[s]}</label>
              ))}
            </fieldset>

            {pv.warnings.length ? (
              <div className="flex gap-2 rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" /><ul className="space-y-0.5">{pv.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              </div>
            ) : null}
            {!pv.mapping ? <p className="text-xs text-muted-foreground">{t('import.cantGuess')}</p> : null}

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {FIELDS.map((f) => {
                const cur = f.k === 'date' ? map.date : map[f.k]
                return (
                  <div key={f.k} className="grid gap-1">
                    <Label htmlFor={`map-${f.k}`} className="text-xs">{t(f.labelKey)}</Label>
                    <Select value={cur === null ? NONE : String(cur)} onValueChange={(v) => setCol(f.k, v)}>
                      <SelectTrigger id={`map-${f.k}`} size="sm" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {f.k !== 'date' ? <SelectItem value={NONE}>{t('import.notUsed')}</SelectItem> : null}
                        {pv.columns.map((c, i) => <SelectItem key={i} value={String(i)}>{c || t('import.colN', { n: i + 1 })}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )
              })}
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader><TableRow>{pv.columns.map((c, i) => <TableHead key={i} className="whitespace-nowrap text-xs">{c || t('import.colN', { n: i + 1 })}</TableHead>)}</TableRow></TableHeader>
                <TableBody>
                  {pv.sample.map((r, ri) => <TableRow key={ri}>{pv.columns.map((_, ci) => <TableCell key={ci} className="max-w-40 truncate text-xs">{r[ci] ?? ''}</TableCell>)}</TableRow>)}
                </TableBody>
              </Table>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => { setPv(null); setFile(null) }}>{t('import.chooseAnother')}</Button>
              <Button
                disabled={!hasAmount || commit.isPending}
                onClick={() => commit.mutate({ token: pv.token, sheet: pv.sheet, headerRow: pv.headerRow, mapping: map, source }, { onSuccess: setResult })}
              >
                {commit.isPending ? t('import.importing') : t('import.submit')}
              </Button>
            </DialogFooter>
            {!hasAmount ? <p className="text-right text-xs text-muted-foreground">{t('import.needAmount')}</p> : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function ImportHistory() {
  const t = keToanI18n.useT()
  const locale = useLocale()
  const labels = useKtLabels()
  const imports = useKtImports()
  const del = useDeleteImport()
  return (
    <Panel title={t('import.historyTitle')} hint={t('import.historyHint')}>
      {!imports.data?.length ? (
        <EmptyState title={t('import.historyEmpty')} />
      ) : (
        <ul className="divide-y text-sm">
          {imports.data.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 py-2">
              <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{i.fileName}</span>
                <span className="text-xs text-muted-foreground">
                  {t('import.historyMeta', { source: labels.txSource[i.source], added: i.added, rows: i.rows })}
                  {i.dateFrom && i.dateTo ? ` · ${t('import.historyRange', { from: dmy(i.dateFrom, locale), to: dmy(i.dateTo, locale) })}` : ''}
                </span>
              </span>
              <Button size="icon" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive" aria-label={t('import.deleteAria', { name: i.fileName })} disabled={del.isPending} onClick={() => confirm(t('import.deleteConfirm', { name: i.fileName, count: i.added })) && del.mutate(i.id)}><Trash2 className="size-4" /></Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
