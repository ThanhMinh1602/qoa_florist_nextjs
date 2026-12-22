/**
 * Tung mũ tốt nghiệp — hoàng hôn vàng, dải bóng người ở đáy màn hình. Bắt đầu: cả lớp tung mũ
 * (InstancedMesh, xoay + trọng lực), confetti; một chiếc mũ "chính" bay chậm dần về gần camera,
 * dừng ở ~20% trên cùng, tiêu đề + tên vàng hiện ngay dưới nó → onReveal.
 * 1 draw call cho toàn bộ mũ, 1 cho bóng người mỗi lớp, chữ là CanvasTexture.
 */
import { useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  easeInOutSine,
  easeOutCubic,
  makeGlowTexture,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx } from '../../stage/sfx'
import { Backdrop, Confetti, HAND_FONT, SceneBloom, rand, safeColor, useFontReady, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'

const BG = '#2A1B45'
const SKY = [
  [0, '#2A1B45'],
  [0.34, '#7A3A63'],
  [0.6, '#D9694F'],
  [0.8, '#F7A452'],
  [1, '#FFD98F'],
]
const GOLD = '#E3AE47'
const CONFETTI = ['#FFD36E', '#FFF1CF', '#F58E6B', '#FFFFFF', '#C9A2FF', '#F2C14E']
const CAM_Z = 14
const FOV = 50
const HERO_Z = 4

// Mốc thời gian (giây kể từ started)
const T_THROW = 0.35
const T_HERO = 0.55
const HERO_FLIGHT = 2.0
const T_TITLE = 2.3
const T_NAME = 2.6
const T_REVEAL = 4.0
const G = 9

function uiFont() {
  const v = typeof document !== 'undefined' ? getComputedStyle(document.documentElement).getPropertyValue('--font-be-vietnam').trim() : ''
  return v || 'system-ui, sans-serif'
}

function paint(geo, hex) {
  const c = new THREE.Color(hex)
  const arr = new Float32Array(geo.attributes.position.count * 3)
  for (let i = 0; i < arr.length; i += 3) arr.set([c.r, c.g, c.b], i)
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return geo
}

/** [thân mũ, tua (gốc ở điểm treo), mũ đầy đủ cho instance]. Cạnh bảng = 1. */
function makeCapGeometries() {
  const board = paint(new THREE.BoxGeometry(1, 0.05, 1), '#1D1B26')
  const skull = paint(new THREE.CylinderGeometry(0.33, 0.36, 0.3, 20), '#2A2636').translate(0, -0.17, 0)
  const button = paint(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), GOLD).translate(0, 0.04, 0)
  const cord = paint(new THREE.BoxGeometry(0.025, 0.015, 0.68), GOLD).rotateY(Math.PI / 4).translate(0.24, 0.035, 0.24)
  const strand = paint(new THREE.CylinderGeometry(0.018, 0.018, 0.32, 6), GOLD).translate(0, -0.16, 0)
  const tuft = paint(new THREE.CylinderGeometry(0.025, 0.07, 0.2, 8), GOLD).translate(0, -0.4, 0)
  const body = mergeGeometries([board, skull, button, cord])
  const tassel = mergeGeometries([strand, tuft])
  const hung = tassel.clone().translate(0.48, 0.03, 0.48)
  const full = mergeGeometries([body, hung])
  for (const g of [board, skull, button, cord, strand, tuft, hung]) g.dispose()
  return [body, tassel, full]
}

