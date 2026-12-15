#!/usr/bin/env python3
"""Đóng gói một video vào thư mục riêng trên Google Drive (luật 3 của reel-motion-video).

Mục tiêu của source/: lần sau mở ra, sửa chữ, làm bản tiếng Anh rồi render lại (Hoàng 30/10/2026).

Mỗi video một thư mục  Hoang Video/<YYYY-MM-DD>/<chủ đề>/ :
  <chủ đề>.mp4 (+ (v1), (gốc), (25MB), (EN)…)  — AI đặt vào trước khi chạy
  Kịch bản.md  — công thức hook (nguon/hook.md) · kịch bản · caption · storyboard · source · làm bản tiếng Anh
  storyboard/  — khi project có nguon/storyboard.html (ảnh khung nén JPEG ≤ 1280 px)
  source/      — đủ để render lại: code + chữ + mọi tệp bản dựng gọi tới (ảnh, ảnh gốc trong nguon/*.json,
                 clip, nhạc, tiếng hiệu ứng, giọng; .wav > 2 MB nén thành <tên>.wav.m4a). Bỏ: node_modules,
                 render, ảnh nháp không ai gọi, thư mục trình duyệt (cookie, mật khẩu), khoá, tệp lẻ > 5 MB

Dùng:
  python3 -I dong-goi-drive.py <project> "<Hoang Video>/<ngày>/<chủ đề>" [--skill <tên>] [--ban EN]
  python3 -I dong-goi-drive.py <project> "<thư mục>" --chi-source        # chỉ chép source vào <thư mục> (vd đoạn kết)
  python3 -I dong-goi-drive.py mo "<thư mục video>" <project mới> [--ban EN]   # mở source ra máy, giải nén âm thanh
Chạy lại bao nhiêu lần cũng được. Thiếu nguon/hook.md → vẫn đóng gói, ghi ⚠ vào Kịch bản.md và thoát mã 2.
"""
import argparse, html, re, shutil, subprocess, sys
from datetime import datetime
from pathlib import Path

BO = ["node_modules/", ".hyperframes/", ".media/", "renders/", "snapshots/", ".git/", ".DS_Store",
      "*.wav", "*.mp3", "*.m4a", "*.aac", "*.flac", "*.ogg", "*.mp4", "*.mov", "*.webm", "*.mkv", "*.log",
      "ud-*/", "Default/", "Local State", "Cookies", "Login Data", ".env", ".env.*", "*.env", "*.pem", "*.key",
      "nguon/**.png", "nguon/**.jpg", "nguon/**.jpeg", "nguon/**.webp"]
CAM = re.compile(r"(^|/)(node_modules|renders|snapshots|\.git|ud-[^/]*|Default)(/|$)|(^|/)(Cookies|Login Data|Local State|\.env.*|.*\.(pem|key))$")
DUOI = "png|jpe?g|webp|gif|svg|mp4|mov|webm|wav|mp3|m4a|aac|ogg|json|woff2?|ttf|otf"
THAM = re.compile(rf"""["'(](?:\./)?((?:assets|nguon|compositions)/[^"'()\s\\]+?\.(?:{DUOI}))(?=["')\\?#])""", re.I)
ANH = re.compile(r"""(?<=["'(])([\w./-]+\.(?:png|jpe?g|webp))(?=["')?#])""", re.I)
VIET = re.compile(r"[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]", re.I)
NEN_TU = 2 * 1048576  # .wav lớn hơn → nén AAC
NEN_ANH = 1048576     # ảnh gốc .png trong nguon/ lớn hơn, không trong suốt → JPEG 92, sửa đường dẫn trong bản chép


def ha_tieu_de(txt, bo_h1=True):
    """Hạ cấp tiêu đề (# → ###) để lồng dưới mục ## của Kịch bản.md; bỏ dòng # đầu (trùng tên video)."""
    out, rao = [], False
    for d in txt.strip().splitlines():
        if d.startswith("```"):
            rao = not rao
        if not rao and bo_h1 and not out and re.match(r"#\s", d):
            continue
        out.append("##" + d if not rao and re.match(r"#+\s", d) else d)
    return "\n".join(out).strip()


