import type { ConnectorTemplate } from '@aios/shared'
import { createI18n, type Locale } from '@/lib/i18n'

// Catalog từ server dùng tiếng Việt. Dịch phần cấu hình email cho giao diện tiếng Anh.
export function localizeEmailTemplate(t: ConnectorTemplate, locale: Locale): ConnectorTemplate {
  if (locale !== 'en' || t.transport !== 'email') return t
  const labels: Record<string, string> = {
    from: 'Verified sender address', host: 'SMTP host', port: 'SMTP port', user: 'SMTP username',
    password: 'SMTP password or app password', apiKey: `${t.name} API key`,
  }
  return {
    ...t,
    tagline: t.id === 'smtp' ? 'Send email through your company or Gmail SMTP server.' : `Send email through the ${t.name} API.`,
    description: t.id === 'smtp'
      ? 'Use port 465 for TLS or 587 for STARTTLS. Saving checks your login without sending email.'
      : `Use a sender verified by ${t.name}. Saving only checks the format of your settings.`,
    risk: 'Full access lets GenBot bots send real email. For Vercel AI SDK, also select a sender in each agent profile.',
    steps: t.steps?.map(s => ({ ...s, text: `Create an API key with ${t.id === 'sendgrid' ? 'Mail Send' : 'Sending access'} permission.`, linkLabel: `Open ${t.name}` })),
    auth: { ...t.auth, fields: t.auth.fields?.map(f => ({ ...f, label: labels[f.key] ?? f.label })) },
  }
}

