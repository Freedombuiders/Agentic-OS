# Nguồn gốc code: bảng để chủ dự án ký từng dòng

Lập ngày 2026-11-27, trên commit `3554822`; bổ sung sau khi gộp `main` (thêm `modules/social`, `src/mobile`, `spikes/voice`). Tài liệu này chỉ chép lại những gì hồ sơ trong repo tự khai. Nó **không** kết luận phần nào đã sạch về quyền. Chủ dự án đọc và ký từng dòng.

## Kết quả check-provenance chung

- Lệnh: `node scripts/check-provenance.mjs`, chạy từ gốc repo.
- Kết quả: `provenance: 0 hit(s), 0 ZaloCRM mention(s)`, thoát mã 0.
- Chỉ mục so sánh: `scripts/provenance/upstream-index.txt`, dòng đầu `# upstream-commit de190cf1f088ca919ea8d6161c4672d6dbf960e0 window=8 hashes=86639`. Đó là `upstream/main` của ClaudeClaw.
- Không có file `scripts/provenance/allow.txt`, tức là không có ngoại lệ nào được bỏ qua.

Giới hạn của lệnh này:

- Nó chỉ so với code của upstream ClaudeClaw. Nó không so với ZaloCRM, Paperclip, OpenFilm, FireRed-OpenStoryline, open-edit, video-use hay bất kỳ nguồn nào khác.
- Nó chỉ tìm các đoạn 8 dòng liên tiếp, sau khi chuẩn hoá (bỏ khoảng trắng thừa). Đoạn ngắn hơn, hoặc đoạn đã đổi tên biến, sẽ không bị bắt.
- Nó bỏ qua dòng tầm thường: dòng dưới 12 ký tự, dòng chỉ có dấu câu, dòng `import`/`export ... from`, comment ngắn dưới 30 ký tự.
- Nó bỏ qua thư mục `node_modules`, `dist`, `data`, `workspaces`, `.git`, `web/dist`, `scripts/provenance`; bỏ file lớn hơn 1,5 MB và file không thuộc các đuôi `.ts .tsx .js .mjs .cjs .css .py .sh .sql .html .md .json .yaml .yml` (ví dụ ảnh, `LICENSE`, `NOTICE`).
- Việc tìm chữ "ZaloCRM" bỏ qua `modules/zalo/`, `docs/`, `scripts/` và các file ghi công.
- **Qua được lệnh này không chứng minh code sạch.**

## Cách đọc bảng

- **GỐC** là bản riêng của chủ dự án: bản FreedomOS riêng, tức fork riêng `claudeclaw-os` (BUILD-PLAN dòng 4). **upstream** là ClaudeClaw (`upstream/main`).
- Với các module mang từ GỐC sang, hồ sơ trong repo nói: phần được mang sang là code chủ dự án tự viết trong bản riêng, không phải code của upstream ClaudeClaw. Nguồn của lời này là `THIRD_PARTY_NOTICES.md` mục 2 (dòng 62–72) và dòng 3 của `modules/*/PORTING.md` ("Source: GỐC (fork-only files, none exist in upstream/main)"). Đây là **lời tự khai** của repo, không phải bằng chứng về quyền.
- Loại A, B, C, D lấy từ `docs/dev/BUILD-PLAN.md` dòng 14–17: A là copy nguyên file chỉ có ở GỐC; B là copy rồi nối lại import; C là viết lại file có ở upstream, giữ tên hàm và props; D là file có gốc ZaloCRM.
- "Commit gốc `ffec482`" là commit đầu tiên của repo. Nó gộp sẵn 1.001 file, gồm cả code port. Vì vậy, thư mục có lần thêm đầu ở commit này thì lịch sử git không cho biết code được viết ở đâu.
- Cột check-provenance ghi số đoạn trùng, kèm số file và số cửa sổ 8 dòng đã đem so. Thư mục có 0 cửa sổ thì thực tế không có gì được so.
- Cột cuối để trống. Chủ dự án ghi "đồng ý", "sửa" hoặc ghi chú, rồi ký.

