import { createI18n } from '@/lib/i18n'

export const brainI18n = createI18n({
  // Common
  'common.somethingWrong': { en: 'Something went wrong', vi: 'Đã có lỗi xảy ra' },
  'common.serverNotReady': { en: 'Server not ready', vi: 'Máy chủ chưa sẵn sàng' },
  'common.cancel': { en: 'Cancel', vi: 'Huỷ' },
  'common.save': { en: 'Save', vi: 'Lưu' },
  'common.saving': { en: 'Saving…', vi: 'Đang lưu…' },
  'common.edit': { en: 'Edit', vi: 'Sửa' },
  'common.noteOne': { en: '{count} note', vi: '{count} ghi chú' },
  'common.noteMany': { en: '{count} notes', vi: '{count} ghi chú' },
  'common.folderMissingTitle': { en: 'Folder not found on this machine', vi: 'Không tìm thấy thư mục trên máy này' },

  // Brain page & header
  'page.title': { en: 'Brain', vi: 'Brain' },
  'page.titleTooltip': {
    en: 'Everything your bots know, kept as Obsidian-style Markdown notes.',
    vi: 'Mọi kiến thức đội ngũ bot của bạn biết, lưu dưới dạng ghi chú Markdown kiểu Obsidian.',
  },
  'page.tab.notes': { en: 'Vault', vi: 'Kho ghi chú' },
  'page.tab.business': { en: 'Business model', vi: 'Mô hình kinh doanh' },
  'page.tab.graph': { en: 'Graph', vi: 'Đồ thị' },
  'page.tab.folders': { en: 'Folders', vi: 'Thư mục' },
  'page.tab.memory': { en: 'Memory', vi: 'Bộ nhớ' },
  'page.loadError': { en: 'Could not load the Brain. {msg}', vi: 'Không thể tải Brain. {msg}' },
  'page.noFolders': {
    en: 'No knowledge folders yet. Open the Folders tab to add a notes folder or an Obsidian vault.',
    vi: 'Chưa có thư mục kiến thức nào. Mở tab Thư mục để thêm thư mục ghi chú hoặc Obsidian vault.',
  },

  // Status card
  'status.reindexed': {
    en: 'Re-indexed: {indexed} notes, {removed} removed',
    vi: 'Đã lập chỉ mục lại: {indexed} ghi chú, đã gỡ {removed}',
  },
  'status.gitRepo': { en: 'Git repository', vi: 'Kho Git' },
  'status.notGitRepo': { en: 'Not a Git repository', vi: 'Không phải kho Git' },
  'status.folderMissingSuffix': {
    en: ' · folder not found on this machine',
    vi: ' · không tìm thấy thư mục trên máy này',
  },
  'status.notFound': { en: 'not found', vi: 'không tìm thấy' },
  'status.sync': { en: 'Sync', vi: 'Đồng bộ' },
  'status.syncAria': { en: 'Sync now', vi: 'Đồng bộ ngay' },

  // Nút chọn / thêm / sửa / gỡ brain trên thanh đầu trang
  'switcher.aria': { en: 'Switch or manage brains', vi: 'Đổi hoặc quản lý brain' },
  'switcher.label': { en: 'Brains', vi: 'Các brain' },
  'switcher.none': { en: 'No brain yet', vi: 'Chưa có brain' },
  'switcher.add': { en: 'Add brain', vi: 'Thêm brain' },
  'switcher.edit': { en: 'Edit "{name}"', vi: 'Sửa "{name}"' },
  'switcher.remove': { en: 'Remove "{name}"', vi: 'Gỡ "{name}"' },

  // Folder select & Dir picker
  'folderSelect.aria': { en: 'Select knowledge folder', vi: 'Chọn thư mục kiến thức' },
  'folderSelect.placeholder': { en: 'Select folder', vi: 'Chọn thư mục' },
  'dirPicker.upAria': { en: 'Up to parent folder', vi: 'Lên thư mục cha' },
  'dirPicker.empty': { en: 'No subfolders.', vi: 'Không có thư mục con.' },
  'dirPicker.choose': { en: 'Choose this folder', vi: 'Chọn thư mục này' },

  // Notes tab
  'notes.newNoteAria': { en: 'New note', vi: 'Ghi chú mới' },
  'notes.searchPlaceholder': { en: 'Search notes…', vi: 'Tìm ghi chú…' },
  'notes.searchAria': { en: 'Search notes', vi: 'Tìm ghi chú' },
  'notes.noMatches': { en: 'No matching notes.', vi: 'Không tìm thấy ghi chú phù hợp.' },
  'notes.emptyFolder': {
    en: 'This folder has no notes yet. Press + to create the first one.',
    vi: 'Thư mục này chưa có ghi chú nào. Bấm + để tạo ghi chú đầu tiên.',
  },
  'notes.missingPathPrefix': { en: 'Path', vi: 'Đường dẫn' },
  'notes.missingPathSuffix': {
    en: 'does not exist. Check the drive or fix the path in the Folders tab.',
    vi: 'không tồn tại. Hãy kiểm tra ổ đĩa hoặc sửa lại đường dẫn ở tab Thư mục.',
  },
  'notes.info': { en: 'Note info', vi: 'Thông tin ghi chú' },
  'notes.pickPrompt': {
    en: 'Pick a note from the list on the left to view or edit it.',
    vi: 'Chọn một ghi chú từ danh sách bên trái để xem hoặc chỉnh sửa.',
  },

  // New note dialog
  'newNote.title': { en: 'New note', vi: 'Ghi chú mới' },
  'newNote.desc': {
    en: 'Path is relative to the folder root. You can include subfolders, e.g. notes/idea.md.',
    vi: 'Đường dẫn tính từ thư mục gốc. Bạn có thể thêm thư mục con, ví dụ ghi-chu/y-tuong.md.',
  },
  'newNote.pathLabel': { en: 'Path', vi: 'Đường dẫn' },
  'newNote.pathPlaceholder': { en: 'notes/idea.md', vi: 'ghi-chu/y-tuong.md' },
  'newNote.contentLabel': { en: 'Content (Markdown)', vi: 'Nội dung (Markdown)' },
  'newNote.errEmpty': {
    en: 'Enter a note path, e.g. notes/idea.md',
    vi: 'Nhập đường dẫn ghi chú, ví dụ ghi-chu/y-tuong.md',
  },
  'newNote.errInvalid': { en: 'Invalid path', vi: 'Đường dẫn không hợp lệ' },
  'newNote.errExists': {
    en: 'A note already exists at this path. Choose another name.',
    vi: 'Đã có ghi chú tại đường dẫn này. Hãy chọn tên khác.',
  },
  'newNote.created': { en: 'Note created', vi: 'Đã tạo ghi chú' },
  'newNote.creating': { en: 'Creating…', vi: 'Đang tạo…' },
  'newNote.create': { en: 'Create note', vi: 'Tạo ghi chú' },

  // Note view
  'noteView.notFoundTitle': { en: 'Note not found', vi: 'Không tìm thấy ghi chú' },
  'noteView.notFoundDesc': { en: 'The note was deleted or renamed.', vi: 'Ghi chú đã bị xoá hoặc đổi tên.' },
  'noteView.openErrorTitle': { en: 'Could not open the note', vi: 'Không thể mở ghi chú' },
  'noteView.saved': { en: 'Note saved', vi: 'Đã lưu ghi chú' },
  'noteView.copied': { en: 'Your version was copied', vi: 'Đã sao chép bản nháp của bạn' },
  'noteView.copyError': {
    en: 'Could not copy, select the text and copy it by hand',
    vi: 'Không thể sao chép, hãy bôi đen nội dung và sao chép thủ công',
  },
  'noteView.conflictTitle': { en: 'This note was just edited elsewhere', vi: 'Ghi chú này vừa được sửa ở nơi khác' },
  'noteView.conflictDesc': {
    en: 'Not saved, so the newer version isn’t overwritten. Your draft is still below. Copy it, then press Reload to get the latest version.',
    vi: 'Chưa lưu để tránh ghi đè lên bản mới hơn. Bản nháp của bạn vẫn ở bên dưới. Hãy sao chép rồi bấm Tải lại để lấy bản mới nhất.',
  },
  'noteView.copyDraft': { en: 'Copy my version', vi: 'Sao chép bản của tôi' },
  'noteView.reload': { en: 'Reload', vi: 'Tải lại' },
  'noteView.editorAria': { en: 'Note content (Markdown)', vi: 'Nội dung ghi chú (Markdown)' },

  // Note frontmatter & markdown
  'markdown.properties': { en: 'Properties', vi: 'Thuộc tính' },
  'markdown.noteMissing': { en: 'This note does not exist yet', vi: 'Ghi chú này chưa tồn tại' },
  'markdown.imageAlt': { en: 'Image', vi: 'Ảnh' },
  'markdown.imageNotFound': { en: 'Image not found: {name}', vi: 'Không tìm thấy ảnh: {name}' },
  'markdown.openFile': { en: 'Open file', vi: 'Mở tệp' },
  'markdown.embeddedNote': { en: 'Embedded note', vi: 'Ghi chú nhúng' },

  // Note info
  'noteInfo.localGraphTitle': { en: 'Graph around this note', vi: 'Đồ thị quanh ghi chú này' },
  'noteInfo.localGraphEmpty': {
    en: 'This note is not linked to any other note.',
    vi: 'Ghi chú này chưa liên kết với ghi chú nào khác.',
  },
  'noteInfo.loadError': { en: 'Could not load note info. {msg}', vi: 'Không thể tải thông tin ghi chú. {msg}' },
  'noteInfo.backlinksTitle': { en: 'Notes linking here', vi: 'Ghi chú liên kết tới đây' },
  'noteInfo.backlinksEmpty': { en: 'No notes link here yet.', vi: 'Chưa có ghi chú nào liên kết tới đây.' },
  'noteInfo.botsTitle': { en: 'Bots using it today', vi: 'Bot sử dụng hôm nay' },
  'noteInfo.botsEmpty': {
    en: 'No bot has access to this folder yet.',
    vi: 'Chưa có bot nào có quyền truy cập thư mục này.',
  },
  'noteInfo.botPaused': { en: 'Paused', vi: 'Tạm dừng' },
  'noteInfo.botRead': { en: 'Read', vi: 'Đọc' },
  'noteInfo.botWrite': { en: 'Write', vi: 'Ghi' },
  'noteInfo.botUsage': { en: '{hits} hits · {misses} misses', vi: '{hits} lượt trúng · {misses} lượt thiếu' },
  'noteInfo.historyTitle': { en: 'History', vi: 'Lịch sử' },
  'noteInfo.historyEmpty': {
    en: 'No history yet. History is only available when the folder is a Git repository.',
    vi: 'Chưa có lịch sử. Lịch sử chỉ khả dụng khi thư mục là một kho Git.',
  },
  'noteInfo.current': { en: 'Current', vi: 'Hiện tại' },
  'noteInfo.revert': { en: 'Revert', vi: 'Hoàn tác' },
  'noteInfo.reverting': { en: 'Reverting…', vi: 'Đang hoàn tác…' },
  'noteInfo.reverted': { en: 'Note reverted', vi: 'Đã hoàn tác ghi chú' },
  'noteInfo.revertTitle': { en: 'Revert the note to this version?', vi: 'Hoàn tác ghi chú về phiên bản này?' },
  'noteInfo.revertDesc': {
    en: 'The note will go back to the version "{message}" ({date}). The revert is also recorded in history, so you can undo it.',
    vi: 'Ghi chú sẽ quay về phiên bản "{message}" ({date}). Lần hoàn tác này cũng được lưu vào lịch sử nên bạn vẫn có thể khôi phục lại.',
  },
  'noteInfo.questionsTitle': {
    en: 'Questions the bot could not answer',
    vi: 'Câu hỏi bot chưa trả lời được',
  },
  'noteInfo.questionsEmpty': {
    en: 'No questions lacked knowledge in the last 7 days.',
    vi: 'Không có câu hỏi nào thiếu kiến thức trong 7 ngày qua.',
  },

  // Folders tab & dialog
  'folders.title': { en: 'Knowledge folders', vi: 'Thư mục kiến thức' },
  'folders.reindex': { en: 'Re-index', vi: 'Lập chỉ mục lại' },
  'folders.add': { en: 'Add folder', vi: 'Thêm thư mục' },
  'folders.empty': {
    en: 'No folders yet. Press Add folder to point at a notes folder or an Obsidian vault.',
    vi: 'Chưa có thư mục nào. Bấm Thêm thư mục để trỏ tới thư mục ghi chú hoặc Obsidian vault.',
  },
  'folders.noBots': { en: 'no bots', vi: 'chưa có bot' },
  'folders.editAria': { en: 'Edit {name}', vi: 'Sửa {name}' },
  'folders.removeAria': { en: 'Remove {name}', vi: 'Gỡ {name}' },
  'folders.notFoundBadge': { en: 'Not found on this machine', vi: 'Không tìm thấy trên máy này' },
  'folders.vaultBadge': { en: 'Obsidian vault', vi: 'Obsidian vault' },
  'folders.botsLine': {
    en: 'Bots read: {readers} · Bots write: {writers}',
    vi: 'Bot đọc: {readers} · Bot ghi: {writers}',
  },
  'folders.botAccessTitle': { en: 'Bot access', vi: 'Quyền truy cập của bot' },
  'folders.removed': { en: 'Folder removed from the Brain', vi: 'Đã gỡ thư mục khỏi Brain' },
  'folders.removeTitle': { en: 'Remove folder "{name}"?', vi: 'Gỡ thư mục "{name}"?' },
  'folders.removeDesc': {
    en: 'This only removes it from the Brain and clears the index. Files on disk are not deleted, and you can add the folder back any time.',
    vi: 'Thao tác này chỉ gỡ thư mục khỏi Brain và xoá chỉ mục. Tệp trên đĩa không bị xoá và bạn có thể thêm lại bất cứ lúc nào.',
  },
  'folders.removeConfirm': { en: 'Remove folder', vi: 'Gỡ thư mục' },

  'folderDialog.editTitle': { en: 'Edit brain', vi: 'Sửa brain' },
  'folderDialog.addTitle': { en: 'Add brain', vi: 'Thêm brain' },
  'folderDialog.desc': {
    en: 'Point to a folder of .md notes, such as an Obsidian vault. The app never deletes or moves your files.',
    vi: 'Trỏ tới một thư mục chứa ghi chú .md, chẳng hạn Obsidian vault. Ứng dụng không bao giờ xoá hay di chuyển tệp của bạn.',
  },
  'folderDialog.nameLabel': { en: 'Name', vi: 'Tên' },
  'folderDialog.pathLabel': { en: 'Path', vi: 'Đường dẫn' },
  'folderDialog.pathPlaceholder': { en: '~/Documents/Obsidian/vault', vi: '~/Documents/Obsidian/kho' },
  'folderDialog.browse': { en: 'Browse…', vi: 'Duyệt…' },
  'folderDialog.descLabel': { en: 'Description (optional)', vi: 'Mô tả (tuỳ chọn)' },
  'folderDialog.saved': { en: 'Folder saved', vi: 'Đã lưu thư mục' },
  'folderDialog.added': { en: 'Folder added', vi: 'Đã thêm thư mục' },

  // Bot access table
  'access.loadError': { en: 'Could not load bot access: {msg}', vi: 'Không thể tải quyền truy cập của bot: {msg}' },
  'access.noBots': {
    en: 'No bots yet. Create a bot in the Agents section first.',
    vi: 'Chưa có bot nào. Hãy tạo bot trong mục Đội ngũ Bot trước.',
  },
  'access.noFolders': {
    en: 'Add a knowledge folder before setting access.',
    vi: 'Hãy thêm thư mục kiến thức trước khi thiết lập quyền truy cập.',
  },
  'access.companyScope': {
    en: 'Brain OS permissions cover company notes in layer 6. Bots with write permission can only save notes in 00 Nháp.',
    vi: 'Trong Brain OS, quyền đọc của bot chỉ áp dụng cho tầng 6. Bot có quyền ghi chỉ được lưu ghi chú trong 00 Nháp.',
  },
  'access.hintPrefix': {
    en: 'Bots without custom access can read every folder and write nowhere. The',
    vi: 'Các bot chưa cấu hình riêng có thể đọc mọi thư mục và không có quyền ghi. Thư mục con',
  },
  'access.hintSuffix': {
    en: 'subfolder is always read-only for bots.',
    vi: 'luôn ở chế độ chỉ đọc đối với bot.',
  },
  'access.colBot': { en: 'Bot', vi: 'Bot' },
  'access.colReadWrite': { en: 'Read · Write', vi: 'Đọc · Ghi' },
  'access.default': { en: 'Default', vi: 'Mặc định' },
  'access.readAria': { en: '{bot} reads {folder}', vi: '{bot} đọc {folder}' },
  'access.writeAria': { en: '{bot} writes {folder}', vi: '{bot} ghi {folder}' },

  // Graph tab, canvas & settings
  'graph.modeAria': { en: 'Graph mode', vi: 'Chế độ đồ thị' },
  'graph.mode.all.label': { en: 'All', vi: 'Tất cả' },
  'graph.mode.all.hint': {
    en: 'Each dot is a note; bigger dots have more links. Turn on colouring in Graph settings to tell folders or types apart.',
    vi: 'Mỗi chấm là một ghi chú; chấm lớn hơn có nhiều liên kết hơn. Bật tô màu trong Cài đặt đồ thị để phân biệt thư mục hoặc loại ghi chú.',
  },
  'graph.mode.used.label': { en: 'Used by AI today', vi: 'AI dùng hôm nay' },
  'graph.mode.used.hint': {
    en: 'Bright dots are notes the bots used in answers today.',
    vi: 'Các chấm sáng là ghi chú mà bot đã dùng để trả lời hôm nay.',
  },
  'graph.mode.gap.label': { en: 'Gaps', vi: 'Còn thiếu' },
  'graph.mode.gap.hint': {
    en: 'Red dots are notes the bots looked up but that did not have enough to answer today.',
    vi: 'Các chấm đỏ là ghi chú bot đã tra cứu hôm nay nhưng chưa đủ thông tin để trả lời.',
  },
  'graph.helpTooltip': {
    en: 'Click a dot to open that note in the Vault tab. Hover to see linked notes, drag a dot to move it, drag the background to pan, scroll to zoom.',
    vi: 'Bấm vào chấm để mở ghi chú ở tab Kho ghi chú. Rê chuột để xem ghi chú liên kết, kéo chấm để di chuyển, kéo nền để dịch chuyển, cuộn để thu phóng.',
  },
  'graph.helpAria': { en: 'How to use the graph', vi: 'Hướng dẫn dùng đồ thị' },
  'graph.usageError': {
    en: 'Could not load today’s usage: {msg}',
    vi: 'Không thể tải dữ liệu sử dụng hôm nay: {msg}',
  },
  'graph.noUsedToday': { en: 'No bot has used any note today.', vi: 'Hôm nay chưa có bot nào dùng ghi chú nào.' },
  'graph.noGapsToday': { en: 'No gaps today.', vi: 'Hôm nay không có khoảng trống kiến thức nào.' },
  'graph.truncatedTitle': { en: 'Graph is not fully shown', vi: 'Đồ thị chưa hiển thị đầy đủ' },
  'graph.truncatedDesc': {
    en: 'The folder has more notes than the display limit, so only the first ones are drawn.',
    vi: 'Thư mục có nhiều ghi chú hơn giới hạn hiển thị nên chỉ vẽ một phần đầu.',
  },
  'graph.checkPath': { en: 'Check the path in the Folders tab.', vi: 'Hãy kiểm tra đường dẫn ở tab Thư mục.' },
  'graph.loadError': { en: 'Could not load the graph', vi: 'Không thể tải đồ thị' },
  'graph.legendAria': { en: 'Colour legend', vi: 'Chú thích màu' },
  'graph.legendRoot': { en: '(at root)', vi: '(ở thư mục gốc)' },
  'graph.legendNoType': { en: '(no type)', vi: '(chưa phân loại)' },
  'graph.empty': {
    en: 'This folder has no notes to graph yet.',
    vi: 'Thư mục này chưa có ghi chú nào để vẽ đồ thị.',
  },

  'graphCanvas.aria': {
    en: 'Note graph. Press + and − to zoom, arrow keys to pan, 0 to fit everything.',
    vi: 'Đồ thị ghi chú. Bấm + và − để thu phóng, phím mũi tên để di chuyển, phím 0 để xem toàn bộ.',
  },
  'graphCanvas.zoomGroupAria': { en: 'Graph zoom', vi: 'Thu phóng đồ thị' },
  'graphCanvas.zoomIn': { en: 'Zoom in', vi: 'Phóng to' },
  'graphCanvas.zoomOut': { en: 'Zoom out', vi: 'Thu nhỏ' },
  'graphCanvas.fit': { en: 'Fit whole graph', vi: 'Vừa khung đồ thị' },
  'graphCanvas.replay': { en: 'Replay grow animation', vi: 'Phát lại hiệu ứng mọc' },

  'graphSettings.aria': { en: 'Graph settings', vi: 'Cài đặt đồ thị' },
  'graphSettings.filters': { en: 'Filters', vi: 'Bộ lọc' },
  'graphSettings.searchPlaceholder': { en: 'Search by name or path…', vi: 'Tìm theo tên hoặc đường dẫn…' },
  'graphSettings.searchAria': { en: 'Search the graph', vi: 'Tìm trong đồ thị' },
  'graphSettings.withNeighbours': { en: 'Include related notes', vi: 'Kèm ghi chú liên kết' },
  'graphSettings.showOrphans': { en: 'Show orphan notes', vi: 'Hiện ghi chú mồ côi' },
  'graphSettings.ignoreLabel': {
    en: 'Ignore folders (comma separated)',
    vi: 'Bỏ qua thư mục (cách nhau bằng dấu phẩy)',
  },
  'graphSettings.colouring': { en: 'Colouring', vi: 'Tô màu' },
  'graphSettings.colourByAria': { en: 'Colour by', vi: 'Tô màu theo' },
  'graphSettings.colourNone': { en: 'No colour', vi: 'Không tô màu' },
  'graphSettings.colourFolder': { en: 'Folder', vi: 'Thư mục' },
  'graphSettings.colourType': { en: 'Type', vi: 'Loại' },
  'graphSettings.display': { en: 'Display', vi: 'Hiển thị' },
  'graphSettings.dotSize': { en: 'Dot size', vi: 'Kích thước chấm' },
  'graphSettings.linkThickness': { en: 'Link thickness', vi: 'Độ dày đường nối' },
  'graphSettings.forces': { en: 'Forces', vi: 'Lực đẩy & hút' },
  'graphSettings.centreForce': { en: 'Centre force', vi: 'Lực hút tâm' },
  'graphSettings.repelForce': { en: 'Repel force', vi: 'Lực đẩy' },
  'graphSettings.linkForce': { en: 'Link force', vi: 'Lực liên kết' },
  'graphSettings.linkDistance': { en: 'Link distance', vi: 'Khoảng cách liên kết' },
  'graphSettings.reset': { en: 'Reset to defaults', vi: 'Khôi phục mặc định' },

  // Memory tab
  'memory.intro': {
    en: 'What the bots remember about you and your business. Bots read this index at the start of every conversation.',
    vi: 'Những gì đội ngũ bot ghi nhớ về bạn và doanh nghiệp. Bot sẽ đọc mục lục này ở đầu mỗi cuộc trò chuyện.',
  },
  'memory.learningLabel': { en: 'Let bots save new memories', vi: 'Cho phép bot lưu ký ức mới' },
  'memory.learningHint': {
    en: 'When off, bots still read memories but cannot add more.',
    vi: 'Khi tắt, bot vẫn đọc được bộ nhớ hiện có nhưng không thể tự thêm mới.',
  },
  'memory.unavailableTitle': { en: 'Memory is not available', vi: 'Bộ nhớ chưa khả dụng' },
  'memory.openFolders': { en: 'Open the Folders tab', vi: 'Mở tab Thư mục' },
  'memory.whoOwner': { en: 'you', vi: 'bạn' },
  'memory.whoBot': { en: 'bot {name}', vi: 'bot {name}' },
  'memory.sourceOwner': { en: 'You', vi: 'Bạn' },
  'memory.recentTitle': { en: 'Recently changed', vi: 'Thay đổi gần đây' },
  'memory.recentEmpty': { en: 'No changes yet.', vi: 'Chưa có thay đổi nào.' },
  'memory.revertedBadge': { en: 'reverted', vi: 'đã hoàn tác' },
  'memory.revert': { en: 'Revert', vi: 'Hoàn tác' },
  'memory.showLess': { en: 'Show less', vi: 'Thu gọn' },
  'memory.showMore': { en: 'Show more', vi: 'Xem thêm' },
  'memory.showFull': { en: 'Show full', vi: 'Xem đầy đủ' },

  'memory.action.add': { en: 'Remembered', vi: 'Đã nhớ' },
  'memory.action.update': { en: 'Updated', vi: 'Đã sửa' },
  'memory.action.forget': { en: 'Forgotten', vi: 'Đã quên' },
  'memory.action.undo': { en: 'Reverted', vi: 'Đã hoàn tác' },

  'memory.type.ve-ban.label': { en: 'About you', vi: 'Về bạn' },
  'memory.type.ve-ban.hint': {
    en: 'Who you are, your role, and background.',
    vi: 'Bạn là ai, vai trò, hoàn cảnh.',
  },
  'memory.type.so-thich.label': { en: 'How you like to work', vi: 'Cách bạn muốn làm việc' },
  'memory.type.so-thich.hint': {
    en: 'Tone of voice, habits, dos and don’ts.',
    vi: 'Giọng văn, thói quen, điều nên và không nên.',
  },
  'memory.type.doanh-nghiep.label': { en: 'Business', vi: 'Doanh nghiệp' },
  'memory.type.doanh-nghiep.hint': {
    en: 'Products, pricing, hours, customers, and channels.',
    vi: 'Sản phẩm, giá, giờ mở cửa, khách hàng, kênh.',
  },
  'memory.type.quyet-dinh.label': { en: 'Decisions made', vi: 'Quyết định đã chốt' },
  'memory.type.quyet-dinh.hint': {
    en: 'Settled decisions so bots don’t ask again or contradict them.',
    vi: 'Việc đã quyết, để bot không hỏi lại hay làm ngược.',
  },

  'memory.addTitle': { en: 'Add something to remember', vi: 'Thêm điều cần nhớ' },
  'memory.addTextAria': { en: 'Memory', vi: 'Nội dung ghi nhớ' },
  'memory.addTextPlaceholder': { en: 'Something to remember', vi: 'Viết điều bạn muốn bot ghi nhớ' },
  'memory.titleAria': { en: 'Title', vi: 'Tiêu đề' },
  'memory.titlePlaceholder': { en: 'Title (optional)', vi: 'Tiêu đề (tuỳ chọn)' },
  'memory.contentAria': { en: 'Content', vi: 'Nội dung' },
  'memory.rememberBtn': { en: 'Remember', vi: 'Ghi nhớ' },
  'memory.searchAria': { en: 'Search memories', vi: 'Tìm ký ức' },
  'memory.searchPlaceholder': { en: 'Search memories…', vi: 'Tìm ký ức…' },
  'memory.emptyGroup': { en: 'Nothing yet.', vi: 'Chưa có mục nào.' },
  'memory.forget': { en: 'Forget', vi: 'Quên' },
  'memory.forgetTitle': { en: 'Forget "{title}"?', vi: 'Quên "{title}"?' },
  'memory.forgetDesc': {
    en: 'The bot will forget this and will not relearn it from old chats. Git history and old backups still contain the old text.',
    vi: 'Bot sẽ quên thông tin này và không học lại từ các cuộc trò chuyện cũ. Lịch sử Git và các bản sao lưu cũ vẫn còn lưu nội dung trước đây.',
  },
  'memory.keep': { en: 'Keep', vi: 'Giữ lại' },
  'memory.indexTitle': { en: 'Index the bots read', vi: 'Mục lục bot đang đọc' },
  'memory.charOne': { en: '{count} character', vi: '{count} ký tự' },
  'memory.charMany': { en: '{count} characters', vi: '{count} ký tự' },
  'memory.indexEmpty': { en: '(empty)', vi: '(trống)' },
})
