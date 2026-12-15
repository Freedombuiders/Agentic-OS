#!/usr/bin/env python3
"""Tạo giọng Trương Cảnh Thắng bằng VieNeu từ mẫu chính chủ."""

from __future__ import annotations

import argparse
from pathlib import Path

from vieneu import Vieneu


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("text_file", type=Path)
    parser.add_argument("output_wav", type=Path)
    parser.add_argument("--ref", type=Path)
    parser.add_argument("--temperature", type=float, default=0.5)
    args = parser.parse_args()

    skill_dir = Path(__file__).resolve().parent.parent
    canonical = Path.home() / "Github/freedom_os/kol-reel/kol/thangaimaker/giong-mau/thang-58s.wav"
    reference = args.ref or (canonical if canonical.exists() else skill_dir / "assets/thang-58s.wav")
    if not reference.exists():
        raise SystemExit(f"Thiếu mẫu giọng Thắng: {reference}")

    text = args.text_file.read_text(encoding="utf-8").strip()
    if not text:
        raise SystemExit("Tệp lời thoại đang trống")

    args.output_wav.parent.mkdir(parents=True, exist_ok=True)
    tts = Vieneu()
    audio = tts.infer(text, ref_audio=str(reference), temperature=args.temperature)
    tts.save(audio, str(args.output_wav))


if __name__ == "__main__":
    main()
