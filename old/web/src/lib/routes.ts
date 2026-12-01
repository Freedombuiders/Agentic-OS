// Core screens known to page-context (titles for the chat dock's context chip).
export type RouteSection = 'workspace';

export interface RouteDef {
  path: string;
  label: string;
  section: RouteSection;
}

export const SECTION_LABEL: Record<RouteSection, string> = { workspace: 'Không gian làm việc' };

export const ROUTES: RouteDef[] = [
  { path: '/', label: 'Tổng quan', section: 'workspace' },
  { path: '/bots', label: 'Đội AI · Bot', section: 'workspace' },
  // a bot's runs and access, opened from its card on /bots
  { path: '/agents', label: 'Đội AI · Bot', section: 'workspace' },
  { path: '/tasks', label: 'Công việc', section: 'workspace' },
  { path: '/schedules', label: 'Lịch định kỳ', section: 'workspace' },
  { path: '/chat', label: 'Trò chuyện', section: 'workspace' },
  { path: '/voice', label: 'Gọi trợ lý', section: 'workspace' },
  { path: '/brain', label: 'Second Brain', section: 'workspace' },
  { path: '/brain/graph', label: 'Đồ thị', section: 'workspace' },
  { path: '/brain/search', label: 'Tìm trong Brain', section: 'workspace' },
  { path: '/brain/all', label: 'Quản lý Brain', section: 'workspace' },
  { path: '/packs', label: 'Kho dữ liệu', section: 'workspace' },
  { path: '/memory', label: 'Bộ nhớ', section: 'workspace' },
  { path: '/connections', label: 'Kết nối', section: 'workspace' },
  { path: '/audit', label: 'Nhật ký', section: 'workspace' },
  { path: '/settings', label: 'Cài đặt', section: 'workspace' },
  { path: '/usage', label: 'Chi phí AI', section: 'workspace' },
  { path: '/budgets', label: 'Ngân sách AI', section: 'workspace' },
  { path: '/recos', label: 'Đề xuất cải tiến', section: 'workspace' },
  { path: '/setup', label: 'Thiết lập lần đầu', section: 'workspace' },
];
