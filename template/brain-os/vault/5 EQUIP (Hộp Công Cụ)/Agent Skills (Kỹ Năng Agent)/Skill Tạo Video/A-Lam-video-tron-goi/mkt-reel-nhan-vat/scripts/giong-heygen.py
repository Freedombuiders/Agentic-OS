#!/usr/bin/env python3
"""Giọng HeyGen (thay LucyLab ở bước 5): voice.wav + voice.srt (+ kiem.txt khi --kiem), cùng dạng với lucylab-tts.py.

HeyGen gọi qua MCP (công cụ create_speech_without_player), không qua script — nên làm 2 bước:
  1. python3 -I giong-heygen.py chu loi-thoai.txt
       → in đúng chữ cần gửi HeyGen: các đoạn nối bằng dấu cách, từ VIẾT HOA đổi thành chữ thường
         (HeyGen đọc chữ hoa sai, vd "HỆ THỐNG" → "hạ thê húng"; trên hình vẫn viết hoa).
     AI gọi create_speech_without_player MỘT lần (text = chữ in ra, voiceId của KOL, language "vi"), lấy audio_url.
  2. python3 -I giong-heygen.py ghep loi-thoai.txt --wav <audio_url hoặc tệp .wav> --ra <thư mục> [--kiem]
       → voice.wav · voice.srt (mỗi đoạn một khối) · kiem.txt (whisper nghe lại).

Mốc từng từ HeyGen trả về có khi sai (dồn hết về một điểm ở cuối) → ranh giới đoạn lấy theo khoảng lặng
trong giọng: N đoạn → N−1 khoảng lặng dài nhất. Số khoảng lặng không đủ → chia theo số ký tự.
Lời thoại: mỗi câu một đoạn, các đoạn cách nhau một dòng trống (như lucylab-tts.py).
"""
import argparse
import json
import tempfile
import re
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

WHISPER_MODEL = Path.home() / ".cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin"


def doan(p):
    return [re.sub(r"\s+", " ", d).strip() for d in re.split(r"\n\s*\n", Path(p).read_text(encoding="utf-8")) if d.strip()]


def cho_may(t):
    # từ viết hoa toàn bộ → chữ thường (HeyGen đọc sai); giữ viết tắt ASCII ≤ 3 chữ (AI, OS, CEO) để máy đọc từng chữ cái
    def doi(m):
        w = m.group(0)
        if len(w) >= 2 and w.isupper() and not (w.isascii() and len(w) <= 3):
            return w.lower()
        return w
    return re.sub(r"\w+", doi, t)


def thoi_luong(wav):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)],
                                capture_output=True, text=True, check=True).stdout.strip())


def khoang_lang(wav):
    r = subprocess.run(["ffmpeg", "-v", "info", "-i", str(wav), "-af", "silencedetect=noise=-38dB:d=0.12", "-f", "null", "-"],
                       capture_output=True, text=True)
    bd = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    kt = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    return list(zip(bd, kt))


def nghe(wav):
    """Nghe lại giọng → (toàn văn, [(từ, giây kết thúc)]). Ưu tiên mlx_whisper (Mac chip M): whisper-cli với giọng
    HeyGen có khi lặp mãi một câu hoặc bịa "Hãy subscribe…" sau vài giây. Không có công cụ nào → ("", [])."""
    w16 = wav.with_name("voice-16k-nghe.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ar", "16000", "-ac", "1", str(w16)], check=True)
    try:
        if shutil.which("mlx_whisper"):
            with tempfile.TemporaryDirectory() as d:
                subprocess.run(["mlx_whisper", str(w16), "--model", "mlx-community/whisper-large-v3-turbo", "--language", "vi",
                                "--word-timestamps", "True", "--condition-on-previous-text", "False", "-f", "json", "-o", d],
                               capture_output=True, text=True, check=True)
                j = json.loads((Path(d) / (w16.stem + ".json")).read_text())
            tu = [(w["word"].strip(), float(w["end"])) for s in j["segments"] for w in s.get("words", [])]
            return j["text"].strip(), tu
        if shutil.which("whisper-cli") and WHISPER_MODEL.exists():
            goc = ["whisper-cli", "-m", str(WHISPER_MODEL), "-l", "vi", "-mc", "0", "-f", str(w16)]
            van = subprocess.run(goc + ["-nt"], capture_output=True, text=True).stdout.strip()
            res = subprocess.run(goc + ["-ml", "1", "-sow"], capture_output=True, text=True)
            tu = [(m.group(5).strip(), int(m.group(3)) * 60 + float(m.group(4)))
                  for m in re.finditer(r"\[\d+:(\d+):([\d.]+) --> \d+:(\d+):([\d.]+)\]\s*(.+)", res.stdout)]
            return van, tu
        return "", []
    finally:
        w16.unlink(missing_ok=True)


