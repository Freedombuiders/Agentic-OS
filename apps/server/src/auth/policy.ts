// Việc nào chỉ quản trị làm được. Thành viên (member) gọi vào đây nhận 403 {code:"admin_only"}.
// Nguyên tắc: khoá/token/thông tin đăng nhập, tiền, cài đặt hệ thống/kết nối, liên kết bot hoặc tạo khoá Bot API,
// xoá hàng loạt → chỉ quản trị. Việc hằng ngày (CRM, chăm sóc Zalo, nội dung, kho kiến thức, Dream 100, job studio,
// mission control, agent tasks, khung GenBot) mở cho thành viên.

export interface AdminRule {
  /** 'ALL' = mọi phương thức (kể cả GET); 'WRITE' = chỉ POST/PUT/PATCH/DELETE. */
  methods: 'ALL' | 'WRITE';
  pattern: RegExp;
  why: string;
}

export const ADMIN_ONLY: AdminRule[] = [
  { methods: 'WRITE', pattern: /^\/api\/commerce\/(channels\/[^/]+$|demo$)/, why: '[BW] Kênh bán: lưu/xoá khoá API sàn; nạp/xoá dữ liệu mẫu.' },
  { methods: 'WRITE', pattern: /^\/api\/zalo-oa\/config$/, why: '[BW] Zalo OA: lưu/xoá khoá và token OA.' },
  { methods: 'ALL', pattern: /^\/api\/connections(\/|$)/, why: 'Kết nối dịch vụ: lưu/đọc khoá API, token, đăng nhập dịch vụ.' },
  { methods: 'ALL', pattern: /^\/api\/composio(\/|$)/, why: 'Composio: khoá API và tài khoản mạng xã hội đã nối.' },
  { methods: 'ALL', pattern: /^\/api\/(ke-toan|accounting)(\/|$)/, why: 'Phòng Kế toán: sổ thu chi, công nợ, tiền.' },
  { methods: 'ALL', pattern: /^\/api\/daily-ops(\/|$)/, why: 'Daily Ops: dữ liệu báo cáo hằng ngày của nhân sự, token bot Telegram.' },
  { methods: 'ALL', pattern: /^\/api\/subscriptions(\/|$)/, why: 'Gói đăng ký: chi phí và thanh toán.' },
  { methods: 'ALL', pattern: /^\/api\/passcodes(\/|$)/, why: 'Mã đăng nhập: tạo/sửa/xoá mã cho người khác vào hệ thống.' },
  { methods: 'ALL', pattern: /^\/api\/mcp-link(\/|$)/, why: 'Liên kết MCP với GenBot: tạo/đăng ký khoá Bearer.' },
  { methods: 'WRITE', pattern: /^\/api\/genbot\/bots\/[^/]+\/link$/, why: 'Liên kết bot GenBot: tạo/thay khoá Bot API.' },
  { methods: 'WRITE', pattern: /^\/api\/genbot\/open$/, why: 'Mở app GenBot trên máy chủ.' },
  { methods: 'WRITE', pattern: /^\/api\/genbot\/routines$/, why: 'Tạo lịch chạy bot (chạy việc định kỳ nhân danh chủ).' },
  { methods: 'WRITE', pattern: /^\/api\/genbot\/routines\/[^/]+$/, why: 'Sửa/xoá lịch chạy bot. (Chạy ngay và huỷ lượt chạy vẫn mở cho thành viên.)' },
  { methods: 'WRITE', pattern: /^\/api\/marketing\/connection$/, why: 'Kết nối Rocket AI: lưu/xoá token.' },
  { methods: 'WRITE', pattern: /^\/api\/marketing\/ads\/(actions(\/|$)|agent\/|accounts\/[^/]+\/agent$)/, why: 'Quảng cáo Meta: tắt/bật, đổi ngân sách (tiền thật) và cấu hình agent.' },
  { methods: 'WRITE', pattern: /^\/api\/marketing\/workspace\/vieneu-key$/, why: 'Khoá giọng VieNeu.' },
  { methods: 'ALL', pattern: /^\/api\/(?:pancake|care-agents)(\/|$)/, why: 'Pancake: token của page và URL webhook có mã bí mật.' },
  { methods: 'WRITE', pattern: /^\/api\/zalo\/accounts\/login(\/|$)/, why: 'Đăng nhập tài khoản Zalo (quét QR = giao phiên Zalo cho máy chủ).' },
  { methods: 'WRITE', pattern: /^\/api\/zalo\/accounts\/[^/]+\/logout$/, why: 'Đăng xuất tài khoản Zalo đang nối.' },
  { methods: 'WRITE', pattern: /^\/api\/studio\/(engine\/link|engine\/restart|bots|ghost\/setup)$/, why: 'Studio: liên kết/khởi động lại engine, chọn bot, cài đặt Talking Head Editor (cài phần mềm lên máy).' },
  { methods: 'WRITE', pattern: /^\/api\/flow\/(link|restart)$/, why: 'Flow: liên kết bot và khởi động lại engine.' },
  { methods: 'WRITE', pattern: /^\/api\/jarvis\/(setup|live|ceo)$/, why: 'Jarvis: cài đặt bot, khoá Gemini/GPT Live và SOUL.' },
  { methods: 'WRITE', pattern: /^\/api\/assistant\/default-bot$/, why: '[BW] AI Chat: đổi bot mặc định cho mọi người.' },
  { methods: 'WRITE', pattern: /^\/api\/dream\/(bot|schedule)$/, why: 'Dream 100: bot phụ trách và lịch quét tự động (cài đặt hệ thống).' },
  { methods: 'WRITE', pattern: /^\/api\/brain\/folders(\/|$)/, why: 'Kho kiến thức: thêm/sửa/xoá thư mục gốc trên đĩa của máy chủ.' },
  { methods: 'WRITE', pattern: /^\/api\/(crm\/settings|kane\/settings|learn\/config|memory\/settings)$/, why: 'Cài đặt module (CRM, Kho nội dung, Học từ bài đăng, Bộ nhớ).' },
  { methods: 'WRITE', pattern: /^\/api\/bot-learning\/(routine|proposals\/\d+\/decide)$/, why: 'Vòng tự học: tạo lịch định kỳ trên GenBot và duyệt áp dụng đề xuất lên Brain/MCP.' },
];

export function isAdminOnly(method: string, path: string): AdminRule | null {
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
  for (const r of ADMIN_ONLY) if ((r.methods === 'ALL' || write) && r.pattern.test(path)) return r;
  return null;
}
