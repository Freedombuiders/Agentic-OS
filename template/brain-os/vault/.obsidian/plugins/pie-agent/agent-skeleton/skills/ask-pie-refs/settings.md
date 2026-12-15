<!-- FILE TỰ SINH bởi scripts/gen-ask-pie-refs.cjs — file của plugin, sửa tay sẽ bị ghi đè khi cập nhật. Muốn ghi chú thêm: _agent/skills/ask-pie/cam-bay.md -->
# Cài đặt (Settings)

Đường dẫn: Cài đặt Obsidian › Pie Agent › <nhóm> › <khối> › <mục>. Mục "nâng cao" nằm trong phần gập Nâng cao của khối. Ô tìm ở đầu trang Cài đặt tìm được theo tên mục. Một số mục chỉ hiện khi bật mục cha hoặc với provider nhất định (xem `xu-ly-su-co.md`).

## Mô hình AI

### Profile

- **Profile đang dùng** — Provider + model dùng cho chat. Có thể switch nhanh ở dropdown trên header chat.
- **Profile trên điện thoại** (nâng cao) — Để trống: điện thoại dùng cùng profile với máy tính. Chọn ở đây thì điện thoại luôn dùng profile này, máy tính vẫn giữ lựa chọn riêng.
- **Thêm profile mới** — Chọn preset để auto-fill, sau đó nhập API key + tinh chỉnh nếu cần.
- **Profile** — Mỗi profile: loại kết nối, đăng nhập hoặc API key, model, cửa sổ context, vision, chế độ suy nghĩ.
- **Effort mặc định** (nâng cao) — Model đang dùng nghĩ bao lâu trước khi trả lời, cho tab mới và lịch tự chạy; ô soạn đổi riêng từng tab.

### Hội thoại dài

- **Nén hội thoại khi gần đầy** (nâng cao) — Khi ngữ cảnh chạm ngưỡng nén, tự cất bớt phần cũ khỏi prompt gửi model (nguyên văn vẫn còn trong chat, model đọc lại được). Tắt = không cất; chỉ còn tự cứu khi provider báo tràn.
- **Chừa trước khi nén (token)** (nâng cao) — MỐC NÉN = context window − reserve. Mặc định 12000 → model 32k nén ở ~62%, 256k ở ~95%, 1M ở ~98.8% (như Claude). Tăng reserve = nén sớm hơn; để trống = 12000.
- **Tự thử lại khi lỗi mạng tạm thời** (nâng cao) — Lỗi mạng / 5xx / timeout khi gọi LLM/web → tự thử lại có giãn cách (tối đa 3 lần), thay vì chết cả lượt. KHÔNG retry lỗi logic (4xx/auth) hay thao tác ghi file.

### Model phụ

- **Model phụ cho việc nền** (nâng cao) — Profile chạy review nền. '(mặc định)' = dùng model chính active.
- **Model rẻ cho việc nền** (nâng cao) — Chọn 1 model RẺ trong profile phụ; (mặc định) = model của profile. Bấm ⟳ để lấy danh sách model.

### Tạo ảnh

Chọn provider + model tạo ảnh (độc lập model chat) và folder lưu ảnh. trợ lý tạo ảnh khi bạn gõ /image <mô tả> hoặc bảo vẽ ảnh. Provider hỗ trợ: Antigravity, ChatGPT/Codex, OpenAI-compatible (9router), Google Gemini.

- **Nguồn tạo ảnh** — Provider dùng riêng cho lệnh tạo ảnh.
- **Model ảnh** — Chọn model tạo ảnh. Bấm ⟳ để tải danh sách từ provider (openai-compatible).
- **Kích thước ảnh** (nâng cao) — Áp cho OpenAI-images/Codex. Gemini dùng mặc định. Trống = tự động.
- **Chất lượng ảnh** (nâng cao) — Áp cho OpenAI-images/Codex. Trống = tự động.
- **Folder lưu ảnh** — Trống = thư mục đính kèm của vault.

## Trò chuyện

### (chung)

- **Tự đính kèm note đang mở** — Mở view Pie Agent hoặc tạo tab mới khi đang có note active → tự đính note đó vào composer (như bấm /active). Tắt = không tự đính.

### Bong bóng Pie

