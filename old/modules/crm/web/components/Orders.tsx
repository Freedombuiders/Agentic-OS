import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { useState } from 'preact/hooks';
import { Link } from 'wouter-preact';
import { errorText } from '@/lib/api';
import { pushToast } from '@/lib/toasts';
import { dateToMs, decimal, msToDate, parseVnd, vnd } from '../lib/money';
import { vnFullDate } from '../lib/format';
import { isStage, STAGE_LABEL } from '../lib/stages';
import type { ConflictDto, CrmApi, CustomerDetailDto, OrderDto, OrderInput, Stage } from '../lib/types';
import { PATH_TOP } from './CrmShell';

const BTN = 'control-button !h-10 !px-3.5 !text-[13px] !font-semibold';
const PRIMARY = `${BTN} !border-[var(--color-accent)] !bg-[var(--color-accent)] !text-[var(--color-on-accent)]`;

const SLUG_STAGE: Record<string, Stage> = { moi: 'new', 'dang-tu-van': 'consulting', 'da-bao-gia': 'quoted', 'dat-coc': 'deposit', 'da-chot': 'won', mat: 'lost' };
const stageText = (slug: string | null) => {
  const s = slug ? SLUG_STAGE[slug] : undefined;
  return s && isStage(s) ? STAGE_LABEL[s] : (slug ?? '—');
};

