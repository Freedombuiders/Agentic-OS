#!/usr/bin/env python3
"""Chấm dấu hiệu "nhắn như bot" trong tin nhắn CSKH / bán hàng tiếng Việt.

Chỉ bắt dấu hiệu bề mặt bằng biểu thức chính quy. Né câu hỏi, nhắc lại lời
khách và thông tin bịa vẫn cần người hoặc model đọc lại.

Dùng:
  detect_vi.py tin-nhan.txt                 # cả tệp là một tin; --split tách theo dòng trống
  detect_vi.py --chat transcript.json       # tin của agent trong hội thoại
  detect_vi.py --json ...                   # in JSON
"""

import argparse
import json
import re
import sys
from collections import Counter

# (mã, nhãn, trọng số, mẫu) — mẫu so khớp trên chữ thường.
PHRASE_RULES = [
    ("sao-mo-dau", "Câu sáo mở đầu", 3, [
        r"câu hỏi (rất |quá )?hay", r"\bhay quá\b", r"\btuyệt vời\b", r"chắc chắn rồi",
        r"cảm ơn (anh|chị|anh/chị|bạn|quý khách)( đã)? quan tâm", r"rất vui (được|khi) (hỗ trợ|tư vấn|giúp)",
        r"xin chào quý khách",
    ]),
    ("sao-ket-thuc", "Câu sáo kết thúc", 3, [
        r"đừng ngần ngại", r"hy vọng (thông tin|những thông tin)", r"cứ (nhắn|hỏi|liên hệ) (em|mình)( nhé| nha| ạ)?[.!]?\s*$",
        r"luôn sẵn sàng (hỗ trợ|giúp)", r"chúc (anh|chị|anh/chị|bạn|quý khách) (một )?ngày", r"nếu (anh|chị|anh/chị|bạn) cần (thêm|gì)",
    ]),
    ("dong-cam-chung", "Đồng cảm chung chung", 1, [
        r"(em|mình) (rất )?hiểu (cảm giác|cảm xúc)", r"xin lỗi vì sự bất tiện",
    ]),
    ("ro-roi-doan", "Nói chưa biết rồi vẫn đoán", 3, [
        r"chưa có thông tin[^.?!]{0,60}(tuy nhiên|nhưng thường|thường thì|có thể là|khoảng)",
    ]),
    ("thoi-phong", "Từ quảng cáo thổi phồng", 2, [
        r"đột phá", r"vượt trội", r"hoàn hảo", r"đỉnh cao", r"nâng tầm", r"bứt phá", r"giải pháp toàn diện",
        r"trải nghiệm tuyệt vời", r"chất lượng hàng đầu", r"hàng đầu việt nam", r"cực kỳ hiệu quả",
    ]),
    ("hua-qua", "Hứa quá khả năng", 2, [
        r"mọi câu hỏi", r"hỏi (kiểu|gì) gì cũng", r"tự động (hoá|hóa)? ?hoàn toàn", r"cam kết 100", r"100%",
        r"đảm bảo (tăng|hiệu quả|thành công)", r"chắc chắn (hiệu quả|thành công|tăng)",
    ]),
    ("khan-hiem", "Khan hiếm / gấp gáp (kiểm tra có thật không)", 2, [
        r"chỉ còn \d+ (suất|chỗ|slot|sản phẩm)", r"đừng bỏ lỡ", r"có một không hai", r"ưu đãi (cực )?sốc",
        r"kết thúc (trong|ngay) hôm nay", r"số lượng có hạn",
    ]),
    ("dam-dong-bia", "Bằng chứng xã hội chung chung (kiểm tra có thật không)", 2, [
        r"nhiều (anh chị|anh/chị|khách|người) (cũng|đã)", r"khách (nào|hàng nào) (dùng|mua) cũng", r"ai (dùng|mua) cũng (hài lòng|thích)",
    ]),
    ("dich-may", "Câu dịch từ tiếng Anh", 1, [
        r"một cách (nhanh chóng|hiệu quả|dễ dàng|chuyên nghiệp|tối ưu)", r"được thực hiện bởi", r"điều quan trọng cần lưu ý",
        r"hãy cùng (nhau|tìm hiểu|khám phá)", r"^tóm lại,", r"nhìn chung,", r"đáng chú ý là",
    ]),
    ("kinh-ngu", "Kính ngữ máy móc", 1, [r"em xin phép", r"dạ vâng ạ", r"quý khách"]),
]