Bong bóng Pie: nút tròn nổi ở góc dưới-phải (ảnh đại diện chính thức). KÉO bong bóng để di chuyển — vị trí được nhớ cho lần sau; BẤM để mở cửa sổ chat mini. Cửa sổ DÍNH LIỀN với bong bóng (luôn nằm ngay trên bong bóng, kéo bong bóng là cửa sổ đi theo; kéo cửa sổ thì bong bóng bám theo), trong đó có nút "Về giao diện cũ" để trả chat về sidebar phải (mobile: về tab toàn màn hình như cũ). Trên mobile bong bóng THAY nút FAB cũ nhưng giữ NGUYÊN cơ chế nút cũ: bấm là mở chat full màn hình và tự ẩn khi đang xem chat; tắt ở đây là quay về đúng nút FAB cũ.

- **Bong bóng Pie ở góc dưới phải** — Tắt = ẩn hẳn bong bóng; vẫn mở chat bằng ribbon/lệnh như cũ.
- **Kiểu hiệu ứng bong bóng** (nâng cao) — Hình thức của vành quanh bong bóng; xem trước từng kiểu ngay bên dưới.
- **Avatar 3D Piebot trong bong bóng** (nâng cao) — Piebot 3D cử động theo trạng thái; tắt để dùng ảnh avatar.
- **Avatar 3D trên điện thoại** (nâng cao) — Tắt để điện thoại dùng ảnh avatar tĩnh (nhẹ máy, đỡ tốn pin). Máy tính vẫn dùng 3D.
- **Nền Piebot 3D** (nâng cao) — Màu nền sau Piebot trong bong bóng. Bấm một ô để đổi.
- **Bong bóng trạng thái cạnh orb** (nâng cao) — Khi panel chat thu lại và cửa sổ mini đang ẩn, orb tự hiện một bong bóng nhỏ cho biết Pie đang làm gì: đang chạy gì · bao lâu · còn mấy tin đang chờ · vừa xong · cần xử lý.
- **Ảnh đại diện riêng** (nâng cao) — Chọn ảnh từ máy; thu về tối đa 256×256 và cắt tròn khi hiển thị.
- **Thu chat về bong bóng** (nâng cao) — Mở cửa sổ chat mini ngay (giống nút trên header chat).
- **Đặt lại vị trí và kích thước** (nâng cao) — Đưa bong bóng về góc dưới-phải và cửa sổ chat mini về kích thước mặc định.

## Quyền & riêng tư

### Chế độ quyền

- **Chế độ quyền mặc định** — Hỏi trước, Tự sửa note hay Tự động cho các lệnh ghi — cho tab mới và việc chạy nền; nút Chế độ ở ô nhập đổi riêng từng tab.
- **Quyền đã cho** — Mọi luật Pie đang áp: lệnh shell, thư mục ghi file và công cụ MCP đã bấm "Luôn cho" trên thẻ xin quyền, kèm nguồn của từng luật. Xoá một luật để Pie hỏi lại, bấm Hoàn tác nếu xoá nhầm. Việc bị chặn khi vắng người hiện ở mục "Bị chặn". Việc bị chặn cứng không bao giờ nằm ở đây.

### Phạm vi vault

- **Phạm vi vault** — Folder hoặc file Riêng tư, Chỉ khi được hỏi, Không tìm theo nghĩa, Chỉ đọc; Folder được ghi.

## Bộ nhớ & tìm kiếm

### (chung)

- **Chuyển memory sang từng mục** (nâng cao) — Vault còn memory kiểu cũ (_agent/memory.md một file) thì chuyển sang mỗi điều nhớ một file.

### Tìm theo nghĩa

Tìm note theo ý nghĩa, không chỉ từ khoá — ví dụ tìm "máy chủ ảo" sẽ ra cả note dùng từ "VPS". Sau khi bật, bấm Rebuild index để phân tích vault; tính năng tìm kiếm của trợ lý sẽ dùng cả hai cách (từ khoá + ý nghĩa). Embedding qua Gemini API: nội dung note được gửi đến dịch vụ này (có thể loại trừ folder nhạy cảm, hoặc dùng Ollama-local để không gửi gì ra ngoài). Index lưu tại máy, không đồng bộ.

