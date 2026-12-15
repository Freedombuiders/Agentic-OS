#!/usr/bin/env python3
"""Bước 1 — chuẩn bị video: lấy video, tách lời nói, tìm chỗ chuyển cảnh, làm tờ ảnh xem nhanh.

Dùng:
  python3 -I chuan-bi.py <đường dẫn video | URL> --ra <thư mục nháp> [--lang auto|en|vi] [--nguong 0.25] [--goi-y "từ khoá, …"]

Ra (trong --ra):
  video/goc.<đuôi>        bản chép video (không đụng tệp gốc)
  loi/loi.srt, loi.txt    lời nói (whisper) — nguyên văn máy nghe
  loi/loi-dong.md         lời nói dạng "- `mm:ss` câu" để dán vào note
  canh.txt                mốc chuyển cảnh (giây)
  luoi/g_XX.jpg           tờ ảnh xem nhanh: mỗi ô cách nhau 2 giây, 12 ô một tờ
"""
import argparse, json, os, re, shutil, subprocess, sys

MODEL = os.path.expanduser("~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin")


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("vao")
    ap.add_argument("--ra", required=True)
    ap.add_argument("--lang", default="auto")
    ap.add_argument("--nguong", type=float, default=0.25, help="độ nhạy chuyển cảnh")
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--goi-y", default="", help="từ khoá gợi ý cho whisper (tên tác giả, thuật ngữ) — bớt nghe sai, bớt bịa câu")
    a = ap.parse_args()

    for tool in ("ffmpeg", "ffprobe", "whisper-cli"):
        if not shutil.which(tool):
            sys.exit(f"Thiếu {tool} — cài bằng Homebrew trước.")
    if not os.path.exists(a.model):
        sys.exit(f"Thiếu model whisper: {a.model}")

    ra = os.path.abspath(a.ra)
    for d in ("video", "loi", "luoi"):
        os.makedirs(os.path.join(ra, d), exist_ok=True)

    # 1. Lấy video (URL → yt-dlp; tệp → chép)
    if re.match(r"https?://", a.vao):
        if not shutil.which("yt-dlp"):
            sys.exit("Thiếu yt-dlp — nhờ Hoàng tải video về máy rồi đưa đường dẫn.")
        r = run(["yt-dlp", "-f", "mp4/best", "-o", os.path.join(ra, "video", "goc.%(ext)s"), a.vao])
        if r.returncode:
            sys.exit("yt-dlp không tải được (thường do Facebook/Instagram cần đăng nhập) — nhờ Hoàng tải về máy.\n" + r.stderr[-800:])
        video = next(os.path.join(ra, "video", f) for f in os.listdir(os.path.join(ra, "video")) if f.startswith("goc."))
    else:
        src = os.path.expanduser(a.vao)
        if not os.path.exists(src):
            sys.exit(f"Không thấy tệp: {src}")
        video = os.path.join(ra, "video", "goc" + os.path.splitext(src)[1].lower())
        shutil.copy2(src, video)

    info = json.loads(run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height",
                           "-of", "json", video]).stdout)
    dur = float(info["format"]["duration"])
    vs = next((s for s in info["streams"] if s["codec_type"] == "video"), {})
    has_audio = any(s["codec_type"] == "audio" for s in info["streams"])

    # 2. Lời nói
    if has_audio:
        wav = os.path.join(ra, "loi", "audio.wav")
        run(["ffmpeg", "-v", "error", "-y", "-i", video, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav])
        # beam 5 + gợi ý: tiếng Việt ồn trong lớp, beam mặc định bịa "Hãy subscribe cho kênh…" ở đoạn cuối
        r = run(["whisper-cli", "-m", a.model, "-l", a.lang, "-bs", "5", "-f", wav, "-osrt", "-otxt",
                 "-of", os.path.join(ra, "loi", "loi")] + (["--prompt", a.goi_y] if a.goi_y else []))
        if r.returncode:
            sys.exit("whisper lỗi:\n" + r.stderr[-800:])
        srt = open(os.path.join(ra, "loi", "loi.srt"), encoding="utf-8").read()
        lines = []
        for block in srt.strip().split("\n\n"):
            parts = block.strip().split("\n")
            if len(parts) >= 3:
                m = re.match(r"(\d+):(\d+):(\d+)", parts[1])
                t = int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3])
                lines.append(f"- `{t // 60:02d}:{t % 60:02d}` {' '.join(parts[2:]).strip()}")
        open(os.path.join(ra, "loi", "loi-dong.md"), "w", encoding="utf-8").write("\n".join(lines) + "\n")

    # 3. Mốc chuyển cảnh
    r = run(["ffmpeg", "-hide_banner", "-i", video, "-vf", f"select='gt(scene,{a.nguong})',showinfo",
             "-vsync", "vfr", "-f", "null", "-"])
    canh = [round(float(x), 2) for x in re.findall(r"pts_time:([0-9.]+)", r.stderr)]
    open(os.path.join(ra, "canh.txt"), "w").write("\n".join(map(str, canh)) + "\n")

    # 4. Tờ ảnh xem nhanh — ô thứ i (đếm từ 0) trên tờ k (đếm từ 1) ≈ giây (k-1)*24 + i*2
    run(["ffmpeg", "-v", "error", "-y", "-i", video, "-vf", "fps=1/2,scale=240:-1,tile=6x2", "-q:v", "3",
         os.path.join(ra, "luoi", "g_%02d.jpg")])
    sheets = sorted(f for f in os.listdir(os.path.join(ra, "luoi")) if f.endswith(".jpg"))

    print(json.dumps({
        "video": video, "giay": round(dur, 1), "kich_thuoc": f"{vs.get('width')}x{vs.get('height')}",
        "co_tieng": has_audio, "so_canh": len(canh), "canh": canh,
        "loi": os.path.join(ra, "loi", "loi-dong.md") if has_audio else None,
        "to_anh": [os.path.join(ra, "luoi", s) for s in sheets],
        "cach_doc_to_anh": "ô thứ i (từ 0, trái→phải, trên→dưới) của tờ g_k ≈ giây (k-1)*24 + i*2",
    }, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
