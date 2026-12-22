/**
 * Bóng bay — bóng nhựa bóng loáng (lathe hình giọt + nút, MeshPhysical clearcoat + RoomEnvironment,
 * 1 InstancedMesh) lững thững bay lên trời xanh có mây; dây của mọi quả là một LineSegments.
 * Sau `started`: một chùm bóng vọt lên hai bên, tên người nhận được đánh vần bằng bóng foil tròn
 * (mỗi quả một chữ, chữ vẽ canvas), dây tụ về một điểm như bó bóng → confetti + cheer → onReveal.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import { budget, clamp01, easeOutBack, easeOutCubic, progress, seededRandom, useDisposable, useTimeline } from '../../stage/three-utils'
import { Backdrop, Confetti, makeTextTexture, safeColor, useFontReady, useLatest, useRevealOnce } from '../fireworks/kit'
import { Clouds, headlineOf, placeText, useCloudTexture, useRoomEnvironment, useTextSprite } from '../wedding_rings/kit'

const BG = [
  [0, '#4FA8EA'],
  [0.55, '#A6DAF8'],
  [1, '#FFF0D8'],
]
const GLOSSY = ['#FF5468', '#FFB21E', '#7C5CFF', '#22BFA0', '#FF77B4', '#FF8A3D']
const FOIL = ['#F2C14E', '#EFA39A']
const CONFETTI = ['#FF5468', '#FFB21E', '#FFFFFF', '#7C5CFF', '#22BFA0', '#FF77B4']
const SEGS = 5 // đoạn mỗi sợi dây
const BOUQUET = new THREE.Vector3(0, -1.9, 0.4)

/** Bóng giọt nước + nút thắt dưới đáy, trục Y, bán kính 1 (đáy nút ở y ≈ -1.24). */
function makeBalloonGeometry(segments) {
  const pts = [new THREE.Vector2(0, -1.24), new THREE.Vector2(0.12, -1.24), new THREE.Vector2(0.05, -1.13)]
  for (let i = 1; i <= 24; i += 1) {
    const s = (i / 24) * Math.PI
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.sin(s) * (0.8 + (0.2 * s) / Math.PI)), -Math.cos(s) * 1.1))
  }
  pts[pts.length - 1].x = 0
  return new THREE.LatheGeometry(pts, segments)
}

/** Chia tên thành ≤ 2 hàng theo từ, sức chứa `cap` ký tự/hàng. Trả mảng hàng, mỗi hàng là mảng ký tự. */
function layoutRows(name, cap) {
  const words = name.normalize('NFC').split(/\s+/).filter(Boolean)
  const rows = []
  words.forEach((w) => {
    const last = rows[rows.length - 1]
    if (last && last.length + 1 + Array.from(w).length <= cap) last.push(' ', ...Array.from(w))
    else if (rows.length < 2) rows.push(Array.from(w))
    else last.push(' ', ...Array.from(w)) // shortcut: tên > 2 hàng dồn vào hàng 2 (bóng nhỏ lại), đủ cho tên người
  })
  return rows.length ? rows : [Array.from('Bạn')]
}

