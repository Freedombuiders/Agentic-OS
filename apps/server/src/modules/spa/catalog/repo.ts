// Lenxy SMP — truy vấn dịch vụ, sản phẩm, danh mục, nhãn hiệu, định mức vật tư, hoa hồng.
import type {
  SpaProduct,
  SpaService,
} from '@aios/shared';
type Row = Record<string, unknown>;

/** Lỗi có mã HTTP để routes.ts trả đúng 400/404/409 theo hợp đồng API. */
export class SpaCatalogError extends Error {
  constructor(
    public code: 'invalid' | 'not_found' | 'conflict',
    message: string,
    public status: 400 | 404 | 409 = 400,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const bool = (v: unknown): boolean => v === 1 || v === true;
export const strOrNull = (v: unknown): string | null => {
  const s = v == null ? '' : String(v).trim();
  return s === '' ? null : s;
};

/** Bỏ dấu tiếng Việt để tìm "detox" ra "Detox" và "gội" ra "goi". */
export function norm(s: string): string {
  return (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

// ---------- dịch vụ ----------

export function toService(r: Row): SpaService {
  return {
    id: String(r.id),
    code: String(r.code),
    code2: strOrNull(r.code2),
    name: String(r.name),
    category_id: strOrNull(r.category_id),
    category_name: strOrNull(r.category_name),
    price: Number(r.price),
    sale_price: Number(r.sale_price),
    duration_min: Number(r.duration_min),
    needs_duration: bool(r.needs_duration),
    sort: Number(r.sort),
    description: strOrNull(r.description),
    bookable: bool(r.bookable),
    status: r.status === 'blocked' ? 'blocked' : 'active',
    legacy_id: strOrNull(r.legacy_id),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}

// ---------- định mức vật tư ----------
// ---------- hoa hồng ----------
// ---------- sản phẩm ----------

/** Chú ý: hàm này không bao giờ đọc cột cost_price. Giá nhập chỉ đi qua productCost(). */
export function toProduct(r: Row, stockReady: boolean): SpaProduct {
  return {
    id: String(r.id),
    code: String(r.code),
    sku: strOrNull(r.sku),
    barcode: strOrNull(r.barcode),
    name: String(r.name),
    kind: r.kind as SpaProduct['kind'],
    brand_id: strOrNull(r.brand_id),
    brand_name: strOrNull(r.brand_name),
    category_id: strOrNull(r.category_id),
    category_name: strOrNull(r.category_name),
    price: Number(r.price),
    sale_price: Number(r.sale_price),
    base_unit: String(r.base_unit),
    sub_unit: strOrNull(r.sub_unit),
    sub_ratio: r.sub_ratio == null ? null : Number(r.sub_ratio),
    status: r.status === 'blocked' ? 'blocked' : 'active',
    legacy_id: strOrNull(r.legacy_id),
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
    stock_qty: stockReady ? Number(r.stock_qty ?? 0) : null,
  };
}

// ---------- danh mục & nhãn hiệu ----------

/** Ba bảng tra cứu cùng hình dạng nên dùng chung một bộ hàm, khác nhau ở cột đang được dùng bởi ai. */
interface TermTable {
  table: 'spa_service_category' | 'spa_product_category' | 'spa_brand';
  usedSql: string;
  label: string;
  idPrefix: string;
}

const TERMS: Record<'service' | 'product' | 'brand', TermTable> = {
  service: {
    table: 'spa_service_category',
    usedSql: 'SELECT COUNT(*) AS n FROM spa_service WHERE category_id = ?',
    label: 'danh mục dịch vụ',
    idPrefix: 'svc_cat',
  },
  product: {
    table: 'spa_product_category',
    usedSql: 'SELECT COUNT(*) AS n FROM spa_product WHERE category_id = ?',
    label: 'danh mục sản phẩm',
    idPrefix: 'prd_cat',
  },
  brand: {
    table: 'spa_brand',
    usedSql: 'SELECT COUNT(*) AS n FROM spa_product WHERE brand_id = ?',
    label: 'nhãn hiệu',
    idPrefix: 'brand',
  },
};

export type SpaTermKind = keyof typeof TERMS;
