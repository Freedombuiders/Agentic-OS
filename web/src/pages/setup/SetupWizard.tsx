// First-run wizard: five steps, each one skippable and re-doable (also from Cài đặt). Server side: src/api/routes/setup.ts.
import { CheckCircle2, Circle, CircleDashed, ExternalLink } from 'lucide-preact';
import { useEffect, useState } from 'preact/hooks';
import { Link, useLocation, useSearch } from 'wouter-preact';
import { PageHeader } from '@/components/PageHeader';
import { PageState } from '@/components/PageState';
import { Pill } from '@/components/Pill';
import { Card, Field } from '@/components/ui';
import { apiGet, apiPost, apiPut, errorText } from '@/lib/api';
import { DEFAULT_TEAM, MODULE_NAMES, openSteps, STEP_TITLES, ZALO_NOTICE, type DoctorCheck, type SetupView, type WizardStepId } from '@/lib/setup';
import type { InstallResult } from '@/lib/teams';
import { pushToast } from '@/lib/toasts';
import { invalidateFetchCache, useFetch } from '@/lib/useFetch';

type Save = (v: SetupView) => void;

function StepIcon({ status }: { status: 'todo' | 'done' | 'skipped' }) {
  if (status === 'done') return <CheckCircle2 size={16} class="text-[var(--color-status-done)]" aria-label="Xong" />;
  if (status === 'skipped') return <CircleDashed size={16} class="text-[var(--color-text-faint)]" aria-label="Đã bỏ qua" />;
  return <Circle size={16} class="text-[var(--color-text-faint)]" aria-label="Chưa làm" />;
}

