/**
 * Mai đào ngày Tết — cành mai (vàng) và đào (hồng) viền khung, hoa rơi theo gió, nền đỏ son hoa văn trám vàng.
 * Sau `started`: bao lì xì bay lả tả vào, một bao mở nắp, thiệp vàng trồi lên rồi lớn dần ở nửa trên
 * mang headline + tên người nhận, pháo sáng nhỏ lấp lánh → onReveal.
 * Cành = 1 mesh gộp/cành, hoa = InstancedMesh, nhị hoa + pháo sáng = glow points.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  makeGlowTexture,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { Backdrop, HAND_FONT, SceneBloom, rand, useFontReady, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'
import { fitPlane, headlineOf, nameOf, useBursts, useCues, useTitle } from './festiveKit'

const CAMERA = { position: [0, 0, 10], fov: 50, near: 0.1, far: 100 }
const BG = [
  [0, '#3E0910'],
  [0.4, '#6E1116'],
  [0.78, '#9A2A1A'],
  [1, '#B9542A'],
]
const MAI = ['#FFC21A', '#FFD54A', '#FFB300', '#FFE07A']
const DAO = ['#FF8FB1', '#FFB3C9', '#F2709A', '#FFD0DD']
const SPARK = ['#FFD36B', '#FFF2C4', '#FF7A4A']
const ENV_W = 0.9
const ENV_H = 1.36
const CARD_W = ENV_W * 0.84
const CARD_H = ENV_H * 0.62
// Mốc (giây sau started); reducedMotion nén lại bằng K
const T = { fly: 1.8, flap: 1.9, rise: 2.5, swap: 3.7, title: 4.3, reveal: 5.5 }

const PATTERN_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

// Hoa văn trám + vòng tròn vàng rất mờ, quầng ấm sau thiệp
const PATTERN_FRAG = /* glsl */ `
uniform float uTime;
uniform vec2 uGlow;
uniform float uGlowAmt;
varying vec3 vW;
void main() {
  vec2 p = vW.xy * 1.6;
  vec2 q = vec2(p.x + p.y, p.x - p.y) * 0.70710678;
  vec2 f = fract(q) - 0.5;
  float line = smoothstep(0.025, 0.0, 0.5 - max(abs(f.x), abs(f.y)));
  float r = length(f);
  float ring = smoothstep(0.03, 0.0, abs(r - 0.17));
  float dotc = smoothstep(0.06, 0.03, r);
  float pat = line * 0.55 + ring * 0.8 + dotc;
  vec2 d = vW.xy - uGlow;
  float g = exp(-dot(d, d) * 0.12) * uGlowAmt;
  float shimmer = 0.75 + 0.25 * sin(uTime * 0.6 + q.x * 0.8 + q.y * 0.5);
  gl_FragColor = vec4(vec3(1.0, 0.74, 0.34), pat * 0.07 * shimmer + g * 0.22);
  #include <colorspace_fragment>
}`

