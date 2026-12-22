/**
 * Bảng phấn tri ân (20/11) — bảng xanh khung gỗ phủ kín khung hình, vệt lau phấn cũ, bụi phấn.
 * Bắt đầu: viên phấn nhấc khỏi máng, viết tiêu đề rồi tên người nhận từng chữ (mặt nạ thứ tự nét
 * trong shader: mỗi pixel mực mang "thời điểm được viết"), gạch chân, đặt phấn xuống;
 * hoa giấy nở ở bốn góc khung (InstancedMesh cánh hoa) → onReveal.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  clamp01,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  makePetalGeometry,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import { HAND_FONT, rand, safeColor, useFontReady, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'

const BG = '#1E2E26'
const FRAME = 0.26
const CAM_Z = 10
const CHALK = new THREE.Color('#F3F1E8')
const FLOWER_COLORS = ['#E8475F', '#F7A1B5', '#FFFFFF', '#F6C445', '#FF8A5C', '#F26D8E']
const LEAF = '#5E9B5A'
const PETALS = 6
const LEAVES = 2

/* ------------------------------------------------------------------ */
/* Texture                                                             */
/* ------------------------------------------------------------------ */

function canvasTexture(canvas, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function boardTexture(aspect) {
  const cw = 1024
  const ch = Math.min(2048, Math.round(cw / aspect))
  const c = document.createElement('canvas')
  c.width = cw
  c.height = ch
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, ch)
  g.addColorStop(0, '#30483B')
  g.addColorStop(1, '#22362C')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, cw, ch)
  const rnd = seededRandom(2011)
  // vệt lau phấn cũ
  for (let i = 0; i < 28; i += 1) {
    const x = rnd() * cw
    const y = rnd() * ch
    const r = 80 + rnd() * 260
    const s = ctx.createRadialGradient(x, y, 0, x, y, r)
    s.addColorStop(0, `rgba(235,240,230,${0.025 + rnd() * 0.035})`)
    s.addColorStop(1, 'rgba(235,240,230,0)')
    ctx.fillStyle = s
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.lineCap = 'round'
  for (let i = 0; i < 12; i += 1) {
    ctx.strokeStyle = `rgba(230,236,226,${0.018 + rnd() * 0.025})`
    ctx.lineWidth = 40 + rnd() * 50
    ctx.beginPath()
    const x = rnd() * cw
    const y = rnd() * ch
    ctx.arc(x, y, 120 + rnd() * 240, rnd() * 6, rnd() * 6 + 1.2)
    ctx.stroke()
  }
  // nét chữ cũ mờ
  for (let i = 0; i < 40; i += 1) {
    ctx.strokeStyle = `rgba(240,240,232,${0.02 + rnd() * 0.03})`
    ctx.lineWidth = 2 + rnd() * 2
    ctx.beginPath()
    let x = rnd() * cw
    let y = rnd() * ch
    ctx.moveTo(x, y)
    for (let k = 0; k < 6; k += 1) {
      x += 10 + rnd() * 22
      y += (rnd() - 0.5) * 26
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  // đèn lớp học từ trên + tối mép
  const light = ctx.createRadialGradient(cw * 0.5, ch * 0.18, 20, cw * 0.5, ch * 0.3, Math.max(cw, ch) * 0.8)
  light.addColorStop(0, 'rgba(255,250,225,0.09)')
  light.addColorStop(0.55, 'rgba(255,250,225,0)')
  light.addColorStop(1, 'rgba(0,0,0,0.32)')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, cw, ch)
  return canvasTexture(c)
}

function woodTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#8A5A32'
  ctx.fillRect(0, 0, 256, 64)
  const rnd = seededRandom(9)
  for (let i = 0; i < 40; i += 1) {
    const y0 = rnd() * 64
    ctx.strokeStyle = rnd() < 0.6 ? `rgba(60,30,12,${0.1 + rnd() * 0.2})` : `rgba(190,130,80,${0.1 + rnd() * 0.15})`
    ctx.lineWidth = 0.6 + rnd() * 1.6
    ctx.beginPath()
    for (let x = 0; x <= 256; x += 8) {
      const y = y0 + Math.sin(x * 0.03 + i) * 1.5
      if (x === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  const tex = canvasTexture(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/**
 * Chữ phấn + bản đồ thứ tự viết.
 * ink: alpha = mực (có hạt phấn). order: kênh R = thời điểm (0..1) pixel được viết, tăng dần theo
 * từng ký tự (bỏ khoảng trắng), trong ký tự quét trái → phải; nét gạch chân viết sau cùng.
 * Trả thêm spans/cy/underline (toạ độ chuẩn hoá -0.5..0.5, y hướng lên) để viên phấn bám theo.
 */
function buildChalkText(text, { size, maxWidth = 1500, underline = false }) {
  const chars = Array.from(text.normalize('NFC'))
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d', { willReadFrequently: true })
  const font = (s) => `700 ${s}px ${HAND_FONT}`
  let s = size
  ctx.font = font(s)
  const w0 = ctx.measureText(text).width
  if (w0 > maxWidth) s = Math.floor((s * maxWidth) / w0)
  ctx.font = font(s)
  const textW = ctx.measureText(chars.join('')).width
  const pad = Math.ceil(s * 0.4)
  const ulH = underline ? s * 0.4 : 0
  c.width = Math.ceil(textW + pad * 2)
  c.height = Math.ceil(s * 1.5 + pad * 2 + ulH)
  const cw = c.width
  const ch = c.height
  const baseY = pad + s * 0.75
  const ulY = baseY + s * 0.7

  // --- Mực ---
  ctx.font = font(s)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#fff'
  ctx.shadowColor = 'rgba(255,255,255,0.55)'
  ctx.shadowBlur = Math.max(2, s * 0.04)
  ctx.fillText(chars.join(''), pad, baseY)
  ctx.shadowBlur = 0
  if (underline) {
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = Math.max(3, s * 0.05)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(pad + textW * 0.12, ulY + s * 0.04)
    ctx.bezierCurveTo(pad + textW * 0.4, ulY - s * 0.1, pad + textW * 0.6, ulY + s * 0.12, pad + textW * 0.88, ulY - s * 0.02)
    ctx.stroke()
  }
  const img = ctx.getImageData(0, 0, cw, ch)
  const rnd = seededRandom(text)
  const d = img.data
  for (let y = 0; y < ch; y += 1) {
    const streak = 0.82 + 0.18 * Math.sin(y * 1.9)
    for (let x = 0; x < cw; x += 1) {
      const k = (y * cw + x) * 4 + 3
      if (d[k] === 0) continue
      const grain = rnd()
      d[k] = d[k] * (grain < 0.12 ? 0.15 : (0.6 + 0.4 * grain) * streak)
    }
  }
  ctx.putImageData(img, 0, 0)
  const ink = canvasTexture(c)

  // --- Thứ tự viết ---
  const o = document.createElement('canvas')
  o.width = cw
  o.height = ch
  const octx = o.getContext('2d')
  octx.fillStyle = '#000'
  octx.fillRect(0, 0, cw, ch)
  const spans = []
  let prefix = ''
  chars.forEach((chr) => {
    const x0 = pad + ctx.measureText(prefix).width
    prefix += chr
    const x1 = pad + ctx.measureText(prefix).width
    if (chr.trim()) spans.push([x0, x1])
  })
  const N = spans.length
  const units = N + (underline ? 1 : 0)
  const ext = s * 0.22
  const textBottom = underline ? baseY + s * 0.5 : ch
  spans.forEach(([x0, x1], k) => {
    const a = k === 0 ? 0 : x0 - ext
    const b = k === N - 1 ? cw : x1 + ext
    const g = octx.createLinearGradient(a, 0, b, 0)
    const v0 = Math.round((k / units) * 255)
    const v1 = Math.round(((k + 1) / units) * 255)
    g.addColorStop(0, `rgb(${v0},0,0)`)
    g.addColorStop(1, `rgb(${v1},0,0)`)
    octx.fillStyle = g
    octx.fillRect(a, 0, b - a, textBottom)
  })
  if (underline) {
    const g = octx.createLinearGradient(pad + textW * 0.1, 0, pad + textW * 0.9, 0)
    g.addColorStop(0, `rgb(${Math.round((N / units) * 255)},0,0)`)
    g.addColorStop(1, 'rgb(255,0,0)')
    octx.fillStyle = g
    octx.fillRect(0, textBottom, cw, ch - textBottom)
  }
  const order = canvasTexture(o, false)
  order.anisotropy = 1

  const nx = (px) => px / cw - 0.5
  const ny = (py) => 0.5 - py / ch
  return {
    ink,
    order,
    aspect: cw / ch,
    units,
    spans: spans.map(([a, b]) => [nx(a), nx(b)]),
    cy: ny(baseY),
    amp: (s * 0.22) / ch,
    underline: underline ? { x0: nx(pad + textW * 0.12), x1: nx(pad + textW * 0.88), y: ny(ulY) } : null,
    dispose() {
      ink.dispose()
      order.dispose()
    },
  }
}

/** Vị trí đầu phấn (chuẩn hoá) tại tiến độ p của một dòng chữ. */
function tipAt(txt, p, out) {
  const q = clamp01(p) * txt.units
  const k = Math.min(Math.floor(q), txt.units - 1)
  const f = q - k
  if (k < txt.spans.length) {
    const [a, b] = txt.spans[k]
    out.x = a + (b - a) * f
    out.y = txt.cy + Math.sin(f * Math.PI * 2 + k) * txt.amp
  } else {
    const u = txt.underline
    out.x = u.x0 + (u.x1 - u.x0) * f
    out.y = u.y + Math.sin(f * Math.PI) * txt.amp * 0.2
  }
  return out
}

const CHALK_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const CHALK_FRAG = /* glsl */ `
uniform sampler2D uInk;
uniform sampler2D uOrder;
uniform float uP;
uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float ink = texture2D(uInk, vUv).a;
  float o = texture2D(uOrder, vUv).r;
  float vis = clamp((uP - o) * 90.0, 0.0, 1.0);
  float a = ink * vis * uOpacity;
  if (a < 0.003) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`

function makeChalkMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInk: { value: null },
      uOrder: { value: null },
      uP: { value: 0 },
      uOpacity: { value: 1 },
      uColor: { value: CHALK.clone() },
    },
    vertexShader: CHALK_VERT,
    fragmentShader: CHALK_FRAG,
    transparent: true,
    depthWrite: false,
  })
}

/* ------------------------------------------------------------------ */
/* Hoa giấy ở góc khung                                                */
/* ------------------------------------------------------------------ */

function flowerLayout(bw, bh, accent, count) {
  const base = Math.min(0.62, Math.max(0.42, bw * 0.11))
  const corners = [
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, -1],
  ]
  const offsets = [
    [0, 0, 1],
    [0.62, 0.06, 0.72],
    [0.08, 0.62, 0.72],
    [0.5, 0.5, 0.5],
  ]
  const colors = [...FLOWER_COLORS, safeColor(accent, '#E8475F')]
  const rnd = seededRandom(2011)
  const list = []
  corners.forEach(([sx, sy], ci) => {
    offsets.forEach(([ox, oy, sc], oi) => {
      list.push({
        x: sx * (bw / 2 + FRAME * 0.3 - ox * base * 1.2),
        y: sy * (bh / 2 + FRAME * 0.3 - oy * base * 1.2),
        z: 0.32 + oi * 0.04,
        size: base * sc * (0.9 + rnd() * 0.2),
        color: colors[(ci * 3 + oi * 2) % colors.length],
        spin: rnd() * Math.PI,
        delay: oi * 0.16 + ci * 0.12,
        leafAngle: Math.atan2(-sy, -sx) + (rnd() - 0.5) * 0.8,
      })
    })
  })
  return list.slice(0, count)
}

