# Phong cách Quyên đã chốt

Mẫu được chốt qua C0120 v2 ngày 2026-10-06: người nói thật ở trung tâm, rèm phía sau, vật thể nổi trên đầu, phụ đề trắng/vàng ở ngực. Ảnh không có card, viền hoặc thanh nhãn. Xem `../assets/reference-style.jpg`.

- Mặc định 9:16, 1080×1920, 30fps. Kiểm tra rotation metadata và pixel trước khi xoay; nguồn C0120 từng cần transpose nhưng video mới có thể đã đứng. Không xoay hai lần, không kéo méo hoặc giảm tốc footage 23,976fps.
- B-roll tham khảo x=200,y=50,w=680,h=480 trên canvas 1080×1920, object-fit contain. Đỉnh đầu mẫu khoảng y=600; phải đo lại video mới. Chừa khoảng cách với đầu/tay, điều chỉnh cho từng hình và cử chỉ. Một vật thể/cụm đồ ăn phù hợp một ý. GSAP enter opacity0→1,y18→0 trong0.16s; giữ ổn định để xem rõ.
- Caption Oswald700, cỡ khoảng68px, tối đa2dòng. Vùng x65,y1390,w950,h190. Chữ #FFFDF5, từ khóa #FFF044, stroke #171916 khoảng5px; nền tối alpha0.66 vừa theo chữ. Viền này thuộc chữ, không phải khung B-roll. Dấu tiếng Việt phải đúng. Điều chỉnh tránh che mặt/tay và giao diện nền tảng.
- Hook/CTA chỉ lấy ý thực sự có trong footage, không mặc định chèn “cầu cứu”, “follow Quyên” vào mọi video. Có thể dùng title ngắn trên đầu khi chưa có B-roll, theo kiểu chữ đậm mẫu. Không nhạc nền mặc định.
- Ánh sáng được yêu cầu sáng hơn và da hơi hồng, bớt ám xanh. Preset C0120: exposure0.32, contrast0.14, highlights-0.12, shadows0.04, whites0.025, blacks-0.06, temperature0, tint0.10, vibrance0.025, saturation0. Đây là các giá trị của HyperFrames, không phải đơn vị FFmpeg hay thông số phổ quát. So sánh ít nhất3frame mới trước/sau; giảm chỉnh nếu mặt cháy hoặc da quá hồng. Full canonical JSON ở assets/reference-grade.json.
- Audio: giọng gốc, lọc low rumble nếu cần; C0120 dùng highpass75Hz và loudnorm hai pass target-16LUFS,TP-1.5. Volume0.8 từng bù đường mono→stereo nhưng không áp mù quáng: đo âm thanh MP4 cuối, tránh clip và thay đổi loudness đột ngột.

Ảnh tách nền: prompt edit ghi rõ “Use supplied Pexels photograph; isolate [object]; preserve details; remove background; true alpha; no white/checkerboard, card, border, stroke, label or text; small transparent safety margin.” Đối chiếu ảnh đầu vào/đầu ra, tránh đổi loại thực phẩm hay thêm nhãn sản phẩm. Xem alpha trên nền tối và trên video. Lưu prompt và source photo ID.
