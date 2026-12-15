const {chromium}=require('/Users/TEN-MAY-CUA-BAN/Github/freedom_os/node_modules/playwright');
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true});
const ctx=await b.newContext({viewport:{width:1120,height:712},deviceScaleFactor:1,locale:'en-US'});const p=await ctx.newPage();
await p.goto('https://github.com/open-jarvis/OpenJarvis',{waitUntil:'load'});await p.waitForTimeout(3000);
await p.screenshot({path:'rec/probe.png'});
const r=await p.evaluate(()=>{const q=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [s,e.textContent.trim().slice(0,40),Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]};return [q('#repo-stars-counter-star'),q('strong[itemprop=name] a'),q('[itemprop=name]'),q('.f4.my-3'),q('h2.mb-3')]});
console.log(JSON.stringify(r));await b.close();})();
