#!/usr/bin/env python3
"""Shorten quiet gaps between words in a caption-free talking-head cut."""

import argparse
import json
import math
import re
import shutil
import subprocess
from fractions import Fraction
from pathlib import Path


def read_words(transcript, duration):
    data = json.loads(transcript.read_text(encoding="utf-8"))
    if isinstance(data, dict):
        data = data.get("words") or data.get("segments") or []
    words = []
    for entry in data:
        for word in entry.get("words", [entry] if "word" in entry or "text" in entry else []):
            start = max(0.0, float(word["start"]))
            end = min(duration, float(word["end"]))
            if math.isfinite(start) and math.isfinite(end) and start < end:
                words.append((start, end))
    return sorted(words)


def find_quiet_ranges(source):
    result = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostdin", "-i", str(source), "-map", "0:a:0",
         "-af", "silencedetect=noise=-33dB:d=0.38", "-f", "null", "-"],
        check=True, capture_output=True, text=True,
    )
    start = None
    for kind, time in re.findall(r"silence_(start|end): ([\d.]+)", result.stderr):
        if kind == "start":
            start = float(time)
        elif start is not None:
            yield start, float(time)
            start = None


def plan_cuts(protected_ranges, quiet_ranges, duration, fps):
    # Guard words and intentional pauses even if the audio is quiet.
    gaps = []
    cursor = 0.0
    for start, end in sorted(protected_ranges):
        if start > cursor:
            gaps.append((cursor, start))
        cursor = max(cursor, end)
    if cursor < duration:
        gaps.append((cursor, duration))

    cuts = []
    for quiet_start, quiet_end in quiet_ranges:
        for gap_start, gap_end in gaps:
            start = max(quiet_start, gap_start)
            end = min(quiet_end, gap_end)
            if end - start < 0.38:
                continue
            # Round inward to whole frames so the audio and video stay aligned.
            first = math.ceil((start + 0.10) * fps) / fps
            last = math.floor((end - 0.10) * fps) / fps
            if last - first >= 0.12:
                cuts.append((first, last))
    return cuts


def render(source, output, cuts, duration):
    if not cuts:
        shutil.copyfile(source, output)
        return
    commands = []
    streams = []
    starts = [0.0] + [end for _, end in cuts]
    ends = [start for start, _ in cuts] + [duration]
    for index, (start, end) in enumerate(zip(starts, ends)):
        bounds = f"start={start:.6f}:end={end:.6f}"
        commands.extend([
            f"[0:v]trim={bounds},setpts=PTS-STARTPTS[v{index}]",
            f"[0:a]atrim={bounds},asetpts=PTS-STARTPTS[a{index}]",
        ])
        streams.append(f"[v{index}][a{index}]")
    commands.append("".join(streams) + f"concat=n={len(streams)}:v=1:a=1[v][a]")
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-n", "-i", str(source),
         "-filter_complex", ";".join(commands), "-map", "[v]", "-map", "[a]", "-c:v", "libx264",
         "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
         "-movflags", "+faststart", str(output)],
        check=True,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Assembled MP4 without burned captions or music")
    parser.add_argument("transcript", type=Path, help="Whisper JSON with word timestamps")
    parser.add_argument("output", type=Path, help="New MP4 path")
    parser.add_argument("--keep", nargs=2, type=float, action="append", default=[],
                        metavar=("START", "END"), help="Preserve this interval in seconds")
    args = parser.parse_args()
    if args.output.exists() or args.output.resolve() == args.source.resolve():
        parser.error("Output must be a new file")
    metadata = json.loads(subprocess.check_output(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=avg_frame_rate:format=duration", "-of", "json", str(args.source)],
        text=True,
    ))
    duration = float(metadata["format"]["duration"])
    fps = float(Fraction(metadata["streams"][0]["avg_frame_rate"]))
    words = read_words(args.transcript, duration)
    if not words:
        parser.error("Transcript has no usable word timestamps")
    if any(not 0 <= start < end <= duration for start, end in args.keep):
        parser.error("--keep intervals must be within the source duration")
    cuts = plan_cuts(words + [tuple(interval) for interval in args.keep],
                     find_quiet_ranges(args.source), duration, fps)
    render(args.source, args.output, cuts, duration)
    print(json.dumps({"cuts": cuts, "seconds_removed": round(sum(e - s for s, e in cuts), 3)}))


if __name__ == "__main__":
    main()