/** Dải bóng người (vai, đầu, vài người đội mũ / giơ tay). Gốc y = 0 là mép dưới màn hình. */
function makeCrowd(seed, { count, width, minH, maxH, capChance, armChance }) {
  const rnd = seededRandom(seed)
  const shapes = []
  const step = width / count
  for (let i = 0; i < count; i += 1) {
    const x = -width / 2 + (i + 0.2 + rnd() * 0.6) * step
    const sw = 0.36 + rnd() * 0.14
    const h = minH + rnd() * (maxH - minH)
    const body = new THREE.Shape()
    body.moveTo(x - sw, -4)
    body.lineTo(x - sw, h - 0.2)
    body.quadraticCurveTo(x - sw, h, x - sw + 0.22, h)
    body.lineTo(x + sw - 0.22, h)
    body.quadraticCurveTo(x + sw, h, x + sw, h - 0.2)
    body.lineTo(x + sw, -4)
    shapes.push(body)
    const neck = new THREE.Shape()
    neck.moveTo(x - 0.08, h - 0.05)
    neck.lineTo(x + 0.08, h - 0.05)
    neck.lineTo(x + 0.08, h + 0.22)
    neck.lineTo(x - 0.08, h + 0.22)
    shapes.push(neck)
    const hr = 0.17 + rnd() * 0.04
    const hy = h + 0.12 + hr
    const head = new THREE.Shape()
    head.absarc(x, hy, hr, 0, Math.PI * 2, false)
    shapes.push(head)
    if (rnd() < capChance) {
      const top = hy + hr * 0.6
      const tilt = (rnd() - 0.5) * 0.12
      const cap = new THREE.Shape()
      cap.moveTo(x - 0.44, top + 0.02 - tilt)
      cap.lineTo(x + 0.44, top + 0.02 + tilt)
      cap.lineTo(x + 0.44, top + 0.08 + tilt)
      cap.lineTo(x - 0.44, top + 0.08 - tilt)
      shapes.push(cap)
    }
    if (rnd() < armChance) {
      const side = rnd() < 0.5 ? -1 : 1
      const ax = x + side * sw * 0.75
      const ay = h - 0.1
      const bx = x + side * (sw + 0.15 + rnd() * 0.3)
      const by = h + 0.95 + rnd() * 0.35
      const len = Math.hypot(bx - ax, by - ay)
      const nx = (-(by - ay) / len) * 0.08
      const ny = ((bx - ax) / len) * 0.08
      const arm = new THREE.Shape()
      arm.moveTo(ax + nx, ay + ny)
      arm.lineTo(bx + nx, by + ny)
      arm.lineTo(bx - nx, by - ny)
      arm.lineTo(ax - nx, ay - ny)
      shapes.push(arm)
      const fist = new THREE.Shape()
      fist.absarc(bx, by, 0.11, 0, Math.PI * 2, false)
      shapes.push(fist)
    }
  }
  return new THREE.ShapeGeometry(shapes, 6)
}

