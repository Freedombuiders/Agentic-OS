"""Dựng phim Storyboard Video từ các clip Flow: cắt sát lời (whisper), che đầu clip, phóng bỏ ô chữ lạ, chữ luật vàng,
logo, nối, loudnorm. Chạy: ~/.venvs/media/bin/python render.py --spec <spec.json>
spec: {clips:[{file, endAfter|null, cover|null{from,to,takeFrom,zoom}, crops:[{from,to,keep}], overlays:[{at,text}]}],
       logo: path|null, brand: "son-toan-cau"|"", out, workDir, loudness:-14, size:"720x1280"}
In JSON {out, duration, words:[{text,start,end}]} ra stdout (log ra stderr). Port từ dung_phim_v4.py (04/12/2026)."""
import argparse, json, os, re, subprocess, sys, warnings

warnings.filterwarnings("ignore")
FONT = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"


def log(*a):
    print(*a, file=sys.stderr)


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(r.stderr[-2000:])
    return r


def duration(path):
    return float(run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]).stdout.strip())


def title_png(text, path, W):
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.truetype(FONT, 50)
    img = Image.new("RGBA", (W, 260), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    y = 10
    for line in text.split("\n"):
        f = font
        while d.textlength(line, font=f) > W - 60 and f.size > 30:
            f = ImageFont.truetype(FONT, f.size - 2)
        tw = d.textlength(line, font=f)
        d.text(((W - tw) / 2, y), line, font=f, fill="#FFE14D", stroke_width=6, stroke_fill="black")
        y += f.size + 14
    img.save(path)


def logo_png(path, brand):
    """Huy hiệu tròn tạm: tách slug brand thành các từ viết hoa, dòng đầu to màu vàng, phần còn lại trắng."""
    from PIL import Image, ImageDraw, ImageFont
    s = 132
    words = [w.upper() for w in re.split(r"[-_\s]+", brand or "") if w] or ["LOGO"]
    lines = [words[0], " ".join(words[1:])] if len(words) > 1 else [words[0]]
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse((2, 2, s - 2, s - 2), fill="#0B2E6B", outline="white", width=5)
    sizes = []
    for txt, base in zip(lines, (30, 21)):
        size = base
        while size > 10 and ImageFont.truetype(FONT, size).getlength(txt) > s - 30:
            size -= 1
        sizes.append(size)
    total = sum(sizes) + 10 * (len(lines) - 1)
    y = (s - total) / 2
    for i, (txt, size) in enumerate(zip(lines, sizes)):
        f = ImageFont.truetype(FONT, size)
        d.text(((s - d.textlength(txt, font=f)) / 2, y), txt, font=f, fill="#FFE14D" if i == 0 else "white")
        y += size + 10
    img.save(path)


def cuts_of(path):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-vf", "select='gt(scene,0.2)',showinfo", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return [float(x) for x in re.findall(r"pts_time:([0-9.]+)", err)]


def snap(t, cs):
    near = [c for c in cs if abs(c - t) < 0.6]
    return min(near, key=lambda c: abs(c - t)) if near and t > 0 else t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spec", required=True)
    spec = json.load(open(ap.parse_args().spec, encoding="utf-8"))
    W, H = (int(x) for x in spec.get("size", "720x1280").split("x"))
    work = spec["workDir"]
    os.makedirs(work, exist_ok=True)
    os.makedirs(os.path.dirname(os.path.abspath(spec["out"])), exist_ok=True)
    loud = spec.get("loudness", -14)

    import whisper
    model = whisper.load_model("turbo")
    logo = spec.get("logo")
    if not logo or not os.path.isfile(logo):
        logo = os.path.join(work, "logo.png")
        logo_png(logo, spec.get("brand", ""))
    parts, words, offset = [], [], 0.0
    for k, c in enumerate(spec["clips"], 1):
        src = c["file"]
        dur, cs = duration(src), cuts_of(src)
        ws = [w for s in model.transcribe(src, language="vi", word_timestamps=True, fp16=False, verbose=None)["segments"] for w in s.get("words", [])]
        cap = None
        end_after = (c.get("endAfter") or "").strip().lower()
        if end_after and ws:
            hit = [w for w in ws if w["word"].strip(" .,!?").lower() == end_after]
            if hit:
                k_ = ws.index(hit[-1])
                cap = ws[k_ + 1]["start"] if k_ + 1 < len(ws) else None  # chữ kế tiếp nói liền: cắt đúng chỗ nó bắt đầu
                ws = ws[:k_ + 1]
            else:
                log(f"clip {k}: không thấy chữ endAfter \"{end_after}\", bỏ qua")
        t0 = max(0.0, ws[0]["start"] - 0.08) if ws else 0.0
        t1 = min(dur, (ws[-1]["end"] + 0.15) if ws else dur, cap if cap else dur)
        L = t1 - t0
        for w in ws:
            words.append({"text": w["word"].strip(), "start": round(offset + w["start"] - t0, 3), "end": round(offset + w["end"] - t0, 3)})
        inputs = ["-i", src]
        fc = f"[0:v]trim={t0:.3f}:{t1:.3f},setpts=PTS-STARTPTS,scale={W}:{H},fps=30,setsar=1[b0]"
        last = "b0"
        cv = c.get("cover")
        if cv:  # che đoạn đầu (Flow vẽ lại tờ storyboard) bằng khung lấy từ giây takeFrom, phóng zoom
            a, b, take, z = cv["from"], cv.get("to") or (cs[0] if cs else 0.8), cv["takeFrom"], cv.get("zoom", 1.2)
            fc += (f";[0:v]trim=start={take:.3f}:duration={b - a:.3f},setpts=PTS-STARTPTS+{a:.3f}/TB,crop=iw/{z}:ih/{z},"
                   f"scale={W}:{H},fps=30,setsar=1[cv];[{last}][cv]overlay=enable='between(t,{a:.3f},{b:.3f})':eof_action=pass[b1]")
            last = "b1"
        for j, cr in enumerate(c.get("crops") or []):  # ô chữ kiểu storyboard ở đáy khung: phóng phần trên, đẩy ô ra ngoài
            a, b, hk = cr["from"] - t0, cr["to"] - t0, cr["keep"]
            fc += (f";[0:v]trim={t0:.3f}:{t1:.3f},setpts=PTS-STARTPTS,crop=iw*{hk}:ih*{hk}:iw*{(1 - hk) / 2:.3f}:0,"
                   f"scale={W}:{H},fps=30,setsar=1[cr{j}];[{last}][cr{j}]overlay=enable='between(t,{a:.3f},{b:.3f})'[c{j}]")
            last = f"c{j}"
        n = 1
        ovs = c.get("overlays") or []
        times = [max(0.0, snap(o["at"], cs) - t0) for o in ovs] + [L]
        for j, o in enumerate(ovs):
            png = os.path.join(work, f"title-{k}-{j}.png")
            title_png(o["text"], png, W)
            inputs += ["-i", png]
            fc += f";[{last}][{n}:v]overlay=0:150:enable='between(t,{times[j]:.3f},{times[j + 1]:.3f})'[t{j}]"
            last, n = f"t{j}", n + 1
        inputs += ["-i", logo]
        fc += (f";[{last}][{n}:v]overlay=W-w-24:H-h-150[v]"
               f";[0:a]atrim={t0:.3f}:{t1:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.015,afade=t=out:st={max(L - 0.03, 0):.3f}:d=0.03[a]")
        out = os.path.join(work, f"part-{k}.mp4")
        run(["ffmpeg", "-y", *inputs, "-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-t", f"{L:.3f}", "-c:v", "libx264",
             "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", out])
        parts.append(out)
        offset += duration(out)
        log(f"clip {k}: {t0:.2f}-{t1:.2f}s, cắt thật {[round(x, 2) for x in cs]}, chữ đổi ở {[round(x, 2) for x in times[:-1]]}")
    lst = os.path.join(work, "list.txt")
    open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
    joined = os.path.join(work, "joined.mp4")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", joined])
    run(["ffmpeg", "-y", "-i", joined, "-c:v", "copy", "-af", f"loudnorm=I={loud}:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", spec["out"]])
    json.dump(words, open(os.path.join(work, "words.json"), "w"), ensure_ascii=False, indent=1)
    print(json.dumps({"out": spec["out"], "duration": round(duration(spec["out"]), 2), "words": words}, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        sys.exit(1)
