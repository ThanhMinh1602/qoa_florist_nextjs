/**
 * "Sợi chỉ đỏ": bầu trời hoàng hôn mơ màng, hai đốm sáng mang tên người nhận / người gửi.
 * Sợi chỉ đỏ là một dây mô phỏng Verlet (ghim hai đầu vào hai đốm, gió làm gợn), dựng thành ống
 * phát sáng mỗi frame (ghi thẳng vào buffer, không tạo geometry mới). Mở thiệp: hai đốm trôi xa
 * rồi bị kéo lại gần nhau; phần chỉ dư tự thắt thành chiếc nơ giữa hai cái tên, siết lại, toả bụi sáng → onReveal.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  easeInOutCubic,
  easeInOutSine,
  easeOutCubic,
  lerp,
  makeGlowTexture,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import { Backdrop, SceneBloom, safeColor, useGlowPoints, useRevealOnce } from '../fireworks/kit'
import { placeText, useTextSprite } from '../wedding_rings/kit'

const BG = '#1b1540'
const ORB_Y = 1.5
const BOW = new THREE.Vector3(0, 1.55, 0.05) // tâm nơ
const END_X = 0.95 // hai đốm khi đã kéo lại
const ROPE_N = 48 // điểm mô phỏng
const TUBE_N = 160 // vòng ống dọc sợi chỉ
const TUBE_R = 8 // đỉnh mỗi vòng
const LOOK_Y = 0.95

// Mốc (giây sau khi mở). reducedMotion: nhanh gấp TIME_REDUCED.
const T_APART = [0, 1.6]
const T_PULL = [1.6, 2.6]
const T_BOW = [3.2, 2.2]
const T_BURST = 5.5
const T_REVEAL = 6.4
const TIME_REDUCED = 3

/**
 * Đường nơ (toạ độ tương đối tâm nơ): từ đốm trái → đuôi võng → nút → vòng phải → qua nút →
 * vòng trái → nút → đuôi võng → đốm phải. z lệch để các vòng đè nhau đúng thứ tự.
 */
const BOW_PATH = [
  [-END_X, -0.05, 0],
  [-0.55, -0.2, 0.01],
  [-0.3, -0.3, 0.03],
  [-0.17, -0.1, 0.06],
  [0, 0, 0.08],
  [0.18, 0.12, 0.04],
  [0.42, 0.3, 0],
  [0.62, 0.22, -0.02],
  [0.6, 0.02, -0.02],
  [0.35, -0.04, 0],
  [0.1, 0, 0.06],
  [-0.1, 0, 0.06],
  [-0.35, -0.04, 0],
  [-0.6, 0.02, -0.02],
  [-0.62, 0.22, -0.02],
  [-0.42, 0.3, 0],
  [-0.18, 0.12, 0.04],
  [0, 0, 0.09],
  [0.17, -0.1, 0.06],
  [0.3, -0.3, 0.03],
  [0.55, -0.2, 0.01],
  [END_X, -0.05, 0],
]

/** Chỉ số tam giác cho ống TUBE_N × TUBE_R (vòng kín). */
function tubeGeometry() {
  const g = new THREE.BufferGeometry()
  const pos = new Float32Array(TUBE_N * TUBE_R * 3)
  const nor = new Float32Array(TUBE_N * TUBE_R * 3)
  const idx = []
  for (let i = 0; i < TUBE_N - 1; i += 1) {
    for (let j = 0; j < TUBE_R; j += 1) {
      const a = i * TUBE_R + j
      const b = i * TUBE_R + ((j + 1) % TUBE_R)
      const c = (i + 1) * TUBE_R + j
      const d = (i + 1) * TUBE_R + ((j + 1) % TUBE_R)
      idx.push(a, c, b, b, c, d)
    }
  }
  g.setIndex(idx)
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage))
  return g
}

