/**
 * Vô cực ∞ — dải lụa phát sáng (dải băng CPU dọc đường lemniscate 3D, xoắn mềm, shader lụa: vân trôi
 * theo UV + ánh xà cừ theo góc nhìn) tự vẽ hình ∞ giữa đêm xanh thẫm đầy bụi sao. Mở thiệp: lụa phồng
 * sáng (bloom), hai cái tên (người gửi / người nhận — chữ serif nghiêng, không phải chữ viết tay) trôi
 * theo hai vòng lụa và gặp nhau ở giao điểm (chime + loé sáng), rồi dải lụa thắt lại thành chiếc nơ:
 * hai vòng nâng lên, nút thắt quấn quanh giao điểm, hai đuôi buông xuống (ribbon); hai tên đứng cạnh
 * nhau phía trên nơ → onReveal.
 * Hợp đồng scene: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeInOutSine,
  easeOutCubic,
  lerp,
  makeGlowTexture,
  progress,
  seededRandom,
  smoothstep,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { Backdrop, SceneBloom, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'
import { placeText, useTextSprite } from '../wedding_rings/kit'

const SKY = [
  [0, '#040A26'],
  [0.5, '#0A1A4A'],
  [1, '#10245E'],
]
// Times New Roman có đủ dấu tiếng Việt trên iOS/macOS/Windows; Android rơi về Noto Serif (cũng đủ dấu).
const SERIF = '"Times New Roman", Times, "Noto Serif", serif'
const Y0 = 1.15 // tâm hình ∞ — nằm trong ~55% phía trên

// Mốc (giây sau khi mở thiệp)
const T = { names: 0.4, travel: 0.8, travelDur: 3.2, meet: 4.0, tie: 4.15, tieDur: 1.4, rise: 4.3, reveal: 5.8 }

const SILK_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`

const SILK_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDraw;
uniform float uGlow;
uniform float uRep;
uniform vec3 uDeep;
uniform vec3 uSilk;
uniform vec3 uPearl;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  if (vUv.x > uDraw) discard;
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float across = vUv.y;
  float hem = 1.0 - smoothstep(0.0, 0.12, min(across, 1.0 - across));
  float flow = 0.5 + 0.5 * sin(vUv.x * uRep - uTime * 2.2 + across * 2.0);
  float shimmer = pow(0.5 + 0.5 * sin(vUv.x * uRep * 3.1 - uTime * 4.0 + across * 6.0), 10.0);
  vec3 col = mix(uDeep, uSilk, 0.25 + 0.55 * flow * facing);
  col += uPearl * (pow(facing, 18.0) * 0.9 + shimmer * 0.35 + hem * 0.25);
  col *= 1.0 - 0.35 * (1.0 - facing);
  float head = exp(-pow((uDraw - vUv.x) * 40.0, 2.0)) * step(uDraw, 0.999);
  col += uPearl * head * 1.5;
  gl_FragColor = vec4(col * uGlow, 1.0);
  #include <colorspace_fragment>
}`

/* ------------------------------------------------------------------ */
/* Dải băng                                                           */
/* ------------------------------------------------------------------ */

