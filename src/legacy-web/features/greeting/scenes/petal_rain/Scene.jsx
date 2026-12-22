/**
 * "Mưa cánh hoa": hàng nghìn cánh hoa (InstancedMesh) bay theo gió nhiễu, lật xoay.
 * Mở thiệp → gió giật, cánh xoáy thành trái tim → chuyển thành tên người nhận → buông ra bay tiếp.
 * Nền bokeh ấm. Hợp đồng: features/greeting/stage/README.md
 */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  heartOutlinePoints,
  makeGlowTexture,
  makePetalGeometry,
  seededRandom,
  smoothstep,
  useDisposable,
  useTextPoints,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx, useSfxLoop } from '../../stage/sfx'

const CAMERA_Z = 7
const FOV = 50
const FORM_Y = 0.9 // tâm hình (nằm ở nửa trên — thẻ lời chúc che nửa dưới)
const FORM_Z = 0.6

// Mốc (giây sau khi mở thiệp)
const T = {
  gust: 0,
  swirl: 0.8, // bắt đầu hút về trái tim
  heart: 2.8, // trái tim thành hình
  toName: 4.8, // chuyển sang tên
  named: 6.8, // tên rõ → onReveal
  release: 12.5, // buông ra
}

const PALETTE = ['#fecdd3', '#fbcfe8', '#fff1f2', '#fda4af', '#fde4cf']

function viewSize(size) {
  const h = 2 * CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  return { w: h * (size.width / size.height), h }
}

