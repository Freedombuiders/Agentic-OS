#!/usr/bin/env python3
"""Lời thoại → giọng LucyLab của bạn: voice.wav + voice.srt (+ kiem.txt khi --kiem).

Dùng:
  lucylab-tts.py loi-thoai.txt --ra <thư mục> [--speed 1.12] [--voice <id>] [--kiem]
  lucylab-tts.py --export-id <id> --ra <thư mục> [--kiem]      # tải lại một export đã tạo, không tốn lượt mới

Lời thoại: mỗi câu một đoạn, các đoạn cách nhau một dòng trống — mỗi đoạn thành một khối SRT.
Khoá: biến môi trường LUCYLAB_API_KEY / LUCYLAB_VOICE_ID, không có thì đọc tệp .env cạnh thư mục skill
(<skill>/.env), rồi .env ở thư mục đang đứng. Không in khoá.
"""
import argparse, json, os, re, shutil, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

API = "https://api.lucylab.io/json-rpc"
ENVS = [Path(__file__).resolve().parents[1] / ".env", Path.cwd() / ".env"]
WHISPER_MODEL = Path.home() / ".cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin"


def env(k):
    if os.environ.get(k):
        return os.environ[k]
    for ENV in ENVS:
        if ENV.exists():
            for line in ENV.read_text().splitlines():
                if line.startswith(k + "="):
                    return line.split("=", 1)[1].strip().strip("'\"")
    return None


def rpc(key, method, inp):
    body = json.dumps({"method": method, "input": inp}, ensure_ascii=False).encode()
    req = urllib.request.Request(API, data=body, headers={
        "Authorization": "Bearer " + key, "Content-Type": "application/json", "User-Agent": "reel-nhan-vat"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:  # lỗi vẫn trả JSON {"error": …}
        return json.loads(e.read() or b"{}")


def submit(key, text, voice, speed):
    """Tạo export; nếu tài khoản đang có export khác chạy dở thì chờ nó xong rồi thử lại."""
    for _ in range(60):
        r = rpc(key, "ttsLongText", {"text": text, "userVoiceId": voice, "speed": speed})
        if "result" in r:
            return r["result"]
        err = r.get("error", {})
        if "in progress" in err.get("message", ""):
            print("… đang có export khác chạy:", err.get("data", {}).get("existingExportId"), "— chờ 20 giây", flush=True)
            time.sleep(20)
            continue
        sys.exit(f"LucyLab lỗi: {err.get('message') or r}")
    sys.exit("Chờ quá lâu export trước.")


def wait(key, export_id, timeout):
    end = time.time() + timeout
    while time.time() < end:
        r = rpc(key, "getExportStatus", {"projectExportId": export_id}).get("result", {})
        state = r.get("state")
        if state == "completed" and r.get("url"):
            return r
        if state in ("failed", "error", "cancelled"):
            sys.exit(f"Export {export_id} {state}: {r}")
        time.sleep(10)
    sys.exit(f"Export {export_id} chưa xong sau {timeout} giây — chạy lại với --export-id {export_id}")


def fetch(url, dest):
    req = urllib.request.Request(url, headers={"User-Agent": "reel-nhan-vat"})
    with urllib.request.urlopen(req, timeout=300) as r, open(dest, "wb") as f:
        shutil.copyfileobj(r, f)


def srt_blocks(path):
    sec = lambda x: (lambda h, m, s: int(h) * 3600 + int(m) * 60 + float(s.replace(",", ".")))(*x.split(":"))
    out = []
    for b in re.split(r"\n\s*\n", Path(path).read_text(encoding="utf-8").strip()):
        L = b.splitlines()
        if len(L) >= 3 and "-->" in L[1]:
            a, c = [x.strip() for x in L[1].split("-->")]
            out.append((int(L[0]), sec(a), sec(c), " ".join(L[2:])))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("loi", nargs="?", help="tệp lời thoại .txt")
    ap.add_argument("--ra", required=True, help="thư mục lưu voice.wav, voice.srt")
    ap.add_argument("--speed", type=float, default=1.12)
    ap.add_argument("--voice", help="userVoiceId (mặc định LUCYLAB_VOICE_ID)")
    ap.add_argument("--export-id", help="tải lại export đã có")
    ap.add_argument("--kiem", action="store_true", help="whisper nghe lại → kiem.txt")
    ap.add_argument("--timeout", type=int, default=1200)
    a = ap.parse_args()

    key = env("LUCYLAB_API_KEY") or sys.exit("Thiếu LUCYLAB_API_KEY — chép .env.mau thành .env trong thư mục skill rồi điền khoá LucyLab của bạn.")
    out = Path(a.ra); out.mkdir(parents=True, exist_ok=True)

    export_id = a.export_id
    if not export_id:
        if not a.loi:
            sys.exit("Cần tệp lời thoại hoặc --export-id.")
        text = re.sub(r"\n\s*\n+", "\n\n", Path(a.loi).read_text(encoding="utf-8").strip())
        digits = sorted(set(re.findall(r"\S*\d\S*", text)))
        if digits:
            print("⚠ còn chữ số (máy có thể đọc sai, vd 5.5 → 'năm phẩy năm'):", ", ".join(digits[:12]))
        voice = a.voice or env("LUCYLAB_VOICE_ID") or sys.exit("Thiếu LUCYLAB_VOICE_ID.")
        r = submit(key, text, voice, a.speed)
        export_id = r["projectExportId"]
        print(f"export {export_id} · {r.get('characterCount')} ký tự · {r.get('blockCount')} đoạn · speed {a.speed}", flush=True)

    r = wait(key, export_id, a.timeout)
    wav, srt = out / "voice.wav", out / "voice.srt"
    fetch(r["url"], wav)
    if r.get("srtUrl"):
        fetch(r["srtUrl"], srt)
    (out / "export.json").write_text(json.dumps({"projectExportId": export_id, "speed": None if a.export_id else a.speed}))
    print("lưu", wav, "và", srt)

    if shutil.which("ffprobe"):
        d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)],
                           capture_output=True, text=True).stdout.strip()
        print(f"thời lượng {float(d):.2f} giây")
    if srt.exists():
        for i, s, e, t in srt_blocks(srt):
            print(f"{i:>3}  {s:7.3f} → {e:7.3f}  {t[:70]}")

    if a.kiem:
        if not (shutil.which("whisper-cli") and WHISPER_MODEL.exists()):
            sys.exit("Thiếu whisper-cli hoặc model — bỏ qua bước kiểm.")
        w16 = out / "voice-16k.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ar", "16000", "-ac", "1", str(w16)], check=True)
        res = subprocess.run(["whisper-cli", "-m", str(WHISPER_MODEL), "-l", "vi", "-nt", "-f", str(w16)],
                             capture_output=True, text=True)
        (out / "kiem.txt").write_text(res.stdout.strip() + "\n", encoding="utf-8")
        w16.unlink(missing_ok=True)
        print("whisper nghe lại →", out / "kiem.txt")


if __name__ == "__main__":
    main()
