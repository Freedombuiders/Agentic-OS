/** the custom event crm emits when stages, ranks or conflicts changed (ctx.events.emit('customers.changed')) */
export const CRM_CHANGED = 'crm:customers.changed';

/** 14352000 -> "14.352.000đ" */
export const vnd = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;

/** 7.78 -> "7,8" (one decimal, comma); whole numbers stay whole: 10 -> "10" */
export function decimal(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',');
}

/** "1.500.000", "1 500 000" or "1500000" -> 1500000; anything else (decimals, "1,5tr") -> null. Whole đồng. */
export function parseVnd(text: string): number | null {
  const t = text.trim().replace(/đ$/i, '').replace(/[.\s]/g, '');
  if (!/^\d{1,13}$/.test(t)) return null;
  return Number(t);
}

/** <input type="date"> value (yyyy-mm-dd) <-> ms at 12:00 Vietnam time, so the day never shifts */
export const dateToMs = (v: string): number | null => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(`${v}T05:00:00Z`) : null);
export const msToDate = (ms: number | null | undefined): string => (ms == null ? '' : new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10));
