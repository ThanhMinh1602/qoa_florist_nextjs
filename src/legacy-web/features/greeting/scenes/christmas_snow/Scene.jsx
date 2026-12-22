/**
 * Tuyết & cây thông — đêm tuyết rơi nhiều lớp sâu, cây thông xếp tầng nón (mũ tuyết trên mỗi tầng),
 * đèn nháy quấn xoắn ốc, hộp quà dưới gốc.
 * Sau `started`: đèn bật lần lượt từ gốc lên ngọn, ngôi sao bừng sáng, một phần bông tuyết
 * tụ lại thành tên người nhận phía trên ngọn, headline hiện trên cùng → onReveal.
 */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  lerp,
  makeGlowTexture,
  progress,
  seededRandom,
  useDisposable,
  useTextPoints,
  useTimeline,
} from '../../stage/three-utils'
import { Backdrop, SceneBloom, rand, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'
import { fitPlane, headlineOf, nameOf, useBursts, useCues, useTitle } from '../tet_blossoms/festiveKit'

const CAM_Z = 10
const CAMERA = { position: [0, 0, CAM_Z], fov: 50, near: 0.1, far: 100 }
const BG = [
  [0, '#050D26'],
  [0.55, '#0D1F45'],
  [1, '#1B3460'],
]
const BULBS = ['#FFD27A', '#FF5A5A', '#FFF4D6', '#7FC8FF', '#FFB347']
const SPARK = ['#FFE7A0', '#FFFFFF', '#FFD36B']
// Mốc (giây sau started); reducedMotion nén lại bằng K
const T = { cascade: 0.2, cascadeDur: 1.8, star: 2.2, form: 2.6, title: 4.2, reveal: 5.6 }
const atZ = (v, z) => (v * (CAM_Z - z)) / CAM_Z

const RAY_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const RAY_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float a = pow(1.0 - vUv.y, 1.5) * smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.55) * 1.5, a * uOpacity);
}`

/** Kích thước cây theo màn hình: gốc ở 42% dưới, ngọn sao ~12% trên tâm. */
function treeLayout(vw, vh) {
  const H = Math.min(vh * 0.56, vw * 1.2)
  const base = -vh * 0.42
  const tiers = Array.from({ length: 5 }, (_, i) => ({ yb: 0.1 * H + i * 0.155 * H, h: 0.3 * H * (1 - i * 0.08), r: 0.34 * H * (1 - i * 0.17) }))
  return { H, base, tiers, starY: base + 0.96 * H }
}

/** Bán kính bề mặt cây ở độ cao y (tính từ gốc). */
function radiusAt(tiers, y) {
  let r = 0
  tiers.forEach((t) => {
    if (y >= t.yb && y <= t.yb + t.h) r = Math.max(r, t.r * (1 - (y - t.yb) / t.h))
  })
  return r
}

function starShape(R) {
  const s = new THREE.Shape()
  for (let k = 0; k < 10; k += 1) {
    const a = Math.PI / 2 + (k * Math.PI) / 5
    const r = k % 2 ? R * 0.42 : R
    if (k === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  s.closePath()
  return s
}

const GIFTS = [
  // x (×H), w, h, d, z (×H), màu hộp, màu ruy băng
  [-0.27, 0.17, 0.13, 0.15, 0.1, '#C62F3B', '#F2D49B'],
  [0.25, 0.2, 0.11, 0.16, 0.08, '#2F6DB5', '#F5F1E6'],
  [0.04, 0.12, 0.16, 0.12, 0.28, '#E2B04A', '#B3262E'],
  [0.42, 0.11, 0.09, 0.11, 0.24, '#E9EEF5', '#C62F3B'],
]

function Tree({ layout, clock, started, preview, reducedMotion, sfx, cue, bursts }) {
  const { H, base, tiers, starY } = layout
  const nLights = budget({ desktop: 110, mobile: 72, preview: 40 }, preview)
  const lights = useRef(null)
  const star = useRef(null)
  const rays = useRef(null)
  const flare = useRef(null)
  const warm = useRef(null)

  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64)
    const m = {
      glow,
      leaf: new THREE.MeshStandardMaterial({ color: '#1E5C3C', flatShading: true, roughness: 0.85 }),
      snow: new THREE.MeshStandardMaterial({ color: '#EEF4FF', flatShading: true, roughness: 1 }),
      trunk: new THREE.MeshStandardMaterial({ color: '#4A3020', roughness: 1 }),
      bulb: new THREE.MeshBasicMaterial({ toneMapped: false }),
      star: new THREE.MeshStandardMaterial({ color: '#FFD36A', emissive: '#FFB52E', emissiveIntensity: 0.3, metalness: 0.3, roughness: 0.35, toneMapped: false }),
      flare: new THREE.MeshBasicMaterial({ color: '#FFE2A0', map: glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      ray: new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 0 } }, vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    }
    GIFTS.forEach(([, , , , , box, ribbon]) => {
      m[box] = m[box] || new THREE.MeshStandardMaterial({ color: box, roughness: 0.55 })
      m[ribbon] = m[ribbon] || new THREE.MeshStandardMaterial({ color: ribbon, roughness: 0.35, metalness: 0.15 })
    })
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture) && v.dispose())
    return m
  }, [])

  const geos = useDisposable(() => {
    const starGeo = new THREE.ExtrudeGeometry(starShape(0.075 * H), { depth: 0.025 * H, bevelEnabled: true, bevelThickness: 0.008 * H, bevelSize: 0.006 * H, bevelSegments: 2 })
    starGeo.center()
    const ray = new THREE.PlaneGeometry(0.05 * H, 0.45 * H)
    ray.translate(0, 0.225 * H, 0)
    const g = { starGeo, ray }
    g.dispose = () => [starGeo, ray].forEach((x) => x.dispose())
    return g
  }, [H])

  // Đèn quấn xoắn ốc từ gốc lên ngọn; u = 0 gốc … 1 ngọn → thứ tự bật
  const bulbs = useMemo(() => {
    const rnd = seededRandom(31)
    return Array.from({ length: nLights }, (_, i) => {
      const u = i / nLights
      const y = 0.12 * H + u * 0.8 * H
      const r = radiusAt(tiers, y) * 0.97 + 0.01 * H
      const a = u * Math.PI * 2 * 5.5 + (rnd() - 0.5) * 0.3
      return { u, p: [Math.sin(a) * r, y, Math.cos(a) * r], c: new THREE.Color(BULBS[Math.floor(rnd() * BULBS.length)]), ph: rnd() * 6.28 }
    })
  }, [nLights, H, tiers])

  const o = useMemo(() => ({ obj: new THREE.Object3D(), col: new THREE.Color() }), [])
  const placed = useRef(null)

  useFrame(() => {
    const time = clock.idle
    const s = clock.t
    const m = lights.current
    if (placed.current !== bulbs) {
      bulbs.forEach((b, i) => {
        o.obj.position.set(...b.p)
        o.obj.updateMatrix()
        m.setMatrixAt(i, o.obj.matrix)
      })
      m.instanceMatrix.needsUpdate = true
      placed.current = bulbs
    }
    let lit = 0
    bulbs.forEach((b, i) => {
      const on = T.cascade + b.u * T.cascadeDur
      let k
      if (started && s >= on) {
        lit += 1
        const flick = reducedMotion ? 1 : 0.8 + 0.2 * Math.sin(time * (3 + (i % 3)) + b.ph)
        k = (2 + 1.6 * Math.exp(-(s - on) * 6)) * flick
      } else k = 0.2 + 0.08 * Math.sin(time * 2 + b.ph)
      m.setColorAt(i, o.col.copy(b.c).multiplyScalar(k))
    })
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    warm.current.intensity = 6 * (lit / bulbs.length)

    // Sao bừng sáng → tia → còn lại ánh vàng ấm
    const burst = progress(s, T.star, 0.5)
    const after = progress(s, T.star + 0.5, 1.2)
    mats.star.emissiveIntensity = started ? lerp(0.3, 4, burst) - 2.2 * easeOutCubic(after) : 0.3 + 0.1 * Math.sin(time * 2)
    star.current.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.8) * 0.5
    star.current.scale.setScalar(started && burst > 0 ? 1 + 0.35 * Math.sin(Math.PI * burst) : 1)
    mats.flare.opacity = started ? burst * (1 - 0.55 * after) : 0
    flare.current.scale.setScalar(0.001 + H * (0.25 + 0.55 * easeOutBack(burst) - 0.25 * after))
    mats.ray.uniforms.uOpacity.value = started ? burst * (1 - 0.6 * after) : 0
    rays.current.scale.setScalar(0.001 + easeOutCubic(burst) * (1 - 0.3 * after))
    if (!reducedMotion) rays.current.rotation.z = time * 0.15

    cue('bell1', s, T.cascade, () => sfx.play('bell', { volume: 0.4, rate: 1 }))
    cue('bell2', s, T.cascade + T.cascadeDur * 0.5, () => sfx.play('bell', { volume: 0.4, rate: 1.12 }))
    cue('bell3', s, T.cascade + T.cascadeDur, () => sfx.play('bell', { volume: 0.4, rate: 1.26 }))
    cue('star', s, T.star, () => {
      bursts.burst(0, starY, 0.4, preview ? 30 : 60, SPARK, { speed: 2.8, size: 0.1 })
      sfx.play('sparkle', { volume: 0.6 })
    })
  })

  const nRays = reducedMotion ? 6 : 12
  return (
    <group position={[0, base, 0]}>
      <pointLight ref={warm} position={[0, 0.45 * H, 1.2]} color="#FFB868" intensity={0} />
      <mesh material={mats.trunk} position={[0, 0.06 * H, 0]}>
        <cylinderGeometry args={[0.045 * H, 0.055 * H, 0.12 * H, 8]} />
      </mesh>
      {tiers.map((t, i) => (
        <group key={i}>
          <mesh material={mats.leaf} position={[0, t.yb + t.h / 2, 0]} rotation-y={i * 0.4}>
            <coneGeometry args={[t.r, t.h, 14]} />
          </mesh>
          {/* mũ tuyết: nón cùng đỉnh, hơi rộng hơn → phủ trắng phần trên mỗi tầng */}
          <mesh material={mats.snow} position={[0, t.yb + t.h - t.h * 0.21, 0]} rotation-y={i * 0.4}>
            <coneGeometry args={[t.r * 0.42 * 1.05, t.h * 0.42, 14]} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={lights} args={[undefined, mats.bulb, nLights]} frustumCulled={false}>
        <sphereGeometry args={[0.012 * H, 8, 6]} />
      </instancedMesh>
      {GIFTS.map(([x, w, h, d, z, box, ribbon], i) => (
        <group key={i} position={[x * H, (h * H) / 2, z * H]} rotation-y={(i - 1.5) * 0.35}>
          <mesh material={mats[box]}>
            <boxGeometry args={[w * H, h * H, d * H]} />
          </mesh>
          <mesh material={mats[ribbon]}>
            <boxGeometry args={[w * H * 0.18, h * H * 1.02, d * H * 1.02]} />
          </mesh>
          <mesh material={mats[ribbon]}>
            <boxGeometry args={[w * H * 1.02, h * H * 1.02, d * H * 0.18]} />
          </mesh>
          <mesh material={mats[ribbon]} position={[0, (h * H) / 2 + 0.012 * H, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.022 * H, 0.008 * H, 6, 16]} />
          </mesh>
        </group>
      ))}
      <group position={[0, starY - base, 0.1]}>
        <mesh ref={flare} material={mats.flare} position-z={-0.05}>
          <planeGeometry args={[1, 1]} />
        </mesh>
        <group ref={rays} scale={0.001}>
          {Array.from({ length: nRays }, (_, i) => (
            <mesh key={i} geometry={geos.ray} material={mats.ray} rotation-z={(i / nRays) * Math.PI * 2} />
          ))}
        </group>
        <mesh ref={star} geometry={geos.starGeo} material={mats.star} />
      </group>
    </group>
  )
}

function Ground({ layout, vw }) {
  const { H, base } = layout
  return (
    <>
      <mesh position={[0, base + 0.05 * H, -2]} scale={[atZ(vw, -2) * 0.75, 0.22 * H, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshBasicMaterial color="#8EA6CF" />
      </mesh>
      <mesh position={[0, base - 0.16 * H, 0.6]} scale={[vw * 0.85, 0.22 * H, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshBasicMaterial color="#DDE7F6" />
      </mesh>
    </>
  )
}

/** Tuyết rơi nhiều lớp: hạt xa nhỏ/chậm/mờ, hạt gần to/nhanh. */
function Snowfall({ count, clock, reducedMotion }) {
  const { viewport } = useThree()
  const vp = useLatest(viewport)
  const gp = useGlowPoints(count, { soft: 1.4 })
  const sim = useMemo(() => Array.from({ length: count }, () => ({ x: rand(-0.5, 0.5), y: rand(-0.5, 0.5), z: rand(-6, 3), ph: rand(0, 6.28) })), [count])
  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20) * (reducedMotion ? 0.5 : 1)
    const { width: vw, height: vh } = vp.current
    const time = clock.idle
    sim.forEach((p, i) => {
      const near = (p.z + 6) / 9
      const h = atZ(vh, p.z)
      p.y -= ((0.25 + near * 0.45) * dt) / h
      p.x += (Math.sin(time * 0.7 + p.ph) * 0.12 * dt + 0.03 * dt) / atZ(vw, p.z)
      if (p.y < -0.55) {
        p.y = 0.55
        p.x = rand(-0.5, 0.5)
      }
      if (p.x > 0.55) p.x = -0.55
      gp.pos.set([p.x * atZ(vw, p.z), p.y * h, p.z], i * 3)
      gp.col.set([0.92, 0.96, 1.05], i * 3)
      gp.size[i] = 0.05 + near * 0.08
      gp.alpha[i] = 0.35 + near * 0.5
    })
    gp.update()
  })
  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} />
}

/** Bông tuyết rơi như thường, tới lúc thì bay về chỗ trên nét chữ (trái → phải). */
function SnowName({ text, count, clock, started, reducedMotion, sfx, cue }) {
  const { viewport } = useThree()
  const vw = viewport.width
  const vh = viewport.height
  const pts = useTextPoints(text, { count, width: Math.min(vw * 0.84, 7), maxHeight: vh * 0.13, depth: 0.15 })
  const gp = useGlowPoints(count, { soft: 1.5 })
  const sim = useMemo(
    () => ({
      items: Array.from({ length: count }, () => ({ x: rand(-0.5, 0.5), y: rand(-0.5, 0.5), sx: 0, sy: 0, sz: 0, z: rand(-1, 2), ph: rand(0, 6.28), d: 0, flying: false })),
      formStart: -1,
    }),
    [count],
  )
  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20) * (reducedMotion ? 0.5 : 1)
    const time = clock.idle
    const s = clock.t
    const cy = vh * 0.28
    if (started && pts && sim.formStart < 0 && s >= T.form) {
      sim.formStart = s
      const w = pts.width || 1
      sim.items.forEach((it, i) => {
        it.d = ((pts.points[i * 3] / w + 0.5) * 0.7 + Math.random() * 0.25) * (reducedMotion ? 0.4 : 1)
      })
      sfx.play('magic', { volume: 0.45 })
    }
    sim.items.forEach((it, i) => {
      const j = i * 3
      if (sim.formStart >= 0 && s >= sim.formStart + it.d && !it.flying) {
        it.flying = true
        it.sx = it.x * atZ(vw, it.z)
        it.sy = it.y * atZ(vh, it.z)
        it.sz = it.z
      }
      if (!it.flying) {
        const near = (it.z + 6) / 9
        it.y -= ((0.25 + near * 0.4) * dt) / atZ(vh, it.z)
        it.x += (Math.sin(time * 0.7 + it.ph) * 0.12 * dt) / atZ(vw, it.z)
        if (it.y < -0.55) {
          it.y = 0.55
          it.x = rand(-0.5, 0.5)
        }
        gp.pos.set([it.x * atZ(vw, it.z), it.y * atZ(vh, it.z), it.z], j)
        gp.size[i] = 0.07
        gp.alpha[i] = 0.6
      } else {
        const p = easeInOutCubic(progress(s, sim.formStart + it.d, 1.6))
        const tx = pts.points[j]
        const ty = pts.points[j + 1] + cy
        const tz = pts.points[j + 2] + 0.8
        const arc = Math.sin(p * Math.PI) * 0.4
        const shimmer = p >= 1 && !reducedMotion ? Math.sin(time * 2 + it.ph) * 0.008 : 0
        gp.pos.set([lerp(it.sx, tx, p) + arc * Math.cos(it.ph), lerp(it.sy, ty, p) + arc * Math.sin(it.ph) + shimmer, lerp(it.sz, tz, p)], j)
        gp.size[i] = lerp(0.07, 0.06, p)
        gp.alpha[i] = 0.6 + 0.4 * p * (0.75 + 0.25 * Math.sin(time * 3 + it.ph))
      }
      gp.col.set([1.2, 1.28, 1.45], j)
    })
    gp.update()
    cue('formed', s, sim.formStart >= 0 ? sim.formStart + 1.2 : Infinity, () => sfx.play('chime', { volume: 0.5 }))
  })
  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} renderOrder={5} />
}

function ChristmasScene({ name, headline, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const vw = viewport.width
  const vh = viewport.height
  const K = reducedMotion ? 0.6 : 1
  const base = useTimeline(started)
  // reducedMotion: nén timeline reveal, giữ nhịp idle
  const clock = useMemo(() => ({ get t() { return base.t / K }, get idle() { return base.idle } }), [base, K])
  const cue = useCues()
  const layout = useMemo(() => treeLayout(vw, vh), [vw, vh])
  const bursts = useBursts(budget({ desktop: 120, mobile: 80, preview: 40 }, preview))
  // Có tên: tuyết tụ thành tên, headline là texture. Không tên: tuyết tụ thành headline.
  const title = useTitle({ headline: name ? headline : '', name: '', headlineColor: '#F4F8FF', glow: 'rgba(150,190,255,0.85)', blur: 22, shine: '#FFFFFF' })
  const titleRef = useRef(null)

  useFrame((_, delta) => {
    const s = clock.t
    bursts.step(Math.min(delta, 1 / 20), 0.9)
    const tm = titleRef.current
    tm.visible = Boolean(name && title.tex) && started
    if (title.tex) fitPlane(tm, title.tex.aspect, Math.min(vw * 0.72, 5), vh * 0.06)
    tm.position.set(0, vh * 0.395, 0.9)
    title.material.uniforms.uProgress.value = progress(s, T.title, 1.2)
    title.material.uniforms.uOpacity.value = progress(s, T.title - 0.1, 0.5)
    cue('reveal', s, T.reveal, onReveal)
  })

  return (
    <>
      <hemisphereLight args={['#9DB8FF', '#0B1A2E', 0.9]} />
      <directionalLight position={[-4, 6, 5]} intensity={1.2} color="#CFE0FF" />
      <Snowfall count={Math.round(budget({ desktop: 700, mobile: 450, preview: 200 }, preview) * (reducedMotion ? 0.5 : 1))} clock={clock} reducedMotion={reducedMotion} />
      <Ground layout={layout} vw={vw} />
      <Tree layout={layout} clock={clock} started={started} preview={preview} reducedMotion={reducedMotion} sfx={sfx} cue={cue} bursts={bursts} />
      <SnowName text={name || headline} count={budget({ desktop: 1200, mobile: 800, preview: 400 }, preview)} clock={clock} started={started} reducedMotion={reducedMotion} sfx={sfx} cue={cue} />
      <points geometry={bursts.gp.geometry} material={bursts.gp.material} frustumCulled={false} renderOrder={6} />
      <mesh ref={titleRef} material={title.material} visible={false} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <SceneBloom preview={preview} intensity={0.85} threshold={0.8} radius={0.6} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  useSfxLoop('snow_chime', started && !preview, { volume: 0.16 })
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#0D1F45' }}>
      <StageCanvas preview={preview} background="#0D1F45" camera={CAMERA}>
        <Backdrop stops={BG} />
        <ChristmasScene
          name={nameOf(data)}
          headline={headlineOf(data, 'Giáng sinh an lành')}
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
