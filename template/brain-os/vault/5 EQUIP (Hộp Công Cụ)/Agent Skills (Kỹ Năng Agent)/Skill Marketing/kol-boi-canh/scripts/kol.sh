#!/bin/bash
# KOL Studio (AIOS-Lite) from the terminal. The character's look, approved retouching and visual rules
# live in the app (tab Nhân vật); every request reads them fresh, so edit the app, not this script.
#   kol.sh personas                         list characters (id, name)
#   kol.sh show <name|id>                   appearance, retouch, visual rules, voice id, reference photos
#   kol.sh scenes                           ready scenes (key, label, default outfit)
#   kol.sh gen <name|id> <scene|tu-viet> <ratios> [--custom "..."] [--outfit "..."] [--note "..."]
#                                           ratios: 9:16,16:9 ; prints generation ids
#   kol.sh wait <genId>...                  waits until each is done, prints status and saved files
#   kol.sh fetch <name|id> [tag] [n]        downloads the newest n images (default 6) to $OUT (default ./kol-out)
#   kol.sh voice <name|id> "script"         ElevenLabs voice-over → mp3 saved to $OUT
#   kol.sh set <name|id> <field> "value"    change one appearance field (hair, skin, retouch, visualRules, …)
set -euo pipefail
API="${KOL_API:-http://127.0.0.1:4380}/api/m/kol"
OUT="${OUT:-./kol-out}"
j() { python3 -c "$1"; }

curl -sf -m 5 "${API%/api/m/kol}/api/health" >/dev/null || { echo "AIOS-Lite chưa chạy ở ${API%/api/m/kol}. Mở terminal ở AIOS-Lite và chạy: npm run dev" >&2; exit 2; }

pid() { # name or id → id
  curl -sf "$API/personas" | NAME="$1" j 'import json,os,sys
n=os.environ["NAME"].strip().lower(); ps=json.load(sys.stdin)["personas"]
m=[p for p in ps if p["id"]==os.environ["NAME"] or p["name"].lower()==n or (p.get("handle") or "").lower()==n.lstrip("@")]
m=m or [p for p in ps if n in p["name"].lower()]
print(m[0]["id"]) if m else sys.exit("Không thấy nhân vật: "+os.environ["NAME"])'
}

cmd="${1:-}"; shift || true
case "$cmd" in
  personas) curl -sf "$API/personas" | j 'import json,sys
for p in json.load(sys.stdin)["personas"]: print(p["id"], "·", p["name"], "·", p["status"], "·", p["refCount"], "ảnh mặt ·", p["assetCount"], "ảnh/giọng/video")' ;;
  show) curl -sf "$API/personas/$(pid "$1")" | j 'import json,sys
p=json.load(sys.stdin)["persona"]; a=p["appearance"]
print("Tên:", p["name"], "| vai:", p["niche"] or "-", "| nguồn mặt:", p["identitySource"], "| voice id:", p["voiceId"] or "(chưa có)")
for k in ["gender","ageRange","ethnicity","face","eyes","skin","hair","body","marks","signatureLook","retouch","visualRules"]:
    if a.get(k): print(f"{k}: {a[k]}")
if a.get("styleKeywords"): print("styleKeywords:", ", ".join(a["styleKeywords"]))
print("Ảnh mặt:", "; ".join(r["kind"] + ("*" if r["isPrimary"] else "") + " " + r["label"] for r in p["refs"]))' ;;
  scenes) curl -sf "$API/scenes" | j 'import json,sys
