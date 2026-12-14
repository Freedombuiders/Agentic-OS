// Lenxy SMP — chuỗi giao diện lát cắt Khách hàng. Tiếng Việt là bản gốc.
// Mẫu: apps/web/src/i18n/crm.ts. Mọi chuỗi hiện trên màn phải đi qua đây.
import { createI18n } from '@/lib/i18n'

export const spaCustomerI18n = createI18n({
  // --- tiêu đề màn ---
  'page.list.title': { en: 'Customers', vi: 'Khách hàng' },
  'page.list.desc': { en: 'Everyone who has been through the clinic, and what they need next.', vi: 'Toàn bộ khách đã qua phòng khám và việc cần làm tiếp với từng người.' },
  'page.detail.title': { en: 'Customer profile', vi: 'Hồ sơ khách hàng' },

  // --- việc cần làm (cột đầu) ---
  'todo.thu_no': { en: 'Collect debt', vi: 'Thu nợ' },
  'todo.moi_quay_lai': { en: 'Invite back', vi: 'Mời quay lại' },
  'todo.chua_toi_han': { en: 'Not due', vi: 'Chưa tới hạn' },
  'todo.thu_no.hint': { en: 'Owes {amount}', vi: 'Còn nợ {amount}' },
  'todo.moi_quay_lai.hint': { en: 'No visit for {days} days', vi: 'Chưa đến {days} ngày' },
  'todo.chua_toi_han.hint': { en: 'Nothing pending', vi: 'Không có gì treo' },
  'todo.column': { en: 'To do', vi: 'Việc cần làm' },

  // --- cột bảng ---
  'col.customer': { en: 'Customer', vi: 'Khách hàng' },
  'col.debt': { en: 'Owes', vi: 'Còn nợ' },
  'col.lastVisit': { en: 'Last seen', vi: 'Gặp gần nhất' },
  'col.spend': { en: 'Total spend', vi: 'Tổng chi tiêu' },
  'col.cards': { en: 'Active cards', vi: 'Thẻ đang chạy' },

  // --- chip phân khúc ---
  'seg.all': { en: 'All', vi: 'Tất cả' },
  'seg.debt': { en: 'Has debt', vi: 'Còn công nợ' },
  'seg.stale': { en: 'No visit > 90 days', vi: 'Chưa quay lại > 90 ngày' },
  'seg.card': { en: 'Has a running card', vi: 'Đang có thẻ' },
  'seg.new': { en: 'New in 30 days', vi: 'Khách mới 30 ngày' },

  // --- bộ lọc ---
  'filter.search': { en: 'Search name, phone or code…', vi: 'Tìm tên, số điện thoại hoặc mã…' },
  'filter.group': { en: 'Customer group', vi: 'Nhóm khách' },
  'filter.source': { en: 'Source', vi: 'Nguồn khách' },
  'filter.owner': { en: 'Owner', vi: 'NV phụ trách' },
  'filter.allGroups': { en: 'All groups', vi: 'Mọi nhóm' },
  'filter.allSources': { en: 'All sources', vi: 'Mọi nguồn' },
  'filter.allOwners': { en: 'Everyone', vi: 'Mọi nhân viên' },
  'filter.clear': { en: 'Clear filters', vi: 'Xoá bộ lọc' },

  // --- trạng thái ---
  'state.loading': { en: 'Loading customers…', vi: 'Đang tải danh sách khách…' },
  'state.empty.title': { en: 'No customers yet', vi: 'Chưa có khách hàng nào' },
  'state.empty.body': { en: 'Every order, card and appointment hangs off a customer record. Add the first one to get started.', vi: 'Mọi đơn hàng, thẻ liệu trình và lịch hẹn đều gắn vào hồ sơ khách. Thêm khách đầu tiên để bắt đầu.' },
  'state.filtered.title': { en: 'No customer matches these filters', vi: 'Không có khách nào khớp bộ lọc' },
  'state.filtered.body': { en: 'Blocking now: {filters}.', vi: 'Đang chặn: {filters}.' },
  'state.error.title': { en: 'Could not load the customer list', vi: 'Không tải được danh sách khách' },
  'state.error.retry': { en: 'Try again', vi: 'Thử lại' },
  'state.partial': { en: 'Orders and cards are not wired up yet, so money columns read 0.', vi: 'Lát cắt đơn hàng và thẻ chưa lên, nên các cột tiền đang là 0.' },

  // --- phân trang ---
  'page.count': { en: '{from}–{to} of {total}', vi: '{from}–{to} trên {total}' },
  'page.prev': { en: 'Previous', vi: 'Trang trước' },
  'page.next': { en: 'Next', vi: 'Trang sau' },

  // --- form tạo khách ---
  'form.new': { en: 'New customer', vi: 'Thêm khách' },
  'form.title': { en: 'New customer', vi: 'Khách hàng mới' },
  'form.desc': { en: 'Name and phone are enough. Everything else can wait.', vi: 'Chỉ cần tên và số điện thoại. Phần còn lại điền sau cũng được.' },
  'form.fullName': { en: 'Full name', vi: 'Họ tên' },
  'form.fullName.ph': { en: 'e.g. Nguyễn Thị Lan', vi: 'ví dụ: Nguyễn Thị Lan' },
  'form.phone': { en: 'Phone', vi: 'Số điện thoại' },
  'form.phone.ph': { en: '09xx xxx xxx', vi: '09xx xxx xxx' },
  'form.required': { en: 'Required', vi: 'Bắt buộc' },
  'form.group.contact': { en: 'Contact details', vi: 'Thông tin liên hệ' },
  'form.group.classify': { en: 'Classification', vi: 'Phân loại' },
  'form.group.address': { en: 'Address', vi: 'Địa chỉ' },
  'form.group.note': { en: 'Note', vi: 'Ghi chú' },
  'form.email': { en: 'Email', vi: 'Email' },
  'form.gender': { en: 'Gender', vi: 'Giới tính' },
  'form.birthday': { en: 'Birthday', vi: 'Ngày sinh' },
  'form.job': { en: 'Job', vi: 'Nghề nghiệp' },
  'form.facebook': { en: 'Facebook', vi: 'Facebook' },
  'form.address': { en: 'Street address', vi: 'Địa chỉ' },
  'form.province': { en: 'Province / City', vi: 'Tỉnh / Thành phố' },
  'form.district': { en: 'District', vi: 'Quận / Huyện' },
  'form.ward': { en: 'Ward', vi: 'Phường / Xã' },
  'form.note': { en: 'Note', vi: 'Ghi chú' },
  'form.referrer': { en: 'Referral code', vi: 'Mã giới thiệu' },
  'form.save': { en: 'Save customer', vi: 'Lưu khách hàng' },
  'form.saving': { en: 'Saving…', vi: 'Đang lưu…' },
  'form.cancel': { en: 'Cancel', vi: 'Huỷ' },
  'form.saved': { en: 'Saved {name}.', vi: 'Đã lưu khách {name}.' },
  'form.updated': { en: 'Profile updated.', vi: 'Đã cập nhật hồ sơ.' },

  // --- lỗi tại ô ---
  'err.name.required': { en: 'Enter the customer name.', vi: 'Nhập tên khách hàng.' },
  'err.phone.required': { en: 'Enter a phone number.', vi: 'Nhập số điện thoại.' },
  'err.phone.invalid': { en: 'Not a valid Vietnamese phone number (10 digits starting with 0).', vi: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0).' },
  'err.phone.duplicate': { en: 'Already used by {name} ({code}).', vi: 'Số này đã thuộc về {name} ({code}).' },
  'err.phone.openDuplicate': { en: 'Open that profile', vi: 'Mở hồ sơ đó' },
  'err.generic': { en: 'Something went wrong.', vi: 'Có lỗi xảy ra.' },

  // --- giới tính ---
  'gender.nam': { en: 'Male', vi: 'Nam' },
  'gender.nu': { en: 'Female', vi: 'Nữ' },
  'gender.khac': { en: 'Other', vi: 'Khác' },
  'gender.unset': { en: 'Not set', vi: 'Chưa chọn' },

  // --- hồ sơ 360 ---
  'detail.back': { en: 'Back to customers', vi: 'Về danh sách khách' },
  'detail.edit': { en: 'Edit profile', vi: 'Sửa hồ sơ' },
  'detail.spend': { en: 'Total spend', vi: 'Tổng chi tiêu' },
  'detail.spend.ctx': { en: '{orders} orders · average {avg} · first visit {first}', vi: '{orders} đơn · trung bình {avg} · đến lần đầu {first}' },
  'detail.spend.none': { en: 'No purchase yet.', vi: 'Chưa phát sinh giao dịch.' },
  'detail.debt': { en: 'Outstanding', vi: 'Công nợ' },
  'detail.visits': { en: 'Visits', vi: 'Lượt đến' },
  'detail.sessions': { en: 'Sessions used', vi: 'Buổi đã dùng' },
  'detail.prepaid': { en: 'Prepaid balance', vi: 'Số dư trả trước' },
  'detail.next.title': { en: 'What happens next', vi: 'Việc tiếp theo' },
  'detail.next.debt': { en: 'Collect {amount} before the next session.', vi: 'Thu {amount} trước buổi tiếp theo.' },
  'detail.next.appt': { en: 'Appointment {code} on {when}.', vi: 'Lịch hẹn {code} lúc {when}.' },
  'detail.next.card': { en: '{left} sessions left on {card} — book the next one.', vi: 'Thẻ {card} còn {left} buổi — đặt buổi kế tiếp.' },
  'detail.next.invite': { en: 'No visit for {days} days. Call and invite them back.', vi: 'Đã {days} ngày không đến. Gọi mời quay lại.' },
  'detail.next.none': { en: 'Nothing pending for this customer.', vi: 'Hiện không có việc gì treo với khách này.' },
  'detail.notFound': { en: 'Customer not found.', vi: 'Không tìm thấy khách hàng.' },

  // --- tab ---
  'tab.journey': { en: 'Journey', vi: 'Hành trình' },
  'tab.cards': { en: 'Cards & spend', vi: 'Thẻ & chi tiêu' },
  'tab.appointments': { en: 'Appointments', vi: 'Lịch hẹn' },
  'tab.medical': { en: 'Medical record', vi: 'Hồ sơ y tế' },
  'tab.notes': { en: 'Notes', vi: 'Ghi chú' },

  // --- hành trình ---
  'timeline.empty': { en: 'Nothing recorded yet.', vi: 'Chưa có gì được ghi nhận.' },
  'timeline.kind.order': { en: 'Order', vi: 'Đơn hàng' },
  'timeline.kind.payment': { en: 'Payment', vi: 'Thanh toán' },
  'timeline.kind.session': { en: 'Session', vi: 'Buổi điều trị' },
  'timeline.kind.appointment': { en: 'Appointment', vi: 'Lịch hẹn' },
  'timeline.kind.photo': { en: 'Photo', vi: 'Ảnh' },
  'timeline.kind.note': { en: 'Note', vi: 'Ghi chú' },
  'timeline.more': { en: 'Load more', vi: 'Xem thêm' },

  // --- thẻ ---
  'cards.empty': { en: 'No running treatment card.', vi: 'Không có thẻ liệu trình nào đang chạy.' },
  'cards.progress': { en: '{used}/{total} sessions', vi: '{used}/{total} buổi' },
  'cards.unlimited': { en: 'Unlimited', vi: 'Không giới hạn' },
  'cards.expires': { en: 'Expires {date}', vi: 'Hết hạn {date}' },
  'cards.noExpiry': { en: 'No expiry', vi: 'Không hết hạn' },
  'cards.value': { en: 'Value {value} · paid {paid}', vi: 'Giá trị {value} · đã thu {paid}' },

  // --- lịch hẹn ---
  'appt.empty': { en: 'No upcoming appointment.', vi: 'Chưa có lịch hẹn sắp tới.' },

  // --- hồ sơ y tế ---
  'med.conditions': { en: 'Existing conditions', vi: 'Tiền sử bệnh lý' },
  'med.allergies': { en: 'Pregnancy / drug allergies', vi: 'Thai kỳ / dị ứng thuốc' },
  'med.current_need': { en: 'Current need', vi: 'Nhu cầu hiện tại' },
  'med.consult_guidance': { en: 'Consultation guidance', vi: 'Hướng tư vấn' },
  'med.consult_target': { en: 'Consultation target', vi: 'Mục tiêu tư vấn' },
  'med.symptoms': { en: 'Symptoms', vi: 'Triệu chứng' },
  'med.extra': { en: 'Other notes', vi: 'Ghi chú thêm' },
  'med.save': { en: 'Save medical record', vi: 'Lưu hồ sơ y tế' },
  'med.saved': { en: 'Medical record saved.', vi: 'Đã lưu hồ sơ y tế.' },
  'med.forbidden': { en: 'You do not have permission to read the medical record.', vi: 'Bạn không có quyền xem hồ sơ y tế.' },
  'med.empty': { en: 'Nothing recorded yet. Fill in what the consultation found.', vi: 'Chưa ghi gì. Điền những gì buổi tư vấn ghi nhận.' },

  // --- ghi chú ---
  'notes.placeholder': { en: 'Anything the team should know about this customer…', vi: 'Điều gì cả nhà nên biết về khách này…' },
  'notes.save': { en: 'Save note', vi: 'Lưu ghi chú' },
  'notes.empty': { en: 'No note on this profile.', vi: 'Hồ sơ chưa có ghi chú.' },

  // --- chung ---
  'common.never': { en: 'Never', vi: 'Chưa lần nào' },
  'common.none': { en: '—', vi: '—' },
  'common.days': { en: '{n} days ago', vi: '{n} ngày trước' },
  'common.today': { en: 'Today', vi: 'Hôm nay' },
  'common.code': { en: 'Code', vi: 'Mã' },
  'common.phone': { en: 'Phone', vi: 'Điện thoại' },
  'common.group': { en: 'Group', vi: 'Nhóm' },
  'common.source': { en: 'Source', vi: 'Nguồn' },
  'common.owner': { en: 'Owner', vi: 'Phụ trách' },
  'common.save': { en: 'Save', vi: 'Lưu' },
  'common.saving': { en: 'Saving…', vi: 'Đang lưu…' },
  'common.retry': { en: 'Try again', vi: 'Thử lại' },
  'common.loading': { en: 'Loading…', vi: 'Đang tải…' },

  // --- thanh tác vụ nhanh (đầu mọi màn spa) ---
  'quick.search': { en: 'Find customers, pages…', vi: 'Tìm khách, trang…' },
  'quick.new': { en: 'Create', vi: 'Tạo mới' },
  'quick.newCustomer': { en: 'New customer', vi: 'Khách mới' },
  'quick.newAppt': { en: 'New appointment', vi: 'Đặt lịch hẹn' },
  'quick.newOrder': { en: 'New sale (POS)', vi: 'Bán hàng (POS)' },

  // --- nút thao tác với một khách ---
  'action.call': { en: 'Call', vi: 'Gọi' },
  'action.book': { en: 'Book', vi: 'Đặt lịch' },
  'action.sell': { en: 'Sell', vi: 'Bán hàng' },

  // --- danh sách: đếm theo view, xem nhanh ---
  'seg.label': { en: 'Saved views', vi: 'Chế độ xem đã lưu' },
  'preview.title': { en: 'Quick view', vi: 'Xem nhanh' },
  'preview.desc': { en: 'The essentials, without leaving the list.', vi: 'Thông tin chính của khách, không cần rời danh sách.' },
  'preview.open': { en: 'Open full profile', vi: 'Mở hồ sơ đầy đủ' },
  'preview.hint': { en: 'Click a row for a quick view; click the name to open the profile.', vi: 'Bấm vào dòng để xem nhanh; bấm vào tên để mở hồ sơ.' },

  // --- hồ sơ 3 cột ---
  'about.title': { en: 'About', vi: 'Về khách hàng' },
  'about.birthday': { en: 'Birthday', vi: 'Ngày sinh' },
  'about.birthdaySoon': { en: 'birthday in {n} days', vi: 'sinh nhật sau {n} ngày' },
  'about.birthdayToday': { en: 'birthday today', vi: 'sinh nhật hôm nay' },
  'about.gender': { en: 'Gender', vi: 'Giới tính' },
  'about.email': { en: 'Email', vi: 'Email' },
  'about.address': { en: 'Address', vi: 'Địa chỉ' },
  'about.job': { en: 'Job', vi: 'Nghề nghiệp' },
  'about.referrer': { en: 'Referred by', vi: 'Người giới thiệu' },
  'about.since': { en: 'Customer since', vi: 'Khách từ' },
  'allergy.label': { en: 'Allergy: {text}', vi: 'Dị ứng: {text}' },
  'side.cards': { en: 'Treatment cards ({n})', vi: 'Thẻ liệu trình ({n})' },
  'side.appts': { en: 'Upcoming appointments ({n})', vi: 'Lịch hẹn sắp tới ({n})' },
  'side.sellCard': { en: 'Sell a card', vi: 'Bán thẻ' },
  'side.book': { en: 'Book', vi: 'Đặt lịch' },
})