/** Một dòng chữ → CanvasTexture. fill: màu hoặc (ctx, w, h) => gradient. */
function textTexture(text, { font, size, fill, stroke, glow, blur = 0, maxWidth = 1500 }) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  let s = size
  ctx.font = `${s}px ${font}`
  const w0 = ctx.measureText(text).width
  if (w0 > maxWidth) s = Math.floor((s * maxWidth) / w0)
  ctx.font = `${s}px ${font}`
  const pad = Math.ceil(s * 0.35 + blur)
  canvas.width = Math.ceil(ctx.measureText(text).width + pad * 2)
  canvas.height = Math.ceil(s * 1.45 + pad * 2)
  ctx.font = `${s}px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cx = canvas.width / 2
  const cy = canvas.height / 2
  if (glow) {
    ctx.shadowColor = glow
    ctx.shadowBlur = blur
  }
  ctx.fillStyle = typeof fill === 'function' ? fill(ctx, canvas.width, canvas.height) : fill
  ctx.fillText(text, cx, cy)
  ctx.shadowBlur = 0
  if (stroke) {
    ctx.lineWidth = Math.max(1.5, s * 0.012)
    ctx.strokeStyle = stroke
    ctx.strokeText(text, cx, cy)
    ctx.fillText(text, cx, cy)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, aspect: canvas.width / canvas.height, dispose: () => texture.dispose() }
}

const goldFill = (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.8)
  g.addColorStop(0, '#FFF6D6')
  g.addColorStop(0.45, '#F7CF6B')
  g.addColorStop(0.7, '#D99A2B')
  g.addColorStop(1, '#FFE7A3')
  return g
}

function Crowd() {
  const { viewport } = useThree()
  const geos = useDisposable(
    () => [
      makeCrowd(1903, { count: 44, width: 32, minH: 1.9, maxH: 2.6, capChance: 0.5, armChance: 0.12 }),
      makeCrowd(2611, { count: 34, width: 30, minH: 0.8, maxH: 1.5, capChance: 0.55, armChance: 0.3 }),
    ],
    [],
  )
  const far = useRef(null)
  const near = useRef(null)
  useFrame(({ clock }) => {
    // Đám đông nhún nhẹ (dùng elapsedTime cho dao động vô hạn là được: chỉ là pha)
    const t = clock.elapsedTime
    if (far.current) far.current.position.y = Math.sin(t * 1.1) * 0.03
    if (near.current) near.current.position.y = Math.sin(t * 1.4 + 1) * 0.05
  })
  return (
    <group position={[0, -viewport.height / 2, 0]}>
      <mesh ref={far} geometry={geos[0]} position-z={-3.2}>
        <meshBasicMaterial color="#6E2F54" />
      </mesh>
      <mesh ref={near} geometry={geos[1]} position-z={1.2}>
        <meshBasicMaterial color="#1C0F27" />
      </mesh>
    </group>
  )
}

function Sun() {
  const { viewport } = useThree()
  const tex = useDisposable(() => makeGlowTexture(128, { hardness: 0.12 }), [])
  const w = Math.max(viewport.width, viewport.height * 0.6)
  return (
    <group position={[0, -viewport.height * 0.27, -9]}>
      <sprite scale={[w * 2.2, w * 1.4, 1]}>
        <spriteMaterial map={tex} color="#FFB25E" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <sprite scale={[3.4, 3.4, 1]}>
        <spriteMaterial map={tex} color="#FFF0C0" transparent opacity={0.95} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  )
}

/** Bụi vàng lơ lửng trong nắng chiều. */
function Motes({ count }) {
  const { viewport } = useThree()
  const gp = useGlowPoints(count, { soft: 1.4 })
  const seed = useMemo(() => {
    const rnd = seededRandom(77)
    return Array.from({ length: count }, () => ({ x: rnd() - 0.5, y: rnd(), z: -6 + rnd() * 8, s: 0.05 + rnd() * 0.1, sp: 0.05 + rnd() * 0.12, ph: rnd() * 6 }))
  }, [count])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < count; i += 1) {
      const m = seed[i]
      const y = ((m.y + t * m.sp * 0.1) % 1) - 0.5
      gp.pos.set([m.x * viewport.width * 1.3 + Math.sin(t * 0.4 + m.ph) * 0.3, y * viewport.height, m.z], i * 3)
      gp.col.set([1.0, 0.82, 0.5], i * 3)
      gp.size[i] = m.s
      gp.alpha[i] = 0.35 + 0.35 * Math.sin(t * 1.3 + m.ph)
    }
    gp.update()
  })
  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} />
}

function Ceremony({ name, headline, accent, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport, size } = useThree()
  const clock = useTimeline(started)
  const n = Math.round(budget({ desktop: 64, mobile: 42, preview: 18 }, preview) * (reducedMotion ? 0.5 : 1))
  const confettiN = budget({ desktop: 160, mobile: 100, preview: 40 }, preview)
  const [burst, setBurst] = useState(false)
  const live = useLatest({ viewport, size })

  const geos = useDisposable(makeCapGeometries, [])
  const mats = useDisposable(
    () => ({
      cap: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }),
      hero: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2, transparent: true }),
      paper: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
      title: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }),
      name: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }),
    }),
    [],
  )
  const paperGeo = useDisposable(() => new THREE.PlaneGeometry(0.1, 0.18), [])
  const confettiColors = useMemo(() => [...CONFETTI, safeColor(accent, '#FF8FA3')], [accent])

  const fontReady = useFontReady(name)
  const texts = useDisposable(
    () =>
      fontReady
        ? [
            textTexture(headline, { font: `600 ${uiFont()}`, size: 72, fill: '#FFF3DC', glow: 'rgba(80,20,40,0.55)', blur: 14 }),
            textTexture(name, { font: `700 ${HAND_FONT}`, size: 180, fill: goldFill, stroke: 'rgba(110,60,10,0.55)', glow: 'rgba(255,190,90,0.85)', blur: 26 }),
          ]
        : null,
    [fontReady, name, headline],
  )

  useMemo(() => {
    // material tạo một lần; texture đổi theo tên / font
    mats.title.map = texts?.[0].texture ?? null
    mats.name.map = texts?.[1].texture ?? null
    mats.title.needsUpdate = true
    mats.name.needsUpdate = true
  }, [mats, texts])

  const capsRef = useRef(null)
  const heroRef = useRef(null)
  const tasselRef = useRef(null)
  const titleRef = useRef(null)
  const nameRef = useRef(null)
  const sim = useMemo(
    () => ({
      p: new Float32Array(n * 3),
      v: new Float32Array(n * 3),
      r: new Float32Array(n * 3),
      w: new Float32Array(n * 3),
      s: new Float32Array(n),
      wait: new Float32Array(n),
      live: new Uint8Array(n),
      next: 0,
      thrown: false,
      idleNext: 1.2,
      ambientNext: 0,
      cue: new Set(),
      obj: new THREE.Object3D(),
    }),
    [n],
  )

  // Bắn một mũ: từ dải người lên tới độ cao apexY (world, z=0)
  function toss(i, { x, apexY, z, delay = 0, spin = 1 }) {
    const vp = live.current.viewport
    const y0 = -vp.height / 2 + 2.1
    const j = i * 3
    sim.p.set([x, y0, z], j)
    sim.v.set([rand(-0.7, 0.7), Math.sqrt(2 * G * Math.max(0.5, apexY - y0)), rand(-0.3, 0.3)], j)
    sim.r.set([rand(0, 6.3), rand(0, 6.3), rand(0, 6.3)], j)
    sim.w.set([rand(4, 9) * (Math.random() < 0.5 ? -1 : 1) * spin, rand(-3, 3) * spin, rand(-6, 6) * spin], j)
    sim.s[i] = rand(0.48, 0.62)
    sim.wait[i] = delay
    sim.live[i] = 1
  }

  const once = (key) => {
    if (sim.cue.has(key)) return false
    sim.cue.add(key)
    return true
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const vp = live.current.viewport
    const { width: pw, height: ph } = live.current.size
    const hz = (CAM_Z - HERO_Z) * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const wz = hz * 2 * (pw / Math.max(ph, 1))
    const spread = Math.min(vp.width, 18) * 0.48

    // --- Kịch bản ---
    if (!started) {
      if (time > sim.idleNext) {
        const side = Math.random() < 0.5 ? -1 : 1
        toss(sim.next, { x: side * rand(0.15, 0.45) * vp.width, apexY: -vp.height * rand(0.1, 0.22), z: rand(-3, -1), spin: 0.6 })
        sim.next = (sim.next + 1) % n
        sim.idleNext = time + rand(2.2, 3.6)
      }
    } else if (!sim.thrown && t >= (reducedMotion ? 0 : T_THROW)) {
      sim.thrown = true
      for (let i = 0; i < n; i += 1) {
        const x = (Math.random() * 2 - 1) * spread
        const apexY = vp.height * rand(-0.06, 0.42)
        const z = rand(-3.2, 0.6)
        if (reducedMotion) {
          // Mũ đã treo sẵn trên trời, chỉ hiện dần + trôi nhẹ
          sim.p.set([x, apexY, z], i * 3)
          sim.v.fill(0, i * 3, i * 3 + 3)
          sim.r.set([rand(-0.5, 0.5), rand(0, 6.3), rand(-0.5, 0.5)], i * 3)
          sim.w.set([0, rand(-0.2, 0.2), 0], i * 3)
          sim.s[i] = rand(0.48, 0.62)
          sim.wait[i] = 0
          sim.live[i] = 2
        } else toss(i, { x, apexY, z, delay: Math.random() * 0.55 })
      }
      if (!reducedMotion) {
        sfx?.play('whoosh', { volume: 0.7 })
        sfx?.play('whoosh', { volume: 0.5, pan: -0.5, delay: 0.18, rate: 1.1 })
        sfx?.play('whoosh', { volume: 0.5, pan: 0.5, delay: 0.32, rate: 0.92 })
      }
    }
    if (started) {
      if (!reducedMotion && t >= 1.1 && once('cheer')) {
        sfx?.play('cheer', { volume: 0.8 })
        setBurst(true)
        sfx?.play('pop', { volume: 0.5, delay: 0.05 })
      }
      if (t >= (reducedMotion ? 0.9 : T_NAME) && once('chime')) sfx?.play('chime', { volume: 0.7 })
      if (t >= (reducedMotion ? 2.2 : T_REVEAL) && once('reveal')) {
        sim.ambientNext = t + 1.5
        onReveal()
      }
      // Sau reveal: thỉnh thoảng vài mũ tung ở hai bên, thấp, sau lưng chữ
      if (!reducedMotion && sim.cue.has('reveal') && t > sim.ambientNext) {
        const side = Math.random() < 0.5 ? -1 : 1
        for (let k = 0; k < 3; k += 1) {
          toss(sim.next, { x: side * rand(0.22, 0.48) * vp.width, apexY: vp.height * rand(-0.05, 0.12), z: rand(-3.5, -1.5), delay: k * 0.12 })
          sim.next = (sim.next + 1) % n
        }
        sim.ambientNext = t + rand(2.6, 4)
      }
    }

    // --- Mũ instanced ---
    const mesh = capsRef.current
    if (mesh) {
      const { p, v, r, w, s, wait } = sim
      const o = sim.obj
      const floor = -vp.height / 2 + 1
      const rm = Math.min(1, t / 0.8)
      for (let i = 0; i < n; i += 1) {
        const j = i * 3
        let scale = 0
        if (sim.live[i] === 2) {
          // reduced-motion: nổi nhẹ tại chỗ
          r[j + 1] += w[j + 1] * dt
          o.position.set(p[j], p[j + 1] + Math.sin(time * 0.6 + i) * 0.08, p[j + 2])
          scale = s[i] * rm
        } else if (sim.live[i] === 1) {
          if (wait[i] > 0) wait[i] -= dt
          else {
            v[j + 1] -= G * dt
            p[j] += v[j] * dt
            p[j + 1] += v[j + 1] * dt
            p[j + 2] += v[j + 2] * dt
            r[j] += w[j] * dt
            r[j + 1] += w[j + 1] * dt
            r[j + 2] += w[j + 2] * dt
            if (p[j + 1] < floor - 1.5 && v[j + 1] < 0) sim.live[i] = 0
            else scale = s[i]
          }
          o.position.set(p[j], p[j + 1], p[j + 2])
        }
        o.rotation.set(r[j], r[j + 1], r[j + 2])
        o.scale.setScalar(scale || 0.0001)
        o.updateMatrix()
        mesh.setMatrixAt(i, o.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }

    // --- Mũ chính ---
    const hero = heroRef.current
    if (hero) {
      const targetY = hz * 0.6
      if (!started || (!reducedMotion && t < T_HERO)) hero.visible = false
      else if (reducedMotion) {
        hero.visible = true
        mats.hero.opacity = progress(t, 0.2, 0.9)
        hero.position.set(0, targetY + Math.sin(time * 1.2) * 0.04, HERO_Z)
        hero.rotation.set(0.55, Math.PI / 4, 0)
        hero.scale.setScalar(1.25)
      } else {
        hero.visible = true
        mats.hero.opacity = 1
        const k = easeOutCubic(progress(t, T_HERO, HERO_FLIGHT))
        const y0 = -vp.height / 2 + 2.1
        const bob = k >= 1 ? Math.sin((t - T_HERO - HERO_FLIGHT) * 1.3) * 0.06 : 0
        hero.position.set(0.6 * (1 - k), y0 + (targetY - y0) * k + bob, HERO_Z * k)
        hero.rotation.set(0.55 + (1 - k) * 3 * Math.PI, Math.PI / 4 - (1 - k) * 4 * Math.PI, Math.sin(time * 0.9) * 0.05 * k)
        hero.scale.setScalar(0.55 + 0.7 * k)
      }
      const tassel = tasselRef.current
      if (tassel) {
        const swing = reducedMotion ? 0 : Math.sin(time * 2.2) * 0.22 + (1 - Math.min(1, (t - T_HERO) / HERO_FLIGHT)) * Math.sin(time * 9) * 0.5
        tassel.rotation.set(swing * 0.6, 0, swing - hero.rotation.z)
      }
    }

    // --- Chữ ---
    if (texts) {
      const [title, nm] = texts
      const fadeT = reducedMotion ? progress(t, 0.5, 0.8) : easeInOutSine(progress(t, T_TITLE, 0.8))
      const fadeN = reducedMotion ? progress(t, 0.8, 0.9) : easeOutCubic(progress(t, T_NAME, 1.1))
      mats.title.opacity = fadeT
      mats.name.opacity = fadeN
      const tm = titleRef.current
      const nmMesh = nameRef.current
      if (tm) {
        tm.visible = fadeT > 0
        const tw = Math.min(wz * 0.78, 5.2)
        tm.scale.set(tw, tw / title.aspect, 1)
        tm.position.set(0, hz * 0.31 + (reducedMotion ? 0 : (1 - fadeT) * -0.12), HERO_Z)
      }
      if (nmMesh) {
        nmMesh.visible = fadeN > 0
        let w = Math.min(wz * 0.9, 7.5)
        if (w / nm.aspect > hz * 0.34) w = hz * 0.34 * nm.aspect
        const grow = reducedMotion ? 1 : 0.92 + 0.08 * fadeN
        nmMesh.scale.set(w * grow, (w / nm.aspect) * grow, 1)
        nmMesh.position.set(0, hz * 0.07, HERO_Z)
      }
    }
  })

  return (
    <>
      <instancedMesh ref={capsRef} args={[geos[2], mats.cap, n]} frustumCulled={false} />
      <group ref={heroRef} visible={false}>
        <mesh geometry={geos[0]} material={mats.hero} />
        <group ref={tasselRef} position={[0.48, 0.03, 0.48]}>
          <mesh geometry={geos[1]} material={mats.hero} />
        </group>
      </group>
      <mesh ref={titleRef} material={mats.title} visible={false} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={nameRef} material={mats.name} visible={false} renderOrder={3}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <Confetti
        geometry={paperGeo}
        material={mats.paper}
        count={confettiN}
        active={burst}
        origin={[0, -viewport.height / 2 + 1.6, 0.5]}
        colors={confettiColors}
        power={1.35}
        spread={2.4}
        floorY={-viewport.height / 2}
      />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const name = String(data.recipientName || '').trim() || 'Tân cử nhân'
  const headline = String(data.occasion?.headline || '').trim() || 'Chúc mừng tốt nghiệp'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: BG }}>
      <StageCanvas preview={preview} background={BG} camera={{ position: [0, 0, CAM_Z], fov: FOV, near: 0.1, far: 80 }}>
        <Backdrop stops={SKY} />
        <hemisphereLight args={['#FFE2B8', '#5A2848', 1.3]} />
        <directionalLight position={[0, -3, -6]} intensity={2.2} color="#FFB062" />
        <directionalLight position={[2, 4, 9]} intensity={1.1} color="#FFE9CF" />
        <Sun />
        <Motes count={preview ? 14 : 36} />
        <Ceremony
          name={name}
          headline={headline}
          accent={data.accent}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
          sfx={preview ? null : sfx}
        />
        <Crowd />
        <SceneBloom preview={preview} intensity={0.7} threshold={0.86} radius={0.55} />
      </StageCanvas>
    </div>
  )
}
