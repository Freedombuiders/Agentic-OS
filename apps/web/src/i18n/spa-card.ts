import { createI18n } from '@/lib/i18n'

/** Chuỗi màn Thẻ & liệu trình của Lenxy SMP. Tiếng Việt là bản gốc, tiếng Anh là bản dịch. */
export const spaCardI18n = createI18n({
  'page.title': { en: 'Treatment cards', vi: 'Thẻ & liệu trình' },
  'page.detailTitle': { en: 'Treatment card', vi: 'Chi tiết thẻ liệu trình' },
  'page.back': { en: 'Back to cards', vi: 'Về danh sách thẻ' },

  // Con số chủ đạo
  'headline.unpaidService': { en: 'Service owed to customers', vi: 'Tiền đã thu, chưa trả dịch vụ' },
  'headline.unpaidServiceHint': {
    en: 'Money already collected for sessions not yet delivered. {cards} cards · {sessions} sessions left.',
    vi: 'Tiền khách đã trả cho những buổi chưa làm. {cards} thẻ · còn {sessions} buổi.',
  },
  'headline.oldest': { en: 'Longest outstanding', vi: 'Treo lâu nhất' },
  'headline.oldestHint': { en: '{code} · {days} days since issue', vi: '{code} · {days} ngày kể từ ngày phát hành' },
  'headline.unlimited': { en: 'Unlimited cards (not convertible)', vi: 'Thẻ không giới hạn (không quy đổi được)' },
  'headline.unlimitedHint': {
    en: '{count} cards worth {value}. No session total, so this money cannot be split per session — tracked separately, never added to the figure on the left.',
    vi: '{count} thẻ, giá trị {value}. Không có tổng buổi nên không chia được tiền theo buổi — theo dõi riêng, không cộng vào con số bên trái.',
  },

  // Bảng danh sách
  'col.risk': { en: 'Service owed · outstanding for', vi: 'Dịch vụ chưa trả · treo bao lâu' },
  'col.card': { en: 'Card', vi: 'Thẻ' },
  'col.customer': { en: 'Customer', vi: 'Khách hàng' },
  'col.progress': { en: 'Sessions', vi: 'Buổi' },
  'col.lastUse': { en: 'Last session', vi: 'Buổi gần nhất' },
  'col.expires': { en: 'Expires', vi: 'Hạn dùng' },
  'col.status': { en: 'Status', vi: 'Trạng thái' },
  'cell.noSessionYet': { en: 'No session yet', vi: 'Chưa dùng buổi nào' },
  'cell.daysAgo': { en: '{days} days ago', vi: '{days} ngày trước' },
  'cell.today': { en: 'Today', vi: 'Hôm nay' },
  'cell.outstandingDays': { en: 'outstanding {days} days', vi: 'treo {days} ngày' },
  'cell.noExpiry': { en: 'No expiry', vi: 'Không giới hạn' },
  'cell.unlimitedSessions': { en: 'Unlimited', vi: 'Không giới hạn buổi' },
  'cell.notConvertible': { en: 'Not convertible', vi: 'Không quy đổi được' },
  'cell.usedOf': { en: '{used}/{total} used', vi: 'đã dùng {used}/{total}' },

  // Bộ lọc
  'filter.search': { en: 'Card code, customer, phone…', vi: 'Mã thẻ, tên khách, số điện thoại…' },
  'filter.all': { en: 'All', vi: 'Tất cả' },
  'filter.remainingOn': { en: 'Still has sessions', vi: 'Còn buổi' },
  'filter.remainingOff': { en: 'Used up', vi: 'Hết buổi' },
  'filter.sortRisk': { en: 'By risk', vi: 'Theo rủi ro' },
  'filter.sortCreated': { en: 'Newest', vi: 'Mới nhất' },
  'filter.sortValue': { en: 'Biggest value', vi: 'Giá trị lớn nhất' },
  'filter.sortAge': { en: 'Oldest', vi: 'Treo lâu nhất' },
  'filter.sortLabel': { en: 'Sort', vi: 'Sắp xếp' },
  'filter.clear': { en: 'Clear filters', vi: 'Xoá bộ lọc' },

  // Trạng thái thẻ
  'status.active': { en: 'Active', vi: 'Đang dùng' },
  'status.done': { en: 'Used up', vi: 'Đã dùng hết' },
  'status.expired': { en: 'Expired', vi: 'Hết hạn' },
  'status.revoked': { en: 'Revoked', vi: 'Đã thu hồi' },

  // 4 trạng thái màn hình
  'state.loading': { en: 'Loading cards…', vi: 'Đang tải danh sách thẻ…' },
  'state.emptyTitle': { en: 'No treatment card yet', vi: 'Chưa có thẻ liệu trình nào' },
  'state.emptyBody': {
    en: 'A card is issued automatically when an order sells a treatment package. Sell a package in POS to see it here.',
    vi: 'Thẻ được phát hành tự động khi đơn hàng bán một gói liệu trình. Bán gói ở màn POS là thẻ hiện ở đây.',
  },
  'state.emptyFilterTitle': { en: 'No card matches the filter', vi: 'Không có thẻ nào khớp bộ lọc' },
  'state.emptyFilterBody': { en: 'Clear the filters to see every card.', vi: 'Xoá bộ lọc để xem lại toàn bộ thẻ.' },
  'state.errorTitle': { en: 'Could not load cards', vi: 'Không tải được danh sách thẻ' },
  'state.errorBody': {
    en: 'The server did not answer: {message}. Nothing has been changed.',
    vi: 'Máy chủ không trả lời: {message}. Chưa có gì bị thay đổi.',
  },
  'state.retry': { en: 'Try again', vi: 'Thử lại' },
  'state.detailError': { en: 'Could not load this card', vi: 'Không tải được thẻ này' },
  'state.notFound': { en: 'This card does not exist or has been removed.', vi: 'Thẻ này không tồn tại hoặc đã bị gỡ.' },

  // Chi tiết thẻ
  'detail.services': { en: 'Services in this card', vi: 'Dịch vụ trong thẻ' },
  'detail.servicesDesc': { en: 'Each service keeps its own session count.', vi: 'Mỗi dịch vụ giữ số buổi riêng.' },
  'detail.history': { en: 'Session history', vi: 'Lịch sử từng buổi' },
  'detail.historyDesc': {
    en: 'Every session has a 0đ order behind it. Voided sessions stay on the list.',
    vi: 'Mỗi buổi đều có một đơn 0đ đối ứng. Buổi đã huỷ vẫn nằm trong danh sách.',
  },
  'detail.noHistory': { en: 'No session has been used yet.', vi: 'Thẻ chưa dùng buổi nào.' },
  'detail.rhythm': { en: 'Session rhythm', vi: 'Nhịp buổi' },
  'detail.rhythmDesc': {
    en: 'How fast this customer is actually using the card.',
    vi: 'Khách đang dùng thẻ nhanh chậm thế nào so với phác đồ.',
  },
  'detail.daysToFirst': { en: 'Purchase → first session', vi: 'Từ lúc mua đến buổi đầu' },
  'detail.avgGap': { en: 'Average gap', vi: 'Giãn cách trung bình' },
  'detail.span': { en: 'Time used so far', vi: 'Tổng thời gian đã dùng' },
  'detail.plannedGap': { en: 'Package rhythm', vi: 'Nhịp gói quy định' },
  'detail.projected': { en: 'Projected time left', vi: 'Dự kiến còn phải dùng' },
  'detail.days': { en: '{n} days', vi: '{n} ngày' },
  'detail.noData': { en: 'Not enough data', vi: 'Chưa đủ dữ liệu' },
  'detail.value': { en: 'Card value', vi: 'Giá trị thẻ' },
  'detail.owedNow': { en: 'Service still owed', vi: 'Dịch vụ còn nợ khách' },
  'detail.order': { en: 'Issued by order', vi: 'Đơn phát hành' },
  'detail.package': { en: 'Package', vi: 'Gói liệu trình' },

  'hcol.seq': { en: '#', vi: 'Buổi' },
  'hcol.service': { en: 'Service', vi: 'Dịch vụ' },
  'hcol.usedAt': { en: 'Date', vi: 'Ngày làm' },
  'hcol.gap': { en: 'Days since previous session', vi: 'Cách buổi trước bao nhiêu ngày' },
  'hcol.staff': { en: 'Therapist', vi: 'KTV thực hiện' },
  'hcol.order': { en: 'Order', vi: 'Đơn' },
  'hcol.note': { en: 'Note', vi: 'Ghi chú' },
  'hcol.action': { en: '', vi: '' },
  'hcell.first': { en: 'First session', vi: 'Buổi đầu tiên' },
  'hcell.voided': { en: 'Voided', vi: 'Đã huỷ' },

  // Hành động
  'action.use': { en: 'Use a session', vi: 'Trừ buổi' },
  'action.void': { en: 'Void this session', vi: 'Huỷ buổi' },
  'action.extend': { en: 'Extend', vi: 'Gia hạn' },
  'action.revoke': { en: 'Revoke card', vi: 'Thu hồi thẻ' },
  'action.cancel': { en: 'Cancel', vi: 'Huỷ bỏ' },
  'action.confirm': { en: 'Confirm', vi: 'Xác nhận' },

  'use.title': { en: 'Use a session', vi: 'Trừ buổi của thẻ' },
  'use.desc': {
    en: 'A session is money already paid. This creates a 0đ order, an order line and a session record — all at once.',
    vi: 'Mỗi buổi là tiền khách đã trả. Thao tác này sinh một đơn 0đ, một dòng đơn và một bản ghi buổi — cùng lúc.',
  },
  'use.service': { en: 'Service', vi: 'Dịch vụ' },
  'use.staff': { en: 'Therapist', vi: 'KTV thực hiện' },
  'use.staffRequired': { en: 'Pick the therapist who did this session.', vi: 'Phải chọn KTV đã làm buổi này.' },
  'use.note': { en: 'Note (optional)', vi: 'Ghi chú (không bắt buộc)' },
  'use.submit': { en: 'Deduct the session', vi: 'Trừ buổi' },
  'use.done': { en: 'Session deducted. Order {code}.', vi: 'Đã trừ buổi. Đơn {code}.' },
  'use.noItem': { en: 'No service left to deduct on this card.', vi: 'Thẻ không còn dịch vụ nào để trừ buổi.' },
  'use.blocked': { en: 'This card cannot be used: {status}.', vi: 'Thẻ không trừ buổi được: {status}.' },

  'void.title': { en: 'Void this session?', vi: 'Huỷ buổi đã trừ?' },
  'void.desc': {
    en: 'The record is kept and marked voided, the session goes back to the customer, and the 0đ order is cancelled. This is a dispute with the customer if it is wrong — give the reason.',
    vi: 'Bản ghi được giữ lại và đánh dấu đã huỷ, buổi trả lại cho khách, đơn 0đ bị huỷ theo. Làm sai là tranh chấp với khách — phải ghi lý do.',
  },
  'void.reason': { en: 'Reason', vi: 'Lý do huỷ' },
  'void.reasonRequired': { en: 'A reason is required.', vi: 'Bắt buộc ghi lý do.' },
  'void.done': { en: 'Session voided and returned to the customer.', vi: 'Đã huỷ buổi và trả lại buổi cho khách.' },

  'revoke.title': { en: 'Revoke this card?', vi: 'Thu hồi thẻ này?' },
  'revoke.desc': {
    en: 'Sessions already used stay on record. Remaining sessions can no longer be used, and the customer may be owed a refund. There is no undo.',
    vi: 'Buổi đã dùng vẫn giữ nguyên. Buổi còn lại sẽ không dùng được nữa và khách có thể phải được hoàn tiền. Không hoàn tác được.',
  },
  'revoke.reason': { en: 'Reason', vi: 'Lý do thu hồi' },
  'revoke.done': { en: 'Card revoked.', vi: 'Đã thu hồi thẻ.' },

  'extend.title': { en: 'Extend the card', vi: 'Gia hạn thẻ' },
  'extend.desc': { en: 'Set a new expiry date, or clear it for no expiry.', vi: 'Đặt hạn dùng mới, để trống nghĩa là không giới hạn.' },
  'extend.newDate': { en: 'New expiry', vi: 'Hạn dùng mới' },
  'extend.clear': { en: 'No expiry', vi: 'Bỏ hạn dùng' },
  'extend.done': { en: 'Card extended.', vi: 'Đã gia hạn thẻ.' },

  'error.generic': { en: 'Something went wrong.', vi: 'Có lỗi xảy ra.' },
})
