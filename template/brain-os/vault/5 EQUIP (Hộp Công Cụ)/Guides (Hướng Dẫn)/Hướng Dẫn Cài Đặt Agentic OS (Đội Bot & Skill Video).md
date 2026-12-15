---
type: guide
status: active
origin: brain-os-starter
source: Bàn giao Agentic OS · Freedom Builders · 15/12/2026
created: 2026-12-15
updated: 2026-12-15
tags: [agentic-os, skill-video, cai-dat]
---

# Hướng Dẫn Cài Đặt Agentic OS (Đội Bot & Skill Video)

> [!abstract] Làm theo thứ tự
> 1. Cài công cụ nền → 2. Chép skill vào `~/.claude/skills` (nhóm **D trước**) → 3. Thay các chỗ giữ chỗ bằng thông tin của bạn → 4. Mở phiên Claude Code mới và gọi thử.
> Danh mục đầy đủ: [[Bàn Giao Agentic OS — Phòng Ban & Skill]].

## 1. Công cụ cần cài

Mỗi skill cần công cụ riêng (xem `SKILL.md` của từng skill). Thường gặp:

| Công cụ | Dùng cho | Cách cài (macOS) |
|---|---|---|
| **Claude Code** | Chạy skill | Theo hướng dẫn chính thức của Anthropic |
| **FFmpeg** | Cắt, ghép, xuất video, chèn nhạc | `brew install ffmpeg` |
| **Node.js** (≥ 18) | HyperFrames, motion-studio, script `.mjs` | `brew install node` |
| **Python 3** | Script `.py` trong skill | Có sẵn trên macOS hoặc `brew install python` |
| **HyperFrames** | Dựng và xuất video (nhóm D) | Xem `hyperframes` và `hyperframes-cli` |
| **Google Flow** | Video người dẫn, nhân vật | Tài khoản Google của bạn |
| **Giọng đọc**: VieNeu, MiniMax, LucyLab, HeyGen | Lồng tiếng, nhép môi | Tài khoản và khoá của **bạn** |

> [!warning] motion-studio
> Gói đã bỏ phần thư viện cài sẵn (`node_modules`). Mở Terminal trong thư mục `motion-studio` và chạy `npm install` trước khi dùng.

## 2. Chép skill vào `~/.claude/skills`

Skill nằm trong vault ở `5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/`, chia 4 nhóm. Claude Code chỉ đọc skill trong `~/.claude/skills/<tên-skill>/SKILL.md`, nên chép **từng thư mục skill** (không chép thư mục nhóm).

**Cài nhóm D trước** vì các nhóm khác dùng nó để dựng hình:

```bash
cd "<đường-dẫn-tới-vault>/5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video"
mkdir -p ~/.claude/skills
cp -R D-Nen-tang-dung-hinh/* ~/.claude/skills/
# Rồi tới các nhóm cần dùng:
cp -R B-Kich-ban-va-ke-hoach/* ~/.claude/skills/
cp -R C-Dung-va-hau-ky/* ~/.claude/skills/
cp -R A-Lam-video-tron-goi/* ~/.claude/skills/
```

Chép xong thì **mở phiên Claude Code mới** để nó nhận skill. Không cần cài cả 50: chọn skill bạn dùng, nhưng luôn có nhóm D.

> [!tip] Nếu skill có tệp `QUY-TAC-BO-SUNG.md`
> Đọc cùng `SKILL.md`; khi hai tệp khác nhau thì theo tệp bổ sung. Hiện có ở: `video-trong-docon`, `video-quy-trinh-he-thong`, `reel-tu-link-trong-docon`.

## 3. Thay các chỗ giữ chỗ bằng thông tin của bạn

Trong skill có các chữ in hoa dưới đây. Tìm và thay bằng của bạn (trong VS Code: Find in Folder).

| Chỗ giữ chỗ | Thay bằng |
|---|---|
| `TEN-MAY-CUA-BAN` | Tên người dùng máy Mac của bạn (gõ `whoami` trong Terminal). Ví dụ `/Users/TEN-MAY-CUA-BAN/...` |
| `EMAIL-CUA-BAN` | Email của bạn (thường trong đường dẫn Google Drive) |
| `PAGE_ID` | ID Fanpage Facebook của bạn |
| `SOCIAL_ACCOUNT_ID` | ID tài khoản mạng xã hội trong công cụ đăng bài |
| `ASSET_ID` | ID tài nguyên (ảnh, logo, avatar) trong công cụ bạn dùng |
| `AVATAR_LOOK_ID` | ID avatar/look trong HeyGen hoặc công cụ tương tự |
| `VOICE_ID` | Mã giọng đọc bạn chọn hoặc nhân bản |

**Khoá API** (LucyLab, MiniMax, HeyGen…): skill nào cần sẽ có tệp `.env.mau`. Chép thành `.env` trong cùng thư mục skill rồi điền. **Không gửi tệp `.env` cho ai, không đưa lên GitHub.**

## 4. Lưu ý khi nhận bàn giao

- `kol-studio`, `video-create`, `video-edit`, `video-produce` và các bước đăng bài cần **Freedom OS** đã cài sẵn. Gói này không kèm mã nguồn Freedom OS.
- **Không kèm:** khoá bảo mật, tài khoản, mẫu giọng, ảnh KOL thật, video mẫu, ảnh chụp màn hình nội bộ. Skill cần các tệp này chưa chạy ngay cho tới khi được cấp riêng hoặc thay bằng của bạn.
- Nhiều skill nhóm A là **khuôn của KOL cụ thể** (Tony, Genie, Thắng AI, Trọng Docon, Yup AI). Dùng làm mẫu: chép một skill gần nhất, đổi tên, đổi nhận diện thành của bạn.
- `media-use` và `hyperframes` gửi số liệu dùng ẩn danh về HyperFrames (khoá PostHog trong `telemetry.mjs` là khoá công khai của HyperFrames, không phải khoá của bạn). Muốn tắt: đặt biến môi trường `HYPERFRAMES_NO_TELEMETRY=1` hoặc `DO_NOT_TRACK=1`.

## 5. Dựng đội bot

Mô tả công việc 15 bot nằm ở `6 BUSINESS BRAIN (Não Công Ty)/09 Bộ Não AI/Đội Ngũ Bot (Agentic OS)/Mô Tả Công Việc (JD)/`. Dùng làm hướng dẫn (instructions) khi tạo từng bot trên MausBot, đổi tên chủ (anh Tony) thành bạn. Cách dựng đội từng bước: [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)#15. Xây đội ngũ nhân sự với MausBot|START HERE · mục 15]].

---
← [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)#16. Agentic OS: đội bot & skill video|START HERE · mục 16]]