## Bảng

| Thư mục | Nguồn gốc (theo hồ sơ trong repo) | Giấy phép | Ghi chú bản quyền của bên khác | Kết quả check-provenance | Chủ dự án xác nhận |
|---|---|---|---|---|---|
| `modules/_lib` (trừ `care-kit`) | `composio.ts`: mang từ GỐC `src/fbstudio/composio.ts`, hồ sơ ghi là code chủ tự viết (THIRD_PARTY_NOTICES mục 2). `content-feed.ts` (`6e9f3c8`), `idea-intake.ts` (`728e750`), `media-tools/` (`c6f8d83`): không có hồ sơ port; theo lịch sử git được viết mới trong repo này. `fb-types.ts` (commit gốc), `kol-bridge.ts`, `source-path.ts` (`e7aba48`, commit cũng mang module port sang): chưa rõ, cần chủ dự án xác nhận. | MIT (LICENSE gốc) | Không thấy | 0 trùng (14 file, 1.770 cửa sổ) | &nbsp; |
| `modules/_lib/care-kit` | Mang từ GỐC `src/customer-care/{domain/*,connectors/contract}.ts`, dùng nguyên, thêm `index.ts` (THIRD_PARTY_NOTICES mục 2; `docs/dev/notices-pending.md`). Hồ sơ ghi là code chủ tự viết. | MIT | Không thấy | 0 trùng (6 file, 748 cửa sổ) | &nbsp; |
| `modules/_template` | Không có hồ sơ port. Lần thêm đầu là commit gốc `ffec482`: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (8 file, 100 cửa sổ) | &nbsp; |
| `modules/ads` | Mang từ GỐC `src/fbstudio/ads` (`PORTING.md` dòng 3; `docs/dev/port/ads.json`: 37 file, A 7, B 30; THIRD_PARTY_NOTICES mục 2). Hiện có 55 file; phần ngoài manifest được thêm sau trong repo. | MIT | Không thấy | 0 trùng (55 file, 5.628 cửa sổ) | &nbsp; |
| `modules/care` | Mang từ GỐC `src/customer-care` (`PORTING.md` dòng 3; `care.json`: 307 mục, A 246, B 61, 271 còn đúng đường dẫn; mục 2). Hiện có 334 file. | MIT | Không thấy | 0 trùng (334 file, 37.004 cửa sổ) | &nbsp; |
| `modules/crm` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`e879cca`, 2026-11-26, T08). | MIT | Không thấy | 0 trùng (30 file, 1.621 cửa sổ) | &nbsp; |
| `modules/dream` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`c6f8d83`, 2026-11-26, D1). | MIT | Không thấy | 0 trùng (28 file, 3.361 cửa sổ) | &nbsp; |
| `modules/finance` | Mang từ GỐC (`PORTING.md` dòng 3 và dòng 62 "FreedomOS, owner-only: absent from upstream/main"; `finance.json`: 12 file loại B). THIRD_PARTY_NOTICES mục 2 chưa nêu tên module này. | MIT | Không thấy | 0 trùng (43 file, 2.951 cửa sổ) | &nbsp; |
| `modules/gmail` | Mang từ GỐC `src/email` và `src/customer-care/connectors/email` (`PORTING.md` dòng 3; `gmail.json`: 34 file, A 7, B 27; mục 2). | MIT | Không thấy | 0 trùng (47 file, 4.836 cửa sổ) | &nbsp; |
| `modules/kol` | Mang từ GỐC (`PORTING.md` dòng 3 và dòng 157 "toàn bộ file là của chủ, không có file nào trong `upstream/main`"; `kol.json`: 17 mục). Mục 2 chưa nêu tên module này. | MIT | Không thấy | 0 trùng (147 file, 20.793 cửa sổ) | &nbsp; |
| `modules/learn` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`80e3479`, 2026-11-26, T14). | MIT | Không thấy | 0 trùng (39 file, 4.108 cửa sổ) | &nbsp; |
| `modules/marketing` | Mang từ GỐC `src/fbstudio` (`PORTING.md` dòng 3; `marketing.json`: 101 file, A 32, B 69; mục 2). | MIT | Không thấy | 0 trùng (141 file, 15.260 cửa sổ) | &nbsp; |
| `modules/radar` | Mang từ GỐC `src/radar/**`, `web/src/pages/radar/**`, `web/src/lib/radar.ts`, gồm cả phần chưa commit ở GỐC (`PORTING.md` dòng 1–3; `radar.json`). `PORTING.md` dòng 26 liệt kê file viết thêm, không từ GỐC. Mục 2 chưa nêu tên module này. | MIT | Không có. `server/defaults.ts` chỉ chứa chữ "copyright" làm từ khoá tìm tin. | 0 trùng (77 file, 6.644 cửa sổ) | &nbsp; |
| `modules/social` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`8802998`, 2026-11-27, T12). | MIT | Không thấy | 0 trùng (20 file, 1.838 cửa sổ) | &nbsp; |
| `modules/video` | Mang từ GỐC `src/video-edit`, `video-create`, `video-studio` (`PORTING.md` dòng 3 và 185; `video.json`: 20 mục). Có thêm code viết lại theo bốn dự án mở (THIRD_PARTY_NOTICES mục 6–9). Mục 2 chưa nêu tên module này. | MIT cho phần của repo; các đoạn lấy từ OpenFilm và video-use giữ MIT, từ FireRed-OpenStoryline và open-edit giữ Apache-2.0 | Có ghi nguồn ở đầu file: `server/edit/overrides.ts`, `server/edit/plan-ops.ts`, `server/edit/pipeline/composition-v2/overrides.ts` (OpenFilm, MIT); `server/edit/assets/beats.ts`, `server/edit/assets/prompts.ts`, `server/edit/assets/indexer.ts` trên hàm `frameTimes` (FireRed-OpenStoryline, Apache-2.0); `server/edit/pipeline/speech-probe.ts`, `server/edit/pipeline/transcribe.ts` (open-edit, Apache-2.0); `server/edit/pipeline/normalize.ts`, `server/edit/pipeline/composition-v2/captions.ts` (video-use, MIT). Chỉ ý tưởng: `agent/director.ts`, `assets/resolve.ts` (OpenStoryline, video-use, OpenMontage AGPL). **Chưa có trong THIRD_PARTY_NOTICES:** `docs/dung-nhanh-architecture.md` dòng 102 ghi lấy "Mã" từ motion-video-kit (MIT), nhưng không thấy ghi chú nào trong code; `server/edit/library/seed.ts` tải lúc chạy Google Fonts (OFL), Kenney (CC0), nhạc CC0/CC-BY, Noto Emoji (Apache-2.0), không nằm trong repo. | 0 trùng (270 file, 30.162 cửa sổ) | &nbsp; |
| `modules/zalo` | Mang từ GỐC `src/zalo` và `src/customer-care/connectors/zalo` (`PORTING.md` dòng 3; `zalo.json`: 90 mục, A 25, B 52, D 13). 12 file trong `server/` có gốc ZaloCRM (`full_crm/ZaloCRM`), theo `NOTICE` và THIRD_PARTY_NOTICES mục 3. | **AGPL-3.0-only** cho cả thư mục (`module.json`, `LICENSE`, `NOTICE`) | `NOTICE` liệt kê 12 file: `birthday-schedule.ts`, `birthday.ts`, `content.ts`, `group-broadcast.ts`, `history.ts`, `ingest.ts`, `limits.ts`, `rich-text.ts`, `schedule.ts`, `sender.ts`, `session.ts`, `template.ts`. Ví dụ `server/sender.ts` dòng 5 ghi "Ported from ZaloCRM's shared/zalo-operations.ts". Lệch nhỏ: manifest xếp `web/pages/ZaloAccounts.tsx` loại D, còn `NOTICE` chỉ ghi là file "nhắc tên ZaloCRM". Lệnh kiểm không so với code ZaloCRM. | 0 trùng (123 file, 17.351 cửa sổ) | &nbsp; |
| `src/access` | Không có hồ sơ port. Lần thêm đầu là commit gốc `ffec482`: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (6 file, 458 cửa sổ) | &nbsp; |
| `src/agents` | Như trên: commit gốc, chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (7 file, 415 cửa sổ) | &nbsp; |
| `src/api` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. `routes/integrations.ts` được viết trong repo theo `INTEGRATIONS-PLAN.md` (I1). | MIT | Không thấy | 0 trùng (31 file, 2.441 cửa sổ) | &nbsp; |
| `src/cli` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (3 file, 239 cửa sổ) | &nbsp; |
| `src/core` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. BUILD-PLAN dòng 16, 37–38 nói các file lõi như `db`, `logger`, `config` của upstream được viết lại theo cùng tên hàm (loại C). | MIT | Không thấy | 0 trùng (18 file, 819 cửa sổ) | &nbsp; |
| `src/integrations` | Mang từ GỐC `src/integrations/**` (`integrations.PORTING.md`: 29 dòng, loại B; `integrations.json`; `INTEGRATIONS-PLAN.md` dòng 3). Hiện có 52 file; phần ngoài hồ sơ (ví dụ `agenticos-cloud/`, `genbot-keys.ts`): chưa rõ, cần chủ dự án xác nhận. Mục 2 chưa nêu tên thư mục này. | MIT | Không thấy | 0 trùng (52 file, 3.852 cửa sổ) | &nbsp; |
| `src/mobile` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`a0d52c8`, 2026-11-27, T23). | MIT | Không thấy | 0 trùng (22 file, 2.111 cửa sổ) | &nbsp; |
| `src/modules` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. `compat/` là lớp viết lại giữ tên symbol của upstream (loại C; `docs/dev/port/compat-symbols.md`: 447 symbol). | MIT | Không thấy | 0 trùng (39 file, 1.573 cửa sổ) | &nbsp; |
| `src/packs` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`3ae54ac`, 2026-11-26, T22). | MIT | Không thấy | 0 trùng (10 file, 1.212 cửa sổ) | &nbsp; |
| `src/recos` | Không có hồ sơ port. Thêm ở `e7aba48`, commit cũng mang module port sang: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (3 file, 267 cửa sổ) | &nbsp; |
| `src/runtimes` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. Các file THIRD_PARTY_NOTICES mục 1 gắn với Paperclip (`grok.ts`, `process.ts`, `claude.ts`, `codex.ts`, `jsonl.ts`) đã bị xoá ở `820894b`, nhưng vẫn còn trong lịch sử git. | MIT | Không thấy ghi chú trong các file hiện có | 0 trùng (12 file, 942 cửa sổ) | &nbsp; |
| `src/setup` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`f825eaa`, 2026-11-27, G2). | MIT | Không thấy | 0 trùng (11 file, 1.369 cửa sổ) | &nbsp; |
| `src/shared` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (29 file, 2.968 cửa sổ) | &nbsp; |
| `src/teams` | `secrets.ts` mang từ GỐC (`teams.PORTING.md`, loại B). Các file khác thêm ở `e7aba48`, không có hồ sơ port: chưa rõ, cần chủ dự án xác nhận. | MIT | **Chưa có trong THIRD_PARTY_NOTICES:** `src/teams/secrets.ts` dòng 1 ghi "Ported from paperclipai/paperclip@1b4c803 server/src/services/company-portability.ts (MIT)". Chỉ `docs/dev/notices-pending.md` dòng 9 có ghi. | 0 trùng (7 file, 963 cửa sổ) | &nbsp; |
| `src/work` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (21 file, 1.968 cửa sổ) | &nbsp; |
| `src/main.ts` | Commit gốc, chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (1 file, 138 cửa sổ) | &nbsp; |
| `cloud/` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`7547316`, 2026-11-26, T19). | Chưa ghi riêng: `package.json` không có trường `license`, đang `private`. LICENSE gốc là MIT. | Không thấy. Thư viện `jose`, `fflate` chưa có trong THIRD_PARTY_NOTICES mục 4. | 0 trùng (64 file, 4.885 cửa sổ) | &nbsp; |
| `mobile/` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`e118490`, 2026-11-26, T24). | Như `cloud/`: chưa ghi riêng, LICENSE gốc MIT | Không thấy. Expo, React Native và font Be Vietnam Pro (`@expo-google-fonts`, OFL) chưa có trong mục 4. Ba ảnh `assets/images/*.png` không được quét; nguồn ảnh cần chủ dự án xác nhận. | 0 trùng (56 file, 14.104 cửa sổ) | &nbsp; |
| `packages/api-types` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`a627818`, 2026-11-26, T24). | Như `cloud/` | Không thấy | 0 trùng (3 file, 82 cửa sổ) | &nbsp; |
| `web/src/components` | Một phần mang từ GỐC (`core-web-lite.PORTING.md`: 37 dòng; `core-web-lite.json`, `core-web.json`; loại A/B). `PageHeader`, `PageState`, `Toggle`, `ConfirmModal`, `Pill`, `Modal` là loại C: viết lại theo props của file upstream (BUILD-PLAN dòng 39, 192). Phần còn lại: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (67 file, 3.012 cửa sổ) | &nbsp; |
| `web/src/pages` | Một phần mang từ GỐC (`core-web-lite.PORTING.md`: 6 dòng; `integrations-web.PORTING.md`: `connections/IntegrationsTab.tsx`). `bots/` (`949a118`), `packs/` (`c51022f`) viết mới trong repo này. Phần còn lại: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (38 file, 2.637 cửa sổ) | &nbsp; |
| `web/src/lib` | Một phần mang từ GỐC (`core-web-lite.PORTING.md`: 20 dòng; `integrations-web.PORTING.md`: `integrations.ts`). `toasts`, `useFetch`, `api`, `useDebounce`, `format`, `personalization` là loại C (BUILD-PLAN dòng 39). Phần còn lại: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (59 file, 3.389 cửa sổ) | &nbsp; |
| `web/src/module-host` | Không có hồ sơ port. Commit gốc: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (5 file, 206 cửa sổ) | &nbsp; |
| `web/src/styles`, `web/src/locales` | Mang từ GỐC (`core-web-lite.PORTING.md`: 7 file CSS, 2 file ngôn ngữ, loại A). `main.css` có các lớp CSS do chủ thêm ở GỐC (README của port, quyết định 13). | MIT | Không thấy | 0 trùng (11 file, 5.885 cửa sổ) | &nbsp; |
| `web/src/App.tsx`, `web/src/main.tsx`, `web/index.html` | Không có hồ sơ port. Commit gốc: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (3 file, 69 cửa sổ) | &nbsp; |
| `scripts/` | `check-provenance.mjs`, `port/`: commit gốc, chưa rõ, cần chủ dự án xác nhận. `setup.mjs`: viết mới trong repo này (`f825eaa`). | MIT | Không thấy | 0 trùng (8 file, 328 cửa sổ; `scripts/provenance` bị loại khỏi lệnh kiểm) | &nbsp; |
| `teams/` | `cskh-zalo-email/`, `fb-content-studio/`: mang từ GỐC, dữ liệu gói team (`teams.PORTING.md`, loại A). `agenticos-doi-mac-dinh/`: không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`05d982a`, T04). | MIT | Không thấy | 0 trùng (15 file, 167 cửa sổ) | &nbsp; |
| `skills/` | Không có hồ sơ port. Commit gốc: chưa rõ, cần chủ dự án xác nhận. BUILD-PLAN dòng 43 nói không copy skill của upstream; ba skill ở đây không có trong danh sách đó. | MIT | Không thấy | 0 trùng (3 file, 9 cửa sổ) | &nbsp; |
| `agents/` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`820894b`, 2026-11-27, G3). Agent mẫu cũ trong commit gốc đã bị xoá. | MIT | Không thấy | 0 trùng (6 file, 34 cửa sổ) | &nbsp; |
| `brain/` | Ghi chú mẫu, không có hồ sơ port. Commit gốc: chưa rõ, cần chủ dự án xác nhận. | MIT | Không thấy | 0 trùng (9 file, **0 cửa sổ**: không có gì được so) | &nbsp; |
| `e2e/` | `core.spec.ts`: commit gốc, chưa rõ, cần chủ dự án xác nhận. `care-inbox.spec.ts` (`aa3e1ec`) và `support/`: viết mới trong repo này. Radar `PORTING.md` dòng 33 ghi Playwright của GỐC không được port. | MIT | Không thấy | 0 trùng (3 file, 166 cửa sổ) | &nbsp; |
| `spikes/voice` | Không có hồ sơ port; theo lịch sử git được viết mới trong repo này (`5c87861`, T26). Thử nghiệm, chưa nối vào app. | MIT | Không thấy | 0 trùng (12 file, 1.117 cửa sổ) | &nbsp; |

