"""Bóc lời video người nói → seg.json (mỗi đoạn có mốc từng chữ) + loi.txt (bản nháp, mỗi dòng một đoạn để sửa chính tả).
Chạy bằng python của venv mlx-whisper, đứng trong thư mục dự án:
  ~/.venvs/mlx-whisper/bin/python -I <skill>/scripts/boc-loi.py voice-raw.wav
Model mặc định whisper-large-v3-turbo (đã có sẵn trong cache Hugging Face của máy)."""
import json, sys
from pathlib import Path
import mlx_whisper

audio = sys.argv[1] if len(sys.argv) > 1 else "voice-raw.wav"
model = sys.argv[2] if len(sys.argv) > 2 else "mlx-community/whisper-large-v3-turbo"
r = mlx_whisper.transcribe(audio, path_or_hf_repo=model, language="vi", word_timestamps=True, temperature=0.0,
                           condition_on_previous_text=False)
seg = []
for s in r["segments"]:
    ws = [{"word": w["word"].strip(), "start": float(w["start"]), "end": float(w["end"])} for w in s.get("words", []) if w["word"].strip()]
    if ws:
        seg.append({"start": float(s["start"]), "end": float(s["end"]), "text": s["text"].strip(), "words": ws})
Path("seg.json").write_text(json.dumps(seg, ensure_ascii=False, indent=1))
Path("loi.txt").write_text("# Mỗi dòng ứng đúng 1 đoạn của seg.json. Sửa chính tả, tên riêng, dấu câu — KHÔNG xoá hay tách dòng.\n"
                           "# Đoạn nào là nửa sau của câu trước thì thêm '+ ' ở đầu dòng để moc.py nối vào câu đó.\n"
                           + "\n".join(s["text"] for s in seg) + "\n", encoding="utf-8")
print(len(seg), "đoạn")
for i, s in enumerate(seg): print(f'{i:2d} {s["start"]:6.2f} {s["end"]:6.2f} {s["text"][:70]}')
