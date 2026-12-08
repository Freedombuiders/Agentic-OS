// Lenxy SMP — mọi phép tính tiền của lát cắt bán hàng.
// Công thức gốc nằm ở packages/shared/src/spa/order.ts (spaComputeTotals) để web và server
// dùng chung đúng một bản. File này chỉ thêm phần kiểm tra đầu vào và đối chiếu với con số
// client gửi lên — server luôn tự tính lại, con số của client không bao giờ được tin.
import {
  spaComputeTotals,
  spaDebtAgeDays,
  spaDeriveStatus,
  spaLineAmount,
  spaRound,
  type SpaOrderTotals,
  type SpaTotalsInput,
  type SpaTotalsLine,
} from '@aios/shared';

export { spaComputeTotals, spaDebtAgeDays, spaDeriveStatus, spaLineAmount, spaRound };
export type { SpaOrderTotals, SpaTotalsInput, SpaTotalsLine };

/**
 * Lỗi nghiệp vụ có mã và mã HTTP, routes.ts đổi thẳng thành body { error: { code, message, field?, ...details } }.
 * `details` = số liệu kèm theo cho client hiển thị (vd ngưỡng duyệt hoàn tiền).
 */
export class SpaOrderError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: 400 | 401 | 403 | 404 | 409 | 422 = 400,
    public field?: string,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'SpaOrderError';
  }
}

/** Ngưỡng mặc định của khoản hoàn cần duyệt (đồng). */
export const SPA_REFUND_APPROVAL_DEFAULT = 5_000_000;

/**
 * Ngưỡng hoàn tiền cần duyệt (04-business-rules.md mục 1, 11-backend-postgres-s3.md mục 6.3), đọc env
 * SPA_REFUND_APPROVAL_THRESHOLD mỗi lần gọi (đồng). Không đặt → 5.000.000. 0 → mọi khoản hoàn đều cần duyệt.
 * Giá trị hỏng (chữ, số âm) → 0: đặt sai cấu hình thì chặt hơn chứ không lỏng hơn.
 */
export function spaRefundApprovalThreshold(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.SPA_REFUND_APPROVAL_THRESHOLD?.trim();
  if (!raw) return SPA_REFUND_APPROVAL_DEFAULT;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

/** Số nguyên đồng. Mọi giá trị tiền đi vào hệ thống đều qua đây. */
export function toMoney(v: unknown, field: string, { min = Number.MIN_SAFE_INTEGER } = {}): number {
  const num = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(num)) throw new SpaOrderError('bad_request', `${field} phải là số.`, 400, field);
  const i = spaRound(num);
  if (i < min) throw new SpaOrderError('bad_request', `${field} không được nhỏ hơn ${min}.`, 400, field);
  return i;
}

/** Số lượng: cho phép số lẻ (0,5 chai) nhưng phải dương. */
export function toQty(v: unknown, field = 'qty'): number {
  const num = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(num) || num <= 0) throw new SpaOrderError('bad_request', `${field} phải lớn hơn 0.`, 400, field);
  return num;
}

export function toPercent(v: unknown, field: string): number {
  if (v === null || v === undefined || v === '') return 0;
  const num = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(num) || num < 0 || num > 100)
    throw new SpaOrderError('bad_request', `${field} phải nằm trong khoảng 0–100.`, 400, field);
  return num;
}

/**
 * Kiểm tra từng dòng trước khi tính:
 * - dòng trừ buổi luôn 0đ (04-business-rules.md mục 1),
 * - giảm giá dòng không vượt quá tiền hàng của dòng (nếu không amount sẽ âm),
 * - giảm giá cấp đơn không vượt quá subtotal.
 */
export function assertMoneySane(input: SpaTotalsInput): SpaOrderTotals {
  input.lines.forEach((line, i) => {
    if (line.kind === 'tru_buoi' && spaRound(Number(line.unit_price ?? 0)) !== 0)
      throw new SpaOrderError('bad_request', `Dòng ${i + 1}: dòng trừ buổi phải có đơn giá 0đ.`, 400, `lines.${i}.unit_price`);
    const gross = line.kind === 'tru_buoi' ? 0 : spaRound(Number(line.unit_price ?? 0) * Number(line.qty ?? 1));
    const off = spaRound(Number(line.discount ?? 0));
    if (off < 0) throw new SpaOrderError('bad_request', `Dòng ${i + 1}: giảm giá không được âm.`, 400, `lines.${i}.discount`);
    if (off > gross)
      throw new SpaOrderError('bad_request', `Dòng ${i + 1}: giảm giá lớn hơn tiền hàng của dòng.`, 400, `lines.${i}.discount`);
  });
  const totals = spaComputeTotals(input);
  if (totals.discount > totals.subtotal)
    throw new SpaOrderError('bad_request', 'Giảm giá đơn lớn hơn tổng tiền hàng.', 400, 'discount_amount');
  return totals;
}

/**
 * Đối chiếu con số client gửi lên với con số server tính lại.
 * Lệch một đồng cũng trả 422 amount_mismatch: thà bắt thu ngân bấm lại còn hơn thu sai tiền.
 */
/** Các khoá tiền mà client được phép gửi lên để đối chiếu. */
export type SpaExpectKey = 'subtotal' | 'discount' | 'service_charge' | 'vat' | 'total';

export function assertNoMismatch(
  totals: SpaOrderTotals,
  expect: Partial<Record<SpaExpectKey, number | undefined>> | undefined,
  lineExpect: (number | undefined)[] = [],
): void {
  lineExpect.forEach((want, i) => {
    if (want === undefined || want === null) return;
    const got = totals.lineAmounts[i] ?? 0;
    if (spaRound(want) !== got)
      throw new SpaOrderError(
        'amount_mismatch',
        `Dòng ${i + 1}: máy tính ra ${got}đ, màn hình gửi lên ${want}đ. Hãy tải lại giỏ hàng.`,
        422,
        `lines.${i}.amount`,
      );
  });
  if (!expect) return;
  const pairs: [SpaExpectKey, number][] = [
    ['subtotal', totals.subtotal],
    ['discount', totals.discount],
    ['service_charge', totals.service_charge],
    ['vat', totals.vat],
    ['total', totals.total],
  ];
  for (const [key, got] of pairs) {
    const want = expect[key];
    if (want === undefined || want === null) continue;
    if (spaRound(want) !== got)
      throw new SpaOrderError(
        'amount_mismatch',
        `${key}: máy tính ra ${got}đ, màn hình gửi lên ${want}đ. Hãy tải lại giỏ hàng.`,
        422,
        key,
      );
  }
}