Ghi chú:

- `spikes/` chỉ có `spikes/voice` (từ `main`, sau lần lập bảng đầu).
- Bảng không có `config/`, `test-fixtures/`, `docs/`, `workspaces/` và các file ở gốc repo (`install.sh`, `install.ps1`, `package.json`…). Nếu chúng đi vào bản phát hành, cần thêm dòng.
- Số file và số cửa sổ đo trên cây làm việc lúc lập bảng. Một agent khác đang sửa code cùng lúc, nên số này có thể lệch nhẹ.

## Chỗ hồ sơ chưa khớp

Đã sửa trong T27 (THIRD_PARTY_NOTICES.md):

- ~~`src/teams/secrets.ts` ghi lấy từ Paperclip (MIT), nhưng mục 1 chưa có dòng này.~~ Đã thêm.
- ~~Mục 1 còn trỏ tới năm file trong `src/runtimes/` đã bị xoá ở `820894b`.~~ Đã ghi là đã xoá, còn trong lịch sử git.
- ~~Mục 2 chưa nêu `kol`, `video`, `finance`, `radar`, `src/integrations`, `teams/` và phần web.~~ Đã thêm.
- ~~Thư viện của `cloud/`, `mobile/` chưa có.~~ Đã thêm bảng chính; ảnh biểu tượng của `mobile/` vẫn chưa rõ nguồn.

