// Bước extract: tách gói thô chép từ lenxysmp.myspa.vn thành từng file theo thực thể.
//
// Nguồn vào (đều nằm trong data/legacy-myspa/, gitignore):
//   _bundle.json      bản chép trong trình duyệt bằng phiên đăng nhập của chủ, CHỈ ĐỌC (GET) —
//                     danh sách HTML, form chi tiết, load_order + lịch sử thanh toán của từng đơn.
//                     Cách chép lại: xem extract/browser-crawl.md.
//   _supplement.json  dịch vụ và combo đã xoá khỏi danh sách nhưng đơn/thẻ cũ vẫn trỏ tới.
//
// Nguồn ra: data/legacy-myspa/<thực thể>.json, đúng nguyên văn, chưa chuẩn hoá gì.
// Chạy lại bao nhiêu lần cũng ra cùng một kết quả.
import fs from 'node:fs';
import path from 'node:path';
import { LEGACY_DIR } from '../paths.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

interface HtmlPage {
  path: string;
  tables: { id: string; head: string[]; rows: Any[][] }[];
}

/** Gộp hàng của bảng đầu tiên qua mọi trang phân trang. */
const rowsOf = (pages: HtmlPage[] | undefined): Any[][] => (pages ?? []).flatMap((p) => p.tables[0]?.rows ?? []);

export function readBundle(dir = LEGACY_DIR): { bundle: Any; supplement: Any } {
  const bundleFile = path.join(dir, '_bundle.json');
  if (!fs.existsSync(bundleFile)) throw new Error(`Thiếu ${bundleFile}: chép dữ liệu thô từ hệ thống cũ trước (extract/browser-crawl.md).`);
  const bundle = JSON.parse(fs.readFileSync(bundleFile, 'utf8'));
  const supFile = path.join(dir, '_supplement.json');
  const supplement = fs.existsSync(supFile) ? JSON.parse(fs.readFileSync(supFile, 'utf8')) : { services_deleted: [], combos_deleted: [] };
  return { bundle, supplement };
}

/** Tách gói thô → { tên file: nội dung }. Không ghi đĩa, để test gọi được. */
export function splitBundle(bundle: Any, supplement: Any): Record<string, unknown> {
  const L = bundle.lists ?? {};
  const X = bundle.extra ?? {};
  return {
    'customers.json': { list: L.members?.rows ?? [], detail: bundle.members ?? {} },
    'orders.json': { list: rowsOf(L.orders), detail: bundle.orders ?? {} },
    'cards.json': { list: rowsOf(L.service_cards), detail: bundle.cards ?? {} },
    'combos.json': {
      list: rowsOf(L.combos),
      detail: X.combos ?? {},
      rendered: X.combo_rendered ?? {},
      deleted: supplement.combos_deleted ?? [],
    },
    'services.json': { list: L.services?.rows ?? [], detail: X.services ?? {}, deleted: supplement.services_deleted ?? [] },
    'products.json': { list: L.products?.rows ?? [], detail: X.products ?? {} },
    'stock.json': { list: L.instock?.rows ?? [] },
    'staff.json': { staff: X.staff_list?.[0]?.rows ?? rowsOf(L.staff), admins: X.admin_list?.[0]?.rows ?? rowsOf(L.admins) },
    'appointments.json': { list: rowsOf(L.appointments) },
    'cash.json': { list: rowsOf(L.cash), types: rowsOf(L.cash_types) },
    'categories.json': {
      service_groups: rowsOf(L.service_groups),
      product_categories: rowsOf(L.product_categories),
      brands: rowsOf(L.brands),
    },
    'prepaid.json': { values: rowsOf(L.prepay_values), cards: L.prepay_cards?.rows ?? [] },
    '_manifest.json': {
      meta: bundle.meta ?? null,
      split_at: new Date().toISOString(),
      counts: {
        customers: L.members?.total ?? null,
        orders: Object.keys(bundle.orders ?? {}).length,
        cards: Object.keys(bundle.cards ?? {}).length,
        combos: rowsOf(L.combos).length,
        services: L.services?.total ?? null,
        products: L.products?.total ?? null,
        appointments: rowsOf(L.appointments).length,
        cash: rowsOf(L.cash).length,
      },
    },
  };
}

export function runExtract(dir = LEGACY_DIR, log: (s: string) => void = console.log): Record<string, unknown> {
  const { bundle, supplement } = readBundle(dir);
  const files = splitBundle(bundle, supplement);
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), JSON.stringify(content, null, 1));
  }
  log(`[extract] đã tách ${Object.keys(files).length} file vào ${dir}`);
  return files;
}