export const connectionsI18n = createI18n({
  // Permissions
  'perm.readonly.label': { en: 'Read only', vi: 'Chỉ đọc' },
  'perm.readonly.hint': {
    en: 'Bots can only look at data. Anything that creates, edits, sends or deletes is blocked.',
    vi: 'Bot chỉ xem dữ liệu. Mọi thao tác tạo, sửa, gửi hay xoá đều bị chặn.',
  },
  'perm.draft.label': { en: 'Drafts', vi: 'Ghi nháp' },
  'perm.draft.hint': {
    en: 'Bots can create and edit ordinary data. Sending, posting, deleting and money stay blocked.',
    vi: 'Bot được tạo và sửa dữ liệu thường. Gửi tin, đăng bài, xoá và thanh toán vẫn bị chặn.',
  },
  'perm.full.label': { en: 'Full access', vi: 'Toàn quyền' },
  'perm.full.hint': {
    en: 'Bots act for real: send, post, delete, pay. Turn on only if you understand the risk.',
    vi: 'Bot hành động thật: gửi, đăng, xoá, thanh toán. Chỉ bật khi bạn hiểu rõ rủi ro.',
  },
  'perm.understandRisk': { en: 'I understand the risk', vi: 'Tôi hiểu rõ rủi ro' },

  // Connection statuses
  'status.ok': { en: 'Running', vi: 'Đang chạy' },
  'status.needs_signin': { en: 'Needs sign-in', vi: 'Cần đăng nhập' },
  'status.error': { en: 'Error', vi: 'Lỗi' },
  'status.unknown': { en: 'Not checked', vi: 'Chưa kiểm tra' },
  'status.disabled': { en: 'Off', vi: 'Đang tắt' },

  // Channel summary states
  'state.ok': { en: 'Connected', vi: 'Đã kết nối' },
  'state.warn': { en: 'Needs a look', vi: 'Cần kiểm tra' },
  'state.off': { en: 'Not connected', vi: 'Chưa kết nối' },

  // Catalog categories
  'cat.all': { en: 'All', vi: 'Tất cả' },
  'cat.ung-dung': { en: 'App store', vi: 'Kho ứng dụng' },
  'cat.cong-viec': { en: 'Work', vi: 'Công việc' },
  'cat.van-phong': { en: 'Office', vi: 'Văn phòng' },
  'cat.marketing': { en: 'Marketing', vi: 'Marketing' },
  'cat.sang-tao': { en: 'Creative', vi: 'Sáng tạo' },
  'cat.email': { en: 'Email', vi: 'Email' },
  'cat.ban-hang': { en: 'E-commerce & Sales', vi: 'Bán hàng & TMĐT' },
  'cat.du-lieu': { en: 'Data collection', vi: 'Thu thập dữ liệu' },
  'cat.lap-trinh': { en: 'Coding', vi: 'Lập trình' },

  // Tool classes
  'toolClass.read': { en: 'Read', vi: 'Đọc' },
  'toolClass.write': { en: 'Write', vi: 'Ghi' },
  'toolClass.danger': { en: 'Danger', vi: 'Nguy hiểm' },

  // Auth badges
  'auth.local': { en: 'Runs locally', vi: 'Chạy cục bộ' },
  'auth.localKey': { en: 'API key · Local', vi: 'Dán khoá · Cục bộ' },
  'auth.oauth': { en: 'One tap', vi: 'Một chạm' },
  'auth.apikey': { en: 'Paste key', vi: 'Dán khoá' },
  'auth.smtp': { en: 'SMTP login', vi: 'Đăng nhập SMTP' },
  'email.testTitle': { en: 'Test email recipient', vi: 'Địa chỉ nhận thư thử' },
  'email.testHint': { en: 'Send a real test message to your inbox to verify delivery.', vi: 'Nhập địa chỉ của bạn để nhận một email thật và kiểm tra kết nối.' },
  'email.needFull': { en: 'Enable this connection, grant Full access and allow send_email to send a test.', vi: 'Để gửi thử, hãy bật kết nối, cấp Toàn quyền và cho phép công cụ send_email.' },
  'email.sendTest': { en: 'Send test', vi: 'Gửi thử' },
  'email.accepted': { en: 'The provider accepted the test email.', vi: 'Dịch vụ đã tiếp nhận thư thử.' },
  'email.assign': { en: 'Choose a sender for each Vercel AI SDK agent', vi: 'Chọn địa chỉ gửi cho từng agent Vercel AI SDK' },
  'auth.open': { en: 'Open', vi: 'Mở sẵn' },

  // Secret input
  'secret.hide': { en: 'Hide', vi: 'Ẩn' },
  'secret.show': { en: 'Show', vi: 'Hiện' },

  // Sign-in waiting alert
  'wait.failed': { en: 'Sign-in not finished.', vi: 'Đăng nhập chưa hoàn tất.' },
  'wait.tryAgain': { en: 'Try again', vi: 'Thử lại' },
  'wait.waiting': { en: 'Waiting for you to sign in…', vi: 'Đang chờ bạn đăng nhập…' },
  'wait.popupBlocked': { en: 'The browser blocked the window.', vi: 'Trình duyệt đã chặn cửa sổ bật lên.' },
  'wait.openSignin': { en: 'Click here to open the sign-in page', vi: 'Bấm vào đây để mở trang đăng nhập' },

  // Connections page
  'page.title': { en: 'Connections', vi: 'Kết nối' },
  'page.desc': {
    en: 'Connect each account once and every bot shares it. You set the permissions and the app enforces them in code.',
    vi: 'Kết nối mỗi tài khoản một lần để mọi bot dùng chung. Bạn đặt mức quyền và ứng dụng kiểm soát chặt bằng mã nguồn.',
  },
  'page.checkAll': { en: 'Check all', vi: 'Kiểm tra tất cả' },
  'page.checkedAllToast': { en: 'Checked all connections', vi: 'Đã kiểm tra tất cả kết nối' },
  'page.addConnection': { en: 'Add connection', vi: 'Thêm kết nối' },
  'summary.connectedOf': { en: '{connected} of {total} connected', vi: '{connected}/{total} đã kết nối' },
  'summary.needsYouOne': { en: '{n} needs you', vi: '{n} mục cần bạn xử lý' },
  'summary.needsYouMany': { en: '{n} need you', vi: '{n} mục cần bạn xử lý' },
  'summary.allRunning': { en: 'Everything is running', vi: 'Mọi thứ đang hoạt động bình thường' },
  'mcp.notLinked': {
    en: 'The aios MCP is not registered in GenBot yet, so bots cannot see these connections.',
    vi: 'MCP aios chưa được đăng ký trong GenBot nên các bot chưa thấy các kết nối này.',
  },
  'mcp.openSettings': { en: 'Open Settings', vi: 'Mở Cài đặt' },

  // Engine section
  'engine.title': { en: 'Engine', vi: 'Động cơ AI' },
  'engine.sub': { en: 'GenBot uses MCP. Vercel AI SDK agents can also use email connections.', vi: 'GenBot dùng MCP. Agent Vercel AI SDK cũng dùng được các kết nối email.' },
  'engine.checking': { en: 'Checking…', vi: 'Đang kiểm tra…' },
  'engine.okOne': {
    en: 'Runs your {n} bot, routines and browser jobs on this machine.',
    vi: 'Chạy {n} bot, lịch trình và tác vụ trình duyệt trên máy này.',
  },
  'engine.okMany': {
    en: 'Runs your {n} bots, routines and browser jobs on this machine.',
    vi: 'Chạy {n} bot, lịch trình và tác vụ trình duyệt trên máy này.',
  },
  'engine.unreachable': {
    en: 'Not reachable. Start GenBot on this machine.',
    vi: 'Không thể kết nối. Hãy mở GenBot trên máy này.',
  },
  'engine.connected': { en: 'Connected', vi: 'Đã kết nối' },
  'engine.off': { en: 'Off', vi: 'Đang tắt' },
  'action.manage': { en: 'Manage', vi: 'Quản lý' },
  'action.fix': { en: 'Fix', vi: 'Xử lý' },

  // Hub section
  'hub.title': { en: 'Hub', vi: 'Trung tâm công cụ' },
  'hub.sub': { en: 'Tools your bots can call, through MCP.', vi: 'Các công cụ đội bot có thể gọi thông qua MCP.' },
  'hub.emptyTitle': { en: 'Nothing connected yet', vi: 'Chưa có kết nối nào' },
  'hub.emptyDesc': {
    en: 'Pick a service below. A few steps and bots can use it right away.',
    vi: 'Chọn một dịch vụ bên dưới. Chỉ vài bước là bot dùng được ngay.',
  },

  // Channels section
  'channels.title': { en: 'Channels', vi: 'Kênh liên lạc' },
  'channels.sub': {
    en: 'Social and messaging accounts, via Composio and Zalo.',
    vi: 'Tài khoản mạng xã hội và nhắn tin, qua Composio và Zalo.',
  },
  'channels.emptyPrefix': {
    en: 'No channels yet. Add a Composio key in ',
    vi: 'Chưa có kênh nào. Thêm khoá Composio trong ',
  },
  'channels.emptyLink': { en: 'Settings', vi: 'Cài đặt' },
  'channels.emptySuffix': {
    en: ' to connect Facebook, Instagram or YouTube.',
    vi: ' để kết nối Facebook, Instagram hoặc YouTube.',
  },

  // Right sidebar
  'sidebar.needsYou': { en: 'Needs you', vi: 'Cần bạn xử lý' },
  'sidebar.keysTitle': { en: 'How your keys are kept', vi: 'Cách lưu giữ khoá API' },
  'sidebar.keysDesc': {
    en: 'Keys are sealed the moment you save them and stay on this machine. Only the last 4 characters ever show.',
    vi: 'Khoá được mã hoá ngay khi bạn lưu và chỉ nằm trên máy này. Giao diện chỉ hiển thị 4 ký tự cuối.',
  },
  'sidebar.freeTitle': { en: 'Free sources first', vi: 'Ưu tiên nguồn miễn phí' },
  'sidebar.freeDesc': {
    en: 'Bots try your own free scrapers first. Apify and Treg only run as a fallback, and show the price first.',
    vi: 'Bot luôn thử các công cụ thu thập miễn phí trước. Apify và Treg chỉ chạy dự phòng và báo giá trước khi gọi.',
  },

  // Connection card
  'toast.connected': { en: 'Connected', vi: 'Đã kết nối' },
  'card.signinToUse': {
    en: 'Bots can use it once you sign in.',
    vi: 'Bot sẽ dùng được ngay sau khi bạn đăng nhập.',
  },
  'card.toolsAvailable': {
    en: '{allowed} of {total} tools available to bots',
    vi: '{allowed}/{total} công cụ sẵn sàng cho bot',
  },
  'card.waitingSignin': { en: 'Waiting for sign-in…', vi: 'Đang chờ đăng nhập…' },
  'card.signInAgain': { en: 'Sign in again', vi: 'Đăng nhập lại' },
  'card.checkAgain': { en: 'Check again', vi: 'Kiểm tra lại' },
  'card.edit': { en: 'Edit', vi: 'Sửa' },
  'card.disconnect': { en: 'Disconnect', vi: 'Gỡ kết nối' },
  'card.editAria': { en: 'Edit {name}', vi: 'Sửa kết nối {name}' },
  'card.disconnectAria': { en: 'Disconnect {name}', vi: 'Gỡ kết nối {name}' },

  // Catalog
  'catalog.title': { en: 'Add a connection', vi: 'Thêm kết nối' },
  'catalog.sub': { en: 'Pick a service. Most take one tap.', vi: 'Chọn dịch vụ cần nối. Phần lớn chỉ cần một chạm.' },
  'catalog.searchPlaceholder': { en: 'Search services…', vi: 'Tìm kiếm dịch vụ…' },
  'catalog.beta': { en: 'beta', vi: 'beta' },
  'catalog.addAccount': { en: 'Add account', vi: 'Thêm tài khoản' },
  'catalog.connect': { en: 'Connect', vi: 'Kết nối' },
  'catalog.addByLink': { en: 'Add by link', vi: 'Thêm bằng liên kết' },
  'catalog.addByLinkSub': { en: 'Paste an MCP link or config', vi: 'Dán liên kết hoặc cấu hình MCP' },

  // Connect dialog
  'connect.openPage': { en: 'Open page', vi: 'Mở trang' },
  'connect.needs': { en: 'Needs: {req}', vi: 'Yêu cầu: {req}' },
  'connect.optional': { en: '{label} (optional)', vi: '{label} (tuỳ chọn)' },
  'connect.botPerm': { en: 'Bot permission', vi: 'Quyền của bot' },
  'connect.oauthHint': {
    en: 'The {name} sign-in page will open. Sign in and press Allow. No app or key to copy.',
    vi: 'Trang đăng nhập {name} sẽ mở ra. Hãy đăng nhập và bấm Cho phép. Không cần tạo ứng dụng hay sao chép khoá.',
  },
  'connect.checking': { en: 'Checking…', vi: 'Đang kiểm tra…' },
  'connect.connectWith': { en: 'Connect with {name}', vi: 'Kết nối với {name}' },
  'connect.connect': { en: 'Connect', vi: 'Kết nối' },

  // Connection sheet
  'sheet.connection': { en: 'Connection', vi: 'Kết nối' },
  'sheet.loading': { en: 'Loading…', vi: 'Đang tải…' },
  'sheet.tabOverview': { en: 'Overview', vi: 'Tổng quan' },
  'sheet.tabTools': { en: 'Tools', vi: 'Công cụ' },
  'sheet.tabLog': { en: 'Log', vi: 'Nhật ký' },
  'sheet.checkedAt': { en: 'Checked at {time}', vi: 'Kiểm tra lúc {time}' },
  'sheet.name': { en: 'Name', vi: 'Tên' },
  'sheet.saveNameAria': { en: 'Save name', vi: 'Lưu tên' },
  'sheet.renameAria': { en: 'Rename', vi: 'Đổi tên' },
  'sheet.botsCanUse': { en: 'Bots can use it', vi: 'Cho phép bot sử dụng' },
  'sheet.botsCanUseHint': {
    en: "When off, bots see none of this connection's tools.",
    vi: 'Khi tắt, đội bot sẽ không thấy bất kỳ công cụ nào từ kết nối này.',
  },
  'sheet.permChanged': { en: 'Permission changed', vi: 'Đã cập nhật quyền' },
  'sheet.savePerm': { en: 'Save permission', vi: 'Lưu quyền' },
  'sheet.setDefaultToast': { en: 'Set as default', vi: 'Đã đặt làm mặc định' },
  'sheet.defaultAccount': { en: 'Default account', vi: 'Tài khoản mặc định' },
  'sheet.makeDefault': { en: 'Make default', vi: 'Đặt làm mặc định' },
  'sheet.savedKeepPlaceholder': { en: 'Saved. Leave empty to keep it', vi: 'Đã lưu. Để trống nếu giữ nguyên' },
  'sheet.newKeySaved': { en: 'New key saved', vi: 'Đã lưu khoá mới' },
  'sheet.saveKey': { en: 'Save key', vi: 'Lưu khoá' },
  'sheet.cancel': { en: 'Cancel', vi: 'Huỷ' },
  'sheet.testConn': { en: 'Test connection', vi: 'Kiểm tra kết nối' },
  'sheet.changeKey': { en: 'Edit credentials', vi: 'Sửa khoá / thông tin' },
  'sheet.editConfig': { en: 'Edit settings', vi: 'Sửa cấu hình' },
  'sheet.saveConfig': { en: 'Save changes', vi: 'Lưu thay đổi' },
  'sheet.configSaved': { en: 'Connection updated', vi: 'Đã cập nhật kết nối' },
  'sheet.clearKey': { en: 'Remove saved key', vi: 'Xoá khoá đã lưu' },
  'sheet.deleteConn': { en: 'Disconnect', vi: 'Gỡ kết nối' },
  'sheet.deleteTitle': { en: 'Disconnect {name}?', vi: 'Gỡ kết nối {name}?' },
  'sheet.deleteDesc': {
    en: 'Bots lose all tools from {name} and its call log will be removed. You can reconnect it anytime.',
    vi: 'Đội bot sẽ mất toàn bộ công cụ của {name} và nhật ký gọi công cụ cũng bị xoá. Bạn có thể kết nối lại bất cứ lúc nào.',
  },
  'sheet.deletedToast': { en: 'Disconnected', vi: 'Đã gỡ kết nối' },
  'sheet.deleteBtn': { en: 'Disconnect', vi: 'Gỡ kết nối' },

  // Tools tab
  'tools.empty': {
    en: 'No tools yet. Press Test connection on the Overview tab.',
    vi: 'Chưa có công cụ nào. Hãy bấm Kiểm tra kết nối ở tab Tổng quan.',
  },
  'tools.searchPlaceholder': { en: 'Search tools…', vi: 'Tìm công cụ…' },
  'tools.blockedByYou': { en: 'Blocked by you', vi: 'Bạn đã chặn' },
  'tools.blockedByPerm': { en: 'Blocked by permission', vi: 'Bị chặn bởi mức quyền' },
  'tools.allowed': { en: 'Bots can use it', vi: 'Bot được dùng' },
  'tools.toggleAria': { en: 'Let bots use {name}', vi: 'Cho bot dùng {name}' },
  'tools.blockedByPermTitle': {
    en: 'Blocked by permission; change it on the Overview tab',
    vi: 'Bị chặn bởi mức quyền; hãy đổi ở tab Tổng quan',
  },

  // Calls log tab
  'calls.empty': { en: 'No calls yet.', vi: 'Chưa có lượt gọi nào.' },
  'calls.colWhen': { en: 'When', vi: 'Thời gian' },
  'calls.colTools': { en: 'Tools', vi: 'Công cụ' },
  'calls.colClass': { en: 'Class', vi: 'Nhóm' },
  'calls.colResult': { en: 'Result', vi: 'Kết quả' },
  'calls.colMs': { en: 'ms', vi: 'ms' },
  'calls.blocked': { en: 'Blocked', vi: 'Bị chặn' },
  'calls.success': { en: 'Success', vi: 'Thành công' },
  'calls.error': { en: 'Error', vi: 'Lỗi' },

  // Add by link dialog
  'link.title': { en: 'Paste MCP link', vi: 'Dán liên kết MCP' },
  'link.desc': {
    en: 'Paste a link or config and the app works out what it needs.',
    vi: 'Dán liên kết hoặc cấu hình, ứng dụng sẽ tự nhận diện thông tin cần thiết.',
  },
  'link.pasteLabel': { en: 'Paste an MCP link or config', vi: 'Dán liên kết hoặc cấu hình MCP' },
  'link.notRecognised': {
    en: 'Not recognised. Paste a link starting with https:// or an mcpServers JSON block.',
    vi: 'Chưa nhận diện được. Hãy dán liên kết bắt đầu bằng https:// hoặc khối JSON mcpServers.',
  },
  'link.stdioRuns': { en: 'Command that runs on this machine:', vi: 'Lệnh sẽ chạy trên máy này:' },
  'link.stdioTrust': { en: 'Only add commands you trust.', vi: 'Chỉ thêm các lệnh bạn tin tưởng.' },
  'link.probing': { en: 'Probing the server…', vi: 'Đang dò máy chủ…' },
  'link.apiKey': { en: 'API key', vi: 'Khoá API' },
  'link.bearerHint': {
    en: 'Sent as Authorization: Bearer <key>',
    vi: 'Gửi dưới dạng Authorization: Bearer <key>',
  },
  'link.advanced': { en: 'Advanced', vi: 'Nâng cao' },
  'link.connType': { en: 'Connection type', vi: 'Loại kết nối' },
  'link.typeHttp': { en: 'Link (http)', vi: 'Liên kết (http)' },
  'link.typeStdio': { en: 'Command on this machine (stdio)', vi: 'Lệnh chạy trên máy (stdio)' },
  'link.command': { en: 'Command', vi: 'Lệnh' },
  'link.args': { en: 'Arguments (space separated)', vi: 'Tham số (cách nhau bằng dấu cách)' },
  'link.envVars': { en: 'Environment variables', vi: 'Biến môi trường' },
  'link.varName': { en: 'VARIABLE_NAME', vi: 'TEN_BIEN' },
  'link.url': { en: 'Link', vi: 'Liên kết' },
  'link.header': { en: 'Header', vi: 'Header' },
  'link.headerName': { en: 'Header name', vi: 'Tên header' },
  'link.value': { en: 'Value', vi: 'Giá trị' },
  'link.removeRow': { en: 'Remove row', vi: 'Xoá dòng' },
  'link.addRow': { en: 'Add row', vi: 'Thêm dòng' },
  'link.verdictOpen': {
    en: 'Open server. Press Connect and you are done.',
    vi: 'Máy chủ mở sẵn. Bấm Kết nối là xong.',
  },
  'link.verdictOauth': {
    en: 'Sign-in needed: press Connect and the sign-in page opens.',
    vi: 'Cần đăng nhập: bấm Kết nối để mở trang đăng nhập.',
  },
  'link.verdictKey': { en: 'This server needs an API key.', vi: 'Máy chủ này yêu cầu khoá API.' },
  'link.verdictUnknown': {
    en: 'Could not probe it, you can still try to connect.',
    vi: 'Không dò được máy chủ, bạn vẫn có thể thử kết nối.',
  },
  'link.verdictUnknownErr': {
    en: 'Could not probe it, you can still try to connect. ({error})',
    vi: 'Không dò được máy chủ, bạn vẫn có thể thử kết nối. ({error})',
  },
})
