---
name: chen-logo-clip
description: Use when editing or finishing any video clip (dựng clip, edit video, xuất bản cuối) — gắn logo Freedom Builders trên đầu, chính giữa, suốt clip.
source: person-rule
---

# Chèn logo Freedom Builders vào clip

Nguồn: anh Tony chốt ngày 10/12/2026 trong chat "bé nod edit".

## Rules
1. Mỗi clip dựng xong phải có logo Freedom Builders.
2. Logo đặt ở phía trên đầu, chính giữa clip.
3. Logo xuất hiện từ đầu clip tới cuối clip (không fade mất, không chỉ một đoạn).
4. Không được để text ngay vị trí của logo (anh Tony đã duyệt vị trí logo 10/12/2026): vùng giữa phía trên (khung 1080: x 390–690, y 0–175) luôn trống chữ; tiêu đề/nhãn chương bên trái không vượt x=370, dài thì thu cỡ chữ (46→34) rồi mới xuống 2 dòng (cỡ 32).
5. Dùng đúng file logo anh gửi, đã cắt nền sẵn: `/Users/TEN-MAY-CUA-BAN/Github/freedom_os/assets/brand-logo/freedom-builders-white.png` (logo trắng, 1184×492, nền trong suốt). Không vẽ lại, không thay logo khác.

## Cách làm (mặc định, khung 1080×1920)
- Logo rộng 260 px, mép trên cách 30 px, căn giữa ngang; kèm bóng đen mờ (alpha 0,55, blur 6) để logo trắng vẫn đọc được trên nền sáng/kem.
- ffmpeg:
  `[1:v]scale=260:-1,format=rgba,split[l][s];[s]colorchannelmixer=rr=0:gg=0:bb=0:aa=0.55,gblur=sigma=6[sh];[0:v][sh]overlay=(W-w)/2+2:34[b];[b][l]overlay=(W-w)/2:30`
- Khung khác cỡ: logo rộng ≈ 24% chiều ngang, mép trên ≈ 1,6% chiều cao.
- Chừa vùng giữa phía trên cho logo: nhãn chương/tiêu đề trên cùng không được đè lên logo (đặt lệch trái/phải, rút gọn hoặc xuống dòng).
- QC: xem contact sheet cả clip, logo phải có ở mọi khung, không đè chữ, không bị cắt; thumbnail không bắt buộc theo luật này trừ khi anh yêu cầu.