Còn mở, cần chủ dự án:

4. Kế hoạch của `video` ghi lấy mã từ motion-video-kit (MIT), nhưng không có mục nào trong THIRD_PARTY_NOTICES và không có ghi chú trong code. Cần kiểm xem đã lấy thật chưa.
5. Tài nguyên `video` tải lúc chạy (font OFL, nhạc CC-BY, Noto Emoji) chưa có trong THIRD_PARTY_NOTICES. Ba ảnh trong `mobile/assets/images/` chưa rõ nguồn.
6. `modules/zalo`: manifest xếp `web/pages/ZaloAccounts.tsx` loại D, `NOTICE` thì không.

## Việc chủ dự án phải quyết

1. **Xác nhận từng dòng** của bảng. Nhất là các dòng "chưa rõ" và các dòng mang từ GỐC: chỉ chủ dự án biết GỐC có chứa code của người khác hay không.
2. **Giấy phép lõi.** Hiện là MIT, © 2026 Tony Hoang (`LICENSE`). `package.json` ở gốc, `cloud/`, `mobile/`, `packages/api-types` chưa có trường `license`.
3. **Cách phát hành module `zalo`.** `module.json` ghi `AGPL-3.0-only`; cần đối chiếu với giấy phép thật của ZaloCRM (chỉ v3, hay v3 "hoặc mới hơn"). Đã làm: không cài sẵn, chỉ cài sau khi người dùng đồng ý, có test chặn import từ ngoài vào. Cần quyết: tách repo riêng, để trong repo, hay bỏ khỏi bản phát hành.
4. **Phát hành từ repo hiện tại hay repo mới không kèm lịch sử.** Lịch sử git chứa `docs/dev` (đường dẫn tới bản riêng, kế hoạch nội bộ) và các file đã xoá, ví dụ các file runtime gắn với Paperclip. Mở repo hiện tại là mở cả lịch sử đó.
5. **THIRD_PARTY_NOTICES.md phải đi kèm mọi bản đóng gói**, gồm các mục Paperclip, OpenFilm, FireRed-OpenStoryline, open-edit, video-use, ZaloCRM, và toàn văn Apache-2.0 ở phụ lục. Sửa trước sáu chỗ chưa khớp ở trên.

