import { createContext, useContext, type RefObject, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Bounds, Html, OrbitControls, RoundedBox, Sparkles, useBounds } from '@react-three/drei'
import * as THREE from 'three'
import { botCityI18n } from '@/i18n/bot-city'
import { BRAIN_BADGE, BRAIN_DOT, formatBotBrain } from './brain'
import type { BotState, BotStatus } from './model'

/** Văn phòng 3D: mỗi phòng theo sơ đồ Cấu trúc, mỗi bot ngồi một bàn, bot chờ duyệt đi ra quầy "Waiting on you". */

export interface SceneApi {
  zoomBy: (f: number) => void
  fit: () => void
}

type V2 = [number, number] // [x, z]

const DX = 2.4 // khoảng cách bàn theo x
const DZ = 2.3 // khoảng cách bàn theo z
const PAD = 1.0
const CORR = 1.7
const GAPX = 0.2
const SPEED = 1.9
const SLOT_W = 0.95

interface Desk { state: BotState; x: number; z: number; laneX: number; seat: V2; room: Room }
interface Room { name: string; x: number; z: number; w: number; d: number; doorX: number; row: number; tint: number; desks: Desk[] }
interface Layout {
  rooms: Room[]
  desks: Map<string, Desk>
  spineX: number
  rowCorr: number[]
  lastRow: number
  commons: { x0: number; x1: number; z0: number; z1: number; walkZ: number; slotZ: number; counterZ: number; cx: number }
  floor: { x0: number; x1: number; z0: number; z1: number }
}

function buildLayout(states: BotState[]): Layout {
  const groups = new Map<string, BotState[]>()
  for (const s of states) {
    const k = s.department || s.bot.section?.trim() || 'Lobby'
    groups.set(k, [...(groups.get(k) ?? []), s])
  }
  const names = [...groups.keys()]
  const raw = names.map((name, i) => {
    const bots = groups.get(name)!
    const cols = bots.length <= 1 ? 1 : Math.min(3, Math.max(2, Math.ceil(Math.sqrt(bots.length))))
    const rows = Math.ceil(bots.length / cols)
    return { name, bots, cols, w: cols * DX + PAD * 2, d: 0.85 + rows * DZ, tint: i }
  })
  const n = raw.length
  const perRow = Math.max(1, Math.ceil(Math.sqrt(n)))
  const rooms: Room[] = []
  const desks = new Map<string, Desk>()
  const rowCorr: number[] = []
  let zc = 0
  const rowWidth = (row: typeof raw) => row.reduce((sum, r) => sum + r.w + GAPX, -GAPX)
  const totalW = Math.max(9, ...raw.map((_, i) => i % perRow === 0 ? rowWidth(raw.slice(i, i + perRow)) : 0))
  let rowEnd = 0
  const rowCount = Math.ceil(n / perRow)
  for (let r = 0; r < rowCount; r++) {
    const row = raw.slice(r * perRow, (r + 1) * perRow)
    const rowD = Math.max(...row.map((x) => x.d))
    let xc = (totalW - rowWidth(row)) / 2
    for (const rr of row) {
      const room: Room = { name: rr.name, x: xc, z: zc, w: rr.w, d: rowD, doorX: xc + rr.w / 2, row: r, tint: rr.tint, desks: [] }
      rr.bots.forEach((s, i) => {
        const c = i % rr.cols
        const rw = Math.floor(i / rr.cols)
        const x = xc + PAD + DX / 2 + c * DX
        const z = zc + 0.95 + rw * DZ
        const desk: Desk = { state: s, x, z, laneX: x - DX / 2, seat: [x, z + 0.72], room }
        room.desks.push(desk)
        desks.set(s.bot.id, desk)
      })
      rooms.push(room)
      xc += rr.w + GAPX
    }
    rowEnd = zc + rowD
    if (r < rowCount - 1) {
      rowCorr.push(rowEnd + CORR / 2)
      zc = rowEnd + CORR
    }
  }
  const z0 = rowEnd
  const commons = { x0: 0, x1: totalW, z0, z1: z0 + 3.9, walkZ: z0 + 0.85, slotZ: z0 + 1.85, counterZ: z0 + 2.65, cx: totalW / 2 }
  const spineX = rowCount > 1 ? -0.85 : 0
  return {
    rooms, desks, spineX, rowCorr, lastRow: rowCount - 1, commons,
    floor: { x0: rowCount > 1 ? -1.7 : -0.8, x1: totalW + 0.8, z0: -0.8, z1: commons.z1 + 0.4 },
  }
}

