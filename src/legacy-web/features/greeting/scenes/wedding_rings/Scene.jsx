/**
 * Nhẫn đôi — hai chiếc nhẫn vàng / vàng hồng (lathe bo cạnh, MeshPhysical + RoomEnvironment)
 * chậm rãi xoay quanh nhau giữa bụi sáng lấp lánh và cánh hoa trôi.
 * Sau `started`: hai nhẫn tiến lại, lồng vào nhau kèm chớp sáng mềm + tiếng chuông,
 * tên hai người nối bằng "&" hiện dưới nhẫn → onReveal. Nhẫn + tên nằm trong ~55% phía trên.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeOutCubic,
  makeGlowTexture,
  makePetalGeometry,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { Backdrop, SceneBloom, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'
import { headlineOf, placeText, useRoomEnvironment, useTextSprite } from './kit'

const BG = [
  [0, '#171427'],
  [0.5, '#2E2238'],
  [1, '#5A3B45'],
]
const GOLD = '#E9C27D'
const ROSE = '#E8A38C'
const PETALS = ['#F7D5D3', '#F2B8B5', '#FFF0E8', '#EBC3B0']

const RING_Y = 1.95 // tâm cặp nhẫn
const T_LOCK = 2.2 // lúc hai nhẫn lồng nhau
const T_REVEAL = 4.4

/** Mặt cắt nhẫn (comfort-fit): chữ nhật bo góc, quay quanh trục Y bằng LatheGeometry. */
function makeRingGeometry(radius, band, thick, bevel, segments) {
  const pts = []
  const rIn = radius - thick / 2
  const rOut = radius + thick / 2
  const h = band / 2
  const corner = (cx, cy, a0) => {
    for (let i = 0; i <= 4; i += 1) {
      const a = a0 + (i / 4) * (Math.PI / 2)
      pts.push(new THREE.Vector2(cx + Math.cos(a) * bevel, cy + Math.sin(a) * bevel))
    }
  }
  // Ngược chiều kim đồng hồ: dưới-trong → dưới-ngoài → trên-ngoài → trên-trong (mặt ngoài hơi phồng)
  corner(rIn + bevel, -h + bevel, Math.PI)
  corner(rOut - bevel, -h + bevel, -Math.PI / 2)
  for (let i = 1; i < 6; i += 1) {
    const y = -h + bevel + ((h - bevel) * 2 * i) / 6
    pts.push(new THREE.Vector2(rOut + Math.cos((y / h) * Math.PI * 0.5) * thick * 0.18, y))
  }
  corner(rOut - bevel, h - bevel, 0)
  corner(rIn + bevel, h - bevel, Math.PI / 2)
  pts.push(pts[0].clone())
  return new THREE.LatheGeometry(pts, segments)
}

