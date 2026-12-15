#!/usr/bin/env python3
"""Điều khiển plugin 10X Tony Business Growth OS (id tony-who10x-engine) qua Obsidian CLI.
Dùng:  th.py screen | schema <kind> | list <kind> | get <kind> <id> | patch <kind> <id> <file.json> | create <kind> <file.json>
kind: customer · contract · lead · offer · content · channel · experiment · researchProfile (và mọi kind khác của plugin cho list/get/patch).
Obsidian phải đang mở vault tony-brain. Ghi luôn đi qua engine của plugin (đúng mã 10X-…, nhật ký, định dạng file)."""
import base64, json, subprocess, sys

def ev(js):
    out = subprocess.run(["obsidian", "eval", f"code={js}"], capture_output=True, text=True).stdout.strip()
    if out.startswith("=>"): out = out[2:].strip()
    return out

ENG = "const e=await app.plugins.plugins['tony-who10x-engine'].getEngine();if(!e.ready)await e.load();"
def b64(obj): return base64.b64encode(json.dumps(obj, ensure_ascii=False).encode()).decode()
DEC = "JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('{}'),c=>c.charCodeAt(0))))"

def main(a):
    if not a: print(__doc__); return
    cmd = a[0]
    if cmd == "screen":
        print(ev("(()=>{const x=document.querySelector('.kw-app');if(!x)return JSON.stringify({open:false});const q=s=>x.querySelector(s)?.textContent?.trim();"
                 "const quick=x.querySelector('.kw-mr-quick');return JSON.stringify({screen:q('.kw-nav-on .kw-nav-tx'),tab:[...x.querySelectorAll('.kw-subtab.kw-active')].map(t=>t.textContent),"
                 "selected:q('.kw-table tr.kw-selected'),detail:[...x.querySelectorAll('.kw-split-detail h2,.kw-mr-head h2')].map(h=>h.textContent.trim()).slice(0,2),"
                 "unsavedQuick:quick?[...quick.querySelectorAll('input')].map(i=>i.value).filter(Boolean):[]})})()"))
    elif cmd == "schema":
        print(ev("(()=>{const f=globalThis.__TH10X.fields['%s']||[];return f.filter(x=>x.type!=='files').map(x=>[x.section||'',x.key,x.label,x.type,"
                 "(x.choices||[]).join('|')||(x.options||[]).map(o=>o.value+'='+o.label).join('|')].join(' ¦ ')).join('\\n')})()" % a[1]))
    elif cmd == "list":
        print(ev("(async()=>{%sreturn JSON.stringify(e.list('%s').map(r=>({id:r.id,name:r.displayName||r.fullName||r.anonymousName||r.name||r.serviceType||'',customerId:r.customerId})))})()" % (ENG, a[1])))
    elif cmd == "get":
        print(ev("(async()=>{%sconst r=e.get('%s','%s');if(!r)return 'null';const o={};for(const[k,v]of Object.entries(r)){if(v===''||v===null||(Array.isArray(v)&&!v.length)||v===false)continue;o[k]=v}return JSON.stringify(o)})()" % (ENG, a[1], a[2])))
    elif cmd == "patch":
        p = json.load(open(a[3], encoding="utf-8"))
        print(ev("(async()=>{%sconst p=%s;await e.patch('%s','%s',p);const r=e.get('%s','%s');return JSON.stringify({id:r.id,rev:r.revision,khongKhop:Object.keys(p).filter(k=>JSON.stringify(r[k])!==JSON.stringify(p[k]))})})()"
                 % (ENG, DEC.format(b64(p)), a[1], a[2], a[1], a[2])))
    elif cmd == "create":
        p = json.load(open(a[2], encoding="utf-8"))
        print(ev("(async()=>{%sconst p=%s;const r=await e.create('%s',p,'user',{audit:'Tạo từ Claude Code theo lời Tony'});return JSON.stringify({id:r.id})})()"
                 % (ENG, DEC.format(b64(p)), a[1])))
    else: print(__doc__)

if __name__ == "__main__": main(sys.argv[1:])
