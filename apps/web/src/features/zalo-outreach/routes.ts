// Nhóm & gửi hàng loạt Zalo là MỘT trang (/zalo-tools) nhiều tab (?tab=), nick chọn ở ?nick=.
export const OUTREACH_TABS = [
  { id: 'nhom', label: 'Nhóm' },
  { id: 'thanh-vien', label: 'Quét thành viên' },
  { id: 'gui-nhom', label: 'Gửi vào nhóm' },
  { id: 'chien-dich', label: 'Gửi 1-1 & kết bạn' },
  { id: 'ban-be', label: 'Bạn bè' },
] as const

export type OutreachTab = (typeof OUTREACH_TABS)[number]['id']
