"""Cảnh + timeline riêng R1 · Microduck (NVIDIA × Hugging Face) — Thắng AI phân tích trên nền reel gốc.
Nền: comp/assets/nen.mp4 (reel gốc đã khớp nhịp giọng, giữ nguyên khung 9:16, không crop).
Chữ/chip nằm ở dải mờ trên (0–580) và dưới (1340–1920); dải hình thật 590–1335 chỉ có khung ngắm/nhãn nhỏ.
Ảnh 3D sim-to-real: ChatGPT Images (GPT Image 2 qua Codex). Logo: lấy từ trang chính chủ."""
import json, math, os, struct, subprocess

sc = None
P = None
DOAN = None
TONG = None


def chip(i, x, y, inner, extra=""):
    return f'<div id="{i}" class="chip abs" style="left:{x}px;top:{y}px;{extra}">{inner}</div>'


def lcard(i, x, img, name, alt, w=228, imgw=None, bg=""):
    iw = f"width:{imgw}px;height:auto" if imgw else "width:64px;height:64px"
    nm = f'<b>{name}</b>' if name else ""
    return (f'<div id="{i}" class="lgc abs" style="left:{x}px;top:430px;width:{w}px;{bg}">'
            f'<img src="assets/logo/{img}" alt="{alt}" style="{iw}">{nm}</div>')


