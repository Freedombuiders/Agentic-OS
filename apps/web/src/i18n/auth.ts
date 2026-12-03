import { createI18n } from '@/lib/i18n'

export const authI18n = createI18n({
  'auth.redirecting': { en: 'Redirecting to GenBot sign-in…', vi: 'Đang chuyển sang đăng nhập bằng GenBot…' },
  'auth.loadError': { en: 'Could not reach the AIOS server.', vi: 'Không kết nối được máy chủ AIOS.' },
  'auth.retry': { en: 'Try again', vi: 'Thử lại' },

  'auth.role.admin': { en: 'Admin', vi: 'Quản trị' },
  'auth.role.member': { en: 'Member', vi: 'Thành viên' },
  'auth.owner': { en: 'Machine owner', vi: 'Chủ máy' },
  'auth.menu.label': { en: 'Account menu', vi: 'Menu tài khoản' },
  'auth.menu.manageUsers': { en: 'Manage users', vi: 'Quản lý người dùng' },
  'auth.menu.logout': { en: 'Sign out', vi: 'Đăng xuất' },
  'auth.menu.settings': { en: 'Settings', vi: 'Cài đặt' },
  'auth.logoutFailed': { en: 'Could not sign out. Try again.', vi: 'Không đăng xuất được. Thử lại nhé.' },

  'auth.adminOnly.toast': { en: 'Only admins can do this.', vi: 'Việc này chỉ quản trị viên làm được.' },
  'auth.adminOnly.title': { en: 'Admins only', vi: 'Chỉ quản trị' },
  'auth.adminOnly.body': {
    en: 'This page holds keys, connections or money. Ask an admin if you need something changed here.',
    vi: 'Trang này chứa khoá, kết nối hoặc tiền. Cần đổi gì ở đây thì nhờ quản trị viên.',
  },
  'auth.adminOnly.back': { en: 'Back to Hub', vi: 'Về Trung tâm' },

  'login.title': { en: 'Sign in', vi: 'Đăng nhập' },
  'login.subtitle': { en: 'Sign in with your GenBot account to open Founder OS.', vi: 'Đăng nhập bằng tài khoản GenBot để vào Founder OS.' },
  'login.button': { en: 'Sign in again', vi: 'Đăng nhập lại' },
  'login.err.state_invalid': { en: 'The sign-in session expired or was already used. Please try again.', vi: 'Phiên đăng nhập đã hết hạn hoặc đã dùng rồi. Hãy đăng nhập lại.' },
  'login.err.genbot_down': { en: 'Cannot reach GenBot on the server machine. Open GenBot, then try again.', vi: 'Không kết nối được GenBot trên máy chủ. Hãy mở GenBot rồi thử lại.' },
  'login.err.invalid_grant': { en: 'GenBot did not accept the sign-in. Please try again.', vi: 'GenBot không chấp nhận lượt đăng nhập này. Hãy thử lại.' },
  'login.err.failed': { en: 'Sign-in failed. Please try again.', vi: 'Đăng nhập không thành công. Hãy thử lại.' },
  'login.err.logged_out': { en: 'You have been signed out.', vi: 'Bạn đã đăng xuất.' },
  'login.err.unknown': { en: 'Sign-in failed. Please try again.', vi: 'Đăng nhập không thành công. Hãy thử lại.' },
})
