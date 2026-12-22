/**
 * Cuộn bằng & huy chương — cuộn giấy da buộc ruy băng đỏ trên bàn gỗ dưới đèn rọi.
 * Bắt đầu: nơ tuột, cuộn bay lên giữa khung trên rồi trải xuống (vertex shader cuộn xoắn ốc),
 * lộ tiêu đề + tên viết tay; huy chương vàng rơi xuống đung đưa trên dải ruy băng; lấp lánh → onReveal.
 */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  easeInOutCubic,
  easeOutCubic,
  makeGlowTexture,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx } from '../../stage/sfx'
import { Backdrop, HAND_FONT, SceneBloom, safeColor, useFontReady, useGlowPoints, useRevealOnce } from '../fireworks/kit'

const BG = '#1A120E'
const WALL = [
  [0, '#140E0B'],
  [0.45, '#33241A'],
  [0.7, '#2B1E16'],
  [1, '#150F0B'],
]
const SERIF = '"Times New Roman", Georgia, "Noto Serif", serif'
const INK = '#2A2148'
const SEPIA = '#6B4A1F'
const RIBBON = '#A81E2D'
const ROLL_R = 0.3
const ROLL_K = 0.011 // bán kính co lại mỗi radian (khe giữa các vòng cuộn)
const CAM_Z = 12

// Mốc thời gian
const T_UNTIE = 0.3
const T_LIFT = 1.0
const T_UNROLL = 2.0
const UNROLL_DUR = 1.6
const T_MEDAL = 3.3
const T_REVEAL = 4.7

/* ------------------------------------------------------------------ */
/* Texture vẽ tay                                                      */
/* ------------------------------------------------------------------ */

function canvasTexture(canvas, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function woodTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, '#6E4429')
  g.addColorStop(0.5, '#5C361F')
  g.addColorStop(1, '#6A3F24')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
  const rnd = seededRandom(31)
  for (let i = 0; i < 140; i += 1) {
    const y0 = rnd() * 512
    const amp = 2 + rnd() * 6
    const f = 0.004 + rnd() * 0.01
    const ph = rnd() * 6
    ctx.strokeStyle = rnd() < 0.5 ? `rgba(40,20,8,${0.08 + rnd() * 0.18})` : `rgba(150,95,55,${0.05 + rnd() * 0.12})`
    ctx.lineWidth = 0.6 + rnd() * 2.2
    ctx.beginPath()
    for (let x = 0; x <= 512; x += 8) {
      const y = y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1 + ph) * amp * 0.3
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  const tex = canvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 1.5)
  return tex
}

/** Chỉnh cỡ chữ để vừa maxWidth. */
function fit(ctx, text, weightStyle, size, family, maxWidth, minSize = 20) {
  let s = size
  ctx.font = `${weightStyle} ${s}px ${family}`
  const w = ctx.measureText(text).width
  if (w > maxWidth) s = Math.max(minSize, Math.floor((s * maxWidth) / w))
  ctx.font = `${weightStyle} ${s}px ${family}`
  return s
}

function leaf(ctx, x, y, len, angle) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.ellipse(0, -len / 2, len * 0.22, len / 2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** Nhành nguyệt quế đối xứng quanh (cx, cy). */
function laurel(ctx, cx, cy, r, color) {
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = 3
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(cx, cy, r, Math.PI / 2 + side * 0.25, Math.PI / 2 + side * 2.2, side < 0)
    ctx.stroke()
    for (let k = 0; k < 7; k += 1) {
      const a = Math.PI / 2 + side * (0.4 + k * 0.27)
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      leaf(ctx, x, y, r * 0.32, a + (side > 0 ? Math.PI * 0.15 : -Math.PI * 0.15) + Math.PI / 2 * (side > 0 ? 1 : -1) * 0.2)
    }
  }
}

function star(ctx, cx, cy, R, r, points = 5) {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i += 1) {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2
    const rr = i % 2 ? r : R
    ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fill()
}

