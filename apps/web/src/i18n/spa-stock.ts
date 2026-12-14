import { createI18n } from '@/lib/i18n'

/** Lenxy SMP — chuỗi của màn Kho. Tiếng Việt là bản gốc. */
export const spaStockI18n = createI18n({
  'page.title': { en: 'Stock', vi: 'Kho' },
  'page.desc': { en: 'What is left in each warehouse, and the vouchers that moved it.', vi: 'Còn lại bao nhiêu trong từng kho, và phiếu nào đã làm nó thay đổi.' },

  // Dải tổng quan
  'sum.products': { en: 'Items tracked', vi: 'Số mã đang theo dõi' },
  'sum.negative': { en: 'Items below zero', vi: 'Số mã đang âm kho' },
  'sum.negativeHint': { en: '{qty} units short in total', vi: 'Thiếu tổng cộng {qty} đơn vị' },
  'sum.negativeNone': { en: 'No item is below zero.', vi: 'Không có mã nào âm.' },
  'sum.value': { en: 'Stock value', vi: 'Giá trị tồn' },
  'sum.valueUnknown': { en: 'Not calculable yet', vi: 'Chưa tính được' },
  'sum.valueWhy': { en: '{n} items have no purchase price yet, so the total would be wrong.', vi: '{n} mã chưa có giá nhập nên cộng vào sẽ ra con số sai.' },
  'sum.empty': { en: 'Items out of stock', vi: 'Số mã đã hết hàng' },

  // Bảng tồn
  'col.left': { en: 'Left', vi: 'Còn lại' },
  'col.product': { en: 'Item', vi: 'Mã hàng' },
  'col.warehouse': { en: 'Warehouse', vi: 'Kho' },
  'col.opening': { en: 'Opening', vi: 'Đầu kỳ' },
  'col.cost': { en: 'Purchase price', vi: 'Giá nhập' },
  'col.value': { en: 'Value', vi: 'Giá trị' },
  'state.am': { en: 'Below zero', vi: 'Âm kho' },
  'state.het': { en: 'Out of stock', vi: 'Hết hàng' },
  'state.binh_thuong': { en: 'Normal', vi: 'Bình thường' },
  'cell.noCost': { en: 'no price', vi: 'chưa có giá' },

  // Bộ lọc
  'filter.warehouse': { en: 'Warehouse', vi: 'Kho' },
  'filter.allWarehouses': { en: 'All warehouses', vi: 'Tất cả kho' },
  'filter.negativeOnly': { en: 'Below zero only', vi: 'Chỉ mã đang âm' },
  'filter.search': { en: 'Search by name or code…', vi: 'Tìm theo tên hoặc mã…' },
  'filter.clear': { en: 'Clear filters', vi: 'Xoá bộ lọc' },

  // Phiếu nhập
  'doc.new': { en: 'New goods receipt', vi: 'Lập phiếu nhập' },
  'doc.close': { en: 'Close', vi: 'Đóng' },
  'doc.title': { en: 'Goods receipt', vi: 'Phiếu nhập kho' },
  'doc.desc': { en: 'Lines are pre-filled with every item below zero and the quantity needed to bring it back to zero.', vi: 'Các dòng đã điền sẵn mọi mã đang âm cùng số lượng cần bù về 0.' },
  'doc.partner': { en: 'Supplier', vi: 'Nhà cung cấp' },
  'doc.note': { en: 'Note', vi: 'Ghi chú' },
  'doc.lineQty': { en: 'Quantity', vi: 'Số lượng' },
  'doc.lineUnit': { en: 'Unit', vi: 'Đơn vị' },
  'doc.lineCost': { en: 'Purchase price (VND)', vi: 'Giá nhập (VND)' },
  'doc.need': { en: 'needs {qty} to get back to zero', vi: 'cần {qty} để về 0' },
  'doc.addLine': { en: 'Add line', vi: 'Thêm dòng' },
  'doc.removeLine': { en: 'Remove line', vi: 'Bớt dòng' },
  'doc.saveDraft': { en: 'Save as draft', vi: 'Lưu nháp' },
  'doc.savePost': { en: 'Save and post', vi: 'Lưu và ghi sổ' },
  'doc.savedDraft': { en: 'Draft saved. Stock is unchanged until it is posted.', vi: 'Đã lưu nháp. Tồn kho chưa đổi cho tới khi ghi sổ.' },
  'doc.savedPosted': { en: 'Posted. Stock updated.', vi: 'Đã ghi sổ. Tồn kho đã cập nhật.' },
  'doc.noLines': { en: 'Add at least one line.', vi: 'Cần ít nhất một dòng.' },
  'doc.emptyNegative': { en: 'Nothing is below zero, so no line was pre-filled. Add the items you received.', vi: 'Không có mã nào âm nên chưa điền sẵn dòng nào. Hãy thêm mã hàng vừa nhập.' },
  'doc.pickProduct': { en: 'Choose an item', vi: 'Chọn mã hàng' },

  // Danh sách phiếu
  'docs.title': { en: 'Recent vouchers', vi: 'Phiếu gần đây' },
  'docs.empty': { en: 'No voucher yet.', vi: 'Chưa có phiếu nào.' },
  'docs.post': { en: 'Post', vi: 'Ghi sổ' },
  'docs.void': { en: 'Void', vi: 'Huỷ phiếu' },
  'docs.posted': { en: 'Posted', vi: 'Đã ghi sổ' },
  'docs.draft': { en: 'Draft', vi: 'Nháp' },
  'docs.void.state': { en: 'Voided', vi: 'Đã huỷ' },
  'docs.voidConfirm': { en: 'Void this voucher? A reversing entry is written; the original entry is kept.', vi: 'Huỷ phiếu này? Hệ thống ghi một bút toán đảo dấu, bút toán cũ vẫn giữ nguyên.' },
  'docs.kind.nhap': { en: 'Receipt', vi: 'Phiếu nhập' },
  'docs.kind.xuat': { en: 'Issue', vi: 'Phiếu xuất' },
  'docs.kind.kiem_ke': { en: 'Stock count', vi: 'Kiểm kê' },

  // Trạng thái chung
  'state.loading': { en: 'Loading stock…', vi: 'Đang tải tồn kho…' },
  'state.errorTitle': { en: 'Could not load stock', vi: 'Không tải được tồn kho' },
  'state.retry': { en: 'Try again', vi: 'Thử lại' },
  'state.emptyTitle': { en: 'No stock on record yet', vi: 'Chưa có tồn kho nào' },
  'state.emptyBody': { en: 'Nothing has been received into this warehouse. Create a goods receipt to start.', vi: 'Kho này chưa từng nhận hàng. Lập phiếu nhập để bắt đầu.' },
  'state.emptyFilterTitle': { en: 'No item matches the filter', vi: 'Không có mã nào khớp bộ lọc' },
  'state.emptyFilterBody': { en: 'The "below zero only" filter or the search box is hiding every row.', vi: 'Bộ lọc “chỉ mã đang âm” hoặc ô tìm kiếm đang che hết các dòng.' },
  'state.saveFailed': { en: 'Save failed', vi: 'Lưu không thành công' },
})
export type SpaStockKey = keyof typeof spaStockI18n.messages