def doc_moc(p, ds):
    """word_timestamps HeyGen (cả JSON trả về, hoặc chỉ mảng) → [(bắt đầu, hết)] mỗi từ của chữ đã gửi.
    Mốc hỏng (số từ lệch, hoặc ≥ 3 từ dài 0 giây — HeyGen có khi dồn cả đoạn cuối về một điểm) → None, dùng whisper."""
    j = json.loads(Path(p).expanduser().read_text())
    ws = j.get("word_timestamps", j) if isinstance(j, dict) else j
    ws = [w for w in ws if (w["word"] if isinstance(w, dict) else w[0]) not in ("<start>", "<end>")]
    ws = [(w["start"], w["end"]) if isinstance(w, dict) else (w[1], w[2]) for w in ws]
    can = sum(len(d.split()) for d in ds)
    rong = sum(1 for s, e in ws if e - s < 0.01)
    keo = sum(1 for s, e in ws if e - s > 0.9)          # một âm tiết > 0,9 s = mốc trôi (gặp 31/10: "hai" 1,3 s, "Ngày" 1,7 s)
    if len(ws) != can or rong >= 3 or keo >= 1:
        print(f"mốc HeyGen không dùng được ({len(ws)} từ / cần {can}, {rong} từ dài 0 giây, {keo} từ kéo dài) → dùng whisper")
        return None
    return ws


SO = "không một hai ba bốn năm sáu bảy tám chín".split()


def doc_so(n):
    """Số nguyên 0–999 999 → chữ (đủ để đếm độ dài lời; không cần đúng từng luật đọc)."""
    if n < 10:
        return SO[n]
    if n < 100:
        c, d = divmod(n, 10)
        return ("mười" if c == 1 else SO[c] + " mươi") + ("" if d == 0 else " " + ("tư" if d == 4 and c > 1 else "lăm" if d == 5 else SO[d]))
    if n < 1000:
        t, r = divmod(n, 100)
        return SO[t] + " trăm" + ("" if r == 0 else (" lẻ " + SO[r] if r < 10 else " " + doc_so(r)))
    k, r = divmod(n, 1000)
    return doc_so(k) + " nghìn" + ("" if r == 0 else " không trăm " + doc_so(r) if r < 100 else " " + doc_so(r))


def doc_chu(t):
    """Chữ whisper ghi bằng số (86%, 2.400, 2024) → chữ đọc, để đếm ký tự khớp với lời viết theo âm."""
    t = t.replace("%", " phần trăm")
    return re.sub(r"\d[\d.]*", lambda m: doc_so(int(m.group(0).replace(".", ""))) if m.group(0).replace(".", "").isdigit() and len(m.group(0).replace(".", "")) <= 6 else m.group(0), t)


def tg(s):
    h, s = divmod(s, 3600)
    m, s = divmod(s, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}".replace(".", ",")


