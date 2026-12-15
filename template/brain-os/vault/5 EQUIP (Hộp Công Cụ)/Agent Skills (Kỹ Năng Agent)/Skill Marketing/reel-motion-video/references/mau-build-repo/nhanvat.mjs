// Tony Hoang cartoon host (kit: tony-brain/_ASSETS/Attachments/Brand/Tony Hoang/09-nhan-vat, skill mkt-reel-nhan-vat).
// One pose per voice block, Rhubarb lip-sync (one mouth patch on at a time), blinks, an emotion mark around the head.
// Port of the character part of mkt-reel-nhan-vat/mau-build/dung.py; marks recoloured for the dark brand background.
// Template copy (reel-motion-video/references/mau-build-repo): TU below is the OpenJarvis v3 example — rewrite it per video. How to wire it: khung-build-repo.md.
import fs from 'fs';
import path from 'path';

const KH = 1.1676 * 0.88, NX = 860; // same size and mouth anchor as the kit template: stands in the bottom-right corner
const MAP = { A: 'dong', X: 'dong', B: 'rang', C: 'he', D: 'mo', E: 'tron', F: 'chu', G: 'rang-moi', H: 'luoi' };
const DU_PHONG = { rang: 'he', chu: 'tron', 'rang-moi': 'he', luoi: 'he' }; // 4-mouth poses borrow the nearest shape

// Pose + emotion mark per voice block (1-based). Marks: null · 'soc' · 'buon' · 'lap-lanh' · 'hoi'.
export const TU = {
  1: ['buon', 'buon'], 2: ['nhun-vai', null], 3: ['gio-ngon', null], 4: ['soc', 'soc'], 5: ['like', null],
  6: ['chi-len', null], 7: ['gioi-thieu', null], 8: ['chi-len', null], 9: ['an-mung', 'lap-lanh'], 10: ['chi-len', null],
  11: ['gioi-thieu', null], 12: ['chi-len', null], 13: ['like', null], 14: ['chi-len', null], 15: ['gioi-thieu', null],
  16: ['an-mung', 'lap-lanh'], 17: ['dien-thoai-like', null], 18: ['like', null],
};

const r3 = (x) => +x.toFixed(3);
const SAO = 'M0 -26 C4 -6 6 -4 26 0 C6 4 4 6 0 26 C-4 6 -6 4 -26 0 C-6 -4 -4 -6 0 -26 Z';

function net(i, loai, d) {
  if (!loai) return '';
  const k = d.s / 0.6, hx = d.mx, hy = d.my - 120 * k, p = [];
  if (loai === 'soc') {
    for (let g = -165; g < -10; g += 22) {
      const a = (g * Math.PI) / 180, r0 = 175 * k, r1 = 215 * k;
      p.push(`<path d="M${(hx + r0 * Math.cos(a)).toFixed(0)} ${(hy + r0 * Math.sin(a)).toFixed(0)} L${(hx + r1 * Math.cos(a)).toFixed(0)} ${(hy + r1 * Math.sin(a)).toFixed(0)}" />`);
    }
  } else if (loai === 'buon') {
    p.push(`<path class="giot" d="M${(hx + 150 * k).toFixed(0)} ${(hy - 80 * k).toFixed(0)} q-18 26 0 36 q18 -10 0 -36 Z" />`);
    for (const dx of [-50, 0, 50]) p.push(`<path d="M${(hx + dx * k).toFixed(0)} ${(hy - 245 * k).toFixed(0)} l0 34" stroke-dasharray="8 9" />`);
  } else if (loai === 'lap-lanh') {
    for (const [dx, dy, sc] of [[-230, -150, 1.1], [215, -190, 0.9], [-150, -290, 0.7], [250, -40, 0.75]]) {
      p.push(`<path class="sao" transform="translate(${(hx + dx * k).toFixed(0)} ${(hy + dy * k).toFixed(0)}) scale(${(sc * k).toFixed(2)})" d="${SAO}" />`);
    }
  } else if (loai === 'hoi') {
    for (const [dx, dy, rot] of [[-260, -40, -14], [235, -150, 12]]) {
      const x = Math.min(hx + dx * k, 1000).toFixed(0), y = (hy + dy * k).toFixed(0);
      p.push(`<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})">?</text>`);
    }
  }
  return `<svg class="net" id="net${i}" data-layout-allow-overlap viewBox="0 0 1080 1920">${p.join('')}</svg>`;
}

