#!/usr/bin/env python3
"""Trộn hình + giọng + nhạc nền CC0, chuẩn -16 LUFS (loudnorm 2 lượt).
  python3 -I tron.py <dự-án> <ra.mp4>
Vào: work/hinh.mp4 (HyperFrames, không tiếng), work/giong-dat.wav, work/nhac/chill-lofi.mp3.
Nhạc nhỏ xuống khi có giọng (sidechain), mờ dần 1,5 s cuối.
"""
import json, os, re, subprocess, sys

P, RA = sys.argv[1], sys.argv[2]
W = os.path.join(P, "work")
DAI = float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",os.path.join(P,"goc/goc.mp4")],capture_output=True,text=True).stdout)
LOC = (f"[2:a]atrim=0:{DAI},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,"
       f"volume=0.30,afade=t=in:d=0.3,afade=t=out:st={DAI - 1.5}:d=1.5[nh];"
       "[1:a]aformat=sample_rates=48000:channel_layouts=stereo,asplit=2[gi][sc];"
       "[nh][sc]sidechaincompress=threshold=0.02:ratio=5:attack=15:release=350[nd];"
       f"[gi][nd]amix=inputs=2:normalize=0,atrim=0:{DAI}")
VAO = ["-i", os.path.join(W, "hinh.mp4"), "-i", os.path.join(W, "giong-dat.wav"),
       "-i", os.path.join(W, "nhac", "chill-lofi.mp3")]

r = subprocess.run(["ffmpeg", "-nostats", "-hide_banner", "-y", *VAO, "-filter_complex",
                    LOC + ",loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json[a]", "-map", "[a]", "-f", "null", "-"],
                   capture_output=True, text=True, check=True)
m = json.loads(re.findall(r"\{[^{}]+\}", r.stderr)[-1])
ln = (f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
      f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true")
subprocess.run(["ffmpeg", "-nostats", "-loglevel", "error", "-y", *VAO, "-filter_complex",
                LOC + f",{ln},aresample=48000[a]", "-map", "0:v", "-map", "[a]", "-c:v", "copy",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-t", str(DAI), RA], check=True)
print("đã trộn", RA)
