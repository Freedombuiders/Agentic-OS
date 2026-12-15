#!/usr/bin/env python3
"""burn_captions_svg.py — Ghi phụ đề sạch (chữ trắng đậm, viền đen + bóng mềm, không nền hộp) bằng SVG + rsvg-convert + FFmpeg overlay.
Không cần libass, drawtext hay Pillow; chạy trên mọi máy macOS có rsvg-convert + ffmpeg; hỗ trợ đầy đủ dấu tiếng Việt & tiếng Anh."""
import argparse
import html
import os
import re
import subprocess
import tempfile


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


def wrap_lines(text: str, max_chars: int = 26):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        cand = f"{cur} {w}".strip()
        if len(cand) <= max_chars or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines[:3]


def render_svg_png(out_png: str, text: str, w: int, h: int, font_size: int, bottom_ratio: float):
    lines = wrap_lines(text, max_chars=26 if w <= 1080 else 36)
    line_gap = int(font_size * 1.28)
    total_h = len(lines) * line_gap
    start_y = int(h * (1.0 - bottom_ratio)) - total_h + font_size
    stroke = max(8, font_size // 5)
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
        '<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%">'
        '<feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000000" flood-opacity="0.72"/></filter></defs>',
    ]
    font_fam = "SF Pro Display, -apple-system, Helvetica Neue, Arial, sans-serif"
    for i, line in enumerate(lines):
        y = start_y + i * line_gap
        esc = html.escape(line)
        parts.append(
            f'<text x="{w // 2}" y="{y}" text-anchor="middle" filter="url(#sh)" '
            f'font-family="{font_fam}" font-size="{font_size}" font-weight="800" '
            f'stroke="#000000" stroke-width="{stroke}" stroke-linejoin="round" paint-order="stroke fill" '
            f'fill="#FFFFFF">{esc}</text>'
        )
    parts.append("</svg>")
    svg_data = "\n".join(parts).encode("utf-8")
    subprocess.run(["rsvg-convert", "-w", str(w), "-h", str(h), "-o", out_png], input=svg_data, check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", required=True)
    ap.add_argument("--srt", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--fontsize", type=int, default=56)
    ap.add_argument("--bottom", type=float, default=0.10)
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
            render_svg_png(png, text, w, h, args.fontsize, args.bottom)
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