/** Đường từ ghế ra tới lối đi chung trước quầy. */
function exitPath(L: Layout, d: Desk): V2[] {
  const room = d.room
  const inner = room.z + room.d - 0.5
  const pts: V2[] = [[d.laneX, d.seat[1]], [d.laneX, inner], [room.doorX, inner]]
  if (room.row === L.lastRow) pts.push([room.doorX, L.commons.walkZ])
  else {
    const cz = L.rowCorr[room.row]
    pts.push([room.doorX, cz], [L.spineX, cz], [L.spineX, L.commons.walkZ])
  }
  return pts
}

/* ---------------- màu theo theme ---------------- */

interface Palette {
  bg: string; base: string; baseEdge: string; floor: string; wall: string; wallTop: string
  desk: string; deskLeg: string; monitor: string; chair: string; tints: string[]; commons: string; screenOff: string; head: string; visor: string
}
const LIGHT: Palette = {
  bg: '#f3f0fa', base: '#e9e5f3', baseEdge: '#d9d2ec', floor: '#f6f4fb', wall: '#ffffff', wallTop: '#e4ddf5',
  desk: '#ffffff', deskLeg: '#cfc8e0', monitor: '#2a2638', chair: '#5b5670', commons: '#efebf7', screenOff: '#b9aee0',
  tints: ['#e2d8fb', '#fbdccd', '#d3efe1', '#d6e3fb', '#f6dcef', '#f1ecc8'], head: '#fbfaff', visor: '#1d1a2b',
}
const DARK: Palette = {
  bg: '#100e18', base: '#1b1828', baseEdge: '#2a2540', floor: '#221e31', wall: '#2e2843', wallTop: '#3d3558',
  desk: '#3a3450', deskLeg: '#2a2540', monitor: '#0c0b12', chair: '#4a4462', commons: '#1f1b2d', screenOff: '#2b2545',
  tints: ['#2a2342', '#33262a', '#1f2f2a', '#1f2738', '#32233a', '#2e2c22'], head: '#e9e6f5', visor: '#14121d',
}

const STATUS_COLOR: Record<BotStatus, string> = { working: '#A96A77', waiting: '#f97316', done: '#10b981', idle: '#94a3b8' }

/* ---------------- scene ---------------- */

export default function OfficeScene({ states, selected, onSelect, dark, apiRef }: {
  states: BotState[]; selected: string | null; onSelect: (id: string) => void; dark: boolean; apiRef: Ref<SceneApi>
}) {
  const L = useMemo(() => buildLayout(states), [states])
  // Keep labels in a single DOM layer as the canvas connects its pointer events.
  const overlay = useRef<HTMLDivElement>(null!)
  const P = dark ? DARK : LIGHT
  const { floor } = L
  const cx = (floor.x0 + floor.x1) / 2
  const cz = (floor.z0 + floor.z1) / 2
  const size = Math.max(floor.x1 - floor.x0, floor.z1 - floor.z0)

  const waiting = states.filter((s) => s.status === 'waiting').sort((a, b) => a.bot.id.localeCompare(b.bot.id))
  const slotOf = new Map(waiting.map((s, i) => [s.bot.id, L.commons.cx + (i - (waiting.length - 1) / 2) * SLOT_W]))
  const done = states.filter((s) => s.status === 'done').length

  return (
    <>
    <div className="pointer-events-none absolute inset-0 z-[1]" ref={overlay} />
    <Canvas
      shadows
      orthographic
      dpr={[1, 2]}
      camera={{ position: [size * 0.21, size * 1.12, size], zoom: 40, near: -200, far: 400 }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={[P.bg]} />
      <hemisphereLight args={[dark ? '#FC9C4E' : '#ffffff', dark ? '#1F2329' : '#E4E4E7', dark ? 0.55 : 1.1]} />
      <directionalLight
        castShadow
        position={[size * 0.5, size * 0.9, size * 0.35]}
        intensity={dark ? 1.1 : 1.7}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-size}
        shadow-camera-right={size}
        shadow-camera-top={size}
        shadow-camera-bottom={-size}
        shadow-camera-near={0.1}
        shadow-camera-far={size * 4}
      />
      {dark && <pointLight position={[0, 6, 0]} intensity={18} distance={size * 1.4} color="#C9939E" />}

      <Bounds fit clip observe margin={1.035}>
        <LabelOverlay.Provider value={overlay}>
          <group position={[-cx, 0, -cz]}>
            <Base L={L} P={P} />
            {L.rooms.map((r) => <RoomMesh key={r.name} room={r} P={P} />)}
            <Commons L={L} P={P} waiting={waiting.length} done={done} />
            {[...L.desks.values()].map((d) => (
              <DeskMesh key={`desk-${d.state.bot.id}`} desk={d} P={P} />
            ))}
            {[...L.desks.values()].map((d) => (
              <Bot
                key={d.state.bot.id}
                L={L}
                desk={d}
                slotX={slotOf.get(d.state.bot.id) ?? null}
                selected={selected === d.state.bot.id}
                onSelect={onSelect}
                P={P}
              />
            ))}
          </group>
          <Controls apiRef={apiRef} />
        </LabelOverlay.Provider>
      </Bounds>
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minPolarAngle={0.35}
        maxPolarAngle={1.25}
        minZoom={12}
        maxZoom={220}
        screenSpacePanning
      />
    </Canvas>
    </>
  )
}