- **Tìm theo nghĩa** — Tắt = Pie Agent dùng keyword như cũ. Bật = $$SEARCH$$ trộn thêm semantic (cần index đã build).
- **Nguồn embedding** — Gemini (Google) hoặc OpenAI-compatible (OpenAI / 9router / Ollama-local / self-host). Đổi nguồn/model/dims → phải Rebuild.
- **Gemini API key** — Key cho embedding: Gemini (aistudio.google.com/apikey) hoặc endpoint OpenAI-compatible (bỏ trống nếu Ollama local).
- **Base URL** (nâng cao) — Endpoint gốc, KHÔNG kèm /embeddings. Ollama-local: http://localhost:11434/v1 · OpenAI: https://api.openai.com/v1 · 9router/self-host: URL của bạn.
- **Model embedding** (nâng cao) — Tên model embedding theo nguồn (gemini-embedding-001, embeddinggemma, text-embedding-3-small…).
- **Số chiều (dims)** (nâng cao) — Số chiều vector; bấm Test để embed thử + tự nhận số chiều model trả. Đổi phải Rebuild.
- **Nén index** (nâng cao) — float32 / int8 / binary + rescore. Đổi rồi phải Rebuild để áp.
- **Tự cập nhật khi note đổi** (nâng cao) — Bật: note sửa/thêm/xóa → tự embed lại (chỉ chunk đổi, debounce 8s) — khỏi bấm Rebuild tay. Chỉ chạy khi đã có index.
- **Mở rộng theo wikilink (link-expansion)** (nâng cao) — Bật: sau semantic, đi 1-hop theo [[link]] từ note-hit (bỏ qua note MOC/hub) → chấm lại độ liên quan → bổ sung note mắt-xích mà semantic bỏ sót. Hợp câu hỏi tổng hợp trên cụm note link-dày. Không tốn API thêm.
- **Rerank kết quả (Voyage)** (nâng cao) — Bật: xếp lại top-K bằng cross-encoder Voyage rerank-2.5 (precision cao hơn). Free 200M token. Fail-open nếu lỗi.
- **Voyage API key** (nâng cao) — dashboard.voyageai.com — dùng cho rerank-2.5.
- **Ưu tiên tri thức hiện hành** (nâng cao) — Khi 2 note cùng mức liên quan, bài có trạng thái chính thức (quyết định, quy trình, note đã hoàn chỉnh) được xếp trước note nháp/ghi chú vội. Nhận biết qua frontmatter type/status.
- **Ưu tiên note mới hơn** (nâng cao) — Khi 2 note cùng mức liên quan, bài cập nhật gần đây được xếp trước bài cũ — giúp câu trả lời phản ánh tình trạng hiện tại thay vì bản cũ.
- **Nhận diện note đã bị thay thế** (nâng cao) — Nếu note khai báo nó thay thế một note cũ (supersedes), note cũ sẽ không được xếp cao nữa và trợ lý sẽ ghi chú 'note này đã được thay thế' khi trích dẫn. Tránh trả lời bằng thông tin đã hết hiệu lực.
- **Dựng lại chỉ mục** — Quét vault → chunk → embed (incremental). Tiến trình hiện dưới nút; Dừng để hủy giữa chừng.

### Độ tin cậy

- **Kiểm lại sau khi ghi** — Sau mỗi WRITE/APPEND/REPLACE/DELETE/MOVE, Pie Agent đọc lại file kiểm chứng trước khi báo xong (deterministic, không tốn LLM). Tắt = quay về hành vi cũ.

### Sổ cái

- **Kiểm lại N claim mỗi lượt bảo trì** (nâng cao) — Mỗi lượt bảo trì (theo chu kỳ bảo trì), tìm nguồn mới cho tối đa N claim "cần kiểm lại" (ưu tiên số liệu → note được liên kết nhiều → quá hạn lâu nhất). Mỗi claim tốn vài lượt web search + model (NLI). Chỉ thêm nguồn chưa duyệt + liên kết — không sửa note, không loại nguồn. Hết quota → tự dừng. 0 = tắt. Mặc định 10.
- **Bước 1 · Gắn uid cho vault** (nâng cao) — Note trợ lý quản (llm_managed) chưa có uid thì sổ cái không theo dõi được (không claim, không confidence, không cảnh báo). Bấm để XEM TRƯỚC — chỉ ghi khi anh bấm Áp dụng; có backup; chỉ đổi dòng uid.
- **Bước 2 · Tách claim cho note chưa có claim** (nâng cao) — Note đã có uid và có nguồn trong capture nhưng chưa từng tách claim → trợ lý đọc nguồn, tách claim vào sổ cái. Chạy theo lô (mỗi note 1 lượt gọi model), Dừng / chạy tiếp được. Chỉ ghi sổ cái, KHÔNG sửa note.

## Web & nghiên cứu

### (chung)

Bật $$WEB_SEARCH$$ (Exa ⇄ Tavily ⇄ Firecrawl ⇄ SearXNG self-host, fallback tự động) + $$WEB_FETCH$$ (Jina → Firecrawl → fetch thẳng) cho agent. Nội dung web được đánh dấu UNTRUSTED + trung hoà token chống prompt-injection; URL nội bộ bị chặn (SSRF).

