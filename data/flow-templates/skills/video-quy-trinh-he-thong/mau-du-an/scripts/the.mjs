// Chụp file thật (md/html) thành thẻ "cửa sổ editor" PNG. Che tên hãng chưa có quyền.
import { chromium } from '/Users/freedombuilders/Github/freedom_os/node_modules/playwright/index.mjs';
import fs from 'fs';
const R='/Users/freedombuilders/Github/freedom_os/';
const jobs=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const mask=s=>s.replace(/blue ?wind|\bBW\b/gi,m=>`<span class="mask">${'█'.repeat(m.length)}</span>`);
const f64=n=>'data:font/ttf;base64,'+fs.readFileSync('comp/assets/'+n).toString('base64');
const b=await chromium.launch(); const pg=await b.newPage({viewport:{width:1500,height:940},deviceScaleFactor:1.4});
for(const j of jobs){
  const lines=fs.readFileSync(R+j.file,'utf8').split('\n');
  const rows=[];
  for(let n=j.from;n<=Math.min(j.to,lines.length);n++){
    let t=mask(esc(lines[n-1]));
    if(/^#/.test(lines[n-1])) t=`<b class="h">${t}</b>`;
    const cls=(j.hi||[]).includes(n)?'hi':(j.bad||[]).includes(n)?'bad':'';
    rows.push(`<div class="r ${cls}"><span class="n">${n}</span><span class="t">${t}</span></div>`);
  }
  const html=`<html><head><style>
  @font-face{font-family:JB;src:url(${f64('JetBrainsMono-VF.ttf')})}
  @font-face{font-family:BV;src:url(${f64('BeVietnamPro-SemiBold.ttf')})}
  body{margin:0;background:transparent;width:1500px;height:940px}
  .w{position:absolute;inset:0;background:#15130f;border:1px solid #3a342b;border-radius:18px;overflow:hidden;font-family:JB,BV,monospace}
  .bar{height:52px;background:#1f1c17;display:flex;align-items:center;gap:10px;padding:0 20px;border-bottom:1px solid #2c2822}
  .d{width:14px;height:14px;border-radius:50%;background:#45403a}
  .tab{margin-left:18px;color:#f3ece2;font:600 19px BV;background:#15130f;padding:10px 18px;border-radius:10px 10px 0 0;position:relative;top:6px}
  .p{color:#8b8274;font:500 15px JB;margin-left:auto}
  .c{padding:16px 0}
  .r{display:flex;font-size:19px;line-height:31px;white-space:pre;color:#d9d1c4}
  .n{width:64px;text-align:right;padding-right:22px;color:#5d564b;flex:none}
  .t{overflow:hidden;text-overflow:ellipsis;padding-right:30px}
  .h{color:#FF6A1A}
  .hi{background:rgba(255,106,26,.16);box-shadow:inset 4px 0 #FF6A1A}
  .bad{background:rgba(255,60,60,.18);box-shadow:inset 4px 0 #ff3c3c}
  .mask{filter:blur(6px);color:#bdb3a4}
  </style></head><body><div class="w"><div class="bar"><i class="d"></i><i class="d"></i><i class="d"></i><span class="tab">${esc(j.file.split('/').pop())}</span><span class="p">${mask(esc(j.file.split('/').slice(-4,-1).join('/')))}</span></div><div class="c">${rows.join('')}</div></div></body></html>`;
  await pg.setContent(html); await pg.evaluate(()=>document.fonts.ready); await pg.waitForTimeout(300);
  await pg.screenshot({path:'comp/assets/card/'+j.out+'.png',omitBackground:true});
  console.log(j.out);
}
await b.close();
