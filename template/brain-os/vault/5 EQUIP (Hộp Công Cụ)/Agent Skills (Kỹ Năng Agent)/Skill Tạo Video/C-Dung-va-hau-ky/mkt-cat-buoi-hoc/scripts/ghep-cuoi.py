#!/usr/bin/env python3
"""Ghép bản giao: đoạn mở (hook.mp4) + thân (than.mp4) + đoạn kết 3 giây 16:9 (hoà 0,3 s).
Dùng: ghep-cuoi.py <hook.mp4> <than.mp4> <ra.mp4> [đoạn kết.mp4]
Cả ba phần đã ở −16 LUFS (hook loudnorm 2 lượt, thân loudnorm tuyến tính, đoạn kết sẵn −16) → không loudnorm lại cả video.
"""
import subprocess, sys

OUTRO = ("/Users/TEN-MAY-CUA-BAN/Library/CloudStorage/GoogleDrive-EMAIL-CUA-BAN/My Drive/Hoang Video/00 Dùng chung/"
         "TH_YouTube_Outro-Theo-Doi_16x9_v01_20261030.mp4")
hook, than, ra = sys.argv[1:4]
if len(sys.argv) > 4: OUTRO = sys.argv[4]


def dur(f):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]))


d = dur(hook) + dur(than)
f = ("[0:v]fps=30,scale=1920:1080,setsar=1,format=yuv420p[v0];[1:v]fps=30,setsar=1,format=yuv420p[v1];"
     "[2:v]fps=30,scale=1920:1080,setsar=1,format=yuv420p,settb=1/30[v2];"
     "[0:a]aresample=48000,aformat=channel_layouts=stereo[a0];[1:a]aresample=48000,aformat=channel_layouts=stereo[a1];"
     "[2:a]aresample=48000,aformat=channel_layouts=stereo[a2];"
     "[v0][a0][v1][a1]concat=n=2:v=1:a=1[vc][ab];[vc]fps=30,settb=1/30[vb];"
     f"[vb][v2]xfade=transition=fade:duration=0.3:offset={d - 0.3:.3f}[v];[ab][a2]acrossfade=d=0.3[a]")
subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", "-stats", "-y", "-i", hook, "-i", than, "-i", OUTRO, "-filter_complex", f,
                "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                "-g", "60", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", ra], check=True)
print(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration,size", "-of", "compact", ra], text=True))