function Petals({ count, formCount, accent, nameTargets, clock, reducedMotion, onNamed }) {
  const ref = useRef()
  const { size } = useThree()
  const view = viewSize(size)
  const fieldW = view.w + 2
  const fieldH = view.h + 2

  const geometry = useDisposable(
    () => makePetalGeometry({ width: 0.16, length: 0.2, cup: 0.55, curl: 0.25, wave: 0.01, segmentsX: 4, segmentsY: 5 }),
    [],
  )
  const material = useDisposable(
    () => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, metalness: 0 }),
    [],
  )

  const sim = useMemo(() => {
    const rand = seededRandom(1234)
    const pos = new Float32Array(count * 3)
    const vel = new Float32Array(count * 3)
    const rot = new Float32Array(count * 3)
    const spin = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const scale = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (rand() - 0.5) * fieldW
      pos[i * 3 + 1] = (rand() - 0.5) * fieldH
      pos[i * 3 + 2] = -4 + rand() * 5.5
      for (let a = 0; a < 3; a += 1) {
        rot[i * 3 + a] = rand() * Math.PI * 2
        spin[i * 3 + a] = (rand() - 0.5) * 3
      }
      phase[i] = rand() * Math.PI * 2
      scale[i] = 0.7 + rand() * 0.6
    }
    return { pos, vel, rot, spin, phase, scale, rand, released: false, named: false }
    // Trường bay tính theo khung lúc mount; đổi kích thước chỉ ảnh hưởng chỗ quấn biên.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count])

  const heart = useMemo(() => {
    const sizeH = Math.min(view.w * 0.8, 3.4)
    return heartOutlinePoints(formCount, sizeH, { jitter: 0.22, seed: 3 })
  }, [formCount, view.w])

  // Màu từng cánh (instanceColor) — gán một lần khi mesh sẵn sàng.
  const colorsSet = useRef(false)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, delta) => {
    const mesh = ref.current
    if (!mesh) return
    if (!colorsSet.current) {
      const c = new THREE.Color()
      for (let i = 0; i < count; i += 1) {
        const pick = i % 6 === 0 ? accent : PALETTE[i % PALETTE.length]
        c.set(pick)
        mesh.setColorAt(i, c)
      }
      mesh.instanceColor.needsUpdate = true
      colorsSet.current = true
    }

    const motion = reducedMotion ? 0.35 : 1
    const dt = Math.min(delta, 1 / 20) * motion
    const t = clock.idle
    const s = clock.t * (reducedMotion ? 3 : 1)
    const started = clock.t > 0
    const { pos, vel, rot, spin, phase, scale } = sim

    // Trọng số hút về hình (0 = bay tự do, 1 = bám đích)
    let w = 0
    if (started) {
      if (reducedMotion) w = smoothstep(0, 1.2, s)
      else w = smoothstep(T.swirl, T.heart, s)
      if (s > T.release) w *= 1 - smoothstep(T.release, T.release + 0.7, s)
    }
    const useName = reducedMotion ? true : s > T.toName
    const swirl = reducedMotion ? 0 : Math.sin(Math.PI * Math.min(1, smoothstep(T.swirl, T.heart, s))) * 2.2
    const gust = started && !reducedMotion ? Math.max(0, 1 - Math.abs(s - 0.5) / 0.8) * 2.5 : 0
    const pulse = 1 + Math.sin(t * 3.2) * 0.035 * (s > T.heart && s < T.toName ? 1 : 0)

    if (started && s > T.release && !sim.released) {
      sim.released = true
      for (let i = 0; i < formCount; i += 1) {
        const dx = pos[i * 3] - 0
        const dy = pos[i * 3 + 1] - FORM_Y
        const len = Math.hypot(dx, dy) || 1
        vel[i * 3] += (dx / len) * 2.4 + (sim.rand() - 0.5)
        vel[i * 3 + 1] += (dy / len) * 2.4 + 0.8
        vel[i * 3 + 2] += (sim.rand() - 0.3) * 2
      }
    }

    const nameReady = Boolean(nameTargets)
    const k = 1 - Math.exp(-dt * 2.2) // bám theo gió
    for (let i = 0; i < count; i += 1) {
      const ix = i * 3
      const px = pos[ix]
      const py = pos[ix + 1]
      const pz = pos[ix + 2]
      const ph = phase[i]

      // Gió nhiễu: cánh trôi chéo, lượn theo lớp
      const windX = 0.35 + gust + Math.sin(py * 0.55 + t * 0.7 + ph) * 0.45
      const windY = -0.55 - (i % 5) * 0.06 + Math.cos(px * 0.4 + t * 0.9 + ph) * 0.15
      const windZ = Math.sin(px * 0.3 + t * 0.5 + ph * 0.5) * 0.25
      vel[ix] += (windX - vel[ix]) * k
      vel[ix + 1] += (windY - vel[ix + 1]) * k
      vel[ix + 2] += (windZ - vel[ix + 2]) * k

      const forming = i < formCount && w > 0.001
      if (forming) {
        let tx
        let ty
        let tz
        if (useName && nameReady) {
          tx = nameTargets[ix]
          ty = nameTargets[ix + 1] + FORM_Y
          tz = nameTargets[ix + 2] + FORM_Z
        } else {
          tx = heart[ix] * pulse
          ty = heart[ix + 1] * pulse + FORM_Y
          tz = heart[ix + 2] + FORM_Z
        }
        tx += Math.sin(t * 1.7 + ph) * 0.015
        ty += Math.cos(t * 1.3 + ph) * 0.015
        // Vận tốc mong muốn: tiến về đích + xoáy quanh tâm khi đang hút
        const dx = px
        const dy = py - FORM_Y
        const desiredX = (tx - px) * 3.2 - dy * swirl
        const desiredY = (ty - py) * 3.2 + dx * swirl
        const desiredZ = (tz - pz) * 3.2
        const mix = 1 - Math.exp(-dt * 7 * w)
        vel[ix] += (desiredX - vel[ix]) * mix
        vel[ix + 1] += (desiredY - vel[ix + 1]) * mix
        vel[ix + 2] += (desiredZ - vel[ix + 2]) * mix
      }

      pos[ix] += vel[ix] * dt
      pos[ix + 1] += vel[ix + 1] * dt
      pos[ix + 2] += vel[ix + 2] * dt

      if (!forming) {
        // Quấn biên: rơi khỏi đáy → lên đỉnh; trôi khỏi phải → sang trái
        if (pos[ix + 1] < -fieldH / 2) {
          pos[ix + 1] = fieldH / 2
          pos[ix] = (sim.rand() - 0.5) * fieldW
        } else if (pos[ix + 1] > fieldH / 2 + 2) pos[ix + 1] = -fieldH / 2
        if (pos[ix] > fieldW / 2) pos[ix] = -fieldW / 2
        else if (pos[ix] < -fieldW / 2 - 1) pos[ix] = fieldW / 2
      }

      // Lật: tự do thì xoay liên tục; bám hình thì dần nằm phẳng hướng camera, rung nhẹ
      const settle = forming ? w : 0
      for (let a = 0; a < 3; a += 1) {
        let r = rot[ix + a] + spin[ix + a] * dt * (1 - settle * 0.9)
        if (settle > 0) {
          r = Math.atan2(Math.sin(r), Math.cos(r))
          const flat = a === 0 ? -1.2 + Math.sin(t * 2 + ph) * 0.25 : a === 2 ? ph : 0
          r += (flat - r) * Math.min(1, dt * 4 * settle)
        }
        rot[ix + a] = r
      }

      dummy.position.set(pos[ix], pos[ix + 1], pos[ix + 2])
      dummy.rotation.set(rot[ix], rot[ix + 1], rot[ix + 2])
      dummy.scale.setScalar(scale[i] * (forming ? 1 - 0.4 * w : 1))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true

    const namedAt = reducedMotion ? 1.5 : T.named
    if (started && !sim.named && nameReady && s > namedAt) {
      sim.named = true
      onNamed()
    }
  })

  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

