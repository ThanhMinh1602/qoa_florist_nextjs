/**
 * Hạc giấy — vài chục con hạc origami (low-poly flat shading, cánh vỗ bằng ma trận instance,
 * không cần xương) bay thành đàn (boids-lite: tách – theo hướng – gom + điểm hút lang thang)
 * qua bầu trời pastel. Sau `started`: đàn hạc tụ lại, bay vòng theo viền trái tim, tên hiện giữa tim
 * → onReveal. 3 InstancedMesh (thân, cánh trái, cánh phải) = 3 draw call cho cả đàn.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import { budget, easeOutCubic, makeGlowTexture, progress, seededRandom, smoothstep, useDisposable, useTimeline } from '../../stage/three-utils'
import { Backdrop, useLatest, useRevealOnce } from '../fireworks/kit'
import { Clouds, headlineOf, placeText, useCloudTexture, useTextSprite } from '../wedding_rings/kit'

const BG = [
  [0, '#9DBBE3'],
  [0.55, '#E6CFE6'],
  [1, '#FFE4CF'],
]
const PAPER = ['#F7B6C2', '#FBD38D', '#A7D8F0', '#C9B8F2', '#FFF8EE', '#B8E2C8', '#F9C9A8']

const HEART_Y = 2.05
const T_GATHER = 0.2
const T_NAME = 2.6
const T_REVEAL = 4.2

/** Hạc nhìn từ cạnh: mũi +Z, lưng +Y. Thân + cổ + đuôi trong một geometry, cánh riêng. */
function makeCraneGeometries() {
  const tri = (arr) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr.flat(), 3))
    g.computeVertexNormals()
    return g
  }
  const F = [0, 0.02, 0.22]
  const K = [0, 0.02, -0.22]
  const D = [0, -0.13, 0]
  const L = [0.07, 0.045, 0]
  const R = [-0.07, 0.045, 0]
  const body = tri([
    F, L, D, K, D, L, F, D, R, K, R, D,
    // cổ + đầu gập
    [0, -0.02, 0.12], [0, 0.03, 0.24], [0, 0.36, 0.58],
    [0, 0.36, 0.58], [0, 0.33, 0.53], [0, 0.29, 0.68],
    // đuôi
    [0, -0.02, -0.12], [0, 0.03, -0.24], [0, 0.34, -0.58],
  ])
  // Cánh: bản lề dọc trục Z tại gốc, xoè ra +X, đầu cánh vuốt về sau, gãy nếp ở giữa
  const wing = tri([
    [0, 0, 0.14], [0, 0, -0.14], [0.32, 0.03, 0.02],
    [0.32, 0.03, 0.02], [0, 0, -0.14], [0.64, -0.02, -0.14],
  ])
  return { body, wing }
}

/** Điểm trên viền tim, u ∈ [0,1), cùng công thức với heartOutlinePoints. */
function heartAt(u, size, out) {
  const t = u * Math.PI * 2
  const s = Math.sin(t)
  const k = size / 30
  out.set(16 * s * s * s * k, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k + size * 0.08, 0)
  return out
}