## Lệnh để chạy lại kiểm tra

Chạy từ gốc repo:

```sh
# Kiểm trùng với upstream ClaudeClaw và chữ "ZaloCRM" ngoài modules/zalo
node scripts/check-provenance.mjs          # hoặc: npm run provenance

# Xem chỉ mục đang so với commit upstream nào
head -1 scripts/provenance/upstream-index.txt

# Tìm ghi chú bản quyền của bên khác trong một thư mục
grep -rIl -i -E "copyright|SPDX-License|licensed under|@license|MIT License|Apache License" <thư-mục> --exclude-dir=node_modules

# Tìm lần thêm đầu của một thư mục trong lịch sử git
git log --diff-filter=A --format='%h %ad %s' --date=short -- <thư-mục> | tail -1

# Tạo lại chỉ mục (cần bản GỐC có remote upstream/main)
node scripts/check-provenance.mjs --build-index --source <đường-dẫn-GỐC>
```

## Tên kỹ thuật cũ (ClaudeClaw)

Tên của code base gốc còn trong vài tên kỹ thuật. Đổi theo cách: thêm tên mới, đọc cả tên cũ một thời gian, ghi rõ tên cũ là lỗi thời, bỏ hẳn sau một bản phát hành.

| Tên cũ | Ở đâu | Đã làm (T27) | Bước còn lại |
|---|---|---|---|
| `CLAUDECLAW_CONFIG` | `src/modules/compat/config.ts`, `modules/marketing/server/compat.ts` | Thêm `AIOS_CONFIG`; `CLAUDECLAW_CONFIG` giữ làm tên phụ của cùng đối tượng, đánh dấu `@deprecated`; marketing dùng tên mới; test kiểm hai tên trỏ cùng một chỗ | Bỏ `CLAUDECLAW_CONFIG` sau một bản phát hành |
| `CLAUDECLAW_CONFIG` (biến riêng của video) | `modules/video/server/paths.ts` | Đổi thành `CONFIG_DIR` (không ai ngoài file dùng) | Xong |
| `claudeclaw-team/v1` | `src/teams/types.ts` | Xuất gói luôn ghi `aios-team/v1`; nhập gói tên cũ vẫn được, kèm cảnh báo "tên cũ, sẽ bỏ ở bản sau" (`src/teams/legacy-schema.test.ts`) | Bỏ khỏi `TEAM_SCHEMAS` sau một bản phát hành |
| `CLAUDECLAW_BUILD_VERSION` | `modules/care/server/ops/health.ts` | Đọc `AIOS_BUILD_VERSION` trước, tên cũ sau | Bỏ tên cũ sau một bản phát hành |
| Khoá trình duyệt `claudeclaw.*` (nháp chăm sóc khách, độ rộng khung, cảnh báo, nháp ghi chú) | `web/src`, `modules/care/web`, `modules/finance/web` | Đổi thành `aios.*`; lần mở đầu tự chép giá trị cũ sang tên mới rồi xoá tên cũ (`web/src/lib/legacy-storage.ts`, có test) | Bỏ bước chép sau vài bản |
| `CLAUDECLAW_CARE_RUNTIME=1` trong câu báo lỗi | `web/src/locales/*.json` | Biến này không còn được code đọc; sửa câu thành "vào trang Module, thêm module Chăm sóc khách hàng" | Xong |
| Entity Composio `claudeclaw-email` | `modules/gmail/server/gmail.ts` | **Chưa đổi**: đổi sẽ làm mất kết nối Gmail đã có trong Composio | Đề xuất: đọc entity mới `aios-email` trước, rơi về `claudeclaw-email` nếu tài khoản đã nối ở đó; chỉ làm khi có test với Composio giả |
| `ClaudeClaw` trong chú thích, tài liệu port, `scripts/check-provenance.mjs`, `scripts/port/*` | nhiều nơi | Giữ: đó là hồ sơ nguồn gốc, đổi đi làm mất dấu vết | Bỏ cùng `docs/dev` nếu phát hành từ repo mới |

