#!/usr/bin/env python3
"""Extract and verify image-generation jobs from a markdown prompt file."""

from __future__ import annotations

import argparse
import json
import os
import re
import struct
import sys
from pathlib import Path


IMAGE_NAME_RE = re.compile(r"(?P<name>[\w][\w .@()+,\-=]*?\.(?:png|jpe?g|webp|gif))", re.I)
HEADING_RE = re.compile(r"^(?P<level>#{1,6})\s+(?P<title>.+?)\s*$")


def extract_jobs(markdown: str) -> list[dict[str, str]]:
    lines = markdown.splitlines()
    headings: list[tuple[int, int, str, str]] = []
    for index, line in enumerate(lines):
        match = HEADING_RE.match(line)
        if not match:
            continue
        title = match.group("title").strip()
        name_match = IMAGE_NAME_RE.search(title)
        if name_match:
            headings.append((index, len(match.group("level")), title, name_match.group("name").strip()))

    jobs: list[dict[str, str]] = []
    for pos, (start, level, title, filename) in enumerate(headings):
        end = len(lines)
        for next_start, next_level, _next_title, _next_filename in headings[pos + 1 :]:
            if next_level <= level:
                end = next_start
                break
        section = "\n".join(lines[start:end]).strip() + "\n"
        jobs.append(
            {
                "filename": filename,
                "heading": title,
                "start_line": str(start + 1),
                "prompt": section,
            }
        )
    return jobs


def png_size(path: Path) -> tuple[int, int] | None:
    with path.open("rb") as fh:
        header = fh.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n" or header[12:16] != b"IHDR":
        return None
    width, height = struct.unpack(">II", header[16:24])
    return width, height


def jpeg_size(path: Path) -> tuple[int, int] | None:
    with path.open("rb") as fh:
        if fh.read(2) != b"\xff\xd8":
            return None
        while True:
            marker_start = fh.read(1)
            if not marker_start:
                return None
            if marker_start != b"\xff":
                continue
            marker = fh.read(1)
            while marker == b"\xff":
                marker = fh.read(1)
            if marker in {b"\xc0", b"\xc1", b"\xc2", b"\xc3", b"\xc5", b"\xc6", b"\xc7", b"\xc9", b"\xca", b"\xcb", b"\xcd", b"\xce", b"\xcf"}:
                length = struct.unpack(">H", fh.read(2))[0]
                data = fh.read(length - 2)
                height, width = struct.unpack(">HH", data[1:5])
                return width, height
            if marker in {b"\xd8", b"\xd9"}:
                continue
            length_bytes = fh.read(2)
            if len(length_bytes) != 2:
                return None
            length = struct.unpack(">H", length_bytes)[0]
            fh.seek(length - 2, os.SEEK_CUR)


def image_size(path: Path) -> tuple[int, int] | None:
    suffix = path.suffix.lower()
    try:
        if suffix == ".png":
            return png_size(path)
        if suffix in {".jpg", ".jpeg"}:
            return jpeg_size(path)
    except OSError:
        return None
    return None


def verify(prompt_file: Path, output_dir: Path) -> int:
    jobs = extract_jobs(prompt_file.read_text(encoding="utf-8"))
    if not jobs:
        print("No image jobs found", file=sys.stderr)
        return 2

    exit_code = 0
    for job in jobs:
        path = output_dir / job["filename"]
        if not path.exists():
            print(f"MISSING {path}")
            exit_code = 1
            continue
        size = image_size(path)
        if size is None:
            print(f"FOUND {path} unreadable-dimensions")
            continue
        print(f"FOUND {path} {size[0]}x{size[1]}")
    return exit_code


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("prompt_file", type=Path)
    parser.add_argument("--json", action="store_true", help="Print extracted jobs as JSON")
    parser.add_argument("--verify", action="store_true", help="Verify expected output files exist")
    parser.add_argument("--output-dir", type=Path, help="Directory containing generated images")
    args = parser.parse_args()

    prompt_file = args.prompt_file.expanduser().resolve()
    if not prompt_file.exists():
        print(f"Prompt file not found: {prompt_file}", file=sys.stderr)
        return 2

    if args.verify:
        return verify(prompt_file, (args.output_dir or prompt_file.parent).expanduser().resolve())

    jobs = extract_jobs(prompt_file.read_text(encoding="utf-8"))
    if args.json:
        print(json.dumps(jobs, ensure_ascii=False, indent=2))
    else:
        for job in jobs:
            print(f"{job['filename']}\tline {job['start_line']}\t{job['heading']}")
    return 0 if jobs else 1


if __name__ == "__main__":
    raise SystemExit(main())