def srt(path):
    out = {}
    for b in re.split(r"\n\s*\n", path.read_text(encoding="utf-8").strip()):
        L = b.splitlines()
        if len(L) >= 3 and "-->" in L[1] and L[0].strip().isdigit():
            out[int(L[0])] = " ".join(L[2:]).strip()
    return out


def chu_hien_index(p):
    """Phụ đề hiện trong index.html của khuôn mkt-reel-nhan-vat: <div class="cap" id="c<câu>-<cụm>">."""
    f = p / "index.html"
    if not f.exists():
        return []
    cau = {}
    for i, k, ruot in re.findall(r'<div class="cap" id="c(\d+)-(\d+)"><div class="ci">(.*?)</div></div>', f.read_text(encoding="utf-8"), re.S):
        cau.setdefault(int(i), []).append(html.unescape(re.sub(r"<[^>]+>", "", ruot)))
    return [re.sub(r"\s+([.,!?:;])", r"\1", " ".join(cau[i])).strip() for i in sorted(cau)]


def chu_hien_captions(p):
    """Phụ đề hiện trong build/captions.mjs (khuôn reel-motion-video): CAPS = { <khối SRT>: [[đọc, hiện], …] }.
    Khối không có phụ đề (thẻ chương) lấy chữ đọc trong voice.srt."""
    f, s = p / "build/captions.mjs", p / "assets/audio/voice.srt"
    if not f.exists() or not s.exists():
        return []
    q = r"'(?:[^'\\]|\\.)*'" + "|" + r'"(?:[^"\\]|\\.)*"'
    cap = re.compile(rf"\[\s*(?:{q})\s*,\s*({q})\s*\]")
    caps = {}
    for i, ruot in re.findall(r"^\s*(\d+):\s*\[(.*)\],?\s*$", f.read_text(encoding="utf-8"), re.M):
        hien = [re.sub(r"\\(.)", r"\1", h[1:-1]).replace("`", "") for h in cap.findall(ruot)]
        caps[int(i)] = " ".join(hien)
    return [caps.get(i, t) for i, t in sorted(srt(s).items())]


def kich_ban(p):
    """(nguồn, nội dung markdown) — ưu tiên bản người đọc được."""
    for ten in ("nguon/kich-ban-doc.md", "nguon/kich-ban.md"):
        if (p / ten).exists():
            return ten, ha_tieu_de((p / ten).read_text(encoding="utf-8"))
    for ten, cau in (("phụ đề hiện trong index.html", chu_hien_index(p)), ("phụ đề hiện trong build/captions.mjs", chu_hien_captions(p))):
        if cau:
            return ten, "\n".join(f"{k}. {c}" for k, c in enumerate(cau, 1))
    for ten in ("nguon/loi-thoai.txt",):
        if (p / ten).exists():
            cau = [d.strip() for d in (p / ten).read_text(encoding="utf-8").splitlines() if d.strip()]
            return ten + " (viết theo âm cho máy đọc)", "\n".join(f"{k}. {c}" for k, c in enumerate(cau, 1))
    for s in (p / "assets/audio/voice.srt", p / "nguon/giong/voice.srt"):
        if s.exists():
            return str(s.relative_to(p)) + " (viết theo âm cho máy đọc)", "\n".join(f"{k}. {c}" for k, c in enumerate(srt(s).values(), 1))
    return None, "Chưa có kịch bản chữ trong project — xem `source/BRIEF.md`."


def chay(*lenh):
    return subprocess.run(lenh, capture_output=True, text=True)


def tep_dung(p):
    """Tệp bản dựng cần: chữ trong index.html, compositions/, build/, nguon/*.json gọi tới (ảnh gốc, clip, nhạc, tiếng)."""
    nguon = [p / "index.html", p / "hyperframes.json", *p.glob("compositions/*.html"), *p.glob("nguon/*.json"),
             *[f for f in p.glob("build/**/*") if f.suffix in (".py", ".mjs", ".js", ".json", ".html")]]
    ref = set()
    for f in nguon:
        if f.is_file():
            ref |= set(THAM.findall(f.read_text(encoding="utf-8", errors="ignore")))
    return sorted(r for r in ref if (p / r).is_file() and not CAM.search(r))