function RingsScene({ names, headline, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const clock = useTimeline(started, reducedMotion ? 1.5 : 1)
  useRoomEnvironment()
  const sfxRef = useLatest(sfx)

  const nameSprite = useTextSprite(
    names.length > 1
      ? [
          { text: names[0], size: 132, color: '#FFF2E4' },
          { text: '&', size: 92, color: '#F3CF8E' },
          { text: names[1], size: 132, color: '#FFF2E4' },
        ]
      : [{ text: names[0], size: 150, color: '#FFF2E4' }],
    { glow: 'rgba(240,190,130,0.75)', blur: 20 },
  )
  const headSprite = useTextSprite([{ text: headline, size: 96, color: '#F6DDB8' }], { glow: 'rgba(230,170,120,0.55)', blur: 14 })

  const seg = preview ? 64 : 112
  const geos = useDisposable(() => {
    const g = {
      ringA: makeRingGeometry(0.62, 0.24, 0.1, 0.035, seg),
      ringB: makeRingGeometry(0.55, 0.19, 0.085, 0.03, seg),
      stone: new THREE.OctahedronGeometry(0.075, 0),
      petal: makePetalGeometry({ width: 0.16, length: 0.2, cup: 0.5, curl: 0.25, segmentsX: 4, segmentsY: 5 }),
    }
    g.stone.scale(1, 1.25, 1)
    g.dispose = () => Object.values(g).forEach((v) => v?.isBufferGeometry && v.dispose())
    return g
  }, [seg])
  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64, { hardness: 0.15 })
    const metal = (color) =>
      new THREE.MeshPhysicalMaterial({ color, side: THREE.DoubleSide, metalness: 1, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 1.35 })
    const m = {
      glow,
      gold: metal(GOLD),
      rose: metal(ROSE),
      stone: new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', metalness: 0, roughness: 0, ior: 2.4, envMapIntensity: 3, flatShading: true, emissive: '#B8D8FF', emissiveIntensity: 0.25 }),
      flash: new THREE.MeshBasicMaterial({ color: '#FFE7C2', map: glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      halo: new THREE.MeshBasicMaterial({ color: '#F0B98A', map: glow, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }),
      petal: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.65 }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture) && v.dispose())
    return m
  }, [])

  /* Bụi lấp lánh (caustic): quỹ đạo quanh nhẫn, nhấp nháy; lúc lồng nhẫn bung ra rồi lắng lại */
  const sparkN = budget({ desktop: 160, mobile: 100, preview: 45 }, preview)
  const sparks = useGlowPoints(sparkN)
  const sparkSeed = useMemo(() => {
    const rand = seededRandom(11)
    const warm = new THREE.Color('#FFE2B0')
    const cool = new THREE.Color('#FFFFFF')
    const tmp = new THREE.Color()
    const seed = []
    for (let i = 0; i < sparkN; i += 1) {
      seed.push({ a: rand() * Math.PI * 2, r: 0.9 + rand() * 1.4, y: (rand() - 0.5) * 2.2, s: 0.3 + rand(), p: rand() * 10, tw: 2 + rand() * 4 })
      tmp.copy(warm).lerp(cool, rand()).multiplyScalar(1.6)
      sparks.col.set([tmp.r, tmp.g, tmp.b], i * 3)
    }
    return seed
  }, [sparkN, sparks])

  /* Cánh hoa trôi chéo màn hình */
  const petalN = Math.round(budget({ desktop: 42, mobile: 28, preview: 12 }, preview) * (reducedMotion ? 0.5 : 1))
  const petalRef = useRef(null)
  const petalSeed = useMemo(() => {
    const rand = seededRandom(5)
    return Array.from({ length: petalN }, () => ({
      x: (rand() - 0.5) * 8,
      y: rand() * 9 - 4.5,
      z: -3 + rand() * 4.5,
      v: 0.25 + rand() * 0.3,
      sw: rand() * 6,
      r: [rand() * 6, rand() * 6, rand() * 6],
      w: [rand() - 0.5, rand() - 0.5, rand() - 0.5],
      s: 0.7 + rand() * 0.6,
    }))
  }, [petalN])
  useEffect(() => {
    const m = petalRef.current
    if (!m) return
    const c = new THREE.Color()
    for (let i = 0; i < petalN; i += 1) m.setColorAt(i, c.set(PETALS[i % PETALS.length]))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [petalN])

  const r = {
    pair: useRef(null),
    a: useRef(null),
    b: useRef(null),
    flash: useRef(null),
    light: useRef(null),
    name: useRef(null),
    head: useRef(null),
  }
  const sim = useMemo(
    () => ({
      o: new THREE.Object3D(),
      qa: new THREE.Quaternion(),
      qb: new THREE.Quaternion(),
      // Tư thế lồng nhau: A đứng thẳng (trục Z), B nằm ngang (trục Y), cách nhau ~1.2R → móc vào nhau
      lockA: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
      lockB: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.12)),
      e: new THREE.Euler(),
      locked: false,
      chimed: false,
      revealed: false,
    }),
    [],
  )

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const calm = reducedMotion ? 0.35 : 1

    // Quỹ đạo chờ: hai nhẫn quay quanh nhau, mỗi chiếc tự xoay chậm
    const orbit = time * 0.45 * calm
    const R = 0.78
    sim.e.set(Math.PI / 2 + Math.sin(time * 0.6) * 0.5, time * 0.7 * calm, 0.3)
    sim.qa.setFromEuler(sim.e)
    sim.e.set(0.9 + Math.cos(time * 0.5) * 0.4, -time * 0.8 * calm, -0.4)
    sim.qb.setFromEuler(sim.e)
    const ax = Math.cos(orbit) * R
    const az = Math.sin(orbit) * R * 0.7
    const ay = Math.sin(orbit * 2) * 0.12

    const lock = started ? easeInOutCubic(progress(t, 0.2, T_LOCK - 0.2)) : 0
    const a = r.a.current
    const b = r.b.current
    a.position.set(THREE.MathUtils.lerp(ax, -0.36, lock), THREE.MathUtils.lerp(ay, 0, lock), THREE.MathUtils.lerp(az, 0, lock))
    b.position.set(THREE.MathUtils.lerp(-ax, 0.36, lock), THREE.MathUtils.lerp(-ay, 0, lock), THREE.MathUtils.lerp(-az, 0, lock))
    a.quaternion.copy(sim.qa).slerp(sim.lockA, lock)
    b.quaternion.copy(sim.qb).slerp(sim.lockB, lock)

    // Cả cặp: nghiêng 3/4 cho thấy cả hai nhẫn; sau khi lồng thì đưa lên nhẹ + xoay chậm
    const pair = r.pair.current
    const settle = started ? easeOutCubic(progress(t, T_LOCK, 2)) : 0
    pair.position.y = RING_Y + Math.sin(time * 0.9) * 0.05 + settle * 0.1
    pair.rotation.set(0.35 - settle * 0.15, lock * (0.5 + Math.sin(time * 0.35) * 0.35 * calm), 0)
    const ringScale = Math.min(1, viewport.width / 3.4)
    pair.scale.setScalar(ringScale)

    // Chớp sáng mềm lúc lồng nhẫn
    const f = started ? progress(t, T_LOCK - 0.15, 1.4) : 0
    const flash = f > 0 && f < 1 ? Math.sin(f * Math.PI) ** 1.5 : 0
    mats.flash.opacity = flash * (reducedMotion ? 0.5 : 0.85)
    r.flash.current.visible = flash > 0
    r.flash.current.scale.setScalar(1.2 + easeOutCubic(f) * 2.4)
    r.light.current.intensity = 2 + flash * 14
    if (started && t >= T_LOCK - 0.1 && !sim.locked) {
      sim.locked = true
      sfxRef.current?.play('bell', { volume: 0.7 })
      sfxRef.current?.play('sparkle', { volume: 0.5, delay: 0.25 })
    }
    if (started && t >= 0.25 && !sim.chimed) {
      sim.chimed = true
      sfxRef.current?.play('chime', { volume: 0.35, rate: 1.1 })
    }

    // Tên + tiêu đề
    const nameFade = started ? easeOutCubic(progress(t, T_LOCK + 0.5, 1.3)) : 0
    const nm = r.name.current
    placeText(nm, nameSprite, { width: Math.min(viewport.width * 0.84, 4.6), maxHeight: 1.55, opacity: nameFade })
    nm.position.set(0, 0.45 - (1 - nameFade) * 0.2, 0.6)
    const headFade = started ? easeOutCubic(progress(t, T_LOCK + 1.1, 1.2)) : 0
    const hd = r.head.current
    placeText(hd, headSprite, { width: Math.min(viewport.width * 0.8, 4.2), maxHeight: 0.5, opacity: headFade * 0.95 })
    hd.position.set(0, RING_Y + 1.35, 0.2)
    if (started && t >= T_REVEAL && !sim.revealed) {
      sim.revealed = true
      onReveal()
    }

    // Lấp lánh
    const burst = started ? Math.sin(progress(t, T_LOCK - 0.1, 1.6) * Math.PI) : 0
    for (let i = 0; i < sparkN; i += 1) {
      const s = sparkSeed[i]
      const ang = s.a + time * 0.25 * s.s * calm
      const rr = s.r * (1 + burst * 0.9)
      sparks.pos[i * 3] = Math.cos(ang) * rr
      sparks.pos[i * 3 + 1] = RING_Y + s.y * (1 + burst * 0.4) + Math.sin(time * 0.5 + s.p) * 0.1
      sparks.pos[i * 3 + 2] = Math.sin(ang) * rr * 0.6
      const tw = 0.5 + 0.5 * Math.sin(time * s.tw + s.p)
      sparks.size[i] = (0.04 + 0.05 * tw ** 4) * (1 + burst * 0.6)
      sparks.alpha[i] = 0.25 + 0.75 * tw ** 3
    }
    sparks.update()

    // Cánh hoa
    const pm = petalRef.current
    if (pm) {
      const o = sim.o
      for (let i = 0; i < petalN; i += 1) {
        const p = petalSeed[i]
        p.y -= p.v * dt * calm
        p.x += 0.12 * dt * calm
        if (p.y < -5.5) {
          p.y = 5.5
          p.x = (Math.random() - 0.5) * 8
        }
        if (p.x > 4.5) p.x = -4.5
        o.position.set(p.x + Math.sin(time * 0.8 + p.sw) * 0.35, p.y, p.z)
        o.rotation.set(p.r[0] + time * p.w[0] * 2, p.r[1] + time * p.w[1] * 2, p.r[2] + time * p.w[2] * 2)
        o.scale.setScalar(p.s)
        o.updateMatrix()
        pm.setMatrixAt(i, o.matrix)
      }
      pm.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      <hemisphereLight args={['#FFE9D6', '#2A1B2C', 0.6]} />
      <directionalLight position={[2.5, 5, 4]} intensity={1.6} color="#FFF0DC" />
      <pointLight ref={r.light} position={[0, RING_Y + 0.4, 1.6]} color="#FFD7A3" intensity={2} distance={8} decay={2} />

      {/* Quầng ấm sau nhẫn */}
      <mesh position={[0, RING_Y, -1.5]} material={mats.halo} scale={5.5}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      <group ref={r.pair} position={[0, RING_Y, 0]}>
        <mesh ref={r.a} geometry={geos.ringA} material={mats.gold} />
        <group ref={r.b}>
          <mesh geometry={geos.ringB} material={mats.rose} />
          <mesh geometry={geos.stone} material={mats.stone} position={[0.55 + 0.085, 0, 0]} rotation-z={-Math.PI / 2} />
        </group>
        <mesh ref={r.flash} material={mats.flash} visible={false} position={[0, 0, 0.5]}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      </group>

      <mesh ref={r.name} material={nameSprite.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={r.head} material={headSprite.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      <points geometry={sparks.geometry} material={sparks.material} frustumCulled={false} />
      <instancedMesh ref={petalRef} args={[geos.petal, mats.petal, petalN]} frustumCulled={false} key={petalN} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const recipient = String(data.recipientName || '').trim()
  const sender = String(data.senderName || '').trim()
  const names = useMemo(() => {
    const list = [recipient, sender].filter(Boolean)
    return list.length ? list : ['Gửi bạn']
  }, [recipient, sender])
  const headline = headlineOf(data, 'Mãi bên nhau')
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#231B30' }}>
      <StageCanvas preview={preview} background="#231B30" camera={{ position: [0, 0, 9], fov: 45, near: 0.1, far: 60 }}>
        <Backdrop stops={BG} />
        <RingsScene
          names={names}
          headline={headline}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
          sfx={sfx}
        />
        <SceneBloom preview={preview} intensity={0.7} threshold={0.86} radius={0.5} />
      </StageCanvas>
    </div>
  )
}
