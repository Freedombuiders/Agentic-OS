import { createI18n } from '@/lib/i18n'

export const productsI18n = createI18n({
  // Errors & toasts
  'products.errorGeneric': { en: 'Something went wrong.', vi: 'Đã xảy ra lỗi.' },
  'products.coverReady': { en: 'New cover image ready', vi: 'Ảnh bìa mới đã sẵn sàng' },
  'products.coverError': { en: 'Could not create the cover image.', vi: 'Không thể tạo ảnh bìa.' },

  // Statuses
  'products.status.dang-ban': { en: 'On sale', vi: 'Đang bán' },
  'products.status.sap-mo': { en: 'Coming soon', vi: 'Sắp mở bán' },
  'products.status.tam-dung': { en: 'Paused', vi: 'Tạm dừng' },
  'products.status.ngung': { en: 'Discontinued', vi: 'Ngừng bán' },

  // Page header & tiles
  'products.title': { en: 'Products', vi: 'Sản phẩm' },
  'products.description': {
    en: 'Products and services your bots can sell. Each one is a folder of .md files in your second brain.',
    vi: 'Sản phẩm và dịch vụ mà đội bot có thể tư vấn bán hàng. Mỗi sản phẩm là một thư mục tệp .md trong bộ não thứ hai của bạn.',
  },
  'products.btnKnowledge': { en: 'Bot knowledge', vi: 'Kiến thức cho bot' },
  'products.btnOpenFolder': { en: 'Open folder', vi: 'Mở thư mục' },
  'products.btnAdd': { en: 'Add', vi: 'Thêm mới' },
  'products.tile.products': { en: 'Products', vi: 'Sản phẩm' },
  'products.tile.onSale': { en: 'On sale', vi: 'Đang bán' },
  'products.tile.usedByBots': { en: 'Used by bots', vi: 'Bot đang dùng' },
  'products.tile.needAttention': { en: 'Need attention', vi: 'Cần kiểm tra' },

  // Hints & errors
  'products.dirHint': {
    en: '· Edit the .md files in Obsidian or any editor, then come back here to see the changes.',
    vi: '· Sửa các tệp .md bằng Obsidian hoặc trình soạn thảo bất kỳ, rồi quay lại đây để thấy thay đổi.',
  },
  'products.readError': {
    en: 'Could not read: {slugs}. Check the --- block at the top of the file.',
    vi: 'Không thể đọc: {slugs}. Hãy kiểm tra khối --- ở đầu tệp.',
  },

  // Filters & search
  'products.filterAll': { en: 'All ({count})', vi: 'Tất cả ({count})' },
  'products.brand.all': { en: 'All brands', vi: 'Mọi thương hiệu' },
  'products.brand.none': { en: 'No brand', vi: 'Chưa gắn brand' },
  'products.brand.filterAria': { en: 'Filter by brand', vi: 'Lọc theo thương hiệu' },
  'products.brand.pickAria': { en: 'Brand that owns this product', vi: 'Thương hiệu sở hữu sản phẩm' },
  'products.brand.saved': { en: 'Brand saved. Bots now see this product in brand_products.', vi: 'Đã gắn brand. Bot thấy sản phẩm này qua brand_products.' },
  'products.allStatuses': { en: 'All statuses', vi: 'Tất cả trạng thái' },
  'products.searchPlaceholder': { en: 'Search name, description, tags…', vi: 'Tìm theo tên, mô tả, thẻ…' },

  // Card
  'products.card.for': { en: 'For: {audience}', vi: 'Dành cho: {audience}' },
  'products.card.usedByBots': { en: 'Used by bots', vi: 'Bot đang dùng' },

  // Empty states
  'products.emptyTitle': { en: 'No products yet', vi: 'Chưa có sản phẩm nào' },
  'products.emptyDescPrefix': { en: 'Each product is a ', vi: 'Mỗi sản phẩm là một thư mục ' },
  'products.emptyDescMid': {
    en: ' folder in your second brain, with an ',
    vi: ' trong bộ não thứ hai của bạn, gồm tệp ',
  },
  'products.emptyDescSuffix': {
    en: ' file (details and sales copy) and other .md files such as FAQ, objection handling and closing scripts.',
    vi: ' (thông tin chi tiết & nội dung bán hàng) cùng các tệp .md khác như FAQ, xử lý từ chối và kịch bản chốt đơn.',
  },
  'products.emptyAddBtn': { en: 'Add product', vi: 'Thêm sản phẩm' },
  'products.noMatch': { en: 'No products match the filters.', vi: 'Không có sản phẩm nào khớp với bộ lọc.' },

  // Cover
  'products.cover.create': { en: 'Create image', vi: 'Tạo ảnh' },
  'products.cover.drawing': { en: 'Codex is drawing…', vi: 'Codex đang vẽ…' },
  'products.cover.regenerate': { en: 'Regenerate image', vi: 'Tạo lại ảnh' },
  'products.cover.createWithCodex': { en: 'Create image with Codex', vi: 'Tạo ảnh bằng Codex' },
  'products.cover.eta': { en: 'Takes about 30 to 90 seconds.', vi: 'Mất khoảng 30 đến 90 giây.' },
  'products.cover.hintsPlaceholder': {
    en: 'Extra hints for the image (optional)',
    vi: 'Gợi ý thêm cho ảnh bìa (tuỳ chọn)',
  },
  'products.cover.submit': { en: 'Create', vi: 'Tạo' },

  // Create dialog
  'products.create.toast': { en: 'Product created.', vi: 'Đã tạo sản phẩm.' },
  'products.create.title': { en: 'Add a product or service', vi: 'Thêm sản phẩm hoặc dịch vụ' },
  'products.create.description': {
    en: 'Creates a new folder from the template for its type. Then fill in the content in the Edit tab.',
    vi: 'Tạo thư mục mới từ mẫu tương ứng theo phân loại. Sau đó điền nội dung ở thẻ Chỉnh sửa.',
  },
  'products.create.noTemplatesPrefix': {
    en: 'No templates yet. Templates by type live in the ',
    vi: 'Chưa có mẫu nào. Các mẫu theo phân loại nằm trong thư mục ',
  },
  'products.create.noTemplatesSuffix': {
    en: ' folder (one .md file per type). Add a template file there, then come back.',
    vi: ' (mỗi loại một tệp .md). Hãy thêm tệp mẫu vào đó rồi quay lại.',
  },
  'products.create.nameLabel': { en: 'Name', vi: 'Tên sản phẩm' },
  'products.create.namePlaceholder': { en: 'e.g. 30-day Content Course', vi: 'VD: Khoá học Content 30 ngày' },
  'products.create.typeLabel': { en: 'Type', vi: 'Phân loại' },
  'products.create.typePlaceholder': { en: 'Choose a type', vi: 'Chọn phân loại' },
  'products.create.cancel': { en: 'Cancel', vi: 'Huỷ' },
  'products.create.creating': { en: 'Creating…', vi: 'Đang tạo…' },
  'products.create.submit': { en: 'Create', vi: 'Tạo mới' },

  // Knowledge dialog
  'products.knowledge.title': { en: 'Bot knowledge', vi: 'Kiến thức cho bot' },
  'products.knowledge.description': {
    en: "Zalo bots read this automatically when drafting replies. For Facebook/Messenger: copy it and paste it into the bot's knowledge.",
    vi: 'Bot Zalo tự động đọc nội dung này khi soạn câu trả lời. Với Facebook/Messenger: sao chép và dán vào phần kiến thức của bot.',
  },
  'products.knowledge.copied': { en: 'Copied.', vi: 'Đã sao chép.' },
  'products.knowledge.copyError': {
    en: 'Could not copy, select the text and copy it manually.',
    vi: 'Không thể sao chép tự động, hãy bôi đen nội dung và sao chép thủ công.',
  },
  'products.knowledge.empty': {
    en: 'No product is On sale or Coming soon yet, so the bot has nothing to read.',
    vi: 'Chưa có sản phẩm nào đang bán hoặc sắp mở bán nên bot chưa có thông tin để đọc.',
  },
  'products.knowledge.stats': {
    en: '{count} products · {chars} characters',
    vi: '{count} sản phẩm · {chars} ký tự',
  },
  'products.knowledge.copy': { en: 'Copy', vi: 'Sao chép' },
  'products.knowledge.truncated': {
    en: 'The content is too long and was truncated when given to the bot. Shorten the .md files.',
    vi: 'Nội dung quá dài và đã bị cắt bớt khi đưa cho bot. Hãy rút gọn các tệp .md.',
  },

  // Product sheet
  'products.sheet.fallbackTitle': { en: 'Product', vi: 'Sản phẩm' },
  'products.sheet.openSignup': { en: 'Open signup page', vi: 'Mở trang đăng ký' },
  'products.sheet.openFolder': { en: 'Open folder', vi: 'Mở thư mục' },
  'products.sheet.needsAttention': { en: 'Needs attention', vi: 'Cần kiểm tra' },
  'products.sheet.tabOverview': { en: 'Overview', vi: 'Tổng quan' },
  'products.sheet.tabEdit': { en: 'Edit', vi: 'Chỉnh sửa' },
  'products.sheet.audience': { en: 'Audience', vi: 'Đối tượng khách hàng' },
  'products.sheet.colPlan': { en: 'Plan', vi: 'Gói' },
  'products.sheet.colPrice': { en: 'Price', vi: 'Giá' },
  'products.sheet.colDesc': { en: 'Description', vi: 'Mô tả' },
  'products.sheet.emptyBody': {
    en: 'No content yet. Open the Edit tab to write it.',
    vi: 'Chưa có nội dung. Mở thẻ Chỉnh sửa để bắt đầu viết.',
  },
  'products.sheet.saved': { en: 'Saved.', vi: 'Đã lưu.' },
  'products.sheet.undo': { en: 'Undo', vi: 'Hoàn tác' },
  'products.sheet.saving': { en: 'Saving…', vi: 'Đang lưu…' },
  'products.sheet.save': { en: 'Save', vi: 'Lưu' },
})