def dong_bo_source(p, dich):
    """Chép bản nhẹ (rsync), rồi bổ sung mọi tệp bản dựng gọi tới. Không --delete-excluded: tệp bổ sung ở lại giữa các lần chạy."""
    dich.mkdir(parents=True, exist_ok=True)
    r = chay("rsync", "-a", "--delete", "--max-size=5m", *[f"--exclude={x}" for x in BO], f"{p}/", f"{dich}/")
    if r.returncode:
        sys.exit(f"rsync lỗi: {r.stderr.strip()}")
    nen, doi = 0, {}
    for rel in tep_dung(p):
        g, duoi = p / rel, (p / rel).suffix.lower()
        anh_jpg = (rel.startswith("nguon/") and duoi == ".png" and g.stat().st_size > NEN_ANH
                   and "hasAlpha: no" in chay("sips", "-g", "hasAlpha", str(g)).stdout)
        rel_d = rel + ".m4a" if duoi == ".wav" and g.stat().st_size > NEN_TU else rel[:-4] + ".jpg" if anh_jpg else rel
        if rel_d != rel and duoi == ".png":
            doi[rel] = rel_d
        d = dich / rel_d
        if d.exists() and d.stat().st_mtime >= g.stat().st_mtime:
            continue
        d.parent.mkdir(parents=True, exist_ok=True)
        if rel_d.endswith(".wav.m4a"):
            r = chay("ffmpeg", "-v", "error", "-y", "-i", str(g), "-c:a", "aac", "-b:a", "256k", str(d))
        elif anh_jpg:
            r = chay("sips", "-s", "format", "jpeg", "-s", "formatOptions", "92", str(g), "--out", str(d))
        else:
            shutil.copy2(g, d); continue
        if r.returncode:
            sys.exit(f"nén lỗi {rel}: {r.stderr.strip()}")
        nen += 1
    for f in [*dich.glob("nguon/*.json"), *dich.glob("build/**/*")]:  # rsync chép lại bản gốc mỗi lần → sửa đường dẫn mỗi lần
        if doi and f.is_file() and f.suffix in (".json", ".py", ".mjs", ".js"):
            s = f.read_text(encoding="utf-8")
            s2 = re.sub("|".join(map(re.escape, sorted(doi, key=len, reverse=True))), lambda m: doi[m.group(0)], s)
            if s2 != s:
                f.write_text(s2, encoding="utf-8")
    return nen


def mo(thu_muc, dich, ban):
    """Mở source trên Drive thành project trên máy: chép, giải nén <tên>.wav.m4a → <tên>.wav."""
    src = thu_muc / (f"source ({ban})" if ban else "source")
    if not src.is_dir():
        sys.exit(f"không thấy {src}")
    if dich.exists() and any(dich.iterdir()):
        sys.exit(f"{dich} đã có tệp — chọn tên khác, không ghi đè")
    dich.mkdir(parents=True, exist_ok=True)
    r = chay("rsync", "-a", f"{src}/", f"{dich}/")
    if r.returncode:
        sys.exit(f"rsync lỗi: {r.stderr.strip()}")
    for m in sorted(dich.rglob("*.wav.m4a")):
        r = chay("ffmpeg", "-v", "error", "-y", "-i", str(m), "-c:a", "pcm_s16le", str(m.with_suffix("")))
        if r.returncode:
            sys.exit(f"ffmpeg lỗi {m}: {r.stderr.strip()}")
        m.unlink()
    print(f"{dich}\n  đã mở. Làm bản tiếng Anh: mục 6 của Kịch bản.md + reel-motion-video/references/lam-ban-tieng-anh.md")


def storyboard(p, dich):
    """nguon/storyboard.html + ảnh nó gọi (đổi sang JPEG) + tờ tổng nguon/to-tong-*.jpg. Trả số ảnh, hoặc 0."""
    sb = p / "nguon/storyboard.html"
    if not sb.exists():
        return 0
    if dich.exists():
        shutil.rmtree(dich)
    dich.mkdir(parents=True)
    trang, n = sb.read_text(encoding="utf-8"), 0
    for rel in sorted(set(ANH.findall(trang))):
        nguon = (sb.parent / rel).resolve()
        if not nguon.is_file():
            continue
        moi = re.sub(r"\.(png|jpe?g|webp)$", ".jpg", rel, flags=re.I)
        (dich / moi).parent.mkdir(parents=True, exist_ok=True)
        r = chay("sips", "-Z", "1280", "-s", "format", "jpeg", "-s", "formatOptions", "72", str(nguon), "--out", str(dich / moi))
        if r.returncode:
            shutil.copy2(nguon, dich / rel)
            continue
        trang = re.sub(rf"""(?<=["'(]){re.escape(rel)}(?=["')?#])""", moi, trang)
        n += 1
    (dich / "storyboard.html").write_text(trang, encoding="utf-8")
    for t in sorted(sb.parent.glob("to-tong-*.jpg")):
        shutil.copy2(t, dich / t.name)
    return n


