"""Chép lời tiếng Việt kèm mốc giờ từng chữ (faster-whisper medium, CPU).

python -I chep.py a.mp4 [b.mp4 ...]   -> in từng câu, lưu a.loi.json cạnh file
Dùng trong code: from chep import chep; chep("a.mp4") -> [{"s","e","text","words":[{"w","s","e"}]}]
"""
import json, subprocess, sys

_model = None


def _load(f):
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def chep(f, luu=True):
    global _model
    if _model is None:
        from faster_whisper import WhisperModel
        _model = WhisperModel("medium", device="cpu", compute_type="int8")
    segs, _ = _model.transcribe(_load(f), language="vi", word_timestamps=True, vad_filter=False)
    out = []
    for s in segs:
        out.append({"s": round(s.start, 2), "e": round(s.end, 2), "text": s.text.strip(),
                    "words": [{"w": x.word, "s": round(x.start, 2), "e": round(x.end, 2)} for x in s.words]})
    if luu:
        json.dump(out, open(f.rsplit(".", 1)[0] + ".loi.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    return out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    for f in sys.argv[1:]:
        for s in chep(f):
            print(f"{f}: {s['s']:5.2f}-{s['e']:5.2f} {s['text']}")