/** Ghi ống bán kính r quanh các điểm mẫu (khung pháp tuyến theo trục z — sợi chỉ gần như nằm trong mặt xy). */
function writeTube(geometry, samples, r) {
  const pos = geometry.attributes.position.array
  const nor = geometry.attributes.normal.array
  const T = new THREE.Vector3()
  const N = new THREE.Vector3()
  const B = new THREE.Vector3()
  const Z = new THREE.Vector3(0, 0, 1)
  for (let i = 0; i < TUBE_N; i += 1) {
    const prev = samples[Math.max(0, i - 1)]
    const next = samples[Math.min(TUBE_N - 1, i + 1)]
    T.subVectors(next, prev).normalize()
    N.crossVectors(T, Z)
    if (N.lengthSq() < 1e-6) N.set(1, 0, 0)
    N.normalize()
    B.crossVectors(T, N)
    const p = samples[i]
    // hai đầu thu nhỏ lại cho chỉ "chui" vào đốm sáng
    const taper = Math.min(1, i / 6, (TUBE_N - 1 - i) / 6) * 0.6 + 0.4
    for (let j = 0; j < TUBE_R; j += 1) {
      const a = (j / TUBE_R) * Math.PI * 2
      const cx = Math.cos(a)
      const sy = Math.sin(a)
      const k = (i * TUBE_R + j) * 3
      const nx = N.x * cx + B.x * sy
      const ny = N.y * cx + B.y * sy
      const nz = N.z * cx + B.z * sy
      pos[k] = p.x + nx * r * taper
      pos[k + 1] = p.y + ny * r * taper
      pos[k + 2] = p.z + nz * r * taper
      nor[k] = nx
      nor[k + 1] = ny
      nor[k + 2] = nz
    }
  }
  geometry.attributes.position.needsUpdate = true
  geometry.attributes.normal.needsUpdate = true
}

/** Khởi tạo dây dài `length` võng nhẹ giữa a và b (sin), để ràng buộc không bị bẻ zíc zắc. */
function initRope(a, b, length) {
  let sag = 0
  for (let it = 0; it < 30; it += 1) {
    let L = 0
    for (let i = 1; i < ROPE_N; i += 1) {
      const u0 = (i - 1) / (ROPE_N - 1)
      const u1 = i / (ROPE_N - 1)
      L += Math.hypot((b.x - a.x) * (u1 - u0), -sag * (Math.sin(Math.PI * u1) - Math.sin(Math.PI * u0)))
    }
    sag += (length - L) * 0.5
  }
  return Array.from({ length: ROPE_N }, (_, i) => {
    const u = i / (ROPE_N - 1)
    return new THREE.Vector3(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - sag * Math.sin(Math.PI * u), 0)
  })
}

/* ------------------------------------------------------------------ */
/* Sợi chỉ + hai đốm sáng                                              */
/* ------------------------------------------------------------------ */

