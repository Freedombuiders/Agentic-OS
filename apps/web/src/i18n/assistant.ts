import { createI18n } from '@/lib/i18n'

// [BW] AI Chat bên phải (tab Chat của thanh Jarvis).
export const assistantI18n = createI18n({
  'title': { en: 'AI chat', vi: 'AI Chat' },
  'newChat': { en: 'New chat', vi: 'Cuộc chat mới' },
  'history': { en: 'Recent chats', vi: 'Cuộc chat gần đây' },
  'historyEmpty': { en: 'No chats yet', vi: 'Chưa có cuộc chat nào' },
  'botLabel': { en: 'Talking to', vi: 'Đang nói với' },
  'botPick': { en: 'Choose a bot for the new chat', vi: 'Chọn bot cho cuộc chat mới' },
  'defaultBadge': { en: 'default', vi: 'mặc định' },
  'placeholder': { en: 'Ask anything, or tell the team what to do…', vi: 'Hỏi bất cứ điều gì, hoặc giao việc cho đội bot…' },
  'send': { en: 'Send', vi: 'Gửi' },
  'hintKeys': { en: 'Enter to send · Shift+Enter for a new line · Ctrl+I to open/close', vi: 'Enter để gửi · Shift+Enter xuống dòng · Ctrl+I mở/đóng' },
  'empty.hello': { en: 'Hi {name}, what can I do?', vi: 'Chào {name}, em giúp gì được?' },
  'empty.helloAnon': { en: 'What can I do for you?', vi: 'Em giúp gì được ạ?' },
  'empty.sub': {
    en: '{bot} answers, does the work with MyAgenticOS tools, hands tasks to the right bot and takes you to the right page.',
    vi: '{bot} trả lời, tự làm việc bằng công cụ MyAgenticOS, giao việc cho đúng bot và đưa bạn tới đúng trang.',
  },
  'empty.pick': { en: 'Click a suggestion to send', vi: 'Bấm một gợi ý để gửi' },
  'suggest.today': { en: 'What needs my attention today?', vi: 'Hôm nay có gì cần tôi xử lý?' },
  'suggest.revenue': { en: 'Summarise sales for the last 7 days', vi: 'Tóm tắt doanh thu 7 ngày qua' },
  'suggest.content': { en: 'Ask the content bot to draft 3 Facebook posts for our best seller', vi: 'Giao bot nội dung viết 3 bài Facebook cho sản phẩm bán chạy nhất' },
  'suggest.open': { en: 'Open the customers page (CRM)', vi: 'Mở trang Khách hàng (CRM)' },
  'working': { en: '{bot} is working…', vi: '{bot} đang làm…' },
  'workingLong': { en: 'Still working. Long tasks keep running; you can close this panel and come back.', vi: 'Vẫn đang làm. Việc dài vẫn chạy tiếp, bạn có thể đóng khung này rồi quay lại.' },
  'opened': { en: 'Opened {label}', vi: 'Đã mở {label}' },
  'openPage': { en: 'Open {label}', vi: 'Mở {label}' },
  'localOpened': { en: 'Opened **{label}** for you.', vi: 'Đã mở **{label}** cho bạn.' },
  'error.send': { en: 'Could not send: {error}', vi: 'Không gửi được: {error}' },
  'error.read': { en: 'Could not read the chat: {error}', vi: 'Không đọc được cuộc chat: {error}' },
  'noBot': {
    en: 'No bot can chat yet. An admin needs to link at least one GenBot bot (Bot API key).',
    vi: 'Chưa có bot nào chat được. Quản trị cần liên kết ít nhất một bot GenBot (khoá Bot API).',
  },
  'delete': { en: 'Delete this chat', vi: 'Xoá cuộc chat này' },
})