def ghep(a):
    ds = doan(a.loi)
    out = Path(a.ra).expanduser()
    out.mkdir(parents=True, exist_ok=True)
    wav = out / "voice.wav"
    goc = out / "heygen-goc.audio"
    if re.match(r"https?://", a.wav):
        with urllib.request.urlopen(a.wav, timeout=120) as r:
            goc.write_bytes(r.read())
    else:
        shutil.copyfile(Path(a.wav).expanduser(), goc)
    # HeyGen trả tệp đuôi .wav nhưng ruột là MP3 — Rhubarb chỉ đọc WAVE thật → đổi sang PCM 48 kHz mono
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(goc), "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(wav)], check=True)
    goc.unlink()
    dai = thoi_luong(wav)
    lang = [(s, e) for s, e in khoang_lang(wav) if s > 0.05 and e < dai - 0.05]   # bỏ lặng đầu, cuối
    # Ranh giới đoạn: whisper nghe từng từ → thời điểm số chữ đã nói bằng số chữ hết đoạn k → bắt vào khoảng lặng
    # gần nhất. (Giọng có khi ngừng ở dấu phẩy lâu hơn ở dấu chấm — chọn theo độ dài khoảng lặng thì cắt nhầm giữa câu.)
    chu = lambda t: len(re.sub(r"\W", "", t))
    van, tu = nghe(wav)
    moc = doc_moc(a.moc, ds) if a.moc else None
    if moc:
        # mốc từng từ HeyGen khớp 1:1 với chữ đã gửi → đoạn k hết ở từ thứ (tổng số từ đoạn 1..k); bắt vào khoảng lặng
        # nằm giữa từ cuối đoạn k và từ đầu đoạn k+1 (mốc HeyGen thường trễ hơn tiếng thật 0,1–0,3 giây)
        cat, chay = [], 0
        for d in ds[:-1]:
            chay += len(d.split())
            het, vao = moc[chay - 1][1], moc[chay][0]
            trong = [x for x in lang if x[1] > het - 0.5 and x[0] < vao + 0.3]
            cat.append(max(trong, key=lambda x: x[1] - x[0]) if trong else ((het + vao) / 2,) * 2)
        cach = "mốc từng từ HeyGen + khoảng lặng"
    elif tu:
        tu = [(doc_chu(w), e) for w, e in tu]
        tong_loi, tong_nghe = sum(chu(d) for d in ds), sum(chu(w) for w, _ in tu)
        cat, chay = [], 0
        for d in ds[:-1]:
            chay += chu(d)
            muc, dem, het = chay * tong_nghe / tong_loi, 0, tu[-1][1]
            for w, e in tu:
                dem += chu(w)
                if dem >= muc - 0.5:
                    het = e
                    break
            xa = lambda x: 0 if x[0] <= het <= x[1] else min(abs(x[0] - het), abs(x[1] - het))   # tới mép gần nhất của khoảng lặng
            gan = min((x for x in lang if not cat or x[0] > cat[-1][1]), key=xa, default=None)
            cat.append(gan if gan and xa(gan) < 0.8 else (het, het))
        cach = "whisper nghe từng từ + khoảng lặng gần nhất"
    else:
        tong, chay, cat = sum(len(d) for d in ds), 0, []
        for d in ds[:-1]:
            chay += len(d)
            t = dai * chay / tong
            cat.append((t, t))
        cach = "số ký tự (không có whisper) — kiểm lại bằng tai"
    dau = [0.0] + [e for _, e in cat]
    cuoi = [s for s, _ in cat] + [dai]
    srt = "\n".join(f"{i + 1}\n{tg(dau[i])} --> {tg(cuoi[i])}\n{d}\n" for i, d in enumerate(ds))
    (out / "voice.srt").write_text(srt, encoding="utf-8")
    print(f"lưu {wav} và voice.srt · {dai:.2f} giây · {len(ds)} đoạn · tách theo {cach}")
    for i, d in enumerate(ds):
        print(f"{i + 1:>3}  {dau[i]:7.3f} → {cuoi[i]:7.3f}  {d[:70]}")
    if a.kiem:
        if not van:
            sys.exit("Thiếu mlx_whisper / whisper-cli — bỏ qua bước kiểm.")
        (out / "kiem.txt").write_text(van + "\n", encoding="utf-8")
        print("whisper nghe lại →", out / "kiem.txt")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="lenh", required=True)
    c = sub.add_parser("chu", help="in chữ gửi HeyGen")
    c.add_argument("loi")
    g = sub.add_parser("ghep", help="giọng HeyGen → voice.wav + voice.srt")
    g.add_argument("loi")
    g.add_argument("--wav", required=True, help="audio_url HeyGen trả về, hoặc tệp .wav đã tải")
    g.add_argument("--ra", required=True)
    g.add_argument("--kiem", action="store_true")
    g.add_argument("--moc", help="tệp JSON word_timestamps HeyGen trả về (nên có — chính xác hơn whisper khi tên riêng viết theo âm)")
    a = ap.parse_args()
    if a.lenh == "chu":
        print(" ".join(cho_may(d) for d in doan(a.loi)))
    else:
        ghep(a)
