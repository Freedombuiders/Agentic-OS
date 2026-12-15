"""Cong cu dung video Thang + 3D.   python v.py <thu-muc-du-an> <lenh>
prompt  tao prompt-thang.html (nut copy prompt Flow cho cac canh Thang)
tts     doc giong anh Thang, moi canh nhieu take (bo qua take da co)
chon    may nghe tung take, tu chon take tot nhat -> pick.json (co the sua tay)
moc     lay moc tung tu, tinh do dai canh -> align0.json, timeline.json
anh     ghep anh thu 3D -> b3d/shots.png
xemclip xem 3 clip Flow trong src/: bang khung hinh, dai mat, moc tu, khoang lang
mieng   khop mieng clip Thang theo giong moi -> warp.json, align.json
dung    ghep video hoan chinh (canh chua co hinh thi de nen cho)
kiem    kiem tra tieng co hut khong, do to, nghe lai loi thoai, bang khung hinh
"""
import sys, os, json, re, glob, html, difflib, subprocess, unicodedata
from pathlib import Path

os.environ.setdefault("HF_HUB_OFFLINE", "1")
sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
if len(sys.argv) != 3 or sys.argv[1] in ("-h", "--help"):
    print(__doc__)
    sys.exit(0 if len(sys.argv) > 1 and sys.argv[1] in ("-h", "--help") else 2)
P, CMD = os.path.abspath(sys.argv[1]), sys.argv[2]
if CMD in {"chon", "moc", "mieng", "dung", "kiem"}:
    import numpy as np, soundfile as sf
os.chdir(P)
for q in ("tts", "src", "seg", "b3d"): os.makedirs(q, exist_ok=True)
J = json.load(open("video.json", encoding="utf-8"))
SC = {s["id"]: s for s in J["scenes"]}
SR, FPS, GAP = 48000, 24, .25
REF = J.get("giong") or os.environ.get("YUP_VOICE_REF")
TTSPY = os.environ.get("YUP_TTS_PYTHON", sys.executable)
TTSCR = str(Path(__file__).resolve().with_name("thang_tts.py"))
MAC_FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
CAP_FONT = "Arial"
thang = lambda k: SC[k]["kind"] == "thang"
show = lambda k: [c.strip() for c in SC[k]["text"].split("|")]   # cum chu hien tren man hinh
words = lambda k: " ".join(show(k)).split()
says = lambda k: SC[k].get("say") or [" ".join(show(k))] * 2      # moi phan tu = 1 take
norm = lambda w: re.sub(r"[^\w]", "", unicodedata.normalize("NFC", w).lower())
rd = lambda f: json.load(open(f, encoding="utf-8"))
def wr(f, o): json.dump(o, open(f, "w", encoding="utf-8"), ensure_ascii=False)
def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", *a], check=True)


def whisper():
    try:
        from faster_whisper import WhisperModel
    except ModuleNotFoundError as exc:
        if exc.name != "faster_whisper":
            raise
        raise SystemExit("Thiếu faster-whisper trong môi trường Python đang chạy.") from exc
    model = os.environ.get("YUP_WHISPER_MODEL", "medium")
    return WhisperModel(model, device="cpu", compute_type="int8", cpu_threads=6, local_files_only=True)


def mono(f):
    x, sr = sf.read(f)
    return (x.mean(1) if x.ndim > 1 else x), sr