/** giai_doan differs between the app and the note, both changed since the last sync: the owner picks. */
export function ConflictBanner({ api, conflicts, onDone }: { api: CrmApi; conflicts: ConflictDto[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  if (!conflicts.length) return null;
  async function pick(id: number, keep: 'app' | 'note') {
    setBusy(true);
    try {
      await api.resolveConflict(id, keep);
      pushToast({ tone: 'success', title: keep === 'app' ? 'Đã giữ giai đoạn của app, ghi chú đổi theo' : 'Đã lấy giai đoạn theo ghi chú' });
      onDone();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa xử lý được', description: errorText(e) });
      onDone();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {conflicts.map((c) => (
        <div key={c.id} role="alert" data-testid="crm-conflict" class="mx-4 mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[var(--color-warning)]/50 bg-[rgba(240,178,74,0.10)] px-3.5 py-3 text-[13px] md:mx-6">
          <span class="min-w-0 flex-[1_1_320px]">
            <strong class="font-semibold">Giai đoạn khác nhau giữa app và ghi chú.</strong>{' '}
            App: <strong>{stageText(c.appValue)}</strong>. Ghi chú: <strong>{stageText(c.noteValue)}</strong>. Cả hai bên đều đổi kể từ lần đồng bộ trước
            {c.baseValue ? ` (lúc đó là ${stageText(c.baseValue)})` : ''}. App đang giữ giá trị của mình cho tới khi bạn chọn.
          </span>
          <span class="flex flex-wrap gap-2">
            <Button variant="outline" type="button" className={BTN} disabled={busy} onClick={() => void pick(c.id, 'app')} data-testid="crm-conflict-app">Giữ của app</Button>
            <Button variant="default" type="button" className={PRIMARY} disabled={busy} onClick={() => void pick(c.id, 'note')} data-testid="crm-conflict-note">Lấy theo ghi chú</Button>
          </span>
        </div>
      ))}
    </>
  );
}

/** Hạng, điểm dễ phục vụ, mức giống nhóm A. */
export function RankPanel({ api, d, onChanged }: { api: CrmApi; d: CustomerDetailDto; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  async function rate(v: string) {
    setBusy(true);
    try {
      await api.setEase(d.id, v === '' ? null : Number(v));
      pushToast({ tone: 'success', title: 'Đã lưu điểm dễ phục vụ' });
      onChanged();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa lưu được điểm', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  const s = d.diem;
  return (
    <div class="flex flex-col gap-2" data-testid="crm-rank">
      <span class="section-title">Xếp hạng</span>
      {s.rank && s.total !== null && (
        <span class="text-[14px]"><strong class="text-[18px]">Hạng {s.rank}</strong> · {decimal(s.total)}/10</span>
      )}
      {!s.rank && d.donHang.length === 0 && <span class="text-[13px] text-[var(--color-text-muted)]">Chưa có đơn nên chưa xếp hạng.</span>}
      {!s.rank && d.donHang.length > 0 && s.missing.includes('ease') && <span class="text-[13px] text-[var(--color-warning)]">Thiếu 1 tiêu chí: chấm dễ phục vụ để có hạng.</span>}
      <Label className="flex items-center gap-2 text-[13px]">
        <span class="text-[var(--color-text-muted)]">Dễ phục vụ</span>
        <NativeSelect className="field !h-10 !w-auto" value={s.ease === null ? '' : String(s.ease)} disabled={busy} onChange={(e) => void rate((e.target as HTMLSelectElement).value)} data-testid="crm-ease">
          <option value="">Chưa chấm</option>
          {Array.from({ length: 11 }, (_, i) => <option key={i} value={String(i)}>{i}</option>)}
        </NativeSelect>
      </Label>
      {d.giongNhomA && (
        <div class="flex items-center gap-2 text-[13px]" data-testid="crm-lookalike-score">
          <span class="font-semibold text-[var(--color-status-done)]">{d.giongNhomA.matched}/{d.giongNhomA.of}</span>
          <span class="text-[var(--color-text-muted)]">điểm chung của nhóm khách tốt nhất</span>
          <Link href={PATH_TOP} class="ml-auto font-semibold">Xem nhóm</Link>
        </div>
      )}
    </div>
  );
}

const EMPTY_FORM = (nowMs: number) => ({ amount: '', ordered: msToDate(nowMs), due: '', paid: '', note: '' });

/** Đơn hàng: recorded by the owner, here only. */
export function OrdersPanel({ api, d, nowMs, onChanged }: { api: CrmApi; d: CustomerDetailDto; nowMs: number; onChanged: () => void }) {
  const [editing, setEditing] = useState<OrderDto | 'new' | null>(null);
  const [form, setForm] = useState(EMPTY_FORM(nowMs));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const total = d.donHang.reduce((s, o) => s + o.amount, 0);

  function open(o: OrderDto | 'new') {
    setErr(null);
    setEditing(o);
    setForm(o === 'new' ? EMPTY_FORM(nowMs) : { amount: String(o.amount), ordered: msToDate(o.orderedAtMs), due: msToDate(o.dueAtMs), paid: msToDate(o.paidAtMs), note: o.note ?? '' });
  }

  function input(): OrderInput | string {
    const amount = parseVnd(form.amount);
    if (amount === null) return 'Số tiền là số nguyên (đồng), ví dụ 14.352.000.';
    const orderedAtMs = dateToMs(form.ordered);
    if (orderedAtMs === null) return 'Chọn ngày đặt.';
    return { amount, orderedAtMs, dueAtMs: dateToMs(form.due), paidAtMs: dateToMs(form.paid), note: form.note.trim() || null };
  }

  async function save() {
    const o = input();
    if (typeof o === 'string') return setErr(o);
    setBusy(true);
    setErr(null);
    try {
      if (editing === 'new') await api.addOrder(d.id, o);
      else if (editing) await api.updateOrder(editing.id, editing.revision, o);
      pushToast({ tone: 'success', title: editing === 'new' ? 'Đã ghi nhận đơn, xếp hạng tính lại' : 'Đã sửa đơn' });
      setEditing(null);
      onChanged();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(o: OrderDto) {
    if (busy || !confirm(`Xoá đơn ${vnd(o.amount)} ngày ${vnFullDate(o.orderedAtMs)}?`)) return;
    setBusy(true);
    try {
      await api.deleteOrder(o.id, o.revision);
      pushToast({ tone: 'success', title: 'Đã xoá đơn' });
      onChanged();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Chưa xoá được đơn', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const field = (k: keyof typeof form) => ({
    value: form[k],
    onInput: (e: Event) => setForm((f) => ({ ...f, [k]: (e.target as HTMLInputElement).value })),
  });

  return (
    <div class="flex flex-col gap-2.5" data-testid="crm-orders">
      <div class="flex items-center gap-2">
        <span class="section-title flex-1">Đơn hàng</span>
        {editing === null && <Button variant="default" type="button" className={PRIMARY} onClick={() => open('new')} data-testid="crm-order-new">Ghi nhận đơn</Button>}
      </div>
      {d.donHang.length === 0 && editing === null && <p class="m-0 text-[13px] text-[var(--color-text-muted)]" data-testid="crm-orders-empty">Chưa có đơn nào. Bạn ghi nhận đơn ở đây; máy không tự tạo đơn.</p>}
      {d.donHang.map((o) => (
        <div key={o.id} class="flex flex-col gap-1 rounded-[10px] border border-[var(--color-border)] px-3 py-2.5" data-testid="crm-order">
          <div class="flex items-center gap-2">
            <span class="flex-1 font-semibold tabular-nums">{vnd(o.amount)}</span>
            <span class="text-[12px] text-[var(--color-text-muted)]">{vnFullDate(o.orderedAtMs)}</span>
          </div>
          <span class={`text-[12px] ${o.late ? 'text-[var(--color-warning)]' : 'text-[var(--color-text-muted)]'}`}>
            {o.paidAtMs !== null ? `Đã trả ${vnFullDate(o.paidAtMs)}` : 'Chưa trả'}
            {o.dueAtMs !== null ? ` · hạn ${vnFullDate(o.dueAtMs)}` : ''}
            {o.late ? ' · trễ hạn' : ''}
          </span>
          {o.note && <span class="text-[13px]">{o.note}</span>}
          {editing === null && (
            <div class="flex gap-2 pt-1">
              <Button variant="outline" type="button" className={`${BTN} !h-9`} onClick={() => open(o)}>Sửa</Button>
              <Button variant="outline" type="button" className={`${BTN} !h-9`} disabled={busy} onClick={() => void remove(o)}>Xoá</Button>
            </div>
          )}
        </div>
      ))}
      {d.donHang.length > 0 && <span class="text-[13px] text-[var(--color-text-muted)]">Tổng {d.donHang.length} đơn · {vnd(total)}</span>}

      {editing !== null && (
        <form class="flex flex-col gap-2 rounded-[10px] border border-[var(--color-accent)] p-3" data-testid="crm-order-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Label className="flex flex-col gap-1 text-[13px]">
            <span class="text-[var(--color-text-muted)]">Số tiền (đồng)</span>
            <Input className="field !h-11" inputMode="numeric" placeholder="14.352.000" required {...field('amount')} data-testid="crm-order-amount" />
          </Label>
          <div class="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(130px, 100%), 1fr))' }}>
            <Label className="flex flex-col gap-1 text-[13px]"><span class="text-[var(--color-text-muted)]">Ngày đặt</span><Input type="date" className="field !h-11" required {...field('ordered')} data-testid="crm-order-ordered" /></Label>
            <Label className="flex flex-col gap-1 text-[13px]"><span class="text-[var(--color-text-muted)]">Hạn trả</span><Input type="date" className="field !h-11" {...field('due')} data-testid="crm-order-due" /></Label>
            <Label className="flex flex-col gap-1 text-[13px]"><span class="text-[var(--color-text-muted)]">Ngày trả</span><Input type="date" className="field !h-11" {...field('paid')} data-testid="crm-order-paid" /></Label>
          </div>
          <Label className="flex flex-col gap-1 text-[13px]">
            <span class="text-[var(--color-text-muted)]">Ghi chú (không bắt buộc)</span>
            <Input className="field !h-11" maxLength={500} placeholder="60 hộp ô long sen" {...field('note')} />
          </Label>
          {err && <span role="alert" class="text-[13px] text-[var(--color-danger)]">{err}</span>}
          <div class="flex gap-2">
            <Button variant="default" type="submit" className={PRIMARY} disabled={busy} data-testid="crm-order-save">{editing === 'new' ? 'Ghi nhận' : 'Lưu'}</Button>
            <Button variant="outline" type="button" className={BTN} disabled={busy} onClick={() => setEditing(null)}>Huỷ</Button>
          </div>
        </form>
      )}
    </div>
  );
}
