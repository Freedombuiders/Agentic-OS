import { createI18n } from '@/lib/i18n'

export const learnI18n = createI18n({
  // Page & folder setup
  'page.title': { en: 'Learn from posts', vi: 'Học từ bài đăng' },
  'page.setupDesc': {
    en: 'Find out which kinds of posts work, and turn it into a playbook.',
    vi: 'Tìm hiểu kiểu bài đăng nào hiệu quả và biến thành sổ bài học.',
  },
  'page.savingTo': {
    en: 'Saving to the folder "{folder}"',
    vi: 'Đang lưu vào thư mục "{folder}"',
  },
  'page.syncNow': { en: 'Sync now', vi: 'Đồng bộ ngay' },
  'page.syncToast': {
    en: 'Synced: {created} new notes, {updated} updated',
    vi: 'Đã đồng bộ: {created} ghi chú mới, {updated} cập nhật',
  },
  'page.stat.postsNoted': { en: 'Posts noted', vi: 'Bài đã ghi nhận' },
  'page.stat.lessons': { en: 'Lessons', vi: 'Bài học' },
  'page.alert.title': { en: 'Metrics come from Rocket AI', vi: 'Chỉ số được lấy từ Rocket AI' },
  'page.alert.desc': {
    en: 'Rocket currently only returns a post\'s comment count. There is no reach, reactions or shares yet, so ER cannot be computed. Cells without a number show "not measured", never 0.',
    vi: 'Rocket hiện mới trả về số bình luận của bài đăng, chưa có lượt tiếp cận, cảm xúc hay chia sẻ nên chưa tính được ER. Các ô chưa có số liệu sẽ hiển thị "chưa đo", không bao giờ hiện 0.',
  },

  // Folder setup
  'folder.selectedToast': {
    en: 'Folder selected. Your computer will start noting the posts you published.',
    vi: 'Đã chọn thư mục. Máy của bạn sẽ bắt đầu ghi nhận các bài bạn đã đăng.',
  },
  'folder.noFolderTitle': { en: 'Choose a folder to start', vi: 'Chọn một thư mục để bắt đầu' },
  'folder.missingTitle': { en: 'The chosen folder is gone', vi: 'Thư mục đã chọn không còn tồn tại' },
  'folder.noFolderDesc': {
    en: 'Learn from posts saves each published post as a note in the Knowledge base, then works out which post types perform. Until a folder is chosen, this module reads and writes nothing.',
    vi: 'Học từ bài đăng lưu mỗi bài đã xuất bản thành một ghi chú trong Kho kiến thức, rồi phân tích xem kiểu bài nào hiệu quả. Khi chưa chọn thư mục, mô-đun này không đọc hay ghi gì.',
  },
  'folder.missingDesc': {
    en: 'The folder "{folder}" is no longer in the Knowledge base. Choose another folder.',
    vi: 'Thư mục "{folder}" không còn trong Kho kiến thức. Hãy chọn thư mục khác.',
  },
  'folder.placeholder': { en: 'Choose a folder', vi: 'Chọn thư mục' },
  'folder.useBtn': { en: 'Use this folder', vi: 'Dùng thư mục này' },
  'folder.emptyHint': {
    en: 'No folders yet: add one in the Knowledge base first.',
    vi: 'Chưa có thư mục nào: hãy tạo một thư mục trong Kho kiến thức trước.',
  },

  // Tabs
  'tab.analysis': { en: 'Content analysis', vi: 'Phân tích nội dung' },
  'tab.playbook': { en: 'Playbook', vi: 'Sổ bài học' },
  'tab.pending': { en: 'Pending', vi: 'Chờ duyệt' },
  'tab.weekly': { en: 'Weekly recap', vi: 'Tổng kết tuần' },

  // Analysis tab
  'milestone.1h': { en: '1 hour', vi: '1 giờ' },
  'milestone.6h': { en: '6 hours', vi: '6 giờ' },
  'milestone.24h': { en: '24 hours', vi: '24 giờ' },
  'milestone.3d': { en: '3 days', vi: '3 ngày' },
  'milestone.7d': { en: '7 days', vi: '7 ngày' },
  'milestone.28d': { en: '28 days', vi: '28 ngày' },
  'analysis.notTried': { en: 'not tried', vi: 'chưa thử' },
  'analysis.notMeasured': { en: 'not measured', vi: 'chưa đo' },
  'analysis.lowSample': { en: 'low sample', vi: 'ít mẫu' },
  'analysis.postsCount': { en: '{n}/{posts} posts', vi: '{n}/{posts} bài' },
  'analysis.noPosts': { en: 'No posts yet.', vi: 'Chưa có bài đăng nào.' },
  'analysis.compareLabel': {
    en: 'Compare posts at the same checkpoint:',
    vi: 'So sánh bài đăng ở cùng mốc đo:',
  },
  'analysis.totals': {
    en: '{posts} posts in 90 days, {measured} measured at this checkpoint',
    vi: '{posts} bài trong 90 ngày, {measured} bài đã đo ở mốc này',
  },
  'analysis.empty90d': {
    en: 'No posts in the last 90 days. Connect Rocket AI and sync under Connections, then click "Sync now".',
    vi: 'Chưa có bài đăng nào trong 90 ngày qua. Hãy kết nối Rocket AI và đồng bộ trong mục Kết nối, sau đó bấm "Đồng bộ ngay".',
  },
  'analysis.matrixTitle': { en: 'Median ER: format × pillar', vi: 'ER trung vị: định dạng × chủ đề' },
  'analysis.colFormat': { en: 'Format', vi: 'Định dạng' },
  'analysis.byHook': { en: 'By hook type', vi: 'Theo loại hook' },
  'analysis.byLength': { en: 'By length', vi: 'Theo độ dài' },
  'analysis.postsTitle': { en: 'Posts', vi: 'Danh sách bài đăng' },
  'analysis.colPost': { en: 'Post', vi: 'Bài đăng' },
  'analysis.colLength': { en: 'Length', vi: 'Độ dài' },
  'analysis.colPublished': { en: 'Published', vi: 'Ngày đăng' },
  'analysis.colEr': { en: 'ER', vi: 'ER' },
  'analysis.colCheckpoints': { en: 'Checkpoints measured', vi: 'Mốc đã đo' },

  // Playbook & pending tab
  'state.gia-thuyet': { en: 'Hypothesis', vi: 'Giả thuyết' },
  'state.dang-thu': { en: 'Testing', vi: 'Đang thử' },
  'state.da-kiem-chung': { en: 'Verified', vi: 'Đã kiểm chứng' },
  'state.bi-bac-bo': { en: 'Rejected', vi: 'Bị bác bỏ' },
  'action.startTesting': { en: 'Start testing', vi: 'Bắt đầu thử' },
  'action.reject': { en: 'Reject', vi: 'Bác bỏ' },
  'action.markVerified': { en: 'Mark verified', vi: 'Đánh dấu đã kiểm chứng' },
  'action.backToTesting': { en: 'Back to testing', vi: 'Quay lại đang thử' },
  'action.reopen': { en: 'Reopen', vi: 'Mở lại' },

  'playbook.addHypothesis': { en: 'Add hypothesis', vi: 'Thêm giả thuyết' },
  'playbook.addDialogDesc': {
    en: 'Saved as a lesson note in the Knowledge base. Add evidence and checkable rules in that note.',
    vi: 'Được lưu thành ghi chú bài học trong Kho kiến thức. Bạn có thể thêm bằng chứng và quy tắc kiểm tra ngay trong ghi chú đó.',
  },
  'playbook.fieldTitle': { en: 'Title', vi: 'Tiêu đề' },
  'playbook.titlePlaceholder': {
    en: 'Videos under 45 seconds perform better',
    vi: 'Video dưới 45 giây có hiệu quả tốt hơn',
  },
  'playbook.fieldDesc': { en: 'Description', vi: 'Mô tả' },
  'playbook.addBtn': { en: 'Add', vi: 'Thêm' },
  'playbook.addedToast': { en: 'Hypothesis added', vi: 'Đã thêm giả thuyết' },
  'playbook.confirmedToast': { en: 'Confirmed', vi: 'Đã xác nhận' },
  'playbook.botProposed': { en: 'Bot proposed', vi: 'Bot đề xuất' },
  'playbook.evidence': {
    en: 'Evidence still present: {live}/{total}',
    vi: 'Bằng chứng còn hiệu lực: {live}/{total}',
  },
  'playbook.rules': { en: 'Rules: {rules}', vi: 'Quy tắc: {rules}' },
  'playbook.trial': {
    en: 'Trial: {measured}/{threshold} posts measured at the {label} checkpoint',
    vi: 'Thử nghiệm: {measured}/{threshold} bài đã đo ở mốc {label}',
  },
  'playbook.trialMedian': {
    en: ' · median ER {er}% vs channel {channel}%',
    vi: ' · ER trung vị {er}% so với kênh {channel}%',
  },
  'playbook.exploratory': { en: ' (exploratory)', vi: ' (tham khảo)' },
  'playbook.unverifiedWarn': {
    en: 'This lesson was hand-edited to "Verified": it is not used to score drafts until you confirm it.',
    vi: 'Bài học này được sửa tay sang "Đã kiểm chứng": sẽ chưa dùng để chấm bản nháp cho đến khi bạn xác nhận.',
  },
  'playbook.confirmBtn': { en: 'Confirm as verified', vi: 'Xác nhận đã kiểm chứng' },
  'playbook.reevalToast': {
    en: 'Re-evaluated: {moved} lessons changed state, {proposed} new proposals',
    vi: 'Đã đánh giá lại: {moved} bài học đổi trạng thái, {proposed} đề xuất mới',
  },
  'playbook.reevalBtn': { en: 'Re-evaluate now', vi: 'Đánh giá lại ngay' },
  'playbook.empty': {
    en: 'No lessons yet. Add a hypothesis, or let the bot propose some in the Pending tab. A lesson moves to "Testing" on its own once it has 3 pieces of evidence; "Verified" is always your click.',
    vi: 'Chưa có bài học nào. Hãy thêm giả thuyết hoặc để bot đề xuất ở tab Chờ duyệt. Bài học sẽ tự chuyển sang "Đang thử" khi đủ 3 bằng chứng; chuyển sang "Đã kiểm chứng" luôn cần bạn bấm xác nhận.',
  },

  'pending.appliedToast': { en: 'Applied', vi: 'Đã áp dụng' },
  'pending.newHypothesis': { en: 'New hypothesis', vi: 'Giả thuyết mới' },
  'pending.approve': { en: 'Approve', vi: 'Duyệt' },
  'pending.dismiss': { en: 'Dismiss', vi: 'Bỏ qua' },
  'pending.proposedToast': {
    en: 'The bot proposed {count} hypotheses',
    vi: 'Bot đã đề xuất {count} giả thuyết',
  },
  'pending.askBot': { en: 'Ask the bot to propose', vi: 'Nhờ bot đề xuất' },
  'pending.hint': {
    en: 'Nothing is applied until you click Approve.',
    vi: 'Chưa có gì được áp dụng cho đến khi bạn bấm Duyệt.',
  },
  'pending.empty': {
    en: 'Nothing is waiting for approval.',
    vi: 'Không có đề xuất nào đang chờ duyệt.',
  },

  // Score box
  'score.title': { en: 'Score a draft', vi: 'Chấm điểm bản nháp' },
  'score.placeholder': { en: 'Paste a draft post…', vi: 'Dán bản nháp bài đăng…' },
  'score.formatNone': { en: 'No format chosen', vi: 'Chưa chọn định dạng' },
  'score.formatReel': { en: 'Reel', vi: 'Reel' },
  'score.formatVideo': { en: 'Video', vi: 'Video' },
  'score.formatPhoto': { en: 'Photo', vi: 'Ảnh' },
  'score.formatAlbum': { en: 'Album', vi: 'Album' },
  'score.formatText': { en: 'Text', vi: 'Văn bản' },
  'score.formatLink': { en: 'Link', vi: 'Liên kết' },
  'score.scheduledAria': { en: 'Scheduled time', vi: 'Thời gian dự kiến đăng' },
  'score.btn': { en: 'Score', vi: 'Chấm điểm' },
  'score.btnWithHook': { en: 'Score the hook too', vi: 'Chấm thêm cả hook' },
  'score.match': {
    en: 'Playbook match {matched}/{checkable}',
    vi: 'Khớp sổ bài học {matched}/{checkable}',
  },
  'score.noRules': {
    en: 'No verified lesson has a checkable rule yet.',
    vi: 'Chưa có bài học đã kiểm chứng nào có quy tắc để chấm.',
  },

  // Weekly tab
  'weekly.approvedToast': { en: 'Weekly plan approved', vi: 'Đã duyệt kế hoạch tuần' },
  'weekly.header': {
    en: 'Week {week}/{year} · {from} to {to}',
    vi: 'Tuần {week}/{year} · {from} đến {to}',
  },
  'weekly.proposalsTitle': { en: "This week's proposals", vi: 'Đề xuất tuần này' },
  'weekly.noProposals': { en: 'No proposals this week.', vi: 'Tuần này không có đề xuất nào.' },
  'weekly.approved': { en: 'Approved', vi: 'Đã duyệt' },
  'weekly.approveBtn': { en: 'Approve selected lines', vi: 'Duyệt các mục đã chọn' },
  'weekly.wroteToast': { en: "Wrote last week's recap", vi: 'Đã viết tổng kết tuần trước' },
  'weekly.existsToast': { en: 'Last week already has a recap', vi: 'Tuần trước đã có bản tổng kết rồi' },
  'weekly.writeBtn': { en: "Write last week's recap", vi: 'Viết tổng kết tuần trước' },
  'weekly.weekBtn': { en: 'Week {week}', vi: 'Tuần {week}' },
  'weekly.autoHint': {
    en: 'Written automatically on Monday morning (or when the computer wakes up). Numbers are computed locally; the commentary is written by the Content bot, and without a bot you only get the numbers.',
    vi: 'Tự động viết vào sáng thứ Hai (hoặc khi máy mở lên). Số liệu được tính ngay trên máy; phần nhận xét do bot Nội dung viết, nếu chưa có bot sẽ chỉ hiển thị số liệu.',
  },
  'weekly.empty': { en: 'No weekly recaps yet.', vi: 'Chưa có bản tổng kết tuần nào.' },
})
