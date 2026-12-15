#!/usr/bin/env python3
"""Tạo các mốc nội dung ứng viên từ transcript hoặc bản ghi Fathom công khai."""

from __future__ import annotations

import argparse
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
from typing import Iterable
from urllib.parse import urlparse
from urllib.request import Request, urlopen


TIMESTAMP_RE = re.compile(r"(?<!\d)(\d{1,2}:\d{2}(?::\d{2})?)(?!\d)")
SPEAKER_RE = re.compile(
  r"^\s*(\d{1,2}:\d{2}(?::\d{2})?)\s+-\s+.+$"
)
SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


def parse_timestamp(value: str) -> float:
  parts = [int(part) for part in value.split(":")]
  if len(parts) == 2:
    return float(parts[0] * 60 + parts[1])
  if len(parts) == 3:
    return float(parts[0] * 3600 + parts[1] * 60 + parts[2])
  raise ValueError(f"Timestamp không hợp lệ: {value}")


def format_timestamp(seconds: float) -> str:
  total = max(0, int(seconds))
  hours, remainder = divmod(total, 3600)
  minutes, secs = divmod(remainder, 60)
  if hours:
    return f"{hours:02d}:{minutes:02d}:{secs:02d}"
  return f"{minutes:02d}:{secs:02d}"


def clean_text(value: str) -> str:
  return re.sub(r"\s+", " ", html.unescape(value)).strip()


def split_sentences(value: str) -> list[str]:
  value = clean_text(value)
  if not value:
    return []
  parts = [clean_text(part) for part in SENTENCE_RE.split(value)]
  return [part for part in parts if len(part.split()) >= 3]


class AppDataParser(HTMLParser):
  def __init__(self) -> None:
    super().__init__()
    self.data_page: str | None = None

  def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
    attrs_dict = dict(attrs)
    if tag == "div" and attrs_dict.get("id") == "app":
      self.data_page = attrs_dict.get("data-page")


class ParagraphParser(HTMLParser):
  def __init__(self) -> None:
    super().__init__()
    self.in_paragraph = False
    self.text_parts: list[str] = []
    self.hrefs: list[str] = []
    self.paragraphs: list[tuple[list[str], str]] = []

  def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
    if tag == "p":
      self.in_paragraph = True
      self.text_parts = []
      self.hrefs = []
    elif self.in_paragraph and tag == "a":
      href = dict(attrs).get("href")
      if href:
        self.hrefs.append(href)

  def handle_data(self, data: str) -> None:
    if self.in_paragraph:
      self.text_parts.append(data)

  def handle_endtag(self, tag: str) -> None:
    if tag == "p" and self.in_paragraph:
      self.paragraphs.append((self.hrefs[:], clean_text(" ".join(self.text_parts))))
      self.in_paragraph = False


def fetch_text(url: str) -> str:
  request = Request(url, headers={"User-Agent": "Mozilla/5.0"})
  with urlopen(request, timeout=30) as response:
    return response.read().decode("utf-8", errors="replace")


def fathom_blocks(url: str) -> tuple[list[tuple[float, list[str]]], float | None]:
  page = fetch_text(url)
  parser = AppDataParser()
  parser.feed(page)
  if not parser.data_page:
    raise RuntimeError("Không tìm thấy dữ liệu bản ghi Fathom công khai.")

  payload = json.loads(html.unescape(parser.data_page))
  props = payload.get("props", {})
  transcript_url = props.get("copyTranscriptUrl")
  duration = props.get("duration")
  if not transcript_url:
    raise RuntimeError("Bản ghi Fathom không cung cấp transcript công khai.")

  transcript_payload = json.loads(fetch_text(transcript_url))
  transcript_html = transcript_payload.get("html", "")
  paragraph_parser = ParagraphParser()
  paragraph_parser.feed(transcript_html)

  blocks: list[tuple[float, list[str]]] = []
  current_time: float | None = None
  current_segments: list[str] = []

  for hrefs, text in paragraph_parser.paragraphs:
    href_timestamp = None
    for href in hrefs:
      match = re.search(r"[?&]timestamp=([0-9.]+)", href)
      if match:
        href_timestamp = float(match.group(1))
        break

    visible_timestamp = TIMESTAMP_RE.search(text)
    is_anchor = href_timestamp is not None and visible_timestamp is not None
    if is_anchor:
      if current_time is not None:
        blocks.append((current_time, current_segments))
      current_time = href_timestamp
      current_segments = []
      continue

    if current_time is None or not text or text.startswith("SCREEN SHARING:"):
      continue
    current_segments.extend(split_sentences(text))

  if current_time is not None:
    blocks.append((current_time, current_segments))
  return blocks, float(duration) if duration else None


