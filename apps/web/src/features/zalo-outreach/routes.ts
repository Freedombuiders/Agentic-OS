// Nhóm & gửi hàng loạt Zalo là tab Broadcasts trong Zalo Care (/care?tab=broadcasts&sub=...&nick=...).
export const OUTREACH_TABS = [
  { id: 'groups', labelKey: 'tab.groups' },
  { id: 'members', labelKey: 'tab.members' },
  { id: 'broadcasts', labelKey: 'tab.broadcasts' },
  { id: 'campaigns', labelKey: 'tab.campaigns' },
  { id: 'friends', labelKey: 'tab.friends' },
] as const

export type OutreachTab = (typeof OUTREACH_TABS)[number]['id']
