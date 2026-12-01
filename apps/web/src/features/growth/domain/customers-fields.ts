// Tự sinh từ mảng trường của plugin 10X (main.js) — giữ nguyên nhãn/lựa chọn/hướng dẫn.
import type { FieldDef } from '../lib/fields'

export const CUSTOMER_FIELDS: FieldDef[] = [
 {
  "key": "fullName",
  "label": "Họ tên",
  "type": "text",
  "essential": true,
  "section": "Định danh",
  "aliases": [
   "ho ten",
   "ten khach",
   "name",
   "khach hang"
  ],
  "guide": {
   "meaning": "Tên thật của khách để nhân viên nhận ra hồ sơ.",
   "who": "Nhân viên tư vấn phụ trách khách.",
   "how": "Gõ đầy đủ họ tên, có dấu.",
   "example": "Nguyễn Văn Minh",
   "source": "Hợp đồng tư vấn / Zalo khách.",
   "valid": "Không bắt buộc nếu có tên ẩn danh.",
   "warn": "Thiếu cả họ tên lẫn tên ẩn danh thì không lưu được."
  }
 },
 {
  "key": "anonymousName",
  "label": "Tên ẩn danh",
  "type": "text",
  "essential": true,
  "section": "Định danh",
  "aliases": [
   "an danh",
   "ma an danh"
  ],
  "placeholder": "KH-NƠI-TÊN GỌI-LOẠI DN, ví dụ KH-NĐ-MINH-SME",
  "guide": {
   "meaning": "Tên dùng trong báo cáo, xuất tệp và gửi AI thay cho họ tên thật.",
   "who": "Người nhập hồ sơ — hoặc bấm ✨ Gợi ý tên theo quy ước để máy ghép sẵn từ Họ tên, Địa điểm doanh nghiệp, Gói giải pháp quan tâm, rồi kiểm và bấm Dùng tên này.",
   "how": "4 phần nối bằng gạch ngang: KH-[NƠI]-[TÊN GỌI]-[LOẠI DN]. ① KH: giữ nguyên. ② NƠI: chữ viết tắt tỉnh/thành nơi doanh nghiệp đặt trụ sở, viết HOA (NĐ = Nam Định, TB = Thái Bình, HN = Hà Nội). Hai tỉnh trùng chữ thì thêm một chữ cho tỉnh sau (Hà Nam = HNA). ③ TÊN GỌI: chỉ tên gọi của khách — không họ, không tên đệm — viết HOA, không dấu (Minh → MINH). ④ LOẠI DN: SME = doanh nghiệp nhỏ; loại khác thì cả nhóm thống nhất chữ viết tắt trước rồi mới dùng. ⑤ TRÙNG: hồ sơ khác đã có đúng tên này thì thêm số cuối: KH-NĐ-MINH-SME-2.",
   "example": "KH-NĐ-MINH-SME (anh Minh, doanh nghiệp nhỏ ở Nam Định)",
   "source": "Bảng chữ viết tắt nội bộ của Tony Hoang.",
   "valid": "Đủ 4 phần, chữ HOA, không trùng hồ sơ khác.",
   "warn": "Không dùng họ tên đầy đủ hay số điện thoại — tên này được gửi cho AI. Để trống thì báo cáo hiện họ tên thật."
  }
 },
 {
  "key": "ownerPhotos",
  "label": "Ảnh chủ doanh nghiệp (nếu có)",
  "type": "files",
  "accept": "image/*",
  "section": "Định danh",
  "maxFiles": 2,
  "filePrefix": "gia-chu",
  "guide": {
   "meaning": "Ảnh chân dung giúp nhân viên nhận ra khách khi gặp lại. Không bắt buộc.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm “Tải ảnh lên”, chọn 1–2 ảnh từ máy. Bấm vào ảnh để mở to, bấm × để bỏ ảnh.",
   "example": "Ảnh chụp chung lúc khảo sát doanh nghiệp",
   "source": "Ảnh khách gửi qua Zalo / ảnh chụp khi gặp.",
   "valid": "Tệp ảnh JPG, PNG, WEBP hoặc HEIC; tối đa 2 ảnh.",
   "warn": "Chỉ tải khi khách đồng ý. Ảnh nằm trong vault, KHÔNG gửi AI, KHÔNG đi theo tệp xuất Excel/CSV."
  }
 },
 {
  "key": "phone",
  "label": "Số điện thoại",
  "type": "text",
  "section": "Định danh",
  "aliases": [
   "sdt",
   "dien thoai",
   "phone",
   "so dien thoai"
  ],
  "guide": {
   "meaning": "Dùng để liên hệ và phát hiện trùng. KHÔNG phải mã định danh.",
   "who": "Nhân viên tư vấn.",
   "how": "Chỉ nhập khi khách đồng ý lưu.",
   "example": "0912 345 678",
   "source": "Phiếu đăng ký / Zalo.",
   "valid": "9–11 chữ số.",
   "warn": "Có số mà chưa đánh dấu đồng ý → cảnh báo."
  }
 },
 {
  "key": "phoneConsent",
  "label": "Khách đồng ý lưu số điện thoại",
  "type": "bool",
  "section": "Định danh",
  "aliases": [
   "dong y luu",
   "dong y",
   "dong y luu sdt",
   "consent"
  ],
  "guide": {
   "meaning": "Ghi nhận khách đã cho phép Tony Hoang lưu số điện thoại.",
   "who": "Nhân viên tư vấn.",
   "how": "Tích “Có” sau khi hỏi khách và khách đồng ý.",
   "example": "Có",
   "source": "Lời đồng ý trong Zalo / phiếu đăng ký.",
   "valid": "Có hoặc không.",
   "warn": "Có số điện thoại mà chưa tích ô này thì hệ thống cảnh báo."
  }
 },
 {
  "key": "birthYear",
  "label": "Năm sinh",
  "type": "int",
  "essential": true,
  "section": "Hoàn cảnh",
  "min": 1900,
  "max": 2026,
  "showAge": true,
  "aliases": [
   "nam sinh",
   "sinh nam",
   "birth year"
  ],
  "guide": {
   "meaning": "Hệ thống tự tính tuổi từ năm sinh, sang năm tuổi tự tăng — không phải sửa tay.",
   "who": "Nhân viên tư vấn.",
   "how": "Gõ đủ 4 chữ số năm sinh.",
   "example": "1982",
   "source": "CCCD trên hợp đồng / hỏi trực tiếp.",
   "valid": "4 chữ số, từ 1900 đến năm hiện tại.",
   "warn": "Tuổi = năm hiện tại − năm sinh; chưa trừ theo tháng sinh nên có thể lệch 1 tuổi."
  }
 },
 {
  "key": "ageRange",
  "label": "Tuổi / khoảng tuổi (khi chưa rõ năm sinh)",
  "type": "text",
  "section": "Hoàn cảnh",
  "aliases": [
   "tuoi",
   "do tuoi"
  ],
  "guide": {
   "meaning": "Dùng khi khách chỉ cho biết khoảng tuổi. Đã có năm sinh thì bỏ trống ô này.",
   "who": "Nhân viên tư vấn.",
   "how": "Ghi tuổi hoặc khoảng.",
   "example": "44 hoặc 40–45",
   "source": "Hồ sơ khách / hỏi trực tiếp.",
   "valid": "Chữ hoặc số.",
   "warn": "Tuổi viết ở đây đứng yên theo thời gian — năm sau sẽ cũ."
  }
 },
 {
  "key": "occupation",
  "label": "Vai trò trong doanh nghiệp",
  "type": "choice",
  "section": "Hoàn cảnh",
  "aliases": [
   "nghe nghiep",
   "cong viec"
  ],
  "choices": [
   "Chủ doanh nghiệp",
   "Chủ hộ kinh doanh",
   "Đồng sáng lập",
   "Giám đốc điều hành (CEO thuê)",
   "Chủ phòng khám / spa",
   "Chủ trung tâm đào tạo",
   "Việt kiều về đầu tư",
   "Thế hệ F2 tiếp quản"
  ],
  "guide": {
   "meaning": "Vai trò ảnh hưởng tới quyền quyết định, thời gian dành cho dự án, khả năng chi trả.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm chọn một vai trò gần nhất; không có thì bấm “+ Khác…” và gõ.",
   "example": "Chủ doanh nghiệp",
   "source": "Trao đổi với khách / Zalo.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Ghi vai trò chính của người quyết định, không ghi chức danh dài."
  }
 },
 {
  "key": "residenceArea",
  "label": "Nơi đang ở",
  "type": "text",
  "section": "Hoàn cảnh",
  "aliases": [
   "noi o",
   "dia chi"
  ],
  "placeholder": "Ví dụ: Hà Nội, hay đi lại giữa các chi nhánh",
  "guide": {
   "meaning": "Nơi chủ doanh nghiệp đang sống hằng ngày — khác nơi đặt doanh nghiệp thì chủ thường quản lý từ xa, cần báo cáo tự động.",
   "who": "Nhân viên tư vấn.",
   "how": "Ghi tỉnh/thành và cách đi lại tới doanh nghiệp nếu biết.",
   "example": "Hà Nội (quản lý từ xa)",
   "source": "Trao đổi với khách.",
   "valid": "Chữ.",
   "warn": "Không ghi số nhà, tên đường cụ thể — không cần cho phân tích."
  }
 },
 {
  "key": "landLocation",
  "label": "Địa điểm doanh nghiệp",
  "type": "text",
  "essential": true,
  "section": "Dự án",
  "aliases": [
   "vi tri dat",
   "khu dat",
   "dia diem xay"
  ],
  "guide": {
   "meaning": "Nơi đặt trụ sở / chi nhánh chính — tỉnh lẻ hay thành phố lớn ảnh hưởng mạnh tới nhu cầu.",
   "who": "Nhân viên tư vấn.",
   "how": "Ghi tỉnh/huyện và 'Tỉnh' hoặc 'Ven đô'.",
   "example": "Tỉnh — Nam Định",
   "source": "Giấy phép kinh doanh / trao đổi với khách.",
   "valid": "Chữ.",
   "warn": "Thiếu thì không phân tích được theo khu vực."
  }
 },
 {
  "key": "landWidth",
  "label": "Số nhân sự (người)",
  "type": "number",
  "essential": true,
  "section": "Dự án",
  "min": 0,
  "aliases": [
   "chieu ngang",
   "mat tien",
   "ngang"
  ],
  "guide": {
   "meaning": "Tổng số nhân sự đang làm việc — quyết định quy mô hệ thống và số tài khoản cần dùng.",
   "who": "Nhân viên tư vấn.",
   "how": "Số người, tính cả nhân sự bán thời gian. Có cộng tác viên, đại lý thì ghi thêm ở Ghi chú.",
   "example": "40",
   "source": "Bảng lương / báo cáo tài chính / hỏi trực tiếp chủ.",
   "valid": "Số dương.",
   "warn": "Ghi theo bảng lương; số chủ nói khác bảng lương thì ghi cả hai vào Ghi chú."
  }
 },
 {
  "key": "landDepth",
  "label": "Doanh thu bình quân / nhân sự (tỷ)",
  "type": "number",
  "essential": true,
  "section": "Dự án",
  "min": 0,
  "aliases": [
   "chieu sau",
   "chieu dai",
   "sau"
  ],
  "guide": {
   "meaning": "Doanh thu năm chia cho số nhân sự — cho biết năng suất mỗi người.",
   "who": "Nhân viên tư vấn.",
   "how": "Số tỷ, được gõ phẩy thập phân (vd 0,8).",
   "example": "1,5",
   "source": "Bảng lương / báo cáo tài chính / hỏi trực tiếp chủ.",
   "valid": "Số dương.",
   "warn": "Đừng đảo hai ô — ô Số nhân sự là số người, ô này là tỷ đồng mỗi người."
  }
 },
 {
  "key": "landArea",
  "label": "Doanh thu năm (tỷ đồng)",
  "type": "number",
  "essential": true,
  "section": "Dự án",
  "min": 0,
  "aliases": [
   "dien tich dat",
   "dien tich"
  ],
  "guide": {
   "meaning": "Tổng doanh thu năm gần nhất, không phải lợi nhuận.",
   "who": "Nhân viên tư vấn.",
   "how": "Số, đơn vị tỷ đồng. Có số nhân sự và doanh thu/người thì hệ thống hiện tích hai số để đối chiếu, bấm “Dùng số này” nếu khớp.",
   "example": "60",
   "source": "Báo cáo tài chính / lời chủ.",
   "valid": "Số dương.",
   "warn": "Đừng nhập lợi nhuận vào đây. Nhân sự × doanh thu/người chỉ là ước lượng — lấy số trên báo cáo."
  }
 },
 {
  "key": "landShape",
  "label": "Cấu trúc tổ chức",
  "type": "choice",
  "essential": true,
  "section": "Dự án",
  "aliases": [
   "hinh dang dat",
   "hinh dang"
  ],
  "choices": [
   "Phẳng – chủ quản trực tiếp",
   "Theo phòng ban",
   "Đang mở rộng chi nhánh",
   "Đang thu hẹp",
   "Đa ngành",
   "Nhiều cấp quản lý",
   "Chưa rõ ràng"
  ],
  "guide": {
   "meaning": "Cách doanh nghiệp đang tổ chức người và việc. Ảnh hưởng thẳng tới lộ trình triển khai.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm hình gần nhất. Đang mở rộng chi nhánh = đang thêm điểm bán; đang thu hẹp = đang cắt giảm. Không giống hình nào thì “+ Khác…” rồi tả.",
   "example": "Đang mở rộng chi nhánh",
   "source": "Sơ đồ tổ chức / lời chủ.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Chọn theo cách công ty thật sự chạy, không theo sơ đồ trên giấy."
  }
 },
 {
  "key": "landDirection",
  "label": "Kênh bán chính",
  "type": "choice",
  "section": "Dự án",
  "aliases": [
   "huong",
   "huong nha",
   "huong dat"
  ],
  "choices": [
   "Cửa hàng / điểm bán",
   "Bán sỉ – đại lý",
   "Facebook – Zalo",
   "Sàn TMĐT",
   "Website",
   "Telesale",
   "Hội chợ – sự kiện",
   "Khách giới thiệu"
  ],
  "guide": {
   "meaning": "Kênh mang về nhiều doanh thu nhất — ảnh hưởng nơi đặt AI Agent và cách đo kết quả.",
   "who": "Nhân viên tư vấn.",
   "how": "Hỏi chủ: tháng rồi doanh thu đến nhiều nhất từ kênh nào thì chọn kênh đó. Chưa rõ thì để trống.",
   "example": "Website",
   "source": "Báo cáo doanh thu theo kênh / lời chủ.",
   "valid": "Một trong 8 kênh.",
   "warn": "Xem số liệu thật, đừng đoán theo cảm giác."
  }
 },
 {
  "key": "landStatus",
  "label": "Tình trạng quy trình & dữ liệu",
  "type": "choice",
  "section": "Dự án",
  "aliases": [
   "tinh trang dat",
   "phap ly"
  ],
  "choices": [
   "Đã có quy trình, dữ liệu rõ ràng",
   "Có quy trình nhưng còn rời rạc",
   "Đang chuẩn hoá quy trình",
   "Chưa có quy trình, dữ liệu"
  ],
  "guide": {
   "meaning": "Nền tảng đã sẵn sàng để triển khai chưa — quy trình rối thì tiến độ triển khai dễ bị treo.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm chọn; rối ở đâu cụ thể (dữ liệu rải rác, mỗi người một cách làm, chưa có phần mềm…) ghi ở Ghi chú.",
   "example": "Đã có quy trình, dữ liệu rõ ràng",
   "source": "Quan sát thực tế / lời khách.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Cùng bộ chữ với câu A4 của phiếu khảo sát — giữ nguyên để so được."
  }
 },
 {
  "key": "sitePhotos",
  "label": "Ảnh hiện trạng quy trình, báo cáo",
  "type": "files",
  "accept": "image/*",
  "section": "Dự án",
  "maxFiles": 20,
  "filePrefix": "hien-trang",
  "guide": {
   "meaning": "Ảnh chụp màn hình bảng tính, phần mềm, nhóm Zalo đang dùng để chuyên gia tăng trưởng hiểu hiện trạng trước khi khảo sát.",
   "who": "Nhân viên tư vấn / chủ doanh nghiệp gửi.",
   "how": "Bấm “Tải ảnh lên”, chọn nhiều ảnh một lần. Nên có: bảng tính đang dùng, màn hình phần mềm, nhóm Zalo nội bộ, báo cáo doanh thu, sơ đồ quy trình nếu có.",
   "example": "6 ảnh: bảng tính, phần mềm, nhóm Zalo",
   "source": "Ảnh khách gửi qua Zalo / ảnh chụp khi khảo sát.",
   "valid": "Tệp ảnh; tối đa 20 ảnh.",
   "warn": "Ảnh nằm trong vault, KHÔNG gửi AI. Ảnh có số điện thoại, dữ liệu khách thì hỏi khách trước."
  }
 },
 {
  "key": "projectType",
  "label": "Loại hình doanh nghiệp",
  "type": "choice",
  "section": "Dự án",
  "aliases": [
   "loai nha",
   "loai cong trinh"
  ],
  "choices": [
   "AI Agent chăm sóc khách",
   "AI Agent bán hàng",
   "Cửa hàng / chuỗi cửa hàng",
   "Tập đoàn nhiều công ty con",
   "Hộ kinh doanh gia đình",
   "Làng nghề, nghề truyền thống",
   "Tái cấu trúc doanh nghiệp cũ"
  ],
  "guide": {
   "meaning": "Gói giải pháp khách quan tâm nhất. Cũng là phần GÓI trong tên ẩn danh.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm chọn; không có thì “+ Khác…” rồi gõ.",
   "example": "AI Agent chăm sóc khách",
   "source": "Trao đổi với khách.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Chỉ doanh nghiệp nhỏ có mã viết tắt đã chốt (SME); loại khác thì nhóm thống nhất mã trước khi đặt tên ẩn danh."
  }
 },
 {
  "key": "numberOfFloors",
  "label": "Số phòng ban",
  "type": "int",
  "essential": true,
  "section": "Dự án",
  "min": 0,
  "max": 10,
  "aliases": [
   "so tang",
   "tang"
  ],
  "guide": {
   "meaning": "Số phòng ban đang có trong doanh nghiệp.",
   "who": "Nhân viên tư vấn.",
   "how": "Số nguyên. Có bộ phận thuê ngoài thì ghi ở Ghi chú.",
   "example": "1",
   "source": "Trao đổi với khách.",
   "valid": "Từ 0 đến 10.",
   "warn": "Ghi số khách MUỐN, không phải số chuyên gia đề xuất."
  }
 },
 {
  "key": "numberOfBedrooms",
  "label": "Số quy trình muốn tự động hoá",
  "type": "int",
  "essential": true,
  "section": "Dự án",
  "min": 0,
  "max": 20,
  "aliases": [
   "phong ngu",
   "so phong ngu"
  ],
  "guide": {
   "meaning": "Số quy trình khách muốn tự động hoá.",
   "who": "Nhân viên tư vấn.",
   "how": "Số nguyên, tính cả quy trình nhỏ lặp lại hằng ngày (nhắn tin, báo cáo…).",
   "example": "4",
   "source": "Trao đổi với khách.",
   "valid": "Từ 0 đến 20.",
   "warn": "Việc làm một lần, không lặp lại thì không tính."
  }
 },
 {
  "key": "householdMembers",
  "label": "Số nhân sự sẽ dùng hệ thống",
  "type": "int",
  "section": "Dự án",
  "min": 0,
  "aliases": [
   "so nguoi",
   "thanh vien"
  ],
  "guide": {
   "meaning": "Số nhân sự sẽ dùng hệ thống thường xuyên.",
   "who": "Nhân viên tư vấn.",
   "how": "Số nguyên; cộng tác viên chỉ dùng thỉnh thoảng thì ghi rõ ở “Ai sẽ sử dụng”.",
   "example": "5",
   "source": "Trao đổi với khách.",
   "valid": "Số không âm.",
   "warn": "Đếm người dùng thật, không đếm người chỉ xem báo cáo."
  }
 },
 {
  "key": "intendedUsers",
  "label": "Ai sẽ sử dụng",
  "type": "multichoice",
  "section": "Dự án",
  "aliases": [
   "nguoi su dung",
   "xay cho ai"
  ],
  "choices": [
   "Chủ doanh nghiệp",
   "Đội marketing",
   "Quản lý cấp trung",
   "Đội bán hàng",
   "Toàn công ty",
   "Nhân sự lớn tuổi, ngại công nghệ",
   "Cộng tác viên, đại lý"
  ],
  "guide": {
   "meaning": "Hệ thống làm cho ai dùng — yếu tố mạnh nhất để tìm đặc điểm chung của khách Top ở Bước 4.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm chọn NHIỀU nhóm cùng lúc; thiếu thì “+ Khác…” rồi gõ.",
   "example": "Đội bán hàng + Nhân sự lớn tuổi, ngại công nghệ",
   "source": "Trao đổi với khách / phiếu khảo sát.",
   "valid": "Một hoặc nhiều lựa chọn.",
   "warn": "Nội dung này được gửi AI (không kèm họ tên) khi phân tích Top."
  }
 },
 {
  "key": "constructionTimeline",
  "label": "Thời điểm dự kiến triển khai",
  "type": "choice",
  "essential": true,
  "section": "Dự án",
  "aliases": [
   "thoi diem xay",
   "khi nao xay"
  ],
  "choices": [
   "Dưới 3 tháng",
   "3–6 tháng",
   "6–12 tháng",
   "Trên 12 tháng",
   "Chưa xác định"
  ],
  "guide": {
   "meaning": "Bao lâu nữa khách muốn bắt đầu triển khai — tính từ ngày trao đổi.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm chọn khoảng gần nhất; có ngày cụ thể thì “+ Khác…” và gõ (vd. “Sau Tết 2027”).",
   "example": "3–6 tháng",
   "source": "Trao đổi với khách.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Khoảng thời gian đứng yên theo ngày ghi — xem kèm Ngày liên hệ đầu tiên."
  }
 },
 {
  "key": "constructionBudget",
  "label": "Ngân sách đầu tư công nghệ – AI (của doanh nghiệp)",
  "type": "money",
  "essential": true,
  "section": "Dự án",
  "min": 0,
  "aliases": [
   "ngan sach",
   "ngan sach xay"
  ],
  "guide": {
   "meaning": "Tiền doanh nghiệp dự kiến chi cho công nghệ – AI. Không phải phí tư vấn, không phải doanh thu Tony Hoang.",
   "who": "Nhân viên tư vấn.",
   "how": "Số VND. Được gõ '450 triệu' hoặc '450.000.000'.",
   "example": "450 triệu",
   "source": "Trao đổi với khách.",
   "valid": "Số không âm.",
   "warn": "Hệ thống KHÔNG BAO GIỜ cộng số này vào doanh thu hay đóng góp kinh tế."
  }
 },
 {
  "key": "decisionRole",
  "label": "Vai trò quyết định",
  "type": "select",
  "essential": true,
  "section": "Dự án",
  "options": [
   {
    "value": "quyet-dinh",
    "label": "Người quyết định"
   },
   {
    "value": "dong-quyet-dinh",
    "label": "Đồng quyết định"
   },
   {
    "value": "anh-huong",
    "label": "Người ảnh hưởng"
   },
   {
    "value": "khong-ro",
    "label": "Chưa rõ"
   }
  ],
  "aliases": [
   "vai tro",
   "quyen quyet dinh"
  ],
  "guide": {
   "meaning": "Người đang làm việc với Tony Hoang có quyền chốt hợp đồng không.",
   "who": "Nhân viên tư vấn.",
   "how": "Chọn trong danh sách. Hai đồng sáng lập cùng chốt = Đồng quyết định; trưởng phòng tìm hiểu giúp chủ = Người ảnh hưởng.",
   "example": "Người quyết định",
   "source": "Hỏi trực tiếp: “Ai sẽ là người chốt lộ trình triển khai?”.",
   "valid": "Một lựa chọn.",
   "warn": "Đừng mặc định người gọi điện là người quyết định."
  }
 },
 {
  "key": "designProblem",
  "label": "Vấn đề tăng trưởng cần giải",
  "type": "longtext",
  "essential": true,
  "section": "Dự án",
  "aliases": [
   "van de",
   "van de thiet ke"
  ],
  "guide": {
   "meaning": "Bài toán vận hành – tăng trưởng khách đang vướng.",
   "who": "Nhân viên tư vấn.",
   "how": "Ghi bằng lời của khách nếu được.",
   "example": "Đã thử 3 phần mềm nhưng nhân viên không dùng, chủ vẫn ôm việc",
   "source": "Cuộc gọi đầu / phiếu khảo sát.",
   "valid": "Chữ.",
   "warn": "Đây là đầu vào quan trọng cho Bước 4."
  }
 },
 {
  "key": "acquisitionSource",
  "label": "Nguồn khách",
  "type": "choice",
  "essential": true,
  "section": "Hành trình",
  "aliases": [
   "nguon",
   "nguon khach",
   "kenh"
  ],
  "choices": [
   "Người quen giới thiệu",
   "Khách cũ giới thiệu",
   "Facebook",
   "TikTok",
   "YouTube",
   "Google",
   "Zalo",
   "Sự kiện / hội thảo",
   "Thấy dự án Tony Hoang đã làm"
  ],
  "guide": {
   "meaning": "Khách biết Tony Hoang lần đầu qua đâu — dùng để chọn kênh ở Bước 5.",
   "who": "Nhân viên tư vấn.",
   "how": "Bấm chọn; hỏi khách “Anh/chị biết Tony Hoang từ đâu?”. Không có thì “+ Khác…”.",
   "example": "Người quen giới thiệu",
   "source": "Lời khách / tin nhắn đầu tiên.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Ghi nguồn LẦN ĐẦU, không ghi kênh khách liên hệ sau cùng."
  }
 },
 {
  "key": "initialContactDate",
  "label": "Ngày liên hệ đầu tiên",
  "type": "date",
  "section": "Hành trình",
  "aliases": [
   "ngay lien he"
  ],
  "guide": {
   "meaning": "Ngày khách nhắn / gọi Tony Hoang lần đầu — tính độ dài hành trình mua.",
   "who": "Nhân viên tư vấn.",
   "how": "Chọn ngày trên lịch.",
   "example": "15/09/2026",
   "source": "Tin nhắn đầu tiên trên Zalo / Facebook.",
   "valid": "Ngày không ở tương lai.",
   "warn": "Không phải ngày ký hợp đồng."
  }
 },
 {
  "key": "contractStatus",
  "label": "Tình trạng hợp đồng (tóm tắt)",
  "type": "select",
  "section": "Hành trình",
  "options": [
   {
    "value": "chua-ky",
    "label": "Chưa ký"
   },
   {
    "value": "da-ky",
    "label": "Đã ký"
   },
   {
    "value": "dang-thuc-hien",
    "label": "Đang thực hiện"
   },
   {
    "value": "hoan-thanh",
    "label": "Hoàn thành"
   },
   {
    "value": "huy",
    "label": "Huỷ"
   }
  ],
  "guide": {
   "meaning": "Tóm tắt nhanh để lọc danh sách. Số tiền và chi tiết nằm ở hợp đồng (Bước 1 → Hợp đồng và thanh toán).",
   "who": "Nhân viên tư vấn.",
   "how": "Chọn trong danh sách. Chọn Đã ký / Đang thực hiện / Hoàn thành thì hiện ô tải bản scan hợp đồng.",
   "example": "Đã ký",
   "source": "Hợp đồng tư vấn.",
   "valid": "Một lựa chọn.",
   "warn": "Có hợp đồng ở Bước 3 thì giữ hai nơi khớp nhau."
  }
 },
 {
  "key": "contractScans",
  "label": "Bản scan hợp đồng đã ký",
  "type": "files",
  "accept": ".pdf,application/pdf,image/*",
  "maxFiles": 10,
  "filePrefix": "hop-dong",
  "section": "Hành trình",
  "showIf": {
   "key": "contractStatus",
   "oneOf": [
    "da-ky",
    "dang-thuc-hien",
    "hoan-thanh"
   ]
  },
  "guide": {
   "meaning": "Bản chụp / scan hợp đồng có chữ ký hai bên — bằng chứng cho số liệu hợp đồng (Bước 1) và xếp hạng (Bước 3).",
   "who": "Nhân viên tư vấn / kế toán.",
   "how": "Bấm “Tải tệp lên”, chọn tệp PDF scan (hoặc ảnh chụp từng trang). Có phụ lục thì tải thêm. Bấm tên tệp để mở.",
   "example": "Hop-dong-TONYHOANG-ky-15-10-2026.pdf",
   "source": "Bản gốc đã ký.",
   "valid": "PDF hoặc ảnh; tối đa 10 tệp.",
   "warn": "Hợp đồng có thông tin cá nhân và số tiền — nằm trong vault, KHÔNG gửi AI, KHÔNG đi theo tệp xuất."
  }
 },
 {
  "key": "surveyStatus",
  "label": "Trạng thái khảo sát",
  "type": "select",
  "section": "Hành trình",
  "options": [
   {
    "value": "chua-bat-dau",
    "label": "Chưa bắt đầu"
   },
   {
    "value": "dang-thuc-hien",
    "label": "Đang thực hiện"
   },
   {
    "value": "hoan-thanh",
    "label": "Hoàn thành"
   }
  ],
  "guide": {
   "meaning": "Phiếu khảo sát A–G của khách đã làm tới đâu.",
   "who": "Hệ thống tự đổi khi làm phiếu; người nhập sửa nếu cần.",
   "how": "Chọn trong danh sách.",
   "example": "Hoàn thành",
   "source": "Mục Khảo sát của hồ sơ.",
   "valid": "Một lựa chọn.",
   "warn": "Đặt “Hoàn thành” khi phiếu chưa đủ thì Bước 2 tính sai tiến độ."
  }
 },
 {
  "key": "interviewStatus",
  "label": "Trạng thái phỏng vấn",
  "type": "select",
  "section": "Hành trình",
  "options": [
   {
    "value": "chua-bat-dau",
    "label": "Chưa bắt đầu"
   },
   {
    "value": "dang-thuc-hien",
    "label": "Đang thực hiện"
   },
   {
    "value": "hoan-thanh",
    "label": "Hoàn thành"
   }
  ],
  "guide": {
   "meaning": "Buổi phỏng vấn 45 phút đã làm tới đâu.",
   "who": "Hệ thống tự đổi khi phỏng vấn; người nhập sửa nếu cần.",
   "how": "Chọn trong danh sách.",
   "example": "Đang thực hiện",
   "source": "Mục Phỏng vấn 45′ của hồ sơ.",
   "valid": "Một lựa chọn.",
   "warn": "Chỉ “Hoàn thành” khi đã ghi đủ nguyên văn các phần."
  }
 },
 {
  "key": "assignedStaff",
  "label": "Nhân viên phụ trách",
  "type": "choice",
  "choicesFromRecords": true,
  "section": "Hành trình",
  "aliases": [
   "nhan vien",
   "phu trach"
  ],
  "guide": {
   "meaning": "Người chăm sóc khách này.",
   "who": "Quản lý / nhân viên tư vấn.",
   "how": "Bấm chọn tên đã có (lấy từ các hồ sơ khác); người mới thì “+ Khác…” rồi gõ tên — lần sau tên đó tự hiện thành lựa chọn.",
   "example": "Trang",
   "source": "Phân công nội bộ.",
   "valid": "Một tên.",
   "warn": "Gõ thống nhất một kiểu tên cho mỗi người, đừng lúc “Trang” lúc “chị Trang”."
  }
 },
 {
  "key": "notes",
  "label": "Ghi chú",
  "type": "longtext",
  "section": "Hành trình",
  "aliases": [
   "ghi chu"
  ],
  "guide": {
   "meaning": "Điều quan trọng chưa có ô riêng: quy trình vướng ở đâu, phần mềm đang dùng, mong muốn đặc biệt…",
   "who": "Ai đang làm hồ sơ.",
   "how": "Viết tự do, mỗi ý một dòng.",
   "example": "Đang dùng KiotViet + Excel. Muốn giữ đội chăm sóc khách hiện tại.",
   "source": "Trao đổi với khách.",
   "valid": "Chữ.",
   "warn": "Không ghi số CCCD, số tài khoản, mật khẩu."
  }
 }
]

