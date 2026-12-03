/**
 * High-detail Canvas 2D holographic renderer for the Jarvis AI core.
 * Layered 3D neural constellation, tilted gyroscopic plasma rings (depth-split front/back),
 * radar phosphor sweep, peak-hold radial spectrum, flowing energy ribbons, quantum motes,
 * and smooth pointer parallax. Framework-free; jarvis-orb.tsx owns lifecycle.
 */
export type OrbState = 'offline' | 'idle' | 'listening' | 'thinking' | 'speaking'

interface Look {
  ar: number; ag: number; ab: number // primary colour
  br: number; bg: number; bb: number // secondary colour
  cr: number; cg: number; cb: number // accent / plasma highlight colour
  rot: number // sphere rotation speed
  ring: number // HUD ring spin multiplier
  gyro: number // 3D gyroscopic ring speed
  glow: number // glow intensity
  alpha: number // global alpha
  disp: number // level -> surface displacement gain
  spec: number // spectrum bar gain
  tight: number // rings pulled in (listening)
  think: number // orbiting data dots / synaptic surge
  core: number // inner core strength
  synapse: number // neural web visibility
}

const LOOKS: Record<OrbState, Look> = {
  offline: {
    ar: 100, ag: 116, ab: 139,
    br: 71, bg: 85, bb: 105,
    cr: 148, cg: 163, cb: 184,
    rot: 0.04, ring: 0.06, gyro: 0.08, glow: 0.24, alpha: 0.42, disp: 0, spec: 0.05, tight: 0, think: 0, core: 0.28, synapse: 0.22,
  },
  idle: {
    ar: 34, ag: 211, ab: 238,
    br: 56, bg: 189, bb: 248,
    cr: 139, cg: 92, cb: 246,
    rot: 0.22, ring: 0.48, gyro: 0.65, glow: 0.92, alpha: 0.96, disp: 0.22, spec: 0.34, tight: 0, think: 0.22, core: 0.84, synapse: 0.72,
  },
  listening: {
    ar: 165, ag: 243, ab: 252,
    br: 45, bg: 212, bb: 191,
    cr: 59, cg: 130, cb: 246,
    rot: 0.34, ring: 0.72, gyro: 1.05, glow: 1.12, alpha: 1, disp: 0.62, spec: 0.88, tight: 1, think: 0.35, core: 1.02, synapse: 0.92,
  },
  thinking: {
    ar: 251, ag: 191, ab: 36,
    br: 245, bg: 158, bb: 11,
    cr: 56, cg: 189, cb: 248,
    rot: 0.68, ring: 2.1, gyro: 2.25, glow: 1.08, alpha: 1, disp: 0.22, spec: 0.45, tight: 0.32, think: 1, core: 1.04, synapse: 1,
  },
  speaking: {
    ar: 34, ag: 211, ab: 238,
    br: 168, bg: 85, bb: 247,
    cr: 232, cg: 121, cb: 249,
    rot: 0.4, ring: 0.9, gyro: 1.35, glow: 1.28, alpha: 1, disp: 1.08, spec: 1.1, tight: 0, think: 0.45, core: 1.18, synapse: 0.95,
  },
}

const KEYS = Object.keys(LOOKS.idle) as (keyof Look)[]
const TAU = Math.PI * 2
const NB = 10 // colour buckets for sprites / bars
const SPR = 56 // dot sprite size
const GLOW = 180 // glow sprite size
const MAX_RIPPLES = 8
const MAX_DOTS = 18

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const hash = (n: number) => (((Math.sin(n * 12.9898) * 43758.5453) % 1) + 1) % 1

export interface OrbEngine {
  setState(s: OrbState): void
  setPointer(nx: number, ny: number): void
  resize(w: number, h: number, dpr: number): void
  frame(nowMs: number): void
  setReducedMotion(v: boolean): void
}

