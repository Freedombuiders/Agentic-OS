"""Cắt 13 cảnh theo mốc lời voice-over (w2-vo-nhanh.wav), ghép hình + voice-over thành w2-tho.mp4."""
import subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")
# (file, từ giây, đến giây trong clip, giây bắt đầu trên video); hệ số chậm > 1 nếu cảnh ngắn hơn chỗ trống
SHOTS = [
    ("w2-c1.mp4", 0.00, 2.70, 0.00),   # Ủa ai để bánh flan caramel… (tròn mắt + đĩa đế gum)
    ("w2-c4.mp4", 0.00, 1.02, 2.70),   # Nhìn kỹ mới biết (chân mang giày bước tới: giày lên chân trước giây 5)
    ("w2-c1.mp4", 2.70, 4.46, 3.72),   # là đế gum của đôi đức huấn nè (bật cười)
    ("w2-c2.mp4", 1.82, 4.44, 5.48),   # Đế gum màu caramel, núm tròn đều tăm tắp
    ("w2-c4.mp4", 1.02, 2.50, 8.10),   # thân da trơn trắng sữa (bước chân be)
    ("w2-c4.mp4", 3.05, 4.97, 9.58),   # mũi da lộn xám be xinh xắn (mũi giày hướng máy)
    ("w2-c3.mp4", 0.80, 5.00, 11.50),  # vuốt da lộn → ngôi sao đục lỗ
    ("w2-c6.mp4", 0.00, 1.00, 15.70),  # nhìn gần mới thấy chau chuốt (chiếc be một mình trên bàn, chậm 1,66 lần)
    ("w2-c6.mp4", 1.50, 2.82, 17.36),  # màu be sữa dịu dàng (đặt chiếc hồng cạnh chiếc be)
    ("w2-c5.mp4", 0.00, 1.40, 18.68),  # màu hồng phấn ngọt ngào
    ("w2-c5.mp4", 2.20, 5.00, 20.08),  # phối jean hay váy xếp ly… khỏi phải nghĩ nhiều
    ("w2-c6.mp4", 3.30, 5.00, 22.90),  # size ba lăm đến bốn mươi (nhấc đôi giày lên)
    ("w2-c7.mp4", 1.20, 4.00, 24.62),  # bấm giỏ hàng… flan này không ăn được đâu nha (Kim Ly cầm hai màu, cười)
]
END = 27.40
parts = []
for i, (f, a, b, t) in enumerate(SHOTS):
    nxt = SHOTS[i + 1][3] if i + 1 < len(SHOTS) else END
    slot, src = nxt - t, b - a
    k = slot / src  # >1 = làm chậm cho vừa chỗ
    zoom = "scale=1188:2112,crop=1080:1920" if i == 99 else "scale=1080:1920"
    vf = f"trim={a}:{b},setpts=(PTS-STARTPTS)*{k:.4f},{zoom},fps=24,setsar=1"
    out = f"_w2_s{i:02d}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f, "-vf", vf, "-an", "-t", f"{slot:.3f}",
                    "-c:v", "libx264", "-crf", "14", "-preset", "fast", out], check=True)
    parts.append(out)
    print(f"cảnh {i+1:2d} {t:5.2f}-{nxt:5.2f} ({slot:.2f}s) {f} {a}-{b} x{k:.2f}")
open("_w2_ds.txt", "w").write("".join(f"file '{p}'\n" for p in parts))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", "_w2_ds.txt", "-i", "w2-vo-nhanh.wav",
                "-filter_complex", "[1:a]apad=whole_dur=27.4[a]", "-map", "0:v", "-map", "[a]", "-t", str(END),
                "-c:v", "libx264", "-crf", "14", "-preset", "fast", "-c:a", "aac", "-b:a", "192k", "w2-tho.mp4"], check=True)
print("xong w2-tho.mp4")