export const CONTRACT_FIELDS: FieldDef[] = [
 {
  "key": "customerId",
  "label": "Khách hàng",
  "type": "ref",
  "refKind": "customer",
  "required": true,
  "essential": true,
  "aliases": [
   "ma khach",
   "customerid",
   "khach hang"
  ]
 },
 {
  "key": "contractDate",
  "label": "Ngày ký",
  "type": "date",
  "essential": true,
  "aliases": [
   "ngay ky"
  ],
  "guide": {
   "meaning": "Ngày ký hợp đồng — quyết định hợp đồng thuộc kỳ phân tích nào.",
   "who": "Kế toán.",
   "how": "Chọn ngày.",
   "example": "2026-03-15",
   "source": "Bản hợp đồng đã ký.",
   "valid": "Ngày hợp lệ.",
   "warn": "Thiếu ngày ký thì hợp đồng không được tính vào kỳ nào."
  }
 },
 {
  "key": "serviceType",
  "label": "Dịch vụ",
  "type": "choice",
  "essential": true,
  "choicesFromRecords": true,
  "choices": [
   "Freedom Builders Elite Coaching (1 năm)",
   "Phát triển phần mềm / app theo yêu cầu",
   "Tư vấn & triển khai AI Agent"
  ],
  "aliases": [
   "dich vu",
   "chuong trinh"
  ],
  "guide": {
   "meaning": "Chương trình hoặc dịch vụ khách mua trong hợp đồng này.",
   "who": "Người nhập hợp đồng.",
   "how": "Bấm chọn; dịch vụ mới thì bấm “+ Khác…” rồi gõ — lần sau tên đó tự hiện thành lựa chọn.",
   "example": "Freedom Builders Elite Coaching (1 năm)",
   "source": "Hợp đồng / hoá đơn.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Gõ thống nhất một tên cho mỗi chương trình."
  }
 },
 {
  "key": "sellerEntity",
  "label": "Công ty ký (bên bán)",
  "type": "choice",
  "essential": true,
  "choicesFromRecords": true,
  "choices": [
   "Rocket Global Technology",
   "Freedom Builders"
  ],
  "aliases": [
   "ben ban",
   "cong ty ky",
   "phap nhan"
  ],
  "guide": {
   "meaning": "Công ty của Tony đứng tên ký hợp đồng này — để tách doanh thu theo từng công ty.",
   "who": "Người nhập hợp đồng.",
   "how": "Bấm chọn; công ty mới thì bấm “+ Khác…” rồi gõ — lần sau tự hiện thành lựa chọn.",
   "example": "Rocket Global Technology",
   "source": "Trang đầu hợp đồng — mục Bên B / Bên bán.",
   "valid": "Một lựa chọn hoặc chữ tự gõ.",
   "warn": "Ghi đúng tên công ty trên hợp đồng, không ghi tên người."
  }
 },
 {
  "key": "contractStatus",
  "label": "Trạng thái",
  "type": "select",
  "essential": true,
  "options": [
   {
    "value": "nhap",
    "label": "Nháp / chưa ký"
   },
   {
    "value": "da-ky",
    "label": "Đã ký"
   },
   {
    "value": "dang-thuc-hien",
    "label": "Đang thực hiện"
   },
   {
    "value": "hoan-thanh",
    "label": "Hoàn thành"
   },
   {
    "value": "tam-dung",
    "label": "Tạm dừng"
   },
   {
    "value": "huy",
    "label": "Huỷ"
   }
  ],
  "aliases": [
   "trang thai"
  ]
 },
 {
  "key": "signedDesignFee",
  "label": "Phí tư vấn đã ký",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "phi thiet ke",
   "gia tri hop dong"
  ],
  "guide": {
   "meaning": "Phí tư vấn ghi trên hợp đồng Tony Hoang (trước giảm trừ).",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Hợp đồng tư vấn.",
   "valid": "Số không âm.",
   "warn": "Không phải ngân sách đầu tư công nghệ – AI của doanh nghiệp."
  }
 },
 {
  "key": "discounts",
  "label": "Giảm trừ",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "giam tru",
   "chiet khau"
  ],
  "guide": {
   "meaning": "Tổng giảm giá/chiết khấu trên phí tư vấn.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Phụ lục hợp đồng.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "refunds",
  "label": "Hoàn tiền",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "hoan tien"
  ],
  "guide": {
   "meaning": "Tiền đã hoàn cho khách.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Chứng từ chi.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "recognizedRevenue",
  "label": "Doanh thu ghi nhận",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "doanh thu"
  ],
  "guide": {
   "meaning": "Phần phí tư vấn đã ghi nhận doanh thu theo tiến độ bàn giao.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Sổ kế toán.",
   "valid": "Số không âm.",
   "warn": "Khác tiền thực thu và khác phí đã ký."
  }
 },
 {
  "key": "amountDue",
  "label": "Tiền đến hạn (tổng)",
  "type": "money",
  "min": 0,
  "aliases": [
   "den han"
  ],
  "guide": {
   "meaning": "Tổng tiền khách phải trả tới nay. Nếu nhập lịch thanh toán thì hệ thống tự cộng.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Hợp đồng / lịch thanh toán.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "amountCollected",
  "label": "Tiền thực thu (tổng)",
  "type": "money",
  "min": 0,
  "aliases": [
   "thuc thu",
   "da thu"
  ],
  "guide": {
   "meaning": "Tiền đã thực sự về tài khoản. Nếu nhập lịch thanh toán thì hệ thống tự cộng.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Sao kê / phiếu thu.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "directDesignCost",
  "label": "Chi phí tư vấn – triển khai trực tiếp",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "chi phi truc tiep",
   "chi phi thiet ke"
  ],
  "guide": {
   "meaning": "Chi phí nhân sự/thuê ngoài để tư vấn và triển khai dự án này.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Bảng phân bổ giờ công.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "additionalServiceCost",
  "label": "Chi phí phục vụ bổ sung",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "chi phi bo sung",
   "phuc vu bo sung"
  ],
  "guide": {
   "meaning": "Chi phí phát sinh: sửa nhiều lần, đi lại, khảo sát thêm, chạy thử thêm.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Bảng chi phí dự án.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "acquisitionCostAllocated",
  "label": "Chi phí Marketing phân bổ",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "chi phi marketing"
  ],
  "guide": {
   "meaning": "Phần chi phí marketing phân bổ cho hợp đồng này.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Báo cáo marketing.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "salesCostAllocated",
  "label": "Chi phí Sales phân bổ",
  "type": "money",
  "essential": true,
  "min": 0,
  "aliases": [
   "chi phi sales",
   "chi phi ban hang"
  ],
  "guide": {
   "meaning": "Phần chi phí bán hàng (hoa hồng, thời gian tư vấn) phân bổ cho hợp đồng.",
   "who": "Kế toán / quản lý dự án.",
   "how": "Số VND, gõ được '45 triệu'.",
   "example": "45.000.000",
   "source": "Bảng hoa hồng / giờ tư vấn.",
   "valid": "Số không âm.",
   "warn": "Để trống = chưa có dữ liệu. Không có khoản này thì nhập 0."
  }
 },
 {
  "key": "deliveryStatus",
  "label": "Tình trạng bàn giao",
  "type": "text",
  "aliases": [
   "ban giao"
  ]
 },
 {
  "key": "completionDate",
  "label": "Ngày hoàn thành",
  "type": "date",
  "aliases": [
   "ngay hoan thanh"
  ]
 },
 {
  "key": "satisfactionScore",
  "label": "Điểm hài lòng (0–10)",
  "type": "score",
  "essential": true,
  "min": 0,
  "max": 10,
  "aliases": [
   "hai long",
   "diem hai long"
  ],
  "guide": {
   "meaning": "Mức hài lòng của khách sau bàn giao.",
   "who": "Người phụ trách chăm sóc sau bán.",
   "how": "0–10.",
   "example": "9",
   "source": "Phiếu khảo sát mục F / cuộc gọi.",
   "valid": "0–10.",
   "warn": "Thiếu thì tiêu chí 'Kết quả và sự hài lòng' không chấm được."
  }
 },
 {
  "key": "verifiedReferrals",
  "label": "Số giới thiệu đã xác minh",
  "type": "int",
  "essential": true,
  "min": 0,
  "aliases": [
   "gioi thieu"
  ],
  "guide": {
   "meaning": "Số khách mới đến do khách này giới thiệu VÀ đã kiểm chứng.",
   "who": "Sales.",
   "how": "Số nguyên.",
   "example": "2",
   "source": "Lead có nguồn 'giới thiệu' ghi tên khách.",
   "valid": "≥ 0.",
   "warn": "Không tính lời hứa giới thiệu."
  }
 },
 {
  "key": "complaints",
  "label": "Số khiếu nại",
  "type": "int",
  "min": 0,
  "aliases": [
   "khieu nai"
  ]
 },
 {
  "key": "latePayments",
  "label": "Số lần thanh toán trễ",
  "type": "int",
  "essential": true,
  "min": 0,
  "aliases": [
   "tre han",
   "thanh toan tre"
  ],
  "guide": {
   "meaning": "Dùng chấm 'Thanh toán đúng hạn' khi chưa có lịch thanh toán chi tiết.",
   "who": "Kế toán.",
   "how": "Số nguyên.",
   "example": "0",
   "source": "Sổ công nợ.",
   "valid": "≥ 0.",
   "warn": "Có lịch thanh toán thì hệ thống ưu tiên tính từ lịch."
  }
 },
 {
  "key": "notes",
  "label": "Ghi chú",
  "type": "longtext",
  "aliases": [
   "ghi chu"
  ]
 }
]