## Dữ liệu cá nhân trong kho (rà soát T27)

Tìm trong mọi file được git theo dõi (`git grep`), sau khi gộp `main`:

| Loại | Kết quả | Đã xử lý |
|---|---|---|
| Đường dẫn máy có tên người dùng (`/Users/<tên>/…`, thư mục tạm của phiên có tên người dùng) | 4 chỗ trong tài liệu (`docs/dev/OPEN-AGENTICOS-PLAN.PHAN-BIEN.md`, `modules/video/docs/dung-nhanh-gd1-plan.md` hai chỗ, `docs/dev/runtime-verification.md`) | Thay bằng đường dẫn tương đối hoặc chỗ giữ chỗ |
| Đường dẫn `~/Developer/GitHub/…` tới repo riêng | 12 chỗ trong `docs/dev/*`, `docs/dev/prompts/*`, `modules/kol/PORTING.md` | Thay bằng `../claudeclaw-os` (đúng mặc định của `scripts/check-provenance.mjs`) |
| `/Users/a`, `/Users/me`, `/Users/demo`, `/Users/x` | Dữ liệu giả trong test và chế độ xem thử | Giữ |
| Email thật | email cá nhân của chủ dự án trong `README.md` và `docs/HUONG-DAN-SU-DUNG.md` (3 chỗ) | Bỏ; thay bằng "mở issue trong repo" |
| Email khác | Khoảng 90 địa chỉ, đều là dữ liệu giả trong test (`*@example.com`, `*.test`, `shop@gmail.com`…) và vài địa chỉ công khai của ngân hàng hay dịch vụ dùng làm mẫu | Giữ |
| Tên miền riêng | `genbot.shop.vn` trong 3 file test | Đổi thành `genbot.example.com` |
| Tên tài khoản GitHub `hoanghd218` | `THIRD_PARTY_NOTICES.md`, `README.md`, `docs/dev/G3-REPORT.md` | Bỏ khỏi README và THIRD_PARTY_NOTICES; còn trong báo cáo nội bộ `docs/dev` |
| Khoá hay mã trông như bí mật | Chỉ có giá trị giả trong test (`sk-test-…`, `ghp_supersecret…`, khoá mẫu AWS `AKIAIOSFODNN7EXAMPLE`, ảnh PNG 1x1 base64). Không có `.env`, `.pem`, khoá thật | Giữ |
| Ảnh chụp màn hình | `docs/dev/screenshots/t11-graph-*.png` hiện đường dẫn tạm có tên người dùng ở thẻ "Thư mục thật trên máy" | Chụp lại cùng dữ liệu, thư mục `/tmp/aios-demo`. Các bộ ảnh khác (`dream-*`, `g3-*`, `t09-*`, `t12-*`, `t13-*`) chụp ở `?mock=1` hoặc thư mục tạm không hiện đường dẫn; xem mẫu `g3-bots-legacy.png` không thấy dữ liệu cá nhân, chưa xem hết từng ảnh |
| Lịch sử git | Các đường dẫn, email và ảnh cũ ở trên vẫn còn trong các commit trước | Chỉ hết nếu phát hành từ repo mới không kèm lịch sử (việc chủ dự án quyết) |