function StepFooter({ step, view, onSave, doneLabel = 'Đánh dấu xong', canDone = true }: { step: WizardStepId; view: SetupView; onSave: Save; doneLabel?: string; canDone?: boolean }) {
  const st = view.wizard.steps[step].status;
  const mark = async (status: 'todo' | 'done' | 'skipped') => {
    try {
      onSave(await apiPut<SetupView>(`/setup/steps/${step}`, { status }));
    } catch (e) {
      pushToast({ tone: 'error', title: 'Không lưu được', description: errorText(e) });
    }
  };
  return (
    <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-3">
      {st === 'todo' ? (
        <>
          {canDone && <button type="button" class="control-button" onClick={() => void mark('done')}>{doneLabel}</button>}
          <button type="button" class="control-button" onClick={() => void mark('skipped')}>Bỏ qua bước này</button>
        </>
      ) : (
        <>
          <span class="hint">{st === 'done' ? 'Đã xong.' : 'Đã bỏ qua.'} Làm lại lúc nào cũng được.</span>
          <button type="button" class="control-button control-sm" onClick={() => void mark('todo')}>Làm lại bước này</button>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ 1. company

function CompanyStep({ view, onSave }: { view: SetupView; onSave: Save }) {
  const [form, setForm] = useState<Record<string, string>>({ name: '', offer: '', customers: '', difference: '', voice: '', goal: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const company = view.wizard.company;
  const done = view.wizard.steps.company.status === 'done';
  const filled = Object.values(form).every((v) => v.trim());
  async function create() {
    setBusy(true);
    setErr(null);
    try {
      const r = await apiPost<{ folder: { id: string; name: string; path: string }; setup: SetupView }>('/setup/company', form);
      onSave(r.setup);
      invalidateFetchCache('/brain');
      pushToast({ tone: 'success', title: `Đã tạo brain "${r.folder.name}"`, description: `Thư mục ${r.folder.path}` });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p class="m-0 text-[12.5px]">AIOS tạo một thư mục ghi chú (Second Brain) cho công ty, ghi năm câu trả lời vào đó. Các bot đọc thư mục này để trả lời khách và viết bài đúng giọng công ty. Sửa thêm lúc nào cũng được ở trang Second Brain.</p>
      {done && company && (
        <p class="hint mt-2">Đã có brain <b>{company.name}</b> (mã <span class="mono">{company.folderId}</span>). <Link href="/brain">Mở Second Brain</Link>. Điền lại bên dưới để tạo brain cho một công ty khác.</p>
      )}
      <div class="mt-3 grid gap-3">
        <Field label="Tên công ty"><input class="field" value={form.name} placeholder="Ví dụ: Trà Sen Việt" onInput={(e) => setForm({ ...form, name: (e.target as HTMLInputElement).value })} /></Field>
        {view.questions.map((q, i) => (
          <Field key={q.key} label={`${i + 1}. ${q.label}`}>
            <textarea class="field min-h-[60px]" rows={2} value={form[q.key]} onInput={(e) => setForm({ ...form, [q.key]: (e.target as HTMLTextAreaElement).value })} />
          </Field>
        ))}
      </div>
      {err && <p class="mt-2 text-[12px] text-[var(--color-status-failed)]">{err}</p>}
      <div class="mt-3"><button type="button" class="control-button control-accent" disabled={busy || !filled} onClick={() => void create()}>{busy ? 'Đang tạo…' : 'Tạo brain công ty'}</button></div>
      <StepFooter step="company" view={view} onSave={onSave} canDone={false} />
    </div>
  );
}

// ------------------------------------------------------------------ 2. GenBot + doctor

const CHECK_TONE = { ok: 'success', warn: 'warn', fail: 'error', skip: 'neutral' } as const;
const CHECK_WORD = { ok: 'ổn', warn: 'lưu ý', fail: 'lỗi', skip: 'bỏ qua' } as const;

function GenbotStep({ view, onSave }: { view: SetupView; onSave: Save }) {
  const [checks, setChecks] = useState<DoctorCheck[] | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      setChecks((await apiGet<{ checks: DoctorCheck[] }>('/setup/doctor')).checks);
    } catch (e) {
      pushToast({ tone: 'error', title: 'Không chạy được doctor', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  const fails = checks?.filter((c) => c.status === 'fail').length ?? 0;
  return (
    <div>
      <p class="m-0 text-[12.5px]">Mỗi agent trong AIOS là một bot GenBot. Mở app GenBot, tạo bot và bật Bot API cho từng bot, rồi ở trang <Link href="/bots">Đội AI · Bot</Link> điền mã bot và dán khoá. Hướng dẫn từng bước: <span class="mono">docs/huong-dan-noi-genbot.md</span>.</p>
      <p class="hint mt-2">Bấm Kiểm tra để chạy cùng các phép kiểm của lệnh <span class="mono">npm run doctor</span> (chỉ đọc, không gửi tin cho bot).</p>
      <div class="mt-3 flex gap-2">
        <button type="button" class="control-button control-accent" disabled={busy} onClick={() => void run()}>{busy ? 'Đang kiểm…' : 'Kiểm tra bằng doctor'}</button>
        <Link href="/bots" class="control-button no-underline">Mở Đội AI · Bot</Link>
      </div>
      {checks && (
        <ul class="mt-3 grid gap-1.5 p-0" aria-label="Kết quả doctor">
          {checks.map((c) => (
            <li key={c.id} class="list-none">
              <div class="flex items-center gap-2 text-[12.5px]"><Pill tone={CHECK_TONE[c.status]}>{CHECK_WORD[c.status]}</Pill><b>{c.label}</b><span class="min-w-0 truncate">{c.message}</span></div>
              {c.fix && c.status !== 'ok' && <div class="hint ml-[52px]">Cách sửa: <span class="mono">{c.fix}</span></div>}
            </li>
          ))}
          <li class="hint list-none">{fails ? `${fails} lỗi cần sửa.` : 'Không có lỗi.'}</li>
        </ul>
      )}
      <StepFooter step="genbot" view={view} onSave={onSave} />
    </div>
  );
}

// ------------------------------------------------------------------ 3. team pack

function TeamStep({ view, onSave }: { view: SetupView; onSave: Save }) {
  const [shop, setShop] = useState(view.wizard.company?.name ?? '');
  const [folder, setFolder] = useState(view.wizard.company?.folderId ?? '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InstallResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (view.wizard.company) {
      setShop((s) => s || view.wizard.company!.name);
      setFolder((f) => f || view.wizard.company!.folderId);
    }
  }, [view.wizard.company]);
  async function install() {
    setBusy(true);
    setErr(null);
    try {
      const r = await apiPost<InstallResult>('/teams/install', { source: { kind: 'catalog', id: DEFAULT_TEAM }, inputs: { SHOP_NAME: shop.trim(), BRAIN_FOLDER: folder.trim() }, strategy: 'skip' });
      setResult(r);
      onSave(await apiPut<SetupView>('/setup/steps/team', { status: 'done' }));
      invalidateFetchCache('/agents');
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p class="m-0 text-[12.5px]">Cài gói <b>Đội AgenticOS mặc định</b>: Bot CSKH soạn trả lời khách, Bot Nội dung viết bài, Bot Trợ lý nhắc việc và ghi nhớ. Ba bot chỉ đọc brain của công ty bạn chọn. Bot đã có thì giữ nguyên.</p>
      <div class="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Tên cửa hàng"><input class="field" value={shop} onInput={(e) => setShop((e.target as HTMLInputElement).value)} /></Field>
        <Field label="Mã brain của cửa hàng" hint="Lấy từ bước 1, hoặc xem ở trang Second Brain."><input class="field mono" value={folder} onInput={(e) => setFolder((e.target as HTMLInputElement).value)} /></Field>
      </div>
      {err && <p class="mt-2 text-[12px] text-[var(--color-status-failed)]">{err}</p>}
      <div class="mt-3 flex gap-2">
        <button type="button" class="control-button control-accent" disabled={busy || !shop.trim() || !folder.trim()} onClick={() => void install()}>{busy ? 'Đang cài…' : 'Cài đội ba bot'}</button>
        <Link href="/teams" class="control-button no-underline">Xem các gói khác</Link>
      </div>
      {result && (
        <div class="mt-3 text-[12.5px]">
          <p class="m-0">Đã cài: {result.agents.map((a) => a.name).join(', ') || 'không có bot mới (đã có sẵn)'}.</p>
          <ul class="hint mt-1">{result.nextSteps.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
      )}
      <StepFooter step="team" view={view} onSave={onSave} />
    </div>
  );
}

// ------------------------------------------------------------------ 4. Zalo (optional)

function ZaloStep({ view, onSave }: { view: SetupView; onSave: Save }) {
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const added = view.enabledModules.includes('zalo');
  async function add() {
    setBusy(true);
    setErr(null);
    try {
      await apiPost('/modules/zalo/add', { acceptLicense: true });
      invalidateFetchCache('/modules');
      onSave(await apiPut<SetupView>('/setup/steps/zalo', { status: 'done' }));
      onSave(await apiGet<SetupView>('/setup'));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  if (!view.zaloAvailable) return <p class="hint m-0">Bản này không kèm module Zalo.</p>;
  return (
    <div>
      <p class="m-0 text-[12.5px]">Module Zalo nhận và gửi tin qua nick Zalo cá nhân, đưa tin khách vào hộp thư Chăm sóc khách hàng. Không cài sẵn. Đọc kỹ trước khi cài:</p>
      <ul class="mt-2 grid gap-1.5 text-[12.5px]" aria-label="Điều kiện của module Zalo">{ZALO_NOTICE.map((t) => <li key={t}>{t}</li>)}</ul>
      {added ? (
        <p class="mt-3 text-[12.5px]">Đã cài module Zalo. Bước tiếp: <Link href="/m/zalo">mở trang Zalo</Link>, bấm Thêm nick và quét mã QR bằng app Zalo trên điện thoại.</p>
      ) : (
        <>
          <label class="mt-3 flex items-start gap-2 text-[12.5px]">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree((e.target as HTMLInputElement).checked)} />
            <span>Tôi đã đọc, hiểu giấy phép AGPL-3.0-only và chấp nhận rủi ro nick Zalo bị hạn chế hoặc bị khoá.</span>
          </label>
          {err && <p class="mt-2 text-[12px] text-[var(--color-status-failed)]">{err}</p>}
          <div class="mt-3"><button type="button" class="control-button control-accent" disabled={!agree || busy} onClick={() => void add()}>{busy ? 'Đang cài…' : 'Đồng ý và cài Zalo'}</button></div>
        </>
      )}
      <StepFooter step="zalo" view={view} onSave={onSave} canDone={added} />
    </div>
  );
}

// ------------------------------------------------------------------ 5. Composio (optional)

function ComposioStep({ view, onSave }: { view: SetupView; onSave: Save }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pending = view.defaultModules.pending;
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      // same place as Kết nối › MCP › khoá Composio: COMPOSIO_API_KEY in .env, read by marketing, ads, social, gmail, kol
      await apiPut('/connections/composio-key', { apiKey: key.trim() });
      setKey('');
      const r = await apiPost<{ setup: SetupView }>('/setup/default-modules');
      onSave(r.setup);
      onSave(await apiPut<SetupView>('/setup/steps/composio', { status: 'done' }));
      invalidateFetchCache('/modules');
      pushToast({ tone: 'success', title: 'Đã lưu khoá Composio' });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <p class="m-0 text-[12.5px]">Composio là dịch vụ bên ngoài nối AIOS với Facebook, Meta Ads và Gmail. Lấy Project API key ở <a href="https://app.composio.dev" target="_blank" rel="noreferrer">app.composio.dev <ExternalLink size={11} /></a>. AIOS ghi khoá vào file <span class="mono">.env</span> trên máy này, không gửi đi đâu khác ngoài Composio.</p>
      {pending.length > 0 && (
        <p class="hint mt-2">Đang chờ Composio để cài sẵn: {pending.map((p) => MODULE_NAMES[p.id] ?? p.id).join(', ')}.</p>
      )}
      <div class="mt-3 flex gap-2">
        <input class="field mono max-w-[360px]" type="password" autocomplete="off" placeholder="Dán Project API key" value={key} onInput={(e) => setKey((e.target as HTMLInputElement).value)} aria-label="Khoá Composio" />
        <button type="button" class="control-button control-accent" disabled={busy || !key.trim()} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu khoá'}</button>
      </div>
      {err && <p class="mt-2 text-[12px] text-[var(--color-status-failed)]">{err}</p>}
      <p class="hint mt-2">Quản lý thêm ở <Link href="/connections">Kết nối</Link>.</p>
      <StepFooter step="composio" view={view} onSave={onSave} />
    </div>
  );
}

// ------------------------------------------------------------------ page

const BODIES: Record<WizardStepId, (p: { view: SetupView; onSave: Save }) => preact.JSX.Element> = {
  company: CompanyStep, genbot: GenbotStep, team: TeamStep, zalo: ZaloStep, composio: ComposioStep,
};

export default function SetupWizard() {
  const fetched = useFetch<SetupView>('/setup');
  const [view, setView] = useState<SetupView | null>(null);
  const search = useSearch();
  const [, nav] = useLocation();
  const v = view ?? fetched.data;
  const asked = new URLSearchParams(search).get('step') as WizardStepId | null;
  const [current, setCurrent] = useState<WizardStepId | null>(asked);
  useEffect(() => { if (asked) setCurrent(asked); }, [asked]);

  if (!v) return <div class="page"><PageHeader title="Thiết lập lần đầu" /><PageState loading={fetched.loading} error={fetched.error} /></div>;
  const steps = v.steps.filter((s) => s !== 'zalo' || v.zaloAvailable);
  const open = openSteps(v);
  const active = current && steps.includes(current) ? current : open[0] ?? steps[0]!;
  const Body = BODIES[active];
  const save: Save = (next) => {
    setView(next);
    invalidateFetchCache('/setup');
  };
  async function finish() {
    try {
      save(await apiPut<SetupView>('/setup', { dismissed: true }));
    } catch { /* still leave */ }
    nav('/');
  }
  const d = v.defaultModules;
  return (
    <div class="page">
      <PageHeader title="Thiết lập lần đầu" actions={<button type="button" class="control-button" onClick={() => void finish()}>{open.length ? 'Để sau' : 'Xong, về Hôm nay'}</button>} />
      <p class="hint -mt-1 mb-3">Năm bước, bước nào cũng bỏ qua được và làm lại được ở Cài đặt › Thiết lập lần đầu.</p>
      <div class="grid gap-3 md:grid-cols-[260px_1fr]">
        <nav aria-label="Các bước thiết lập">
          <ol class="m-0 grid gap-1 p-0">
            {steps.map((s, i) => (
              <li key={s} class="list-none">
                <button type="button" aria-current={s === active ? 'step' : undefined} onClick={() => setCurrent(s)}
                  class={`flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left ${s === active ? 'border-[var(--color-accent)] bg-[var(--color-card)]' : 'border-transparent'}`}>
                  <StepIcon status={v.wizard.steps[s].status} />
                  <span class="min-w-0">
                    <span class="block text-[12.5px] font-medium">{i + 1}. {STEP_TITLES[s].title}{STEP_TITLES[s].optional ? ' (tuỳ chọn)' : ''}</span>
                    <span class="hint block">{STEP_TITLES[s].summary}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {d.mode === 'fresh' && (
            <div class="hint mt-3 px-2.5">
              Module cài sẵn: {d.added.map((id) => MODULE_NAMES[id] ?? id).join(', ') || 'chưa có'}.
              {d.pending.length > 0 && <> Đang chờ: {d.pending.map((p) => MODULE_NAMES[p.id] ?? p.id).join(', ')}.</>} Các module khác ở <Link href="/modules">trang Module</Link>.
            </div>
          )}
        </nav>
        <Card title={`${steps.indexOf(active) + 1}. ${STEP_TITLES[active].title}`}>
          <Body view={v} onSave={save} />
        </Card>
      </div>
    </div>
  );
}