function makeStrip(segs) {
  const n = (segs + 1) * 2
  const g = new THREE.BufferGeometry()
  const uv = new Float32Array(n * 2)
  const idx = []
  for (let i = 0; i <= segs; i += 1) {
    uv.set([i / segs, 0, i / segs, 1], i * 4)
    if (i < segs) {
      const a = i * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.userData.segs = segs
  g.userData.pts = new Float32Array((segs + 1) * 3)
  return g
}

/**
 * Ghi lại dải băng theo đường cong curve(s ∈ [0,1], out) — bề rộng `width`, xoắn twist(s) quanh tiếp tuyến.
 * Hướng bề rộng gốc = T × Z (nằm trong mặt phẳng nhìn), giữ liên tục (lật dấu / dùng lại khi suy biến).
 */
function writeStrip(g, curve, width, twist, closed) {
  const { segs, pts: P } = g.userData
  const out = [0, 0, 0]
  for (let i = 0; i <= segs; i += 1) {
    curve(i / segs, out)
    P[i * 3] = out[0]
    P[i * 3 + 1] = out[1]
    P[i * 3 + 2] = out[2]
  }
  const pos = g.attributes.position.array
  const nor = g.attributes.normal.array
  let px = 1
  let py = 0
  let pz = 0
  const half = width / 2
  for (let i = 0; i <= segs; i += 1) {
    const a = closed ? (i === 0 ? segs - 1 : i - 1) : Math.max(0, i - 1)
    const b = closed ? (i === segs ? 1 : i + 1) : Math.min(segs, i + 1)
    let tx = P[b * 3] - P[a * 3]
    let ty = P[b * 3 + 1] - P[a * 3 + 1]
    let tz = P[b * 3 + 2] - P[a * 3 + 2]
    const tl = Math.hypot(tx, ty, tz) || 1
    tx /= tl
    ty /= tl
    tz /= tl
    let ux = ty
    let uy = -tx
    let uz = 0
    const ul = Math.hypot(ux, uy)
    if (ul < 1e-4) {
      ux = px
      uy = py
      uz = pz
    } else {
      ux /= ul
      uy /= ul
      if (ux * px + uy * py + uz * pz < 0) {
        ux = -ux
        uy = -uy
      }
    }
    px = ux
    py = uy
    pz = uz
    // n0 = u × t
    const nx = uy * tz - uz * ty
    const ny = uz * tx - ux * tz
    const nz = ux * ty - uy * tx
    const phi = twist(i / segs)
    const c = Math.cos(phi)
    const s = Math.sin(phi)
    const wx = ux * c + nx * s
    const wy = uy * c + ny * s
    const wz = uz * c + nz * s
    // pháp tuyến = w × t
    const mx = wy * tz - wz * ty
    const my = wz * tx - wx * tz
    const mz = wx * ty - wy * tx
    const k = i * 6
    pos[k] = P[i * 3] - wx * half
    pos[k + 1] = P[i * 3 + 1] - wy * half
    pos[k + 2] = P[i * 3 + 2] - wz * half
    pos[k + 3] = P[i * 3] + wx * half
    pos[k + 4] = P[i * 3 + 1] + wy * half
    pos[k + 5] = P[i * 3 + 2] + wz * half
    nor[k] = mx
    nor[k + 1] = my
    nor[k + 2] = mz
    nor[k + 3] = mx
    nor[k + 4] = my
    nor[k + 5] = mz
  }
  g.attributes.position.needsUpdate = true
  g.attributes.normal.needsUpdate = true
}

/**
 * Lemniscate Bernoulli 3D (hai nhánh lệch z ở giao điểm → lụa vắt trên/dưới), t = góc tham số.
 * m: 0 = ∞, 1 = nơ (hai vòng nâng lên, dẹt lại).
 */
function lemniscate(t, a, m, time, out) {
  const sn = Math.sin(t)
  const cs = Math.cos(t)
  const d = 1 + sn * sn
  let x = (a * cs) / d
  let y = (a * sn * cs) / d
  let z = 0.28 * a * sn + 0.05 * a * Math.sin(t * 2 + time * 0.8)
  x *= 1 - 0.14 * m
  y = y * (1 + 0.2 * m) + m * 0.36 * Math.abs(x)
  z *= 1 - 0.65 * m
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}

function makeSilk(rep, colors) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDraw: { value: 0 },
      uGlow: { value: 1 },
      uRep: { value: rep },
      uDeep: { value: new THREE.Color(colors[0]) },
      uSilk: { value: new THREE.Color(colors[1]) },
      uPearl: { value: new THREE.Color(colors[2]) },
    },
    vertexShader: SILK_VERT,
    fragmentShader: SILK_FRAG,
    side: THREE.DoubleSide,
  })
}

/* ------------------------------------------------------------------ */
/* Scene                                                              */
/* ------------------------------------------------------------------ */

