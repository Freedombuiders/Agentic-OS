"""Kiểm một clip Flow nhiều cảnh (Storyboard Video): cú cắt thật, lời nghe được, âm tiết/giây, khung ảnh từng cảnh.
Chạy: ~/.venvs/media/bin/python check_clip.py --clip <mp4> --plan <plan.json> --out <dir>
plan.json: {duration, plannedCuts:[], mids:[], expected:"…", lastWords:[]}
In ĐÚNG MỘT đối tượng JSON ra stdout; log/cảnh báo ra stderr. Lỗi: thoát khác 0 kèm {"error": "..."}.
Port từ kiem_clip.py (tập 01 Sơn Toàn Cầu, 04/12/2026)."""
import argparse, json, os, re, subprocess, sys, unicodedata, warnings

warnings.filterwarnings("ignore")


def log(*a):
    print(*a, file=sys.stderr)


def fail(msg):
    print(json.dumps({"error": str(msg)}, ensure_ascii=False))
    sys.exit(1)


def count_syllables(text):
    """Giống countSyllables ở packages/shared: cụm chữ/dấu hoặc cụm số."""
    return len(re.findall(r"[^\W\d_]+|\d+", text))


def norm(w):
    """Chữ thường, bỏ dấu và dấu câu để so lỏng (whisper hay nghe sai dấu)."""
    w = w.lower().replace("đ", "d")
    w = unicodedata.normalize("NFD", w)
    w = "".join(c for c in w if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", w)


def words_of(text):
    return re.findall(r"[^\W\d_]+|\d+", text)


def scene_cuts(clip):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-i", clip, "-vf", "select='gt(scene,0.2)',showinfo", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return [round(float(x), 2) for x in re.findall(r"pts_time:([0-9.]+)", err)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--clip", required=True)
    ap.add_argument("--plan", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    if not os.path.isfile(a.clip):
        fail(f"Không thấy clip: {a.clip}")
    plan = json.load(open(a.plan, encoding="utf-8"))
    a.out = os.path.abspath(a.out)
    os.makedirs(a.out, exist_ok=True)
    stem = os.path.splitext(os.path.basename(a.clip))[0]

    cuts = scene_cuts(a.clip)
    log("cắt thật:", cuts)

    import whisper
    r = whisper.load_model("turbo").transcribe(a.clip, language="vi", word_timestamps=True, fp16=False, verbose=None)
    ws = [w for s in r["segments"] for w in s.get("words", [])]
    words = [{"text": w["word"].strip(), "start": round(w["start"], 3), "end": round(w["end"], 3)} for w in ws]
    heard = "".join(w["word"] for w in ws).strip()
    syl = count_syllables(heard)
    span = (ws[-1]["end"] - ws[0]["start"]) if ws else 0.0
    rate = round(syl / max(span, 0.1), 2)
    starts_at = round(ws[0]["start"], 2) if ws else 0.0
    gaps = [round(b["start"] - x["end"], 2) for x, b in zip(ws, ws[1:]) if b["start"] - x["end"] > 0.4]

    frames = []
    for i, t in enumerate(plan.get("mids", []), 1):
        f = os.path.join(a.out, f"{stem}-{i}.jpg")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", a.clip, "-frames:v", "1", "-vf", "scale=240:-1", f], capture_output=True)
        if os.path.isfile(f):
            frames.append(f)
    first = os.path.join(a.out, f"{stem}-first.jpg")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "0.05", "-i", a.clip, "-frames:v", "1", "-vf", "scale=240:-1", first], capture_output=True)
    first_frame = first if os.path.isfile(first) else None

    issues = []
    # 1) thiếu chữ cuối lời (Flow hết giờ)
    exp_words = words_of(plan.get("expected", ""))
    last_words = [w for w in plan.get("lastWords", []) if norm(w)] or exp_words[-3:]
    heard_norm = [norm(w) for w in words_of(heard)]
    miss = [w for w in last_words if norm(w) not in heard_norm[-max(len(last_words) + 4, 6):]]
    if len(miss) >= 2 and exp_words:
        # chữ cuối cùng của lời mong muốn mà còn nghe được ở gần cuối clip
        en = [norm(w) for w in exp_words]
        tail = set(heard_norm[-8:])
        last_heard = None
        for k in range(len(exp_words) - 1, -1, -1):
            if en[k] in tail and not (exp_words[k] in miss):
                last_heard = exp_words[k]
                break
        missing_txt = " ".join(re.sub(r"[^\w]", "", w) for w in miss)
        txt = f"Thiếu cuối lời: không nghe thấy \"{missing_txt}\"."
        issue = {"kind": "missing_words", "text": txt}
        if last_heard:
            issue["fix"] = {"endAfter": re.sub(r"[^\w]", "", last_heard.lower())}
            issue["text"] += f" Gợi ý dừng sau \"{issue['fix']['endAfter']}\"."
        issues.append(issue)
    # 2) khoảng lặng dài
    for x, b in zip(ws, ws[1:]):
        g = b["start"] - x["end"]
        if g > 0.6:
            issues.append({"kind": "gap", "text": f"Lặng {g:.1f}s giữa \"{x['word'].strip()}\" và \"{b['word'].strip()}\".", "from": round(x["end"], 2), "to": round(b["start"], 2)})
    # 3) cú cắt lệch (thông tin)
    for p in plan.get("plannedCuts", []):
        if not any(abs(c - p) <= 0.5 for c in cuts):
            issues.append({"kind": "cut_drift", "text": f"Không thấy cú cắt thật gần mốc {p:.1f}s (±0,5s).", "from": p, "to": p})

    print(json.dumps({"cuts": cuts, "heard": heard, "syllables": syl, "rate": rate, "startsAt": starts_at, "gaps": gaps,
                      "frames": frames, "firstFrame": first_frame, "words": words, "issues": issues}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as e:  # noqa: BLE001
        fail(e)