const LabelOverlay = createContext<RefObject<HTMLElement> | undefined>(undefined)

function Controls({ apiRef }: { apiRef: Ref<SceneApi> }) {
  const bounds = useBounds()
  const camera = useThree((s) => s.camera)
  const invalidate = useThree((s) => s.invalidate)
  useImperativeHandle(apiRef, () => ({
    zoomBy: (f) => {
      camera.zoom = Math.min(220, Math.max(12, camera.zoom * f))
      camera.updateProjectionMatrix()
      invalidate()
    },
    fit: () => { bounds.refresh().clip().fit() },
  }), [bounds, camera, invalidate])
  return null
}

/* ---------------- static props ---------------- */

function Base({ L, P }: { L: Layout; P: Palette }) {
  const { floor } = L
  const w = floor.x1 - floor.x0
  const d = floor.z1 - floor.z0
  return (
    <group position={[(floor.x0 + floor.x1) / 2, 0, (floor.z0 + floor.z1) / 2]}>
      <RoundedBox args={[w + 0.6, 0.5, d + 0.6]} radius={0.22} smoothness={4} position={[0, -0.27, 0]} receiveShadow>
        <meshStandardMaterial color={P.baseEdge} roughness={0.9} />
      </RoundedBox>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={P.floor} roughness={0.95} />
      </mesh>
    </group>
  )
}

function RoomMesh({ room, P }: { room: Room; P: Palette }) {
  const t = botCityI18n.useT()
  const overlay = useContext(LabelOverlay)
  const { x, z, w, d } = room
  const H = 0.55
  const T = 0.09
  const door = 1.5
  const left = room.doorX - door / 2 - x
  const right = x + w - (room.doorX + door / 2)
  const working = room.desks.filter((k) => k.state.status === 'working').length
  const waiting = room.desks.filter((k) => k.state.status === 'waiting').length
  const summary = waiting ? t('scene.waitingCount', { n: waiting }) : working ? t('scene.workingCount', { n: working }) : t('scene.quiet')
  const roomLabel = room.name === 'Lobby' ? t('board.lobby') : room.name
  const wall = (pos: [number, number, number], size: [number, number, number], key: string) => (
    <mesh key={key} position={pos} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={P.wall} roughness={0.7} />
    </mesh>
  )
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[x + w / 2, 0.01, z + d / 2]} receiveShadow>
        <planeGeometry args={[w - 0.1, d - 0.1]} />
        <meshStandardMaterial color={P.tints[room.tint % P.tints.length]} roughness={0.9} />
      </mesh>
      {/* sàn caro mờ */}
      <gridHelper args={[Math.max(w, d), Math.round(Math.max(w, d) / 0.6), P.wallTop, P.wallTop]} position={[x + w / 2, 0.015, z + d / 2]} scale={[w / Math.max(w, d), 1, d / Math.max(w, d)]} />
      {wall([x + w / 2, H / 2, z], [w, H, T], 'back')}
      {wall([x, H / 2, z + d / 2], [T, H, d], 'left')}
      {wall([x + w, H / 2, z + d / 2], [T, H, d], 'right')}
      {left > 0.05 && wall([x + left / 2, H / 2, z + d], [left, H, T], 'fl')}
      {right > 0.05 && wall([x + w - right / 2, H / 2, z + d], [right, H, T], 'fr')}
      <Plant position={[x + 0.4, 0, z + d - 0.4]} />
      <Plant position={[x + w - 0.4, 0, z + 0.4]} big />
      <Html portal={overlay} position={[x + w / 2, 2.05, z - 0.15]} center zIndexRange={[60, 50]} style={{ pointerEvents: 'none' }}>
        <div data-room={roomLabel} className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border bg-card/95 px-2 py-0.5 text-[11px] shadow-sm">
          <span className="font-semibold text-foreground">{roomLabel}</span>
          <span className={waiting ? 'font-medium text-orange-600' : working ? 'font-medium text-violet-600 dark:text-violet-400' : 'text-muted-foreground'}>{waiting || working ? summary : room.desks.length}</span>
        </div>
      </Html>
    </group>
  )
}

