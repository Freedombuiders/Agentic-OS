// Lenxy SMP — chuỗi giao diện màn Lịch hẹn. Tiếng Việt là bản gốc (06-ui-screens.md mục 6).
import { createI18n } from '@/lib/i18n'

export const spaApptI18n = createI18n({
  'page.title': { en: 'Appointments', vi: 'Lịch hẹn' },
  'page.subtitle': {
    en: 'Pick a day on the left. Week and Month show every booking; Day splits it by technician. Click an empty slot to book.',
    vi: 'Chọn ngày ở lịch bên trái. Tuần và Tháng xem toàn bộ lịch; Ngày chia theo từng KTV. Bấm vào ô trống để đặt lịch.',
  },

  // Thanh điều khiển
  'bar.prevDay': { en: 'Previous day', vi: 'Ngày trước' },
  'bar.nextDay': { en: 'Next day', vi: 'Ngày sau' },
  'bar.today': { en: 'Today', vi: 'Hôm nay' },
  'bar.viewCalendar': { en: 'Calendar', vi: 'Dạng lịch' },
  'bar.viewTable': { en: 'Table', vi: 'Dạng bảng' },
  'bar.viewDay': { en: 'Day', vi: 'Ngày' },
  'bar.viewWeek': { en: 'Week', vi: 'Tuần' },
  'bar.viewMonth': { en: 'Month', vi: 'Tháng' },
  'bar.prev': { en: 'Previous', vi: 'Trước' },
  'bar.next': { en: 'Next', vi: 'Sau' },
  'bar.countForRange': { en: '{n} appointments', vi: '{n} lịch hẹn' },
  'cal.prevMonth': { en: 'Previous month', vi: 'Tháng trước' },
  'cal.nextMonth': { en: 'Next month', vi: 'Tháng sau' },
  'cal.agendaTitle': { en: '{n} appointments this day', vi: '{n} lịch trong ngày' },
  'cal.agendaEmpty': { en: 'No appointment. Click an empty slot to book one.', vi: 'Chưa có lịch. Bấm vào ô trống để đặt lịch.' },
  'cal.add': { en: 'Add', vi: 'Thêm' },
  'cal.more': { en: '+{n} more', vi: '+{n} lịch nữa' },
  'cal.openDay': { en: 'Open {date}', vi: 'Xem ngày {date}' },
  'cal.tooMany': { en: 'Showing the first {n} appointments in this range.', vi: 'Chỉ hiện {n} lịch đầu trong khoảng này.' },
  'bar.newAppointment': { en: 'New appointment', vi: 'Tạo lịch hẹn' },
  'bar.refresh': { en: 'Refresh', vi: 'Tải lại' },
  'bar.date': { en: 'Date', vi: 'Ngày' },
  'bar.countForDay': { en: '{n} appointments on {date}', vi: '{n} lịch trong ngày {date}' },
  'bar.scopedToSelf': {
    en: 'You only see your own appointments (scope.appointment.own_only).',
    vi: 'Bạn chỉ thấy lịch của chính mình (quyền scope.appointment.own_only).',
  },

  // Cảnh báo thời lượng dịch vụ
  'warn.durationTitle': {
    en: '{n} services still have a 0-minute duration',
    vi: '{n} dịch vụ còn để thời lượng 0 phút',
  },
  'warn.durationBody': {
    en: 'An appointment ends at start time plus the total service duration, so a 0-minute service cannot be booked. Fill in the minutes on the Services screen first.',
    vi: 'Giờ kết thúc lịch bằng giờ bắt đầu cộng tổng thời lượng dịch vụ, nên dịch vụ 0 phút thì không đặt lịch được. Vào màn Dịch vụ điền số phút trước.',
  },
  'warn.durationNames': { en: 'For example: {names}', vi: 'Ví dụ: {names}' },
  'warn.goServices': { en: 'Open Services', vi: 'Sang màn Dịch vụ' },

  // Dải lịch khách tự đặt
  'online.title': { en: 'Online bookings waiting for a technician', vi: 'Khách tự đặt, chưa ai nhận' },
  'online.body': {
    en: 'Customers booked these themselves. Assign a technician so they take a column on the board.',
    vi: 'Khách tự đặt các lịch này. Gán KTV để lịch vào cột trên lưới.',
  },
  'online.assign': { en: 'Assign technician', vi: 'Gán KTV' },
  'online.empty': { en: 'No unclaimed online bookings.', vi: 'Không có lịch khách tự đặt nào đang chờ.' },

  // Lưới lịch
  'grid.time': { en: 'Time', vi: 'Giờ' },
  'grid.noStaff': { en: 'No bookable technician', vi: 'Chưa có KTV nhận lịch' },
  'grid.noStaffBody': {
    en: 'Add staff and tick "bookable" on the Team screen so the board has columns.',
    vi: 'Thêm nhân sự và bật "nhận lịch" ở màn Đội ngũ để lưới có cột.',
  },
  'grid.hours': { en: 'Showing {from} – {to}', vi: 'Hiển thị {from} – {to}' },

  // Trạng thái (chữ + hình, không chỉ màu)
  'status.chua_xac_nhan': { en: 'Unconfirmed', vi: 'Chưa xác nhận' },
  'status.xac_nhan': { en: 'Confirmed', vi: 'Xác nhận' },
  'status.da_den': { en: 'Arrived', vi: 'Đã đến' },
  'status.khong_den': { en: 'No-show', vi: 'Không đến' },
  'status.huy': { en: 'Cancelled', vi: 'Hủy' },
  'status.dat_online': { en: 'Online booking', vi: 'Đặt online' },

  'kind.cham_soc': { en: 'Care', vi: 'Chăm sóc' },
  'kind.lieu_trinh': { en: 'Treatment plan', vi: 'Liệu trình' },
  'kind.dieu_tri': { en: 'Medical', vi: 'Điều trị' },
  'kind.mac_dinh': { en: 'Default', vi: 'Mặc định' },

  'source.nhan_vien': { en: 'Staff', vi: 'Nhân viên' },
  'source.online': { en: 'Online', vi: 'Online' },
  'source.zalo': { en: 'Zalo', vi: 'Zalo' },
  'source.sms': { en: 'SMS', vi: 'SMS' },

  // Bảng danh sách
  'table.code': { en: 'Code', vi: 'Mã' },
  'table.time': { en: 'Time', vi: 'Giờ' },
  'table.customer': { en: 'Customer', vi: 'Khách hàng' },
  'table.services': { en: 'Services', vi: 'Dịch vụ' },
  'table.staff': { en: 'Technician', vi: 'KTV' },
  'table.kind': { en: 'Type', vi: 'Loại' },
  'table.status': { en: 'Status', vi: 'Trạng thái' },
  'table.actions': { en: 'Actions', vi: 'Hành động' },
  'table.walkin': { en: 'Walk-in', vi: 'Khách lẻ' },
  'table.noStaff': { en: 'Not assigned', vi: 'Chưa gán' },
  'table.minutes': { en: '{n} min', vi: '{n} phút' },
  'table.page': { en: 'Page {page} / {pages}', vi: 'Trang {page} / {pages}' },

  // Bộ lọc
  'filter.advanced': { en: 'Advanced filters', vi: 'Bộ lọc nâng cao' },
  'filter.hide': { en: 'Hide filters', vi: 'Ẩn bộ lọc' },
  'filter.from': { en: 'From', vi: 'Từ ngày' },
  'filter.to': { en: 'To', vi: 'Đến ngày' },
  'filter.staff': { en: 'Technician', vi: 'KTV' },
  'filter.status': { en: 'Status', vi: 'Trạng thái' },
  'filter.kind': { en: 'Type', vi: 'Loại lịch' },
  'filter.search': { en: 'Code, customer name or phone', vi: 'Mã lịch, tên hoặc số điện thoại' },
  'filter.unassigned': { en: 'Unassigned only', vi: 'Chỉ lịch chưa gán KTV' },
  'filter.all': { en: 'All', vi: 'Tất cả' },
  'filter.clear': { en: 'Clear filters', vi: 'Xóa bộ lọc' },

  // Trạng thái màn
  'state.loading': { en: 'Loading appointments…', vi: 'Đang tải lịch hẹn…' },
  'state.errorTitle': { en: 'Could not load the appointments', vi: 'Không tải được lịch hẹn' },
  'state.retry': { en: 'Try again', vi: 'Thử lại' },
  'state.emptyDayTitle': { en: 'No appointment on {date}', vi: 'Ngày {date} chưa có lịch hẹn nào' },
  'state.emptyDayBody': {
    en: 'Nothing is booked for this day yet — the grid is empty because there is no data, not because loading failed. Create the first appointment, or move to another day.',
    vi: 'Ngày này chưa có ai đặt lịch — lưới trống vì chưa có dữ liệu, không phải vì tải lỗi. Tạo lịch đầu tiên, hoặc chuyển sang ngày khác.',
  },
  'state.emptyFilterTitle': { en: 'No appointment matches the filters', vi: 'Không có lịch nào khớp bộ lọc' },
  'state.emptyFilterBody': {
    en: 'The filters below are hiding every appointment. Clear them to see the whole list.',
    vi: 'Bộ lọc đang chặn hết lịch. Xóa bộ lọc để xem lại toàn bộ danh sách.',
  },
  'state.emptyListTitle': { en: 'No appointment yet', vi: 'Chưa có lịch hẹn nào' },
  'state.emptyListBody': {
    en: 'Appointments created here or booked online by customers show up in this list.',
    vi: 'Lịch do lễ tân tạo hoặc khách tự đặt online sẽ hiện ở danh sách này.',
  },

  // Panel tạo/sửa
  'form.createTitle': { en: 'New appointment', vi: 'Tạo lịch hẹn' },
  'form.editTitle': { en: 'Edit appointment {code}', vi: 'Sửa lịch hẹn {code}' },
  'form.desc': {
    en: 'The end time is computed from the total service duration — it cannot be typed in.',
    vi: 'Giờ kết thúc tính từ tổng thời lượng dịch vụ, không nhập tay.',
  },
  'form.customer': { en: 'Customer', vi: 'Khách hàng' },
  'form.customerSearch': { en: 'Search by name or phone', vi: 'Tìm theo tên hoặc số điện thoại' },
  'form.walkin': { en: 'Walk-in (no profile)', vi: 'Khách lẻ (chưa có hồ sơ)' },
  'form.walkinName': { en: 'Walk-in name', vi: 'Tên khách lẻ' },
  'form.walkinPhone': { en: 'Walk-in phone', vi: 'Điện thoại khách lẻ' },
  'form.date': { en: 'Date', vi: 'Ngày hẹn' },
  'form.time': { en: 'Time', vi: 'Giờ hẹn' },
  'form.kind': { en: 'Appointment type', vi: 'Loại lịch' },
  'form.services': { en: 'Services', vi: 'Dịch vụ' },
  'form.servicesHint': { en: 'Pick at least one service.', vi: 'Chọn ít nhất một dịch vụ.' },
  'form.staff': { en: 'Technicians', vi: 'KTV phụ trách' },
  'form.staffHint': {
    en: 'Leave empty for a booking the customer made and nobody has claimed yet.',
    vi: 'Bỏ trống nếu đây là lịch khách tự đặt, chưa ai nhận.',
  },
  'form.note': { en: 'Note', vi: 'Ghi chú' },
  'form.remind': { en: 'Send an SMS reminder', vi: 'Nhắc khách bằng SMS' },
  'form.repeat': { en: 'Repeat', vi: 'Lặp lại' },
  'form.repeat.none': { en: 'Does not repeat', vi: 'Không lặp' },
  'form.repeat.daily': { en: 'Every day', vi: 'Hằng ngày' },
  'form.repeat.weekly': { en: 'Every week', vi: 'Hằng tuần' },
  'form.repeat.monthly': { en: 'Every month', vi: 'Hằng tháng' },
  'form.repeatHint': {
    en: '12 occurrences are created in advance. Editing one of them changes only that one.',
    vi: 'Sinh sẵn 12 kỳ. Sửa một kỳ chỉ ảnh hưởng đúng kỳ đó.',
  },
  'form.total': { en: 'Total {n} min · ends at {end}', vi: 'Tổng {n} phút · kết thúc {end}' },
  'form.save': { en: 'Save appointment', vi: 'Lưu lịch hẹn' },
  'form.cancel': { en: 'Cancel', vi: 'Đóng' },
  'form.catalogError': {
    en: 'Could not load services, technicians or customers, so the form cannot be filled in safely.',
    vi: 'Chưa nạp được dịch vụ, KTV hoặc khách hàng nên chưa điền form được.',
  },
  'form.noService': { en: 'No bookable service yet.', vi: 'Chưa có dịch vụ nào đặt lịch được.' },
  'form.noStaff': { en: 'No bookable technician yet.', vi: 'Chưa có KTV nào nhận lịch.' },

  // Hành động trên một lịch
  'act.confirm': { en: 'Confirm', vi: 'Xác nhận' },
  'act.arrived': { en: 'Mark arrived', vi: 'Khách đã đến' },
  'act.noShow': { en: 'Mark no-show', vi: 'Khách không đến' },
  'act.cancel': { en: 'Cancel appointment', vi: 'Hủy lịch' },
  'act.claim': { en: 'Claim', vi: 'Nhận lịch' },
  'act.createOrder': { en: 'Create order', vi: 'Tạo đơn hàng' },
  'act.edit': { en: 'Edit', vi: 'Sửa' },
  'act.remind': { en: 'Mark reminder sent', vi: 'Đã nhắc khách' },
  'act.openOrder': { en: 'Order {code}', vi: 'Đơn {code}' },

  // Thông báo
  'toast.created': { en: 'Appointment {code} created.', vi: 'Đã tạo lịch {code}.' },
  'toast.createdRepeats': { en: 'Created {n} more occurrences.', vi: 'Đã sinh thêm {n} kỳ lặp.' },
  'toast.skipped': {
    en: '{n} occurrences skipped: the technician was already booked.',
    vi: 'Bỏ qua {n} kỳ vì KTV đã có lịch giờ đó.',
  },
  'toast.updated': { en: 'Appointment saved.', vi: 'Đã lưu lịch hẹn.' },
  'toast.status': { en: 'Status changed.', vi: 'Đã đổi trạng thái.' },
  'toast.assigned': { en: 'Technician assigned.', vi: 'Đã gán KTV.' },
  'toast.reminded': { en: 'Reminder noted.', vi: 'Đã ghi nhận nhắc khách.' },
  'toast.order': { en: 'Order {code} created from this appointment.', vi: 'Đã tạo đơn {code} từ lịch này.' },
  'toast.busy': { en: 'The technician already has an overlapping appointment.', vi: 'KTV đã có lịch chồng giờ.' },
})
