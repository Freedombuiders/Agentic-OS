// Quay màn hình trang thật từng frame (30 fps): cuộn, con trỏ, highlight cam trong trang, gõ chữ.
const {chromium}=require('/Users/TEN-MAY-CUA-BAN/Github/freedom_os/node_modules/playwright');
const fs=require('fs'),{execFileSync}=require('child_process');
const OUT=process.argv[2]; const only=process.argv.slice(3);
const VO={w:1120,h:1100}, TK={w:1120,h:712}, OP={w:840,h:825};
const ease=x=>x<0?0:x>1?1:x*x*(3-2*x);
function kf(keys,t){ if(!keys||!keys.length) return null; if(t<=keys[0][0]) return keys[0].slice(1);
  for(let i=1;i<keys.length;i++){const a=keys[i-1],b=keys[i]; if(t<=b[0]){const p=ease((t-a[0])/(b[0]-a[0])); return a.slice(1).map((v,j)=>v+(b[j+1]-v)*p);}}
  return keys[keys.length-1].slice(1);}
const SHOTS={
 gh:{url:'https://github.com/open-jarvis/OpenJarvis',vp:TK,dur:4.6,disp:960,scroll:[[0,0]],cur:[[0,600,560],[0.5,130,205],[1.4,130,210],[2.2,900,315],[3.2,880,410],[4.6,880,560]],hl:[{t:.35,rect:[58,184,118,36],blend:'multiply'},{t:1.5,text:'Personal AI, On Personal Devices'},{t:2.8,text:'Apache-2.0 license'},{t:3.5,text:'20.1k'}]},
 /*
 labs:{url:'https://labs.google/',pre:'labs',vp:TK,dur:5.25,disp:960,scroll:[[0,0],[2.4,0],[4.2,620]],cur:[[0,900,560],[1.6,560,520],[2.4,560,520],[3.4,700,600],[5.2,820,560]]},
 aghome:{url:'https://antigravity.google/',vp:VO,dur:3.0,disp:980,scroll:[[0,0]],cur:[[0,960,820],[1.0,700,700],[2.2,700,690],[3,640,660]],hl:[{t:1.25,rect:[466,528,456,74],blend:'multiply'}],clicks:[]},
 ashome:{url:'https://aistudio.google.com/welcome',vp:VO,dur:1.75,disp:980,scroll:[[0,0],[1.75,40]],cur:[[0,900,700],[1.4,170,270]],hl:[{t:.7,text:"Google's latest AI models"}]},
 sthome:{url:'https://stitch.google.com/',vp:TK,dur:2.4,disp:960,scroll:[[0,0]],cur:[[0,900,640],[.7,420,470],[2.4,430,475]],click:[{t:.8,x:420,y:470}],type:{t:.95,text:'A camping app to book campsites',cps:22},hl:[{t:1.2,rect:[330,222,482,84]}]},
 opala:{url:'https://developers.google.com/opal/faq',vp:OP,dur:1.1,disp:980,scroll:[[0,0],[1.1,20]],cur:[[0,680,520],[1.1,420,350]],hl:[{t:.35,text:'What was Opal?'}]},
 opalb:{url:'https://developers.google.com/opal/faq',vp:OP,dur:1.98,disp:980,scroll:'opal',cur:[[0,560,600],[1.0,460,420],[1.98,480,410]],hl:[{t:.12,text:'turned down as of November 17, 2026'}]},
 blog:{url:'https://blog.google/products-and-platforms/products/gemini/automate-tasks-with-skills/',vp:VO,dur:2.75,disp:980,scroll:[[0,0],[1.1,0],[2.4,560]],cur:[[0,900,800],[1.0,700,560],[2.75,600,700]],hl:[{t:.15,text:'skills in Gemini'}]},
 juhome:{url:'https://jules.google/',vp:VO,dur:2.4,disp:980,scroll:[[0,0],[2.4,60]],cur:[[0,900,800],[1.6,640,420],[2.4,620,430]],hl:[{t:1.1,text:'An Autonomous Coding Agent'}]},
 jugh:{url:'https://jules.google/',vp:VO,dur:1.98,disp:980,scroll:'gh',cur:[[0,900,900],[1.2,330,560],[1.98,320,570]],hl:[{t:.25,text:'GitHub Integration'}]},
*/};
const INIT=`(()=>{const st=document.createElement('style');st.textContent='html,body{scroll-behavior:auto!important}::-webkit-scrollbar{display:none}';document.documentElement.appendChild(st);})()`;
async function setup(p){await p.evaluate(()=>{
  const st=document.createElement('style');st.textContent='html,body,*{scroll-behavior:auto!important}::-webkit-scrollbar{display:none}#__cur{position:fixed;left:0;top:0;width:30px;height:30px;z-index:2147483647;pointer-events:none;transform-origin:4px 3px}mark.__hl{color:inherit;background:linear-gradient(#fa4616,#fa4616) no-repeat left/0% 100%;border-radius:6px;padding:0 .12em;-webkit-box-decoration-break:clone;box-decoration-break:clone}';
  document.head.appendChild(st);
  const c=document.createElement('div');c.id='__cur';const NS='http://www.w3.org/2000/svg';const sv=document.createElementNS(NS,'svg');sv.setAttribute('width','30');sv.setAttribute('height','30');sv.setAttribute('viewBox','0 0 30 30');const pa=document.createElementNS(NS,'path');pa.setAttribute('d','M4 3 L4 24 L9.5 18.6 L13.2 27 L16.8 25.4 L13.2 17.2 L21 17.2 Z');pa.setAttribute('fill','#111');pa.setAttribute('stroke','#fff');pa.setAttribute('stroke-width','2');pa.setAttribute('stroke-linejoin','round');sv.appendChild(pa);c.appendChild(sv);document.body.appendChild(c);
  window.__marks=[];
  window.__mk=(phrase)=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n,cands=[];
    while(n=w.nextNode()){const i=n.data.indexOf(phrase); if(i<0) continue; const el=n.parentElement; const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue;
      if(el.checkVisibility&&!el.checkVisibility({opacityProperty:true,visibilityProperty:true})) continue; cands.push([n,i,r]);}
    cands.sort((a,b)=>((a[2].top>=0&&a[2].top<innerHeight)?0:1)-((b[2].top>=0&&b[2].top<innerHeight)?0:1));
    for(const [n,i] of cands.slice(0,1)){
      const rng=document.createRange();rng.setStart(n,i);rng.setEnd(n,i+phrase.length);const m=document.createElement('mark');m.className='__hl';rng.surroundContents(m);window.__marks.push(m);return window.__marks.length-1;}
    return -1;};
  window.__hp=(k,p)=>{const m=window.__marks[k]; if(!m) return; if(m.__box){m.style.width=(p*m.__box[2])+'px';return;} m.style.backgroundSize=(p*100)+'% 100%'; m.style.color=p>.35?'#fff':'';};
  window.__mr=(r,bl)=>{const d=document.createElement('div');d.style.cssText=`position:fixed;left:${r[0]}px;top:${r[1]}px;height:${r[3]}px;width:0;background:#fa4616;mix-blend-mode:${bl};border-radius:10px;z-index:2147483646;pointer-events:none`;d.__box=r;document.body.appendChild(d);window.__marks.push(d);return window.__marks.length-1;};
});}
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required','--hide-scrollbars']});
  for(const [name,s] of Object.entries(SHOTS)){ if(only.length&&!only.includes(name)) continue;
    const ctx=await b.newContext({viewport:{width:s.vp.w,height:s.vp.h},deviceScaleFactor:2,locale:'en-US',bypassCSP:true});
    const p=await ctx.newPage(); await p.goto(s.url,{waitUntil:'load',timeout:60000}); await p.waitForTimeout(4500);
    // dọn banner cookie nếu có
    for(const t of ['Accept all','Got it','OK, got it','No thanks']){const bt=p.getByRole('button',{name:t,exact:true}); if(await bt.count().catch(()=>0)) await bt.first().click({timeout:1500}).catch(()=>{});}
    if(s.pre==='labs'){for(let k=0;k<6;k++){const ok=await p.evaluate(()=>[...document.querySelectorAll('h2')].some(h=>h.textContent.trim()=='Stitch'&&h.checkVisibility({opacityProperty:true})&&getComputedStyle(h).opacity>0.95&&h.getBoundingClientRect().left>0&&h.getBoundingClientRect().right<innerWidth)); if(ok) break; await p.getByRole('button',{name:'Next experiment'}).first().click({timeout:2000}).catch(()=>{}); await p.waitForTimeout(1800);} await p.waitForTimeout(1200);}
    await setup(p);
    let scroll=s.scroll;
    if(scroll==='opal'){const y=await p.evaluate(()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()) if(n.data.includes('turned down as of')) return n.parentElement.getBoundingClientRect().top+scrollY;return 0;}); scroll=[[0,Math.max(0,y-380)],[1.98,Math.max(0,y-360)]];}
    if(scroll==='gh'){const y=await p.evaluate(()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()) if(n.data.includes('GitHub Integration')) return n.parentElement.getBoundingClientRect().top+scrollY;return 0;}); scroll=[[0,y-420],[1.98,y-300]];}
    const hls=[]; for(const h of (s.hl||[])) hls.push({...h,k:h.rect?await p.evaluate(r=>window.__mr(r[0],r[1]),[h.rect,h.blend||'screen']):await p.evaluate(t=>window.__mk(t),h.text)});
    console.log(name,'hl',hls.map(h=>h.k));
    const dir=`${OUT}/${name}`; fs.rmSync(dir,{recursive:true,force:true}); fs.mkdirSync(dir,{recursive:true});
    const N=Math.round(s.dur*30); let typed=0;
    for(let i=0;i<N;i++){const t=i/30;
      const sy=kf(scroll,t); const cu=kf(s.cur,t);
      let clickScale=1; for(const c of (s.click||[])){ if(t>=c.t&&t<c.t+1/30){await p.mouse.click(c.x,c.y);} if(t>=c.t&&t<c.t+.2) clickScale=.82; }
      if(s.type&&t>=s.type.t){const want=Math.min(s.type.text.length,Math.floor((t-s.type.t)*s.type.cps)); if(want>typed){await p.keyboard.type(s.type.text.slice(typed,want)); typed=want;}}
      await p.evaluate(([sy,cx,cy,cs,hp])=>{ if(sy!==null) window.scrollTo(0,sy); const c=document.getElementById('__cur'); c.style.transform=`translate(${cx}px,${cy}px) scale(${cs})`; hp.forEach(([k,v])=>window.__hp(k,v)); },
        [sy?sy[0]:null,cu[0],cu[1],clickScale,hls.map(h=>[h.k,Math.max(0,Math.min(1,(t-h.t)/.3))])]);
      await p.screenshot({path:`${dir}/${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:92});
    }
    const outH=Math.round(s.disp*s.vp.h/s.vp.w/2)*2;
    execFileSync('ffmpeg',['-v','error','-y','-framerate','30','-i',`${dir}/%04d.jpg`,'-vf',`scale=${s.disp}:${outH}:flags=lanczos,setsar=1`,'-c:v','libx264','-crf','15','-preset','slow','-pix_fmt','yuv420p','-g','15',`${OUT}/rec-${name}.mp4`]);
    console.log('done',name,N,'frames',s.disp+'x'+outH, p.url());
    await ctx.close();
  }
  await b.close();
})();