function Plant({ position, big }: { position: [number, number, number]; big?: boolean }) {
  const s = big ? 1.25 : 1
  return (
    <group position={position} scale={s}>
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.11, 0.28, 16]} />
        <meshStandardMaterial color="#e8e2f4" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <icosahedronGeometry args={[0.22, 1]} />
        <meshStandardMaterial color="#7cc59a" roughness={0.8} flatShading />
      </mesh>
      <mesh position={[0.08, 0.6, 0.03]} castShadow>
        <icosahedronGeometry args={[0.14, 1]} />
        <meshStandardMaterial color="#5fb284" roughness={0.8} flatShading />
      </mesh>
    </group>
  )
}

function Commons({ L, P, waiting, done }: { L: Layout; P: Palette; waiting: number; done: number }) {
  const t = botCityI18n.useT()
  const overlay = useContext(LabelOverlay)
  const c = L.commons
  const len = Math.max(3.6, waiting * SLOT_W + 0.8)
  const glow = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (glow.current) glow.current.emissiveIntensity = waiting ? 1.2 + Math.sin(clock.elapsedTime * 3) * 0.6 : 0.1
  })
  const books = Math.min(done, 24)
  const bookColors = ['#A96A77', '#f97316', '#10b981', '#3b82f6', '#ec4899', '#eab308']
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[(c.x0 + c.x1) / 2, 0.008, (c.z0 + c.z1) / 2]} receiveShadow>
        <planeGeometry args={[c.x1 - c.x0, c.z1 - c.z0]} />
        <meshStandardMaterial color={P.commons} roughness={0.95} />
      </mesh>
      {/* vùng chờ duyệt */}
      <mesh rotation-x={-Math.PI / 2} position={[c.cx, 0.02, c.slotZ]}>
        <planeGeometry args={[len + 0.4, 1.3]} />
        <meshStandardMaterial color="#f97316" transparent opacity={waiting ? 0.16 : 0.06} />
      </mesh>
      <group position={[c.cx, 0, c.counterZ]}>
        <RoundedBox args={[len, 0.82, 0.55]} radius={0.08} position={[0, 0.41, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={P.desk} roughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 0.84, 0]} castShadow>
          <boxGeometry args={[len + 0.12, 0.05, 0.66]} />
          <meshStandardMaterial color={P.wallTop} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.62, 0.281]}>
          <boxGeometry args={[len - 0.2, 0.07, 0.01]} />
          <meshStandardMaterial ref={glow} color="#fb923c" emissive="#f97316" emissiveIntensity={0.1} toneMapped={false} />
        </mesh>
        <Html portal={overlay} position={[0, 0.25, 0.35]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-orange-300 bg-card/95 px-2.5 py-1 text-[11.5px] font-semibold text-orange-700 shadow-sm dark:border-orange-800 dark:text-orange-300">
            ✋ {t('scene.waitingOnYou')} <span className="rounded-full bg-orange-500 px-1.5 text-[10.5px] text-white">{waiting}</span>
          </div>
        </Html>
      </group>
      {/* kệ việc đã xong */}
      <group position={[c.x1 - 1.1, 0, c.z1 - 0.9]}>
        <RoundedBox args={[1.5, 1.25, 0.42]} radius={0.04} position={[0, 0.625, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={P.desk} roughness={0.6} />
        </RoundedBox>
        {[0.32, 0.72].map((y, row) => (
          <group key={y} position={[-0.62, y, 0.12]}>
            {Array.from({ length: 12 }, (_, i) => i + row * 12)
              .filter((i) => i < books)
              .map((i, k) => (
                <mesh key={i} position={[k * 0.105, 0.14, 0]} rotation-z={k % 5 === 4 ? 0.15 : 0} castShadow>
                  <boxGeometry args={[0.085, 0.28 - (i % 3) * 0.03, 0.22]} />
                  <meshStandardMaterial color={bookColors[i % bookColors.length]} roughness={0.6} />
                </mesh>
              ))}
          </group>
        ))}
        <Html portal={overlay} position={[0, 1.55, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="whitespace-nowrap rounded-lg border bg-card/95 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-sm">📚 {t('scene.doneShelf')} <b className="ml-1">{done}</b></div>
        </Html>
      </group>
      {/* máy nước + sofa nhỏ cho đỡ trống */}
      <group position={[c.x0 + 1.0, 0, c.z1 - 0.9]}>
        <RoundedBox args={[1.6, 0.35, 0.6]} radius={0.12} position={[0, 0.25, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#C9939E" roughness={0.8} />
        </RoundedBox>
        <RoundedBox args={[1.6, 0.45, 0.18]} radius={0.08} position={[0, 0.5, -0.24]} castShadow>
          <meshStandardMaterial color="#A96A77" roughness={0.8} />
        </RoundedBox>
      </group>
      <group position={[c.x0 + 2.4, 0, c.z1 - 0.85]}>
        <mesh position={[0, 0.4, 0]} castShadow>
          <boxGeometry args={[0.36, 0.8, 0.36]} />
          <meshStandardMaterial color={P.desk} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.98, 0]} castShadow>
          <cylinderGeometry args={[0.14, 0.14, 0.36, 16]} />
          <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.7} roughness={0.1} transmission={0.2} />
        </mesh>
      </group>
      <Plant position={[c.x1 - 0.4, 0, c.z0 + 0.5]} big />
    </group>
  )
}

function DeskMesh({ desk, P }: { desk: Desk; P: Palette }) {
  const status = desk.state.status
  const screen = useRef<THREE.MeshStandardMaterial>(null)
  const lines = useRef<THREE.Group>(null)
  const seed = useMemo(() => hash(desk.state.bot.id), [desk.state.bot.id])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (screen.current) {
      screen.current.emissiveIntensity = status === 'working' ? 0.9 + Math.sin(t * 4 + seed) * 0.25 : status === 'idle' ? 0.25 : 0.6
    }
    if (lines.current && status === 'working') {
      lines.current.children.forEach((m, i) => {
        const k = (Math.sin(t * 2.2 + i * 1.7 + seed) + 1) / 2
        m.scale.x = 0.25 + k * 0.75
        m.position.x = -0.28 + (m.scale.x * 0.5) / 2
      })
    }
  })
  const screenColor = status === 'working' ? '#8E5060' : status === 'waiting' ? '#ea580c' : status === 'done' ? '#059669' : P.screenOff
  const mug = ['#f97316', '#3b82f6', '#ec4899', '#10b981'][seed % 4]
  return (
    <group position={[desk.x, 0, desk.z]}>
      <RoundedBox args={[1.6, 0.06, 0.82]} radius={0.025} position={[0, 0.72, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={P.desk} roughness={0.45} />
      </RoundedBox>
      {[-0.72, 0.72].map((lx) => (
        <mesh key={lx} position={[lx, 0.35, 0]} castShadow>
          <boxGeometry args={[0.06, 0.7, 0.7]} />
          <meshStandardMaterial color={P.deskLeg} roughness={0.6} />
        </mesh>
      ))}
      {/* màn hình */}
      <mesh position={[0, 0.85, -0.2]} castShadow>
        <cylinderGeometry args={[0.03, 0.05, 0.22, 10]} />
        <meshStandardMaterial color={P.monitor} />
      </mesh>
      <group position={[0, 1.1, -0.22]} rotation-x={-0.08}>
        <RoundedBox args={[0.78, 0.48, 0.05]} radius={0.02} castShadow>
          <meshStandardMaterial color={P.monitor} roughness={0.4} />
        </RoundedBox>
        <mesh position={[0, 0, 0.027]}>
          <planeGeometry args={[0.7, 0.4]} />
          <meshStandardMaterial ref={screen} color={screenColor} emissive={screenColor} emissiveIntensity={0.5} toneMapped={false} />
        </mesh>
        {status === 'working' && (
          <group ref={lines} position={[0, 0, 0.03]}>
            {[0.12, 0.04, -0.04, -0.12].map((y) => (
              <mesh key={y} position={[0, y, 0]}>
                <planeGeometry args={[0.5, 0.035]} />
                <meshBasicMaterial color="#F8E8EB" toneMapped={false} />
              </mesh>
            ))}
          </group>
        )}
        {status === 'done' && (
          <mesh position={[0, 0, 0.03]}>
            <ringGeometry args={[0.08, 0.12, 24]} />
            <meshBasicMaterial color="#d1fae5" toneMapped={false} />
          </mesh>
        )}
      </group>
      {/* bàn phím + cốc */}
      <mesh position={[0, 0.765, 0.16]} castShadow>
        <boxGeometry args={[0.5, 0.025, 0.16]} />
        <meshStandardMaterial color={P.deskLeg} />
      </mesh>
      <mesh position={[0.55, 0.81, 0.05]} castShadow>
        <cylinderGeometry args={[0.05, 0.045, 0.12, 12]} />
        <meshStandardMaterial color={mug} roughness={0.5} />
      </mesh>
      {status === 'working' && <Sparkles count={14} scale={[1.2, 0.8, 0.6]} size={3} speed={0.6} color="#C9939E" position={[0, 1.45, -0.1]} />}
      {/* ghế */}
      <group position={[0, 0, 0.72]}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 0.4, 8]} />
          <meshStandardMaterial color={P.chair} />
        </mesh>
        <RoundedBox args={[0.5, 0.08, 0.46]} radius={0.03} position={[0, 0.44, 0]} castShadow>
          <meshStandardMaterial color={P.chair} roughness={0.7} />
        </RoundedBox>
        <RoundedBox args={[0.5, 0.5, 0.07]} radius={0.03} position={[0, 0.72, 0.24]} castShadow>
          <meshStandardMaterial color={P.chair} roughness={0.7} />
        </RoundedBox>
      </group>
    </group>
  )
}