/** Hoa 5 cánh: quạt tam giác (tâm + 2 vòng) để có gradient màu tâm → mép, mép hơi khum về phía camera. */
function blossomGeometry() {
  const N = 60
  const pos = [0, 0, -0.1]
  const col = [0.9, 0.42, 0.32]
  ;[
    [0.42, [1, 0.9, 0.86]],
    [1, [1, 1, 1]],
  ].forEach(([k, c]) => {
    for (let i = 0; i < N; i += 1) {
      const a = (i / N) * Math.PI * 2
      const r = (0.32 + 0.68 * Math.abs(Math.cos(2.5 * a)) ** 0.55) * k
      pos.push(r * Math.cos(a), r * Math.sin(a), 0.2 * k * k)
      col.push(...c)
    }
  })
  const idx = []
  for (let i = 0; i < N; i += 1) {
    const j = (i + 1) % N
    idx.push(0, 1 + i, 1 + j)
    idx.push(1 + i, 1 + N + i, 1 + N + j, 1 + i, 1 + N + j, 1 + j)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Ống thuôn dần theo đường cong (gốc r → ngọn 0.28r). */
function taperedTube(curve, r, segs) {
  const g = new THREE.TubeGeometry(curve, segs, r, 6, false)
  const pos = g.attributes.position
  const P = new THREE.Vector3()
  const v = new THREE.Vector3()
  for (let i = 0; i <= segs; i += 1) {
    curve.getPointAt(i / segs, P)
    const k = 1 - 0.72 * (i / segs)
    for (let j = 0; j <= 6; j += 1) {
      const n = i * 7 + j
      v.fromBufferAttribute(pos, n).sub(P).multiplyScalar(k).add(P)
      pos.setXYZ(n, v.x, v.y, v.z)
    }
  }
  return g
}

/** Cành chính + 2 cấp cành con, gốc tại (0,0,0) local. */
function growBranches(rnd, angle, length, radius) {
  const out = []
  const grow = (s, a, len, r, depth) => {
    const pts = [s]
    let p = s
    let ang = a
    for (let k = 0; k < 3; k += 1) {
      ang += (rnd() - 0.5) * 0.55
      p = new THREE.Vector3(p.x + (Math.cos(ang) * len) / 3, p.y + (Math.sin(ang) * len) / 3, (rnd() - 0.5) * 0.25)
      pts.push(p)
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    out.push({ curve, r, depth })
    if (depth >= 2) return
    const kids = depth === 0 ? 4 : 2
    for (let j = 0; j < kids; j += 1) {
      const u = 0.22 + (0.68 * (j + rnd() * 0.7)) / kids
      const tan = curve.getTangentAt(u)
      const side = j % 2 ? 1 : -1
      grow(curve.getPointAt(u), Math.atan2(tan.y, tan.x) + side * (0.45 + rnd() * 0.45), len * (0.32 + rnd() * 0.2), r * (1 - 0.72 * u) * 0.8, depth + 1)
    }
  }
  grow(new THREE.Vector3(), angle, length, radius, 0)
  return out
}

function Branch({ spec, flowerGeo, flowerMat, barkMat, clock, reducedMotion }) {
  const { anchor, angle, length, radius, colors, count, seed, sway } = spec
  const group = useRef(null)
  const flowers = useRef(null)
  const built = useDisposable(() => {
    const rnd = seededRandom(seed)
    const branches = growBranches(rnd, angle, length, radius)
    const tubes = branches.map((b) => taperedTube(b.curve, b.r, b.depth === 0 ? 24 : 12))
    const geo = mergeGeometries(tubes)
    tubes.forEach((t) => t.dispose())
    const kids = branches.filter((b) => b.depth > 0)
    const items = []
    for (let i = 0; i < count; i += 1) {
      const b = rnd() < 0.8 && kids.length ? kids[Math.floor(rnd() * kids.length)] : branches[0]
      const u = b.depth === 0 ? 0.3 + 0.7 * rnd() : 0.15 + 0.85 * rnd()
      const p = b.curve.getPointAt(u)
      const bud = rnd() < 0.22
      items.push({
        p: [p.x + (rnd() - 0.5) * 0.12, p.y + (rnd() - 0.5) * 0.12, p.z + 0.06 + rnd() * 0.05],
        s: bud ? 0.05 + rnd() * 0.03 : 0.11 + rnd() * 0.06,
        rot: [(rnd() - 0.5) * 1.1, (rnd() - 0.5) * 1.1, rnd() * Math.PI * 2],
        c: colors[Math.floor(rnd() * colors.length)],
        bud,
      })
    }
    return { geo, items, dispose: () => geo.dispose() }
  }, [seed, angle, length, radius, count, colors])

  const stamens = useGlowPoints(count, { soft: 1.4 })
  useEffect(() => {
    const m = flowers.current
    if (!m) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    const glow = new THREE.Color(colors === MAI ? '#FF8A1A' : '#FFF0B8').multiplyScalar(1.4)
    built.items.forEach((it, i) => {
      o.position.set(...it.p)
      o.rotation.set(...it.rot)
      o.scale.setScalar(it.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.set(it.c))
      stamens.pos.set([it.p[0], it.p[1], it.p[2] + 0.03], i * 3)
      stamens.col.set([glow.r, glow.g, glow.b], i * 3)
      stamens.size[i] = it.bud ? 0 : it.s * 0.6
      stamens.alpha[i] = 0.85
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    stamens.update()
  }, [built, stamens, colors])

  useFrame(() => {
    if (!group.current || reducedMotion) return
    group.current.rotation.z = Math.sin(clock.idle * 0.7 + seed) * sway + Math.sin(clock.idle * 1.9 + seed) * sway * 0.25
  })

  return (
    <group ref={group} position={[anchor[0], anchor[1], -0.6]}>
      <mesh geometry={built.geo} material={barkMat} />
      <instancedMesh ref={flowers} args={[flowerGeo, flowerMat, count]} frustumCulled={false} />
      <points geometry={stamens.geometry} material={stamens.material} frustumCulled={false} />
    </group>
  )
}

function FallingBlossoms({ count, geo, mat, clock, started }) {
  const ref = useRef(null)
  const { viewport } = useThree()
  const vp = useLatest(viewport)
  const sim = useMemo(() => {
    const items = []
    for (let i = 0; i < count; i += 1) {
      items.push({ x: rand(-3, 3), y: rand(-6, 6), z: rand(-2.5, 0.8), vy: rand(0.25, 0.55), ph: rand(0, 6.28), rx: rand(0.6, 1.8), ry: rand(0.4, 1.4), s: rand(0.08, 0.14), first: true })
    }
    return items
  }, [count])
  const o = useMemo(() => new THREE.Object3D(), [])

  useEffect(() => {
    const m = ref.current
    const c = new THREE.Color()
    sim.forEach((_, i) => m.setColorAt(i, c.set(i % 2 ? MAI[i % MAI.length] : DAO[i % DAO.length])))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [sim])

  useFrame((_, delta) => {
    const m = ref.current
    if (!m) return
    const dt = Math.min(delta, 1 / 20)
    const { width: vw, height: vh } = vp.current
    const time = clock.idle
    const gust = started ? 1.3 * Math.exp(-((clock.t - 0.8) ** 2) / 0.9) : 0
    const wind = 0.22 + gust
    sim.forEach((it, i) => {
      if (it.first) {
        it.x = rand(-vw / 2, vw / 2)
        it.y = rand(-vh / 2, vh / 2 + 1)
        it.first = false
      }
      it.y -= it.vy * dt * (1 + gust * 0.4)
      it.x += (wind + Math.sin(time * 0.9 + it.ph) * 0.35) * dt
      if (it.y < -vh / 2 - 0.5 || it.x > vw / 2 + 0.8) {
        it.y = vh / 2 + rand(0.2, 1.2)
        it.x = rand(-vw / 2 - 1.2, vw / 2)
      }
      o.position.set(it.x, it.y, it.z)
      o.rotation.set(time * it.rx + it.ph, time * it.ry, it.ph)
      o.scale.setScalar(it.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={ref} args={[geo, mat, count]} frustumCulled={false} />
}

function drawFlower(ctx, x, y, r, color) {
  ctx.fillStyle = color
  for (let k = 0; k < 5; k += 1) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2
    ctx.beginPath()
    ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.48, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = '#B3122A'
  ctx.beginPath()
  ctx.arc(x, y, r * 0.22, 0, Math.PI * 2)
  ctx.fill()
}

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Mặt trước bao lì xì: đỏ son, viền vàng kép, nếp nắp chữ V, huy hiệu vàng chữ "Lộc", hoa mai 4 góc. */
const envelopeFront = () =>
  canvasTexture(360, 544, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#D8202F')
    g.addColorStop(1, '#A30E21')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#F4C45A'
    ctx.lineWidth = 6
    ctx.strokeRect(18, 18, W - 36, H - 36)
    ctx.lineWidth = 2
    ctx.strokeRect(30, 30, W - 60, H - 60)
    ctx.beginPath()
    ctx.moveTo(30, 30)
    ctx.lineTo(W / 2, 150)
    ctx.lineTo(W - 30, 30)
    ctx.stroke()
    const cy = H * 0.58
    const m = ctx.createRadialGradient(W / 2, cy - 30, 10, W / 2, cy, 96)
    m.addColorStop(0, '#FFE9A8')
    m.addColorStop(1, '#DC9E34')
    ctx.fillStyle = m
    ctx.beginPath()
    ctx.arc(W / 2, cy, 92, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#FFE7A6'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(W / 2, cy, 102, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#A3101F'
    ctx.font = `700 92px ${HAND_FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('Lộc', W / 2, cy + 4)
    ;[
      [52, H - 52],
      [W - 52, H - 52],
    ].forEach(([x, y]) => drawFlower(ctx, x, y, 16, '#F9D24F'))
  })

/** Thiệp vàng: nhũ vàng chéo, viền đỏ, hoa mai đỏ ở góc. */
const goldCard = () =>
  canvasTexture(540, 400, (ctx, W, H) => {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#FBE6A6')
    g.addColorStop(0.45, '#EDBE5A')
    g.addColorStop(0.7, '#FCE9B4')
    g.addColorStop(1, '#DDA23A')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#A3101F'
    ctx.lineWidth = 5
    ctx.strokeRect(16, 16, W - 32, H - 32)
    ctx.strokeStyle = '#B5801E'
    ctx.lineWidth = 2
    ctx.strokeRect(27, 27, W - 54, H - 54)
    ;[
      [46, 46],
      [W - 46, 46],
      [46, H - 46],
      [W - 46, H - 46],
    ].forEach(([x, y]) => drawFlower(ctx, x, y, 13, '#C8192C'))
  })

function TetScene({ name, headline, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const vw = viewport.width
  const vh = viewport.height
  const K = reducedMotion ? 0.55 : 1
  const clock = useTimeline(started)
  const cue = useCues()
  const fontReady = useFontReady('Lộc')

  const flowerGeo = useDisposable(blossomGeometry, [])
  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64)
    const m = {
      glow,
      flower: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }),
      bark: new THREE.MeshStandardMaterial({ color: '#3A2018', roughness: 0.95 }),
      back: new THREE.MeshBasicMaterial({ color: '#8E0C1C', side: THREE.DoubleSide }),
      inner: new THREE.MeshBasicMaterial({ color: '#FFD27A', map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      pattern: new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uGlow: { value: new THREE.Vector2() }, uGlowAmt: { value: 0.4 } },
        vertexShader: PATTERN_VERT,
        fragmentShader: PATTERN_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture) && v.dispose())
    return m
  }, [])
  const paper = useDisposable(() => {
    if (!fontReady) return null
    const front = envelopeFront()
    const card = goldCard()
    const p = {
      front: new THREE.MeshBasicMaterial({ map: front }),
      frontDouble: new THREE.MeshBasicMaterial({ map: front, side: THREE.DoubleSide }),
      card: new THREE.MeshBasicMaterial({ map: card, toneMapped: false }),
    }
    p.dispose = () => {
      front.dispose()
      card.dispose()
      Object.values(p).forEach((v) => v?.isMaterial && v.dispose())
    }
    return p
  }, [fontReady])
  const flapGeo = useDisposable(() => {
    const s = new THREE.Shape()
    s.moveTo(-ENV_W / 2, 0)
    s.lineTo(ENV_W / 2, 0)
    s.lineTo(0, -ENV_H * 0.4)
    s.closePath()
    return new THREE.ShapeGeometry(s)
  }, [])

  const title = useTitle({ headline, name, headlineColor: '#8E1420', nameColor: '#7A0E18', glow: 'rgba(255,246,214,0.9)', blur: 8, shine: '#FFFFFF' })
  const bursts = useBursts(budget({ desktop: 220, mobile: 150, preview: 80 }, preview))

  const nMain = budget({ desktop: 70, mobile: 46, preview: 26 }, preview)
  const specs = useMemo(() => {
    const L = Math.min(vw * 0.8, 7)
    return [
      { key: 'mai', anchor: [-vw / 2 - 0.15, vh / 2 + 0.1], angle: -0.38, length: L, radius: 0.085, colors: MAI, count: nMain, seed: 3, sway: 0.018 },
      { key: 'dao', anchor: [vw / 2 + 0.15, vh * 0.44], angle: Math.PI + 0.42, length: L * 0.78, radius: 0.075, colors: DAO, count: Math.round(nMain * 0.85), seed: 9, sway: 0.022 },
      { key: 'dao2', anchor: [-vw / 2 - 0.1, -vh * 0.26], angle: 0.32, length: L * 0.6, radius: 0.07, colors: DAO, count: Math.round(nMain * 0.55), seed: 17, sway: 0.02 },
      { key: 'mai2', anchor: [vw / 2 + 0.1, -vh * 0.38], angle: Math.PI - 0.28, length: L * 0.55, radius: 0.065, colors: MAI, count: Math.round(nMain * 0.5), seed: 23, sway: 0.02 },
    ]
  }, [vw, vh, nMain])
  const nFall = Math.round(budget({ desktop: 70, mobile: 44, preview: 20 }, preview) * (reducedMotion ? 0.5 : 1))
  const nExtra = preview || reducedMotion ? 2 : 4
  const extrasSeed = useMemo(() => Array.from({ length: nExtra }, (_, i) => ({ x: rand(-0.45, 0.45), d: 0.15 * i + rand(0, 0.2), dur: rand(2.6, 3.4), ph: rand(0, 6), s: rand(0.55, 0.75) })), [nExtra])

  const r = { hero: useRef(null), flap: useRef(null), card: useRef(null), inner: useRef(null), big: useRef(null), title: useRef(null), extras: useRef([]) }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const time = clock.idle
    const s = clock.t / K
    const wob = reducedMotion ? 0 : 1
    const glowY = vh * 0.2
    mats.pattern.uniforms.uTime.value = time
    mats.pattern.uniforms.uGlow.value.set(0, glowY)
    mats.pattern.uniforms.uGlowAmt.value = 0.4 + 0.6 * easeOutCubic(progress(s, T.rise, 2))
    bursts.step(dt)
    if (!started || !paper) return

    // Bao lì xì phụ bay lả tả qua màn hình
    extrasSeed.forEach((e, i) => {
      const m = r.extras.current[i]
      if (!m) return
      const p = progress(s, e.d, e.dur)
      m.visible = p > 0 && p < 1
      m.position.set(e.x * vw + Math.sin(s * 2.4 + e.ph) * 0.6 * wob, lerp(vh / 2 + 1, -vh / 2 - 1.2, p), -0.2 - i * 0.15)
      m.rotation.set(Math.sin(s * 3 + e.ph) * 0.5 * wob, Math.sin(s * 2.2 + e.ph) * 1.2 * wob, Math.sin(s * 2.7 + e.ph) * 0.6 * wob)
      m.scale.setScalar(e.s)
    })

    // Bao chính: bay vào → lơ lửng → mở nắp → thiệp trồi lên → rơi xuống
    const hero = r.hero.current
    const sh = Math.min(1.6, (vw * 0.36) / ENV_W)
    const ty = vh * 0.16
    const fly = progress(s, 0, T.fly)
    const e = easeOutCubic(fly)
    const drop = progress(s, T.swap, 1.1) ** 2
    hero.visible = s < T.swap + 1.1
    hero.position.set(
      lerp(vw * 0.55, 0, e) + Math.sin(s * 3.2) * 0.5 * (1 - e) * wob,
      lerp(vh * 0.62, ty, e) + Math.sin(time * 1.5) * 0.03 * wob - drop * vh * 0.8,
      0.3,
    )
    hero.rotation.set(0, Math.sin(s * 4) * 0.9 * (1 - e) * wob, Math.sin(s * 5.5) * 0.55 * (1 - e) * wob + drop * 0.6)
    hero.scale.setScalar(sh)
    r.flap.current.rotation.x = easeInOutCubic(progress(s, T.flap, 0.6)) * Math.PI * 0.96
    const rise = easeOutCubic(progress(s, T.rise, 1))
    r.card.current.position.y = -0.05 + rise * ENV_H * 0.6
    r.card.current.visible = s < T.swap
    const innerAmt = rise * (1 - progress(s, T.swap, 0.4))
    r.inner.current.scale.setScalar(0.001 + innerAmt * 1.9)

    // Thiệp lớn: tách khỏi bao, lớn dần lên nửa trên
    const big = r.big.current
    const sw = progress(s, T.swap, 1.1)
    const se = easeOutCubic(sw)
    big.visible = s >= T.swap
    const cw = Math.min(vw * 0.84, 4.6)
    const ch = cw / 1.35
    const cy = vh * 0.22
    const fromY = ty + (-0.05 + ENV_H * 0.6) * sh
    big.position.set(0, lerp(fromY, cy, se), 0.4)
    big.scale.set(lerp(CARD_W * sh, cw, se), lerp(CARD_H * sh, ch, se), 1)
    big.rotation.z = (1 - se) * 0.08 * Math.sin(s * 6) * wob

    const tm = r.title.current
    tm.visible = Boolean(title.tex) && s > T.title - 0.1
    if (title.tex) fitPlane(tm, title.tex.aspect, cw * 0.82, ch * 0.66)
    tm.position.set(0, cy, 0.42)
    title.material.uniforms.uProgress.value = progress(s, T.title, 1.3)
    title.material.uniforms.uOpacity.value = progress(s, T.title - 0.1, 0.4)

    cue('flutter', s, 0.05, () => sfx.play('paper_flap', { volume: 0.5 }))
    cue('flap', s, T.flap, () => sfx.play('paper_flap', { volume: 0.6, rate: 1.2 }))
    cue('coin', s, T.rise, () => sfx.play('coin', { volume: 0.6 }))
    cue('swap', s, T.swap, () => sfx.play('whoosh', { volume: 0.4 }))
    cue('pop1', s, T.title - 0.1, () => {
      bursts.burst(-cw * 0.42, cy + ch * 0.45, 0.5, 30, SPARK)
      sfx.play('firecracker', { volume: 0.28, pan: -0.4 })
    })
    cue('pop2', s, T.title + 0.3, () => {
      bursts.burst(cw * 0.44, cy + ch * 0.4, 0.5, 30, SPARK)
      sfx.play('sparkle', { volume: 0.5, pan: 0.4 })
    })
    cue('pop3', s, T.title + 0.7, () => bursts.burst(-cw * 0.3, cy - ch * 0.5, 0.5, 24, SPARK, { speed: 1.6 }))
    cue('reveal', s, T.reveal, onReveal)
  })

  return (
    <>
      <ambientLight intensity={0.75} color="#FFE2C4" />
      <directionalLight position={[2, 4, 6]} intensity={1.7} color="#FFF1DC" />
      <mesh position={[0, 0, -1]} material={mats.pattern}>
        <planeGeometry args={[60, 60]} />
      </mesh>
      {specs.map((spec) => (
        <Branch key={spec.key} spec={spec} flowerGeo={flowerGeo} flowerMat={mats.flower} barkMat={mats.bark} clock={clock} reducedMotion={reducedMotion} />
      ))}
      <FallingBlossoms count={nFall} geo={flowerGeo} mat={mats.flower} clock={clock} started={started} />

      {paper ? (
        <>
          {extrasSeed.map((e, i) => (
            <mesh key={i} ref={(m) => { r.extras.current[i] = m }} material={paper.frontDouble} visible={false}>
              <planeGeometry args={[ENV_W, ENV_H]} />
            </mesh>
          ))}
          <group ref={r.hero} visible={false}>
            <mesh material={paper.front}>
              <planeGeometry args={[ENV_W, ENV_H]} />
            </mesh>
            <mesh ref={r.card} material={paper.card} position={[0, -0.05, -0.01]}>
              <planeGeometry args={[CARD_W, CARD_H]} />
            </mesh>
            <mesh ref={r.inner} material={mats.inner} position={[0, ENV_H / 2, -0.016]} scale={0.001}>
              <planeGeometry args={[1, 1]} />
            </mesh>
            <mesh material={mats.back} position-z={-0.022}>
              <planeGeometry args={[ENV_W, ENV_H]} />
            </mesh>
            <group ref={r.flap} position={[0, ENV_H / 2, -0.024]}>
              <mesh geometry={flapGeo} material={mats.back} />
            </group>
          </group>
          <mesh ref={r.big} material={paper.card} visible={false}>
            <planeGeometry args={[1, 1]} />
          </mesh>
        </>
      ) : null}
      <mesh ref={r.title} material={title.material} visible={false} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <points geometry={bursts.gp.geometry} material={bursts.gp.material} frustumCulled={false} renderOrder={11} />
      <SceneBloom preview={preview} intensity={0.7} threshold={0.92} radius={0.5} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  useSfxLoop('wind', started && !preview, { volume: 0.18 })
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#6E1116' }}>
      <StageCanvas preview={preview} background="#6E1116" camera={CAMERA}>
        <Backdrop stops={BG} />
        <TetScene
          name={nameOf(data)}
          headline={headlineOf(data, 'Chúc mừng năm mới')}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
          sfx={sfx}
        />
      </StageCanvas>
    </div>
  )
}