d=json.load(sys.stdin)
for p in d["presets"]: print(p["key"], "·", p["label"], "·", "nói chuyện" if p["talking"] else "hành động", "· mặc:", p["outfit"])
print("tu-viet · Tự viết (cần --custom)"); print("Tỉ lệ:", ", ".join(d["aspects"]))' ;;
  gen)
    id=$(pid "$1"); scene="$2"; ratios="$3"; shift 3
    custom=""; outfit=""; note=""
    while [ $# -gt 0 ]; do case "$1" in --custom) custom="$2"; shift 2;; --outfit) outfit="$2"; shift 2;; --note) note="$2"; shift 2;; *) echo "Tham số lạ: $1" >&2; exit 2;; esac; done
    body=$(SCENE="$scene" RATIOS="$ratios" CUSTOM="$custom" OUTFIT="$outfit" NOTE="$note" j 'import json,os
print(json.dumps({"scene":os.environ["SCENE"],"aspects":[r.strip() for r in os.environ["RATIOS"].split(",") if r.strip()],
 "custom":os.environ["CUSTOM"] or None,"outfit":os.environ["OUTFIT"] or None,"note":os.environ["NOTE"] or None}))')
    curl -s "$API/personas/$id/scenes" -H 'content-type: application/json' -d "$body" | j 'import json,sys
d=json.load(sys.stdin)
if "generations" not in d: sys.exit("Lỗi: "+str(d.get("error",d)))
for g in d["generations"]: print(g["id"], g["params"]["aspect"], g["status"])' ;;
  wait)
    for g in "$@"; do
      misses=0
      while :; do
        # The app may restart mid-wait (dev server reload): an empty or broken reply just means "ask again".
        st=$(curl -s -m 15 "$API/generations/$g" | j 'import json,sys
try: g=json.load(sys.stdin)["generation"]
except Exception: print("unreachable"); sys.exit(0)
print(g["status"], (g.get("error") or "").replace("\n"," ")[:200])' || echo unreachable)
        case "${st%% *}" in
          queued|running) misses=0; sleep 20;;
          unreachable) misses=$((misses+1)); [ $misses -ge 30 ] && { echo "$g không đọc được trạng thái (app không phản hồi 10 phút)"; break; }; sleep 20;;
          *) echo "$g $st"; break;;
        esac
      done
    done ;;
  fetch)
    id=$(pid "$1"); tag="${2:-boi-canh}"; n="${3:-6}"; mkdir -p "$OUT"
    curl -sf "$API/assets?personaId=$id&kind=image&tag=$tag&limit=$n" | j 'import json,sys
for a in json.load(sys.stdin)["assets"]:
    t=[x for x in a["tags"] if x not in ("boi-canh",)]; print(a["id"], a["url"], "-".join(t).replace(":","x") or "anh")' | while read -r aid url name; do
      f="$OUT/$name-${aid:0:6}.png"; curl -sf "${API%/api/m/kol}${url/\/api\/kol\//\/api\/m\/kol\/}" -o "$f" && echo "$f"
    done ;;
  voice)
    id=$(pid "$1"); mkdir -p "$OUT"
    body=$(TEXT="$2" j 'import json,os; print(json.dumps({"text":os.environ["TEXT"]}))')
    res=$(curl -s "$API/personas/$id/voiceover" -H 'content-type: application/json' -d "$body")
    url=$(echo "$res" | j 'import json,sys; d=json.load(sys.stdin); a=d.get("asset"); print(a["url"]) if a else sys.exit("Lỗi: "+str(d.get("error",d)))')
    f="$OUT/giong-doc-$(date +%Y%m%d-%H%M%S).mp3"; curl -sf "${API%/api/m/kol}${url/\/api\/kol\//\/api\/m\/kol\/}" -o "$f" && echo "$f" ;;
  set)
    id=$(pid "$1"); body=$(FIELD="$2" VALUE="$3" j 'import json,os
f=os.environ["FIELD"]; v=os.environ["VALUE"]
print(json.dumps({"appearance":{f:[x.strip() for x in v.split(",") if x.strip()] if f=="styleKeywords" else v}}))')
    curl -s -X PATCH "$API/personas/$id" -H 'content-type: application/json' -d "$body" | FIELD="$2" j 'import json,os,sys
d=json.load(sys.stdin); p=d.get("persona")
print("Đã lưu", os.environ["FIELD"]+":", p["appearance"].get(os.environ["FIELD"])) if p else sys.exit("Lỗi: "+str(d.get("error",d)))' ;;
  *) sed -n 2,13p "$0"; exit 1 ;;
esac