/* ---------------- bot ---------------- */

function Bot({ L, desk, slotX, selected, onSelect, P }: {
  L: Layout; desk: Desk; slotX: number | null; selected: boolean; onSelect: (id: string) => void; P: Palette
}) {
  const t = botCityI18n.useT()
  const overlay = useContext(LabelOverlay)
  const { bot, status } = desk.state
  const color = bot.color && /^#[0-9a-f]{3,8}$/i.test(bot.color) ? bot.color : '#8E5060'
  const root = useRef<THREE.Group>(null)
  const hips = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const legL = useRef<THREE.Group>(null)
  const legR = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const light = useRef<THREE.MeshStandardMaterial>(null)
  const ring = useRef<THREE.Mesh>(null)
  const [hover, setHover] = useState(false)
  const seed = useMemo(() => hash(bot.id), [bot.id])
  const m = useRef({
    pos: new THREE.Vector2(...desk.seat),
    heading: Math.PI,
    path: [] as V2[],
    place: 'seat' as 'seat' | 'slot',
    slotX: 0,
    init: false,
    nextStroll: 6 + (seed % 12),
  })

  // Đổi trạng thái → tính đường đi mới.
  useEffect(() => {
    const s = m.current
    const c = L.commons
    if (!s.init) {
      s.init = true
      if (slotX != null) { s.pos.set(slotX, c.slotZ); s.place = 'slot'; s.slotX = slotX; s.heading = 0 }
      else { s.pos.set(...desk.seat); s.place = 'seat' }
      return
    }
    if (slotX != null) {
      if (s.place === 'seat') s.path = [...exitPath(L, desk), [slotX, c.walkZ], [slotX, c.slotZ]]
      else if (s.slotX !== slotX) s.path = [[slotX, c.slotZ]]
      s.place = 'slot'
      s.slotX = slotX
    } else if (s.place === 'slot') {
      s.path = [[s.slotX, c.walkZ], ...exitPath(L, desk).reverse(), desk.seat]
      s.place = 'seat'
    }
  }, [L, desk, slotX])

  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : ''
    return () => { document.body.style.cursor = '' }
  }, [hover])

  useFrame(({ clock }, dt) => {
    const s = m.current
    const t = clock.elapsedTime
    const delta = Math.min(dt, 0.05)
    const target: V2 = s.place === 'seat' ? desk.seat : [s.slotX, L.commons.slotZ]
    if (!s.path.length && (Math.abs(s.pos.x - target[0]) > 0.02 || Math.abs(s.pos.y - target[1]) > 0.02)) s.path = [target]

    // Bot rảnh thỉnh thoảng đứng dậy đi dạo trong phòng.
    if (status === 'idle' && s.place === 'seat' && !s.path.length && t > s.nextStroll) {
      const [sx, sz] = desk.seat
      const away = Math.min(desk.room.z + desk.room.d - 0.5, sz + 0.9)
      s.path = [[desk.laneX, sz], [desk.laneX, away], [desk.laneX + 0.3, away], [desk.laneX, sz], [sx, sz]]
      s.nextStroll = t + 14 + (seed % 17)
    }

    let moving = false
    let want = s.place === 'seat' ? Math.PI : 0
    if (s.path.length) {
      const [tx, tz] = s.path[0]
      const dx = tx - s.pos.x
      const dz = tz - s.pos.y
      const dist = Math.hypot(dx, dz)
      const step = SPEED * delta
      if (dist <= step) { s.pos.set(tx, tz); s.path.shift() } else { s.pos.x += (dx / dist) * step; s.pos.y += (dz / dist) * step }
      if (dist > 0.001) { want = Math.atan2(dx, dz); moving = true }
    }
    s.heading = lerpAngle(s.heading, want, 1 - Math.exp(-12 * delta))
    const sitting = !moving && s.place === 'seat'
    const k = 1 - Math.exp(-14 * delta)

    if (root.current) {
      root.current.position.set(s.pos.x, 0, s.pos.y)
      root.current.rotation.y = s.heading
    }
    if (hips.current) {
      const bob = moving ? Math.abs(Math.sin(t * 11)) * 0.05 : status === 'waiting' && !sitting ? Math.abs(Math.sin(t * 5)) * 0.06 : 0
      hips.current.position.y = THREE.MathUtils.lerp(hips.current.position.y, (sitting ? 0.42 : 0.36) + bob, k)
    }
    const swing = moving ? Math.sin(t * 11) * 0.7 : 0
    if (legL.current) legL.current.rotation.x = THREE.MathUtils.lerp(legL.current.rotation.x, sitting ? -Math.PI / 2 : swing, k)
    if (legR.current) legR.current.rotation.x = THREE.MathUtils.lerp(legR.current.rotation.x, sitting ? -Math.PI / 2 : -swing, k)
    let aL = 0, aR = 0, aRz = 0
    if (moving) { aL = -swing * 0.8; aR = swing * 0.8 }
    else if (sitting && status === 'working') { aL = -1.25 + Math.sin(t * 18 + seed) * 0.1; aR = -1.25 + Math.sin(t * 18 + seed + 2) * 0.1 }
    else if (!sitting && status === 'waiting') { aR = -2.9; aRz = Math.sin(t * 6) * 0.35 }
    else if (sitting && status === 'done') { aL = -0.3; aR = -0.3 }
    if (armL.current) armL.current.rotation.x = THREE.MathUtils.lerp(armL.current.rotation.x, aL, k)
    if (armR.current) {
      armR.current.rotation.x = THREE.MathUtils.lerp(armR.current.rotation.x, aR, k)
      armR.current.rotation.z = THREE.MathUtils.lerp(armR.current.rotation.z, aRz, k)
    }
    if (head.current) {
      const nod = sitting && status === 'idle' ? 0.28 + Math.sin(t * 1.3 + seed) * 0.05 : sitting && status === 'working' ? Math.sin(t * 3 + seed) * 0.05 : 0
      const tilt = status === 'done' && sitting ? Math.sin(t * 1.6 + seed) * 0.12 : 0
      head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, nod, k)
      head.current.rotation.z = THREE.MathUtils.lerp(head.current.rotation.z, tilt, k)
    }
    if (light.current) light.current.emissiveIntensity = status === 'idle' ? 0.3 : 1.4 + Math.sin(t * (status === 'waiting' ? 7 : 3)) * 0.8
    if (ring.current) {
      ring.current.visible = selected || hover
      ring.current.rotation.z = t * 0.8
    }
  })

  const sc = STATUS_COLOR[status]
  const brain = useMemo(() => formatBotBrain(bot), [bot])
  const [labelActive, setLabelActive] = useState(false)
  const expanded = hover || labelActive || selected
  const shortName = bot.section === 'myagenticos' ? bot.name.replace(/^aios-/, '') : bot.name
  const dim = shade(color, -0.25)
  const click = (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onSelect(bot.id) }
  return (
    <group
      ref={root}
      scale={1.2}
      onClick={click}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true) }}
      onPointerOut={() => setHover(false)}
    >
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} visible={false}>
        <ringGeometry args={[0.36, 0.44, 32, 1, 0, Math.PI * 1.6]} />
        <meshBasicMaterial color={selected ? '#8E5060' : '#C9939E'} toneMapped={false} />
      </mesh>
      <group ref={hips} position={[0, 0.36, 0]}>
        {/* chân */}
        {([[-0.11, legL], [0.11, legR]] as const).map(([x, ref]) => (
          <group key={x} ref={ref} position={[x, 0, 0]}>
            <mesh position={[0, -0.17, 0]} castShadow>
              <capsuleGeometry args={[0.065, 0.2, 4, 10]} />
              <meshStandardMaterial color={dim} roughness={0.5} />
            </mesh>
          </group>
        ))}
        {/* thân */}
        <RoundedBox args={[0.44, 0.42, 0.32]} radius={0.12} smoothness={4} position={[0, 0.22, 0]} castShadow>
          <meshStandardMaterial color={color} roughness={0.35} metalness={0.1} />
        </RoundedBox>
        <mesh position={[0, 0.24, 0.165]}>
          <circleGeometry args={[0.07, 20]} />
          <meshStandardMaterial color={sc} emissive={sc} emissiveIntensity={0.8} toneMapped={false} />
        </mesh>
        {/* tay */}
        {([[-0.27, armL], [0.27, armR]] as const).map(([x, ref]) => (
          <group key={x} ref={ref} position={[x, 0.36, 0]}>
            <mesh position={[0, -0.13, 0]} castShadow>
              <capsuleGeometry args={[0.055, 0.17, 4, 10]} />
              <meshStandardMaterial color={dim} roughness={0.5} />
            </mesh>
          </group>
        ))}
        {/* đầu */}
        <group ref={head} position={[0, 0.44, 0]}>
          <RoundedBox args={[0.54, 0.42, 0.44]} radius={0.14} smoothness={4} position={[0, 0.21, 0]} castShadow>
            <meshStandardMaterial color={P.head} roughness={0.3} />
          </RoundedBox>
          <RoundedBox args={[0.42, 0.22, 0.06]} radius={0.05} position={[0, 0.21, 0.205]}>
            <meshStandardMaterial color={P.visor} roughness={0.2} metalness={0.3} />
          </RoundedBox>
          {[-0.09, 0.09].map((x) => (
            <mesh key={x} position={[x, 0.22, 0.24]} scale={[1, status === 'idle' ? 0.35 : 1, 1]}>
              <sphereGeometry args={[0.04, 12, 12]} />
              <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={1.6} toneMapped={false} />
            </mesh>
          ))}
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 0.16, 6]} />
            <meshStandardMaterial color={P.visor} />
          </mesh>
          <mesh position={[0, 0.6, 0]}>
            <sphereGeometry args={[0.05, 14, 14]} />
            <meshStandardMaterial ref={light} color={sc} emissive={sc} emissiveIntensity={1} toneMapped={false} />
          </mesh>
        </group>
        <Html portal={overlay} position={[0, 1.35, 0]} center zIndexRange={expanded ? [95, 80] : [40, 10]} style={{ pointerEvents: 'none' }}>
          <div className="flex flex-col items-center gap-1">
            {status === 'waiting' && (
              <span className="flex size-5 animate-bounce items-center justify-center rounded-full bg-orange-500 text-[12px] font-bold text-white shadow">!</span>
            )}
            <button
              type="button"
              data-bot={bot.id}
              aria-label={bot.name}
              onClick={(e) => { e.stopPropagation(); onSelect(bot.id) }}
              onMouseEnter={() => setLabelActive(true)}
              onMouseLeave={() => setLabelActive(false)}
              onFocus={() => setLabelActive(true)}
              onBlur={() => setLabelActive(false)}
              className={`pointer-events-auto flex cursor-pointer flex-col items-center rounded-lg border bg-card/95 px-1.5 py-0.5 shadow-sm ${selected ? 'ring-2 ring-violet-500' : ''}`}
              title={[bot.name, desk.state.roleTitle, t(`status.${status}`), brain?.fullLabel].filter(Boolean).join(' · ')}
            >
              <span className="flex items-center gap-1 whitespace-nowrap text-[10.5px] font-semibold leading-tight text-foreground">
                <span className="size-1.5 shrink-0 rounded-full" style={{ background: sc }} />
                {expanded ? bot.name : shortName}
              </span>
              {expanded && desk.state.roleTitle && <span className="whitespace-nowrap text-[10px] text-muted-foreground">{desk.state.roleTitle}</span>}
              {expanded && brain && (
                <span className={`mt-0.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-px text-[9px] leading-tight ${BRAIN_BADGE[brain.tone]}`}>
                  <span className={`size-1.5 shrink-0 rounded-full ${BRAIN_DOT[brain.tone]}`} />
                  <span className="font-semibold">{brain.engine}</span>
                  {brain.model && <span className="opacity-75">· {brain.model}</span>}
                </span>
              )}
            </button>
            {/* Bot đang làm / chờ duyệt: hiện việc đang làm ngay dưới tên. */}
            {desk.state.activity && (status === 'working' || status === 'waiting') && (
              <span className="max-w-[180px] truncate rounded-md bg-foreground/80 px-1.5 py-px text-[10px] font-medium text-background">
                {desk.state.activity}
              </span>
            )}
          </div>
        </Html>
      </group>
    </group>
  )
}

/* ---------------- helpers ---------------- */

function hash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function lerpAngle(a: number, b: number, t: number) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}

function shade(hex: string, amt: number) {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)))
  return `#${c.getHexString()}`
}