def build():
    scenes = "\n".join([
        sc("hook", f'''
  <div id="h-t1" class="abs hw" style="left:70px;top:200px">Jensen bảo robot</div>
  <div id="h-t2" class="abs" style="left:70px;top:300px"><span id="h-q" class="kb">LỘN NHÀO</span></div>
  {chip("h-c", 70, 470, '<img src="assets/logo/nvidia.svg" alt="NVIDIA" style="width:150px;height:auto"><b>Jensen Huang · CEO</b>')}
  <div id="h-live" class="abs live" style="left:40px;top:612px"><i></i>TRÊN SÂN KHẤU</div>''', 'data-layout-allow-overlap'),
        sc("nhin", f'''
  <div id="n-h1" class="abs hw" style="left:70px;top:205px">Không phải</div>
  <div id="n-h2" class="abs hw" style="left:70px;top:290px;color:#ffb9a3">robot khổng lồ<i id="n-x" class="strike"></i></div>
  <div id="n-c" class="abs" style="left:70px;top:205px;display:flex;align-items:center;gap:26px">
    <div class="big4" id="n-4">4</div>
    <div><div class="hw" style="font-size:64px">robot hai chân</div><div style="margin-top:12px"><span class="kb" style="font-size:56px;padding:2px 22px 8px">BÉ XÍU</span></div></div></div>
  {chip("n-hf", 70, 470, '<img src="assets/logo/hf.svg" alt="Hugging Face" style="width:56px;height:52px"><b>MICRODUCK · Hugging Face</b>')}
  <div id="n-vf" class="abs vf" style="left:90px;top:640px;width:900px;height:650px"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>
    <div id="n-sc" class="vscan"></div><div class="vlbl">NHÌN KỸ ĐI</div></div>''', 'data-layout-allow-overlap'),
        sc("sankhau", f'''
  <div id="s-h1" class="abs hw" style="left:70px;top:200px;font-size:64px">Phía sau: robot hình người</div>
  <div id="s-h2" class="abs hw" style="left:70px;top:285px;font-size:64px"><span class="g2">cỡ lớn</span> từ các hãng</div>
  {lcard("s-l1", 40, "1x.png", "1X", "1X")}
  {lcard("s-l2", 290, "agility.png", "Agility", "Agility Robotics")}
  {lcard("s-l3", 540, "figure.svg", "", "Figure", imgw=170)}
  {lcard("s-l4", 790, "disney.png", "", "Disney Research", w=250, imgw=214, bg="background:#141210")}''', 'data-layout-allow-overlap'),
        sc("ngu", f'''
  <div id="g-q" class="abs say2" style="left:70px;top:190px"><span class="who">JENSEN</span>“Ngồi xuống đi… <span class="g2">ngủ trưa</span> đi”</div>
  {chip("g-r1", 70, 330, '<span class="ico" style="background:#1f9d55">✓</span><b>Ngã ngửa → tự đứng dậy</b>')}
  {chip("g-r2", 70, 418, '<span class="ico" style="background:#e3a008">~</span><b>Loạng choạng</b>')}
  {chip("g-r3", 70, 506, '<span class="ico" style="background:#e5484d">✕</span><b>Lì, không chịu nằm</b>')}
  <div id="g-s" class="stamp" style="left:300px;top:660px;transform:rotate(-5deg)">CẢ KHÁN PHÒNG BẬT CƯỜI</div>''', 'data-layout-allow-overlap'),
        sc("diem", f'''
  <div id="d-h" class="abs hw" style="left:70px;top:200px;font-size:92px">Điểm hay nhất</div>
  <div id="d-a" class="abs hw" style="left:70px;top:320px;font-size:60px;color:#d8cfc4">không phải: <span style="position:relative">dễ thương<i id="d-x" class="strike"></i></span></div>
  <div id="d-b" class="abs" style="left:70px;top:420px"><span class="kb" style="font-size:66px;padding:4px 24px 12px">CÁCH CHÚNG ĐƯỢC TẠO RA</span></div>''',
           'data-layout-allow-overlap'),
        sc("rtx", f'''
  <div id="r-h" class="abs hw" style="left:70px;top:195px;font-size:60px">Microduck ra đời thế nào?</div>
  <div id="r-1" class="abs step" style="left:40px"><div class="sn">1</div><img src="assets/logo/nvidia.svg" alt="NVIDIA" style="width:170px;height:auto"><b>Nền tảng RTX</b></div>
  <div id="r-a1" class="abs sar" style="left:345px">➜</div>
  <div id="r-2" class="abs step" style="left:390px"><div class="sn">2</div><div class="sic">☁</div><b>Huấn luyện<br>trên đám mây</b><small>siêu máy tính NVIDIA</small></div>
  <div id="r-a2" class="abs sar" style="left:695px">➜</div>
  <div id="r-3" class="abs step hot" style="left:740px"><div class="sn">3</div><b style="font-size:34px">Omniverse<br>digital twin</b><small>bản sao số</small></div>''',
           'data-layout-allow-overlap'),
        sc("sim", f'''
  <div id="m-h" class="abs hw" style="left:70px;top:200px;font-size:64px">Nói dễ hiểu thế này</div>
  <div id="m-k" class="abs" style="left:70px;top:290px"><span class="kb" style="font-size:96px;padding:0 26px 10px">SIM TO REAL</span></div>
  <div id="m-s" class="abs hw" style="left:70px;top:450px;font-size:48px">từ mô phỏng <span class="g2">→</span> thực tế</div>
  <div id="m-c" class="abs simc" style="left:60px;top:640px;width:960px;height:640px">
    <img src="assets/anh3d/sim.png" alt="Minh họa 3D robot học trong mô phỏng rồi ra đời thật" class="a3">
    <div id="m-l1" class="slab" style="left:24px;top:22px;background:#1f6feb">THẾ GIỚI ẢO</div>
    <div id="m-n" class="slab" style="left:24px;top:92px;background:#141210">NGÃ: <span id="m-cnt">0</span> LẦN</div>
    <div id="m-l2" class="slab" style="right:24px;top:22px;background:#FA4616">ĐỜI THẬT</div>
    <div class="mh3">MINH HỌA</div></div>''', 'data-layout-allow-overlap'),
        sc("lon", f'''
  <div id="o-q" class="abs say2" style="left:70px;top:200px"><span class="who">JENSEN</span>“Lộn nhào đi!”</div>
  {chip("o-r1", 70, 330, '<span class="ico" style="background:#1f9d55">✓</span><b>Nó thử thật</b>')}
  {chip("o-r2", 420, 330, '<span class="ico" style="background:#7d746b">~</span><b>Không hoàn hảo</b>')}
  <div id="o-f" class="abs" style="left:70px;top:190px">
    <div class="hw" style="font-size:62px">Robot hình người</div>
    <div style="margin-top:14px"><span class="kb" style="font-size:84px;padding:0 24px 10px">KHÔNG CÒN</span></div>
    <div class="hw" style="font-size:62px;margin-top:14px">là tương lai xa</div></div>
  <div id="o-cta" class="abs ctab" style="left:300px;top:1500px">Theo dõi <span class="g2">THẮNG AI</span><small>phân tích AI mỗi ngày</small></div>''',
           'data-layout-allow-overlap'),
    ])

    js = r'''
const IN=(sel,at,o)=>(tl.set(sel,{opacity:0},0),tl.fromTo(sel,Object.assign({opacity:0,y:24},o&&o.f||{}),Object.assign({opacity:1,y:0,duration:.3,ease:E,immediateRender:false},o&&o.t||{}),at));
const POP=(sel,at,s)=>(tl.set(sel,{opacity:0},0),tl.fromTo(sel,{opacity:0,scale:s||1.8},{opacity:1,scale:1,duration:.32,ease:'back.out(2.2)',immediateRender:false},at));
const OUT=(sel,at)=>tl.to(sel,{opacity:0,y:-20,duration:.22,ease:'power2.in'},at);
const STRIKE=(sel,at)=>(tl.set(sel,{scaleX:0},0),tl.to(sel,{scaleX:1,duration:.3,ease:'power2.out'},at));
function count(sel,t,dur,to,suf){const n=Math.round(dur*30);for(let i=0;i<=n;i++){const p=i/n,e=1-Math.pow(1-p,2);
  tl.set(sel,{textContent:String(Math.round(to*e))+(i===n&&suf?suf:'')+'​'},t+i/30)}}
// ---- hook: bìa có sẵn từ frame 0 ----
tl.fromTo('#h-q',{scale:1},{scale:1.08,duration:.12,yoyo:true,repeat:5,ease:'none',transformOrigin:'0% 50%',immediateRender:false},w(1,5));
tl.fromTo('#h-live i',{opacity:1},{opacity:.2,duration:.4,yoyo:true,repeat:11,ease:'steps(1)',immediateRender:false},0);
// ---- nhìn kỹ ----
tl.set(['#n-c','#n-hf'],{opacity:0},0);
IN('#n-h1',st('nhin')+.05);IN('#n-h2',w(2,4));STRIKE('#n-x',w(2,6)+.5);
tl.set('#n-vf',{opacity:0},0);tl.fromTo('#n-vf',{opacity:0,scale:1.15},{opacity:1,scale:1,duration:.35,ease:E,immediateRender:false},w(2,0));
tl.fromTo('#n-sc',{y:0},{y:640,duration:1.1,yoyo:true,repeat:3,ease:'sine.inOut',immediateRender:false},w(2,0)+.2);
tl.to('#n-sc',{opacity:0,duration:.2},w(2,0)+4.5);
OUT(['#n-h1','#n-h2'],w(2,7)-.15);
POP('#n-c',w(2,7),.6);POP('#n-4',w(2,9),2.4);
POP('#n-hf',w(2,17),.6);
tl.fromTo('#n-hf img',{rotation:-20},{rotation:20,duration:.18,yoyo:true,repeat:5,ease:'sine.inOut',immediateRender:false},w(2,19));
// ---- sân khấu + logo hãng ----
IN('#s-h1',st('sankhau')+.05);IN('#s-h2',w(3,13));
POP('#s-l1',w(3,19),.6);POP('#s-l2',w(3,20),.6);POP('#s-l3',w(3,21),.6);POP('#s-l4',w(3,24),.6);
// ---- ngủ trưa ----
tl.set('#g-s',{opacity:0},0);
IN('#g-q',w(4,1));
IN('#g-r1',w(4,9),{f:{x:-40,y:0},t:{x:0}});IN('#g-r2',w(4,18),{f:{x:-40,y:0},t:{x:0}});IN('#g-r3',w(4,22),{f:{x:-40,y:0},t:{x:0}});
POP('#g-s',w(4,26),2.2);
tl.fromTo('#g-s',{rotation:-5},{rotation:2,duration:.08,yoyo:true,repeat:7,immediateRender:false},w(4,26)+.35);
// ---- điểm hay nhất ----
IN('#d-h',st('diem')+.05);IN('#d-a',w(5,4));STRIKE('#d-x',w(5,10)+.2);
POP('#d-b',w(5,16),.6);
tl.fromTo('#d-b .kb',{boxShadow:'0 0 0 0 rgba(250,70,22,0)'},{boxShadow:'0 0 0 10px rgba(250,70,22,.45)',duration:.3,yoyo:true,repeat:3,immediateRender:false},w(5,17));
// ---- RTX → đám mây → Omniverse ----
IN('#r-h',st('rtx')+.05);
POP('#r-1',w(6,7),.6);IN('#r-a1',w(6,10),{f:{x:-20,y:0},t:{x:0}});
POP('#r-2',w(6,15),.6);IN('#r-a2',w(6,19),{f:{x:-20,y:0},t:{x:0}});
POP('#r-3',w(6,22),.6);
tl.fromTo('#r-3',{boxShadow:'0 0 0 0 rgba(250,70,22,0)'},{boxShadow:'0 0 0 8px rgba(250,70,22,.6)',duration:.3,yoyo:true,repeat:3,immediateRender:false},w(6,27));
// ---- sim to real ----
tl.set(['#m-k','#m-s','#m-l1','#m-n','#m-l2'],{opacity:0},0);
IN('#m-h',st('sim')+.05);
tl.set('#m-c',{opacity:0},0);tl.fromTo('#m-c',{opacity:0,y:60,scale:.9},{opacity:1,y:0,scale:1,duration:.5,ease:E,immediateRender:false},w(7,5)-.1);
tl.fromTo('#m-c .a3',{scale:1},{scale:1.08,duration:S.sim[1]-w(7,5),ease:'none',immediateRender:false},w(7,5));
POP('#m-l1',w(7,8),.6);POP('#m-n',w(7,10),.6);count('#m-cnt',w(7,10)+.1,1.1,999,'+');
POP('#m-l2',w(7,20),.6);
OUT('#m-h',w(7,24)-.2);POP('#m-k',w(7,24),.6);IN('#m-s',w(7,25));
// ---- lộn nhào + kết ----
tl.set(['#o-f','#o-cta'],{opacity:0},0);
IN('#o-q',w(8,7));POP('#o-r1',w(8,10),.6);POP('#o-r2',w(8,13),.6);
OUT(['#o-q','#o-r1','#o-r2'],w(8,22)-.2);
IN('#o-f',w(8,22));
tl.fromTo('#o-f .kb',{scale:1},{scale:1.08,duration:.14,yoyo:true,repeat:3,transformOrigin:'0% 50%',immediateRender:false},w(8,25));
IN('#o-cta',w(8,31)+.6);
// Nhịp minh họa: ngã ngửa rồi tự đứng dậy; lộn nhào
tl.to('#gb-in',{rotation:-80,y:20,duration:.3,ease:'power2.in'},w(4,9));
tl.to('#gb-in',{rotation:0,y:0,duration:.45,ease:'back.out(2)'},w(4,14));
tl.to('#gb-in',{rotation:-8,duration:.12,yoyo:true,repeat:5},w(4,18));
tl.to('#gb-in',{y:-90,duration:.25,ease:'power2.out'},w(8,8)+.1);
tl.fromTo('#gb-in',{rotation:0},{rotation:-360,duration:.55,ease:'power1.inOut',immediateRender:false},w(8,8)+.15);
tl.to('#gb-in',{y:0,duration:.35,ease:'bounce.out'},w(8,8)+.6);
tl.set('#gb-in',{rotation:0},w(8,8)+1);
'''
    js += nhip_js()
    gb = json.dumps({c: [-30, 1320, None, .72] for c in ["hook", "nhin", "sankhau", "ngu", "diem", "rtx", "sim", "lon"]})
    return scenes, js, gb


