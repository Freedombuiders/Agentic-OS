#!/usr/bin/env python3
"""Đặt từng đoạn giọng Việt đúng giây câu gốc + tính mốc phụ đề.
  python3 -I dat_giong.py <dự-án>
Vào: vi/doan.json, work/giong/doan-XX.wav. Ra: work/giong-dat.wav (48 kHz mono, dài bằng video gốc), vi/moc.json.
Câu dài hơn ô thì tua nhanh tối đa TUA_MAX; quá nữa thì báo câu cần rút (vẫn tua, chồng sang câu sau).
Mốc cụm phụ đề: whisper từng chữ trên đoạn đã đọc; số chữ khác lời thì chia theo âm tiết.
"""
import json, os, subprocess, sys

P = sys.argv[1]
TUA_MAX = 1.15
DAI = float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",os.path.join(P,"goc/goc.mp4")],capture_output=True,text=True).stdout)
WHISPER = os.path.expanduser("~/bin/whisper-cli")
MODEL = os.path.expanduser("~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin")
W = os.path.join(P, "work")
doan = json.load(open(os.path.join(P, "vi/doan.json"), encoding="utf-8"))["doan"]


def ff(*a):
    subprocess.run(["ffmpeg", "-nostats", "-loglevel", "error", "-y", *a], check=True)


def dai(f):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f],
                                capture_output=True, text=True).stdout)


def moc_whisper(wav16, n):
    """Giây bắt đầu từng chữ (whisper -ml 1); None nếu số chữ không khớp n."""
    base = wav16[:-4]
    subprocess.run([WHISPER, "-m", MODEL, "-l", "vi", "-f", wav16, "-ml", "1", "-sow", "-oj", "-of", base, "-np"],
                   capture_output=True)
    try:
        tu = [s for s in json.load(open(base + ".json"))["transcription"] if s["text"].strip()]
    except Exception:
        return None
    return [s["offsets"]["from"] / 1000 for s in tu] if len(tu) == n else None


def moc_am_tiet(doc, dur):
    """Chia đều theo âm tiết, dấu câu cộng thêm nhịp ngừng."""
    tok = doc.split()
    w = [1 + (0.8 if t[-1] in ",.:;!?" else 0) for t in tok]
    tong, acc, out = sum(w), 0, []
    for x in w:
        out.append(acc / tong * dur)
        acc += x
    return out


inputs, filt, bao, moc = [], [], [], []
for i, d in enumerate(doan):
    src = os.path.join(W, "giong", f"doan-{d['id']:02d}.wav")
    trim = os.path.join(W, "giong", f"doan-{d['id']:02d}.trim.wav")
    ff("-i", src, "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
       "silenceremove=start_periods=1:start_threshold=-45dB,areverse", "-ar", "48000", "-ac", "1", trim)
    goc = dai(trim)
    o = d["het_cho"] - d["bat_dau"]
    tua = max(1.0, goc / o)
    if tua > TUA_MAX:
        bao.append(f"đoạn {d['id']}: {goc:.2f}s > ô {o:.2f}s (cần tua {tua:.2f}×) — rút lời")
        tua = TUA_MAX
    dur = goc / tua
    w16 = os.path.join(W, "giong", f"doan-{d['id']:02d}.16k.wav")
    ff("-i", trim, "-af", f"atempo={tua:.4f}", "-ar", "16000", "-ac", "1", w16)
    tok = d["doc"].split()
    t = moc_whisper(w16, len(tok)) or moc_am_tiet(d["doc"], dur)
    # cụm phụ đề: mỗi cụm ăn đúng số chữ của nó trong lời đọc
    cum, k = [], 0
    for c in d["hien"]:
        n = len(c.replace("`", "").split())
        cum.append({"chu": c, "bd": round(d["bat_dau"] + t[k], 3)})
        k += n
    for j, c in enumerate(cum):
        c["kt"] = cum[j + 1]["bd"] if j + 1 < len(cum) else round(d["bat_dau"] + dur + 0.35, 3)
    moc.append({"id": d["id"], "bd": d["bat_dau"], "dai": round(dur, 3), "tua": round(tua, 3), "cum": cum})
    inputs += ["-i", trim]
    filt.append(f"[{i}:a]atempo={tua:.4f},adelay={int(d['bat_dau'] * 1000)}:all=1[a{i}]")
    print(f"đoạn {d['id']:2d}: {goc:.2f}s → {dur:.2f}s / ô {o:.2f}s  tua {tua:.2f}")

# cụm cuối của đoạn này không được đè cụm đầu đoạn sau
for a, b in zip(moc, moc[1:]):
    a["cum"][-1]["kt"] = min(a["cum"][-1]["kt"], b["cum"][0]["bd"])
mix = "".join(f"[a{i}]" for i in range(len(doan)))
filt.append(f"{mix}amix=inputs={len(doan)}:normalize=0,apad,atrim=0:{DAI}[out]")
ff(*inputs, "-filter_complex", ";".join(filt), "-map", "[out]", "-ar", "48000", "-ac", "1",
   os.path.join(W, "giong-dat.wav"))
json.dump({"doan": moc}, open(os.path.join(P, "vi/moc.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("\n".join(bao) if bao else "mọi đoạn vừa ô")