function Flowers({ bw, bh, accent, count, clockRef, bloomAt, reducedMotion }) {
  const flowers = useMemo(() => flowerLayout(bw, bh, accent, count), [bw, bh, accent, count])
  const geo = useDisposable(
    () => makePetalGeometry({ width: 0.62, length: 0.6, cup: 0.45, curl: 0.2, colors: ['#C9B8B8', '#FFFFFF', '#FFFFFF'], segmentsX: 6, segmentsY: 8 }),
    [],
  )
  const mats = useDisposable(
    () => [
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: '#F4C542', roughness: 0.6 }),
    ],
    [],
  )
  const centerGeo = useDisposable(() => new THREE.SphereGeometry(1, 10, 8), [])
  const petals = useRef(null)
  const centers = useRef(null)
  const per = PETALS + LEAVES
  const n = flowers.length * per
  const tmp = useMemo(
    () => ({
      o: new THREE.Object3D(),
      qa: new THREE.Quaternion(),
      qb: new THREE.Quaternion(),
      qc: new THREE.Quaternion(),
      flip: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI),
      X: new THREE.Vector3(1, 0, 0),
      Z: new THREE.Vector3(0, 0, 1),
      c: new THREE.Color(),
    }),
    [],
  )

  // màu từng instance (hoa / lá)
  useEffect(() => {
    const m = petals.current
    if (!m) return
    flowers.forEach((f, i) => {
      for (let k = 0; k < per; k += 1) m.setColorAt(i * per + k, tmp.c.set(k < PETALS ? f.color : LEAF))
    })
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [flowers, per, tmp])

  useFrame(() => {
    const m = petals.current
    const cm = centers.current
    if (!m || !cm) return
    const t = clockRef.t
    const { o, qa, qb, qc, flip, X, Z } = tmp
    flowers.forEach((f, i) => {
      const local = t - bloomAt - f.delay
      const grow = reducedMotion ? progress(local, 0, 0.5) : easeOutCubic(progress(local, 0, 0.35))
      const open = reducedMotion ? 1 : clamp01(easeOutBack(progress(local, 0.15, 0.9), 2.2))
      const sway = reducedMotion ? 0 : Math.sin(t * 1.1 + i) * 0.04
      for (let k = 0; k < per; k += 1) {
        const idx = i * per + k
        let scale
        if (k < PETALS) {
          const a = f.spin + (k / PETALS) * Math.PI * 2 + sway
          const tilt = 1.35 * (1 - open) + 0.22 // khép (đầu cánh hướng camera) → xoè
          qa.setFromAxisAngle(Z, a)
          qb.setFromAxisAngle(X, tilt)
          o.quaternion.copy(qa).multiply(qb).multiply(flip)
          o.position.set(f.x, f.y, f.z)
          scale = f.size * grow
        } else {
          const a = f.leafAngle + (k === PETALS ? -0.45 : 0.45)
          qa.setFromAxisAngle(Z, a - Math.PI / 2)
          qc.setFromAxisAngle(X, -0.35)
          o.quaternion.copy(qa).multiply(qc).multiply(flip)
          o.position.set(f.x, f.y, f.z - 0.08)
          scale = f.size * 1.25 * easeOutCubic(progress(local, -0.2, 0.5))
        }
        o.scale.set(scale * 0.8 || 0.0001, scale * 1.15 || 0.0001, scale || 0.0001)
        o.updateMatrix()
        m.setMatrixAt(idx, o.matrix)
      }
      o.quaternion.identity()
      o.position.set(f.x, f.y, f.z + 0.06)
      o.scale.setScalar(Math.max(0.0001, f.size * 0.16 * grow))
      o.updateMatrix()
      cm.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    cm.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={petals} args={[geo, mats[0], n]} frustumCulled={false} />
      <instancedMesh ref={centers} args={[centerGeo, mats[1], flowers.length]} frustumCulled={false} />
    </>
  )
}

/* ------------------------------------------------------------------ */

function Classroom({ name, headline, accent, started, preview, reducedMotion, onReveal, onWriting, sfx }) {
  const { viewport } = useThree()
  const clock = useTimeline(started)
  const live = useLatest({ onWriting })
  const bw = Math.round((viewport.width - FRAME * 2 - 0.1) * 20) / 20
  const bh = Math.round((viewport.height - FRAME * 2 - 0.1) * 20) / 20

  const boardTex = useDisposable(() => boardTexture(bw / bh), [bw, bh])
  const wood = useDisposable(woodTexture, [])
  const fontReady = useFontReady(`${headline}${name}`)
  const texts = useDisposable(
    () =>
      fontReady
        ? [buildChalkText(headline, { size: 120 }), buildChalkText(name, { size: 170, underline: true })]
        : null,
    [fontReady, headline, name],
  )
  const mats = useDisposable(() => [makeChalkMaterial(), makeChalkMaterial()], [])
  useMemo(() => {
    mats.forEach((m, i) => {
      m.uniforms.uInk.value = texts?.[i].ink ?? null
      m.uniforms.uOrder.value = texts?.[i].order ?? null
    })
  }, [mats, texts])

  // Bố cục: tiêu đề ~29% trên tâm, tên ~10% — cả hai trong 55% trên
  const layout = useMemo(() => {
    if (!texts) return null
    const [h, n] = texts
    let hw = Math.min(bw * 0.84, 6.4)
    if (hw / h.aspect > viewport.height * 0.12) hw = viewport.height * 0.12 * h.aspect
    let nw = Math.min(bw * 0.9, 7.2)
    if (nw / n.aspect > viewport.height * 0.2) nw = viewport.height * 0.2 * n.aspect
    return [
      { x: 0, y: viewport.height * 0.3, w: hw, h: hw / h.aspect },
      { x: 0, y: viewport.height * 0.1, w: nw, h: nw / n.aspect },
    ]
  }, [texts, bw, viewport.height])

  // Lịch viết theo số ký tự
  const plan = useMemo(() => {
    const hN = texts ? texts[0].units : 10
    const nN = texts ? texts[1].units : 10
    const h0 = 0.75
    const hd = Math.min(2.6, Math.max(1.2, hN * 0.11))
    const n0 = h0 + hd + 0.4
    const nd = Math.min(2.9, Math.max(1.3, nN * 0.15))
    const back = n0 + nd
    const bloom = back + 0.25
    return { h0, hd, n0, nd, back, bloom, reveal: bloom + 1.7 }
  }, [texts])
  const timing = reducedMotion ? { h0: 0.2, hd: 0, n0: 0.6, nd: 0, back: 0, bloom: 1.1, reveal: 2.2 } : plan

  const chalkLen = 0.36
  const pose = useMemo(() => {
    const dir = new THREE.Vector3(0.45, -0.4, 0.8).normalize()
    return {
      dir,
      write: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
      rest: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)),
      restPos: new THREE.Vector3(bw * 0.22, -bh / 2 + 0.17, 0.26),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      tip: { x: 0, y: 0 },
    }
  }, [bw, bh])

  const r = { chalk: useRef(null), head: useRef(null), name: useRef(null) }
  const dustN = budget({ desktop: 120, mobile: 80, preview: 30 }, preview)
  const ambientN = preview ? 10 : 26
  const dust = useGlowPoints(dustN + ambientN, { additive: true, soft: 1.3 })
  const sim = useMemo(
    () => ({
      v: new Float32Array(dustN * 3),
      life: new Float32Array(dustN),
      cursor: 0,
      writing: false,
      cue: new Set(),
      seed: Array.from({ length: ambientN }, (_, i) => {
        const rnd = seededRandom(i + 3)
        return { x: rnd() - 0.5, y: rnd(), z: rnd(), s: rnd(), ph: rnd() * 6.28 }
      }),
    }),
    [dustN, ambientN],
  )
  const once = (key) => {
    if (sim.cue.has(key)) return false
    sim.cue.add(key)
    return true
  }

  function tipWorld(i, p, out) {
    const txt = texts[i]
    const L = layout[i]
    tipAt(txt, p, pose.tip)
    return out.set(L.x + pose.tip.x * L.w, L.y + pose.tip.y * L.h, 0.03)
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const T = timing

    // --- Chữ ---
    const pH = reducedMotion ? 1.02 : progress(t, T.h0, T.hd) * 1.02
    const pN = reducedMotion ? 1.02 : progress(t, T.n0, T.nd) * 1.02
    mats[0].uniforms.uP.value = started ? pH : 0
    mats[1].uniforms.uP.value = started ? pN : 0
    mats[0].uniforms.uOpacity.value = reducedMotion ? progress(t, T.h0, 0.7) : 1
    mats[1].uniforms.uOpacity.value = reducedMotion ? progress(t, T.n0, 0.8) : 1
    if (layout) {
      const meshes = [r.head.current, r.name.current]
      meshes.forEach((m, i) => {
        if (!m) return
        m.position.set(layout[i].x, layout[i].y, 0.02)
        m.scale.set(layout[i].w, layout[i].h, 1)
      })
    }

    // --- Viên phấn ---
    const chalk = r.chalk.current
    let writing = false
    if (chalk) {
      const { a, b } = pose
      let lift = 0
      let q = 0 // 0 nằm máng → 1 tư thế viết
      if (!started || reducedMotion || !texts || !layout || t < T.h0 - 0.5) {
        a.copy(pose.restPos)
      } else if (t < T.h0) {
        const k = easeInOutCubic(progress(t, T.h0 - 0.5, 0.5))
        tipWorld(0, 0, b)
        a.copy(pose.restPos).lerp(b, k)
        lift = Math.sin(k * Math.PI) * 0.6
        q = k
      } else if (t < T.h0 + T.hd) {
        tipWorld(0, (t - T.h0) / T.hd, a)
        q = 1
        writing = true
      } else if (t < T.n0) {
        const k = easeInOutCubic(progress(t, T.h0 + T.hd, T.n0 - T.h0 - T.hd))
        tipWorld(0, 1, a)
        tipWorld(1, 0, b)
        a.lerp(b, k)
        lift = Math.sin(k * Math.PI) * 0.35
        q = 1
      } else if (t < T.back) {
        tipWorld(1, (t - T.n0) / T.nd, a)
        q = 1
        writing = true
      } else {
        const k = easeInOutCubic(progress(t, T.back, 0.6))
        tipWorld(1, 1, a)
        a.lerp(pose.restPos, k)
        lift = Math.sin(k * Math.PI) * 0.6
        q = 1 - k
      }
      chalk.quaternion.copy(pose.rest).slerp(pose.write, q)
      // đầu phấn ở `a`; thân lệch theo trục phấn khi đang viết
      chalk.position.copy(a).addScaledVector(pose.dir, (chalkLen / 2) * q)
      chalk.position.z += lift
    }
    if (writing !== sim.writing) {
      sim.writing = writing
      live.current.onWriting?.(writing)
    }

    // --- Bụi phấn: hạt rơi từ đầu phấn + bụi lơ lửng ---
    const { pos, col, size, alpha } = dust
    if (writing && chalk) {
      const emit = preview ? 1 : 2
      for (let e = 0; e < emit; e += 1) {
        const i = sim.cursor
        sim.cursor = (sim.cursor + 1) % dustN
        pos.set([chalk.position.x - pose.dir.x * chalkLen * 0.5 + rand(-0.03, 0.03), chalk.position.y - pose.dir.y * chalkLen * 0.5, 0.08], i * 3)
        sim.v.set([rand(-0.15, 0.15), rand(-0.05, 0.2), rand(0, 0.2)], i * 3)
        sim.life[i] = rand(0.8, 1.6)
        size[i] = rand(0.03, 0.07)
      }
    }
    for (let i = 0; i < dustN; i += 1) {
      const j = i * 3
      if (sim.life[i] <= 0) {
        alpha[i] = 0
        continue
      }
      sim.life[i] -= dt
      sim.v[j + 1] -= 0.35 * dt
      pos[j] += sim.v[j] * dt
      pos[j + 1] += sim.v[j + 1] * dt
      pos[j + 2] += sim.v[j + 2] * dt
      col.set([0.95, 0.95, 0.9], j)
      alpha[i] = Math.min(1, sim.life[i]) * 0.7
    }
    for (let k = 0; k < ambientN; k += 1) {
      const i = dustN + k
      const m = sim.seed[k]
      const y = ((m.y + time * 0.01 * (0.4 + m.s)) % 1) - 0.5
      pos.set([m.x * viewport.width + Math.sin(time * 0.25 + m.ph) * 0.2, y * viewport.height, 0.6 + m.z * 2], i * 3)
      col.set([1, 0.97, 0.88], i * 3)
      size[i] = 0.03 + m.s * 0.05
      alpha[i] = 0.18 + 0.18 * Math.sin(time * 0.7 + m.ph)
    }
    dust.update()

    // --- Âm thanh + reveal ---
    if (started && t >= T.bloom && once('bloom')) sfx?.play('bloom', { volume: 0.7 })
    if (started && reducedMotion && t >= T.h0 && once('chime')) sfx?.play('chime', { volume: 0.5 })
    if (started && t >= T.reveal && once('reveal')) onReveal()
  })

  const fy = (sy) => sy * (bh / 2 + FRAME / 2)
  const fx = (sx) => sx * (bw / 2 + FRAME / 2)
  return (
    <>
      <ambientLight intensity={0.9} color="#FFF3E0" />
      <directionalLight position={[2, 3, 6]} intensity={2.2} color="#FFEBD0" />

      <mesh>
        <planeGeometry args={[bw, bh]} />
        <meshBasicMaterial map={boardTex} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={`h${s}`} position={[0, fy(s), 0.08]}>
          <boxGeometry args={[bw + FRAME * 2, FRAME, 0.2]} />
          <meshStandardMaterial map={wood} roughness={0.7} />
        </mesh>
      ))}
      {[1, -1].map((s) => (
        <mesh key={`v${s}`} position={[fx(s), 0, 0.08]} rotation={[0, 0, Math.PI / 2]}>
          <boxGeometry args={[bh, FRAME, 0.2]} />
          <meshStandardMaterial map={wood} roughness={0.7} />
        </mesh>
      ))}
      {/* máng phấn + giẻ lau */}
      <mesh position={[0, -bh / 2 + 0.05, 0.17]}>
        <boxGeometry args={[bw, 0.1, 0.34]} />
        <meshStandardMaterial map={wood} roughness={0.7} />
      </mesh>
      <group position={[-bw * 0.24, -bh / 2 + 0.18, 0.2]}>
        <mesh>
          <boxGeometry args={[0.62, 0.12, 0.22]} />
          <meshStandardMaterial color="#3B3F4A" roughness={1} />
        </mesh>
        <mesh position={[0, 0.1, 0]}>
          <boxGeometry args={[0.62, 0.08, 0.22]} />
          <meshStandardMaterial map={wood} roughness={0.7} />
        </mesh>
      </group>

      <mesh ref={r.head} material={mats[0]} visible={Boolean(layout)} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={r.name} material={mats[1]} visible={Boolean(layout)} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      <mesh ref={r.chalk}>
        <cylinderGeometry args={[0.045, 0.05, chalkLen, 10]} />
        <meshStandardMaterial color="#F6F4EC" roughness={0.95} />
      </mesh>

      <points geometry={dust.geometry} material={dust.material} frustumCulled={false} renderOrder={3} />

      <Flowers
        bw={bw}
        bh={bh}
        accent={accent}
        count={budget({ desktop: 16, mobile: 14, preview: 8 }, preview)}
        clockRef={clock}
        bloomAt={started ? timing.bloom : 1e9}
        reducedMotion={reducedMotion}
      />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const [writing, setWriting] = useState(false)
  useSfxLoop('chalk', writing && !preview, { volume: 0.55 })
  const name = String(data.recipientName || '').trim() || 'Thầy cô kính mến'
  const headline = String(data.occasion?.headline || '').trim() || 'Tri ân thầy cô'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: BG }}>
      <StageCanvas preview={preview} background={BG} camera={{ position: [0, 0, CAM_Z], fov: 50, near: 0.1, far: 40 }}>
        <Classroom
          name={name}
          headline={headline}
          accent={data.accent}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
          onWriting={setWriting}
          sfx={preview ? null : sfx}
        />
      </StageCanvas>
    </div>
  )
}
