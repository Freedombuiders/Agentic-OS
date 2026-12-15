#!/usr/bin/env python3
"""burn_captions_pil.py — Ghi phụ đề sạch (chữ trắng đậm, viền đen + bóng mềm, không hộp nền) lên video bằng Pillow + FFmpeg overlay.
Hoạt động trên mọi bản FFmpeg (không cần libass / drawtext), hỗ trợ đầy đủ dấu tiếng Việt & tiếng Anh."""
import argparse
import os
import re
import subprocess
import tempfile
from PIL import Image, ImageDraw, ImageFont


def parse_srt(path: str):
    raw = open(path, encoding="utf-8").read().replace("\r\n", "\n")
    items = []
    for block in re.split(r"\n{2,}", raw.strip()):
        lines = [l.strip() for l in block.split("\n") if l.strip()]
        if len(lines) < 2:
            continue
        m = re.search(r"(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)", lines[1] if "-->" in lines[1] else lines[0])
        if not m:
            continue
        t0 = int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3]) + int(m[4]) / 1000.0
        t1 = int(m[5]) * 3600 + int(m[6]) * 60 + int(m[7]) + int(m[8]) / 1000.0
        text = " ".join(lines[2:] if "-->" in lines[1] else lines[1:])
        items.append((t0, t1, text))
    return items


def load_font(size: int):
    for fp in [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Supplemental/Verdana Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
        "/Library/Fonts/Arial Bold.ttf",
    ]:
        if os.path.exists(fp):
            try:
                return ImageFont.truetype(fp, size)
            except Exception:
                pass
    return ImageFont.load_default()


def wrap_lines(draw, text: str, font, max_w: int):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if draw.textlength(cand, font=font) <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def render_caption_png(out_png: str, text: str, w: int, h: int, font_size: int, bottom_margin_ratio: float):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    font = load_font(font_size)
    max_w = int(w * 0.86)
    lines = wrap_lines(draw, text, font, max_w)
    stroke = max(4, font_size // 9)
    line_gap = int(font_size * 1.28)
    total_h = len(lines) * line_gap
    y = int(h * (1.0 - bottom_margin_ratio)) - total_h
    for i, line in enumerate(lines):
        tw = draw.textlength(line, font=font)
        x = (w - tw) / 2.0
        ly = y + i * line_gap
        # Soft drop shadow
        draw.text((x + 3, ly + 4), line, font=font, fill=(0, 0, 0, 175), stroke_width=stroke, stroke_fill=(0, 0, 0, 175))
        # Crisp white fill + bold black outline
        draw.text((x, ly), line, font=font, fill=(255, 255, 255, 255), stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
    img.save(out_png)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--srt", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--fontsize", type=int, default=54)
    ap.add_argument("--bottom", type=float, default=0.11)
    args = ap.parse_args()

    dims = subprocess.check_output(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", args.inp],
        text=True,
    ).strip()
    w, h = [int(x) for x in dims.split(",")]
    subs = parse_srt(args.srt)
    if not subs:
        raise SystemExit("No subtitle cues found in SRT")

    with tempfile.TemporaryDirectory() as td:
        inputs = ["-i", args.inp]
        chains = []
        prev = "[0:v]"
        for idx, (t0, t1, text) in enumerate(subs, start=1):
            png = os.path.join(td, f"sub_{idx:03d}.png")
            render_caption_png(png, text, w, h, args.fontsize, args.bottom)
            inputs += ["-i", png]
            nxt = f"[v{idx}]"
            chains.append(f"{prev}[{idx}:v]overlay=0:0:enable='between(t,{t0:.3f},{t1:.3f})'{nxt}")
            prev = nxt
        cmd = [
            "ffmpeg", "-y", "-loglevel", "error",
            *inputs,
            "-filter_complex", ";".join(chains),
            "-map", prev, "-map", "0:a?",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
            "-c:a", "copy",
            args.out,
        ]
        subprocess.run(cmd, check=True)
    print(f"DONE -> {args.out} ({len(subs)} cues)")


if __name__ == "__main__":
    main()
