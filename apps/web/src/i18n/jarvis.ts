import { createI18n } from '@/lib/i18n'

export const jarvisI18n = createI18n({
  // Orb states
  'orb.offline': { en: 'Offline', vi: 'Ngoại tuyến' },
  'orb.idle': { en: 'Ready', vi: 'Sẵn sàng' },
  'orb.listening': { en: 'Listening', vi: 'Đang nghe' },
  'orb.thinking': { en: 'Working', vi: 'Đang xử lý' },
  'orb.speaking': { en: 'Speaking', vi: 'Đang nói' },
  'orb.aria': { en: 'Jarvis: {state}', vi: 'Jarvis: {state}' },

  // Context toast
  'toast.openedPage': { en: 'Jarvis opened {label}', vi: 'Jarvis đã mở {label}' },

  // Mic level errors
  'mic.unsupported': {
    en: 'This browser does not support the microphone.',
    vi: 'Trình duyệt này không hỗ trợ micro.',
  },
  'mic.blocked': {
    en: 'Microphone is blocked. Allow microphone access for this page in your browser.',
    vi: 'Micro đang bị chặn. Hãy cấp quyền truy cập micro cho trang này trong trình duyệt.',
  },
  'mic.notFound': {
    en: 'No microphone found on this device.',
    vi: 'Không tìm thấy micro trên thiết bị này.',
  },
  'mic.failed': {
    en: 'Could not open the microphone.',
    vi: 'Không thể mở micro.',
  },

  // Live call hook errors
  'live.err.autoplay': {
    en: 'Click anywhere in the panel to hear Jarvis.',
    vi: 'Bấm vào bất kỳ đâu trong bảng để nghe giọng Jarvis.',
  },
  'live.err.dropped': {
    en: 'The call dropped.',
    vi: 'Cuộc gọi bị ngắt kết nối.',
  },
  'live.err.prepare': {
    en: 'The browser could not prepare the call.',
    vi: 'Trình duyệt không thể chuẩn bị cuộc gọi.',
  },
  'live.err.micBlocked': {
    en: 'The microphone is blocked. Allow it for this site, then try again.',
    vi: 'Micro đang bị chặn. Hãy cấp quyền cho trang này rồi thử lại.',
  },
  'live.err.micNotFound': {
    en: 'No microphone found.',
    vi: 'Không tìm thấy micro.',
  },
  'live.err.startFailed': {
    en: 'Could not start the call.',
    vi: 'Không thể bắt đầu cuộc gọi.',
  },

  // Jarvis dock / panel
  'panel.emptyNoBot': {
    en: 'No {who} yet. Go to Jarvis › Settings.',
    vi: 'Chưa có {who}. Hãy vào Jarvis › Cài đặt.',
  },
  'panel.whoCeo': { en: 'CEO bot', vi: 'bot CEO' },
  'panel.whoJarvis': { en: 'Jarvis bot', vi: 'bot Jarvis' },
  'panel.ceoBotName': { en: 'CEO bot', vi: 'Bot CEO' },
  'panel.genbotNotRunning': { en: 'GenBot is not running…', vi: 'GenBot chưa chạy…' },
  'panel.loading': { en: 'Loading…', vi: 'Đang tải…' },
  'panel.resizeAria': { en: 'Drag to resize the Jarvis panel', vi: 'Kéo để đổi bề rộng bảng Jarvis' },
  'panel.resizeTitle': {
    en: 'Drag to resize · double-click to reset',
    vi: 'Kéo để đổi bề rộng · nhấp đúp để đặt lại',
  },
  'panel.chatWith': { en: 'Chat with {name}', vi: 'Chat với {name}' },
  'panel.onCallState': { en: 'On call · {state}', vi: 'Đang gọi · {state}' },
  'panel.openNewTab': { en: 'Open in new tab', vi: 'Mở trong tab mới' },
  'panel.collapse': { en: 'Collapse', vi: 'Thu gọn' },
  'panel.expand': { en: 'Expand', vi: 'Mở rộng' },
  'panel.hideOnCall': { en: 'Hide (call keeps running)', vi: 'Ẩn bảng (cuộc gọi vẫn tiếp tục)' },
  'panel.close': { en: 'Close', vi: 'Đóng' },
  'panel.tabChat': { en: 'Chat', vi: 'Chat' },
  'panel.tabCall': { en: 'Call', vi: 'Gọi điện' },
  'panel.chatIframeTitle': { en: 'Chat with CEO', vi: 'Chat với CEO' },
  'panel.launcherTitle': { en: 'Open Jarvis: chat or call', vi: 'Mở Jarvis: chat hoặc gọi điện' },
  'panel.launcherHover': { en: 'Chat or call Jarvis', vi: 'Chat hoặc gọi Jarvis' },

  // Call screen
  'call.status.connecting': { en: 'Connecting…', vi: 'Đang kết nối…' },
  'call.status.live': { en: 'Live · {time}', vi: 'Đang gọi · {time}' },
  'call.status.genbotCall': { en: 'On a call in GenBot', vi: 'Đang gọi trong GenBot' },
  'call.status.offline': { en: 'GenBot offline', vi: 'GenBot ngoại tuyến' },
  'call.status.ready': { en: 'Ready', vi: 'Sẵn sàng' },
  'call.wrongBotPrefix': { en: 'On a GenBot call with ', vi: 'Đang gọi trên GenBot với ' },
  'call.wrongBotSuffix': {
    en: ', not Jarvis. Hang up there and call from here.',
    vi: ', không phải Jarvis. Hãy cúp máy bên đó rồi gọi từ đây.',
  },
  'call.anotherBot': { en: 'another bot', vi: 'một bot khác' },
  'call.openingLine': { en: 'Opening a line to Jarvis…', vi: 'Đang kết nối tới Jarvis…' },
  'call.speakerYou': { en: 'YOU', vi: 'BẠN' },
  'call.listeningHint': { en: 'Go ahead, Jarvis is listening.', vi: 'Cứ nói đi, Jarvis đang nghe.' },
  'call.fallbackBtn': {
    en: 'Call from the GenBot chat instead',
    vi: 'Gọi từ khung chat GenBot thay thế',
  },
  'call.genbotNotRunning': {
    en: 'GenBot is not running. Open the GenBot app.',
    vi: 'GenBot chưa chạy. Hãy mở ứng dụng GenBot.',
  },
  'call.needsVoiceKey': {
    en: 'Jarvis needs a voice key first.',
    vi: 'Jarvis cần khoá giọng nói trước.',
  },
  'call.openSettings': { en: 'Open Jarvis settings', vi: 'Mở cài đặt Jarvis' },
  'call.readyHint': {
    en: 'Tap call and just talk. Jarvis reads your numbers, opens pages and hands work to your bots.',
    vi: 'Bấm gọi và cứ nói tự nhiên. Jarvis đọc số liệu, mở trang và giao việc cho đội bot của bạn.',
  },
  'call.mute': { en: 'Mute', vi: 'Tắt mic' },
  'call.unmute': { en: 'Unmute', vi: 'Bật mic' },
  'call.endCallAria': { en: 'End call', vi: 'Kết thúc cuộc gọi' },
  'call.cancel': { en: 'Cancel', vi: 'Huỷ' },
  'call.end': { en: 'End', vi: 'Kết thúc' },
  'call.chat': { en: 'Chat', vi: 'Chat' },
  'call.callJarvis': { en: 'Call Jarvis', vi: 'Gọi Jarvis' },
  'call.genbotChat': { en: 'GenBot chat', vi: 'Chat GenBot' },
  'call.iframeTitle': { en: 'Jarvis in GenBot', vi: 'Jarvis trong GenBot' },

  // Jarvis page
  'time.justNow': { en: 'just now', vi: 'vừa xong' },
  'time.secAgo': { en: '{n}s ago', vi: '{n} giây trước' },
  'time.minAgo': { en: '{n}m ago', vi: '{n} phút trước' },
  'time.hourAgo': { en: '{n}h ago', vi: '{n} giờ trước' },
  'event.opened': { en: 'Opened {label}', vi: 'Đã mở {label}' },
  'event.callStarted': { en: 'Call started', vi: 'Bắt đầu cuộc gọi' },
  'event.callEnded': { en: 'Call ended', vi: 'Kết thúc cuộc gọi' },
  'page.addVoiceKeyFirst': { en: 'Add a voice key first', vi: 'Hãy thêm khoá giọng nói trước' },
  'page.couldNotCall': { en: 'Could not call Jarvis', vi: 'Không thể gọi Jarvis' },
  'page.callJarvis': { en: 'Call Jarvis', vi: 'Gọi Jarvis' },
  'page.settings': { en: 'Settings', vi: 'Cài đặt' },
  'page.voiceReactive': { en: 'Voice reactive', vi: 'Phản ứng theo giọng nói' },
  'page.summary': { en: 'Summary', vi: 'Tóm tắt' },
  'page.conversation': { en: 'Conversation', vi: 'Hội thoại' },
  'page.conversationOnCall': { en: 'Conversation · on call', vi: 'Hội thoại · đang gọi' },
  'page.you': { en: 'You', vi: 'Bạn' },
  'page.activity': { en: 'Activity', vi: 'Hoạt động' },
  'page.noActivity': { en: 'No activity yet.', vi: 'Chưa có hoạt động nào.' },

  // Settings sheet
  'settings.errGeneric': { en: 'Something went wrong', vi: 'Đã xảy ra lỗi' },
  'settings.provider.geminiNote': {
    en: 'Uses a Google AI Studio key, good Vietnamese voice, cheap',
    vi: 'Dùng khoá Google AI Studio, giọng tiếng Việt tự nhiên, chi phí thấp',
  },
  'settings.provider.openaiNote': {
    en: 'Uses an OpenAI key with GPT-Live access, about $0.05/min',
    vi: 'Dùng khoá OpenAI có quyền GPT-Live, khoảng 0,05 USD/phút',
  },
  'settings.keySaved': { en: 'Key saved', vi: 'Đã lưu khoá' },
  'settings.keyRemoved': { en: 'Key removed', vi: 'Đã xoá khoá' },
  'settings.keyLabel': { en: '{provider} key', vi: 'Khoá {provider}' },
  'settings.getKey': { en: 'Get a key', vi: 'Lấy khoá' },
  'settings.keySavedPlaceholder': { en: 'Saved · …{last4}', vi: 'Đã lưu · …{last4}' },
  'settings.pasteKeyPlaceholder': { en: 'Paste key here', vi: 'Dán khoá tại đây' },
  'settings.save': { en: 'Save', vi: 'Lưu' },
  'settings.removeKey': { en: 'Remove key', vi: 'Xoá khoá' },
  'settings.ceoUpdated': { en: 'Chat tab bot updated', vi: 'Đã cập nhật bot cho tab Chat' },
  'settings.chatTabTalksTo': { en: 'Chat tab talks to', vi: 'Tab Chat trò chuyện với' },
  'settings.loadingBots': { en: 'Loading bots…', vi: 'Đang tải danh sách bot…' },
  'settings.chooseBot': { en: 'Choose a bot', vi: 'Chọn một bot' },
  'settings.ceoHint': {
    en: 'Defaults to the CEO bot, the main bot that coordinates the team.',
    vi: 'Mặc định là bot CEO, bot chính điều phối cả đội.',
  },
  'settings.ceoScreenMissing': {
    en: "This bot hasn't been told to read the AIOS screen you're on, so it may guess when you say \"this one\".",
    vi: 'Bot này chưa được dặn đọc màn hình AIOS anh đang mở, nên khi anh hỏi "cái này" nó có thể đoán mò.',
  },
  'settings.ceoScreenApply': { en: 'Add instruction', vi: 'Thêm lời dặn' },
  'settings.botReady': { en: 'Jarvis bot is ready', vi: 'Bot Jarvis đã sẵn sàng' },
  'settings.title': { en: 'Jarvis settings', vi: 'Cài đặt Jarvis' },
  'settings.desc': { en: 'Voice runs on GenBot Live call.', vi: 'Giọng nói chạy qua cuộc gọi Live của GenBot.' },
  'settings.running': { en: 'Running', vi: 'Đang chạy' },
  'settings.notRunning': { en: 'Not running', vi: 'Chưa chạy' },
  'settings.botJarvis': { en: 'Jarvis bot', vi: 'Bot Jarvis' },
  'settings.botNotCreated': { en: 'Not created', vi: 'Chưa tạo' },
  'settings.botCreated': { en: 'Created', vi: 'Đã tạo' },
  'settings.botSoulUpdate': { en: 'SOUL needs update', vi: 'Cần cập nhật SOUL' },
  'settings.updateSoul': { en: 'Update SOUL', vi: 'Cập nhật SOUL' },
  'settings.createJarvisBot': { en: 'Create Jarvis bot', vi: 'Tạo bot Jarvis' },
  'settings.voiceProvider': { en: 'Voice provider', vi: 'Nhà cung cấp giọng nói' },
  'settings.otherProviderWarn': {
    en: 'GenBot is using another provider. Pick one above to switch.',
    vi: 'GenBot đang dùng nhà cung cấp khác. Chọn một mục ở trên để chuyển.',
  },
  'settings.voice': { en: 'Voice', vi: 'Giọng đọc' },
  'settings.chooseVoice': { en: 'Choose a voice', vi: 'Chọn giọng đọc' },
  'settings.keyStorageNote': {
    en: 'The key goes straight to GenBot; AIOS does not store it.',
    vi: 'Khoá được gửi thẳng sang GenBot; AIOS không lưu lại.',
  },
})