def chu_viet(p):
    """Tệp có chữ tiếng Việt mà bản dựng dùng — chỗ phải dịch khi làm bản tiếng Anh. [(tệp, số dòng)]."""
    co_build = any(p.glob("build/*"))
    ung = ([f for f in p.glob("build/*") if f.suffix in (".py", ".mjs", ".js") and not re.search(r"-v\d+\.py$", f.name)]
           if co_build else [p / "index.html", *p.glob("compositions/*.html")])
    ung += [p / "nguon/loi-thoai.txt", *p.glob("nguon/*.json")]
    out = []
    for f in ung:
        if f.is_file():
            n = sum(1 for d in f.read_text(encoding="utf-8", errors="ignore").splitlines() if VIET.search(d))
            if n:
                out.append((str(f.relative_to(p)), n))
    return out


def khuon(p):
    if (p / "build/dung-video.py").exists():
        return "mkt-video-dai-ngang"
    if (p / "build/dung.py").exists():
        return "mkt-reel-nhan-vat"
    if (p / "build/build.mjs").exists():
        return "reel-motion-video"
    return "HyperFrames viết tay (index.html)"


def thoi_luong(f):
    r = chay("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f))
    try:
        s = float(r.stdout.strip())
        return f"{int(s // 60)}:{s % 60:04.1f}"
    except ValueError:
        return "?"


def doc(p, ten):
    f = p / ten
    return ha_tieu_de(f.read_text(encoding="utf-8")) if f.exists() else None


if len(sys.argv) > 1 and sys.argv[1] == "mo":
    am = argparse.ArgumentParser(prog="dong-goi-drive.py mo")
    am.add_argument("lenh"); am.add_argument("thu_muc", type=Path); am.add_argument("project_moi", type=Path); am.add_argument("--ban")
    b = am.parse_args()
    mo(b.thu_muc.expanduser(), b.project_moi.expanduser(), b.ban)
    sys.exit(0)

ap = argparse.ArgumentParser()
ap.add_argument("project", type=Path)
ap.add_argument("thu_muc", type=Path, help='"<Hoang Video>/<YYYY-MM-DD>/<chủ đề>"')
ap.add_argument("--skill", default="?")
ap.add_argument("--ban", help="bản khác của cùng video, vd EN → source (EN)/, Kịch bản (EN).md")
ap.add_argument("--chi-source", action="store_true", help="chỉ chép source thẳng vào <thư mục> (vd project đoạn kết)")
a = ap.parse_args()
P, T = a.project.expanduser().resolve(), a.thu_muc.expanduser()
if not P.is_dir():
    sys.exit(f"không thấy project {P}")
if a.chi_source:
    n = dong_bo_source(P, T)
    print(f"{T}\n  source {sum(f.stat().st_size for f in T.rglob('*') if f.is_file()) / 1048576:.1f} MB · nén mới {n} tệp")
    sys.exit(0)
T.mkdir(parents=True, exist_ok=True)
chu_de, ngay, hau = T.name, T.parent.name, f" ({a.ban})" if a.ban else ""
S, SB = T / f"source{hau}", T / f"storyboard{hau}"

n_nen = dong_bo_source(P, S)
n_sb = storyboard(P, SB)
hook = doc(P, "nguon/hook.md")
nguon_kb, kb = kich_ban(P)
caption = [(t, doc(P, t)) for t in ("nguon/caption-nhap.md", "nguon/mo-ta-youtube.md") if (P / t).exists()]
video = sorted(T.glob("*.mp4"))
viet = chu_viet(P)
n_m4a = len(list(S.rglob("*.wav.m4a")))
thu_muc_sh = str(T.resolve()).replace(str(Path.home()), "$HOME")
mo_lenh = f'python3 -I ~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video/scripts/dong-goi-drive.py mo "{thu_muc_sh}" ~/Developer/hyperframes-projects/{P.name}-en'

md = [f"# {chu_de}{hau}", "",
      "| | |", "|---|---|",
      f"| Ngày | {ngay} |",
      f"| Video | {' · '.join(f'`{v.name}` ({v.stat().st_size / 1048576:.1f} MB, {thoi_luong(v)})' for v in video) or '⚠ chưa có MP4 trong thư mục'} |",
      f"| Skill | `{a.skill}` · khuôn {khuon(P)} |",
      f"| Project trên máy | `~/Developer/hyperframes-projects/{P.name}/` |",
      f"| Đóng gói | {datetime.now():%Y-%m-%d %H:%M} · `dong-goi-drive.py` |", "",
      "## 1 · Công thức hook đã dùng", "",
      hook or "⚠ Chưa ghi — AI viết `nguon/hook.md` trong project (công thức · câu nào làm bước nào · vùng khoá · video mẫu) rồi chạy lại script.", "",
      "## 2 · Kịch bản", "",
      f"_Lấy từ `{nguon_kb}`._" if nguon_kb else "", "", kb, "",
      "## 3 · Caption / mô tả", ""]
for t, noi_dung in caption:
    md += [f"_`{t}`_", "", noi_dung, ""]
if not caption:
    md += ["Chưa có caption nháp trong project.", ""]
md += ["## 4 · Storyboard", "",
       f"`{SB.name}/storyboard.html` — mở bằng trình duyệt ({n_sb} ảnh khung, nén JPEG)." if n_sb
       else "Không có — dạng video này dựng thẳng bằng code, không vẽ storyboard.", "",
       "## 5 · Source", "",
       f"`{S.name}/` đủ để render lại: code, chữ, và mọi tệp bản dựng gọi tới — ảnh, ảnh gốc trong `nguon/*.json`, clip, nhạc nền, "
       f"tiếng hiệu ứng, giọng (`.wav` lớn nén thành `<tên>.wav.m4a`: {n_m4a} tệp, lệnh `mo` giải nén lại). "
       "Đã bỏ: `node_modules/` · `renders/` · ảnh nháp không ai gọi · thư mục trình duyệt (cookie, mật khẩu) · khoá · tệp lẻ > 5 MB.", "",
       "Mở ra máy (chép + giải nén âm thanh):", "", f"```bash\n{mo_lenh}\n```", "",
       "## 6 · Làm bản tiếng Anh", "",
       "Cách làm: `.claude/skills/reel-motion-video/references/lam-ban-tieng-anh.md` (trong vault). Chữ tiếng Việt bản dựng đang dùng — chỗ phải dịch:", ""]
md += [f"- `{t}` — {n} dòng" for t, n in viet] or ["- (không thấy tệp nào có chữ tiếng Việt)"]
if (P / "nguon/khung.json").exists():
    md += [f"- Ảnh khung `assets/khung/` có tiêu đề tiếng Việt vẽ sẵn — dịch `nguon/khung.json` rồi dựng lại bằng `khung-sach.sh` (ảnh gốc đã có trong `{S.name}/nguon/`)."]
md += ["", "Giữ nguyên: ảnh, logo, nhân vật, clip, nhạc nền, tiếng hiệu ứng. Làm mới: giọng tiếng Anh, mốc thời gian (nhép môi nếu có nhân vật), đoạn kết 3 giây tiếng Anh. Ảnh Codex có thể có chữ vẽ sẵn — soi bằng mắt."]
(T / f"Kịch bản{hau}.md").write_text("\n".join(md).rstrip() + "\n", encoding="utf-8")

mb = sum(f.stat().st_size for f in S.rglob("*") if f.is_file()) / 1048576
print(f"{T}\n  video {len(video)} · {S.name} {mb:.1f} MB (nén mới {n_nen} tệp âm thanh / ảnh gốc) · storyboard {n_sb} ảnh · kịch bản: {nguon_kb or 'chưa có'} · hook: {'có' if hook else '⚠ THIẾU nguon/hook.md'} · chữ Việt {len(viet)} tệp")
sys.exit(0 if hook else 2)