def prompt():
    T = J.get("tpl") or ('Vertical 9:16 cinematic 3D animation of the referenced robot Bé Yup AI. Keep her design identical to the reference. '
         'Modern office, medium shot, centered. {a} She speaks Vietnamese, {v}, accurate lip sync, '
         'saying exactly: "{t}" No music, no subtitles, no on-screen text, no logos.')
    h = ('<!doctype html><html lang="vi"><meta charset="utf-8"><title>Prompt cảnh Thắng</title><style>body{font:17px/1.5 Segoe UI;max-width:760px;margin:24px auto;padding:0 16px;background:#f4f2ea}'
         '.c{background:#fff3ec;border:2px solid #e14d10;border-radius:12px;padding:14px;margin:12px 0}button{background:#e14d10;color:#fff;border:0;border-radius:8px;padding:10px 18px;font:700 16px Segoe UI;cursor:pointer}'
         'textarea{width:100%;height:150px;margin-top:10px;box-sizing:border-box}</style><h1>Prompt cảnh ' + html.escape(J.get("ten", "Bé Yup AI")) + '</h1><p>Flow: Video, 9:16, 720p, 8 giây, x1. Bấm + gắn nhân vật <b>' + html.escape(J.get("ten", "Bé Yup AI")) + '</b>. Tạo từng cảnh một.</p>')
    for k in SC:
        if thang(k):
            p = (SC[k].get("tpl") or T).format(a=SC[k]["action"], v=SC[k].get("voice", "cheerful young female voice"), t=SC[k].get("flow") or " ".join(show(k)))
            h += f'<div class="c"><b>Cảnh {int(k)}</b> <button onclick="let t=this.parentNode.querySelector(\'textarea\');t.select();document.execCommand(\'copy\');this.textContent=\'Đã copy\'">Copy prompt</button><textarea readonly>{html.escape(p)}</textarea></div>'
    open("prompt-thang.html", "w", encoding="utf-8").write(h + "</html>"); print("prompt-thang.html")


def tts():
    invalid = [key for key in SC if len(says(key)) > 8]
    if invalid:
        raise SystemExit("Tối đa 8 lượt đọc mỗi cảnh: " + ", ".join(invalid))
    it = [{"id": f"{k}_{'abcdefgh'[i]}", "text": t, "voice": SC[k].get("preset", J.get("preset", "Trúc Ly")), "out": f"{P}/tts/{k}_{'abcdefgh'[i]}.wav"} for k in SC for i, t in enumerate(says(k))]
    it = [x for x in it if not os.path.exists(x["out"])]
    if not it: return print("du take roi; muon doc lai thi them cau vao 'say'")
    if any(not item["voice"] for item in it) and not (REF and Path(REF).is_file()):
        raise SystemExit("Cảnh dùng giọng nhân bản cần tệp mẫu đã được đồng ý: đặt giong hoặc YUP_VOICE_REF.")
    wr("tts/job.json", {"ref": REF, "voice": J.get("preset"), "items": it}); subprocess.run([TTSPY, TTSCR, f"{P}/tts/job.json"], check=True)


def chon():
    m, pick = whisper(), rd("pick.json") if os.path.exists("pick.json") else {}
    for k in SC:
        best = None
        for f in sorted(glob.glob(f"tts/{k}_[a-h].wav")):
            g, i = m.transcribe(f, language="vi", beam_size=3, condition_on_previous_text=False, temperature=0)
            t = " ".join(x.text.strip() for x in g)
            r = difflib.SequenceMatcher(None, [norm(w) for w in words(k)], [norm(w) for w in t.split()], False).ratio()
            print(f"{f[4:-4]} {i.duration:.1f}s khop {r:.2f} {t}")
            if best is None or r > best[0] + .001: best = (r, f[-5])
        pick[k] = best[1]
    wr("pick.json", pick); print("CHON", pick)


