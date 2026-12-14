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
    id: 'topview', name: 'TopView', domain: 'topview.ai', color: '#FF4D6D', category: 'sang-tao',
    tagline: 'Bot tạo video quảng cáo, avatar AI, ảnh sản phẩm bằng tài khoản TopView của bạn.',
    description: 'Nối TopView để bot dựng video marketing: avatar AI đọc kịch bản, video từ link sản phẩm, ảnh và video từ nhiều model, bảng chiến dịch. Mặc định ở mức Ghi nháp vì tạo nội dung là việc chính.',
    status: 'ready', transport: 'http', url: 'https://mcp.topview.ai/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập TopView.' }],
    defaultPerm: 'draft',
    risk: 'Mỗi lần tạo ảnh/video tốn credit TopView của bạn. Bot có thể tạo nhiều bản liên tiếp.',
  },
  {
    // Máy chủ chính thức elevenlabs-mcp (Python, chạy bằng uvx), kiểm 03/12/2026 bản 1.30.0: 27 tool.
    id: 'elevenlabs', name: 'ElevenLabs', domain: 'elevenlabs.io', color: '#000000', category: 'sang-tao',
    tagline: 'Bot đọc thoại, chép lời, tạo hiệu ứng âm thanh, nhạc nền và tìm giọng bằng tài khoản ElevenLabs của bạn.',
    description: 'Nối ElevenLabs để bot chuyển chữ thành giọng nói, chép lời từ file ghi âm, tách giọng khỏi tạp âm, đổi giọng, tạo SFX và nhạc nền cho video. File âm thanh lưu trên máy này (mặc định ~/Desktop, đổi ở ô Thư mục lưu file). Mặc định ở mức Ghi nháp vì tạo âm thanh là việc chính.',
    status: 'ready', transport: 'stdio', command: 'uvx', args: ['elevenlabs-mcp'],
    auth: {
      type: 'apikey',
      fields: [
        { key: 'api_key', label: 'API key ElevenLabs', placeholder: 'sk_…', secret: true, env: 'ELEVENLABS_API_KEY' },
        { key: 'base_path', label: 'Thư mục lưu file', placeholder: '~/Desktop (mặc định), vd ~/Movies/elevenlabs', secret: false, optional: true, env: 'ELEVENLABS_MCP_BASE_PATH' },
      ],
    },
    requires: 'uv (lệnh uvx)',
    steps: [
      { text: 'Tạo API key trong ElevenLabs › Developers › API Keys (chọn quyền cần dùng).', link: 'https://elevenlabs.io/app/developers/api-keys', linkLabel: 'Mở trang API key' },
      { text: 'Dán key vào ô bên dưới rồi bấm Kết nối. Máy cần uv; lần đầu uvx tải gói elevenlabs-mcp mất chừng một phút. AIOS gọi thử xem gói cước để chắc key đúng.' },
    ],
    docsUrl: 'https://github.com/elevenlabs/elevenlabs-mcp', defaultPerm: 'draft',
    checkTool: 'check_subscription',
    toolMeta: {
      read: [
        'check_subscription', 'list_models', 'search_voices', 'get_voice', 'search_voice_library', 'list_agents', 'get_agent',
        'list_conversations', 'get_conversation', 'list_phone_numbers', 'create_composition_plan',
      ],
      // Tạo âm thanh tốn credit nhưng là việc chính (như Higgsfield): mở từ Ghi nháp.
      write: [
        'text_to_speech', 'speech_to_text', 'text_to_sound_effects', 'speech_to_speech', 'isolate_audio', 'text_to_voice',
        'compose_music', 'video_to_music', 'upload_music_for_inpainting', 'simulate_conversation', 'play_audio',
      ],
      // Nhân bản giọng, thêm giọng vào thư viện, tạo agent, gọi điện thật: chỉ Toàn quyền.
      danger: ['voice_clone', 'create_voice_from_preview', 'create_agent', 'add_knowledge_base_to_agent', 'make_outbound_call'],
    },
    risk: 'Mỗi lần đọc thoại, chép lời, tạo SFX/nhạc trừ credit ElevenLabs của bạn. Ở mức Toàn quyền bot còn nhân bản giọng, tạo agent và gọi điện thật tới số khách.',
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
    id: 'shopify', name: 'Shopify', domain: 'shopify.com', color: '#95BF47', category: 'ban-hang',
    tagline: 'Bot xem và quản lý sản phẩm, tồn kho, đơn hàng và khách hàng trên cửa hàng Shopify.',
    description: 'Kết nối cửa hàng Shopify qua Admin GraphQL API (gói shopify-mcp). Dùng Admin API Access Token (shpat_…) hoặc cặp Client ID + Client Secret từ Shopify Dev Dashboard.',
    status: 'ready', transport: 'stdio', command: 'npx', args: ['-y', 'shopify-mcp@latest'],
    auth: {
      type: 'apikey',
      fields: [
        { key: 'domain', label: 'Tên miền cửa hàng Shopify', placeholder: 'my-store.myshopify.com', secret: false, env: 'MYSHOPIFY_DOMAIN' },
        { key: 'access_token', label: 'Admin API Access Token', placeholder: 'shpat_… (dùng nếu là Custom App cũ)', secret: true, optional: true, env: 'SHOPIFY_ACCESS_TOKEN' },
        { key: 'client_id', label: 'Client ID (Shopify Dev Dashboard)', placeholder: 'Chỉ điền nếu dùng Client Credentials', secret: false, optional: true, env: 'SHOPIFY_CLIENT_ID' },
        { key: 'client_secret', label: 'Client Secret (Shopify Dev Dashboard)', placeholder: 'shpss_…', secret: true, optional: true, env: 'SHOPIFY_CLIENT_SECRET' },
      ],
    },
    requires: 'Node.js 18+',
    steps: [
      { text: 'Mở Shopify Admin › Settings › Apps and sales channels › Develop apps (hoặc Shopify Dev Dashboard) để tạo ứng dụng riêng với quyền đọc/ghi sản phẩm, đơn hàng, khách hàng.', link: 'https://admin.shopify.com', linkLabel: 'Mở Shopify Admin' },
      { text: 'Nhập tên miền dạng ten-shop.myshopify.com và dán Admin API Access Token (hoặc cặp Client ID + Client Secret).' },
    ],
    docsUrl: 'https://shopify.dev/docs/api/admin-graphql', defaultPerm: 'readonly',
    risk: 'Ở mức Toàn quyền bot có thể cập nhật sản phẩm, chỉnh đơn hàng và gắn thẻ khách hàng thật trên cửa hàng.',
  },
  {
    id: 'amazon-sp', name: 'Amazon SP-API', domain: 'amazon.com', color: '#FF9900', category: 'ban-hang',
    tagline: 'Bot xem đơn hàng, tồn kho FBA, doanh thu, phí và báo cáo Seller Central qua Amazon SP-API.',
    description: 'Kết nối Amazon Seller Central bằng bộ khoá LWA (Login with Amazon: Client ID, Client Secret, Refresh Token) — không cần AWS IAM.',
    status: 'ready', transport: 'stdio', command: 'npx', args: ['-y', '@iflow-mcp/mansournorouzi-amazon-sp-mcp'],
    auth: {
      type: 'apikey',
      fields: [
        { key: 'client_id', label: 'LWA Client ID', placeholder: 'amzn1.application-oa2-client.…', secret: false, env: 'LWA_CLIENT_ID' },
        { key: 'client_secret', label: 'LWA Client Secret', placeholder: 'amzn1.oa2-cs.v1.…', secret: true, env: 'LWA_CLIENT_SECRET' },
        { key: 'refresh_token', label: 'LWA Refresh Token', placeholder: 'Atzr|…', secret: true, env: 'LWA_REFRESH_TOKEN' },
        { key: 'seller_id', label: 'Seller ID', placeholder: 'A1BCDEFGHIJKLM', secret: false, env: 'SELLER_ID' },
        { key: 'marketplace_id', label: 'Marketplace ID', placeholder: 'ATVPDKIKX0DER (US) · A1F83G8C2ARO7P (UK)', secret: false, env: 'MARKETPLACE_ID' },
        { key: 'endpoint', label: 'SP-API Endpoint', placeholder: 'https://sellingpartnerapi-na.amazon.com (mặc định NA)', secret: false, optional: true, env: 'SP_API_ENDPOINT' },
      ],
    },
    requires: 'Node.js 18+',
    steps: [
      { text: 'Đăng ký ứng dụng SP-API trong Seller Central › Apps & Services › Develop Apps và lấy LWA Client ID, Client Secret, Refresh Token.', link: 'https://sellercentral.amazon.com/apps/manage', linkLabel: 'Mở Seller Central' },
      { text: 'Điền Seller ID và Marketplace ID (vd Mỹ: ATVPDKIKX0DER, Anh: A1F83G8C2ARO7P, Nhật: A1VC38T7YXB528). Đổi Endpoint sang -eu hoặc -fe nếu bán ngoài Bắc Mỹ.' },
    ],
    docsUrl: 'https://developer-docs.amazon.com/sp-api/', defaultPerm: 'readonly',
    risk: 'Chứa dữ liệu bán hàng, tài chính và tồn kho Seller Central. Giữ Chỉ đọc nếu chỉ cần theo dõi và phân tích.',
  },
  {
    id: 'amazon-ads', name: 'Amazon Ads', domain: 'advertising.amazon.com', color: '#232F3E', category: 'ban-hang',
    tagline: 'Bot đọc chiến dịch Sponsored Products/Brands/Display, báo cáo ACoS và tối ưu ngân sách quảng cáo Amazon.',
    description: 'Kết nối Amazon Advertising API bằng bộ khoá LWA (Client ID, Client Secret, Refresh Token), khu vực (NA/EU/FE) và Profile ID quảng cáo.',
    status: 'ready', transport: 'stdio', command: 'npx', args: ['-y', '@getmcpads/amazon-ads-mcp-server'],
    auth: {
      type: 'apikey',
      fields: [
        { key: 'client_id', label: 'Amazon Ads Client ID (LWA)', placeholder: 'amzn1.application-oa2-client.…', secret: false, env: 'AMAZON_ADS_CLIENT_ID' },
        { key: 'client_secret', label: 'Amazon Ads Client Secret', placeholder: 'amzn1.oa2-cs.v1.…', secret: true, env: 'AMAZON_ADS_CLIENT_SECRET' },
        { key: 'refresh_token', label: 'Amazon Ads Refresh Token', placeholder: 'Atzr|…', secret: true, env: 'AMAZON_ADS_REFRESH_TOKEN' },
        { key: 'region', label: 'Khu vực (Region)', placeholder: 'NA, EU hoặc FE', secret: false, env: 'AMAZON_ADS_REGION' },
        { key: 'profile_ids', label: 'Profile ID quảng cáo', placeholder: '1234567890 (nhiều ID cách bởi dấu phẩy)', secret: false, env: 'AMAZON_ADS_PROFILE_IDS' },
        { key: 'enable_writes', label: 'Bật công cụ chỉnh sửa chiến dịch', placeholder: 'true (để trống = chỉ đọc)', secret: false, optional: true, env: 'AMAZON_ADS_ENABLE_WRITES' },
      ],
    },
    requires: 'Node.js 22+',
    steps: [
      { text: 'Đăng ký quyền Amazon Ads API và lấy Client ID, Client Secret từ Login with Amazon Security Profile.', link: 'https://advertising.amazon.com/API/docs/en-us/guides/onboarding/overview', linkLabel: 'Hướng dẫn Amazon Ads API' },
      { text: 'Tạo Refresh Token (bắt đầu bằng Atzr|) với scope advertising::campaign_management, điền khu vực (NA/EU/FE) và Profile ID muốn cho bot truy cập.' },
    ],
    docsUrl: 'https://advertising.amazon.com/API/docs/en-us', defaultPerm: 'readonly',
    risk: 'Liên quan ngân sách quảng cáo thật (giá thầu, bật/tắt chiến dịch). Mặc định chỉ đọc; chỉ bật chỉnh sửa khi bạn kiểm soát kỹ.',
  },
  {
    id: 'woocommerce', name: 'WooCommerce', domain: 'woocommerce.com', color: '#7F54B3', category: 'ban-hang',
    tagline: 'Bot tra cứu sản phẩm, tồn kho, đơn hàng và khách hàng trên cửa hàng WooCommerce.',
    description: 'Kết nối cửa hàng WordPress/WooCommerce qua REST API v3 bằng Consumer Key và Consumer Secret.',
    status: 'ready', transport: 'stdio', command: 'npx', args: ['-y', '@sadrmanesh/woocommerce-mcp'],
    auth: {
      type: 'apikey',
      fields: [
        { key: 'url', label: 'Địa chỉ cửa hàng (Store URL)', placeholder: 'https://shop.example.com', secret: false, env: 'WOOCOMMERCE_URL' },
        { key: 'consumer_key', label: 'Consumer Key', placeholder: 'ck_…', secret: true, env: 'WOOCOMMERCE_CONSUMER_KEY' },
        { key: 'consumer_secret', label: 'Consumer Secret', placeholder: 'cs_…', secret: true, env: 'WOOCOMMERCE_CONSUMER_SECRET' },
      ],
    },
    requires: 'Node.js 20+',
    steps: [
      { text: 'Trong WordPress Admin › WooCommerce › Settings › Advanced › REST API, tạo khoá API mới (chọn quyền Read nếu chỉ muốn bot xem).' },
      { text: 'Dán địa chỉ website cửa hàng, Consumer Key (ck_…) và Consumer Secret (cs_…) vào bên dưới.' },
    ],
    docsUrl: 'https://woocommerce.github.io/woocommerce-rest-api-docs/', defaultPerm: 'readonly',
    risk: 'Ở mức Toàn quyền bot có thể cập nhật đơn hàng, hoàn tiền và thay đổi sản phẩm trên cửa hàng thật.',
  },
  {
    id: 'square', name: 'Square', domain: 'squareup.com', color: '#006AFF', category: 'ban-hang',
    tagline: 'Bot xem danh mục sản phẩm, đơn hàng, thanh toán POS và khách hàng trên Square.',
    description: 'Máy chủ MCP chính thức của Square. Đăng nhập một chạm qua OAuth, không cần sao chép khoá API.',
    status: 'ready', transport: 'http', url: 'https://mcp.squareup.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập tài khoản Square và chọn quyền cho AIOS.' }],
    docsUrl: 'https://developer.squareup.com/docs/mcp', defaultPerm: 'readonly',
    risk: 'Liên quan giao dịch thanh toán và hoá đơn thật. Giữ Chỉ đọc nếu chỉ cần xem báo cáo và đơn hàng.',
  },
  {
    id: 'klaviyo', name: 'Klaviyo', domain: 'klaviyo.com', color: '#111111', category: 'ban-hang',
    tagline: 'Bot phân tích chiến dịch email/SMS, flow tự động, tệp khách hàng và doanh thu thương mại điện tử.',
    description: 'Máy chủ MCP chính thức của Klaviyo. Đăng nhập một chạm qua OAuth để bot đọc số liệu chiến dịch, phân khúc khách hàng và soạn email.',
    status: 'ready', transport: 'http', url: 'https://mcp.klaviyo.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập Klaviyo và chọn tài khoản cửa hàng cho phép.' }],
    docsUrl: 'https://developers.klaviyo.com/en/docs/klaviyo_mcp_server', defaultPerm: 'readonly',
    risk: 'Ở mức Toàn quyền bot có thể chỉnh sửa chiến dịch và gửi email/SMS tới tệp khách hàng thật.',
  },
  {
    id: 'wix', name: 'Wix', domain: 'wix.com', color: '#0C6EFC', category: 'ban-hang',
    tagline: 'Bot xem và quản lý website, sản phẩm, đơn hàng và nội dung trên cửa hàng Wix.',
    description: 'Máy chủ MCP chính thức của Wix. Đăng nhập một chạm qua OAuth để kết nối các site và cửa hàng Wix của bạn.',
    status: 'ready', transport: 'http', url: 'https://mcp.wix.com/mcp', auth: oauth,
    steps: [{ text: 'Bấm Kết nối rồi đăng nhập tài khoản Wix và cho phép AIOS truy cập.' }],
    docsUrl: 'https://dev.wix.com/docs/mcp', defaultPerm: 'readonly',
  },
  {
    id: 'etsy', name: 'Etsy', domain: 'etsy.com', color: '#F1641E', category: 'ban-hang',
    tagline: 'Bot tra cứu gian hàng, sản phẩm niêm yết, đánh giá và dữ liệu thị trường trên Etsy.',
    description: 'Kết nối Etsy Open API v3 bằng Keystring và Shared Secret từ trang Etsy Developers.',
    status: 'beta', transport: 'stdio', command: 'npx', args: ['-y', '@artisanxl/etsy-mcp'],
    auth: {
      type: 'apikey',
      fields: [
        { key: 'api_key', label: 'Etsy API Key (Keystring)', placeholder: 'Keystring của ứng dụng Etsy', secret: true, env: 'ETSY_API_KEY' },
        { key: 'shared_secret', label: 'Etsy Shared Secret', placeholder: 'Shared secret', secret: true, env: 'ETSY_SHARED_SECRET' },
      ],
    },
    requires: 'Node.js 18+',
    steps: [
      { text: 'Tạo ứng dụng tại Etsy Developers và sao chép Keystring cùng Shared Secret.', link: 'https://www.etsy.com/developers/your-apps', linkLabel: 'Mở Etsy Developers' },
      { text: 'Dán Keystring và Shared Secret vào hai ô bên dưới rồi bấm Kết nối.' },
    ],
    docsUrl: 'https://developers.etsy.com/documentation/', defaultPerm: 'readonly',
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
  {
    // Máy chủ MCP chính thức từ kalowave-hz/kalodata-skill (Python, chạy bằng uvx), kiểm 14/12/2026: 21 tool.
    id: 'kalodata', name: 'Kalodata', domain: 'kalodata.com', color: '#4F46E5', category: 'du-lieu',
    tagline: 'Bot tra cứu dữ liệu TikTok Shop: bảng xếp hạng sản phẩm, shop, creator, video, livestream và doanh thu.',
    description: 'Kalodata MCP dùng Kalodata Open API key (chạy cục bộ qua uvx từ kalowave-hz/kalodata-skill). Gồm 21 công cụ tra cứu sản phẩm bán chạy, tìm sản phẩm bằng ảnh, phân tích review, shop, creator, video viral, livestream và ngành hàng trên TikTok Shop.',
    status: 'ready', transport: 'stdio', command: 'uvx',
    args: ['--python', '>=3.11', '--from', 'git+https://github.com/kalowave-hz/kalodata-skill', 'kalodata-mcp'],
    auth: {
      type: 'apikey',
      fields: [
        { key: 'api_key', label: 'API key Kalodata', placeholder: 'Dán Open API key từ Kalodata Open Center', secret: true, env: 'KALODATA_API_KEY' },
        { key: 'region', label: 'Thị trường mặc định', placeholder: 'VN (hoặc US, TH, ID, MY, SG…)', secret: false, optional: true, env: 'KALODATA_REGION' },
        { key: 'currency', label: 'Tiền tệ mặc định', placeholder: 'VND (hoặc USD…)', secret: false, optional: true, env: 'KALODATA_CURRENCY' },
      ],
    },
    requires: 'uv (lệnh uvx)',
    steps: [
      { text: 'Mở Kalodata Open Center › Account rồi bấm Generate key để lấy Open API key.', link: 'https://www.kalodata.com/open-center/account', linkLabel: 'Mở Kalodata Open Center' },
      { text: 'Dán API key vào ô bên dưới rồi bấm Kết nối. AIOS gọi thử credit_balance để chắc key hoạt động.' },
    ],
    docsUrl: 'https://github.com/kalowave-hz/kalodata-skill', defaultPerm: 'readonly',
    checkTool: 'credit_balance',
    toolMeta: {
      read: [
        'video_rank', 'video_detail', 'video_url',
        'product_rank', 'product_picsearch', 'product_detail', 'product_comments', 'product_specs', 'product_images',
        'shop_rank', 'shop_detail',
        'creator_rank', 'creator_detail', 'creator_images',
        'live_rank', 'live_detail',
        'category_rank', 'category_detail', 'category_search',
        'credit_balance', 'credit_logs',
      ],
    },
    risk: 'Mỗi lượt truy vấn dữ liệu trên Kalodata Open API trừ credit API trong tài khoản Kalodata của bạn.',
  },
  {
    id: '79ai', name: '79AI', domain: '79ai.net', color: '#7C3AED', category: 'sang-tao',
    tagline: 'Bot tạo ảnh, video, nhạc bằng AI trên 79AI (Gommo), xem credit và theo dõi tiến độ.',
    description: '79AI (Gommo) gom nhiều model tạo ảnh, video, nhạc. Bot xem danh sách model, số credit, lịch sử; được phép thì tạo ảnh, video, nhạc (tốn credit).',
    status: 'ready', transport: 'http', url: 'https://api.gommo.net/api/v2/gommo-mcp/5435bvbv435',
    auth: bearerField('token', 'API key 79AI', 'Dán key 79AI (có hay không có chữ Bearer đều được)'),
    steps: [
      { text: 'Lấy API key MCP trong tài khoản 79AI.', link: 'https://79ai.net', linkLabel: 'Mở 79AI' },
      { text: 'Dán key vào ô bên dưới rồi bấm Kết nối. AIOS gọi thử xem số credit để chắc key đúng.' },
    ],
    defaultPerm: 'readonly',
    checkTool: 'gommo.credit_balance',
    toolMeta: {
      read: [
        'gommo.account_info', 'gommo.credit_balance', 'gommo.models_list', 'gommo.image_status', 'gommo.video_status', 'gommo.music_status',
        'gommo.render_task', 'gommo.widget_task_status', 'gommo.tasks_list', 'gommo.task_stream',
      ],
      // Tạo ảnh/video/nhạc tốn credit = tiền: chỉ Toàn quyền. notify_send gửi push/Telegram tới chủ.
      danger: ['gommo.image_create', 'gommo.video_create', 'gommo.music_create', 'gommo.notify_send'],
    },
    risk: 'Ở mức Toàn quyền bot tạo ảnh, video, nhạc thật và trừ credit 79AI của bạn, kể cả gửi thông báo về điện thoại/Telegram.',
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