function makeDiplomaTexture({ aspect, headline, name, sender }) {
  const cw = 1024
  const ch = Math.round(cw / aspect)
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#F1E1BA'
  ctx.fillRect(0, 0, cw, ch)
  const v = ctx.createRadialGradient(cw / 2, ch * 0.45, 60, cw / 2, ch / 2, Math.max(cw, ch) * 0.72)
  v.addColorStop(0, 'rgba(255,250,232,0.85)')
  v.addColorStop(0.6, 'rgba(255,246,220,0)')
  v.addColorStop(1, 'rgba(140,90,35,0.4)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, cw, ch)
  const rnd = seededRandom(5)
  for (let i = 0; i < 1600; i += 1) {
    const x = rnd() * cw
    const y = rnd() * ch
    ctx.strokeStyle = `rgba(120,85,40,${0.03 + rnd() * 0.06})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (rnd() - 0.5) * 18, y + (rnd() - 0.5) * 6)
    ctx.stroke()
  }

  // Khung kép + hoa văn góc
  ctx.strokeStyle = '#9C7A3C'
  ctx.lineWidth = 7
  ctx.strokeRect(42, 42, cw - 84, ch - 84)
  ctx.lineWidth = 2
  ctx.strokeRect(60, 60, cw - 120, ch - 120)
  ctx.fillStyle = '#9C7A3C'
  for (const [x, y] of [[60, 60], [cw - 60, 60], [60, ch - 60], [cw - 60, ch - 60]]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-11, -11, 22, 22)
    ctx.restore()
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const maxW = cw - 220

  // Huy hiệu nguyệt quế + ngôi sao
  laurel(ctx, cw / 2, ch * 0.14, 58, '#A2833F')
  ctx.fillStyle = '#B8902F'
  star(ctx, cw / 2, ch * 0.14 - 4, 26, 11)

  // Tiêu đề
  ctx.fillStyle = SEPIA
  const hs = fit(ctx, headline, '700', 76, SERIF, maxW, 36)
  ctx.fillText(headline, cw / 2, ch * 0.29)
  ctx.fillStyle = '#9C7A3C'
  ctx.fillRect(cw / 2 - 120, ch * 0.29 + hs * 0.72, 240, 2)

  ctx.fillStyle = '#7A5A30'
  fit(ctx, 'Trân trọng trao tặng', 'italic 400', 40, SERIF, maxW)
  ctx.fillText('Trân trọng trao tặng', cw / 2, ch * 0.4)

  // Tên — chữ viết tay, mực tím than
  ctx.fillStyle = INK
  ctx.shadowColor = 'rgba(42,33,72,0.25)'
  ctx.shadowBlur = 2
  const ns = fit(ctx, name, '700', 150, HAND_FONT, maxW, 56)
  ctx.fillText(name, cw / 2, ch * 0.535)
  ctx.shadowBlur = 0
  // Nét lượn dưới tên
  const fy = ch * 0.535 + ns * 0.62
  ctx.strokeStyle = INK
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(cw / 2 - 230, fy + 6)
  ctx.bezierCurveTo(cw / 2 - 90, fy - 20, cw / 2 + 60, fy + 26, cw / 2 + 230, fy - 4)
  ctx.stroke()

  // Chữ ký người gửi
  if (sender) {
    ctx.fillStyle = INK
    fit(ctx, sender, '600', 58, HAND_FONT, cw * 0.42)
    ctx.fillText(sender, cw / 2, ch * 0.79)
    ctx.fillStyle = '#9C7A3C'
    ctx.fillRect(cw / 2 - 150, ch * 0.79 + 36, 300, 2)
    ctx.fillStyle = '#7A5A30'
    fit(ctx, 'Người trao', 'italic 400', 30, SERIF, cw * 0.4)
    ctx.fillText('Người trao', cw / 2, ch * 0.79 + 64)
  }

  // Dấu sáp đỏ góc trái
  const sx = 190
  const sy = ch * 0.81
  const sg = ctx.createRadialGradient(sx - 14, sy - 14, 6, sx, sy, 62)
  sg.addColorStop(0, '#D2434A')
  sg.addColorStop(1, '#7E1420')
  ctx.fillStyle = sg
  ctx.beginPath()
  for (let i = 0; i <= 24; i += 1) {
    const a = (i / 24) * Math.PI * 2
    const r = 56 + (i % 2 ? 4 : -2)
    ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r)
  }
  ctx.fill()
  ctx.fillStyle = 'rgba(255,210,200,0.45)'
  star(ctx, sx, sy, 24, 10)

  return canvasTexture(c)
}

function medalFaceTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  const g = ctx.createRadialGradient(100, 90, 10, 128, 128, 128)
  g.addColorStop(0, '#FFF1B8')
  g.addColorStop(0.5, '#E7B54B')
  g.addColorStop(1, '#A8731F')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = 'rgba(110,70,15,0.7)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(128, 128, 104, 0, Math.PI * 2)
  ctx.stroke()
  laurel(ctx, 128, 128, 78, 'rgba(120,78,18,0.75)')
  ctx.fillStyle = '#FFF4CC'
  ctx.shadowColor = 'rgba(100,60,10,0.6)'
  ctx.shadowBlur = 6
  star(ctx, 128, 124, 46, 19)
  return canvasTexture(c)
}

function ribbonTexture(accent) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 4
  const ctx = c.getContext('2d')
  const bands = [[0, 22, accent], [22, 26, '#FFF3D6'], [26, 38, '#E3AE47'], [38, 42, '#FFF3D6'], [42, 64, accent]]
  bands.forEach(([a, b, col]) => {
    ctx.fillStyle = col
    ctx.fillRect(a, 0, b - a, 4)
  })
  return canvasTexture(c)
}

/* ------------------------------------------------------------------ */
/* Shader cuộn giấy                                                     */
/* ------------------------------------------------------------------ */

const PAPER_VERT = /* glsl */ `
uniform float uU;
uniform float uR;
uniform float uH;
uniform float uK;
varying vec2 vUv;
varying vec3 vN;
varying float vRoll;
void main() {
  vUv = uv;
  float s = (1.0 - uv.y) * uH;
  vec3 p = vec3(position.x, -s, 0.0);
  vec3 n = vec3(0.0, 0.0, 1.0);
  vRoll = 0.0;
  if (s > uU) {
    // phần chưa trải: quấn xoắn ốc quanh trục x, tâm (y=-uU, z=uR), cuộn về phía camera
    float th = (s - uU) / uR;
    float r = max(uR - uK * th, 0.03);
    p.y = -uU - r * sin(th);
    p.z = uR - r * cos(th);
    n = vec3(0.0, sin(th), cos(th));
    vRoll = min(th, 1.0);
  }
  vN = normalize(normalMatrix * n);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`

const PAPER_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uBack;
uniform float uOpacity;
varying vec2 vUv;
varying vec3 vN;
varying float vRoll;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float diff = max(dot(n, normalize(vec3(0.25, 0.6, 1.0))), 0.0);
  float shade = 0.42 + 0.68 * diff;
  float grain = 0.94 + 0.06 * fract(sin(dot(floor(vUv * 300.0), vec2(12.9898, 78.233))) * 43758.5453);
  vec3 base = gl_FrontFacing ? texture2D(uMap, vUv).rgb : uBack * grain;
  // mép trong cuộn tối hơn (bóng tự đổ)
  base *= 1.0 - 0.18 * vRoll * (gl_FrontFacing ? 1.0 : 0.0);
  gl_FragColor = vec4(base * shade, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/* ------------------------------------------------------------------ */

function Desk({ deskY }) {
  const tex = useDisposable(woodTexture, [])
  return (
    <group>
      <mesh position={[0, deskY - 0.3, 0.6]}>
        <boxGeometry args={[40, 0.6, 8]} />
        <meshStandardMaterial map={tex} roughness={0.55} metalness={0.05} />
      </mesh>
    </group>
  )
}

function Dust({ count, sparkN, paper }) {
  const { viewport } = useThree()
  const gp = useGlowPoints(count + sparkN, { soft: 1.5 })
  const seed = useMemo(() => {
    const rnd = seededRandom(91)
    return Array.from({ length: count + sparkN }, () => ({ x: rnd() - 0.5, y: rnd(), z: rnd(), s: rnd(), ph: rnd() * 6.28 }))
  }, [count, sparkN])
  useFrame(({ clock }) => {
    const time = clock.elapsedTime
    const p = paper.current
    for (let i = 0; i < count + sparkN; i += 1) {
      const m = seed[i]
      const j = i * 3
      if (i < count) {
        // bụi trong chùm đèn
        const y = ((m.y + time * 0.012 * (0.5 + m.s)) % 1) * viewport.height * 0.9 - viewport.height * 0.35
        gp.pos.set([m.x * viewport.width * 0.8 + Math.sin(time * 0.3 + m.ph) * 0.25, y, -1 + m.z * 3], j)
        gp.col.set([1, 0.85, 0.6], j)
        gp.size[i] = 0.04 + m.s * 0.05
        gp.alpha[i] = 0.25 + 0.25 * Math.sin(time * 0.9 + m.ph)
      } else {
        // lấp lánh quanh tờ bằng sau khi trải
        const k = p.spark
        const a = m.ph + time * 0.2 * (m.s - 0.5)
        const rx = p.W * 0.58
        const ry = p.H * 0.56
        gp.pos.set([Math.cos(a) * rx * (0.8 + m.z * 0.3), p.top - p.H / 2 + Math.sin(a) * ry * (0.8 + m.z * 0.3) + k * m.s * 0.3, 1.6], j)
        gp.col.set([1.4, 1.15, 0.7], j)
        gp.size[i] = (0.08 + m.s * 0.14) * k
        gp.alpha[i] = k * Math.max(0, Math.sin(time * (2 + m.s * 3) + m.ph))
      }
    }
    gp.update()
  })
  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} />
}

function Ceremony({ name, headline, sender, accent, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const clock = useTimeline(started)
  const deskY = -viewport.height * 0.2
  const W = Math.round(Math.min(viewport.width * 0.8, 5.6) * 20) / 20
  const H = Math.round(Math.min(viewport.height * 0.44, W * 1.25) * 20) / 20
  const top = viewport.height * 0.43

  const fontReady = useFontReady(name)
  const paperTex = useDisposable(
    () => makeDiplomaTexture({ aspect: W / H, headline, name, sender }),
    // vẽ lại khi font tải xong để tên dùng Dancing Script
    [W, H, headline, name, sender, fontReady],
  )
  const res = useDisposable(() => {
    const ribbonTex = ribbonTexture(safeColor(accent, '#C23A52'))
    const faceTex = medalFaceTexture()
    const glow = makeGlowTexture(64)
    return {
      ribbonTex,
      faceTex,
      glow,
      paperGeo: new THREE.PlaneGeometry(W, H, 4, 180),
      paper: new THREE.ShaderMaterial({
        uniforms: {
          uU: { value: 0 },
          uR: { value: ROLL_R },
          uH: { value: H },
          uK: { value: ROLL_K },
          uMap: { value: null },
          uBack: { value: new THREE.Color('#D8C08C') },
          uOpacity: { value: 1 },
        },
        vertexShader: PAPER_VERT,
        fragmentShader: PAPER_FRAG,
        side: THREE.DoubleSide,
        transparent: true,
      }),
      tie: new THREE.MeshStandardMaterial({ color: RIBBON, roughness: 0.45, side: THREE.DoubleSide, transparent: true }),
      medalRibbon: new THREE.MeshStandardMaterial({ map: ribbonTex, roughness: 0.5, side: THREE.DoubleSide, transparent: true }),
      face: new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.32, metalness: 0.35, emissive: '#3A2604', transparent: true }),
      gold: new THREE.MeshStandardMaterial({ color: '#D9A441', roughness: 0.3, metalness: 0.55, emissive: '#2E1E04', transparent: true }),
      shadow: new THREE.MeshBasicMaterial({ map: glow, color: '#000', transparent: true, opacity: 0.5, depthWrite: false }),
    }
  }, [W, H, accent])
  res.paper.uniforms.uMap.value = paperTex

  const r = {
    scroll: useRef(null),
    tie: useRef(null),
    band: useRef(null),
    loops: useRef(null),
    tails: useRef(null),
    shadow: useRef(null),
    pivot: useRef(null),
    medal: useRef(null),
  }
  const sim = useMemo(() => ({ cue: new Set(), spark: 0, W, H, top }), [W, H, top])
  const once = (key) => {
    if (sim.cue.has(key)) return false
    sim.cue.add(key)
    return true
  }

  // Huy chương: điểm treo khuất trên mép màn hình, đĩa treo cạnh góc phải-dưới tờ bằng
  const medalR = Math.min(0.48, W * 0.12)
  const pivotX = W / 2 - medalR * 0.9
  const pivotY = viewport.height / 2 + 1.2
  const medalY = top - H + medalR * 1.5
  const L = pivotY - medalY - medalR
  const ribbonW = medalR * 0.9

  useFrame(() => {
    const t = clock.t
    const time = clock.idle
    const rest = deskY + ROLL_R * 0.98

    // --- Ruy băng buộc ---
    const untie = reducedMotion ? progress(t, 0, 0.5) : easeOutCubic(progress(t, T_UNTIE, 0.8))
    if (started && once('ribbon')) sfx?.play('ribbon', { volume: 0.7, delay: reducedMotion ? 0 : T_UNTIE })
    res.tie.opacity = 1 - progress(untie, 0.55, 0.45)
    if (r.tie.current) r.tie.current.visible = res.tie.opacity > 0.01
    if (r.loops.current) {
      const s = 1 - untie
      r.loops.current.scale.setScalar(Math.max(0.001, s))
      r.loops.current.rotation.y = reducedMotion ? 0 : untie * 2.5
    }
    if (r.tails.current && !reducedMotion) {
      r.tails.current.position.y = -untie * (ROLL_R + 0.05)
      r.tails.current.rotation.x = untie * 1.2
    }
    if (r.band.current && !reducedMotion) r.band.current.position.x = untie * 1.4

    // --- Cuộn: nằm trên bàn → bay lên → trải ---
    const scroll = r.scroll.current
    if (!scroll) return
    const fullU = H - 0.32
    let u = 0
    let opacity = 1
    if (reducedMotion) {
      const out = progress(t, 0.5, 0.4)
      const inn = progress(t, 0.9, 0.6)
      const atTop = t >= 0.9
      scroll.position.set(0, atTop ? top : rest, atTop ? 0.8 : 0.4)
      scroll.rotation.x = 0
      u = atTop ? fullU : 0
      opacity = atTop ? inn : 1 - out
    } else {
      const lift = easeInOutCubic(progress(t, T_LIFT, 1.0))
      scroll.position.set(0, rest + (top - rest) * lift + (started ? 0 : Math.sin(time * 1.2) * 0.01), 0.4 + 0.4 * lift)
      scroll.rotation.x = Math.sin(lift * Math.PI) * 0.25
      scroll.rotation.z = Math.sin(lift * Math.PI) * -0.06
      u = fullU * easeOutCubic(progress(t, T_UNROLL, UNROLL_DUR))
      if (started && t >= T_LIFT && once('lift')) sfx?.play('paper_flap', { volume: 0.5 })
      if (started && t >= T_UNROLL && once('unroll')) sfx?.play('unroll', { volume: 0.8 })
    }
    res.paper.uniforms.uU.value = u
    res.paper.uniforms.uOpacity.value = opacity
    if (r.shadow.current) {
      const lifted = reducedMotion ? (t >= 0.9 ? 1 : progress(t, 0.5, 0.4)) : progress(t, T_LIFT, 0.8)
      res.shadow.opacity = 0.5 * (1 - lifted)
    }

    // --- Huy chương ---
    const pivot = r.pivot.current
    const tm = reducedMotion ? 1.2 : T_MEDAL
    if (pivot) {
      pivot.visible = started && t >= tm
      if (reducedMotion) {
        const f = progress(t, tm, 0.7)
        res.face.opacity = f
        res.gold.opacity = f
        res.medalRibbon.opacity = f
        pivot.position.set(pivotX, pivotY, 1.5)
        pivot.rotation.z = 0
      } else {
        const d = t - tm
        const drop = progress(d, 0, 0.55)
        const fall = drop * drop
        pivot.position.set(pivotX, pivotY + (1 - fall) * (L + 2.5), 1.5)
        // dao động tắt dần sau cú giật dây
        const sw = d > 0.55 ? 0.32 * Math.exp(-0.55 * (d - 0.55)) * Math.sin((d - 0.55) * 3.4) : 0
        pivot.rotation.z = sw + Math.sin(time * 0.8) * 0.015
        if (d >= 0.55 && once('bell')) sfx?.play('bell', { volume: 0.7 })
      }
      if (r.medal.current) r.medal.current.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.9) * 0.35
    }

    // --- Lấp lánh + reveal ---
    const tSpark = reducedMotion ? 1.4 : T_UNROLL + UNROLL_DUR * 0.8
    sim.spark = started ? progress(t, tSpark, 0.6) : 0
    sim.top = top
    if (started && t >= tSpark && once('sparkle')) sfx?.play('sparkle', { volume: 0.6 })
    if (started && t >= (reducedMotion ? 2.2 : T_REVEAL) && once('reveal')) onReveal()
  })

  const bandR = ROLL_R + 0.025
  return (
    <>
      <spotLight position={[0, viewport.height * 0.6, 7]} angle={0.55} penumbra={0.9} intensity={3.2} decay={0} color="#FFE2B5" />
      <ambientLight intensity={0.35} color="#FFD7AE" />
      <pointLight position={[pivotX + 1, medalY + 1, 3.5]} intensity={6} distance={6} decay={1.5} color="#FFE6B0" />
      <Desk deskY={deskY} />
      <mesh ref={r.shadow} material={res.shadow} position={[0, deskY + 0.005, 0.5]} rotation={[-Math.PI / 2, 0, 0]} scale={[W * 1.3, 1.4, 1]}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      {/* Cuộn: gốc ở mép trên tờ giấy; khi cuộn kín tâm cuộn ở (0, 0, R) */}
      <group ref={r.scroll} position={[0, deskY + ROLL_R, 0.4]}>
        <mesh geometry={res.paperGeo} material={res.paper} frustumCulled={false} renderOrder={1} />
      </group>

      {/* Nút buộc: nằm lại trên bàn khi cuộn bay lên */}
      <group ref={r.tie} position={[0, deskY + ROLL_R * 0.98, 0.4 + ROLL_R]}>
        <mesh ref={r.band} material={res.tie} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[bandR, bandR, 0.2, 24, 1, true]} />
        </mesh>
        <group ref={r.loops} position={[0, bandR + 0.02, 0]}>
          <mesh material={res.tie} position={[-0.13, 0.03, 0]} rotation={[Math.PI / 2, 0, 0.3]} scale={[1.2, 0.7, 1]}>
            <torusGeometry args={[0.1, 0.03, 8, 20]} />
          </mesh>
          <mesh material={res.tie} position={[0.13, 0.03, 0]} rotation={[Math.PI / 2, 0, -0.3]} scale={[1.2, 0.7, 1]}>
            <torusGeometry args={[0.1, 0.03, 8, 20]} />
          </mesh>
          <mesh material={res.tie}>
            <sphereGeometry args={[0.05, 10, 8]} />
          </mesh>
        </group>
        <group ref={r.tails} position={[0, 0, bandR + 0.01]}>
          <mesh material={res.tie} position={[-0.07, 0.02, 0]} rotation={[0, 0, 0.35]}>
            <planeGeometry args={[0.09, 0.42]} />
          </mesh>
          <mesh material={res.tie} position={[0.08, 0.0, 0]} rotation={[0, 0, -0.3]}>
            <planeGeometry args={[0.09, 0.38]} />
          </mesh>
        </group>
      </group>

      {/* Huy chương treo trên dải ruy băng */}
      <group ref={r.pivot} visible={false}>
        <mesh material={res.medalRibbon} position={[0, -L / 2, 0]}>
          <planeGeometry args={[ribbonW, L]} />
        </mesh>
        <mesh material={res.gold} position={[0, -L, 0]} rotation={[0, 0, 0]}>
          <torusGeometry args={[medalR * 0.16, medalR * 0.05, 8, 16]} />
        </mesh>
        <group ref={r.medal} position={[0, -L - medalR, 0]}>
          <mesh material={res.gold} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[medalR, medalR, 0.08, 40]} />
          </mesh>
          <mesh material={res.face} position={[0, 0, 0.041]}>
            <circleGeometry args={[medalR * 0.94, 40]} />
          </mesh>
          <mesh material={res.face} position={[0, 0, -0.041]} rotation={[0, Math.PI, 0]}>
            <circleGeometry args={[medalR * 0.94, 40]} />
          </mesh>
          <mesh material={res.gold} position={[0, 0, 0]}>
            <torusGeometry args={[medalR * 0.97, 0.035, 8, 40]} />
          </mesh>
        </group>
      </group>

      <Dust count={preview ? 12 : budget({ desktop: 40, mobile: 26, preview: 12 }, preview)} sparkN={preview ? 12 : reducedMotion ? 16 : 36} paper={sim} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const name = String(data.recipientName || '').trim() || 'Tân cử nhân'
  const headline = String(data.occasion?.headline || '').trim() || 'Chúc mừng tốt nghiệp'
  const sender = String(data.senderName || '').trim()
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: BG }}>
      <StageCanvas preview={preview} background={BG} camera={{ position: [0, 0, CAM_Z], fov: 46, near: 0.1, far: 60 }}>
        <Backdrop stops={WALL} />
        <WallGlow />
        <Ceremony
          name={name}
          headline={headline}
          sender={sender}
          accent={data.accent}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
          sfx={preview ? null : sfx}
        />
        <SceneBloom preview={preview} intensity={0.6} threshold={0.88} radius={0.5} />
      </StageCanvas>
    </div>
  )
}

/** Quầng đèn ấm trên tường phía sau. */
function WallGlow() {
  const { viewport } = useThree()
  const tex = useDisposable(() => makeGlowTexture(128, { hardness: 0.05 }), [])
  const s = Math.max(viewport.width, viewport.height) * 1.1
  return (
    <sprite position={[0, viewport.height * 0.12, -6]} scale={[s, s * 1.1, 1]}>
      <spriteMaterial map={tex} color="#FFB877" transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  )
}