def am_luong(fps):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(P, "work/giong-dat.wav"), "-ac", "1", "-ar", "8000",
                          "-f", "s16le", "-"], capture_output=True, check=True).stdout
    a = struct.unpack(f"<{len(raw) // 2}h", raw)
    n = 8000 // fps
    r = [math.sqrt(sum(x * x for x in a[i:i + n]) / max(1, len(a[i:i + n]))) for i in range(0, len(a), n)]
    top = sorted(r)[int(len(r) * .97)] or 1
    return [min(1, v / top) for v in r]


def nhip_js():
    """Nhịp nhỏ: vẫy chào, nhảy ở ý chính, vui khi chốt ý, nháy mắt, nhép theo giọng."""
    fps = 15
    rms = am_luong(fps)
    W = {d["id"]: [c["bd"] for c in d["cum"]] for d in DOAN}
    ev = [(0.15, 1.3, "wave"), (W[1][5], W[1][5] + 1.0, "dance"),
          (W[2][14], W[2][14] + .9, "happy"), (W[2][19], W[2][19] + 1.0, "dance"),
          (W[3][19], W[3][24] + .8, "dance"),
          (W[4][26], W[4][36] + .5, "dance"),
          (W[5][16], W[5][16] + 1.0, "happy"),
          (W[6][7], W[6][7] + .8, "happy"), (W[6][27], W[6][27] + 1.0, "dance"),
          (W[7][20], W[7][20] + .8, "happy"), (W[7][24], W[7][24] + 1.1, "dance"),
          (W[8][8], W[8][8] + 1.1, "happy"), (W[8][25], W[8][25] + 1.0, "dance")]
    for a, b in zip(DOAN, DOAN[1:]):
        kt = a["bd"] + a["dai"]
        if b["bd"] - kt > .35:
            ev.append((kt + .05, b["bd"] - .05, "dance"))
    het = DOAN[-1]["bd"] + DOAN[-1]["dai"]
    ev.append((het + .1, TONG, "end"))
    blinks = [round(1.9 + k * 3.2 + (k % 3) * .4, 2) for k in range(30)]
    out, prev = [], None
    for k in range(int(TONG * fps) + 1):
        t = k / fps
        f = None
        for a, b, kind in ev:
            if a <= t < b:
                j = int((t - a) * fps)
                if kind == "wave":
                    f = "wave-a" if (j // 3) % 2 == 0 else "wave-b"
                elif kind == "dance":
                    f = ["dance-1", "dance-2", "dance-3", "dance-4"][(j // 3) % 4]
                elif kind == "happy":
                    f = "happy-anticipation" if j < 2 else "happy"
                elif kind == "end":
                    f = ["happy", "dance-2", "dance-1", "dance-2", "dance-3", "dance-4"][(j // 3) % 6]
                break
        if f is None:
            bl = next((t - b for b in blinks if 0 <= t - b < .27), None)
            if bl is not None:
                f = "blink-half" if bl < .07 or bl >= .2 else "blink-closed"
            else:
                v = rms[k] if k < len(rms) else 0
                f = "talk-open" if v > .55 else "talk-mid" if v > .22 else "idle"
        if f != prev:
            out.append((round(t, 3), f))
            prev = f
    nh = [round(x, 3) for d in DOAN for x in d["tu"]]
    return ("const NF=" + json.dumps(out) + ";let pf=null;NF.forEach(([t,f])=>{if(pf)tl.set('#f-'+pf,{opacity:0},t);"
            "tl.set('#f-'+f,{opacity:1},t);pf=f});\n"
            "const NH=" + json.dumps(nh) + ";NH.forEach(t=>tl.fromTo('#gb-voice',{y:0,scaleY:1,scaleX:1},"
            "{y:-7,scaleY:1.04,scaleX:.97,duration:.08,yoyo:true,repeat:1,ease:'sine.out',immediateRender:false},t));\n")
