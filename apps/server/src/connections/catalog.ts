// Catalog mẫu kết nối: các máy chủ MCP thật đã kiểm ngày 03/12/2026 (docs/KET-NOI.md).
import type { ConnectorTemplate } from '@aios/shared';

const oauth = { type: 'oauth' as const };
const bearerField = (key: string, label: string, placeholder: string) => ({
  type: 'apikey' as const,
  fields: [{ key, label, placeholder, secret: true, header: `Authorization: Bearer {${key}}` }],
});

export const CATALOG: ConnectorTemplate[] = [
  {
    id: 'rocket', name: 'Rocket AI', domain: 'rocketai.dev', color: '#F97316', category: 'marketing',
    tagline: 'Bot xem Fanpage, bài đăng, tin nhắn, quảng cáo Facebook; được phép thì lên lịch đăng và trả lời khách.',
    description: 'Rocket AI (rocketconnector) giữ Fanpage, lịch đăng, hộp thư, bot trả lời và số liệu quảng cáo Facebook. Đã nối Rocket ở Marketing thì để trống ô token, AIOS dùng lại token đó.',
    status: 'ready', transport: 'http', url: 'https://aios.rocketai.dev/api/mcp',
    auth: {
      type: 'apikey',
      fields: [{
        key: 'token', label: 'Token MCP (Rocket AI)', placeholder: 'cbx_key_… (để trống nếu đã nối ở Marketing)', secret: true, optional: true,
        header: 'Authorization: Bearer {token}',
      }],
    },
    steps: [
      { text: 'Đã nối Rocket AI ở Marketing › Kết nối dịch vụ? Để trống ô token rồi bấm Kết nối.' },
      { text: 'Chưa có: lấy token MCP ở Rocket AI › Cài đặt › API rồi dán vào ô bên dưới.', link: 'https://aios.rocketai.dev', linkLabel: 'Mở Rocket AI' },
    ],
    defaultPerm: 'readonly',
    toolMeta: {
      read: [
        'get_ads_summary', 'get_agent_voice_report', 'get_ai_agent', 'get_comment_automation', 'get_contact', 'get_conversation_messages',
        'get_message_stats', 'get_persistent_menu', 'get_post', 'list_ad_entities', 'list_agent_knowledge', 'list_ai_agents', 'list_assignees',
        'list_comment_automations', 'list_contact_conversations', 'list_contact_fields', 'list_conversations', 'list_flows', 'list_keyword_replies',
        'list_knowledge_vaults', 'list_new_messages', 'list_page_posts', 'list_pages', 'list_post_comments', 'list_posts', 'list_saved_replies',
        'list_sequences', 'list_social_accounts', 'list_tags', 'list_vault_notes', 'list_youtube_comments', 'read_vault_note',
        'export_conversations', 'simulate_ai_agent_conversation', 'test_ai_agent', 'test_comment_automation',
      ],
      write: [
        'add_agent_knowledge_text', 'add_contact_note', 'add_contact_tags', 'remove_contact_tags', 'assign_agent_knowledge', 'assign_conversation',
        'assign_knowledge_vault', 'archive_conversation', 'create_ai_agent', 'create_broadcast_draft', 'create_comment_automation',
        'create_keyword_reply', 'create_knowledge_vault', 'create_saved_reply', 'create_tag', 'edit_vault_note', 'follow_conversation',
        'mark_conversation_read', 'prepare_media_upload', 'finalize_media_upload', 'set_contact_fields', 'update_agent_knowledge',
        'update_ai_agent', 'update_comment_automation', 'update_keyword_reply', 'update_knowledge_vault', 'update_post', 'update_saved_reply',
        'update_tag', 'upload_agent_knowledge_file', 'upload_vault_notes',
      ],
      danger: [
        'publish_page_post', 'schedule_post', 'cancel_post', 'edit_page_post', 'delete_page_post', 'reply_to_conversation', 'reply_to_comment',
        'private_reply_to_comment', 'reply_to_youtube_comment', 'schedule_broadcast', 'cancel_broadcast', 'send_flow_to_contact',
        'enroll_contact_in_sequence', 'block_contact', 'set_conversation_bot', 'set_page_ai_agent', 'set_persistent_menu',
        'set_comment_automation_active', 'set_keyword_reply_active', 'remove_agent_knowledge', 'delete_comment_automation',
        'delete_keyword_reply', 'delete_knowledge_vault', 'delete_saved_reply', 'delete_tag', 'delete_vault_note',
      ],
    },
    risk: 'Ở mức Toàn quyền bot đăng bài lên Fanpage, trả lời khách, gửi broadcast và bật bot tự trả lời thật. Ghi nháp chỉ cho tạo bản nháp, ghi chú, gắn thẻ.',
  },
  {
    id: 'composio', name: 'Composio', domain: 'composio.dev', color: '#0F0F0F', category: 'ung-dung',
    tagline: 'Bot dùng hàng trăm ứng dụng (Gmail, Slack, Sheets, Facebook…) qua một kết nối.',
    description: 'Composio là kho ứng dụng: bot tìm công cụ, nối tài khoản và chạy hành động trên ứng dụng bạn đã đăng nhập. Một kết nối thay cho hàng chục kết nối riêng.',
    status: 'ready', transport: 'http', url: 'https://connect.composio.dev/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối, đăng nhập Composio rồi cho phép AIOS.' }],
    docsUrl: 'https://docs.composio.dev',
    defaultPerm: 'readonly',
    toolMeta: {
      read: ['COMPOSIO_SEARCH_TOOLS', 'COMPOSIO_GET_TOOL_SCHEMAS', 'COMPOSIO_WAIT_FOR_CONNECTIONS'],
      write: ['COMPOSIO_MANAGE_CONNECTIONS'],
      danger: ['COMPOSIO_REMOTE_BASH_TOOL', 'COMPOSIO_REMOTE_WORKBENCH'],
    },
    argRules: [{ tool: 'COMPOSIO_MULTI_EXECUTE_TOOL', items: 'tools', key: 'tool_slug' }],
    risk: 'Composio chạy hành động thật trên ứng dụng của bạn (gửi mail, đăng bài). Ở mức Chỉ đọc, hành động ghi bị chặn theo từng tên hành động.',
  },
  {
    id: 'notion', name: 'Notion', domain: 'notion.so', color: '#111111', category: 'van-phong',
    tagline: 'Bot tìm, đọc và soạn trang trong không gian Notion của bạn.',
    description: 'Nối Notion để bot tra cứu tài liệu, ghi chú, cơ sở dữ liệu. Chọn trang cho phép ngay trên màn hình đăng nhập Notion.',
    status: 'ready', transport: 'http', url: 'https://mcp.notion.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Notion, chọn các trang cho AIOS truy cập.' }],
    docsUrl: 'https://developers.notion.com/docs/mcp', defaultPerm: 'readonly',
  },
  {
    id: 'linear', name: 'Linear', domain: 'linear.app', color: '#5E6AD2', category: 'cong-viec',
    tagline: 'Bot xem, tạo và cập nhật việc, dự án, chu kỳ trong Linear.',
    description: 'Nối Linear để bot theo dõi tiến độ và tạo việc từ hội thoại. Chỉ đọc thì bot chỉ xem, không sửa việc.',
    status: 'ready', transport: 'http', url: 'https://mcp.linear.app/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Linear.' }],
    docsUrl: 'https://linear.app/docs/mcp', defaultPerm: 'readonly',
  },
  {
    id: 'canva', name: 'Canva', domain: 'canva.com', color: '#7D2AE8', category: 'sang-tao',
    tagline: 'Bot tìm, tạo và xuất thiết kế trong Canva.',
    description: 'Nối Canva để bot lấy mẫu, tạo bản thiết kế nháp và xuất ảnh. Dịch vụ còn mới, đôi khi chậm hoặc đổi cách chạy.',
    status: 'beta', transport: 'http', url: 'https://mcp.canva.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Canva và đồng ý quyền.' }],
    docsUrl: 'https://www.canva.dev/docs/connect/', defaultPerm: 'readonly',
  },
  {
    id: 'higgsfield', name: 'Higgsfield', domain: 'higgsfield.ai', color: '#C6F432', category: 'sang-tao',
    tagline: 'Bot tạo ảnh và video AI bằng tài khoản Higgsfield của bạn.',
    description: 'Nối Higgsfield để bot sinh ảnh, video theo kịch bản. Mặc định ở mức Ghi nháp vì tạo nội dung là việc chính.',
    status: 'ready', transport: 'http', url: 'https://mcp.higgsfield.ai/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Higgsfield.' }],
    defaultPerm: 'draft',
    risk: 'Mỗi lần tạo ảnh/video tốn credit Higgsfield của bạn. Bot có thể tạo nhiều bản liên tiếp.',
  },
  {
    id: 'webflow', name: 'Webflow', domain: 'webflow.com', color: '#146EF5', category: 'marketing',
    tagline: 'Bot xem và chỉnh nội dung (CMS, trang) của website Webflow.',
    description: 'Nối Webflow để bot đọc site, bộ sưu tập và soạn bài. Còn mới nên một số công cụ có thể đổi.',
    status: 'beta', transport: 'http', url: 'https://mcp.webflow.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Webflow và chọn site cho phép.' }],
    docsUrl: 'https://developers.webflow.com/mcp', defaultPerm: 'readonly',
  },
  {
    id: 'github', name: 'GitHub', domain: 'github.com', color: '#24292F', category: 'lap-trinh',
    tagline: 'Bot đọc mã, issue, pull request và đề xuất thay đổi trên GitHub.',
    description: 'GitHub dùng Personal Access Token. Tạo token chỉ có quyền cần thiết (nên chọn đúng repo) rồi dán vào đây.',
    status: 'ready', transport: 'http', url: 'https://api.githubcopilot.com/mcp/',
    auth: bearerField('token', 'Personal Access Token', 'github_pat_…'),
    steps: [
      { text: 'Tạo token mới, chọn repo và quyền cần dùng.', link: 'https://github.com/settings/personal-access-tokens/new', linkLabel: 'Mở trang tạo token' },
      { text: 'Sao chép token và dán vào ô bên dưới.' },
    ],
    docsUrl: 'https://github.com/github/github-mcp-server', defaultPerm: 'readonly',
    risk: 'Token quyết định bot làm được gì trên GitHub. Chỉ cấp quyền đọc nếu chỉ cần xem.',
  },
  {
    id: 'cloudflare', name: 'Cloudflare', domain: 'cloudflare.com', color: '#F6821F', category: 'lap-trinh',
    tagline: 'Bot tra tài liệu và quản lý tài nguyên Cloudflare (Workers, DNS, R2…).',
    description: 'Nối Cloudflare để bot tra cứu tài liệu và thao tác API. Công cụ chạy lệnh chỉ mở khi Toàn quyền.',
    status: 'ready', transport: 'http', url: 'https://mcp.cloudflare.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Cloudflare và chọn tài khoản.' }],
    docsUrl: 'https://developers.cloudflare.com/agents/model-context-protocol/', defaultPerm: 'readonly',
    toolMeta: { read: ['docs', 'search'], danger: ['execute'] },
    risk: 'Công cụ execute chạy mã gọi API Cloudflare, có thể đổi DNS, xoá Worker hoặc bucket. Chỉ bật Toàn quyền khi chắc chắn.',
  },
  {
    id: 'vercel', name: 'Vercel', domain: 'vercel.com', color: '#000000', category: 'lap-trinh',
    tagline: 'Bot xem dự án, bản deploy và nhật ký trên Vercel.',
    description: 'Nối Vercel để bot kiểm tra deploy lỗi và đọc log. Chỉ đọc là đủ cho việc theo dõi.',
    status: 'ready', transport: 'http', url: 'https://mcp.vercel.com', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Vercel.' }],
    docsUrl: 'https://vercel.com/docs/mcp', defaultPerm: 'readonly',
  },
  {
    id: 'supabase', name: 'Supabase', domain: 'supabase.com', color: '#3ECF8E', category: 'lap-trinh',
    tagline: 'Bot xem dự án, bảng và chạy truy vấn trên Supabase.',
    description: 'Nối Supabase để bot đọc cấu trúc và dữ liệu. Nên dùng dự án thử trước khi nối dự án thật.',
    status: 'ready', transport: 'http', url: 'https://mcp.supabase.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Supabase và chọn tổ chức.' }],
    docsUrl: 'https://supabase.com/docs/guides/getting-started/mcp', defaultPerm: 'readonly',
    risk: 'Công cụ execute_sql có thể sửa hoặc xoá dữ liệu trong database. Giữ Chỉ đọc với dự án thật.',
  },
  {
    id: 'sentry', name: 'Sentry', domain: 'sentry.io', color: '#362D59', category: 'lap-trinh',
    tagline: 'Bot đọc lỗi, sự cố và dấu vết hiệu năng từ Sentry.',
    description: 'Nối Sentry để bot tìm nguyên nhân lỗi mới và tóm tắt sự cố.',
    status: 'ready', transport: 'http', url: 'https://mcp.sentry.dev/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Sentry.' }],
    docsUrl: 'https://docs.sentry.io/product/sentry-mcp/', defaultPerm: 'readonly',
  },
  {
    id: 'context7', name: 'Context7', domain: 'context7.com', color: '#059669', category: 'lap-trinh',
    tagline: 'Bot tra tài liệu mới nhất của thư viện lập trình, không cần đăng nhập.',
    description: 'Máy chủ mở sẵn: lưu là chạy. Giúp bot viết mã đúng phiên bản thư viện.',
    status: 'ready', transport: 'http', url: 'https://mcp.context7.com/mcp', auth: { type: 'none' },
    docsUrl: 'https://context7.com', defaultPerm: 'readonly',
  },
  {
    id: 'playwright', name: 'Playwright', domain: 'playwright.dev', color: '#2EAD33', category: 'lap-trinh',
    tagline: 'Bot mở trình duyệt thật để xem trang, bấm nút và điền form.',
    description: 'Chạy trình duyệt ngay trên máy bạn qua Playwright. Bot có thể thao tác trên trang web, nên mặc định ở mức Ghi nháp.',
    status: 'ready', transport: 'stdio', command: 'npx', args: ['-y', '@playwright/mcp@latest'], auth: { type: 'none' },
    requires: 'Node.js 18+',
    steps: [{ text: 'Cần Node.js 18 trở lên trên máy. Lần đầu có thể mất vài phút tải trình duyệt.' }],
    docsUrl: 'https://playwright.dev/mcp/introduction', defaultPerm: 'draft',
    toolMeta: {
      read: ['browser_snapshot', 'browser_take_screenshot', 'browser_console_messages', 'browser_network_requests', 'browser_tabs'],
      write: ['browser_navigate', 'browser_navigate_back', 'browser_click', 'browser_type', 'browser_hover', 'browser_select_option', 'browser_press_key', 'browser_wait_for', 'browser_resize', 'browser_drag', 'browser_fill_form', 'browser_file_upload', 'browser_handle_dialog'],
      danger: ['browser_evaluate', 'browser_run_code', 'browser_close', 'browser_install'],
    },
    risk: 'Bot điều khiển trình duyệt chạy trên máy bạn; trang web bot mở có thể là độc hại. Chạy mã trên trang chỉ mở khi Toàn quyền.',
  },
  {
    id: 'stripe', name: 'Stripe', domain: 'stripe.com', color: '#635BFF', category: 'ban-hang',
    tagline: 'Bot xem khách hàng, thanh toán, đơn đăng ký và số dư trên Stripe.',
    description: 'Stripe dùng khoá API. Nên tạo khoá giới hạn (bắt đầu bằng rk_) chỉ có quyền đọc thay vì khoá bí mật sk_.',
    status: 'ready', transport: 'http', url: 'https://mcp.stripe.com',
    auth: bearerField('api_key', 'Khoá API Stripe', 'rk_live_…'),
    steps: [
      { text: 'Tạo khoá giới hạn (restricted key, rk_) với quyền cần dùng.', link: 'https://dashboard.stripe.com/apikeys', linkLabel: 'Mở trang khoá API' },
      { text: 'Dán khoá vào ô bên dưới.' },
    ],
    docsUrl: 'https://docs.stripe.com/mcp', defaultPerm: 'readonly',
    risk: 'Liên quan tiền thật: hoàn tiền, tạo hoá đơn, huỷ đăng ký. Dùng khoá rk_ chỉ đọc và giữ Chỉ đọc.',
  },
  {
    id: 'paypal', name: 'PayPal', domain: 'paypal.com', color: '#003087', category: 'ban-hang',
    tagline: 'Bot xem giao dịch, hoá đơn và đơn hàng trên PayPal.',
    description: 'Nối PayPal bằng đăng nhập một chạm. Dịch vụ còn mới nên một số công cụ có thể đổi.',
    status: 'beta', transport: 'http', url: 'https://mcp.paypal.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập PayPal.' }],
    docsUrl: 'https://developer.paypal.com/tools/mcp-server/', defaultPerm: 'readonly',
    risk: 'Liên quan tiền thật: tạo hoá đơn, hoàn tiền. Giữ Chỉ đọc nếu chỉ cần xem.',
  },
  {
    id: 'apify', name: 'Apify', domain: 'apify.com', color: '#97D700', category: 'du-lieu',
    tagline: 'Bot chạy các công cụ thu thập dữ liệu web (Actor) của Apify.',
    description: 'Apify dùng API token. Bot tìm Actor phù hợp rồi chạy để lấy dữ liệu từ web, mạng xã hội, bản đồ.',
    status: 'ready', transport: 'http', url: 'https://mcp.apify.com',
    auth: bearerField('token', 'API token Apify', 'apify_api_…'),
    steps: [
      { text: 'Sao chép API token trong phần Integrations.', link: 'https://console.apify.com/settings/integrations', linkLabel: 'Mở trang token' },
      { text: 'Dán token vào ô bên dưới.' },
    ],
    docsUrl: 'https://docs.apify.com/platform/integrations/mcp', defaultPerm: 'readonly',
    risk: 'Mỗi lần chạy Actor tốn credit Apify của bạn.',
  },
];

export function findConnector(id: string | null | undefined): ConnectorTemplate | undefined {
  return id ? CATALOG.find((c) => c.id === id) : undefined;
}

/** Chuẩn hoá link để so: bỏ dấu / cuối, chữ thường. */
const normUrl = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();

/**
 * Link chủ dán trùng một dịch vụ có sẵn (đăng nhập một chạm hoặc mở sẵn): dùng luôn mẫu đó để có tên, logo, phân loại tool.
 * Mẫu cần dán key thì không tự khớp (key nằm trong header chủ dán, mẫu cần ô riêng).
 */
export function matchCatalogUrl(url: string | undefined): ConnectorTemplate | undefined {
  if (!url) return undefined;
  const u = normUrl(url);
  return CATALOG.find((t) => t.transport === 'http' && t.url && normUrl(t.url) === u && t.auth.type !== 'apikey');
}