function RibbonScene({ recipient, sender, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport, camera } = useThree()
  const clock = useTimeline(started, reducedMotion ? 1.5 : 1)
  const sfxRef = useLatest(sfx)
  const SEGS = budget({ desktop: 520, mobile: 400, preview: 260 }, preview)
  const STARS = budget({ desktop: 700, mobile: 420, preview: 160 }, preview)
  const DUST = budget({ desktop: 220, mobile: 140, preview: 50 }, preview)
  const BURST = preview ? 40 : 90

  const geos = useDisposable(() => {
    const g = { main: makeStrip(SEGS), knot: makeStrip(48), tailL: makeStrip(80), tailR: makeStrip(80) }
    g.dispose = () => ['main', 'knot', 'tailL', 'tailR'].forEach((k) => g[k].dispose())
    return g
  }, [SEGS])
  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64, { hardness: 0.15 })
    const colors = ['#0E2A7A', '#6FA8FF', '#F4ECFF']
    const m = {
      glow,
      main: makeSilk(44, colors),
      knot: makeSilk(6, colors),
      tail: makeSilk(10, colors),
      flash: new THREE.MeshBasicMaterial({ map: glow, color: '#FFF2D8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      nebula: new THREE.MeshBasicMaterial({ map: glow, color: '#2B4BAA', transparent: true, opacity: 0.35, depthWrite: false }),
    }
    m.dispose = () => ['glow', 'main', 'knot', 'tail', 'flash', 'nebula'].forEach((k) => m[k].dispose())
    return m
  }, [])

  const textOpts = { glow: 'rgba(150,190,255,0.85)', blur: 22 }
  const spriteA = useTextSprite([{ text: recipient, size: 150, font: SERIF, weight: 'italic 400', color: '#EEF4FF' }], textOpts)
  const spriteB = useTextSprite([{ text: sender, size: 150, font: SERIF, weight: 'italic 400', color: '#EEF4FF' }], textOpts)
  const spriteAmp = useTextSprite([{ text: '&', size: 150, font: SERIF, weight: 'italic 400', color: '#BFD3FF' }], textOpts)

  const dots = useGlowPoints(STARS + DUST + BURST, { soft: 1.6 })
  const ref = { group: useRef(null), knot: useRef(null), tailL: useRef(null), tailR: useRef(null), a: useRef(null), b: useRef(null), amp: useRef(null), flash: useRef(null) }

  const sim = useMemo(() => {
    const rand = seededRandom(`inf:${STARS}`)
    const stars = Array.from({ length: STARS }, () => ({ x: (rand() - 0.5) * 22, y: (rand() - 0.5) * 16, z: -4 - rand() * 8, s: 0.02 + rand() ** 3 * 0.09, ph: rand() * 6.28 }))
    const dust = Array.from({ length: DUST }, () => ({ t: rand() * Math.PI * 2, off: rand(), dx: (rand() - 0.5) * 0.5, dy: 0.15 + rand() * 0.45, dz: (rand() - 0.5) * 0.4, s: 0.025 + rand() * 0.04 }))
    const burst = Array.from({ length: BURST }, () => {
      const a = rand() * Math.PI * 2
      const r = 0.4 + rand() * 0.6
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.8, z: (rand() - 0.5) * 0.4, s: 0.03 + rand() * 0.05 }
    })
    return { stars, dust, burst, p: [0, 0, 0], q: [0, 0, 0], meet: [0, 0, 0], cues: new Set() }
  }, [STARS, DUST, BURST])

  useEffect(() => {
    // Màu cố định cho sao / bụi / tia loé
    const c = new THREE.Color()
    for (let i = 0; i < STARS + DUST + BURST; i += 1) {
      if (i < STARS) c.set(i % 5 === 0 ? '#FFE9C7' : '#CFE0FF')
      else if (i < STARS + DUST) c.set(i % 3 === 0 ? '#FFE6B8' : '#DCE8FF')
      else c.set(i % 2 ? '#FFF1D2' : '#BFD6FF')
      dots.col.set([c.r, c.g, c.b], i * 3)
    }
  }, [dots, STARS, DUST, BURST])

  useFrame((_, delta) => {
    const t = clock.t
    const time = clock.idle
    const still = reducedMotion ? 0 : 1
    const a = Math.min(viewport.width * 0.42, 1.85)
    const { p, q, meet } = sim
    const cue = (key, ok, fn) => {
      if (ok && !sim.cues.has(key)) {
        sim.cues.add(key)
        fn()
      }
    }

    camera.position.x = Math.sin(time * 0.15) * 0.2 * still
    camera.lookAt(0, 0, 0)

    const m = started ? easeInOutCubic(progress(t, T.tie, T.tieDur)) : 0
    const idleDraw = smoothstep(0.3, 3.2, time)
    const draw = started ? Math.max(idleDraw, progress(t, 0, 1)) : idleDraw
    const swell = started ? Math.sin(Math.PI * progress(t, 0, 2.4)) : 0
    const fl = started ? progress(t, T.meet, 0.9) : 0
    const flashK = fl > 0 && fl < 1 ? (1 - fl) * fl * 4 : 0
    const glowV = 0.95 + 0.45 * swell + 0.5 * flashK

    const g = ref.group.current
    if (g) g.position.y = Y0

    // ∞ → nơ
    const twistT = time * 0.5 * (still * 0.7 + 0.3)
    writeStrip(
      geos.main,
      (s, out) => lemniscate(s * Math.PI * 2, a, m, time * (still * 0.8 + 0.2), out),
      a * 0.11,
      (s) => 0.9 * Math.sin(s * Math.PI * 6 + twistT) * (1 - 0.6 * m),
      true,
    )
    mats.main.uniforms.uDraw.value = draw >= 1 ? 1.01 : draw
    mats.main.uniforms.uGlow.value = glowV
    mats.main.uniforms.uTime.value = time

    // giao điểm (nhánh trên, t = π/2) — nơi gặp nhau & nút thắt
    lemniscate(Math.PI / 2, a, m, time * (still * 0.8 + 0.2), meet)
    const kd = started ? progress(t, T.tie + 0.2, 0.6) : 0
    const td = started ? easeOutCubic(progress(t, T.tie + 0.4, 1.2)) : 0
    if (ref.knot.current) ref.knot.current.visible = kd > 0
    if (ref.tailL.current) ref.tailL.current.visible = td > 0
    if (ref.tailR.current) ref.tailR.current.visible = td > 0
    if (kd > 0) {
      const rk = 0.085 * a
      writeStrip(
        geos.knot,
        (s, out) => {
          const th = s * Math.PI * 2
          out[0] = meet[0]
          out[1] = meet[1] + Math.sin(th) * rk
          out[2] = Math.cos(th) * rk * 1.6 // quấn quanh cả hai nhánh lụa (lệch ±z)
          return out
        },
        a * 0.15,
        () => 0,
        true,
      )
      mats.knot.uniforms.uDraw.value = kd >= 1 ? 1.01 : kd
      mats.knot.uniforms.uGlow.value = glowV
      mats.knot.uniforms.uTime.value = time
    }
    if (td > 0) {
      ;[
        [geos.tailL, -1],
        [geos.tailR, 1],
      ].forEach(([geo, side]) => {
        writeStrip(
          geo,
          (u, out) => {
            out[0] = meet[0] + side * (0.42 * u + 0.06 * Math.sin(u * Math.PI * 2 + time * 0.9 * still)) * a
            out[1] = meet[1] - 0.06 * a - u * 0.9 * a
            out[2] = meet[2] * 0.5 + 0.04 * a * Math.sin(u * 7 + time * still)
            return out
          },
          a * 0.1,
          (u) => side * Math.sin(u * 4 + time * 0.8 * still) * 0.6,
          false,
        )
      })
      mats.tail.uniforms.uDraw.value = td >= 1 ? 1.01 : td
      mats.tail.uniforms.uGlow.value = glowV
      mats.tail.uniforms.uTime.value = time
    }

    // Hai tên: trôi theo hai vòng lụa → gặp ở giao điểm → tách sang hai bên, đứng trên nơ
    const nameH = 0.34 * a
    const k = started ? easeInOutSine(progress(t, T.travel, T.travelDur)) : 0
    const fade = started ? easeOutCubic(progress(t, T.names, 0.7)) : 0
    const r = started ? easeInOutCubic(progress(t, T.rise, 1.1)) : 0
    const tA = lerp(-1.25, Math.PI / 2, k)
    const hF = 0.36 * a
    const ampH = hF * 0.8
    let wA = spriteA.aspect * hF
    let wB = spriteB.aspect * hF
    let wAmp = spriteAmp.aspect * ampH
    const gap = 0.1 * a
    let total = wA + wB + wAmp + gap * 2
    const sc = Math.min(1, (viewport.width * 0.9) / Math.max(total, 1e-3))
    wA *= sc
    wB *= sc
    wAmp *= sc
    total *= sc
    const yF = Y0 + 0.98 * a
    const place = (mesh, sprite, tParam, finalX, finalW, finalH) => {
      if (!mesh) return
      lemniscate(tParam, a, 0, time * (still * 0.8 + 0.2), p)
      const hx = lerp(p[0], finalX, r)
      const hy = lerp(Y0 + p[1] + 0.2 * a, yF, r)
      const hz = lerp(p[2] + 0.35, 0.4, r)
      mesh.position.set(hx, hy, hz)
      placeText(mesh, sprite, {
        width: lerp(Math.min(nameH * sprite.aspect, viewport.width * 0.42), finalW, r),
        maxHeight: lerp(nameH, finalH, r),
        opacity: fade,
      })
    }
    place(ref.b.current, spriteB, Math.PI - tA, -total / 2 + wB / 2, wB, hF * sc)
    place(ref.a.current, spriteA, tA, total / 2 - wA / 2, wA, hF * sc)
    const amp = ref.amp.current
    if (amp) {
      amp.position.set(-total / 2 + wB + gap * sc + wAmp / 2, yF - 0.02 * a, 0.4)
      placeText(amp, spriteAmp, { width: wAmp, maxHeight: ampH * sc, opacity: started ? easeOutCubic(progress(t, T.rise + 0.6, 0.8)) : 0 })
    }

    // Loé sáng ở giao điểm
    const fm = ref.flash.current
    if (fm) {
      fm.visible = fl > 0 && fl < 1
      fm.position.set(meet[0], Y0 + meet[1], meet[2] + 0.1)
      fm.scale.setScalar(a * (0.6 + 2 * easeOutCubic(fl)))
      mats.flash.opacity = (1 - fl) * 0.95
    }

    // Sao lấp lánh, bụi lụa bay lên từ dải băng, tia loé khi gặp nhau
    let i = 0
    sim.stars.forEach((s) => {
      dots.pos.set([s.x, s.y, s.z], i * 3)
      dots.size[i] = s.s
      dots.alpha[i] = 0.35 + 0.4 * Math.sin(time * (0.7 + s.ph * 0.2) + s.ph)
      i += 1
    })
    sim.dust.forEach((d) => {
      const age = (time * 0.18 + d.off) % 1
      lemniscate(d.t, a, m, time * (still * 0.8 + 0.2), q)
      const visible = draw >= 1 || d.t / (Math.PI * 2) < draw
      dots.pos.set([q[0] + d.dx * age, Y0 + q[1] + d.dy * age, q[2] + d.dz * age], i * 3)
      dots.size[i] = d.s
      dots.alpha[i] = visible ? Math.sin(Math.PI * age) * 0.75 : 0
      i += 1
    })
    const bf = started ? progress(t, T.meet, 1.6) : 0
    const be = easeOutCubic(bf) * 1.4 * a
    sim.burst.forEach((b) => {
      dots.pos.set([meet[0] + b.x * be, Y0 + meet[1] + b.y * be, meet[2] + 0.2 + b.z * be], i * 3)
      dots.size[i] = b.s
      dots.alpha[i] = bf > 0 && bf < 1 ? 1 - bf : 0
      i += 1
    })
    dots.update()

    if (started) {
      cue('bloom', true, () => sfxRef.current?.play('bloom', { volume: 0.75 }))
      cue('meet', t >= T.meet, () => {
        sfxRef.current?.play('chime', { volume: 0.95 })
        sfxRef.current?.play('sparkle', { volume: 0.45, delay: 0.1 })
      })
      cue('tie', t >= T.tie + 0.1, () => sfxRef.current?.play('ribbon', { volume: 0.8 }))
      cue('reveal', t >= T.reveal, onReveal)
    }
  })

  return (
    <>
      <mesh position={[0, Y0, -3]} scale={[9, 7, 1]} material={mats.nebula}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <points geometry={dots.geometry} material={dots.material} frustumCulled={false} />
      <group ref={ref.group}>
        <mesh geometry={geos.main} material={mats.main} frustumCulled={false} />
        <mesh ref={ref.knot} geometry={geos.knot} material={mats.knot} frustumCulled={false} visible={false} />
        <mesh ref={ref.tailL} geometry={geos.tailL} material={mats.tail} frustumCulled={false} visible={false} />
        <mesh ref={ref.tailR} geometry={geos.tailR} material={mats.tail} frustumCulled={false} visible={false} />
      </group>
      <mesh ref={ref.flash} material={mats.flash} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={ref.b} material={spriteB.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={ref.a} material={spriteA.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={ref.amp} material={spriteAmp.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <SceneBloom preview={preview} intensity={0.95} threshold={0.75} radius={0.65} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const recipient = String(data.recipientName || '').trim() || 'Em'
  const sender = String(data.senderName || '').trim() || 'Anh'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#0A1A4A' }}>
      <StageCanvas preview={preview} background="#0A1A4A" camera={{ position: [0, 0, 9], fov: 45, near: 0.1, far: 60 }}>
        <Backdrop stops={SKY} />
        <RibbonScene
          recipient={recipient}
          sender={sender}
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