- **Tìm trên web** — Tắt = agent không thấy lệnh web. Bật mới expose $$WEB_SEARCH$$/$$WEB_FETCH$$.
- **Nguồn tìm ưu tiên** — Provider gọi trước; lỗi/hết quota/0 kết quả sẽ tự rớt sang provider còn lại (fallback chain). Provider thiếu key bị bỏ qua.
- **Exa API key** — https://exa.ai — neural search. Để trống thì bỏ qua Exa, dùng thẳng Tavily.
- **Tavily API key** (nâng cao) — https://app.tavily.com — free 1.000 lượt/tháng. Để trống thì bỏ qua Tavily.
- **Firecrawl API key** (nâng cao) — https://firecrawl.dev — dùng cho cả $$WEB_SEARCH$$ (fallback) và $$WEB_FETCH$$ (scrape markdown sạch). Để trống thì bỏ qua Firecrawl.
- **SearXNG (self-host)** (nâng cao) — Instance SearXNG tự host (đã bật output JSON) — miễn phí, không cần API key. 3 ô: URL · basic-auth user · password.
- **Jina API key (tuỳ chọn)** (nâng cao) — https://jina.ai — để trống vẫn chạy $$WEB_FETCH$$ (rate-limit thấp hơn). Có key = nhanh/ổn định hơn.
- **Giới hạn ký tự mỗi lần fetch** (nâng cao) — Cắt nội dung trang để bảo vệ context (đặc biệt Ollama 32k). Default 6000.

### Deep Research

Chế độ $$DEEP_RESEARCH: chủ đề$$ — leader chia nhiều góc → subagent tìm web song song → report nhiều mục có citation + cổng độ tin cậy. Cần bật Web Search. Report đáp vào 2.INPUT/Research (hoặc <dự án>/docs khi mở note dự án).