export function createOrbEngine(
  canvas: HTMLCanvasElement,
  opts: { compact: boolean; getLevel: () => number },
): OrbEngine {
  const ctx = canvas.getContext('2d')!
  const compact = opts.compact
  const N = compact ? 180 : 920
  const NBARS = compact ? 40 : 96
  const NRINGS = compact ? 2 : 4
  const NMOTES = compact ? 14 : 46
  const NGYRO = compact ? 2 : 3

  // ---- precomputed Fibonacci sphere ----
  const px = new Float32Array(N)
  const py = new Float32Array(N)
  const pz = new Float32Array(N)
  const lat = new Float32Array(N)
  const lon = new Float32Array(N)
  const seed = new Float32Array(N)
  const projX = new Float32Array(N)
  const projY = new Float32Array(N)
  const projZ = new Float32Array(N)

  const ga = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2
    const r = Math.sqrt(Math.max(0, 1 - y * y))
    const th = ga * i
    px[i] = Math.cos(th) * r
    py[i] = y
    pz[i] = Math.sin(th) * r
    lat[i] = Math.asin(y)
    lon[i] = Math.atan2(pz[i], px[i])
    seed[i] = hash(i + 1)
  }

  // ---- precomputed 3D neural constellation edges (sparse nearest neighbors on sphere) ----
  const edgeA: number[] = []
  const edgeB: number[] = []
  const edgePhase: number[] = []
  if (!compact) {
    const step = 4
    const maxDistSq = 0.24 * 0.24
    for (let i = 0; i < N; i += step) {
      let linked = 0
      for (let j = i + step; j < N && linked < 3; j += step) {
        const dx = px[i] - px[j]
        const dy = py[i] - py[j]
        const dz = pz[i] - pz[j]
        if (dx * dx + dy * dy + dz * dz < maxDistSq) {
          edgeA.push(i)
          edgeB.push(j)
          edgePhase.push(hash(i * 17 + j) * TAU)
          linked++
        }
      }
    }
  }
  const N_EDGES = edgeA.length

  // ---- spectrum bars + peak hold ----
  const barPhase = new Float32Array(NBARS)
  const barFreq = new Float32Array(NBARS)
  const barPeak = new Float32Array(NBARS)
  for (let i = 0; i < NBARS; i++) {
    barPhase[i] = hash(i * 3.17 + 7) * TAU
    barFreq[i] = 2.8 + hash(i * 5.41 + 19) * 6.5
  }

  // ---- ambient quantum motes ----
  const moteAng = new Float32Array(NMOTES)
  const moteRad = new Float32Array(NMOTES)
  const moteSpd = new Float32Array(NMOTES)
  const moteSz = new Float32Array(NMOTES)
  const motePhase = new Float32Array(NMOTES)
  for (let i = 0; i < NMOTES; i++) {
    moteAng[i] = hash(i * 7.3 + 2) * TAU
    moteRad[i] = 0.56 + hash(i * 11.1 + 5) * 0.4
    moteSpd[i] = (0.06 + hash(i * 13.7 + 9) * 0.16) * (i % 2 ? 1 : -1)
    moteSz[i] = 0.9 + hash(i * 19.3 + 11) * 1.8
    motePhase[i] = hash(i * 23.1 + 13) * TAU
  }

  // ---- 3D gyroscopic orbital rings ----
  const gyroCfg = [
    { rad: compact ? 0.72 : 0.57, tiltX: 1.08, tiltZ: 0.35, speed: 0.85, colorK: 0.12, segs: 2 },
    { rad: compact ? 0.84 : 0.66, tiltX: 1.18, tiltZ: -0.78, speed: -0.68, colorK: 0.55, segs: 3 },
    { rad: 0.74, tiltX: 0.96, tiltZ: 1.22, speed: 0.52, colorK: 0.92, segs: 2 },
  ]

  // ---- offscreen sprites ----
  const mk = (s: number) => {
    const c = document.createElement('canvas')
    c.width = c.height = s
    return c
  }
  const dotSprites: HTMLCanvasElement[] = []
  for (let i = 0; i < NB; i++) dotSprites.push(mk(SPR))
  const glowA = mk(GLOW)
  const glowB = mk(GLOW)
  const coreSpr = mk(GLOW)
  const dotCtx = dotSprites.map((c) => c.getContext('2d')!)
  const glowACtx = glowA.getContext('2d')!
  const glowBCtx = glowB.getContext('2d')!
  const coreCtx = coreSpr.getContext('2d')!

  // ---- runtime state ----
  const cur: Look = { ...LOOKS.idle }
  let target: Look = LOOKS.idle
  let state: OrbState = 'idle'
  let W = 0
  let H = 0
  let dpr = 1
  let last = 0
  let t = 0
  let yaw = 0
  let ringT = 0
  let gyroT = 0
  let lvl = 0
  let lvlPrev = 0
  let rawSm = 0
  let flick = 1
  let reduced = false
  let rippleCool = 0
  let ambientPulseCool = 1.4
  let sweep = 0
  let sweepAmt = 0
  let ptrTargetX = 0
  let ptrTargetY = 0
  let ptrX = 0
  let ptrY = 0

  const rip = new Float32Array(MAX_RIPPLES)
  const ripStrength = new Float32Array(MAX_RIPPLES)
  rip.fill(-1)

  const dotAng = new Float32Array(MAX_DOTS)
  const dotRad = new Float32Array(MAX_DOTS)
  const dotTilt = new Float32Array(MAX_DOTS)
  const dotSpd = new Float32Array(MAX_DOTS)
  for (let i = 0; i < MAX_DOTS; i++) {
    dotAng[i] = (i / MAX_DOTS) * TAU
    dotRad[i] = 0.52 + (i % 6) * 0.085
    dotTilt[i] = (i % 5) * 0.42 - 0.85
    dotSpd[i] = (0.55 + (i % 4) * 0.34) * (i % 2 ? 1 : -1)
  }

  const rgb = (r: number, g: number, b: number, a: number) =>
    `rgba(${r | 0},${g | 0},${b | 0},${a < 0 ? 0 : a > 1 ? 1 : a.toFixed(3)})`

  // 3-stop smooth palette mix: primary -> secondary -> accent
  const mixc = (k: number) => {
    const u = clamp01(k)
    if (u < 0.55) {
      const f = u / 0.55
      return [
        cur.ar + (cur.br - cur.ar) * f,
        cur.ag + (cur.bg - cur.ag) * f,
        cur.ab + (cur.bb - cur.ab) * f,
      ] as const
    }
    const f = (u - 0.55) / 0.45
    return [
      cur.br + (cur.cr - cur.br) * f,
      cur.bg + (cur.cg - cur.bg) * f,
      cur.bb + (cur.cb - cur.bb) * f,
    ] as const
  }

  function paintSprites() {
    for (let i = 0; i < NB; i++) {
      const [r, g, b] = mixc(i / (NB - 1))
      const c = dotCtx[i]
      const h = SPR / 2
      c.clearRect(0, 0, SPR, SPR)
      const gr = c.createRadialGradient(h, h, 0, h, h, h)
      gr.addColorStop(0, rgb(255, 255, 255, 1))
      gr.addColorStop(0.14, rgb(r + (255 - r) * 0.58, g + (255 - g) * 0.58, b + (255 - b) * 0.58, 0.94))
      gr.addColorStop(0.38, rgb(r, g, b, 0.42))
      gr.addColorStop(0.7, rgb(r, g, b, 0.08))
      gr.addColorStop(1, rgb(r, g, b, 0))
      c.fillStyle = gr
      c.fillRect(0, 0, SPR, SPR)
    }

    const h = GLOW / 2
    const [r1, g1, b1] = mixc(0.22)
    glowACtx.clearRect(0, 0, GLOW, GLOW)
    let gr = glowACtx.createRadialGradient(h, h, 0, h, h, h)
    gr.addColorStop(0, rgb(r1, g1, b1, 0.52))
    gr.addColorStop(0.32, rgb(r1, g1, b1, 0.2))
    gr.addColorStop(0.68, rgb(r1, g1, b1, 0.05))
    gr.addColorStop(1, rgb(r1, g1, b1, 0))
    glowACtx.fillStyle = gr
    glowACtx.fillRect(0, 0, GLOW, GLOW)

    const [r2, g2, b2] = mixc(0.92)
    glowBCtx.clearRect(0, 0, GLOW, GLOW)
    gr = glowBCtx.createRadialGradient(h, h, 0, h, h, h)
    gr.addColorStop(0, rgb(r2, g2, b2, 0.4))
    gr.addColorStop(0.38, rgb(r2, g2, b2, 0.14))
    gr.addColorStop(0.75, rgb(r2, g2, b2, 0.03))
    gr.addColorStop(1, rgb(r2, g2, b2, 0))
    glowBCtx.fillStyle = gr
    glowBCtx.fillRect(0, 0, GLOW, GLOW)

    coreCtx.clearRect(0, 0, GLOW, GLOW)
    gr = coreCtx.createRadialGradient(h, h, 0, h, h, h)
    gr.addColorStop(0, rgb(255, 255, 255, 1))
    gr.addColorStop(0.11, rgb(255, 255, 255, 0.9))
    gr.addColorStop(0.26, rgb(r1 + (255 - r1) * 0.5, g1 + (255 - g1) * 0.5, b1 + (255 - b1) * 0.5, 0.58))
    gr.addColorStop(0.55, rgb(r2, g2, b2, 0.18))
    gr.addColorStop(1, rgb(r1, g1, b1, 0))
    coreCtx.fillStyle = gr
    coreCtx.fillRect(0, 0, GLOW, GLOW)
  }

  function emitRipple(strength = 1) {
    for (let i = 0; i < MAX_RIPPLES; i++) {
      if (rip[i] < 0) {
        rip[i] = 0
        ripStrength[i] = strength
        return
      }
    }
  }

  // Helper: draw either the back half (pass === 'back') or front half (pass === 'front') of 3D tilted gyroscopic plasma rings
  function drawGyroRings(
    pass: 'back' | 'front',
    cx: number,
    cy: number,
    U: number,
    scale: number,
    coreLevel: number,
  ) {
    const persp = 3.6
    const samples = compact ? 42 : 76
    for (let gi = 0; gi < NGYRO; gi++) {
      const cfg = gyroCfg[gi]
      const rr = U * cfg.rad * scale * (1 + 0.02 * Math.sin(t * 1.9 + gi * 2.1) + coreLevel * 0.04)
      const tiltX = cfg.tiltX + ptrY * 0.28 + 0.1 * Math.sin(t * 0.65 + gi)
      const tiltZ = cfg.tiltZ + ptrX * 0.28 + t * 0.12 * (gi % 2 ? -1 : 1)
      const spin = gyroT * cfg.speed + gi * 1.7
      const cxT = Math.cos(tiltX)
      const sxT = Math.sin(tiltX)
      const czT = Math.cos(tiltZ)
      const szT = Math.sin(tiltZ)
      const [r, g, b] = mixc(cfg.colorK)

      // 1) Faint continuous orbital track
      ctx.lineWidth = compact ? 0.85 : 1.05
      ctx.strokeStyle = rgb(r, g, b, (pass === 'front' ? 0.24 : 0.1) * cur.alpha * cur.glow)
      ctx.beginPath()
      let penDown = false
      for (let s = 0; s <= samples; s++) {
        const a = (s / samples) * TAU
        const x0 = Math.cos(a)
        const y0 = Math.sin(a)
        // Tilt around X then Z
        const y1 = y0 * cxT
        const z1 = y0 * sxT
        const x2 = x0 * czT - y1 * szT
        const y2 = x0 * szT + y1 * czT
        const match = pass === 'front' ? z1 >= 0 : z1 < 0
        if (!match) {
          penDown = false
          continue
        }
        const f = persp / (persp - z1 * 0.8)
        const sx = cx + x2 * rr * f
        const sy = cy + y2 * rr * f
        if (!penDown) {
          ctx.moveTo(sx, sy)
          penDown = true
        } else {
          ctx.lineTo(sx, sy)
        }
      }
      ctx.stroke()

      // 2) Luminous plasma comet arcs traveling along each 3D orbit
      const arcSteps = compact ? 14 : 24
      const arcSpan = 0.95
      for (let sg = 0; sg < cfg.segs; sg++) {
        const head = spin + (sg / cfg.segs) * TAU
        for (let k = 0; k < arcSteps; k++) {
          const frac = 1 - k / arcSteps
          const a0 = head - (k / arcSteps) * arcSpan * Math.sign(cfg.speed)
          const a1 = head - ((k + 1) / arcSteps) * arcSpan * Math.sign(cfg.speed)
          const x0 = Math.cos(a0), y0 = Math.sin(a0)
          const y1 = y0 * cxT, z1 = y0 * sxT
          const match = pass === 'front' ? z1 >= 0 : z1 < 0
          if (!match) continue
          const x2 = x0 * czT - y1 * szT, y2 = x0 * szT + y1 * czT
          const f0 = persp / (persp - z1 * 0.8)

          const bx0 = Math.cos(a1), by0 = Math.sin(a1)
          const by1 = by0 * cxT, bz1 = by0 * sxT
          const bx2 = bx0 * czT - by1 * szT, by2 = bx0 * szT + by1 * czT
          const f1 = persp / (persp - bz1 * 0.8)

          ctx.lineWidth = (compact ? 1.8 : 2.6) * (0.35 + 0.65 * frac)
          ctx.strokeStyle = rgb(
            r + (255 - r) * 0.45 * frac,
            g + (255 - g) * 0.45 * frac,
            b + (255 - b) * 0.45 * frac,
            frac * frac * (pass === 'front' ? 0.92 : 0.34) * cur.alpha,
          )
          ctx.beginPath()
          ctx.moveTo(cx + x2 * rr * f0, cy + y2 * rr * f0)
          ctx.lineTo(cx + bx2 * rr * f1, cy + by2 * rr * f1)
          ctx.stroke()

          // Glowing head spark on front pass
          if (k === 0 && pass === 'front') {
            const hs = (compact ? 4.5 : 8.5) * (0.85 + 0.35 * coreLevel)
            const spIdx = Math.min(NB - 1, Math.round(cfg.colorK * (NB - 1)))
            ctx.globalAlpha = clamp01(0.95 * cur.alpha)
            ctx.drawImage(dotSprites[spIdx], cx + x2 * rr * f0 - hs, cy + y2 * rr * f0 - hs, hs * 2, hs * 2)
            ctx.globalAlpha = 1
          }
        }
      }
    }
  }

  function draw(dt: number) {
    const ts = reduced ? 0.3 : 1
    t += dt * ts
    const kLerp = 1 - Math.exp(-dt / 0.14)
    for (const k of KEYS) cur[k] += (target[k] - cur[k]) * kLerp
    const pLerp = 1 - Math.exp(-dt / 0.16)
    ptrX += (ptrTargetX - ptrX) * pLerp
    ptrY += (ptrTargetY - ptrY) * pLerp
    paintSprites()

    // ---- audio level ----
    let raw = clamp01(opts.getLevel() || 0)
    rawSm += (raw - rawSm) * (1 - Math.exp(-dt / 0.25))
    if (state === 'speaking') {
      const syl = Math.abs(Math.sin(t * 7.1)) * (0.55 + 0.45 * Math.sin(t * 2.3 + 1))
      const word = Math.max(0, Math.sin(t * 1.15) + 0.38)
      const synth = clamp01(syl * Math.min(1, word) * 0.92 + 0.08 * Math.sin(t * 15))
      raw = Math.max(raw, synth * (1 - clamp01(rawSm * 6)))
    } else if (state === 'listening') {
      raw = Math.max(raw, 0.08 + 0.06 * Math.sin(t * 2.8) + 0.03 * Math.sin(t * 6.3))
    } else if (state === 'thinking') {
      raw = Math.max(raw, 0.1 + 0.07 * Math.abs(Math.sin(t * 4.2)))
    } else if (state === 'idle') {
      raw = Math.max(raw * 0.45, 0.05 + 0.04 * Math.sin(t * 1.45))
    }
    lvlPrev = lvl
    lvl += (raw - lvl) * (1 - Math.exp(-(raw > lvl ? 38 : 7) * dt))

    // Emit ripples on speech peaks OR periodic subtle holographic pulses when alive
    if (!reduced && state !== 'offline') {
      rippleCool -= dt
      ambientPulseCool -= dt
      if (state === 'speaking' && lvl > 0.26 && lvl - lvlPrev > 0.004 && rippleCool <= 0) {
        emitRipple(1)
        rippleCool = 0.2
      } else if (!compact && ambientPulseCool <= 0) {
        emitRipple(state === 'idle' ? 0.55 : 0.78)
        ambientPulseCool = state === 'thinking' ? 1.3 : state === 'listening' ? 1.8 : 3.2
      }
    }

    const wantFlick = cur.think > 0.4 ? 0.76 + 0.24 * Math.sin(t * 23) * Math.sin(t * 9.3 + 1) : 1
    flick += (wantFlick - flick) * 0.45
    const coreLevel = lvl * cur.disp

    // ---- clear + layout ----
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const cx = W / 2
    const cy = H / 2
    const U = Math.min(W, H) / 2
    const breath = 0.5 + 0.5 * Math.sin(t * (state === 'offline' ? 0.5 : 1.45))
    const R0 = U * (compact ? 0.46 : 0.36) * (1 + 0.038 * breath * (1 - cur.think * 0.4) - cur.tight * 0.04)
    const scale = 1 - cur.tight * 0.05
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 1

    // ---- 1. Dual chromatic background aura (clamped inside canvas radius U) ----
    const gsA = Math.min(U, U * (0.9 + coreLevel * 0.08 + 0.04 * breath))
    ctx.globalAlpha = clamp01(0.62 * cur.glow * cur.alpha)
    ctx.drawImage(glowA, cx - gsA, cy - gsA, gsA * 2, gsA * 2)

    const oxB = Math.cos(t * 0.55) * U * 0.09
    const oyB = Math.sin(t * 0.42) * U * 0.09
    const gsB = Math.min(U - Math.hypot(oxB, oyB), U * (0.72 + coreLevel * 0.08))
    if (gsB > 4) {
      ctx.globalAlpha = clamp01(0.45 * cur.glow * cur.alpha)
      ctx.drawImage(glowB, cx + oxB - gsB, cy + oyB - gsB, gsB * 2, gsB * 2)
    }

    // ---- 2. Ambient 3D quantum motes / floating bokeh ----
    if (state !== 'offline') {
      for (let i = 0; i < NMOTES; i++) {
        const a = moteAng[i] + t * moteSpd[i] * (1 + cur.think * 0.8)
        const radWob = moteRad[i] + 0.025 * Math.sin(t * 1.4 + motePhase[i]) + coreLevel * 0.03
        const rr = U * Math.min(0.96, radWob)
        const mx = cx + Math.cos(a) * rr + ptrX * U * 0.04 * (moteRad[i] - 0.5)
        const my = cy + Math.sin(a) * rr + ptrY * U * 0.04 * (moteRad[i] - 0.5)
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.6 + motePhase[i]))
        const sz = moteSz[i] * (compact ? 1.4 : 2.2) * (0.75 + 0.45 * tw)
        const bk = Math.min(NB - 1, Math.floor(hash(i * 31) * NB))
        ctx.globalAlpha = clamp01(tw * 0.72 * cur.alpha)
        ctx.drawImage(dotSprites[bk], mx - sz, my - sz, sz * 2, sz * 2)
      }
      ctx.globalAlpha = 1
    }

    // ---- 3. Radial spectrum equalizer with floating peak-hold dots ----
    const specR = U * (compact ? 0.68 : 0.57) * (1 - cur.tight * 0.04)
    const specMax = U * (compact ? 0.2 : 0.165)
    const spinSpec = t * 0.14 * (0.35 + cur.ring)
    ctx.lineCap = 'round'
    const perBucket = Math.ceil(NBARS / NB)
    ctx.lineWidth = Math.max(1.2, ((TAU * specR) / NBARS) * 0.44)
    const peakDecay = dt * 0.55

    for (let bk = 0; bk < NB; bk++) {
      const [r, g, b] = mixc(Math.abs((bk / (NB - 1)) * 2 - 1))
      ctx.strokeStyle = rgb(r, g, b, 0.88 * cur.alpha)
      ctx.beginPath()
      for (let j = 0; j < perBucket; j++) {
        const i = bk * perBucket + j
        if (i >= NBARS) break
        const a = (i / NBARS) * TAU + spinSpec
        const wob = 0.5 + 0.5 * Math.sin(t * barFreq[i] + barPhase[i])
        const wob2 = 0.5 + 0.5 * Math.sin(t * barFreq[i] * 0.61 + barPhase[i] * 2.1)
        const sym = 0.52 + 0.48 * Math.cos((i / NBARS) * TAU * 3 + 0.4)
        const wave = 0.5 + 0.5 * Math.sin(a * 4 - t * 2.6)
        const idleBar = 0.08 + 0.09 * wob * wave + (cur.think > 0.4 ? 0.09 * Math.sin(a * 6 - t * 5.5) + 0.08 : 0)
        const e = idleBar + coreLevel * cur.spec * (0.3 + 0.7 * wob * wob2) * sym * 1.35
        const normLen = Math.min(1, e * cur.spec * 0.72 + idleBar * 0.65 + e * 0.35)
        if (normLen > barPeak[i]) barPeak[i] = normLen
        else barPeak[i] = Math.max(normLen, barPeak[i] - peakDecay)

        const len = specMax * normLen + 2
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        ctx.moveTo(cx + ca * specR, cy + sa * specR)
        ctx.lineTo(cx + ca * (specR + len), cy + sa * (specR + len))
      }
      ctx.stroke()
    }

    // Floating peak-hold beads
    if (!compact && state !== 'offline') {
      const [pr, pg, pb] = mixc(0.15)
      ctx.fillStyle = rgb(pr + (255 - pr) * 0.55, pg + (255 - pg) * 0.55, pb + (255 - pb) * 0.55, 0.8 * cur.alpha)
      ctx.beginPath()
      for (let i = 0; i < NBARS; i += 2) {
        const a = (i / NBARS) * TAU + spinSpec
        const prd = specR + specMax * barPeak[i] + 5.5
        const px0 = cx + Math.cos(a) * prd
        const py0 = cy + Math.sin(a) * prd
        ctx.moveTo(px0 + 1.3, py0)
        ctx.arc(px0, py0, 1.3, 0, TAU)
      }
      ctx.fill()
    }

    // ---- 4. Precision HUD rings + cardinal crosshairs + compass ticks ----
    ringT += dt * ts * cur.ring
    gyroT += dt * ts * cur.gyro
    const ringBase = compact ? [0.88, 0.98] : [0.71, 0.8, 0.89, 0.97]
    for (let ri = 0; ri < NRINGS; ri++) {
      const rr = U * ringBase[ri] * scale * (1 + 0.01 * Math.sin(t * 1.7 + ri))
      const dir = ri % 2 ? -1 : 1
      const ang = ringT * dir * (0.52 + ri * 0.34)
      const segs = [4, 8, 3, 12][ri]
      const gapFrac = [0.2, 0.34, 0.16, 0.48][ri]
      const [r, g, b] = mixc(ri / 3)
      const lw = compact ? 1.25 : [1.6, 1.0, 2.1, 1.1][ri]
      ctx.lineCap = 'butt'
      for (let pass = 0; pass < 2; pass++) {
        ctx.lineWidth = pass ? lw : lw * 3.8
        ctx.strokeStyle = rgb(
          pass ? r + (255 - r) * 0.4 : r,
          pass ? g + (255 - g) * 0.4 : g,
          pass ? b + (255 - b) * 0.4 : b,
          (pass ? 0.84 : 0.12) * cur.alpha * (ri === 1 ? 0.72 : 1) * (0.55 + 0.45 * cur.glow),
        )
        ctx.beginPath()
        const step = TAU / segs
        for (let s = 0; s < segs; s++) {
          const a0 = ang + s * step
          ctx.moveTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr)
          ctx.arc(cx, cy, rr, a0, a0 + step * (1 - gapFrac))
        }
        ctx.stroke()
      }

      // Precision tick marks + cardinal brackets
      if (!compact && (ri === 0 || ri === 3)) {
        const ticks = ri === 0 ? 72 : 120
        const tl = U * (ri === 0 ? 0.022 : 0.016)
        ctx.lineWidth = 1
        ctx.strokeStyle = rgb(r, g, b, 0.55 * cur.alpha)
        ctx.beginPath()
        const rt = rr + (ri === 0 ? -U * 0.032 : -U * 0.024)
        for (let k = 0; k < ticks; k++) {
          const a = (k / ticks) * TAU - ang * 0.5
          const long = k % 10 === 0 ? 2.1 : k % 5 === 0 ? 1.4 : 0.9
          ctx.moveTo(cx + Math.cos(a) * rt, cy + Math.sin(a) * rt)
          ctx.lineTo(cx + Math.cos(a) * (rt + tl * long), cy + Math.sin(a) * (rt + tl * long))
        }
        ctx.stroke()
      }
    }

    // 4 subtle cardinal aiming reticles on the outer ring
    if (!compact && state !== 'offline') {
      const [cr, cg, cb] = mixc(0.1)
      const rIn = U * 0.89 * scale
      const rOut = U * 0.96 * scale
      const rotC = t * 0.06
      ctx.lineWidth = 1.4
      ctx.strokeStyle = rgb(cr + 60, cg + 30, cb + 20, 0.55 * cur.alpha)
      ctx.beginPath()
      for (let q = 0; q < 4; q++) {
        const a = rotC + (q * TAU) / 4
        ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn)
        ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut)
      }
      ctx.stroke()
    }

    // ---- 5. Volumetric radar phosphor sweep cone + bright leading edge ----
    sweep += dt * ts * (1.05 + cur.think * 2.1)
    const sweepWant = cur.think > 0.45 ? 1 : state === 'offline' ? 0 : 0.52 + 0.48 * Math.max(0, Math.sin(t * 0.55)) ** 3
    sweepAmt += (sweepWant - sweepAmt) * 0.08
    if (sweepAmt > 0.03 && !reduced) {
      const rr = U * (compact ? 0.94 : 0.845) * scale
      const [r, g, b] = mixc(0.18)
      // Soft phosphor wedge behind radar line (full mode)
      if (!compact) {
        const wedgeSteps = 10
        for (let w = 0; w < wedgeSteps; w++) {
          const a0 = sweep - (w + 1) * 0.075
          const a1 = sweep - w * 0.075
          const fa = (1 - w / wedgeSteps) ** 2.2 * 0.075 * sweepAmt * cur.alpha
          ctx.fillStyle = rgb(r, g, b, fa)
          ctx.beginPath()
          ctx.moveTo(cx, cy)
          ctx.arc(cx, cy, rr, a0, a1)
          ctx.closePath()
          ctx.fill()
        }
      }
      ctx.lineCap = 'round'
      const trail = 16
      for (let k = 0; k < trail; k++) {
        const a1 = sweep - k * 0.042
        ctx.lineWidth = (compact ? 2.1 : 3.2) * (1 - (k / trail) * 0.6)
        ctx.strokeStyle = rgb(
          r + (255 - r) * 0.55,
          g + (255 - g) * 0.55,
          b + (255 - b) * 0.55,
          (1 - k / trail) ** 2 * 0.82 * sweepAmt * cur.alpha,
        )
        ctx.beginPath()
        ctx.arc(cx, cy, rr, a1 - 0.048, a1)
        ctx.stroke()
      }
    }

    // ---- 6. Expanding holographic shockwave ripples ----
    for (let i = 0; i < MAX_RIPPLES; i++) {
      if (rip[i] < 0) continue
      rip[i] += dt
      const p = rip[i] / 1.45
      if (p >= 1) {
        rip[i] = -1
        continue
      }
      const rr = U * (0.34 + p * 0.64)
      const [r, g, b] = mixc(p)
      const str = ripStrength[i]
      ctx.lineWidth = (2.4 * (1 - p) + 0.5) * str
      ctx.strokeStyle = rgb(r, g, b, (1 - p) ** 1.7 * 0.65 * str * cur.alpha)
      ctx.beginPath()
      ctx.arc(cx, cy, rr, 0, TAU)
      ctx.stroke()
    }

    // ---- 7. Back-half of 3D tilted gyroscopic plasma rings ----
    drawGyroRings('back', cx, cy, U, scale, coreLevel)

    // ---- 8. Project 3D Fibonacci particle sphere ----
    yaw += dt * ts * cur.rot
    const yawEff = yaw + ptrX * 0.45
    const cyw = Math.cos(yawEff)
    const syw = Math.sin(yawEff)
    const tilt = 0.36 + 0.09 * Math.sin(t * 0.35) + ptrY * 0.38
    const ct = Math.cos(tilt)
    const st = Math.sin(tilt)
    const gain = cur.disp * lvl
    const idleGain = 0.042 + 0.018 * Math.sin(t * 1.1)
    const persp = 3.2
    const sizeBase = (compact ? 0.064 : 0.032) * U
    const wA = t * 4.6
    const wB = t * 3.1
    const wC = t * 7.3
    const ph = t * 2.4
    const jit = cur.think * 0.036

    for (let i = 0; i < N; i++) {
      const la = lat[i]
      const lo = lon[i]
      const w = 0.5 * Math.sin(la * 4 - wA) + 0.3 * Math.sin(lo * 3 + wB + la) + 0.2 * Math.sin(la * 7 + lo * 2 - wC)
      const blip = Math.sin(seed[i] * 40 + ph) * 0.5 + 0.5
      const rad =
        1 +
        idleGain * Math.sin(la * 3 + lo * 2 + t * 1.3) +
        gain * (0.12 + 0.36 * w + 0.14 * blip * lvl) +
        jit * (seed[i] - 0.5) * Math.sin(t * 20 + seed[i] * 9)
      const x0 = px[i] * rad
      const y0 = py[i] * rad
      const z0 = pz[i] * rad
      const x1 = x0 * cyw + z0 * syw
      const z1 = -x0 * syw + z0 * cyw
      const y2 = y0 * ct - z1 * st
      const z2 = y0 * st + z1 * ct
      const f = persp / (persp - z2 * 0.9)
      projX[i] = cx + x1 * R0 * f
      projY[i] = cy + y2 * R0 * f
      projZ[i] = z2
    }

    // ---- 8b. 3D Neural Constellation Synapse Mesh ----
    if (!compact && N_EDGES > 0 && cur.synapse > 0.05) {
      const [sr, sg, sb] = mixc(0.28)
      const [ar, ag, ab] = mixc(0.88)
      ctx.lineWidth = 0.85
      ctx.strokeStyle = rgb(sr, sg, sb, 0.24 * cur.synapse * cur.alpha)
      ctx.beginPath()
      for (let e = 0; e < N_EDGES; e++) {
        const a = edgeA[e]
        const b = edgeB[e]
        if (projZ[a] < -0.15 || projZ[b] < -0.15) continue
        ctx.moveTo(projX[a], projY[a])
        ctx.lineTo(projX[b], projY[b])
      }
      ctx.stroke()

      // Active synaptic firing bursts along selected edges
      ctx.lineWidth = 1.5
      ctx.strokeStyle = rgb(ar + (255 - ar) * 0.4, ag + (255 - ag) * 0.4, ab + (255 - ab) * 0.4, 0.72 * cur.synapse * cur.alpha)
      ctx.beginPath()
      for (let e = 0; e < N_EDGES; e += 3) {
        const pulse = Math.sin(t * (2.6 + cur.think * 3.5) + edgePhase[e])
        if (pulse < 0.78) continue
        const a = edgeA[e]
        const b = edgeB[e]
        if (projZ[a] < 0.05 || projZ[b] < 0.05) continue
        ctx.moveTo(projX[a], projY[a])
        ctx.lineTo(projX[b], projY[b])
      }
      ctx.stroke()
    }

    // ---- 8c. Flowing 3D Plasma Energy Ribbons around sphere ----
    if (!compact && state !== 'offline') {
      const ribSamples = 56
      for (let rb = 0; rb < 3; rb++) {
        const [rr, rg, rbC] = mixc(rb === 0 ? 0.1 : rb === 1 ? 0.55 : 0.95)
        ctx.lineWidth = 1.4 + coreLevel * 1.4
        ctx.strokeStyle = rgb(rr + 40, rg + 30, rbC + 20, (0.34 + coreLevel * 0.42) * cur.alpha)
        ctx.beginPath()
        let down = false
        for (let s = 0; s <= ribSamples; s++) {
          const u = (s / ribSamples) * TAU
          const wave = 0.24 * Math.sin(u * (3 + rb) - t * (2.2 + rb * 0.7)) * (1 + coreLevel * 1.5)
          const rRib = 1.07 + 0.05 * Math.sin(u * 2 + t * 1.8 + rb)
          const lx = Math.cos(u) * Math.cos(wave) * rRib
          const ly = Math.sin(wave) * rRib
          const lz = Math.sin(u) * Math.cos(wave) * rRib
          const rotR = yawEff * (rb % 2 ? -1.2 : 1.15) + rb * 1.1
          const crR = Math.cos(rotR), srR = Math.sin(rotR)
          const x1 = lx * crR + lz * srR
          const z1 = -lx * srR + lz * crR
          const tiltR = tilt + rb * 0.55
          const y2 = ly * Math.cos(tiltR) - z1 * Math.sin(tiltR)
          const z2 = ly * Math.sin(tiltR) + z1 * Math.cos(tiltR)
          if (z2 < -0.25) {
            down = false
            continue
          }
          const f = persp / (persp - z2 * 0.9)
          const sx = cx + x1 * R0 * f
          const sy = cy + y2 * R0 * f
          if (!down) {
            ctx.moveTo(sx, sy)
            down = true
          } else {
            ctx.lineTo(sx, sy)
          }
        }
        ctx.stroke()
      }
    }

    // ---- 8d. Render Fibonacci particles ----
    for (let i = 0; i < N; i++) {
      const z2 = projZ[i]
      const depth = (z2 + 1) * 0.5
      const tw = 0.72 + 0.28 * Math.sin(t * 3.4 + seed[i] * 30)
      const a = (0.2 + 0.8 * depth) * cur.alpha * (0.72 + 0.28 * flick) * tw
      const f = persp / (persp - z2 * 0.9)
      const s = sizeBase * f * (0.58 + 0.45 * depth) * (1 + gain * 0.48) * (0.68 + 0.62 * seed[i])
      const colorMix = clamp01(((projY[i] - cy) / (R0 * 2) + 0.5) * 0.65 + seed[i] * 0.35)
      const k = Math.min(NB - 1, Math.max(0, Math.round(colorMix * (NB - 1))))
      ctx.globalAlpha = a > 1 ? 1 : a
      ctx.drawImage(dotSprites[k], projX[i] - s, projY[i] - s, s * 2, s * 2)
    }
    ctx.globalAlpha = 1

    // ---- 9. Front-half of 3D tilted gyroscopic plasma rings (over the sphere!) ----
    drawGyroRings('front', cx, cy, U, scale, coreLevel)

    // ---- 10. Orbiting data satellites with comet trails ----
    if (cur.think > 0.04 && state !== 'offline') {
      const activeDots = compact ? 5 : Math.max(5, Math.round(MAX_DOTS * clamp01(cur.think * 1.1)))
      for (let i = 0; i < activeDots; i++) {
        const rr = R0 * (1.28 + dotRad[i] * 0.92)
        const trails = compact ? 3 : 5
        for (let tr = 0; tr < trails; tr++) {
          const a = dotAng[i] + t * dotSpd[i] * (1.2 + cur.think * 0.9) - tr * 0.065 * Math.sign(dotSpd[i])
          const ox = Math.cos(a) * rr
          const oy = Math.sin(a) * rr * (0.34 + Math.abs(dotTilt[i]) * 0.52)
          const cs = Math.cos(dotTilt[i] + ptrX * 0.25)
          const sn = Math.sin(dotTilt[i] + ptrX * 0.25)
          const x = cx + ox * cs - oy * sn
          const y = cy + ox * sn + oy * cs
          const s = (compact ? 3.5 : 6.8) * (1 - tr * 0.18)
          ctx.globalAlpha = clamp01(
            (0.45 + 0.55 * cur.think) * (1 - tr * 0.21) * 0.92 * (0.65 + 0.35 * Math.sin(t * 6 + i)) * cur.alpha,
          )
          ctx.drawImage(dotSprites[tr === 0 ? 1 : i % 2 ? NB - 1 : 3], x - s, y - s, s * 2, s * 2)
        }
      }
      ctx.globalAlpha = 1
    }

    // ---- 11. Luminous plasma heart + subtle arc-reactor core rings ----
    const cs = R0 * (0.58 + 0.72 * coreLevel + 0.09 * breath) * (compact ? 1.08 : 1)
    ctx.globalAlpha = clamp01((0.42 + 0.5 * Math.min(1, coreLevel * 1.35)) * cur.core * 0.78 * flick * cur.alpha)
    ctx.drawImage(coreSpr, cx - cs, cy - cs, cs * 2, cs * 2)

    const cs2 = cs * 0.42
    ctx.globalAlpha = clamp01(0.62 * cur.core * flick * cur.alpha)
    ctx.drawImage(coreSpr, cx - cs2, cy - cs2, cs2 * 2, cs2 * 2)

    if (!compact && state !== 'offline') {
      const [lr, lg, lb] = mixc(0.1)
      ctx.globalAlpha = 1
      ctx.lineWidth = 1.2
      ctx.strokeStyle = rgb(lr + 80, lg + 40, lb + 20, (0.32 + 0.28 * breath) * cur.alpha)
      ctx.beginPath()
      ctx.arc(cx, cy, R0 * (0.32 + 0.05 * coreLevel), 0, TAU)
      ctx.stroke()
    }

    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  return {
    setState(s) {
      state = s
      target = LOOKS[s]
    },
    setPointer(nx, ny) {
      ptrTargetX = Math.max(-1, Math.min(1, nx))
      ptrTargetY = Math.max(-1, Math.min(1, ny))
    },
    resize(w, h, d) {
      W = w
      H = h
      dpr = d
      canvas.width = Math.max(1, Math.round(w * d))
      canvas.height = Math.max(1, Math.round(h * d))
    },
    frame(now) {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016
      last = now
      if (W > 0 && H > 0) draw(dt)
    },
    setReducedMotion(v) {
      reduced = v
    },
  }
}
