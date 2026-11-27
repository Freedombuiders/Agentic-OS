import { Camera, CirclePlay } from 'lucide-preact';
import { defineWebModule, type WebNavItem } from '@/module-host/contracts';
import type { SocialTabDef } from '@modules/marketing/web/components/social/social-ui';
import { SocialOverviewCards } from '@modules/social/web/components/OverviewCards';
import { InstagramPage, YoutubePage } from '@modules/social/web/pages/ChannelPage';

// lucide's icon props accept string sizes, the host contract only numbers: cast once here
const icon = (c: unknown) => c as WebNavItem['icon'];

const TABS: SocialTabDef[] = [
  { id: 'youtube', label: 'YouTube', path: '/m/social/youtube' },
  { id: 'instagram', label: 'Instagram', path: '/m/social/instagram' },
];

export default defineWebModule({
  id: 'social',
  nav: [
    { group: 'marketing', label: 'YouTube', path: '/m/social/youtube', icon: icon(CirclePlay), order: 37 },
    { group: 'marketing', label: 'Instagram', path: '/m/social/instagram', icon: icon(Camera), order: 38 },
  ],
  routes: [
    { path: '/m/social/youtube', component: YoutubePage },
    { path: '/m/social/instagram', component: InstagramPage },
  ],
  agentAccess: [
    { scope: 'stats.read', label: 'Đọc số liệu kênh', description: 'Agent được đọc số liệu YouTube, Instagram của shop.' },
  ],
  provides: {
    /** extra channel tabs of marketing's "Mạng xã hội" header */
    'social.tabs': TABS,
    /** YouTube and Instagram cards of Mạng xã hội › Tổng quan */
    'social.overviewCards': SocialOverviewCards,
  },
});
