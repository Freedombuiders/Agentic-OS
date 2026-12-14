import { createI18n } from '@/lib/i18n'

/** Chuỗi phần "Báo cáo tình trạng" trong buổi trừ thẻ liệu trình. Tiếng Việt là bản gốc. */
export const spaReportI18n = createI18n({
  'zone.tran': { en: 'Forehead', vi: 'Trán' },
  'zone.dinh': { en: 'Crown', vi: 'Đỉnh đầu' },
  'zone.trai': { en: 'Left side', vi: 'Mặt trái' },
  'zone.phai': { en: 'Right side', vi: 'Mặt phải' },

  'metric.ba_nhon': { en: 'Sebum', vi: 'Bã nhờn' },
  'metric.nhay_cam': { en: 'Sensitivity', vi: 'Nhạy cảm' },
  'metric.sac_to': { en: 'Pigmentation', vi: 'Sắc tố' },
  'metric.rung_toc': { en: 'Hair loss', vi: 'Rụng tóc' },
  'metric.lao_hoa': { en: 'Ageing', vi: 'Lão hoá' },

  'dialog.title': { en: 'Condition report · session {seq}', vi: 'Báo cáo tình trạng · buổi {seq}' },
  'dialog.desc': {
    en: 'Photos and scalp-scan scores for this visit. Photos save as soon as they upload; scores and notes save with the button below.',
    vi: 'Ảnh và điểm soi da đầu của lần khách tới này. Ảnh tải lên là lưu ngay; điểm và ghi chú lưu bằng nút bên dưới.',
  },

  'scan.title': { en: 'Scanner result', vi: 'Kết quả máy soi' },
  'scan.code': { en: 'Scanner report no.', vi: 'Mã báo cáo máy soi' },
  'scan.codeHint': { en: 'e.g. 115831497461955', vi: 'vd 115831497461955' },
  'scan.score': { en: 'Overall score', vi: 'Điểm tổng' },
  'scan.type': { en: 'Scalp type', vi: 'Kiểu da đầu' },
  'scan.typeHint': { en: 'e.g. DIBL-H', vi: 'vd DIBL-H' },

  'grid.title': { en: 'Scores by zone', vi: 'Chỉ số theo vùng soi' },
  'grid.desc': {
    en: '0–100, higher is better, same scale as the scanner (A ≥ 80, B ≥ 60, C ≥ 50, D below). Leave blank if not measured.',
    vi: '0–100, càng cao càng tốt, cùng thang với máy soi (A ≥ 80, B ≥ 60, C ≥ 50, dưới nữa là D). Chưa đo thì để trống.',
  },
  'grid.scanPhotos': { en: 'Scan photos', vi: 'Ảnh soi' },
  'grid.invalid': { en: 'Scores must be whole numbers from 0 to 100.', vi: 'Điểm phải là số nguyên từ 0 đến 100.' },

  'photos.actual': { en: 'Real photos', vi: 'Hình ảnh thực tế' },
  'photos.actualDesc': { en: 'Taken with a camera or phone: front, top, both sides…', vi: 'Chụp bằng máy ảnh hoặc điện thoại: chính diện, đỉnh đầu, hai bên…' },
  'photos.add': { en: 'Add photos', vi: 'Thêm ảnh' },
  'photos.uploading': { en: 'Uploading…', vi: 'Đang tải ảnh…' },
  'photos.none': { en: 'No photos yet', vi: 'Chưa có ảnh' },
  'photos.delete': { en: 'Delete photo', vi: 'Xoá ảnh' },
  'photos.deleteConfirm': { en: 'Delete this photo? This cannot be undone.', vi: 'Xoá ảnh này? Không khôi phục được.' },

  'note': { en: 'Notes', vi: 'Ghi chú tình trạng' },
  'save': { en: 'Save report', vi: 'Lưu báo cáo' },
  'saved': { en: 'Report saved.', vi: 'Đã lưu báo cáo.' },
  'close': { en: 'Close', vi: 'Đóng' },
  'loading': { en: 'Loading report…', vi: 'Đang tải báo cáo…' },

  'col.report': { en: 'Report', vi: 'Báo cáo' },
  'action.open': { en: 'Report', vi: 'Báo cáo' },
  'action.add': { en: 'Add report', vi: 'Ghi báo cáo' },
  'cell.photos': { en: '{n} photos', vi: '{n} ảnh' },

  'progress.title': { en: 'Condition over sessions', vi: 'Tiến triển tình trạng' },
  'progress.desc': {
    en: 'Each index is the average of the zones measured that session. Arrow compares with the previous report.',
    vi: 'Mỗi chỉ số là trung bình các vùng đã đo trong buổi đó. Mũi tên so với báo cáo liền trước.',
  },
  'progress.session': { en: 'Session', vi: 'Buổi' },
  'progress.overall': { en: 'Overall', vi: 'Điểm tổng' },
  'progress.photos': { en: 'Photos', vi: 'Ảnh' },
  'progress.empty': { en: 'No condition reports yet', vi: 'Chưa có báo cáo tình trạng nào' },
  'progress.emptyBody': {
    en: 'After each check-in, open "Add report" on the session row to record photos and scan scores.',
    vi: 'Sau mỗi lần trừ buổi, bấm "Ghi báo cáo" ở dòng buổi đó để lưu ảnh và điểm soi.',
  },
})
