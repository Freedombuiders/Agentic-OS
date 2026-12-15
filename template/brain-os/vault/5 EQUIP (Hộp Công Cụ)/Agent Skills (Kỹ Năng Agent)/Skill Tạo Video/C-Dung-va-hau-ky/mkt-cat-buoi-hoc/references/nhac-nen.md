# Nhạc nền — khi nào thêm, mức bao nhiêu

Hoàng dặn 13/11/2026: *"tự thêm nhạc nền khi cần"*. Nhạc lấy từ kho chung HyperFrames, không tốn phí: `npx hyperframes media-use resolve --type bgm --reuse <id> --project .`. `chuan-bi.sh` tự lấy 4 bài dưới đây.

| Tệp (thứ tự lấy) | id kho | Bài | Dùng cho |
|---|---|---|---|
| `bgm_001.wav` | `35e403bc2bb3798b` | cinematic tech trailer, bass dồn, 128 BPM, 26 giây | nửa đầu hook, nhạc nhấn câu mở (`nhac.mo`) |
| `bgm_002.wav` | `3eff2a9e17b42613` | product-launch sáng, dồn, 122 BPM, 122 giây | nửa sau hook (sau cú bùm) |
| `bgm_003.wav` | `5d6ef3b63d281ba1` | corporate tech tự tin, 124 BPM, 61 giây | dự phòng |
| `bgm_004.wav` | `d581ba4fb42c125c` | explainer nhẹ, pluck + pad, 110–120 BPM, 40 giây | lót cả video (`nhac.nen`), lặp vòng |

## Luật

| Chỗ | Nhạc | Lý do |
|---|---|---|
| **Đoạn mở 60 giây** | luôn có: trailer → xước đĩa + tắt nhạc ở câu "cú lừa" → riser → bùm + nhạc 2 tới thẻ tựa | học từ video mẫu The Coming Wave (nhạc dồn ~139 BPM chạy suốt 60 giây đầu) |
| **Câu mở mỗi video ngắn** (`nhac: "mo"`, mặc định) | nhạc nhấn dưới câu mở, tắt dần 1,2 giây sau cú chớp | tạo cảm giác "trailer", nhưng không phá phần giảng |
| **Video ngắn dạng câu chuyện, feedback** (`auto` → `nen`) | lót cả video, mạnh hơn ở câu mở, tắt dần 2 giây trước đoạn kết | kể chuyện cần cảm xúc, khen ngợi cần không khí |
| **Đoạn demo im lặng** (`giu_lang`) | lót nhạc trong đúng khoảng đó (thân video và video ngắn) | màn hình chạy mà không ai nói thì im lặng làm người xem bỏ đi |
| **Giảng dày chữ, giải thích khung** | không lót | nhạc chen vào lời làm khó nghe, người xem cần tập trung |

`nhac: "khong"` tắt hẳn nhạc cho một video. `"auto"` = `"nen"` nếu `loai` ∈ {`cau_chuyen`, `feedback`} hoặc đoạn có `giu_lang`, còn lại `"mo"`.

## Mức âm (đo 13/11/2026 bằng cách lấy tiếng bản có nhạc trừ bản không nhạc)

- Giọng đã chuẩn −16 LUFS (loudnorm tuyến tính, đo trên cả buổi).
- Nhạc hạ theo giọng bằng `sidechaincompress=threshold=0.05:ratio=3:attack=20:release=400`.
  - Bản đầu dùng `threshold 0.02 · ratio 6`: hạ quá tay, nhạc thấp hơn giọng 25–27 dB, gần như không nghe thấy.
- `nen`: hệ số 0,17 → nhạc thấp hơn giọng **18–19 dB** (đúng mức lót). Câu mở 0,17 + 0,30 → thấp hơn 15 dB; đã nâng lên 0,17 + 0,58 (khoảng 11 dB).
- `mo`: hệ số 0,50 → thấp hơn giọng 17 dB; đã nâng lên 0,80 (khoảng 12–13 dB).
- Tổng video vẫn −15,9 LUFS, đỉnh −1,2 dBFS.
- **Tai Hoàng là cổng cuối.** Báo rõ "mức nhạc mới đo, chưa nghe bằng tai".

## Đoạn mở (khuôn `mau-build/dung-hook.py`)

Trộn sẵn bằng ffmpeg thành `assets/hook/mix.wav`, gồm giọng, 2 bài nhạc, ~45 tiếng nhấn `assets/sfx/*`, và nén nhạc theo giọng. Sau đó loudnorm 2 lượt về −16 LUFS. HyperFrames chỉ phát một tệp tiếng nên không lệch.
