// Nhóm & gửi hàng loạt Zalo là tab Broadcasts trong Zalo Care (/care?tab=broadcasts&sub=...&nick=...).
export const OUTREACH_TABS = [
  { id: 'nhom', labelKey: 'tab.groups' },
  { id: 'thanh-vien', labelKey: 'tab.members' },
  { id: 'gui-nhom', labelKey: 'tab.broadcasts' },
  { id: 'chien-dich', labelKey: 'tab.campaigns' },
  { id: 'ban-be', labelKey: 'tab.friends' },
] as const

export type OutreachTab = (typeof OUTREACH_TABS)[number]['id']
