# Helpers và dữ liệu

Chạy script từ skill, truyền đường dẫn project; không có dependency Python ngoài standard library cho hai helper (audio cần ffmpeg/ffprobe).

EDL JSON:
```json
{"fps":30,"duration":2.0,"clips":[{"id":"take-1","source":"assets/source-portrait.mp4","source_in":6.0,"source_out":8.0,"timeline_start":0.0,"duration":2.0,"rate":1,"text":"Lời đã xác minh"}],"rejected_ranges":[{"source_in":0,"source_out":6,"reason":"Đếm máy và chuẩn bị"}]}
```
Tạo ranges sau khi phân tích, không theo ví dụ. Lưu đường dẫn nguồn, lý do bỏ và transcript trong project. Source time s chuyển sang output time `timeline_start + (s-source_in)` nếu thuộc clip giữ; caption đi qua cut phải tách và xác minh lại.

```sh
python3 <skill>/scripts/edl_audio.py <project>/edit-decision-list.json --source <raw-video>
python3 <skill>/scripts/edl_audio.py <project>/edit-decision-list.json --source <raw-video> --output <project>/review/edit-audio.wav
python3 <skill>/scripts/pexels_search.py 'fish oil capsules' --output <project>/review/pexels-omega.json
```

EDL helper validate gaps/overlaps, frame duration, source bounds và rate1; không quyết định cắt, không chuẩn hóa loudness hay chống click tự động. Nếu video proxy thay timebase cần đổi source ranges trước, không truyền nguồn không tương ứng. Script không ghi đè audio trừ khi chỉ định --overwrite.

Pexels helper gọi endpoint ảnh read-only, không tự tải ảnh để tránh chọn nhầm asset. Xem candidate src.medium/large và tải ảnh đã chọn từ src; lưu ID/photographer/URL. Lỗi auth/quota phải xử lý đúng nguyên nhân, không retry vô hạn hay đổi nguồn ảnh. Tách nền gọi built-in imagegen, không phải Pexels API. File `cutout-provenance.json` lưu photo_id, original_path, edited_path, prompt, tool và trạng thái alpha.