def moc():
    m, PK, out, tl, t = whisper(), rd("pick.json"), {}, {}, 0.
    for k in SC:
        f = f"tts/{k}_{PK[k]}.wav"; x, sr = mono(f); n = int(.01 * sr)
        e = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, "same")); q = np.where(e > max(e.max() * .03, 1e-4))[0]
        a, b = max(0, q[0] / sr - .02), q[-1] / sr + .05
        ws = words(k); seg, _ = m.transcribe(f, language="vi", word_timestamps=True, beam_size=2, initial_prompt=" ".join(ws))
        W = [(norm(w.word), w.start) for s in seg for w in s.words]; st = [None] * len(ws)
        for A, B, L in difflib.SequenceMatcher(None, [norm(w) for w in ws], [w[0] for w in W], False).get_matching_blocks():
            for i in range(L): st[A + i] = W[B + i][1]
        hit = sum(s is not None for s in st)
        if st[0] is None or st[0] < a: st[0] = a
        kn = [i for i, s in enumerate(st) if s is not None]
        st = np.maximum.accumulate(np.interp(range(len(ws)), kn + [len(ws)], [float(st[i]) for i in kn] + [b]))
        out[k] = {"a": a, "b": b, "w": [[w, round(float(s) - a, 2)] for w, s in zip(ws, st)]}
        print(k, f"{b - a:.2f}s khop {hit}/{len(ws)}", " ".join(f"{w}@{s}" for w, s in out[k]["w"]))
    wr("align0.json", out); wr("align.json", out)
    wr("timeline.json", {k: round(v["b"] - v["a"] + GAP + .05, 3) for k, v in out.items()})  # do dai render 3D
    tt = sum(v["b"] - v["a"] + GAP for v in out.values()); th = sum(out[k]["b"] - out[k]["a"] + GAP for k in SC if thang(k))
    print(f"TONG {tt:.1f}s, Thang {th:.1f}s = {th / tt:.0%}")


def anh():
    from PIL import Image
    ks = [k for k in SC if glob.glob(f"b3d/shot_{k}_*.png")]; I = Image.new("RGB", (240 * len(ks), 427 * 4))
    for c, k in enumerate(ks):
        for i, f in enumerate(sorted(glob.glob(f"b3d/shot_{k}_*.png"))[:4]): I.paste(Image.open(f).convert("RGB").resize((240, 427)), (c * 240, i * 427))
    I.save("b3d/shots.png"); print("b3d/shots.png", ks)


def xemclip():
    m = whisper()
    for k in SC:
        if not (thang(k) and os.path.exists(f"src/{k}.mp4")): continue
        ff("-i", f"src/{k}.mp4", "-ac", "1", "-ar", "16000", f"src/{k}.wav")
        s, _ = m.transcribe(f"src/{k}.wav", language="vi", word_timestamps=True, beam_size=2, initial_prompt=" ".join(words(k)))
        print(k, "TU:", " ".join(f"{w.word.strip()}@{w.start:.2f}-{w.end:.2f}" for q in s for w in q.words))
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-i", f"src/{k}.wav", "-af", "silencedetect=-32dB:d=0.2", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
        print("   LANG:", " ".join(re.findall(r"silence_(?:start|end): [\d.]+", r)))
        ff("-i", f"src/{k}.mp4", "-vf", "fps=2,scale=135:-1,tile=16x1", "-frames:v", "1", f"src/{k}_bang.png")
        # dai mat 10 hinh/giay, so vang = so thu tu khung, thoi gian = so/10
        ff("-i", f"src/{k}.mp4", "-vf", rf"fps=10,scale=720:1280,crop=360:400:180:220,scale=120:-1,drawtext=fontfile='{MAC_FONT}':text='%{{eif\:n\:d}}':fontsize=20:fontcolor=yellow:x=3:y=3,tile=16x5", "-frames:v", "1", f"src/{k}_mat.png")
    print("Xem src/NN_bang.png, src/NN_mat.png roi dien 'win': [bat_dau_noi, ngung_noi] cho tung canh Thang trong video.json")


def mel(x, sr=16000, hop=160):
    n = 400; fr = np.lib.stride_tricks.sliding_window_view(np.pad(x, (200, 200)), n)[::hop] * np.hanning(n)
    S = np.abs(np.fft.rfft(fr, 512)) ** 2; f = np.fft.rfftfreq(512, 1 / sr); m = lambda h: 2595 * np.log10(1 + h / 700); e = np.linspace(m(80), m(7000), 28)
    F = np.array([np.clip(np.minimum((m(f) - e[i]) / (e[i + 1] - e[i]), (e[i + 2] - m(f)) / (e[i + 2] - e[i + 1])), 0, None) for i in range(26)])
    c = np.log(S @ F.T + 1e-5 * S.max()) @ np.cos(np.pi * np.outer(np.arange(13), np.arange(26) + .5) / 26).T
    c = (c - c.mean(0)) / (c.std(0) + 1e-6)
    return np.hstack([c, np.gradient(c, axis=0) * 2])


