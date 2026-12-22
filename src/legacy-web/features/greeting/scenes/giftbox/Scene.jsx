/**
 * Hộp quà bất ngờ — hộp quà nơ satin trên bục kem, idle lắc nhẹ như có gì bên trong.
 * Sau `started`: nơ tháo, nắp bật lên (lò xo tắt dần), tia sáng + confetti + cánh hoa bung ra,
 * trái tim nhỏ bay lên kèm tên người nhận → onReveal. Camera ngước lên để nửa dưới trống cho thiệp.
 */
import { useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  easeOutBack,
  easeOutCubic,
  makeGlowTexture,
  makePetalGeometry,
  progress,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { Backdrop, Confetti, SceneBloom, makeTextTexture, safeColor, useFontReady, useGlowPoints, useRevealOnce } from '../fireworks/kit'
import { useSfx } from '../../stage/sfx'

const BG = [
  [0, '#2A1028'],
  [0.55, '#4E2140'],
  [1, '#7A3A50'],
]
const BOX = '#B23A5B'
const RIBBON = '#F2D49B'
const CONFETTI = ['#F2D49B', '#FF8FA8', '#FFFFFF', '#F7B267', '#C9A7FF', '#9ED9C3']
const PETALS = ['#FFC2CF', '#FF8FA8', '#FFE4E8', '#F6A6B8']

const T_POP = 1.1
const T_REVEAL = 3.4

const RAY_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const RAY_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float a = pow(1.0 - vUv.y, 1.6) * smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
  gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * 1.4, a * uOpacity);
}`

/** Lò xo tắt dần 1 chiều: { x, v } tiến về target. */
function spring(s, target, k, c, dt) {
  s.v += (k * (target - s.x) - c * s.v) * dt
  s.x += s.v * dt
}

function heartShape() {
  const s = new THREE.Shape()
  s.moveTo(0, -0.5)
  s.bezierCurveTo(-0.1, -0.38, -0.55, -0.12, -0.55, 0.15)
  s.bezierCurveTo(-0.55, 0.42, -0.25, 0.52, 0, 0.3)
  s.bezierCurveTo(0.25, 0.52, 0.55, 0.42, 0.55, 0.15)
  s.bezierCurveTo(0.55, -0.12, 0.1, -0.38, 0, -0.5)
  return s
}

function GiftScene({ name, accent, started, preview, reducedMotion, onReveal }) {
  const { viewport } = useThree()
  const clock = useTimeline(started)
  const sfx = useSfx()
  const fontReady = useFontReady(name)
  const nameTex = useDisposable(
    () => (fontReady ? makeTextTexture([{ text: name, size: 150, color: '#FFF1DE' }], { glow: 'rgba(255,120,160,0.85)', blur: 22 }) : null),
    [fontReady, name],
  )

  const geos = useDisposable(() => {
    const heart = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 4, curveSegments: 20 })
    heart.center()
    const ray = new THREE.PlaneGeometry(0.55, 4.2)
    ray.translate(0, 2.1, 0)
    const g = {
      heart,
      ray,
      loop: new THREE.TorusGeometry(0.26, 0.06, 10, 28),
      paper: new THREE.PlaneGeometry(0.07, 0.12),
      petal: makePetalGeometry({ width: 0.15, length: 0.19, cup: 0.45, curl: 0.25, segmentsX: 4, segmentsY: 5 }),
    }
    g.dispose = () => Object.values(g).forEach((v) => v?.isBufferGeometry && v.dispose())
    return g
  }, [])
  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64)
    const m = {
      glow,
      box: new THREE.MeshStandardMaterial({ color: safeColor(accent, BOX), roughness: 0.5 }),
      ribbon: new THREE.MeshStandardMaterial({ color: RIBBON, roughness: 0.32, metalness: 0.15 }),
      pedestal: new THREE.MeshStandardMaterial({ color: '#F3E6DA', roughness: 0.85 }),
      rim: new THREE.MeshStandardMaterial({ color: '#E7C48A', roughness: 0.35, metalness: 0.6 }),
      heart: new THREE.MeshStandardMaterial({ color: '#FF8FA8', emissive: '#FF4F7A', emissiveIntensity: 0.7, roughness: 0.3 }),
      shadow: new THREE.MeshBasicMaterial({ color: '#2A0C1C', map: glow, transparent: true, opacity: 0.55, depthWrite: false }),
      inner: new THREE.MeshBasicMaterial({ color: '#FFD9A0', map: glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      ray: new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 0 } }, vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      name: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
      paper: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
      petal: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture) && v.dispose())
    return m
  }, [accent])

  const sparkleN = budget({ desktop: 140, mobile: 90, preview: 40 }, preview)
  const sparkles = useGlowPoints(sparkleN)
  const sparkleSeed = useMemo(() => {
    const seed = []
    for (let i = 0; i < sparkleN; i += 1) seed.push({ a: Math.random() * Math.PI * 2, r: 1.3 + Math.random() * 1.6, y: Math.random() * 3 - 1, s: 0.2 + Math.random() * 0.5, p: Math.random() * 10 })
    const gold = new THREE.Color('#FFD9A0')
    for (let i = 0; i < sparkleN; i += 1) {
      sparkles.col.set([gold.r * 1.5, gold.g * 1.5, gold.b * 1.5], i * 3)
    }
    return seed
  }, [sparkleN, sparkles])

  const r = {
    box: useRef(null),
    body: useRef(null),
    lid: useRef(null),
    bandA: useRef(null),
    bandB: useRef(null),
    bow: useRef(null),
    loopL: useRef(null),
    loopR: useRef(null),
    tails: useRef(null),
    rays: useRef(null),
    heart: useRef(null),
    name: useRef(null),
    light: useRef(null),
  }
  const sim = useMemo(
    () => ({
      lidY: { x: 0, v: 0 },
      lidX: { x: 0, v: 0 },
      lidRx: { x: 0, v: 0 },
      lidRz: { x: 0, v: 0 },
      squash: { x: 1, v: 0 },
      popped: false,
      revealed: false,
      untied: false, // sfx
      look: new THREE.Vector3(0, -0.3, 0),
    }),
    [],
  )
  const [burst, setBurst] = useState(false)

  const confettiN = Math.round(budget({ desktop: 180, mobile: 110, preview: 50 }, preview) * (reducedMotion ? 0.5 : 1))
  const petalN = Math.round(budget({ desktop: 70, mobile: 45, preview: 20 }, preview) * (reducedMotion ? 0.5 : 1))

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const tex = nameTex?.texture ?? null
    if (mats.name.map !== tex) {
      mats.name.map = tex
      mats.name.needsUpdate = true
    }
    const k = reducedMotion ? 40 : 70
    const c = reducedMotion ? 12.6 : 8

    // Idle: lắc nhẹ + thỉnh thoảng "nhảy" như có gì bên trong
    const box = r.box.current
    if (!started || t < T_POP) {
      const hop = reducedMotion ? 0 : Math.max(0, Math.sin(((time % 3.4) / 3.4) * Math.PI * 6)) * (time % 3.4 < 0.55 ? 1 : 0)
      box.rotation.z = (reducedMotion ? 0.01 : 0.035) * Math.sin(time * 1.6) + hop * 0.04 * Math.sin(time * 30)
      box.position.y = -1.2 + hop * 0.06
      box.rotation.y = -0.5 + Math.sin(time * 0.4) * 0.08
    } else {
      box.rotation.z *= 0.9
      box.position.y += (-1.2 - box.position.y) * 0.2
    }

    if (started) {
      // sfx: tháo nơ
      if (!sim.untied) {
        sim.untied = true
        sfx.play('ribbon', { volume: 0.8 })
      }
      // 1) Tháo nơ
      const untie = easeOutCubic(progress(t, 0, 0.8))
      r.loopL.current.position.x = -0.26 - untie * 0.5
      r.loopR.current.position.x = 0.26 + untie * 0.5
      r.loopL.current.rotation.z = 0.5 + untie * 2
      r.loopR.current.rotation.z = -0.5 - untie * 2
      r.bow.current.scale.setScalar(Math.max(0.001, 1 - untie))
      r.bow.current.position.y = 0.2 + untie * 0.5
      const tails = progress(t, 0.1, 0.6)
      r.tails.current.scale.setScalar(Math.max(0.001, 1 - tails))
      const band = Math.max(0.001, 1 - easeOutCubic(progress(t, 0.35, 0.7)))
      ;[r.bandA, r.bandB].forEach((b) => {
        b.current.scale.y = band
        b.current.position.y = 0.625 * band
      })

      // 2) Nhún lấy đà rồi bật nắp
      if (t > 0.8 && t < T_POP) sim.squash.x += (0.9 - sim.squash.x) * 0.25
      if (t >= T_POP && !sim.popped) {
        sim.popped = true
        sim.lidY.v = reducedMotion ? 3 : 9
        sim.lidRx.v = -4
        sim.squash.v = reducedMotion ? 1 : 5
        setBurst(true)
        // sfx: bật nắp → lấp lánh → fanfare
        sfx.play('lid_pop')
        sfx.play('sparkle', { volume: 0.7, delay: 0.15 })
        sfx.play('cheer', { volume: 0.55, delay: 0.4 })
      }
      if (sim.popped) {
        spring(sim.lidY, 1.7, k, c, dt)
        spring(sim.lidX, 0.95, k * 0.6, c, dt)
        spring(sim.lidRx, -0.55, k, c, dt)
        spring(sim.lidRz, -0.4, k * 0.6, c, dt)
        spring(sim.squash, 1, 160, 9, dt)
      }
      const sq = sim.squash.x
      r.body.current.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq))
      const lid = r.lid.current
      lid.position.set(sim.lidX.x, 1.36 * sq + sim.lidY.x, -sim.lidX.x * 0.3)
      lid.rotation.set(sim.lidRx.x, 0, sim.lidRz.x)

      // 3) Ánh sáng, tia sáng từ trong hộp
      const glow = easeOutCubic(progress(t, T_POP, 0.6))
      mats.inner.opacity = glow * (0.9 + 0.1 * Math.sin(time * 5))
      r.light.current.intensity = glow * 22
      mats.ray.uniforms.uOpacity.value = glow * (reducedMotion ? 0.35 : 0.55)
      r.rays.current.scale.set(1, glow, 1)
      if (!reducedMotion) r.rays.current.rotation.y += dt * 0.25

      // 4) Trái tim + tên bay lên
      const rise = easeOutCubic(progress(t, T_POP + 0.3, 2.2))
      const heart = r.heart.current
      heart.visible = rise > 0
      heart.position.set(0, 0.1 + rise * 3.5 + Math.sin(time * 1.6) * 0.05 * rise, 0.2)
      heart.scale.setScalar(Math.max(0.001, easeOutBack(progress(t, T_POP + 0.3, 0.9))) * 0.75)
      heart.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.9) * 0.5
      const nm = r.name.current
      const fade = progress(t, T_POP + 1.5, 0.9)
      mats.name.opacity = fade
      nm.visible = fade > 0 && Boolean(nameTex)
      if (nameTex) {
        const w = Math.min(viewport.width * 0.86, 5.2)
        nm.scale.set(w, w / nameTex.aspect, 1)
      }
      nm.position.set(0, 2.45 + (1 - easeOutCubic(fade)) * -0.25, 0.3)

      // 5) Camera ngước lên: hộp xuống thấp, chừa nửa dưới cho thiệp
      const tilt = easeOutCubic(progress(t, T_POP, 2.3))
      sim.look.set(0, -0.3 + tilt * 1.9, 0)
      camera.position.y = 1 + tilt * 0.9
      if (t >= T_REVEAL && !sim.revealed) {
        sim.revealed = true
        onReveal()
      }
    }
    camera.lookAt(sim.look)

    // Bụi lấp lánh quanh hộp; sau khi mở thì bay lên nhanh hơn
    const lift = sim.popped ? 0.9 : 0.2
    for (let i = 0; i < sparkleN; i += 1) {
      const s = sparkleSeed[i]
      s.y += dt * s.s * lift
      if (s.y > 4.5) s.y = -1
      const a = s.a + time * 0.15 * s.s
      sparkles.pos[i * 3] = Math.cos(a) * s.r
      sparkles.pos[i * 3 + 1] = s.y
      sparkles.pos[i * 3 + 2] = Math.sin(a) * s.r
      sparkles.size[i] = 0.06 + 0.04 * s.s
      sparkles.alpha[i] = (0.5 + 0.5 * Math.sin(time * 3 + s.p)) * Math.min(1, (4.5 - s.y) / 1.5)
    }
    sparkles.update()
  })

  const rayCount = reducedMotion ? 5 : 8

  return (
    <>
      <hemisphereLight args={['#FFE1E8', '#3A1A2A', 0.9]} />
      <directionalLight position={[3, 6, 5]} intensity={2.2} color="#FFF1E2" />
      <directionalLight position={[-5, 2, -3]} intensity={1.2} color="#FF9EC0" />

      {/* Bục */}
      <mesh position={[0, -1.45, 0]} material={mats.pedestal}>
        <cylinderGeometry args={[1.45, 1.55, 0.5, 64]} />
      </mesh>
      <mesh position={[0, -1.2, 0]} rotation-x={-Math.PI / 2} material={mats.rim}>
        <torusGeometry args={[1.45, 0.025, 8, 80]} />
      </mesh>
      <mesh position={[0, -1.195, 0]} rotation-x={-Math.PI / 2} material={mats.shadow}>
        <planeGeometry args={[2.8, 2.8]} />
      </mesh>

      <group ref={r.box} position={[0, -1.2, 0]} rotation-y={-0.5}>
        <group ref={r.body}>
          <RoundedBox args={[1.6, 1.25, 1.6]} radius={0.05} smoothness={3} position={[0, 0.625, 0]} material={mats.box} />
          <mesh position={[0, 1.252, 0]} rotation-x={-Math.PI / 2} material={mats.inner}>
            <planeGeometry args={[1.5, 1.5]} />
          </mesh>
        </group>
        <mesh ref={r.bandA} position={[0, 0.625, 0]} material={mats.ribbon}>
          <boxGeometry args={[0.24, 1.25, 1.625]} />
        </mesh>
        <mesh ref={r.bandB} position={[0, 0.625, 0]} material={mats.ribbon}>
          <boxGeometry args={[1.625, 1.25, 0.24]} />
        </mesh>

        <group ref={r.lid} position={[0, 1.36, 0]}>
          <RoundedBox args={[1.72, 0.34, 1.72]} radius={0.05} smoothness={3} material={mats.box} />
          <mesh material={mats.ribbon}>
            <boxGeometry args={[0.26, 0.355, 1.735]} />
          </mesh>
          <mesh material={mats.ribbon}>
            <boxGeometry args={[1.735, 0.355, 0.26]} />
          </mesh>
          <group ref={r.bow} position={[0, 0.2, 0]}>
            <mesh ref={r.loopL} geometry={geos.loop} material={mats.ribbon} position={[-0.26, 0.08, 0]} rotation={[0.25, 0.35, 0.5]} scale={[1.15, 0.8, 0.7]} />
            <mesh ref={r.loopR} geometry={geos.loop} material={mats.ribbon} position={[0.26, 0.08, 0]} rotation={[0.25, -0.35, -0.5]} scale={[1.15, 0.8, 0.7]} />
            <mesh material={mats.ribbon} scale={[1, 0.8, 0.9]}>
              <sphereGeometry args={[0.11, 16, 12]} />
            </mesh>
            <group ref={r.tails}>
              <mesh material={mats.ribbon} position={[-0.14, -0.06, 0.34]} rotation={[0.35, 0.4, 0]}>
                <boxGeometry args={[0.16, 0.025, 0.6]} />
              </mesh>
              <mesh material={mats.ribbon} position={[0.14, -0.06, 0.34]} rotation={[0.35, -0.4, 0]}>
                <boxGeometry args={[0.16, 0.025, 0.6]} />
              </mesh>
            </group>
          </group>
        </group>

        <group ref={r.rays} position={[0, 1.25, 0]} scale={[1, 0.001, 1]}>
          {Array.from({ length: rayCount }, (_, i) => (
            <group key={i} rotation-y={(i / rayCount) * Math.PI * 2}>
              <mesh geometry={geos.ray} material={mats.ray} rotation-z={0.22 + (i % 3) * 0.08} />
            </group>
          ))}
        </group>
        <pointLight ref={r.light} position={[0, 1.6, 0]} color="#FFC98A" intensity={0} distance={7} decay={2} />
      </group>

      <mesh ref={r.heart} geometry={geos.heart} material={mats.heart} visible={false} />
      <mesh ref={r.name} material={mats.name} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      <points geometry={sparkles.geometry} material={sparkles.material} frustumCulled={false} />
      <Confetti geometry={geos.paper} material={mats.paper} count={confettiN} active={burst} origin={[0, 0.1, 0]} colors={CONFETTI} power={reducedMotion ? 0.7 : 1} floorY={-3} />
      <Confetti geometry={geos.petal} material={mats.petal} count={petalN} active={burst} origin={[0, 0.1, 0]} colors={PETALS} power={0.8} spread={1.3} floorY={-3} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#3A1834' }}>
      <StageCanvas preview={preview} background="#3A1834" camera={{ position: [0, 1, 8.5], fov: 45, near: 0.1, far: 60 }}>
        <Backdrop stops={BG} />
        <GiftScene
          name={name}
          accent={data.accent}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
        />
        <SceneBloom preview={preview} intensity={0.75} threshold={0.82} radius={0.5} />
      </StageCanvas>
    </div>
  )
}
