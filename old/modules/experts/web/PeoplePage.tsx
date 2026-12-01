// Chuyên gia: add a person with their GitHub, Reddit and X handles (or profile links), see what the scan read from
// each account, pause or turn an account back on, edit or remove a person.
import { useState } from 'preact/hooks';
import { PageState } from '@/components/PageState';
import { apiDelete, apiPost, apiPut, errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import { Header, useOverview } from './Header';
import { BTN_PRIMARY, BTN_SM, CARD, dateTime, INPUT, MUTED, num, PLATFORM_LABEL, type Account, type Person, type Platform } from './lib';

const FIELDS: [Platform, string][] = [
  ['x', 'X: @tên hoặc link hồ sơ'],
  ['github', 'GitHub: tên hoặc link hồ sơ'],
  ['reddit', 'Reddit: u/tên hoặc link hồ sơ'],
];

interface Form { name: string; why: string; github: string; reddit: string; x: string }
const EMPTY: Form = { name: '', why: '', github: '', reddit: '', x: '' };

export function PeoplePage() {
  const overview = useOverview();
  const list = useFetch<{ items: Person[] }>('/api/m/experts/people');
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const items = list.data?.items ?? [];
  const set = (k: keyof Form) => (e: Event) => setForm({ ...form, [k]: (e.target as HTMLInputElement).value });

  async function save() {
    setBusy(true);
    try {
      if (editing) await apiPut(`/api/m/experts/people/${editing}`, form);
      else await apiPost('/api/m/experts/people', form);
      pushToast({ tone: 'success', title: editing ? 'Đã lưu' : `Đã thêm ${form.name}` });
      setForm(EMPTY);
      setEditing(null);
      list.refresh();
      overview.refresh();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa lưu được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  function edit(p: Person) {
    const h = (pl: Platform) => p.accounts.find((a) => a.platform === pl)?.handle ?? '';
    setEditing(p.id);
    setForm({ name: p.name, why: p.why ?? '', github: h('github'), reddit: h('reddit'), x: h('x') });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function remove(p: Person) {
    if (!window.confirm(`Bỏ theo dõi ${p.name}? Các bài đã đọc của người này cũng bị xoá.`)) return;
    try {
      await apiDelete(`/api/m/experts/people/${p.id}`);
      list.refresh();
      overview.refresh();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa xoá được', description: errorText(e) });
    }
  }

  return (
    <div class="flex flex-col gap-4">
      <Header active="people" overview={overview} />
      <p class={`m-0 ${MUTED}`}>Mỗi chuyên gia có thể có tài khoản trên một, hai hoặc cả ba nền tảng. GitHub đọc miễn phí; X đọc qua Treg (khoảng 0,00045 USD mỗi người mỗi ngày); Reddit qua Treg hoặc RSS miễn phí.</p>

      <section class={CARD}>
        <h2 class="m-0 text-[15px] font-semibold">{editing ? 'Sửa chuyên gia' : 'Thêm chuyên gia'}</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="flex flex-col gap-1">
            <span class="text-[12px] text-[var(--color-text-muted)]">Tên</span>
            <input class={`${INPUT} h-10`} value={form.name} onInput={set('name')} placeholder="Ví dụ: Andrej Karpathy" />
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-[12px] text-[var(--color-text-muted)]">Theo dõi để học gì</span>
            <input class={`${INPUT} h-10`} value={form.why} onInput={set('why')} placeholder="Ví dụ: xu hướng AI agent, công cụ lập trình" />
          </label>
          {FIELDS.map(([k, label]) => (
            <label key={k} class="flex flex-col gap-1">
              <span class="text-[12px] text-[var(--color-text-muted)]">{label}</span>
              <input class={`${INPUT} h-10`} value={form[k]} onInput={set(k)} />
            </label>
          ))}
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class={BTN_PRIMARY} disabled={busy || !form.name.trim() || !(form.x || form.github || form.reddit).trim()} onClick={() => void save()}>
            {editing ? 'Lưu' : 'Thêm chuyên gia'}
          </button>
          {editing && <button type="button" class={BTN_SM} onClick={() => { setEditing(null); setForm(EMPTY); }}>Huỷ</button>}
        </div>
      </section>

      {(list.loading || list.error || items.length === 0) && (
        <PageState loading={list.loading} error={list.error} empty={!list.loading && !list.error && items.length === 0} emptyTitle="Chưa theo dõi ai" emptyDescription="Thêm chuyên gia đầu tiên ở ô bên trên." />
      )}
      {items.map((p) => (
        <section key={p.id} class={CARD}>
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex flex-col">
              <h3 class="m-0 text-[15px] font-semibold">{p.name}</h3>
              {p.why && <span class={MUTED}>{p.why}</span>}
            </div>
            <div class="flex gap-2">
              <button type="button" class={BTN_SM} onClick={() => edit(p)}>Sửa</button>
              <button type="button" class={BTN_SM} onClick={() => void remove(p)}>Bỏ theo dõi</button>
            </div>
          </div>
          <ul class="m-0 flex flex-col gap-2 p-0 list-none">
            {p.accounts.map((a) => <AccountLine key={a.id} a={a} onChange={() => list.refresh()} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}

function AccountLine({ a, onChange }: { a: Account; onChange: () => void }) {
  async function setStatus(status: 'active' | 'paused') {
    try {
      await apiPost(`/api/m/experts/accounts/${a.id}/status`, { status });
      onChange();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa đổi được', description: errorText(e) });
    }
  }
  return (
    <li class="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
      <span class="w-[64px] font-medium">{PLATFORM_LABEL[a.platform]}</span>
      <a href={a.url} target="_blank" rel="noopener noreferrer">{a.platform === 'x' ? '@' : a.platform === 'reddit' ? 'u/' : ''}{a.handle}</a>
      <span class="text-[var(--color-text-muted)]">
        {a.posts} bài{a.median !== null ? ` · trung vị tương tác ${num(Math.round(a.median))}` : ''} · quét {dateTime(a.last_scan_at)}
      </span>
      {a.status === 'paused' && <span class="text-[var(--color-text-muted)]">Đang tạm dừng</span>}
      {a.last_error && <span class="text-[var(--color-danger,#b91c1c)]">{a.status === 'error' ? 'Ngừng quét: ' : ''}{a.last_error}</span>}
      {a.status === 'active'
        ? <button type="button" class={BTN_SM} onClick={() => void setStatus('paused')}>Tạm dừng</button>
        : <button type="button" class={BTN_SM} onClick={() => void setStatus('active')}>Quét lại</button>}
    </li>
  );
}