def plain_text_blocks(text: str) -> tuple[list[tuple[float, list[str]]], float | None]:
  duration_match = re.search(r"(\d+)\s*mins?", text, flags=re.IGNORECASE)
  duration = float(int(duration_match.group(1)) * 60) if duration_match else None
  blocks: list[tuple[float, list[str]]] = []
  current_time: float | None = None
  current_segments: list[str] = []

  for raw_line in text.splitlines():
    line = clean_text(raw_line)
    if not line:
      continue
    speaker_match = SPEAKER_RE.match(line)
    if speaker_match:
      if current_time is not None:
        blocks.append((current_time, current_segments))
      current_time = parse_timestamp(speaker_match.group(1))
      current_segments = []
      continue
    if current_time is not None:
      current_segments.extend(split_sentences(line))

  if current_time is not None:
    blocks.append((current_time, current_segments))
  return blocks, duration


def word_count(value: str) -> int:
  return max(1, len(value.split()))


def interpolate(
  blocks: list[tuple[float, list[str]]], duration: float | None
) -> list[tuple[float, str, str]]:
  results: list[tuple[float, str, str]] = []
  for index, (start, segments) in enumerate(blocks):
    if not segments:
      continue
    if index + 1 < len(blocks):
      end = blocks[index + 1][0]
    elif duration and duration > start:
      end = duration
    else:
      end = start + sum(word_count(segment) for segment in segments) / 2.2

    weights = [word_count(segment) for segment in segments]
    total_weight = float(sum(weights))
    cumulative = 0
    for segment_index, (segment, weight) in enumerate(zip(segments, weights)):
      seconds = start + (end - start) * (cumulative / total_weight)
      confidence = "exact" if segment_index == 0 else "estimated"
      results.append((seconds, confidence, segment))
      cumulative += weight
  return results


def normalize(value: str) -> str:
  return clean_text(value).casefold()


def choose_rows(
  rows: list[tuple[float, str, str]], interval: int, queries: Iterable[str]
) -> list[tuple[float, str, str]]:
  query_list = list(queries)
  if query_list:
    selected = []
    for query in query_list:
      needle = normalize(query)
      match = next((row for row in rows if needle in normalize(row[2])), None)
      if match:
        selected.append(match)
      else:
        selected.append((-1.0, "not-found", query))
    return selected

  selected = []
  last_time = -float(interval)
  for row in rows:
    if row[0] - last_time >= interval:
      selected.append(row)
      last_time = row[0]
  return selected


def parse_args() -> argparse.Namespace:
  parser = argparse.ArgumentParser(
    description="Tạo timeline ứng viên từ transcript hoặc URL Fathom."
  )
  parser.add_argument("source", help="Đường dẫn transcript hoặc URL Fathom công khai")
  parser.add_argument(
    "--interval",
    type=int,
    default=60,
    help="Khoảng cách tối thiểu giữa các dòng gợi ý (giây, mặc định: 60)",
  )
  parser.add_argument(
    "--query",
    action="append",
    default=[],
    help="Tìm mốc gần cụm từ; có thể dùng nhiều lần",
  )
  parser.add_argument("--json", action="store_true", help="Xuất JSON thay vì TSV")
  return parser.parse_args()


def main() -> int:
  args = parse_args()
  try:
    parsed = urlparse(args.source)
    if parsed.scheme in {"http", "https"}:
      if "fathom.video" not in parsed.netloc:
        raise ValueError("Hiện chỉ hỗ trợ URL Fathom hoặc tệp transcript local.")
      blocks, duration = fathom_blocks(args.source)
    else:
      source_path = Path(args.source).expanduser().resolve()
      blocks, duration = plain_text_blocks(source_path.read_text(encoding="utf-8"))

    rows = interpolate(blocks, duration)
    selected = choose_rows(rows, max(1, args.interval), args.query)
    if args.json:
      output = [
        {
          "timestamp": None if seconds < 0 else format_timestamp(seconds),
          "confidence": confidence,
          "text": text,
        }
        for seconds, confidence, text in selected
      ]
      print(json.dumps(output, ensure_ascii=False, indent=2))
    else:
      print("timestamp\tconfidence\ttext")
      for seconds, confidence, text in selected:
        timestamp = "--" if seconds < 0 else format_timestamp(seconds)
        print(f"{timestamp}\t{confidence}\t{text}")
    return 0
  except Exception as error:
    print(f"Lỗi: {error}", file=sys.stderr)
    return 1


if __name__ == "__main__":
  raise SystemExit(main())