- **Cần bật Tìm trên web để chạy** — Deep Research tìm web cho từng góc; khi Tìm trên web tắt thì không chạy được (vẫn sửa cấu hình được).
- **Số góc nghiên cứu** — Số góc nghiên cứu (3 persona + 1 nền). Trần 6.
- **Song song** (nâng cao) — Số subagent chạy cùng lúc. Trần 4 (tránh rate-limit provider).
- **Vòng web / góc** (nâng cao) — Số vòng search→fetch tối đa mỗi góc.
- **Trần thời gian / subagent (phút)** (nâng cao) — Quá giờ → dừng góc đó, vẫn tổng hợp phần đã có.
- **Trần thời gian / run (phút)** (nâng cao) — Quá giờ → dừng cả run, tổng hợp brief đã về.
- **Trần thời gian synthesis (phút)** (nâng cao) — Chờ bước tổng hợp report (model chính, non-stream). Quá giờ → ghép tạm từ brief. Model mạnh (Opus…) viết report dài nên để rộng (5–8').
- **Model subagent** (nâng cao) — Model chạy subagent. Leader tổng hợp LUÔN dùng model chính.
- **Folder báo cáo** — Rỗng = 2.INPUT/Research. Bối cảnh dự án tự đổi sang /docs.
- **Verify-pass (LLM-judge)** (nâng cao) — Chống claim bịa KHÔNG citation (đắt token). OFF mặc định. Bật nên chọn profile judge mạnh khác model sinh.
- **Sàn nguồn chính thống (authority floor)** (nâng cao) — Corpus có ít hơn N nguồn Primary+Secondary → tự chạy THÊM 1 lượt tìm nguồn chính thống (tốn ~1 subagent/run). 0 = tắt. Mặc định 2.
- **Profile judge (verify-pass)** (nâng cao) — Model chấm verify-pass — nên chọn model MẠNH khác model sinh. Rỗng = model chính.
- **NLI verifier (chấm nghĩa cross-provider)** (nâng cao) — Bắt 'quote verbatim nhưng KHÔNG entail claim' — citation-ma nguy hiểm nhất gate-đếm bỏ lọt. BỌC CHẶT: chỉ chấm claim supported+định-lượng+có-quote (cap 12) bằng provider KHÁC model sinh. ON mặc định; không có provider chéo → tự bỏ qua.
- **Profile chấm NLI** (nâng cao) — Model chấm entailment — BẮT BUỘC khác provider model sinh. Rỗng = tự chọn provider khác đang cấu hình. Không có provider khác → NLI tự bỏ qua.
- **Re-search per-claim (củng cố claim yếu)** (nâng cao) — Claim WEAK (unsupported/verification-failed/source-missing) → 1 lượt tìm nguồn CHÍNH THỐNG nhắm ĐÚNG claim đó → viết lại câu citing nguồn mới → re-gate. Tốn thêm ~N subagent/run. OFF mặc định (đắt).
- **Trần claim re-search / run** (nâng cao) — Số claim yếu tối đa được re-search mỗi run (bọc chi phí).
- **TTL workspace (ngày)** (nâng cao) — Dọn _agent/research// quá hạn (maintenance).

### YouTube

yt-dlp — fallback khi YouTube chặn caption trực tiếp. Cài: pip install yt-dlp hoặc brew install yt-dlp.

- **Đường dẫn yt-dlp** (nâng cao) — Để 'yt-dlp' nếu trong PATH; GUI macOS thường thiếu /opt/homebrew/bin → nhập absolute path.

## Kết nối

### MCP

Mỗi server cho trợ lý thêm công cụ. Tool chỉ đọc tự chạy. Hỏi trước và Tự sửa note: tool ghi, xoá, không hoàn tác được hoặc tốn phí hỏi trước từng lần. Tự động: không thẻ hỏi, nhưng việc không hoàn tác được chỉ chạy khi đúng yêu cầu của bạn. Tool MCP chạy ngoài tường của Pie (đọc được cả vùng Riêng tư nếu server có quyền): chỉ thêm server bạn tin. Bấm một server để sửa lệnh, timeout, biến môi trường.

- **MCP server** — Mỗi server (stdio/http) một hàng: bật/tắt ngay tại hàng; bấm vào để kiểm tra, khởi động lại, sửa lệnh · timeout · biến môi trường hoặc xoá.
- **NotebookLM (khi không có Pro)** — Bản không có Pro (kể cả Pro hết hạn) bật/tắt NotebookLM gọn tại đây; bản Pro sửa trong thẻ MCP server.
- **Cho engine CLI** — MCP bạn đã cấu hình trong Claude Code / Codex / Antigravity / OpenCode: mặc định Pie chặn hết, bật cái nào thì phiên CLI sau có tool của MCP đó.
- **Thêm MCP server** — Chọn cấu hình mẫu rồi bấm Thêm. Điền URL/command + token ở entry vừa tạo.

### Chạy chương trình trên máy

- **Tin vault này chạy chương trình** — Skill trong vault chạy chương trình trên máy qua Hành động, trong Sandbox. Tin một lần cho cả vault (gắn với máy này); Mạng và Chạy vắng người bật riêng từng Hành động. Chỉ có trên máy tính.
- **Sandbox** — Kiểm tra Sandbox trên máy này chặn được những gì; nút Kiểm lại chạy lại.
- **Đề xuất từ skill** — Hành động của skill chưa dùng được (vault chưa tin, hoặc nhiều skill khai trùng id); Tin vault để dùng.
- **Hành động** — Hành động chạy được; bấm một Hành động để bật / tắt Mạng và Chạy vắng người, tắt hoặc xoá.
- **Chương trình** — Chương trình Hành động được gọi, thư mục đọc thêm (nút Sửa), nút Dò tìm và Thêm tay.
- **Định nghĩa bị loại** (nâng cao) — Định nghĩa sai kèm lý do.
- **Thêm Hành động (JSON)** (nâng cao) — Tự khai một Hành động bằng JSON; chạy ngay khi vault đã được tin.

### Google Workspace

Kết nối Google Workspace (Gmail, Drive, Docs, Sheets, Calendar, Slides, Forms, Tasks, Danh bạ, Chat, Apps Script) cho agent bằng chính OAuth client của bạn, không cần MCP server. Muốn dùng một MCP Google riêng (ví dụ google_workspace_mcp) thì thêm như MCP thường ở mục MCP

- **Đăng nhập bằng OAuth client của bạn** — Tạo OAuth client riêng trong Google Cloud của bạn (loại Desktop app), dán Client ID và Client secret rồi đăng nhập. Token chỉ nằm trong kho bí mật của Obsidian.

### Pancake

Pancake — đọc chat Zalo/FB khách (pages.fm) để phân tích / tư vấn bán. Token = page_access_token của page (Pancake → cấu hình → API). Lưu trong data.json (không commit).

- **Pancake** — Cho phép $$PANCAKE_TOOL$$ (list_pages / list_conversations / get_messages / summary).
- **Ẩn danh khách trước khi gửi LLM** (nâng cao) — BẬT: thay tên → [Khách], SĐT → [SĐT] trước khi đưa chat vào model. Tắt nếu cần danh tính thật để đối chiếu CRM.
- **Tải ảnh về vault** (nâng cao) — BẬT: kéo hội thoại sẽ tải ảnh về vault (folder gitignore) + nhúng vào note (xem inline, AI đọc được). TẮT: chỉ giữ URL ảnh (không tải, không phình vault).
- **Page Pancake** — Mỗi page: nhãn, page_id, page_access_token; thêm / xoá page.

### GitHub

Khi paste URL hoặc $$WEB_FETCH$$ link github.com (repo · issue · PR · file · thư mục), trợ lý gọi GitHub API (repo: metadata + README; issue/PR: nội dung + bình luận; file: nội dung; thư mục: README + danh sách). PAT CHỈ gửi tới api.github.com — cần để đọc repo PRIVATE. Empty token = anonymous (60 req/h, public only). Tạo PAT: github.com/settings/tokens — scope public_repo (public) hoặc repo (private).

- **GitHub token (PAT)** — Lưu local trong data.json. Không sync lên cloud. Để trống = dùng anonymous.
- **Kiểm tra kết nối** (nâng cao) — Gọi /user (nếu có token) hoặc /rate_limit (nếu anonymous) để verify token hoạt động.

## Giọng nói

### Đọc

- **Đọc trả lời bằng giọng nói** — Tắt thì Pie chỉ trả lời bằng chữ. Bật là đọc mỗi câu trả lời; đang đọc mà muốn im thì bấm nút Dừng đọc trong khung chat.
- **Tốc độ đọc** — Nghe tự nhiên với trợ lý là hơi nhanh một chút.
- **Nguồn lỗi thì đọc bằng giọng máy** (nâng cao) — TẮT (khuyến nghị): nguồn anh chọn mà lỗi (hết quota, mất mạng, sai key) thì Pie BÁO LỖI và không đọc — máy này chỉ có một giọng Việt là Linh (nữ) nên tự đọc bằng nó là đổi hẳn giọng giữa câu trả lời. BẬT: tự hạ cấp xuống giọng máy để luôn có tiếng.
- **Nghe thử** — Đọc một câu mẫu bằng đúng cài đặt ở trên (thanh "Pie đang đọc…" hiện luôn nguồn giọng thật đang dùng).
- **Nguồn giọng trên máy tính** — Nguồn giọng khi mở trên máy tính. Bấm mở card bên dưới để cấu hình chi tiết từng nguồn.
- **Nguồn giọng trên điện thoại** — Nguồn giọng khi mở trên điện thoại; kèm dòng trạng thái mỗi thiết bị đọc bằng gì.
- **Thẻ nguồn giọng** (nâng cao) — Mỗi nguồn (giọng máy, Gemini, OpenAI, provider, VieNeu) một thẻ: giọng, model, phong cách đọc, key riêng, đọc thử.

### Nghe

Nút mic + đính kèm audio/video → transcript. Quản lý nhiều STT profile (Local whisper.cpp · Whisper API · Gemini) giống provider LLM. Chọn profile riêng cho desktop và điện thoại — engine Local KHÔNG chạy trên điện thoại nên mobile phải chọn Gemini/Whisper.

- **Nguồn nhận dạng giọng nói** — Chọn cách Pie nghe. "Trên máy" chạy offline và miễn phí (cần tải model 1 lần); Gemini/Whisper là dịch vụ cloud, cần API key. Danh sách chi tiết để thêm/sửa ở mục Nâng cao.
- **Ngôn ngữ nói** — Tự nhận diện Việt + Anh, hoặc chọn cứng một thứ tiếng khi mic hay ồn.
- **Kiểm tra mic** — Nói thử một câu để xem Pie nghe đúng chưa. Kết quả chỉ hiện thông báo — KHÔNG gửi cho AI, không dính vào ô soạn.
- **Profile nghe trên máy tính** (nâng cao) — Áp dụng cho nút mic + file đính kèm khi mở trên máy tính.
- **Profile nghe trên điện thoại** (nâng cao) — Local (whisper.cpp) KHÔNG chạy trên điện thoại — chọn Gemini/Whisper. Pie Agent tự dùng profile này khi mở trên mobile.
- **Từ vựng riêng (whisper.cpp)** (nâng cao) — Tên riêng/thuật ngữ bạn hay nói, cách nhau bằng dấu phẩy hoặc xuống dòng — whisper.cpp chép đúng tên riêng hơn. Chỉ chạy trên máy, không gửi đi đâu. Tối đa ~350 ký tự.
- **Thêm profile nghe** (nâng cao) — Chọn engine rồi bấm Thêm.
- **Profile nghe** (nâng cao) — Mỗi profile nghe một thẻ: tên, engine, model, key, endpoint, ngôn ngữ, đường dẫn whisper-cli / ffmpeg.

### Chế độ trò chuyện

- **Chế độ trò chuyện liên tục** — Nói xong tự gửi, Pie trả lời rồi tự đọc, xong nghe tiếp. Mặc định TẮT.
- **Tự dừng ghi khi im (ms)** (nâng cao) — Dùng cho chế độ trò chuyện liên tục. 1200ms là vừa.
- **Ngắt lời khi đang đọc** (nâng cao) — Đang đọc mà bạn nói vào là tự tắt tiếng để nghe tiếp.

### Live Voice

- **API key Gemini** — Live Voice dùng Gemini Live nên CẦN API key Gemini: thêm một profile "Google" có API key ở mục profile.
- **Avatar 3D Piebot** (nâng cao) — Thay quả cầu bằng Piebot 3D cử động theo buổi nói (vẫy chào, nghe, nói, gõ máy khi trợ lý làm). Máy không chạy được 3D thì tự dùng quả cầu.
- **Giọng Live mặc định** — Giọng Pie dùng trong buổi Live Voice (30 giọng của Gemini Live).
- **Nghe thử giọng Live** — Pie chào một câu bằng giọng đã chọn, qua Gemini Live (tốn vài giây cước Live — rất nhỏ).

## Tự động & bảo trì

### Lịch tự chạy

Pie Agent tự chạy prompt theo lịch khi Obsidian đang mở (catch-up, không cần cron ngoài). Kiểu lặp: hằng ngày · hằng tuần (chọn thứ) · mỗi N ngày · mỗi N giờ. Lỡ giờ vì tắt máy → chạy bù lần mở sau.

- **Lịch** — Mỗi lịch một thẻ: bật/tắt, kiểu lặp (hằng ngày · hằng tuần · mỗi N ngày · mỗi N giờ), giờ, prompt, model, chạy ngay, xoá.
- **Thêm lịch** (nâng cao) — Tạo một lịch mới (tự chạy prompt theo giờ khi Obsidian đang mở).

### Bảo trì vault

- **Chế độ bảo trì** — off = tắt · deterministic = chỉ JS cơ học (rename naming, snapshot, fix config path) · auto = thêm Pie Agent (LLM) tự sync index/MOC/routing.
- **Folder nguồn thô (inbox ingest)** — Tên folder chứa source thô đầu vào. Ingest MOVE source gốc vào đây để lưu trữ; stats/lint dùng nó để phân loại CAPTURE. Mặc định "1.CAPTURE".
- **Tự đổi tên folder/file** (nâng cao) — MẶC ĐỊNH tắt (an toàn — không đè kết cấu của bạn). off = không đổi · preview = chỉ ghi danh sách đề xuất vào maintenance-report · apply = thực sự đổi tên. Việc regen index/MOC/routing vẫn chạy dù mục này off.
- **Quy ước tên folder** (nâng cao) — Chọn 1 kiểu phổ biến, hoặc 'Tuỳ chỉnh' để tự viết quy ước riêng. Mặc định off = không đổi.
- **Luật tên folder (regex)** (nâng cao) — Quy ước riêng: mỗi dòng 1 luật dạng  regex => thay-thế  (áp tuần tự, cờ g). VD:  \s+ => -  (đổi khoảng trắng thành gạch nối) ·  ^draft- =>  (bỏ tiền tố).
- **Quy ước tên file** (nâng cao) — Tách RIÊNG khỏi folder. Đổi tên file có thể ảnh hưởng wikilink — nên chạy 'preview' trước.
- **Luật tên file (regex)** (nâng cao) — Quy ước riêng: mỗi dòng 1 luật dạng  regex => thay-thế  (áp tuần tự, cờ g). VD:  \s+ => -  (đổi khoảng trắng thành gạch nối) ·  ^draft- =>  (bỏ tiền tố).
- **Git checkpoint trước khi chạy** (nâng cao) — Tạo commit điểm khôi phục trước mỗi lần bảo trì. Chỉ có tác dụng khi vault là git repo; vault không có git thì bảo trì chạy như khi tắt mục này.
- **Đồng bộ context khi bảo trì** (nâng cao) — Bật: mỗi lần bảo trì tự sinh CLAUDE.md + AGENTS.md ở root từ _agent/CLAUDE.md (cho Claude/Codex/Antigravity/Hermes đọc). An toàn — KHÔNG đè file root bạn viết tay (chỉ ghi file có nhãn auto-gen hoặc chưa tồn tại). Tắt mặc định.
- **Scan lại cấu trúc (reconcile)** (nâng cao) — Quét folder thật → regen folders.md + index → đối chiếu routing/mode-routing với cấu trúc THẬT. 'Chỉ đề xuất' = ghi _agent/reconcile-report.md; 'Để Pie Agent áp' = giao LLM tự bổ sung routing/index (cần onboard). KHÔNG đổi tên, KHÔNG đè file viết tay.
- **Chạy bảo trì ngay** — Chạy bảo trì thủ công ngay bây giờ; hiện lần chạy gần nhất.
- **Sửa link chết an toàn** (nâng cao) — Quét link chết trong note nội dung, tự sửa những link mà đích TỒN TẠI (chỉ sai hoa/dấu/path) — có xem trước trước khi ghi. KHÔNG đụng forward-link (đích chưa tồn tại) hay link mơ hồ (khớp nhiều note).

### Tự cải thiện

Sau mỗi ~N lượt tool/turn trong phiên, Pie Agent chạy 1 sub-agent review NỀN (không chặn chat) tự rút bài học vào memory (mục feedback) và cạm bẫy skill (cam-bay.md), tạo skill mới. Mỗi lần sửa skill có backup version ở 5.RESOURCE/skills/. An toàn bằng path-allowlist ở tầng code (chỉ đụng _agent/ memory/log/skills/cạm bẫy skill).

- **Tự cải thiện** — Tắt = quay về cũ (chỉ reflect khi đóng chat/Stop).
- **Xem lại sau mỗi N lượt** (nâng cao) — Số lượt tool HOẶC user-turn giữa 2 lần review. Nhỏ = học dày hơn nhưng tốn token hơn.
- **Số vòng tối đa mỗi lần xem lại** (nâng cao) — Số lần gọi LLM để đọc skill rồi patch. 1–5.
- **Số version backup mỗi skill** (nâng cao) — Giữ N bản mới nhất trong 5.RESOURCE/skills//.

## Hệ thống

### Bản Pro & cập nhật

- **Cập nhật lên bản Pro mới** — Kéo bản Pro mới nhất về (dùng Member key đã lưu); bản Free: kích hoạt / mua Pro.
- **Member key** — Key Pro của bạn — dùng để nhận bản cập nhật Pro.
- **Tự kiểm tra bản mới** — Đọc version công bố trên pieofmind.work; có bản mới thì hiện thông báo kèm link tải.
- **Feed URL** (nâng cao) — Nơi công bố version (mặc định pieofmind.work). Ít khi cần đổi.
- **Kiểm tra ngay** — Kiểm tra bản mới ngay; hiện lần kiểm tra gần nhất.
- **Đồng bộ nội dung từ bản mới** (nâng cao) — So skill + template trong bundle plugin với vault, thêm cái mới + cho chọn cập nhật cái đã có.

### Ghi chú phát hành

- **Ghi chú phát hành** — Những gì mới và đã sửa ở các bản gần đây — gộp cả bản bạn đã bỏ qua; bấm "Đánh dấu đã xem" khi đọc xong.

### Thử nghiệm

- **Hiện chữ theo từng token (máy tính)** (thử nghiệm) — Chỉ khi Event-log mode BẬT: chữ trả lời chạy dần theo token (markdown view sống), lệnh $$…$$ kết tinh thành chip khi đóng. Gặp lỗi/rỗng tự dùng lại đường không-stream. Chỉ desktop.
- **Gọi tool kiểu native** (thử nghiệm) — Model gọi tool bằng functionCall cấu trúc thay $$CMD$$ (hết lỗi sai cú pháp). CHỈ khi Event-log mode BẬT. Cảnh báo: với provider Antigravity, request sẽ lệch fingerprint app Antigravity → Google có thể anti-abuse flag/BAN account. An toàn hơn: login gemini-oauth (Google trực tiếp). Tool chưa có schema vẫn dùng $$CMD$$.
- **Bộ chấm goal** (thử nghiệm) — BẬT: lời "xong" của trợ lý chỉ là Đề nghị hoàn thành (kèm bằng chứng); sau mỗi round goal, một model riêng (model phụ / aux) đọc transcript và kết luận Đạt (goal xong) / Chưa đạt (lý do thành chỉ dẫn round sau) / Bế tắc (dừng, chờ anh). Mỗi round tốn thêm 1 lần gọi model phụ. TẮT: trợ lý tự đánh dấu xong khi kèm bằng chứng. Đổi model phụ → nên đo lại bộ chấm (scripts/eval/goal-evaluator-measure.mjs).
- **Tự ghi bug khi vi phạm bất biến (dev)** (thử nghiệm) — Chỉ dành cho phát triển/test. BẬT → giám sát bất biến (khởi đầu: MSG-NO-LOSS) mỗi lượt; vi phạm → ghi vào _agent/candidates/queue..jsonl (chờ gắn nhãn thành GOLDEN test). Zero behavior change khi TẮT.