/** Bokeh ấm phía sau: vài chục đốm sáng mềm trôi chậm. */
function Bokeh({ count, clock }) {
  const ref = useRef()
  const texture = useDisposable(() => makeGlowTexture(128, { hardness: 0.55 }), [])
  const geometry = useDisposable(() => {
    const rand = seededRandom(77)
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const col = new Float32Array(count * 3)
    const c = new THREE.Color()
    const warm = ['#f59e0b', '#fb7185', '#fdba74', '#f472b6', '#fde68a']
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (rand() - 0.5) * 18
      pos[i * 3 + 1] = (rand() - 0.5) * 14
      pos[i * 3 + 2] = -6 - rand() * 6
      c.set(warm[i % warm.length]).multiplyScalar(0.35 + rand() * 0.35)
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return g
  }, [count])

  useFrame(() => {
    if (!ref.current) return
    ref.current.position.x = Math.sin(clock.idle * 0.07) * 0.8
    ref.current.position.y = Math.cos(clock.idle * 0.05) * 0.5
  })

  return (
    <points ref={ref} args={[geometry]}>
      <pointsMaterial
        map={texture}
        size={2.2}
        sizeAttenuation
        vertexColors
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

function CameraSway({ clock, reducedMotion }) {
  const { camera } = useThree()
  useFrame(() => {
    if (reducedMotion) return
    camera.position.x = Math.sin(clock.idle * 0.12) * 0.25
    camera.position.y = Math.cos(clock.idle * 0.1) * 0.15
    camera.lookAt(0, 0.2, 0)
  })
  return null
}

/** sfx: gió nền suốt thiệp + whoosh lúc gió giật/xoáy/buông, lấp lánh khi thành tên. */
function PetalSfx({ clock, started, reducedMotion }) {
  const sfx = useSfx()
  useSfxLoop('wind', started, { volume: 0.45 })
  const done = useRef({})
  useFrame(() => {
    if (clock.t <= 0) return
    const s = clock.t * (reducedMotion ? 3 : 1)
    const once = (key, at, fn) => {
      if (s >= at && !done.current[key]) {
        done.current[key] = true
        fn()
      }
    }
    once('gust', 0, () => sfx.play('whoosh', { volume: 0.7 }))
    once('swirl', T.swirl + 0.3, () => sfx.play('whoosh', { volume: 0.5, rate: 1.2, pan: -0.4 }))
    once('name', T.toName, () => sfx.play('sparkle', { volume: 0.8 }))
    once('release', T.release, () => sfx.play('whoosh', { volume: 0.6, rate: 0.85, pan: 0.4 }))
  })
  return null
}

function RainWorld({ data, started, preview, reducedMotion, onReveal }) {
  const clock = useTimeline(started)
  const { size } = useThree()
  const accent = data.accent || '#f472b6'
  const count = budget({ desktop: 2400, mobile: 1300, preview: 600 }, preview)
  const formCount = Math.floor(count * 0.6)
  const view = viewSize(size)
  const width = Math.round(Math.min(view.w * 0.88, 5.2) * 10) / 10
  const name = useTextPoints(data.recipientName, { count: formCount, width, maxHeight: 1.7, depth: 0.3 })

  return (
    <>
      <ambientLight intensity={0.55} color="#ffe4e6" />
      <directionalLight position={[2, 4, 5]} intensity={1.7} color="#fff7ed" />
      <pointLight position={[0, FORM_Y, 3]} intensity={6} distance={8} color={accent} />
      <CameraSway clock={clock} reducedMotion={reducedMotion} />
      <PetalSfx clock={clock} started={started} reducedMotion={reducedMotion} />
      <Bokeh count={budget({ desktop: 46, mobile: 32, preview: 20 }, preview)} clock={clock} />
      <Petals
        count={count}
        formCount={formCount}
        accent={accent}
        nameTargets={name?.points}
        clock={clock}
        reducedMotion={reducedMotion}
        onNamed={onReveal}
      />
      <EffectComposer multisampling={0}>
        <Bloom luminanceThreshold={0.7} intensity={0.6} radius={0.5} mipmapBlur />
      </EffectComposer>
    </>
  )
}

export default function Scene(props) {
  return (
    <StageCanvas preview={props.preview} background="#16070c" camera={{ position: [0, 0, CAMERA_Z], fov: FOV, near: 0.1, far: 40 }}>
      <RainWorld {...props} />
    </StageCanvas>
  )
}