def mieng():
    available = subprocess.run(["ffmpeg", "-hide_banner", "-filters"], capture_output=True, text=True, check=True).stdout
    if not re.search(r"\brubberband\s+A->A", available):
        raise SystemExit("FFmpeg đang dùng thiếu bộ lọc rubberband; chưa thể chạy bước khớp miệng.")
    AL0, PK = rd("align0.json"), rd("pick.json"); AL = json.loads(json.dumps(AL0)); out = {}
    for k in SC:
        if not (thang(k) and os.path.exists(f"src/{k}.mp4") and "win" in SC[k]): continue
        s0, s1 = SC[k]["win"]; a, b = AL0[k]["a"], AL0[k]["b"]
        t = SC[k].get("tempo") or min(1., max(.88, (b - a) / (s1 - s0)))   # doc cham lai toi da 12%, phan con lai co gian hinh
        ff("-i", f"tts/{k}_{PK[k]}.wav", "-ac", "1", "-af", f"atrim={a}:{b},asetpts=PTS-STARTPTS,rubberband=tempo={t}:formant=preserved,aresample={SR}", f"tts/{k}_s.wav")
        d = sf.info(f"tts/{k}_s.wav").duration; AL[k] = {"a": 0, "b": d, "s": 1, "w": [[w, round(s / t, 2)] for w, s in AL0[k]["w"]]}
        ff("-i", f"tts/{k}_s.wav", "-ar", "16000", "-ac", "1", "tts/_16.wav"); ff("-i", f"src/{k}.mp4", "-ac", "1", "-ar", "16000", f"src/{k}.wav")
        x, _ = sf.read("tts/_16.wav"); y, _ = sf.read(f"src/{k}.wav"); y = y[int(s0 * 16000):int(s1 * 16000)]
        X, Y = mel(x), mel(y); D = np.sqrt(((X[:, None] - Y[None]) ** 2).sum(2)); n, m = D.shape
        D = D + 40 * np.clip(np.abs(np.arange(n)[:, None] / n - np.arange(m)[None] / m) - .12, 0, None)
        G = np.full((n, m), 1e9); B = np.zeros((n, m), int); G[0, 0] = D[0, 0]; ST = [(1, 1, 1.), (2, 1, 1.15), (1, 2, 1.15), (1, 0, 1.6), (0, 1, 1.6)]
        for i in range(n):
            for j in range(m):
                for q, (u, v, w) in enumerate(ST):
                    if i >= u and j >= v and G[i - u, j - v] + D[i, j] * w < G[i, j]: G[i, j] = G[i - u, j - v] + D[i, j] * w; B[i, j] = q
        i, j = n - 1, m - 1; pa = [(i, j)]
        while i or j: u, v, _ = ST[B[i, j]]; i -= u; j -= v; pa.append((i, j))
        pa = np.array(pa[::-1]); ui = np.unique(pa[:, 0]); sj = np.interp(np.arange(n), ui, [pa[pa[:, 0] == z, 1].mean() for z in ui])
        K = 25; w = np.hanning(K + 2)[1:-1]; w /= w.sum(); lin = np.linspace(sj[0], sj[-1], n)
        z = np.maximum.accumulate(lin + np.convolve(np.pad(sj - lin, K // 2, mode="edge"), w, "valid")) / 100 + s0
        out[k] = [round(float(v), 3) for v in z]
        print(k, f"giong {d:.2f}s (tempo {t:.2f}) clip {s1 - s0:.2f}s", " ".join(f"{q}:{z[min(n - 1, int(s * 100))]:.2f}" for q, s in AL[k]["w"]))
        print("   toc do hinh p5-p95", np.percentile(np.diff(z) * 100, [5, 95]).round(2), "(so voi moc TU cua xemclip, lech nen duoi ~0.15s)")
    wr("align.json", AL); wr("warp.json", out)


def sounds():
    rng = np.random.default_rng(3)
    def nz(n, lo, hi):
        F = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); F[(f < lo) | (f > hi)] = 0
        y = np.fft.irfft(F, n); return y / np.abs(y).max()
    ax = lambda s: np.arange(int(s * SR)) / SR; S = {}; s = np.sin; e = np.exp; pi = np.pi
    p = ax(.12); S["POP"] = s(2 * pi * (420 * p + 2400 * p ** 2)) * e(-p * 38) * .16
    p = ax(.4); S["WH"] = nz(len(p), 300, 5000) * s(pi * p / .4) ** 2 * .22
    p = ax(.9); S["BOOM"] = (s(2 * pi * (42 * p + 5 * (1 - e(-p * 18)))) * .5 + nz(len(p), 30, 700) * .25) * e(-p * 5) * .9
    p = ax(1.); S["DING"] = sum(s(2 * pi * f * p) * g for f, g in ((1318, .5), (1976, .3), (2637, .2))) * e(-p * 5) * .18
    p = ax(1.2); S["RISE"] = nz(len(p), 400, 6000) * (p / 1.2) ** 2 * .15
    p = ax(3.8); S["ENG"] = (np.sign(s(2 * pi * (70 * p + 14 * p ** 2))) * .03 + nz(len(p), 80, 900) * .08) * np.minimum(1, np.minimum(p * 4, (3.8 - p) * 3))
    p = ax(2.); S["WIND"] = nz(len(p), 150, 1200) * np.minimum(1, np.minimum(p * 3, (2 - p) * 12)) * .16
    p = ax(.1); S["CLANK"] = (s(2 * pi * 830 * p) + s(2 * pi * 1370 * p)) * e(-p * 45) * .1
    return S


COL = {"YEL": "&H4FD3FF&", "ORG": "&H2F7BFF&", "GRN": "&H6BE04A&", "CYA": "&HFFD24A&", "MAG": "&HB04AFF&", "RED": "&H5A5AFF&", "WHT": "&HFFFFFF&"}


def dung():
    unsupported_audio = sorted({effect[1] for scene in SC.values() for effect in scene.get("fx", [])} - set(sounds()))
    if unsupported_audio:
        raise SystemExit("Chưa có hiệu ứng âm thanh: " + ", ".join(unsupported_audio))
    AL, PK = rd("align.json"), rd("pick.json"); WARP = rd("warp.json") if os.path.exists("warp.json") else {}
    last = list(SC)[-1]
    ld = lambda k: SC[k].get("lead", .04)
    tl, t = {}, 0.
    for k in SC:
        tail = SC[k].get("tail", .75 if k == last else GAP - .04)
        d = round((AL[k]["b"] - AL[k]["a"] + ld(k) + tail) * FPS) / FPS; tl[k] = (t, d); t += d
    TOTAL, miss = t, []
    VE = ["-r", "24", "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-an"]
    for k, (_, d) in tl.items():
        o = f"seg/{k}.mp4"; nf3 = len(glob.glob(f"b3d/r{k}/*.png"))
        if k in WARP:
            W, H = 720, 1280
            raw = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", f"src/{k}.mp4", "-vf", f"fps=24,scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2,setsar=1", "-f", "rawvideo", "-pix_fmt", "yuv420p", "-"], capture_output=True, check=True).stdout
            fs = W * H * 3 // 2; nf = len(raw) // fs; w = WARP[k]
            p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{W}x{H}", "-r", "24", "-i", "-", "-vf", "scale=1080:1920:flags=lanczos,setsar=1,unsharp=5:5:.5", *VE, o], stdin=subprocess.PIPE)
            for f in range(round(d * FPS)):
                q = f / FPS - ld(k); z = w[0] + q if q < 0 else (w[-1] + q - len(w) / 100 if q * 100 >= len(w) else w[int(q * 100)])
                g = min(nf - 1, max(0, round(z * 24))); p.stdin.write(raw[g * fs:(g + 1) * fs])
            p.stdin.close(); assert p.wait() == 0
        elif thang(k) or nf3 < d * FPS - 8:
            miss.append(k)
            ff("-f", "lavfi", "-i", f"color=0x1d1c1a:s=1080x1920:r=24:d={d:.4f}", "-vf", f"drawtext=fontfile='{MAC_FONT}':text='CHỜ CẢNH {int(k)}':fontsize=80:fontcolor=0xe14d10:x=(w-tw)/2:y=700", *VE, o)
        elif SC[k].get("noglow"):
            ff("-framerate", "24", "-i", f"b3d/r{k}/%04d.png", "-vf", "scale=1080:1920:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop_duration=2,format=yuv420p", "-t", f"{d:.4f}", *VE, o)
        else:
            ff("-framerate", "24", "-i", f"b3d/r{k}/%04d.png", "-filter_complex",
               "[0:v]scale=1080:1920:flags=lanczos,setsar=1,unsharp=5:5:.5,format=gbrp,split[a][b];[b]scale=270:480,colorlevels=rimin=.3:gimin=.3:bimin=.3,gblur=sigma=11,scale=1080:1920[g];"
               "[a][g]blend=all_mode=screen:all_opacity=.5,vignette=PI/5,tpad=stop_mode=clone:stop_duration=2,format=yuv420p[v]", "-map", "[v]", "-t", f"{d:.4f}", *VE, o)
    open("seg/list.txt", "w").write("".join(f"file '{k}.mp4'\n" for k in tl))
    # tieng
    S = sounds(); voice = np.zeros(int((TOTAL + 1) * SR)); fx = np.zeros_like(voice)
    for k, (s, d) in tl.items():
        x, sr = mono(f"tts/{k}_{'s' if AL[k].get('s') else PK[k]}.wav"); x = x[int(AL[k]["a"] * sr):int(AL[k]["b"] * sr)]
        x = np.interp(np.arange(int(len(x) / sr * SR)) / SR, np.arange(len(x)) / sr, x); f = int(.008 * SR)
        x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f); x *= .09 / np.sqrt(np.mean(x[np.abs(x) > .01] ** 2))
        i = int((s + ld(k)) * SR); voice[i:i + len(x)] += x
    def put(at, g):
        i = max(0, int(at * SR)); n = min(len(g), len(fx) - i); fx[i:i + n] += g[:n]
    for k in list(tl)[1:]: put(tl[k][0] - .2, S["WH"])
    for k in SC:
        for at, nm, *g in SC[k].get("fx", []): put(tl[k][0] + at, S[nm] * (g[0] if g else 1))
    sf.write("mix.wav", np.clip(voice + fx * .5, -1, 1), SR)
    # chu
    B = "\\"; tm = lambda x: f"{int(x // 3600)}:{int(x // 60) % 60:02d}:{x % 60:05.2f}"; st = ",&H00FFFFFF,&H00FFFFFF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,7,3,5,"
    L = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1080", "PlayResY: 1920", "WrapStyle: 0", "", "[V4+ Styles]",
         "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
         f"Style: Cap,{CAP_FONT},92" + st + "70,70,0,1", f"Style: Big,{CAP_FONT},100" + st + "50,50,0,1", "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
    for k, (s, d) in tl.items():
        w = AL[k]["w"]; end = AL[k]["b"] - AL[k]["a"]; ch, i = [], 0
        assert [x[0] for x in w] == words(k), f"canh {k}: text da doi, chay lai 'moc' va 'mieng'"
        for c in show(k): n = len(c.split()); ch.append(list(range(i, i + n))); i += n
        for n, c in enumerate(ch):
            ce = w[ch[n + 1][0]][1] if n + 1 < len(ch) else min(end + .15, d - ld(k))
            for m, j in enumerate(c):
                a, b = w[j][1], w[c[m + 1]][1] if m + 1 < len(c) else ce
                if b - a < .02: continue
                tx = " ".join("{" + B + "c" + COL["YEL" if i == j else "WHT"] + "}" + w[i][0].rstrip(",.:") for i in c)
                an = "{" + B + f"pos(540,{SC[k].get('cap_y', 1450)})" + (f"{B}fscx80{B}fscy80{B}t(0,90,{B}fscx100{B}fscy100)" if m == 0 else "") + "}"
                L.append(f"Dialogue: 1,{tm(s + ld(k) + a)},{tm(s + ld(k) + b)},Cap,,0,0,0,,{an}{tx}")
        for a, b, txt, y, size, *r in SC[k].get("big", []):
            col, x = COL[r[0] if r else "WHT"], r[1] if len(r) > 1 else 540
            L.append(f"Dialogue: 2,{tm(s + a)},{tm(s + (d if b is None else b))},Big,,0,0,0,,{{{B}pos({x},{y}){B}fs{size}{B}c{col}{B}fscx40{B}fscy40{B}t(0,130,{B}fscx112{B}fscy112){B}t(130,210,{B}fscx100{B}fscy100){B}fad(0,80)}}{txt}")
    open("cap.ass", "w", encoding="utf-8-sig").write("\n".join(L) + "\n")
    # loudnorm chay RIENG: gop vao lenh ghep hinh tung lam mat gan 3 giay tieng
    ff("-i", "mix.wav", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,asetpts=N/SR/TB", "-ac", "2", "-c:a", "pcm_s16le", "mix_l.wav")
    assert abs(sf.info("mix_l.wav").duration - sf.info("mix.wav").duration) < .1, "loudnorm mat tieng"
    fl = "+".join(f"between(t,{s:.3f},{s + .05:.3f})" for s, _ in list(tl.values())[1:]) or "0"
    ff("-f", "concat", "-safe", "0", "-i", "seg/list.txt", "-i", "mix_l.wav", "-filter_complex", f"[0:v]eq=brightness=.22:enable='{fl}',ass=cap.ass,format=yuv420p[v]",
       "-map", "[v]", "-map", "1:a", "-t", f"{TOTAL:.4f}", "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", J["out"])
    th = sum(d for k, (_, d) in tl.items() if thang(k))
    print("XONG", J["out"], f"{TOTAL:.2f}s, Thang {th:.1f}s = {th / TOTAL:.0%}", "| CON THIEU HINH:" if miss else "", *miss)
    print({k: (round(s, 2), round(d, 2)) for k, (s, d) in tl.items()})


def kiem():
    f = J["out"]; ff("-i", f, "-vn", "-ac", "1", "-ar", "48000", "chk.wav"); a, _ = sf.read("chk.wav"); b, _ = sf.read("mix.wav"); n = min(len(a), len(b)) // 2400 * 2400
    dv = float(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout.strip().strip(","))
    e = lambda x: np.sqrt((x[:n].reshape(-1, 2400) ** 2).mean(1)); c = float(np.corrcoef(e(a), e(b))[0, 1])
    ok = abs(len(a) / SR - dv) < .1 and c > .9
    print("TIENG", "OK" if ok else "LOI: HUT/LECH TIENG", f"hinh {dv:.2f}s tieng {len(a) / SR:.2f}s tuong quan {c:.3f}")
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-i", f, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    print("DO TO", re.findall(r"I:\s+-?[\d.]+ LUFS", r)[-1], re.findall(r"Peak:\s+-?[\d.]+ dBFS", r)[-1])
    ff("-i", f, "-vf", "fps=1,scale=180:-1,tile=11x7", "-frames:v", "1", "kiem.png")
    for s in whisper().transcribe(f, language="vi", beam_size=2)[0]: print(f"{s.start:.1f}-{s.end:.1f}", s.text)
    print("Xem kiem.png")


{"prompt": prompt, "tts": tts, "chon": chon, "moc": moc, "anh": anh, "xemclip": xemclip, "mieng": mieng, "dung": dung, "kiem": kiem}[CMD]()
