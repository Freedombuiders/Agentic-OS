import { createI18n } from '@/lib/i18n'

export const botCityI18n = createI18n({
  // Shared statuses
  'status.working': { en: 'Working', vi: 'Đang làm' },
  'status.waiting': { en: 'Waiting on you', vi: 'Chờ bạn duyệt' },
  'status.done': { en: 'Done today', vi: 'Xong hôm nay' },
  'status.idle': { en: 'Idle', vi: 'Đang rảnh' },

  // Task statuses
  'taskStatus.queued': { en: 'queued', vi: 'đang chờ gửi' },
  'taskStatus.sent': { en: 'running', vi: 'đang chạy' },
  'taskStatus.needs_approval': { en: 'needs approval', vi: 'chờ duyệt' },
  'taskStatus.done': { en: 'done', vi: 'xong' },
  'taskStatus.error': { en: 'error', vi: 'lỗi' },

  // Relative time
  'time.justNow': { en: 'just now', vi: 'vừa xong' },
  'time.minAgo': { en: '{n}m ago', vi: '{n} phút trước' },
  'time.hourAgo': { en: '{n}h ago', vi: '{n} giờ trước' },
  'time.dayAgo': { en: '{n}d ago', vi: '{n} ngày trước' },

  // Bot City page
  'page.title': { en: 'Bot City', vi: 'Bot City' },
  'page.desc': {
    en: 'Your bots at work in one office. See who is running, who is idle and what waits on you.',
    vi: 'Toàn bộ đội bot làm việc trong một văn phòng. Xem bot nào đang chạy, bot nào đang rảnh và việc nào đang chờ bạn.',
  },
  'page.manageBots': { en: 'Manage bots', vi: 'Quản lý bot' },
  'tile.bots': { en: 'Bots', vi: 'Bot' },
  'live.titleOn': { en: 'Live status from GenBot', vi: 'Trạng thái trực tiếp từ GenBot' },
  'live.titleOff': {
    en: 'GenBot live feed is off. Showing tasks sent from AIOS only.',
    vi: 'Luồng trực tiếp GenBot đang tắt. Chỉ hiển thị việc giao từ AIOS.',
  },
  'live.on': { en: 'Live from GenBot', vi: 'Trực tiếp từ GenBot' },
  'live.off': { en: 'AIOS tasks only', vi: 'Chỉ việc từ AIOS' },
  'view.fallback': { en: 'The 3D office could not load. You can still select a bot on the board to chat.', vi: 'Không tải được văn phòng 3D. Bạn vẫn có thể chọn bot trên bảng để trò chuyện.' },
  'view.office': { en: 'Office', vi: 'Văn phòng' },
  'view.board': { en: 'Board', vi: 'Bảng' },
  'state.loading': { en: 'Loading bots…', vi: 'Đang tải danh sách bot…' },
  'state.errorPrefix': {
    en: 'Could not reach GenBot, so there are no bots to show. Check the connection in ',
    vi: 'Không thể kết nối tới GenBot nên chưa có bot nào để hiển thị. Hãy kiểm tra kết nối trong ',
  },
  'state.errorLink': { en: 'Connections', vi: 'Kết nối' },
  'state.errorSuffix': { en: '.', vi: '.' },
  'state.emptyPrefix': { en: 'No bots yet. Create one in ', vi: 'Chưa có bot nào. Hãy tạo bot trong ' },
  'state.emptyLink': { en: 'Agents', vi: 'Đội ngũ Bot' },
  'state.emptySuffix': { en: '.', vi: '.' },

  // Board view
  'board.empty': { en: 'Nothing here.', vi: 'Chưa có bot nào.' },
  'board.lobby': { en: 'Lobby', vi: 'Sảnh chung' },

  // Bot panel
  'panel.close': { en: 'Close', vi: 'Đóng' },
  'panel.recentRuns': { en: 'Recent runs', vi: 'Lượt chạy gần đây' },
  'panel.noRuns': { en: 'No runs yet.', vi: 'Chưa có lượt chạy nào.' },
  'panel.chatWith': { en: 'Chat with {name}', vi: 'Chat với {name}' },

  // Bot chat dock / sheet
  'chat.fullPage': { en: 'Full page', vi: 'Toàn trang' },
  'chat.closeAria': { en: 'Close chat', vi: 'Đóng khung chat' },
  'chat.iframeTitle': { en: 'Chat with {name}', vi: 'Chat với {name}' },
  'chat.genbotNotRunning': {
    en: 'GenBot is not running. Open the GenBot app.',
    vi: 'GenBot chưa chạy. Hãy mở ứng dụng GenBot.',
  },
  'chat.loading': { en: 'Loading chat…', vi: 'Đang tải khung chat…' },

  // Office view & 3D scene
  'office.workingOne': { en: '{n} bot is working.', vi: '{n} bot đang làm việc.' },
  'office.workingMany': { en: '{n} bots are working.', vi: '{n} bot đang làm việc.' },
  'office.nobodyWorking': {
    en: 'Nobody is at work right now. Drag to rotate, scroll to zoom.',
    vi: 'Hiện chưa có bot nào đang làm việc. Kéo để xoay, cuộn để thu phóng.',
  },
  'office.zoomOut': { en: 'Zoom out', vi: 'Thu nhỏ' },
  'office.zoomIn': { en: 'Zoom in', vi: 'Phóng to' },
  'office.fit': { en: 'Fit', vi: 'Vừa khung' },
  'office.building': { en: 'Building the office…', vi: 'Đang dựng văn phòng…' },
  'scene.waitingCount': { en: '{n} waiting', vi: '{n} chờ duyệt' },
  'scene.workingCount': { en: '{n} working', vi: '{n} đang làm' },
  'scene.quiet': { en: 'Quiet', vi: 'Yên tĩnh' },
  'scene.waitingOnYou': { en: 'Waiting on you', vi: 'Chờ bạn duyệt' },
  'scene.doneShelf': { en: 'Done shelf', vi: 'Kệ việc xong' },

  // GenBot workspace page
  'genbot.openingToast': { en: 'Opening GenBot app…', vi: 'Đang mở ứng dụng GenBot…' },
  'genbot.openingDesc': {
    en: 'The embed loads when GenBot is ready.',
    vi: 'Khung nhúng sẽ tự tải khi GenBot sẵn sàng.',
  },
  'genbot.openError': { en: 'Could not open GenBot app', vi: 'Không thể mở ứng dụng GenBot' },
  'genbot.notOpenTitle': { en: 'GenBot is not open', vi: 'GenBot chưa mở' },
  'genbot.notOpenDesc': {
    en: 'Open the GenBot app on this computer. The embed loads when GenBot is ready.',
    vi: 'Hãy mở ứng dụng GenBot trên máy này. Khung nhúng sẽ tự tải khi GenBot sẵn sàng.',
  },
  'genbot.openingBtn': { en: 'Opening…', vi: 'Đang mở…' },
  'genbot.openBtn': { en: 'Open GenBot app', vi: 'Mở ứng dụng GenBot' },
  'genbot.retrying': { en: 'Retrying every 3 seconds…', vi: 'Tự thử lại mỗi 3 giây…' },
})