function Fate({ names, accent, clock, reducedMotion, started, onBurst }) {
  const { viewport } = useThree()
  const sfx = useSfx()
  useSfxLoop('wind', started, { volume: 0.25 })
  const done = useRef({})
  const thread = useDisposable(() => tubeGeometry(), [])
  const halo = useDisposable(() => tubeGeometry(), [])
  const glowTex = useDisposable(() => makeGlowTexture(128, { hardness: 0.18 }), [])
  const leftName = useTextSprite([{ text: names[0], size: 120, color: '#FFF1F4' }], { glow: 'rgba(255,150,190,0.7)', blur: 20 })
  const rightName = useTextSprite([{ text: names[1], size: 120, color: '#FFF6E6' }], { glow: 'rgba(255,200,130,0.7)', blur: 20 })
  const refs = { orbL: useRef(), orbR: useRef(), labelL: useRef(), labelR: useRef(), glowL: useRef(), glowR: useRef() }

  const sim = useMemo(() => {
    const bowCurve = new THREE.CatmullRomCurve3(BOW_PATH.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal')
    const bow = bowCurve.getSpacedPoints(ROPE_N - 1).map((p) => p.add(BOW))
    const length = bowCurve.getLength()
    const a = new THREE.Vector3(-1.25, ORB_Y, 0)
    const b = new THREE.Vector3(1.25, ORB_Y, 0)
    // Dây ngắn lúc trôi (võng nhẹ), dài dần khi kéo hai đốm lại — phần dư thắt thành nơ.
    const p = initRope(a, b, 3.3)
    return {
      p,
      prev: p.map((v) => v.clone()),
      bow,
      restA: 3.3 / (ROPE_N - 1),
      restB: length / (ROPE_N - 1),
      rest: 3.3 / (ROPE_N - 1),
      show: p.map((v) => v.clone()),
      curve: new THREE.CatmullRomCurve3(p.map((v) => v.clone()), false, 'centripetal'),
      samples: Array.from({ length: TUBE_N }, () => new THREE.Vector3()),
      a,
      b,
      acc: 0,
    }
  }, [])
  const tmp = useMemo(() => new THREE.Vector3(), [])

  const threadMat = useDisposable(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color(accent).multiplyScalar(1.7), toneMapped: false }),
    [accent],
  )
  const haloMat = useDisposable(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(accent).lerp(new THREE.Color('#ff7a8a'), 0.3),
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [accent],
  )

  useFrame((_, delta) => {
    const speed = reducedMotion ? TIME_REDUCED : 1
    const s = clock.t * speed
    const t = clock.idle
    const apart = started ? easeInOutSine(progress(s, ...T_APART)) : 0
    const pull = easeInOutCubic(progress(s, ...T_PULL))
    const bowK = easeInOutSine(progress(s, ...T_BOW))
    const calm = 1 - pull * 0.85

    // Hai đốm: trôi lơ lửng; mở thiệp → dạt xa, rồi bị kéo về hai bên nơ
    const spread = lerp(lerp(1.25, 1.5, apart), END_X, pull) + Math.sin(t * 0.5) * 0.1 * calm
    sim.a.set(-spread, ORB_Y + Math.sin(t * 0.7) * 0.14 * calm, Math.sin(t * 0.4) * 0.25 * calm)
    sim.b.set(spread, ORB_Y + Math.sin(t * 0.7 + 2.1) * 0.14 * calm, Math.sin(t * 0.4 + 1.3) * 0.25 * calm)

    sim.rest = lerp(sim.restA, sim.restB, pull)
    // Verlet: bước cố định 1/60 s
    sim.acc += Math.min(delta, 1 / 20) * (reducedMotion ? 0.5 : 1)
    const wind = (0.9 + 0.9 * apart) * calm
    while (sim.acc >= 1 / 60) {
      sim.acc -= 1 / 60
      const dt2 = (1 / 60) ** 2
      for (let i = 1; i < ROPE_N - 1; i += 1) {
        const p = sim.p[i]
        const q = sim.prev[i]
        tmp.subVectors(p, q).multiplyScalar(0.982)
        q.copy(p)
        p.add(tmp)
        p.x += Math.sin(t * 1.3 + i * 0.31) * 0.35 * wind * dt2
        p.y += (Math.sin(t * 1.7 + i * 0.37) * 1.1 * wind - 0.25) * dt2
        p.z += Math.cos(t * 1.1 + i * 0.23) * 0.8 * wind * dt2
      }
      for (let it = 0; it < 12; it += 1) {
        sim.p[0].copy(sim.a)
        sim.p[ROPE_N - 1].copy(sim.b)
        for (let i = 0; i < ROPE_N - 1; i += 1) {
          const p = sim.p[i]
          const q = sim.p[i + 1]
          tmp.subVectors(q, p)
          const d = tmp.length() || 1e-6
          const corr = (d - sim.rest) / d / 2
          tmp.multiplyScalar(corr)
          if (i > 0) p.add(tmp)
          if (i + 1 < ROPE_N - 1) q.sub(tmp)
        }
      }
    }
    sim.p[0].copy(sim.a)
    sim.p[ROPE_N - 1].copy(sim.b)

    // Pha trộn dây mô phỏng → hình nơ; nơ "thở" nhẹ rồi siết lại lúc bung sáng
    const tighten = 1 - 0.06 * easeOutCubic(progress(s, T_BURST - 0.4, 0.5))
    for (let i = 0; i < ROPE_N; i += 1) {
      const target = tmp.copy(sim.bow[i]).sub(BOW).multiplyScalar(tighten + Math.sin(t * 1.4) * 0.008).add(BOW)
      sim.show[i].lerpVectors(sim.p[i], target, bowK)
      sim.curve.points[i].copy(sim.show[i])
    }
    for (let i = 0; i < TUBE_N; i += 1) sim.curve.getPoint(i / (TUBE_N - 1), sim.samples[i])
    writeTube(thread, sim.samples, 0.016)
    writeTube(halo, sim.samples, 0.055)
    haloMat.opacity = 0.18 + 0.12 * apart + 0.25 * Math.exp(-(((s - T_BURST) / 0.35) ** 2))

    // Đốm + nhãn tên
    const flare = Math.exp(-(((s - T_BURST) / 0.5) ** 2))
    const pairs = [
      [refs.orbL, refs.glowL, refs.labelL, leftName, sim.a],
      [refs.orbR, refs.glowR, refs.labelR, rightName, sim.b],
    ]
    pairs.forEach(([orb, glow, label, sprite, at], k) => {
      orb.current?.position.copy(at)
      if (glow.current) {
        glow.current.position.copy(at)
        glow.current.scale.setScalar(1.1 + 0.08 * Math.sin(t * 2.2 + k * 1.7) + flare * 0.9)
      }
      const lm = label.current
      if (lm) {
        placeText(lm, sprite, { width: Math.min(viewport.width * 0.4, 1.5), maxHeight: 0.42, opacity: 0.92 })
        lm.position.set(at.x, at.y - 0.5, at.z + 0.05)
      }
    })

    if (!started) return
    const once = (key, at, fn) => {
      if (s >= at && !done.current[key]) {
        done.current[key] = true
        fn()
      }
    }
    once('apart', 0.05, () => sfx.play('whoosh', { volume: 0.3, rate: 0.8 }))
    once('pull', T_PULL[0], () => sfx.play('ribbon', { volume: 0.6 }))
    once('tie', T_BOW[0] + 0.3, () => sfx.play('ribbon', { volume: 0.45, rate: 1.2, delay: 0.1 }))
    once('knot', T_BOW[0] + T_BOW[1] * 0.85, () => sfx.play('chime', { volume: 0.6 }))
    once('burst', T_BURST, () => {
      sfx.play('magic', { volume: 0.8 })
      sfx.play('sparkle', { volume: 0.5, delay: 0.2 })
      onBurst()
    })
  })

  const orbGeo = useDisposable(() => new THREE.SphereGeometry(0.09, 20, 14), [])
  const orbMats = useDisposable(
    () => [
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0f5').multiplyScalar(2.2), toneMapped: false }),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4e0').multiplyScalar(2.2), toneMapped: false }),
    ],
    [],
  )

  return (
    <>
      <mesh args={[halo, haloMat]} frustumCulled={false} />
      <mesh args={[thread, threadMat]} frustumCulled={false} />
      <mesh ref={refs.orbL} args={[orbGeo, orbMats[0]]} />
      <mesh ref={refs.orbR} args={[orbGeo, orbMats[1]]} />
      <sprite ref={refs.glowL}>
        <spriteMaterial map={glowTex} color="#ff8fb8" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <sprite ref={refs.glowR}>
        <spriteMaterial map={glowTex} color="#ffc27a" transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh ref={refs.labelL} material={leftName.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={refs.labelR} material={rightName.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Bụi sáng bung từ nút nơ + bokeh hoàng hôn                           */
/* ------------------------------------------------------------------ */

function Burst({ count, fired }) {
  const gp = useGlowPoints(count, { soft: 1.6 })
  const sim = useMemo(() => ({ v: new Float32Array(count * 3), life: 0, on: false }), [count])
  useEffect(() => {
    if (!fired) return
    const pal = ['#ff4d6d', '#ffd6e0', '#ffe2a8', '#ffffff'].map((c) => new THREE.Color(c))
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2
      const e = Math.acos(Math.random() * 2 - 1)
      const sp = 0.4 + Math.random() * 1.4
      sim.v[i * 3] = Math.sin(e) * Math.cos(a) * sp
      sim.v[i * 3 + 1] = Math.sin(e) * Math.sin(a) * sp + 0.2
      sim.v[i * 3 + 2] = Math.cos(e) * sp * 0.6
      gp.pos[i * 3] = BOW.x
      gp.pos[i * 3 + 1] = BOW.y
      gp.pos[i * 3 + 2] = BOW.z + 0.1
      const c = pal[i % pal.length]
      gp.col[i * 3] = c.r
      gp.col[i * 3 + 1] = c.g
      gp.col[i * 3 + 2] = c.b
      gp.size[i] = 0.025 + Math.random() * 0.05
    }
    sim.life = 1
    sim.on = true
  }, [fired, count, gp, sim])
  useFrame((_, delta) => {
    if (!sim.on) return
    const dt = Math.min(delta, 1 / 20)
    sim.life -= dt / 2.4
    const drag = Math.exp(-1.6 * dt)
    for (let i = 0; i < count; i += 1) {
      sim.v[i * 3] *= drag
      sim.v[i * 3 + 1] = sim.v[i * 3 + 1] * drag - 0.08 * dt
      sim.v[i * 3 + 2] *= drag
      gp.pos[i * 3] += sim.v[i * 3] * dt
      gp.pos[i * 3 + 1] += sim.v[i * 3 + 1] * dt
      gp.pos[i * 3 + 2] += sim.v[i * 3 + 2] * dt
      gp.alpha[i] = Math.max(0, sim.life) ** 1.4 * (0.6 + 0.4 * Math.sin(i * 12.9 + sim.life * 30))
    }
    if (sim.life <= 0) sim.on = false
    gp.update()
  })
  return <points args={[gp.geometry, gp.material]} frustumCulled={false} />
}

function Bokeh({ count, clock }) {
  const gp = useGlowPoints(count, { soft: 2.2 })
  const seeds = useMemo(() => {
    const rand = seededRandom(64)
    const pal = ['#ffb4c6', '#ffd29a', '#c9b6ff', '#ff9eb0', '#fff1d6']
    return Array.from({ length: count }, (_, i) => ({
      x: (rand() - 0.5) * 12,
      y: rand() * 9 - 2.5,
      z: -3 - rand() * 6,
      s: 0.25 + rand() * 0.9,
      ph: rand() * 6.28,
      c: new THREE.Color(pal[i % pal.length]),
    }))
  }, [count])
  useEffect(() => {
    seeds.forEach((p, i) => {
      gp.col[i * 3] = p.c.r
      gp.col[i * 3 + 1] = p.c.g
      gp.col[i * 3 + 2] = p.c.b
      gp.size[i] = p.s
    })
  }, [gp, seeds])
  useFrame(() => {
    const t = clock.idle
    seeds.forEach((p, i) => {
      gp.pos[i * 3] = p.x + Math.sin(t * 0.08 + p.ph) * 0.6
      gp.pos[i * 3 + 1] = p.y + Math.sin(t * 0.11 + p.ph * 2) * 0.3
      gp.pos[i * 3 + 2] = p.z
      gp.alpha[i] = 0.1 + 0.08 * Math.sin(t * 0.5 + p.ph)
    })
    gp.update()
  })
  return <points args={[gp.geometry, gp.material]} frustumCulled={false} />
}

function Stars({ count }) {
  const geometry = useDisposable(() => {
    const rand = seededRandom(7)
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      p[i * 3] = (rand() - 0.5) * 24
      p[i * 3 + 1] = 2 + rand() * 7
      p[i * 3 + 2] = -9 - rand() * 4
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [count])
  return (
    <points args={[geometry]} frustumCulled={false}>
      <pointsMaterial size={0.05} color="#fff4e8" transparent opacity={0.7} depthWrite={false} />
    </points>
  )
}

function CameraRig({ clock, reducedMotion }) {
  const { camera, size } = useThree()
  const portrait = size.width / size.height < 0.8
  useEffect(() => {
    camera.fov = portrait ? 50 : 40
    camera.updateProjectionMatrix()
  }, [camera, portrait])
  useFrame(() => {
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    const k = reducedMotion ? 1 : easeInOutCubic(progress(s, T_PULL[0], T_BOW[0] + T_BOW[1] - T_PULL[0]))
    const sway = reducedMotion ? 0 : Math.sin(clock.idle * 0.17) * 0.3
    // dolly nhẹ vào khi thắt nơ
    camera.position.set(sway, LOOK_Y + 0.3, lerp(7.4, 6.6, k) + (portrait ? 0.2 : 0))
    camera.lookAt(0, LOOK_Y, 0)
  })
  return null
}

function StringWorld({ data, started, preview, reducedMotion, onReveal }) {
  const clock = useTimeline(started)
  const accent = safeColor(data.accent, '#ef233c')
  const reveal = useRevealOnce(onReveal)
  const burstRef = useRef(false)
  const names = useMemo(() => [data.recipientName || 'Em', data.senderName || 'Anh'], [data.recipientName, data.senderName])
  const [fired, setFired] = useState(false) // Burst khởi tạo hạt trong effect khi chuyển true

  useFrame(() => {
    if (!started) return
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    if (s >= T_REVEAL && !burstRef.current) {
      burstRef.current = true
      reveal()
    }
  })

  return (
    <>
      <Backdrop
        stops={[
          [0, '#120f33'],
          [0.42, BG],
          [0.72, '#5b2b5e'],
          [1, '#d9826b'],
        ]}
      />
      <CameraRig clock={clock} reducedMotion={reducedMotion} />
      <Stars count={budget({ desktop: 260, mobile: 160, preview: 80 }, preview)} />
      <Bokeh count={budget({ desktop: 60, mobile: 40, preview: 18 }, preview)} clock={clock} />
      <Fate
        names={names}
        accent={accent}
        clock={clock}
        reducedMotion={reducedMotion}
        started={started}
        onBurst={() => setFired(true)}
      />
      <Burst count={budget({ desktop: 260, mobile: 160, preview: 70 }, preview)} fired={fired} />
      <SceneBloom preview={preview} intensity={1} threshold={0.7} radius={0.6} />
    </>
  )
}

export default function Scene(props) {
  return (
    <StageCanvas preview={props.preview} background={BG} camera={{ position: [0, 1.25, 7.6], fov: 48, near: 0.1, far: 40 }}>
      <StringWorld {...props} />
    </StageCanvas>
  )
}