function BalloonScene({ name, headline, accent, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const clock = useTimeline(started, reducedMotion ? 1.4 : 1)
  useRoomEnvironment()
  const sfxRef = useLatest(sfx)
  const fontReady = useFontReady(name)

  const bgN = budget({ desktop: 24, mobile: 16, preview: 8 }, preview)
  const bunchN = preview ? 5 : 9
  const glossyN = bgN + bunchN

  /* Bố cục chữ theo bề rộng màn hình */
  const vw = viewport.width
  const letters = useMemo(() => {
    const cap = Math.max(5, Math.min(10, Math.floor((vw * 0.92) / 0.5)))
    const rows = layoutRows(name, cap)
    const out = []
    rows.forEach((row, ri) => {
      const spacing = Math.min(0.64, (vw * 0.92) / row.length)
      const y = rows.length === 1 ? 2.15 : ri === 0 ? 2.6 : 1.62
      row.forEach((ch, k) => {
        if (ch === ' ') return
        const x = (k - (row.length - 1) / 2) * spacing
        out.push({ ch, x, y: y - x * x * 0.05, r: Math.max(0.13, spacing * 0.46), foil: FOIL[out.length % FOIL.length] })
      })
    })
    const step = Math.min(0.13, 1.3 / out.length)
    out.forEach((l, i) => {
      l.delay = 0.15 + i * step
      l.ph = i * 1.3
    })
    return out
  }, [name, vw])
  const lastArrive = (letters[letters.length - 1]?.delay ?? 0) + 1.7
  const T_CHEER = lastArrive - 0.15
  const T_REVEAL = lastArrive + 1.1

  const cloudTex = useCloudTexture()
  const geos = useDisposable(() => {
    const g = {
      balloon: makeBalloonGeometry(preview ? 20 : 32),
      foil: new THREE.SphereGeometry(1, preview ? 24 : 36, preview ? 16 : 24),
      paper: new THREE.PlaneGeometry(0.07, 0.11),
      strings: new THREE.BufferGeometry(),
    }
    g.foil.scale(1, 1, 0.42)
    g.dispose = () => Object.values(g).forEach((v) => v?.isBufferGeometry && v.dispose())
    return g
  }, [preview])
  const stringN = glossyN + letters.length
  const stringPos = useMemo(() => {
    const arr = new Float32Array(stringN * SEGS * 2 * 3)
    const attr = new THREE.BufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage)
    geos.strings.setAttribute('position', attr)
    geos.strings.setDrawRange(0, stringN * SEGS * 2)
    return attr
  }, [geos, stringN])

  const mats = useDisposable(() => {
    const m = {
      glossy: new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.9 }),
      foils: FOIL.map((c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: 0.22, envMapIntensity: 1.5 })),
      string: new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.75 }),
      cloud: new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.92, depthWrite: false }),
      paper: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
    }
    m.dispose = () => {
      ;[m.glossy, m.string, m.cloud, m.paper, ...m.foils].forEach((x) => x.dispose())
    }
    return m
  }, [cloudTex])

  // Mỗi chữ một texture nhỏ (≤ ~20), tạo khi font sẵn sàng
  const letterMats = useDisposable(() => {
    const list = letters.map((l) => {
      const tex = fontReady
        ? makeTextTexture([{ text: l.ch, size: 150, color: '#FFFFFF' }], { pad: 24, glow: 'rgba(120,52,20,0.55)', blur: 10 })
        : null
      const mat = new THREE.MeshBasicMaterial({ map: tex?.texture ?? null, transparent: true, depthWrite: false, toneMapped: false })
      return { mat, tex, aspect: tex?.aspect ?? 1 }
    })
    list.dispose = () =>
      list.forEach((x) => {
        x.mat.dispose()
        x.tex?.dispose()
      })
    return list
  }, [letters, fontReady])

  const headSprite = useTextSprite([{ text: headline, size: 110, color: '#FFFFFF' }], { glow: 'rgba(20,70,130,0.45)', blur: 16 })

  const sim = useMemo(() => {
    const rand = seededRandom(`balloons:${name}`)
    const palette = [safeColor(accent, GLOSSY[0]), ...GLOSSY.slice(1)]
    const glossy = Array.from({ length: glossyN }, (_, i) => {
      const bunch = i >= bgN
      const side = i % 2 ? 1 : -1
      return {
        bunch,
        color: palette[i % palette.length],
        x: bunch ? side * (0.35 + rand() * 0.4) : (rand() - 0.5) * 12,
        y: bunch ? -5.5 - rand() * 1.5 : rand() * 13 - 6.5,
        z: bunch ? -1.2 - rand() * 1.4 : -8 + rand() * 5.5,
        // Đích của chùm bóng: men hai mép, chừa giữa cho chữ
        ty: 0.1 + (i - bgN) * 0.38 + rand() * 0.3,
        side,
        edge: rand(),
        v: 0.22 + rand() * 0.25,
        r: bunch ? 0.36 + rand() * 0.1 : 0.22 + rand() * 0.2,
        ph: rand() * 10,
        delay: 0.1 + (i - bgN) * 0.12,
      }
    })
    return {
      glossy,
      o: new THREE.Object3D(),
      knot: new THREE.Vector3(),
      end: new THREE.Vector3(),
      nextRub: 2 + rand() * 3,
      rose: false,
      cheered: false,
      revealed: false,
    }
  }, [glossyN, bgN, accent, name])

  const glossyRef = useRef(null)
  const letterRefs = useRef([])
  const headRef = useRef(null)
  const [burst, setBurst] = useState(false)

  useEffect(() => {
    const m = glossyRef.current
    if (!m) return
    const c = new THREE.Color()
    sim.glossy.forEach((b, i) => m.setColorAt(i, c.set(b.color)))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [sim])

  const writeString = (idx, knot, end, time, ph, sway) => {
    const a = stringPos.array
    let o = idx * SEGS * 6
    for (let j = 0; j < SEGS; j += 1) {
      for (let e = 0; e < 2; e += 1) {
        const f = (j + e) / SEGS
        const wob = Math.sin(time * 1.4 + ph + f * 3) * sway * f * (1 - f) * 4
        a[o] = knot.x + (end.x - knot.x) * f + wob
        a[o + 1] = knot.y + (end.y - knot.y) * f
        a[o + 2] = knot.z + (end.z - knot.z) * f
        o += 3
      }
    }
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const calm = reducedMotion ? 0.4 : 1
    const { o, knot, end } = sim
    const halfW = viewport.width / 2

    // Bóng nhựa: nền bay lên quấn vòng; chùm bóng chỉ hiện sau started
    const gm = glossyRef.current
    sim.glossy.forEach((b, i) => {
      let x
      let y
      let s = b.r
      if (!b.bunch) {
        b.y += b.v * dt * (reducedMotion ? 0.6 : 1)
        if (b.y > 7) {
          b.y = -7
          b.x = (Math.random() - 0.5) * 12
        }
        x = b.x + Math.sin(time * 0.45 + b.ph) * 0.3 * calm
        y = b.y
      } else {
        const k = started ? progress(t, b.delay, 2.4) : 0
        const rise = easeOutCubic(k)
        const tx = b.side * (halfW - 0.3 - b.edge * 0.45)
        x = THREE.MathUtils.lerp(b.x, tx, rise) + Math.sin(time * 0.6 + b.ph) * 0.08 * calm
        y = THREE.MathUtils.lerp(b.y, b.ty, rise) + Math.sin(time * 0.9 + b.ph) * 0.06 * rise
        if (!started) s = 0.0001
      }
      const rz = Math.sin(time * 0.7 + b.ph) * 0.12 * calm
      o.position.set(x, y, b.z)
      o.rotation.set(0, b.ph, rz)
      o.scale.setScalar(s)
      o.updateMatrix()
      gm.setMatrixAt(i, o.matrix)
      knot.set(x + Math.sin(rz) * 1.24 * s, y - Math.cos(rz) * 1.24 * s, b.z)
      end.set(knot.x - rz * 0.5, knot.y - (b.bunch ? 2.6 : 1.5), b.z)
      if (b.bunch && !started) end.copy(knot)
      writeString(i, knot, end, time, b.ph, 0.08 * calm)
    })
    gm.instanceMatrix.needsUpdate = true

    // Bóng chữ: vọt lên lần lượt, nảy nhẹ (easeOutBack) rồi lắc lư
    letters.forEach((l, i) => {
      const g = letterRefs.current[i]
      const k = started ? progress(t, l.delay, 1.6) : 0
      const rise = reducedMotion ? easeOutCubic(k) : easeOutBack(k, 1.25)
      const x = l.x + Math.sin(time * 0.8 + l.ph) * 0.03 * calm
      const y = THREE.MathUtils.lerp(-5 - (i % 3) * 0.4, l.y, rise) + Math.sin(time * 1.1 + l.ph) * 0.04 * calm * clamp01(k * 2)
      if (g) {
        g.visible = k > 0
        g.position.set(x, y, 0)
        g.rotation.set(0, Math.sin(time * 0.7 + l.ph) * 0.25 * calm, Math.sin(time * 0.9 + l.ph) * 0.06 * calm)
        g.scale.setScalar(l.r)
      }
      knot.set(x, y - l.r, 0)
      end.set(knot.x, knot.y - 2.2, knot.z).lerp(BOUQUET, clamp01(k * 1.3))
      if (k <= 0) end.copy(knot)
      writeString(glossyN + i, knot, end, time, l.ph, 0.04 * calm)
    })
    stringPos.needsUpdate = true

    // Âm thanh
    if (time > sim.nextRub) {
      sim.nextRub = time + 4 + Math.random() * 4
      sfxRef.current?.play('balloon_rub', { volume: 0.16, pan: (Math.random() - 0.5) * 1.2, rate: 0.9 + Math.random() * 0.3 })
    }
    if (started && t > 0.1 && !sim.rose) {
      sim.rose = true
      sfxRef.current?.play('whoosh', { volume: 0.35, rate: 1.2 })
    }
    if (started && t >= T_CHEER && !sim.cheered) {
      sim.cheered = true
      setBurst(true)
      sfxRef.current?.play('balloon_pop', { volume: 0.6 })
      sfxRef.current?.play('cheer', { volume: 0.5, delay: 0.12 })
    }

    const hf = started ? easeOutCubic(progress(t, 0.9, 1.2)) : 0
    const hd = headRef.current
    placeText(hd, headSprite, { width: Math.min(viewport.width * 0.9, 4.8), maxHeight: 0.6, opacity: hf })
    hd.position.set(0, 3.35 - (1 - hf) * 0.15, 0.3)

    if (started && t >= T_REVEAL && !sim.revealed) {
      sim.revealed = true
      onReveal()
    }
  })

  return (
    <>
      <hemisphereLight args={['#FFFFFF', '#BFD9F0', 0.9]} />
      <directionalLight position={[-3, 6, 5]} intensity={2.2} color="#FFF6E8" />
      <directionalLight position={[4, -2, 3]} intensity={0.5} color="#FFD9E8" />

      <Clouds clouds={preview ? 3 : 5} area={[-7, 7, 0.5, 4.8, -10]} material={mats.cloud} drift={0.09} seed={2} />
      <Clouds clouds={preview ? 2 : 4} area={[-6, 6, -4, -1.8, -6]} material={mats.cloud} drift={0.05} seed={8} />

      <lineSegments geometry={geos.strings} material={mats.string} frustumCulled={false} />
      <instancedMesh key={glossyN} ref={glossyRef} args={[geos.balloon, mats.glossy, glossyN]} frustumCulled={false} />

      {letters.map((l, i) => (
        <group
          key={`${l.ch}${i}`}
          ref={(el) => {
            letterRefs.current[i] = el
          }}
          visible={false}
        >
          <mesh geometry={geos.foil} material={mats.foils[i % mats.foils.length]} />
          <mesh
            material={letterMats[i]?.mat}
            position={[0, 0.02, 0.44]}
            scale={[2.3 * (letterMats[i]?.aspect ?? 1), 2.3, 1]}
            visible={Boolean(letterMats[i]?.tex)}
          >
            <planeGeometry args={[1, 1]} />
          </mesh>
        </group>
      ))}

      <mesh ref={headRef} material={headSprite.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      <Confetti
        geometry={geos.paper}
        material={mats.paper}
        count={Math.round(budget({ desktop: 160, mobile: 100, preview: 40 }, preview) * (reducedMotion ? 0.5 : 1))}
        active={burst}
        origin={[0, 2.2, -0.6]}
        colors={CONFETTI}
        power={reducedMotion ? 0.6 : 0.9}
        spread={1.4}
        floorY={-4.5}
      />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const name = String(data.recipientName || '').trim() || 'Bạn'
  const headline = headlineOf(data, 'Chúc mừng bạn')
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#A6DAF8' }}>
      <StageCanvas preview={preview} background="#A6DAF8" camera={{ position: [0, 0, 9], fov: 45, near: 0.1, far: 60 }}>
        <Backdrop stops={BG} />
        <BalloonScene
          name={name}
          headline={headline}
          accent={data.accent}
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