# Xin liên hệ của khách (không tính câu hỏi kênh bán hàng như "Facebook hay Zalo?").
ASK_CONTACT = re.compile(
    r"(cho|để lại|gửi|xin|nhắn)\s+(em|mình|lại)?\s*(xin\s+)?(số điện thoại|sđt|số zalo|số|zalo|email)\b[^?.!]{0,50}[?.!]?",
    re.I)
EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿]")
LIST_LINE = re.compile(r"^\s*([-•*]|\d+[.)])\s+\S", re.M)


def sentences(text):
    return [s for s in re.split(r"(?<=[.!?])\s+|\n+", text.strip()) if s.strip()]


def first_word(text):
    m = re.match(r"\s*([^\s,.!?]+)", text)
    return m.group(1).lower() if m else ""


def check_message(text):
    low = text.lower()
    hits = []
    for code, label, weight, patterns in PHRASE_RULES:
        found = [m.group(0) for p in patterns for m in [re.search(p, low, re.M)] if m]
        if found:
            hits.append({"code": code, "label": label, "weight": weight, "evidence": found[:3]})
    if "**" in text or "__" in text:
        hits.append({"code": "in-dam", "label": "In đậm hiện nguyên dấu trong chat", "weight": 2, "evidence": ["**"]})
    if LIST_LINE.search(text) or re.search(r"^\s*#{1,6}\s", text, re.M):
        hits.append({"code": "gach-dau-dong", "label": "Gạch đầu dòng / số thứ tự / tiêu đề", "weight": 2, "evidence": [LIST_LINE.search(text).group(0).strip() if LIST_LINE.search(text) else "#"]})
    emojis = EMOJI.findall(text)
    if len(emojis) > 1:
        hits.append({"code": "emoji-nhieu", "label": "Nhiều emoji trong một tin", "weight": 1, "evidence": emojis[:3]})
    if "—" in text:
        hits.append({"code": "gach-dai", "label": "Gạch ngang dài —", "weight": 1, "evidence": ["—"]})
    n_a = len(re.findall(r"(?<!\w)ạ(?!\w)", low))
    if n_a > 2:
        hits.append({"code": "a-day-dac", "label": "\"ạ\" dày đặc", "weight": 1, "evidence": [f"{n_a} lần"]})
    n_sent = len(sentences(text))
    if n_sent > 4:
        hits.append({"code": "qua-dai", "label": "Tin quá dài cho chat", "weight": 1, "evidence": [f"{n_sent} câu"]})
    if text.count("?") > 1:
        hits.append({"code": "nhieu-cau-hoi", "label": "Hơn một câu hỏi trong một tin", "weight": 1, "evidence": [f"{text.count('?')} dấu ?"]})
    ascii_ratio = sum(c.isascii() for c in text) / max(len(text), 1)
    if ascii_ratio > 0.97 and re.search(r"\b(em|ạ|dạ|anh Hoàng|chị)\b", text):
        hits.append({"code": "lan-tieng-viet", "label": "Tin tiếng Anh lẫn chữ Việt", "weight": 2, "evidence": re.findall(r"\b(em|ạ|dạ|anh Hoàng|chị)\b", text)[:3]})
    return hits, emojis


