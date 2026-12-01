import { Users } from 'lucide-preact';
import { defineWebModule, type WebNavItem } from '@/module-host/contracts';
import { PeoplePage } from './PeoplePage';
import { PostsPage } from './PostsPage';
import { ReportPage } from './ReportPage';

// lucide's icon props accept string sizes, the host contract only numbers: cast once here
const icon = Users as unknown as WebNavItem['icon'];

export default defineWebModule({
  id: 'experts',
  nav: [{ group: 'marketing', label: 'Chuyên gia', path: '/m/experts', icon, match: ['/m/experts/people', '/m/experts/posts'] }],
  routes: [
    { path: '/m/experts/people', component: PeoplePage },
    { path: '/m/experts/posts', component: PostsPage },
    { path: '/m/experts', component: ReportPage },
  ],
});
