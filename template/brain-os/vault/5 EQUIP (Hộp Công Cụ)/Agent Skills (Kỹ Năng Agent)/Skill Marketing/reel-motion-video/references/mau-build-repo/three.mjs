// Real Three.js layer for scene A: 283 agent cards (one per agent file, coloured by division) swirl around the hook,
// then fly onto the z = 0 plane where they form the org bar chart. One sales card flies out and grows into the
// screenshot frame of scene B. Renders from HyperFrames time (hf-seek). Never write the CSS url-function in this script:
// the renderer rewrites it and breaks the module (see kinh-nghiem.md).
// T = absolute times + layout, built in build.mjs.

export function threeLayer(T, z) {
  return `
    <div id="three-wrap" class="clip" data-start="0" data-duration="${T.hide}" data-track-index="${z}"
      style="position:absolute;left:0;top:0;width:1080px;height:1920px;z-index:${z}">
      <canvas id="three-layer" width="1080" height="1920" style="width:1080px;height:1920px;display:block"></canvas>
    </div>
    <script type="module">
      import * as THREE from "./assets/vendor/three.mjs";
      const T = ${JSON.stringify(T)};
      const W = 1080, HH = 1920, FOV = 30, DIST = 40;
      const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
      const prog = (t, a, d) => clamp((t - a) / d);
      const eOut = (x) => 1 - Math.pow(1 - x, 3);
      const eIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
      const lerp = (a, b, x) => a + (b - a) * x;
      let seed = 283; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

      // screen px on the z = 0 plane ↔ world units (camera at (0,0,DIST) looking at the origin)
      const K = (2 * DIST * Math.tan((FOV / 2) * Math.PI / 180)) / HH;
      const wx = (px) => (px - W / 2) * K, wy = (py) => (HH / 2 - py) * K;

      const canvas = document.getElementById("three-layer");
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1); renderer.setSize(W, HH, false); renderer.setClearColor(0x000000, 0);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV, W / HH, 0.1, 200);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x131628, 1.7));
      const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(4, 6, 12); scene.add(key);
      const rim = new THREE.PointLight(0x6F00FF, 30, 40, 1.4); // brand purple rim light rim.position.set(-6, 4, 6); scene.add(rim);

      // one card per agent: division r, index j inside it
      const cards = [];
      T.divs.forEach((d, r) => { for (let j = 0; j < d.n; j++) cards.push({ r, j, c: new THREE.Color(d.c) }); });
      const N = cards.length;
      const geo = new THREE.BoxGeometry(1, 1, 0.06);
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.15 });
      const mesh = new THREE.InstancedMesh(geo, mat, N);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      const DARK = new THREE.Color("#1A1E26");
      const HOOK_W = 34 * K, HOOK_H = 48 * K;
      cards.forEach((k, i) => {
        // hook: a tall slow vortex around the number
        k.th = rnd() * Math.PI * 2; k.rad = 3.6 + rnd() * 7.5; k.y = (rnd() - 0.5) * 19; k.ph = rnd() * 6.28;
        k.rx = (rnd() - 0.5) * 1.6; k.rz = (rnd() - 0.5) * 1.2; k.sx = (rnd() - 0.5) * 0.9; k.sz = (rnd() - 0.5) * 0.7;
        k.sp = 0.16 + rnd() * 0.12;
        // org chart cell
        const O = T.org;
        k.tx = wx(O.cellX + k.j * O.cellP + O.cellW / 2); k.ty = wy(O.y0 + k.r * O.pitch + O.pitch / 2);
        k.td = T.fly.t0 + k.r * T.fly.row + k.j * T.fly.cell;
        k.vd = T.pick + 0.1 + rnd() * 0.35;
        k.pick = k.r === T.pickRow && k.j === 0;
      });
      const hookAt = (k, t) => {
        const a = k.th + k.sp * t;
        return { p: [Math.cos(a) * k.rad, k.y + 0.3 * Math.sin(t * 0.6 + k.ph), Math.sin(a) * k.rad - 5], r: [k.rx + k.sx * t, -a + Math.PI / 2, k.rz + k.sz * t] };
      };
      // lit factor of a row: focus events [[time, [rows]]]; a null list lights every row
      const lit = (r, t) => { let f = 1; for (const [te, rows] of T.focus) f = lerp(f, !rows || rows.includes(r) ? 1 : 0.24, eIO(prog(t, te, 0.3))); return f; };

      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
      function renderAt(t) {
        // camera: slow orbit during the hook, settles exactly at (0,0,DIST) before the cards land
        const set = eIO(prog(t, T.fly.t0 - 0.3, 1.5));
        const a = lerp(0.38 - 0.02 * t, 0, set), d = lerp(30 + 0.5 * t, DIST, set), y = lerp(2.2, 0, set);
        camera.position.set(Math.sin(a) * d, y, Math.cos(a) * d); camera.lookAt(0, 0, 0);
        // the cards step back while the GitHub page is on screen
        const ghDim = 0.82 - 0.5 * (eIO(prog(t, T.s2 - 0.2, 0.4)) - eIO(prog(t, T.fly.t0, 0.5)));
        const intro = eOut(prog(t, 0, 0.9));
        cards.forEach((k, i) => {
          let p, r, sw, sh, bright = ghDim;
          const u = eIO(prog(t, k.td, T.fly.dur));
          if (u <= 0) { const h = hookAt(k, t); p = h.p; r = h.r; sw = HOOK_W; sh = HOOK_H; }
          else {
            const h = hookAt(k, k.td);
            p = [lerp(h.p[0], k.tx, u), lerp(h.p[1], k.ty, u), lerp(h.p[2], 0, u) + Math.sin(Math.PI * u) * 3.5];
            r = h.r.map((x) => x * (1 - u)); sw = lerp(HOOK_W, T.org.cellW * K, u); sh = lerp(HOOK_H, T.org.cellH * K, u);
            bright = lerp(ghDim, lit(k.r, t), u);
          }
          let c = k.c;
          if (k.pick) {
            // the sales card leaves the chart and becomes the screenshot frame of scene B
            const w = eIO(prog(t, T.pick, 0.9));
            if (w > 0) {
              p = [lerp(p[0], wx(T.frame.cx), w), lerp(p[1], wy(T.frame.cy), w), p[2] + Math.sin(Math.PI * w) * 6];
              r = [0, Math.PI * 2 * w, 0]; sw = lerp(sw, T.frame.w * K, w); sh = lerp(sh, T.frame.h * K, w);
              bright = lerp(bright, 1, w); c = col.copy(k.c).lerp(DARK, eIO(prog(t, T.pick + 0.35, 0.5)));
            }
          } else {
            const vv = eIO(prog(t, k.vd, 0.45));
            sw *= 1 - vv; sh *= 1 - vv; p = [p[0], p[1], p[2] - 6 * vv];
          }
          const sc = intro * (k.pick ? 1 : 1);
          v.set(p[0], p[1], p[2]); e.set(r[0], r[1], r[2]); q.setFromEuler(e); s.set(Math.max(1e-4, sw * sc), Math.max(1e-4, sh * sc), 1);
          m4.compose(v, q, s); mesh.setMatrixAt(i, m4);
          mesh.setColorAt(i, (c === col ? col : col.copy(c)).multiplyScalar(bright));
        });
        mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        rim.intensity = 30 * (1 - set);
        renderer.render(scene, camera);
      }
      window.addEventListener("hf-seek", (ev) => renderAt(ev.detail.time));
      renderAt(window.__hfThreeTime || 0);
    </script>`;
}