def analyse(messages):
    report = []
    for i, text in enumerate(messages):
        hits, emojis = check_message(text)
        report.append({"index": i, "text": text, "hits": hits, "has_emoji": bool(emojis), "asks_contact": bool(ASK_CONTACT.search(text))})
    conv = []
    n = len(messages)
    if n >= 4:
        opens = Counter(first_word(m) for m in messages)
        word, count = opens.most_common(1)[0]
        if count / n > 0.4 and word:
            conv.append({"code": "mo-dau-giong", "label": f"{count}/{n} tin mở đầu bằng \"{word}\"", "weight": 2})
        emoji_ratio = sum(r["has_emoji"] for r in report) / n
        if emoji_ratio > 0.5:
            conv.append({"code": "emoji-moi-tin", "label": f"{emoji_ratio:.0%} tin có emoji", "weight": 1})
    asks = [r["index"] for r in report if r["asks_contact"]]
    if any(b - a == 1 for a, b in zip(asks, asks[1:])):
        conv.append({"code": "xin-so-lien-tiep", "label": f"Xin liên hệ ở các tin liền nhau {asks} (bỏ qua nếu khách đòi gặp người)", "weight": 3})
    total = sum(h["weight"] for r in report for h in r["hits"]) + sum(c["weight"] for c in conv)
    counts = Counter(h["label"] for r in report for h in r["hits"])
    return {"messages": n, "score": total, "score_per_message": round(total / max(n, 1), 2),
            "top": counts.most_common(), "conversation": conv, "details": report}


def load_chat(path):
    """Agent messages grouped per conversation, so cross-message checks never span two chats."""
    data = json.load(open(path, encoding="utf-8"))
    conversations = []

    def agent_text(turn):
        if not isinstance(turn, dict):
            return None
        if turn.get("agent"):
            return turn["agent"]
        if turn.get("role") in ("assistant", "agent", "bot") and turn.get("content"):
            return turn["content"]
        return None

    def collect(obj):
        if isinstance(obj, dict) and "transcript" in obj:
            collect(obj["transcript"])
        elif isinstance(obj, list) and obj and all(isinstance(x, dict) and "transcript" not in x for x in obj):
            texts = [t for t in map(agent_text, obj) if t]
            if texts:
                conversations.append(texts)
        elif isinstance(obj, list):
            for x in obj:
                collect(x)

    collect(data)
    return conversations


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("path", help="tệp văn bản, hoặc JSON hội thoại với --chat; '-' để đọc stdin")
    ap.add_argument("--chat", action="store_true", help="đọc JSON hội thoại, chấm tin của agent")
    ap.add_argument("--split", action="store_true", help="tách văn bản thành nhiều tin theo dòng trống")
    ap.add_argument("--json", action="store_true", help="in kết quả JSON")
    args = ap.parse_args()

    if args.chat:
        conversations = load_chat(args.path)
    else:
        raw = sys.stdin.read() if args.path == "-" else open(args.path, encoding="utf-8").read()
        conversations = [[m for m in re.split(r"\n\s*\n", raw) if m.strip()] if args.split else [raw]]

    parts = [analyse(c) for c in conversations]
    result = {
        "messages": sum(p["messages"] for p in parts),
        "score": sum(p["score"] for p in parts),
        "conversation": [c for p in parts for c in p["conversation"]],
        "top": Counter(dict(t for p in parts for t in p["top"])).most_common(),
        "details": [d for p in parts for d in p["details"]],
    }
    result["top"] = sorted(sum((Counter(dict(p["top"])) for p in parts), Counter()).items(), key=lambda kv: -kv[1])
    result["score_per_message"] = round(result["score"] / max(result["messages"], 1), 2)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=1))
        return
    print(f"Tin: {result['messages']} · Điểm: {result['score']} · TB/tin: {result['score_per_message']} (0 là tốt)")
    for c in result["conversation"]:
        print(f"  [hội thoại] {c['label']} (+{c['weight']})")
    for label, k in result["top"]:
        print(f"  {label}: {k} tin")
    for r in result["details"]:
        if r["hits"]:
            preview = r["text"].replace("\n", " ")[:90]
            print(f"\n  #{r['index']}: {preview}")
            for h in r["hits"]:
                print(f"     - {h['label']} (+{h['weight']}): {', '.join(map(str, h['evidence']))}")


if __name__ == "__main__":
    main()
