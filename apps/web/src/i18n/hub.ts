import { createI18n, type Locale } from '@/lib/i18n'
import type { OsCategory } from '@/features/hub/os-template'

export const hubI18n = createI18n({
  // Hub page
  'hub.welcome': { en: 'Good day, Bluewind', vi: 'Chào ngày mới, Bluewind' }, // [BW]
  'hub.structureTitle': { en: 'How Bluewind Agentic OS is built', vi: 'Cấu trúc Bluewind Agentic OS' }, // [BW]
  'hub.tab.yourOs': { en: 'Your OS', vi: 'OS của bạn' },
  'hub.tab.templates': { en: 'Templates {count}', vi: 'Mẫu OS {count}' },
  'hub.allTemplates': { en: 'All templates', vi: 'Tất cả mẫu' },
  'hub.draftsOne': { en: '{n} draft waits for you', vi: '{n} bản nháp chờ bạn duyệt' },
  'hub.draftsMany': { en: '{n} drafts wait for you', vi: '{n} bản nháp chờ bạn duyệt' },
  'hub.nothingWaits': { en: 'Nothing waits for you', vi: 'Không có gì chờ bạn duyệt' },
  'hub.botCity': { en: 'Bot City', vi: 'Thành phố Bot' },
  'hub.openLibrary': { en: 'Open the library', vi: 'Mở thư viện' },
  'hub.tile.review': { en: 'Review →', vi: 'Xem duyệt →' },
  'hub.tile.waitingOnYou': { en: 'Waiting on you', vi: 'Chờ bạn duyệt' },
  'hub.tile.failed': { en: 'Failed', vi: 'Thất bại' },
  'hub.tile.running': { en: 'Running', vi: 'Đang chạy' },
  'hub.tile.doneToday': { en: 'Done today', vi: 'Xong hôm nay' },

  // Templates gallery & selector
  'tpl.region.all': { en: 'All', vi: 'Tất cả' },
  'tpl.region.vn': { en: 'Vietnam', vi: 'Việt Nam' },
  'tpl.region.global': { en: 'Global', vi: 'Quốc tế' },
  'tpl.liveYours': { en: 'Live · yours', vi: 'Đang chạy · của bạn' },
  'tpl.aiAgents': { en: 'AI agents', vi: 'AI agent' },
  'tpl.deptsCount': { en: '{n} departments', vi: '{n} phòng ban' },
  'tpl.open': { en: 'Open →', vi: 'Mở →' },
  'tpl.galleryDesc': {
    en: 'One AI org chart per industry. Founder Agentic OS runs on your real GenBot bots; the others are blueprints with sample data to show other businesses.',
    vi: 'Mỗi ngành một sơ đồ tổ chức AI. Founder Agentic OS chạy trực tiếp trên đội bot GenBot thật của bạn; các mẫu còn lại là bản thiết kế minh hoạ với dữ liệu mẫu cho nhiều mô hình doanh nghiệp khác.',
  },
  'tpl.searchPlaceholder': { en: 'Search an industry or team', vi: 'Tìm theo ngành hoặc phòng ban' },
  'tpl.noMatch': { en: 'No template matches “{q}”.', vi: 'Không có mẫu nào khớp với “{q}”.' },
  'tpl.yoursSuffix': { en: '{name} (yours)', vi: '{name} (của bạn)' },

  // Categories
  'cat.Retail & E-commerce': { en: 'Retail & E-commerce', vi: 'Bán lẻ & TMĐT' },
  'cat.Services': { en: 'Services', vi: 'Dịch vụ' },
  'cat.Health & Beauty': { en: 'Health & Beauty', vi: 'Sức khoẻ & Làm đẹp' },
  'cat.Education': { en: 'Education', vi: 'Giáo dục' },
  'cat.Real estate & Construction': { en: 'Real estate & Construction', vi: 'BĐS & Xây dựng' },
  'cat.Hospitality & Food': { en: 'Hospitality & Food', vi: 'Ẩm thực & Lưu trú' },
  'cat.Professional': { en: 'Professional', vi: 'Chuyên môn' },
  'cat.Media & Creators': { en: 'Media & Creators', vi: 'Truyền thông & Sáng tạo' },
  'cat.Finance': { en: 'Finance', vi: 'Tài chính' },

  // Architecture card
  'arch.liveDesc': {
    en: 'Your AI departments, the GenBot agents in them, and how work flows. Live bots + sample data.',
    vi: 'Các phòng ban AI, các bot GenBot bên trong và luồng vận hành của bạn. Bot thật + dữ liệu mẫu.',
  },
  'arch.badgeLive': { en: 'Live bots + sample data', vi: 'Bot thật + dữ liệu mẫu' },
  'arch.badgeTemplate': { en: 'Template · sample data', vi: 'Mẫu · dữ liệu minh hoạ' },
  'arch.zoomOut': { en: 'Zoom out', vi: 'Thu nhỏ' },
  'arch.zoomIn': { en: 'Zoom in', vi: 'Phóng to' },
  'arch.fit': { en: 'Fit', vi: 'Vừa khung' },
  'arch.playMotion': { en: 'Play motion', vi: 'Chạy hiệu ứng' },
  'arch.pauseMotion': { en: 'Pause motion', vi: 'Tạm dừng hiệu ứng' },
  'arch.exitFull': { en: 'Exit full screen', vi: 'Thoát toàn màn hình' },
  'arch.fullScreen': { en: 'Full screen', vi: 'Toàn màn hình' },
  'arch.hint': {
    en: 'Drag or scroll to move · Pinch or ⌘ + scroll to zoom · Double-click to zoom in · Click a live bot to chat',
    vi: 'Kéo hoặc cuộn để di chuyển · Chụm hoặc ⌘ + cuộn để phóng to · Nhấp đúp để phóng to · Nhấn bot thật để trò chuyện',
  },
  'arch.brainLabel': { en: 'Brain · Obsidian vault', vi: 'Brain · Kho Obsidian' },
  'arch.brainVaultFallback': { en: 'Brain vault', vi: 'Kho Brain' },
  'arch.notesCount': { en: '{count} notes', vi: '{count} ghi chú' },
  'arch.notesFallback': { en: 'notes', vi: 'ghi chú' },
  'arch.errors': { en: 'Errors', vi: 'Cảnh báo' },
  'arch.serverBots': { en: '{title} · {count} bots', vi: '{title} · {count} bot' },
  'arch.systemOfRecord': { en: 'System of record', vi: 'Hệ thống lưu trữ chính' },
  'arch.ownerInput': { en: 'Owner input (you)', vi: 'Đầu vào từ bạn' },
  'arch.knowledgeLayer': { en: 'Knowledge layer · SQL + Brain', vi: 'Tầng tri thức · SQL + Brain' },
  'arch.agentsCount': { en: '{n} agents', vi: '{n} nhân sự' },
  'arch.moreLiveBots': { en: '+{n} more live bots', vi: '+{n} bot thật khác' },
  'arch.moreAgents': { en: '+{n} more agents', vi: '+{n} người khác' },
  'arch.chatWith': { en: 'Chat with {name}', vi: 'Trò chuyện với {name}' },
  'arch.statusLive': { en: 'Live', vi: 'Chạy' },
  'arch.statusIdle': { en: 'Idle', vi: 'Chờ' },
  'arch.statusNotLinked': { en: 'Not linked', vi: 'Chưa liên kết' },
  'arch.sample': { en: 'Sample', vi: 'Mẫu' },
  'arch.windSim': { en: 'Simulated', vi: 'Mô phỏng' }, // [BW] nhân sự AI mô phỏng (màn Đội nhân sự AI)
  'arch.observability': { en: 'Data & observability', vi: 'Dữ liệu & giám sát' },
  'arch.handoff': { en: 'Human handoff', vi: 'Chuyển giao con người' },
  'arch.interrupts': { en: 'What interrupts the loop', vi: 'Tình huống cần bạn xử lý' },
  'arch.term.botsOnline': { en: 'bots online', vi: 'bot đang chạy' },
  'arch.term.botRuns7d': { en: 'bot runs (7d)', vi: 'lượt chạy bot (7 ngày)' },
  'arch.term.zaloNeedReply': { en: 'zalo need reply', vi: 'zalo cần trả lời' },
  'arch.term.socialViews7d': { en: 'social views (7d)', vi: 'lượt xem MXH (7 ngày)' },
  'arch.term.brainNotes': { en: 'brain notes', vi: 'ghi chú Brain' },
  'arch.term.needsReview': { en: 'needs your review', vi: 'cần bạn xử lý' },
  'arch.term.receivablesDue': { en: 'receivables due', vi: 'công nợ đến hạn' },
  'arch.term.receivablesOverdue': { en: 'receivables overdue', vi: 'công nợ quá hạn' },

  // Agent hover card
  'hover.live': { en: 'Live', vi: 'Đang chạy' },
  'hover.idle': { en: 'Idle', vi: 'Chờ' },
  'hover.sample': { en: 'Sample', vi: 'Mẫu' },
  'hover.genbotAgent': { en: 'GenBot agent', vi: 'Bot GenBot' },
  'hover.sampleNotBuilt': { en: 'Sample agent, not built yet', vi: 'Agent mẫu, chưa khởi tạo' },
  'hover.templateSample': { en: 'Template agent · sample data', vi: 'Agent mẫu · dữ liệu minh hoạ' },
  'hover.whatItDoes': { en: 'What it does', vi: 'Nhiệm vụ' },
  'hover.noDesc': { en: 'No description yet.', vi: 'Chưa có mô tả.' },
  'hover.skills': { en: 'Skills', vi: 'Kỹ năng' },
  'hover.skillsOn': { en: '· {n} on', vi: '· {n} đang bật' },
  'hover.noSkillsLive': {
    en: 'No skills yet. Ask GenBot to build this agent to give it skills.',
    vi: 'Chưa có kỹ năng. Hãy yêu cầu GenBot tạo agent này để gắn kỹ năng.',
  },
  'hover.noSkillsTemplate': {
    en: 'No skills yet. Skills are set when you build this agent.',
    vi: 'Chưa có kỹ năng. Kỹ năng sẽ được thiết lập khi bạn khởi tạo agent này.',
  },
  'hover.skillsError': {
    en: 'Could not reach GenBot to read the skills.',
    vi: 'Không thể kết nối tới GenBot để đọc kỹ năng.',
  },
  'hover.noSkillsOn': { en: 'No skills turned on.', vi: 'Chưa bật kỹ năng nào.' },
  'hover.moreSkills': { en: '+{n} more', vi: '+{n} kỹ năng khác' },
  'hover.connections': { en: 'Connections', vi: 'Kết nối' },
  'hover.model': { en: 'Model · {model}', vi: 'Mô hình · {model}' },
  'hover.loading': { en: 'Loading…', vi: 'Đang tải…' },
  'hover.noOutsideApp': { en: 'No outside app.', vi: 'Không kết nối ứng dụng ngoài.' },
  'hover.clickToChat': { en: 'Click to chat with {name}', vi: 'Nhấn để trò chuyện với {name}' },
})

export function categoryLabel(category: OsCategory, locale: Locale): string {
  return hubI18n.t(`cat.${category}`, undefined, locale)
}
