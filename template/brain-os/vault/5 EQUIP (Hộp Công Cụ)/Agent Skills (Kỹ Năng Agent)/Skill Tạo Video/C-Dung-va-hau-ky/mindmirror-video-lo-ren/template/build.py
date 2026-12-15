"""timing.json + template.html → comp/index.html
Chỗ giữ: {{TOTAL}} = độ dài video; {{REST:58.2}} = TOTAL − 58,2 (độ dài cảnh cuối bắt đầu ở giây 58,2)."""
import json, html, re
from pathlib import Path
W = Path(__file__).parent
T = json.loads((W / "timing.json").read_text()); TOTAL = T["total"]
s = (W / "template.html").read_text().replace("{{TOTAL}}", f"{TOTAL:.3f}")
s = re.sub(r"\{\{REST:([\d.]+)\}\}", lambda m: f"{TOTAL - float(m.group(1)):.3f}", s)
caps = []
for i, c in enumerate(T["caps"]):
    sp = "".join(f'<span data-t="{w["s"]:.3f}" data-e="{w["e"]:.3f}">{html.escape(w["w"])}</span>' for w in c["words"])
    caps.append(f'<div class="clip cap" id="cap{i}" data-s="{c["s"]:.3f}" data-start="{c["s"]:.3f}" data-duration="{c["e"]-c["s"]:.3f}" data-track-index="{10+i%2}"><div class="capin">{sp}</div></div>')
s = s.replace("<!--__CAPTIONS__-->", "\n".join(caps))
s = s.replace("/*__TIMING__*/", "const T=" + json.dumps({"total": TOTAL, "lines": [{"s": l["s"], "e": l["e"], "words": l["words"]} for l in T["lines"]]}, ensure_ascii=False) + ";")
che = (W / "che-rut-tay.json").read_text().strip() if (W / "che-rut-tay.json").exists() else "[]"
s = s.replace("/*__CHE__*/[]", che)
(W / "comp" / "index.html").write_text(s); print("ok", TOTAL)
