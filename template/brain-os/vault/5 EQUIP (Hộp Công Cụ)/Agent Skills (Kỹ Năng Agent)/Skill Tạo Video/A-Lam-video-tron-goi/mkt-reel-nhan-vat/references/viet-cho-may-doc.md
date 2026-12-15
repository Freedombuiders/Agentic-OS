# Viết lời cho máy đọc (LucyLab, tiếng Việt)

- **Mỗi câu một đoạn, cách nhau một dòng trống** → mỗi đoạn thành một khối SRT (phụ đề có giờ) riêng. Cần mốc chuyển cảnh ở đâu thì ngắt đoạn ở đó. Khuôn `dung.py` đếm đoạn: phải đúng số đoạn ghi trong khối NỘI DUNG.
- **Số viết bằng chữ:** "mười", "Opus năm chấm năm" (viết `5.5` máy đọc "năm phẩy năm").
- **Tên file đọc theo âm:** "Claude chấm em đê" thay cho `CLAUDE.md`. Phụ đề hiện chữ gốc (khối `HIEN_*` trong `dung.py`).
- **Mọi từ tiếng Anh viết theo âm tiếng Việt** — phụ đề vẫn giữ tên gốc. Đã nghe đúng: AI → `ây ai` · Google → `Gu gồ` · Gemini → `Giê mi ni` · GPT → `Chi Pi Ti` · Claude → `Cờ lốt` · Opus → `Ô pớt` · code → `cốt` · token → `tô cần` · API → `Ây pi ai` · GitHub → `Gít háp` · repo → `rì pô` · Open → `Âu pần` · Stanford → `Xten-phợt` · Messenger → `Mét xen giơ` · Facebook → `phây búc` · fanpage → `phan pây` · email → `i-meo` · Good morning → `Gút mo ninh`.
- **speed 1.12** hợp Reel: cùng 1.755 ký tự, speed 1 dài 125,7 giây, speed 1.12 dài 114,7 giây (số đo của tác giả với một giọng LucyLab — giọng khác thì đo lại).
- **Ước độ dài trước khi tạo giọng:** số ký tự ÷ 22,8 + 0,3 giây mỗi đoạn (đo trên giọng của tác giả; giọng của bạn đo một lần rồi sửa số này).
- Mỗi tài khoản LucyLab chỉ chạy **một** lượt xuất một lúc; `lucylab-tts.py` tự chờ lượt trước xong.
- Tạo giọng xong, `--kiem` cho whisper nghe lại (`kiem.txt`). Chữ nào máy đọc sai thì sửa cách viết rồi tạo lại. Chỗ whisper nghe không chắc → nghe bằng tai.
