#!/usr/bin/env python3
"""Xếp nối tiếp các đoạn giọng MiniMax + tính mốc cụm phụ đề (whisper từng chữ).
  python3 -I dat_giong.py <dự-án>
Vào: vi/doan.json, work/giong/doan-XX.mp3. Ra: work/giong-dat.wav (48 kHz mono), vi/moc.json.
Cụm phụ đề "CHỮ|n" = cụm hiện thay cho n chữ lời đọc (vd số viết tắt).
"""
import json, os, subprocess, sys

P = sys.argv[1]
BD0, GAP, GAP_CANH, DUOI = 0.70, 0.22, 0.45, 3.0
WHISPER = os.path.expanduser("~/bin/whisper-cli")
MODEL = os.path.expanduser("~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin")
W = os.path.join(P, "work", "giong")
doan = json.load(open(os.path.join(P, "vi/doan.json"), encoding="utf-8"))["doan"]


def ff(*a):
    subprocess.run(["ffmpeg", "-nostats", "-loglevel", "error", "-y", *a], check=True)


def dai(f):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f],
                                capture_output=True, text=True).stdout)


def moc_whisper(wav16, n):
    base = wav16[:-4]
    subprocess.run([WHISPER, "-m", MODEL, "-l", "vi", "-f", wav16, "-ml", "1", "-sow", "-oj", "-of", base, "-np"],
                   capture_output=True)
    try:
        tu = [s for s in json.load(open(base + ".json"))["transcription"] if s["text"].strip()]
    except Exception:
        return None
    return [s["offsets"]["from"] / 1000 for s in tu] if len(tu) == n else None


def moc_am_tiet(doc, dur):
    tok = doc.split()
    w = [1 + (0.8 if t[-1] in ",.:;!?" else 0) for t in tok]
    tong, acc, out = sum(w), 0, []
    for x in w:
        out.append(acc / tong * dur)
        acc += x
    return out


def cat(c):
    if "|" in c:
        t, k = c.rsplit("|", 1)
        return t, int(k)
    return c, len(c.replace("`", "").split())


t0, inputs, filt, moc, prev = BD0, [], [], [], None
for i, d in enumerate(doan):
    if prev is not None:
        t0 += GAP_CANH if d["canh"] != prev else GAP
    prev = d["canh"]
    trim = os.path.join(W, f"doan-{d['id']:02d}.trim.wav")
    ff("-i", os.path.join(W, f"doan-{d['id']:02d}.mp3"), "-af",
       "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
       "silenceremove=start_periods=1:start_threshold=-45dB,areverse", "-ar", "48000", "-ac", "1", trim)
    dur = dai(trim)
    w16 = os.path.join(W, f"doan-{d['id']:02d}.16k.wav")
    ff("-i", trim, "-ar", "16000", "-ac", "1", w16)
    t = moc_whisper(w16, len(d["doc"].split()))
    nguon = "whisper" if t else "am-tiet"
    t = t or moc_am_tiet(d["doc"], dur)
    cum, k = [], 0
    for c in d["hien"]:
        chu, n = cat(c)
        cum.append({"chu": chu, "bd": round(t0 + t[k], 3)})
        k += n
    for j, c in enumerate(cum):
        c["kt"] = cum[j + 1]["bd"] if j + 1 < len(cum) else round(t0 + dur + 0.2, 3)
    moc.append({"id": d["id"], "canh": d["canh"], "bd": round(t0, 3), "dai": round(dur, 3), "moc": nguon, "cum": cum,
                "tu": [round(t0 + x, 3) for x in t]})
    inputs += ["-i", trim]
    filt.append(f"[{i}:a]adelay={int(t0 * 1000)}:all=1[a{i}]")
    print(f"đoạn {d['id']:2d} {d['canh']:6s} {t0:6.2f}s +{dur:.2f}s  mốc {nguon}")
    t0 += dur

for a, b in zip(moc, moc[1:]):
    a["cum"][-1]["kt"] = min(a["cum"][-1]["kt"], b["cum"][0]["bd"])
TONG = round(t0 + DUOI, 2)
mix = "".join(f"[a{i}]" for i in range(len(doan)))
filt.append(f"{mix}amix=inputs={len(doan)}:normalize=0,apad,atrim=0:{TONG}[out]")
ff(*inputs, "-filter_complex", ";".join(filt), "-map", "[out]", "-ar", "48000", "-ac", "1",
   os.path.join(P, "work", "giong-dat.wav"))
json.dump({"tong": TONG, "doan": moc}, open(os.path.join(P, "vi/moc.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print("tổng", TONG)
