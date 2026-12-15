"""Bóc lời TỪNG đoạn quay (trước khi ghép) để xếp mạch, tìm câu nói vấp / lặp, chọn bản quay tốt.
Chạy: ~/.venvs/mlx-whisper/bin/python -I <skill>/scripts/boc-doan.py <thư-mục-đoạn> [words.json]
In ra lời từng đoạn theo thứ tự tên file + mốc; lưu mốc từng chữ vào words.json."""
import json, subprocess, sys, tempfile
from pathlib import Path
import mlx_whisper

src = Path(sys.argv[1]); out = Path(sys.argv[2]) if len(sys.argv) > 2 else src / "words.json"
res = {}
for f in sorted(p for p in src.iterdir() if p.suffix.lower() in (".mov", ".mp4")):
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-vn", "-ac", "1", "-ar", "16000", t.name], check=True)
        r = mlx_whisper.transcribe(t.name, path_or_hf_repo="mlx-community/whisper-large-v3-turbo", language="vi",
                                   word_timestamps=True, temperature=0.0, condition_on_previous_text=False)
    ws = [{"w": w["word"].strip(), "s": round(w["start"], 2), "e": round(w["end"], 2)} for s in r["segments"] for w in s.get("words", []) if w["word"].strip()]
    res[f.stem] = ws
    print(f"\n### {f.stem}  ({ws[0]['s'] if ws else '-'} → {ws[-1]['e'] if ws else '-'})")
    for s in r["segments"]: print(f"  {s['start']:5.2f}-{s['end']:5.2f} {s['text'].strip()}")
out.write_text(json.dumps(res, ensure_ascii=False, indent=1))
