import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Link } from 'wouter-preact';
import { DreamLearningSteps } from './DreamLearningSteps';
// Công thức (Formulas.dc.html): the formulas the owner made from reference videos, how each one did on the owner's
// own channel, and the proposals "rút thành công thức" waiting for a name. Every number comes from the server (code);
// under 5 posts any verdict is labelled "thăm dò". Only the owner creates a formula, from this page.
import { useEffect, useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiPost, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { DreamHeader, useOverview } from './DreamHeader';
import { LABEL_TEXT, lengthText, num, STATE_STYLE, vsMedianText, type Formula, type FormulaDetailDto, type FormulaProposal, type FormulasDto } from './lib';


function StatePill({ f }: { f: Pick<Formula, 'state' | 'stateLabel' | 'exploratory' | 'made'> }) {
  return (
    <Badge variant={f.state === 'hop' ? 'default' : 'secondary'}>
      {f.stateLabel}
      {f.state !== 'chua-thu' && f.exploratory ? ' · thăm dò' : ''}
    </Badge>
  );
}

const resultText = (f: Formula) => (f.made === 0 ? '–' : `${num(f.result, 2)} so với kỳ vọng · ${vsMedianText(f.ratio)}`);

export function FormulasPage() {
  const overview = useOverview();
  const list = useFetch<FormulasDto>('/api/m/dream/formulas');
  const [selected, setSelected] = useState<string | null>(null);
  const formulas = list.data?.formulas ?? [];
  const proposals = list.data?.proposals ?? [];
  useEffect(() => {
    if (!selected && formulas[0]) setSelected(formulas[0].slug);
  }, [formulas.length]);

  return (
    <div className="flex min-w-0 flex-col gap-6 text-sm">
      <DreamHeader active="formulas" overview={overview} actions={<NewFormula options={list.data?.options} onDone={list.refresh} />} />

      {proposals.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="m-0 text-[15px] font-semibold">Chờ bạn đặt tên ({proposals.length})</h2>
          {proposals.map((p) => <ProposalCard key={p.id} p={p} onDone={list.refresh} />)}
        </section>
      )}

      {(list.loading || list.error) && <PageState loading={list.loading} error={list.error} />}
      {!list.loading && !list.error && formulas.length === 0 && proposals.length === 0 && (
        <Card className="gap-6 p-6">
          <div className="grid gap-2"><h2 className="text-lg font-semibold">Chưa có công thức nào</h2><p className="max-w-2xl text-sm text-muted-foreground">Phân tích vài video cùng một kiểu. Khi 3 video trong 30 ngày giống nhau, máy hỏi bạn có muốn rút thành công thức không. Bạn đặt tên và quyết định tạo.</p></div>
          <DreamLearningSteps current="formulas" />
          <Button asChild variant="outline" className="w-fit"><Link href="/m/dream/videos">Chọn video để phân tích</Link></Button>
        </Card>
      )}

      {formulas.length > 0 && (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(340px, 100%), 1fr))', alignItems: 'start' }}>
          <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Danh sách công thức">
            {formulas.map((f) => {
              const on = f.slug === selected;
              return (
                <li key={f.slug}>
                  <Button
                    type="button"
                    variant={on ? 'secondary' : 'outline'}
                    className="h-auto w-full flex-col items-stretch gap-2 whitespace-normal p-4 text-left"
                    aria-pressed={on}
                    onClick={() => setSelected(f.slug)}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 text-[14px] font-semibold text-foreground">{f.name}</span>
                      <StatePill f={f} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Học từ {f.evidence} video · Mình đã làm {f.made} bài{f.rejections >= 3 ? ` · bị bỏ ${f.rejections} lần, ít được đề xuất` : ''}
                    </span>
                    <span className="text-xs text-muted-foreground">Kết quả: {resultText(f)}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
          {selected && <FormulaDetail slug={selected} />}
        </div>
      )}

      <span className="text-xs text-muted-foreground">
        Kỳ vọng của công thức mới là gấp rưỡi trung vị kênh. Dưới 3 bài thì chưa kết luận; 3 đến 4 bài chỉ là thăm dò, chưa nói được công thức làm tăng hiệu quả. Bot không tạo hay sửa được công thức.
      </span>
    </div>
  );
}

function FormulaDetail({ slug }: { slug: string }) {
  const d = useFetch<FormulaDetailDto>(`/api/m/dream/formulas/${encodeURIComponent(slug)}`);
  if (!d.data) return <PageState loading={d.loading} error={d.error} />;
  const { formula: f, result, posts, videos, remark } = d.data;
  const s = STATE_STYLE[result.trang_thai];
  const measured = posts.filter((p) => p.comparisons.length);
  const maxEr = Math.max(1, ...measured.flatMap((p) => p.comparisons.map((c) => c.er ?? 0)));
  return (
    <Card className="flex flex-col gap-6 p-6" aria-label={`Công thức ${f.name}`}>
      <div className="flex flex-col gap-1">
        <span className="text-[16px] font-bold">{f.name}</span>
        <code className="break-all text-xs text-muted-foreground">{f.path} · phiên bản {f.version}</code>
      </div>
      <dl className="m-0 grid gap-x-3 gap-y-1.5 text-sm" style={{ gridTemplateColumns: '110px minmax(0, 1fr)' }}>
        <dt className="text-muted-foreground">Mở đầu</dt><dd className="m-0">{LABEL_TEXT[f.moDau ?? ''] ?? '—'}</dd>
        <dt className="text-muted-foreground">Cấu trúc</dt><dd className="m-0">{LABEL_TEXT[f.cauTruc ?? ''] ?? '—'}</dd>
        <dt className="text-muted-foreground">Độ dài tối đa</dt><dd className="m-0">{f.maxLen ? `${f.maxLen} giây` : 'không giới hạn'}</dd>
        <dt className="text-muted-foreground">Nhịp cắt gốc</dt><dd className="m-0">{f.cutsPerMin === null ? '—' : `khoảng ${num(f.cutsPerMin, 1)} lần mỗi phút`}</dd>
        <dt className="text-muted-foreground">Trụ cột</dt><dd className="m-0">{f.pillar ?? 'chưa gắn'}</dd>
      </dl>

      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-sm font-semibold">Bài mình đã làm theo công thức này</h3>
        {measured.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">Chưa có bài nào đo xong ở mốc 24 giờ.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {measured.map((p) => {
              const c = p.comparisons.at(-1)!;
              return (
                <li key={p.path} className="flex flex-col gap-1">
                  <span className="flex flex-wrap items-baseline gap-2 text-xs">
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                    <span className="text-muted-foreground">{c.moc} · ER {num(c.er ?? null, 2)}% · trung vị kênh {num(c.trung_vi_kenh ?? null, 2)}% ({c.so_bai_nen ?? 0} bài) · so với kỳ vọng {num(c.so_voi_ky_vong ?? null, 2)}</span>
                  </span>
                  <span className="h-1.5 rounded-full" style={{ width: `${Math.max(4, Math.round(((c.er ?? 0) / maxEr) * 100))}%`, background: s.edge }} />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-1.5 rounded-lg border border-border px-3 py-3" style={{ borderLeft: `3px solid ${s.edge}` }}>
        <span className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Bot Đối chiếu kết luận</span>
        <span className="text-[14px] font-semibold" style={{ color: s.fg }}>
          {result.label}{result.trang_thai !== 'chua-thu' && result.tham_do ? ' (thăm dò)' : ''}
        </span>
        {result.da_lam > 0 && (
          <p className="m-0 text-sm">
            {result.da_lam} bài. Kỳ vọng mỗi lần thử được cố định lúc đề xuất; kết quả so với kỳ vọng là {num(result.ket_qua, 2)} (1 là đúng kỳ vọng), {vsMedianText(result.ti_le_trung_vi)}.
          </p>
        )}
        {remark && <p className="m-0 text-sm text-muted-foreground">{remark}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <h3 className="m-0 text-sm font-semibold">Học từ {videos.length} video của Dream 100</h3>
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs">
          {videos.slice(0, 6).map((v) => (
            <li key={v.id} className="flex flex-wrap gap-2">
              <span className="min-w-0 flex-1 truncate">{v.title ?? v.url}</span>
              <span className="text-muted-foreground">{v.channel_handle ?? v.uploader ?? ''} · {num(v.views)} lượt xem · {lengthText(v.duration_s)}</span>
            </li>
          ))}
          {videos.length > 6 && <li className="text-muted-foreground">và {videos.length - 6} video khác</li>}
        </ul>
      </div>
    </Card>
  );
}

function ProposalCard({ p, onDone }: { p: FormulaProposal; onDone: () => void }) {
  const [name, setName] = useState(p.suggestedName);
  const [maxLen, setMaxLen] = useState(p.maxDuration ? String(p.maxDuration) : '');
  const [pillar, setPillar] = useState('');
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      await apiPost('/api/m/dream/formulas', { name, moDau: p.moDau, cauTruc: p.cauTruc, maxLen: maxLen ? Number(maxLen) : null, pillar: pillar || null, proposalId: p.id });
      pushToast({ tone: 'success', title: 'Đã tạo công thức', description: 'Trạng thái Chưa thử. Sáng mai máy có thể đề xuất một bài theo công thức này.' });
      onDone();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa tạo được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  async function dismiss() {
    setBusy(true);
    try {
      await apiPost(`/api/m/dream/formulas/proposals/${p.id}/dismiss`);
      onDone();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa bỏ được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <span className="text-sm">
        <b>{p.videos.length} video</b> cùng kiểu “{p.label}” trong 30 ngày, chưa thuộc công thức nào.
      </span>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs text-muted-foreground">
        {p.videos.map((v) => <li key={v.id}>{v.title ?? v.id} · {v.channel ?? 'không rõ kênh'} · {num(v.views)} lượt xem · {lengthText(v.durationS)}</li>)}
      </ul>
      <div className="flex flex-wrap items-end gap-3">
        <Label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-xs text-muted-foreground">Tên công thức</span>
          <Input  value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
        </Label>
        <Label className="flex w-[130px] flex-col gap-1">
          <span className="text-xs text-muted-foreground">Dài tối đa (giây)</span>
          <Input  inputMode="numeric" value={maxLen} onInput={(e) => setMaxLen((e.target as HTMLInputElement).value)} />
        </Label>
        <Label className="flex w-[160px] flex-col gap-1">
          <span className="text-xs text-muted-foreground">Trụ cột (không bắt buộc)</span>
          <Input  value={pillar} onInput={(e) => setPillar((e.target as HTMLInputElement).value)} />
        </Label>
        <Button type="button"  disabled={busy || name.trim().length < 3} onClick={() => void create()}>Tạo công thức</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void dismiss()}>Bỏ qua</Button>
      </div>
    </Card>
  );
}

function NewFormula({ options, onDone }: { options?: FormulasDto['options']; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [moDau, setMoDau] = useState('');
  const [cauTruc, setCauTruc] = useState('');
  const [maxLen, setMaxLen] = useState('');
  const [pillar, setPillar] = useState('');
  const [busy, setBusy] = useState(false);
  if (!options) return null;

  async function create() {
    setBusy(true);
    try {
      await apiPost('/api/m/dream/formulas', { name, moDau, cauTruc, maxLen: maxLen ? Number(maxLen) : null, pillar: pillar || null });
      pushToast({ tone: 'success', title: 'Đã tạo công thức' });
      setOpen(false);
      setName('');
      onDone();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa tạo được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button>Tự tạo một công thức</Button></DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Tạo công thức</DialogTitle><DialogDescription>Bạn quyết định cấu trúc cần thử. Công thức mới bắt đầu ở trạng thái Chưa thử, kỳ vọng bằng 1,5 lần trung vị kênh.</DialogDescription></DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
      <Label className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs text-muted-foreground">Tên công thức</span>
        <Input  value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
      </Label>
      <Label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Mở đầu</span>
        <NativeSelect className="h-10" value={moDau} onChange={(e) => setMoDau((e.target as HTMLSelectElement).value)}>
          <option value="">Chọn…</option>
          {options.moDau.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </NativeSelect>
      </Label>
      <Label className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Cấu trúc</span>
        <NativeSelect className="h-10" value={cauTruc} onChange={(e) => setCauTruc((e.target as HTMLSelectElement).value)}>
          <option value="">Chọn…</option>
          {options.cauTruc.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </NativeSelect>
      </Label>
      <Label className="flex w-[130px] flex-col gap-1">
        <span className="text-xs text-muted-foreground">Dài tối đa (giây)</span>
        <Input  inputMode="numeric" value={maxLen} onInput={(e) => setMaxLen((e.target as HTMLInputElement).value)} />
      </Label>
      <Label className="flex w-[160px] flex-col gap-1">
        <span className="text-xs text-muted-foreground">Trụ cột</span>
        <Input  value={pillar} onInput={(e) => setPillar((e.target as HTMLInputElement).value)} />
      </Label>
      <Button type="button"  disabled={busy || name.trim().length < 3 || !moDau || !cauTruc} onClick={() => void create()}>Tạo</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Huỷ</Button>
    </div>
      </DialogContent>
    </Dialog>
  );
}