export function nhanVat(ROOT, blocks, TOTAL) {
  const dir = path.join(ROOT, 'assets/nhan-vat');
  const vung = JSON.parse(fs.readFileSync(path.join(dir, 'vung.json'), 'utf8'));
  const cat = JSON.parse(fs.readFileSync(path.join(dir, 'cat.json'), 'utf8'));
  const cues = JSON.parse(fs.readFileSync(path.join(ROOT, 'nguon/rhubarb.json'), 'utf8')).mouthCues;
  const mieng = [];
  for (const c of cues) { const s = MAP[c.value]; if (!mieng.length || mieng[mieng.length - 1][1] !== s) mieng.push([r3(c.start), s]); }
  mieng.push([r3(blocks[blocks.length - 1].e + 0.05), 'dong']);
  const doi = blocks.map((b, i) => (i ? r3(b.s - 0.12) : 0));
  const tt = blocks.map((b) => TU[b.i][0]), nets = blocks.map((b) => TU[b.i][1]);
  const chop = []; let t = 1.2;
  while (t < TOTAL - 0.5) { if (doi.every((d) => Math.abs(t - d) > 0.2)) chop.push(r3(t)); t += 3.3 + (chop.length % 3) * 0.35; }

  const dat = {};
  const poses = [...new Set(tt)].map((p) => {
    const s = KH / cat[p], [mx, my] = vung._neo[p];
    const left = NX - s * mx, top = 1920 - s * 1024;
    dat[p] = { s, mx: left + s * mx, my: top + s * my };
    const co = Object.keys(vung).filter((k) => !k.startsWith('_') && k.startsWith(p + '-'));
    const lop = [`<img class="than" src="assets/nhan-vat/${p}.png" />`];
    for (const key of co) {
      const st = key.slice(p.length + 1), [x0, y0, x1, y1] = vung[key];
      let cls = 'e';
      if (!st.startsWith('mat')) {
        const ten = st.slice('mieng-'.length);
        const bu = Object.entries(DU_PHONG).filter(([x, f]) => f === ten && !co.includes(`${p}-mieng-${x}`)).map(([x]) => x);
        cls = 'm ' + [ten, ...bu].map((x) => 'm-' + x).join(' ');
      }
      lop.push(`<img class="${cls}" src="assets/nhan-vat/${p}-${st}.png" style="left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px" />`);
    }
    return `<div class="tt" id="tt-${p}" style="left:${left.toFixed(1)}px;top:${top.toFixed(1)}px;width:${(1024 * s).toFixed(1)}px;height:${(1024 * s).toFixed(1)}px"><div class="sc" style="transform:scale(${s.toFixed(4)})">${lop.join('')}</div></div>`;
  });
  const marks = nets.map((k, i) => net(i, k, dat[tt[i]])).filter(Boolean);

  return {
    id: 'nv', start: 0, dur: TOTAL,
    css: `
#root{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.in{position:absolute;inset:0;transform-origin:${NX}px 1920px}
.tt{position:absolute;opacity:0;transform-origin:50% 100%}
.sc{position:absolute;left:0;top:0;width:1024px;height:1024px;transform-origin:0 0}
.sc img{position:absolute;display:block} .sc .than{left:0;top:0;width:1024px;height:1024px}
.sc .m,.sc .e{opacity:0}
/* emotion marks: lavender on the dark brand background (the kit template draws them navy on white) */
.net{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:visible;opacity:0}
.net path{fill:none;stroke:#C9A7FF;stroke-width:6;stroke-linecap:round;stroke-linejoin:round}
.net .giot{fill:#131628;stroke-width:5} .net .sao{fill:#C9A7FF;stroke:none}
.net text{font:800 92px/1 'BVP';fill:#C9A7FF}
`,
    html: () => `<div id="root" data-composition-id="nv" data-width="1080" data-height="1920">
        <div class="in">
          ${poses.join('\n          ')}
        </div>
        ${marks.join('\n        ')}
      </div>`,
    data: { T: TOTAL, mieng, doi, tt, net: nets, chop },
    js: (H, D) => {
      const { tl, $, $$ } = H;
      const inn = $('.in');
      tl.to(inn, { y: -6, duration: 1.3, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(D.T / 1.3) }, 0);
      tl.to(inn, { rotation: 0.8, duration: 1.9, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(D.T / 1.9) }, 0);
      D.tt.forEach((p, i) => {
        const t = D.doi[i];
        if (i > 0 && D.tt[i - 1] === p) return;
        if (i > 0) tl.set($('#tt-' + D.tt[i - 1]), { opacity: 0 }, t);
        tl.set($('#tt-' + p), { opacity: 1 }, t);
        tl.fromTo($('#tt-' + p), { scale: i ? 0.96 : 0.9, y: i ? 12 : 60 }, { scale: 1, y: 0, duration: i ? 0.16 : 0.3, ease: 'back.out(2)' }, t);
      });
      const all = (c) => $$('.m-' + c);
      tl.set(all('dong'), { opacity: 1 }, 0);
      let cu = 'dong';
      D.mieng.forEach(([t, s]) => {
        if (s === cu) return;
        if (all(cu).length) tl.set(all(cu), { opacity: 0 }, t);
        if (all(s).length) tl.set(all(s), { opacity: 1 }, t);
        cu = s;
      });
      const eyes = $$('.e');
      D.chop.forEach((t) => { tl.set(eyes, { opacity: 1 }, t); tl.set(eyes, { opacity: 0 }, t + 0.1); });
      D.net.forEach((k, i) => {
        if (!k) return;
        const el = $('#net' + i), a = D.doi[i] + 0.08, b = i + 1 < D.doi.length ? D.doi[i + 1] : D.T;
        tl.set(el, { opacity: 1 }, a);
        tl.fromTo(Array.from(el.children), { opacity: 0, scale: 0.6, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2.2)', stagger: 0.05 }, a);
        if (k === 'buon') tl.fromTo(Array.from(el.querySelectorAll('.giot')), { y: -10 }, { y: 26, duration: 1.2, ease: 'power1.in' }, a + 0.2);
        if (k === 'lap-lanh') tl.to(Array.from(el.querySelectorAll('.sao')), { rotation: 25, duration: 1.2, ease: 'sine.inOut', transformOrigin: '50% 50%' }, a + 0.2);
        tl.to(el, { opacity: 0, duration: 0.15 }, b - 0.15);
      });
    },
  };
}