function CraneScene({ name, headline, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const clock = useTimeline(started, reducedMotion ? 1.4 : 1)
  const sfxRef = useLatest(sfx)
  const N = budget({ desktop: 46, mobile: 32, preview: 16 }, preview)

  const geos = useDisposable(() => {
    const g = makeCraneGeometries()
    g.dispose = () => {
      g.body.dispose()
      g.wing.dispose()
    }
    return g
  }, [])
  const cloudTex = useCloudTexture()
  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64, { hardness: 0.1 })
    const m = {
      glow,
      paper: new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide, roughness: 0.92 }),
      cloud: new THREE.MeshBasicMaterial({ map: cloudTex, color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false }),
      sun: new THREE.MeshBasicMaterial({ map: glow, color: '#FFF1D6', transparent: true, opacity: 0.85, depthWrite: false }),
    }
    m.dispose = () => {
      glow.dispose()
      m.paper.dispose()
      m.cloud.dispose()
      m.sun.dispose()
    }
    return m
  }, [cloudTex])

  const nameSprite = useTextSprite([{ text: name, size: 150, color: '#6A3350' }], { glow: 'rgba(255,255,255,0.95)', blur: 16 })
  const headSprite = useTextSprite([{ text: headline, size: 104, color: '#7A4A66' }], { glow: 'rgba(255,255,255,0.9)', blur: 14 })

  const ref = { body: useRef(null), wingL: useRef(null), wingR: useRef(null), name: useRef(null), head: useRef(null) }

  const sim = useMemo(() => {
    const rand = seededRandom(`cranes:${name}`)
    const birds = Array.from({ length: N }, (_, i) => ({
      p: new THREE.Vector3((rand() - 0.5) * 6, rand() * 4 - 0.5, -3 + rand() * 3),
      v: new THREE.Vector3(0.6 + rand() * 0.4, (rand() - 0.5) * 0.2, (rand() - 0.5) * 0.3),
      dir: new THREE.Vector3(1, 0, 0),
      bank: 0,
      phase: rand() * Math.PI * 2,
      freq: 7 + rand() * 3,
      size: 0.75 + rand() * 0.45,
      delay: (i / N) * 0.9 + rand() * 0.2,
      color: PAPER[i % PAPER.length],
    }))
    return {
      birds,
      o: new THREE.Object3D(),
      mBody: new THREE.Matrix4(),
      mLocal: new THREE.Matrix4(),
      mMirror: new THREE.Matrix4().makeScale(-1, 1, 1),
      mOut: new THREE.Matrix4(),
      tmp: new THREE.Vector3(),
      sep: new THREE.Vector3(),
      ali: new THREE.Vector3(),
      coh: new THREE.Vector3(),
      target: new THREE.Vector3(),
      prev: new THREE.Vector3(),
      nextFlap: 1.5,
      whooshed: false,
      sparkled: false,
      revealed: false,
    }
  }, [N, name])

  useEffect(() => {
    const c = new THREE.Color()
    ;[ref.body, ref.wingL, ref.wingR].forEach((r) => {
      const m = r.current
      if (!m) return
      sim.birds.forEach((b, i) => m.setColorAt(i, c.set(b.color)))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const calm = reducedMotion ? 0.5 : 1
    const halfW = viewport.width / 2 + 1.2
    const size = Math.min(2.6, (viewport.width * 0.82) / 1.07)
    const { birds, tmp, sep, ali, coh, target, prev, o } = sim

    // Điểm hút lang thang: đàn lượn chữ S qua khung
    const ax = Math.sin(time * 0.13) * halfW * 0.6
    const ay = 1.4 + Math.sin(time * 0.21) * 1.3
    const az = -1.4 + Math.sin(time * 0.17) * 0.9

    for (let i = 0; i < N; i += 1) {
      const b = birds[i]
      const g = started ? smoothstep(0, 1, (t - T_GATHER - b.delay) / 1.6) : 0
      prev.copy(b.p)

      if (g < 1) {
        sep.set(0, 0, 0)
        ali.set(0, 0, 0)
        coh.set(0, 0, 0)
        let n = 0
        for (let j = 0; j < N; j += 1) {
          if (j === i) continue
          const o2 = birds[j]
          const d2 = b.p.distanceToSquared(o2.p)
          if (d2 > 2.6) continue
          if (d2 < 0.36) sep.add(tmp.subVectors(b.p, o2.p).divideScalar(d2 + 0.01))
          ali.add(o2.v)
          coh.add(o2.p)
          n += 1
        }
        const acc = tmp.set(ax - b.p.x, ay - b.p.y, az - b.p.z).multiplyScalar(0.12)
        acc.addScaledVector(sep, 0.08)
        if (n) {
          acc.addScaledVector(ali.divideScalar(n).sub(b.v), 0.4)
          acc.addScaledVector(coh.divideScalar(n).sub(b.p), 0.15)
        }
        // Biên mềm
        if (b.p.x > halfW) acc.x -= (b.p.x - halfW) * 2
        if (b.p.x < -halfW) acc.x -= (b.p.x + halfW) * 2
        if (b.p.y > 3.8) acc.y -= (b.p.y - 3.8) * 2
        if (b.p.y < -1.5) acc.y -= (b.p.y + 1.5) * 2
        if (b.p.z > 1.5) acc.z -= (b.p.z - 1.5) * 2
        if (b.p.z < -4.5) acc.z -= (b.p.z + 4.5) * 2
        b.v.addScaledVector(acc, dt * (1 - g))
        const sp = b.v.length()
        if (sp > 1.3) b.v.multiplyScalar(1.3 / sp)
        else if (sp < 0.55) b.v.multiplyScalar(0.55 / Math.max(sp, 0.001))
        b.p.addScaledVector(b.v, dt * calm * (1 - g))
      }

      if (g > 0) {
        // Bay vòng theo viền tim (cùng chiều), kéo dần về đúng chỗ
        heartAt((i / N + t * 0.025 * calm) % 1, size, target)
        target.y += HEART_Y
        target.z = Math.sin(i * 1.7) * 0.15
        b.p.lerp(target, 1 - Math.exp(-dt * 4.5 * g))
      }

      // Hướng bay = vận tốc thực (mượt), nghiêng cánh khi rẽ
      tmp.subVectors(b.p, prev)
      if (tmp.lengthSq() > 1e-8) {
        tmp.normalize()
        const turn = b.dir.x * tmp.z - b.dir.z * tmp.x + (b.dir.x * tmp.y - b.dir.y * tmp.x) * 0.5
        b.dir.lerp(tmp, 1 - Math.exp(-dt * 6)).normalize()
        b.bank += (THREE.MathUtils.clamp(turn * 18, -0.7, 0.7) - b.bank) * (1 - Math.exp(-dt * 3))
      }
      o.position.copy(b.p)
      o.lookAt(tmp.copy(b.p).add(b.dir))
      o.rotateZ(b.bank)
      o.scale.setScalar(b.size * (g > 0 ? 1 - g * 0.15 : 1))
      o.updateMatrix()
      sim.mBody.copy(o.matrix)

      // Vỗ cánh: nhịp nhanh khi gom về tim, thỉnh thoảng lượn (biên độ nhỏ)
      const glide = 0.55 + 0.45 * Math.max(0, Math.sin(time * 0.4 + b.phase))
      const flap = 0.12 + Math.sin(time * b.freq * (1 + g * 0.3) * (reducedMotion ? 0.6 : 1) + b.phase) * 0.7 * glide

      sim.mLocal.makeRotationZ(flap).setPosition(0, 0.045, 0)
      ref.body.current.setMatrixAt(i, sim.mBody)
      ref.wingL.current.setMatrixAt(i, sim.mOut.multiplyMatrices(sim.mBody, sim.mLocal))
      sim.mLocal.makeRotationZ(flap).premultiply(sim.mMirror).setPosition(0, 0.045, 0)
      ref.wingR.current.setMatrixAt(i, sim.mOut.multiplyMatrices(sim.mBody, sim.mLocal))
    }
    ref.body.current.instanceMatrix.needsUpdate = true
    ref.wingL.current.instanceMatrix.needsUpdate = true
    ref.wingR.current.instanceMatrix.needsUpdate = true

    // Âm thanh: tiếng giấy vỗ thưa (không theo từng con), vút gió khi gom tim
    if (time > sim.nextFlap) {
      sim.nextFlap = time + 2.6 + Math.random() * 2.4
      const b = birds[Math.floor(Math.random() * N)]
      sfxRef.current?.play('paper_flap', { volume: 0.22, pan: THREE.MathUtils.clamp(b.p.x / halfW, -0.8, 0.8), rate: 0.9 + Math.random() * 0.25 })
    }
    if (started && t >= T_GATHER && !sim.whooshed) {
      sim.whooshed = true
      sfxRef.current?.play('whoosh', { volume: 0.5 })
    }

    // Tên giữa tim, tiêu đề dưới tim
    const fade = started ? easeOutCubic(progress(t, T_NAME, 1.2)) : 0
    const nm = ref.name.current
    placeText(nm, nameSprite, { width: size * 0.66, maxHeight: size * 0.34, opacity: fade })
    nm.position.set(0, HEART_Y + 0.08 - (1 - fade) * 0.15, 0.4)
    if (started && t >= T_NAME && !sim.sparkled) {
      sim.sparkled = true
      sfxRef.current?.play('sparkle', { volume: 0.45 })
    }
    const hfade = started ? easeOutCubic(progress(t, T_NAME + 0.6, 1.2)) : 0
    const hd = ref.head.current
    placeText(hd, headSprite, { width: Math.min(viewport.width * 0.86, 4.6), maxHeight: 0.55, opacity: hfade })
    hd.position.set(0, HEART_Y - size * 0.5 - 0.42, 0.3)

    if (started && t >= T_REVEAL && !sim.revealed) {
      sim.revealed = true
      onReveal()
    }
  })

  return (
    <>
      <hemisphereLight args={['#FFFFFF', '#E7C8D8', 1.5]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} color="#FFF3E2" />
      <directionalLight position={[-4, -1, 2]} intensity={0.5} color="#CFE0FF" />

      <mesh position={[2.6, 3.6, -9]} scale={7} material={mats.sun}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <Clouds clouds={preview ? 3 : 5} area={[-6, 6, 1.6, 4.4, -7]} material={mats.cloud} drift={0.06} seed={4} />
      <Clouds clouds={preview ? 2 : 4} area={[-6, 6, -3.8, -2.2, -5]} material={mats.cloud} drift={0.04} seed={9} />

      <instancedMesh key={`b${N}`} ref={ref.body} args={[geos.body, mats.paper, N]} frustumCulled={false} />
      <instancedMesh key={`l${N}`} ref={ref.wingL} args={[geos.wing, mats.paper, N]} frustumCulled={false} />
      <instancedMesh key={`r${N}`} ref={ref.wingR} args={[geos.wing, mats.paper, N]} frustumCulled={false} />

      <mesh ref={ref.name} material={nameSprite.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={ref.head} material={headSprite.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  const headline = headlineOf(data, 'Ngàn điều ước gửi đến bạn')
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#E6CFE6' }}>
      <StageCanvas preview={preview} background="#E6CFE6" camera={{ position: [0, 0, 9], fov: 45, near: 0.1, far: 60 }}>
        <Backdrop stops={BG} />
        <CraneScene
          name={name}
          headline={headline}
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
