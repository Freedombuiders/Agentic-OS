// Lenxy SMP — truy vấn kho. Mọi hàm ghi nhiều bảng chạy trong một transaction.
//
// BẤT BIẾN (docs/lenxy-smp/04-business-rules.md mục 6 và 9.4):
//   spa_stock.qty = spa_stock.opening_qty + Σ spa_stock_move.qty
// Chỉ `recalcStock()` dưới đây được phép UPDATE spa_stock.qty, và nó luôn tính lại
// từ sổ cái chứ không cộng trừ tay. Muốn đổi tồn thì ghi thêm move, không sửa qty.
import type {
  SpaStock,
  SpaStockSummary,
} from '@aios/shared';

export class SpaStockError extends Error {
  constructor(
    message: string,
    public status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

// ---------- sản phẩm & quy đổi đơn vị ----------

export interface ProductInfo {
  id: string;
  code: string | null;
  name: string | null;
  base_unit: string;
  sub_unit: string | null;
  sub_ratio: number | null;
  cost_price: number | null;
}

/**
 * Quy đổi số lượng về đơn vị gốc: `qty_base = qty_sub / sub_ratio`.
 * Ví dụ SP-00001 (base `chai`, sub `ml`, ratio 100): 800 ml → 8 chai.
 * Đơn vị không khớp base lẫn sub thì coi như đã là base, để phiếu không im lặng sai lệch
 * khi lát cắt catalog chưa khai báo đơn vị phụ.
 */
export function toBaseQty(qty: number, unit: string, p: Pick<ProductInfo, 'base_unit' | 'sub_unit' | 'sub_ratio'>): number {
  const u = (unit || '').trim().toLowerCase();
  if (p.sub_unit && u === p.sub_unit.trim().toLowerCase()) {
    const ratio = p.sub_ratio ?? 0;
    if (!ratio) throw new SpaStockError('Sản phẩm chưa khai báo tỉ lệ quy đổi đơn vị phụ.');
    return qty / ratio;
  }
  return qty;
}

// ---------- sổ cái ----------

export interface MoveInput {
  warehouseId: string;
  productId: string;
  /** Đã quy về base_unit. Dương = nhập, âm = xuất. */
  qty: number;
  unit: string;
  refKind: 'stock_doc' | 'order' | 'service_usage' | 'adjust' | 'migration';
  refId: string;
  note?: string | null;
  actorId?: string | null;
}

// ---------- kho ----------

export interface StockQuery {
  warehouse_id?: string;
  negative_only?: boolean;
  q?: string;
  limit?: number;
  offset?: number;
}

/**
 * Dải tổng quan. Khi còn mã thiếu giá nhập thì `value` để null kèm lý do:
 * in số 0 ở đây sẽ bị đọc nhầm là "kho không có giá trị".
 */
export function summarize(items: SpaStock[]): SpaStockSummary {
  const negative = items.filter((i) => i.state === 'am');
  const missingCost = items.filter((i) => i.cost_price === null && i.qty !== 0);
  const value = items.reduce((s, i) => s + (i.value ?? 0), 0);
  return {
    product_count: items.length,
    negative_count: negative.length,
    negative_qty: negative.reduce((s, i) => s + i.qty, 0),
    zero_count: items.filter((i) => i.state === 'het').length,
    missing_cost_count: missingCost.length,
    value: missingCost.length > 0 || items.length === 0 ? null : value,
    value_note:
      items.length === 0
        ? 'Kho chưa có mã hàng nào.'
        : missingCost.length > 0
          ? `Chưa tính được: ${missingCost.length} mã chưa có giá nhập (chưa từng có phiếu nhập ghi giá).`
          : null,
  };
}

// ---------- phiếu kho ----------

export const DOC_SEQ: Record<string, { seq: string; prefix: string }> = {
  nhap: { seq: 'stock_doc_in', prefix: 'PN' },
  xuat: { seq: 'stock_doc_out', prefix: 'PX' },
  kiem_ke: { seq: 'stock_doc_check', prefix: 'PK' },
};
// ---------- sổ cái ----------
// ---------- điểm nối cho các lát cắt khác ----------

export interface ConsumeForServiceInput {
  /** Dịch vụ vừa thực hiện; định mức đọc từ spa_service_consumable. */
  serviceId: string;
  /** Số lần làm dịch vụ. Mặc định 1. */
  qty?: number;
  /** Nguồn sinh move, thường là 'service_usage' khi trừ một buổi liệu trình. */
  refType: MoveInput['refKind'];
  /** Khoá chống ghi trùng cùng với refType, ví dụ id của spa_card_usage. */
  refId: string;
  actorId?: string | null;
  /** Bỏ trống thì tự chọn kho vật tư tiêu hao, không có thì kho đang hoạt động đầu tiên. */
  warehouseId?: string | null;
}
