/**
 * Bánh kem thổi nến — bánh 2 tầng kem chảy, nến sọc với lửa shader lập loè trong phòng ấm.
 * Sau `started`: lời nhắc "Thổi vào micro hoặc chạm để thổi nến". Micro CHỈ xin quyền sau khi
 * bấm nút, tắt track ngay khi thổi xong / lỗi / hết giờ / unmount. Tắt nến → khói, đèn phòng
 * sáng lên, confetti + "Chúc mừng sinh nhật {tên}" → onReveal.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { budget, easeOutBack, easeOutCubic, progress, seededRandom, useDisposable, useTimeline } from '../../stage/three-utils'
import {
  Backdrop,
  Confetti,
  SceneBloom,
  makeTextTexture,
  overlayDock,
  pillButton,
  rand,
  useFontReady,
  useGlowPoints,
  useLatest,
  useRevealOnce,
} from '../fireworks/kit'
import { useSfx } from '../../stage/sfx'

const BG = [
  [0, '#170B0E'],
  [0.6, '#33171B'],
  [1, '#4A2424'],
]
const CONFETTI = ['#FFE3B0', '#FF8FA8', '#FFFFFF', '#F7B267', '#B9A2FF', '#8FD3C1']
const CANDLES = 5
const TIERS = [
  { y0: -1.26, h: 0.85, r: 1.25, body: '#FFF1E2', drip: '#C2335A', drips: 26 },
  { y0: -0.41, h: 0.65, r: 0.85, body: '#F4BCC6', drip: '#FFF6EC', drips: 18 },
]
const CANDLE_BASE = 0.27
const CANDLE_H = 0.55
const FLAME_Y = CANDLE_BASE + CANDLE_H + 0.04
const TOTAL_WIDTH = 3.3 // đường kính đĩa, dùng để lùi camera trên màn dọc

const FLAME_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const FLAME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uPhase;
uniform float uOut;
uniform float uWind;
varying vec2 vUv;
void main() {
  float t = uTime + uPhase;
  float h = max(0.02, 1.0 - uOut);
  float y = vUv.y / h;
  if (y > 1.0) discard;
  float flick = 0.05 * sin(t * 13.0) + 0.035 * sin(t * 23.0 + 1.3);
  float x = (vUv.x - 0.5) * 2.0 - (uWind * 0.7 + flick) * y * y;
  float w = y < 0.32 ? sqrt(max(0.0, 0.1024 - (y - 0.32) * (y - 0.32))) / 0.32 : pow(max(0.0, 1.0 - (y - 0.32) / 0.68), 0.85);
  w *= 0.62 * (1.0 - uOut * 0.5);
  float d = abs(x) / max(w, 0.001);
  if (d > 1.0) discard;
  float edge = smoothstep(1.0, 0.45, d);
  float core = smoothstep(0.85, 0.1, d) * smoothstep(0.95, 0.25, y);
  vec3 col = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.9, 0.62), core);
  col = mix(col, vec3(0.35, 0.45, 1.0), smoothstep(0.14, 0.0, y) * 0.6);
  gl_FragColor = vec4(col * 2.4, edge * (1.0 - uOut));
}`

function stripeTexture() {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#FFF6EC'
  ctx.fillRect(0, 0, 64, 256)
  ctx.strokeStyle = '#E8738F'
  ctx.lineWidth = 14
  for (let y = -64; y < 320; y += 44) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(64, y + 40)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

const candlePos = Array.from({ length: CANDLES }, (_, i) => {
  const a = (i / CANDLES) * Math.PI * 2 + Math.PI / 2
  return [Math.cos(a) * 0.5, Math.sin(a) * 0.5]
})
// Thứ tự tắt: trái → phải như có gió thổi qua
const blowOrder = candlePos.map((_, i) => i).sort((a, b) => candlePos[a][0] - candlePos[b][0])

function Cake({ name, headline, started, preview, reducedMotion, blown, level, onReveal }) {
  const clock = useTimeline(started)
  const sfx = useSfx()
  const live = useLatest({ blown })
  const fontReady = useFontReady(`${headline} ${name}`)
  const title = useDisposable(
    () =>
      fontReady
        ? makeTextTexture(
            [
              { text: headline, size: 96, color: '#FFE9C7' },
              { text: name, size: 150, color: '#FFF3E2' },
            ],
            { glow: 'rgba(255,165,90,0.8)', blur: 20 },
          )
        : null,
    [fontReady, headline, name],
  )

  const res = useDisposable(() => {
    const stripes = stripeTexture()
    const flameGeo = new THREE.PlaneGeometry(0.2, 0.4)
    flameGeo.translate(0, 0.2, 0)
    const r = {
      stripes,
      flameGeo,
      drip: new THREE.CapsuleGeometry(0.05, 0.25, 4, 8),
      bead: new THREE.SphereGeometry(1, 14, 10),
      paper: new THREE.PlaneGeometry(0.07, 0.12),
      paperMat: new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
      candleMat: new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.5 }),
      beadMat: new THREE.MeshStandardMaterial({ roughness: 0.35 }),
      dripMats: TIERS.map((t) => new THREE.MeshStandardMaterial({ color: t.drip, roughness: 0.28 })),
      titleMat: new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
      flames: candlePos.map(
        (_, i) =>
          new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uPhase: { value: i * 1.7 }, uOut: { value: 0 }, uWind: { value: 0 } },
            vertexShader: FLAME_VERT,
            fragmentShader: FLAME_FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
      ),
    }
    r.dispose = () =>
      Object.values(r)
        .flat()
        .forEach((v) => (v?.isMaterial || v?.isTexture || v?.isBufferGeometry) && v.dispose())
    return r
  }, [])

  // Kem chảy + hoa kem + dâu: tính ma trận một lần
  const decor = useMemo(() => {
    const rnd = seededRandom(5)
    const o = new THREE.Object3D()
    const drips = TIERS.map((tier) => {
      const list = []
      for (let i = 0; i < tier.drips; i += 1) {
        const a = (i / tier.drips) * Math.PI * 2 + rnd() * 0.12
        const len = 0.16 + rnd() * (tier.h * 0.5)
        o.position.set(Math.cos(a) * (tier.r + 0.005), tier.y0 + tier.h - len / 2 + 0.03, Math.sin(a) * (tier.r + 0.005))
        o.rotation.set(0, 0, 0)
        o.scale.set(1, len / 0.35, 0.85)
        o.updateMatrix()
        list.push(o.matrix.clone())
      }
      return list
    })
    const beads = []
    const top0 = TIERS[0].y0 + TIERS[0].h
    for (let i = 0; i < 20; i += 1) {
      const a = (i / 20) * Math.PI * 2
      beads.push({ p: [Math.cos(a) * 1.07, top0 + 0.05, Math.sin(a) * 1.07], s: [0.1, 0.075, 0.1], c: '#FFF6EC' })
    }
    const top1 = TIERS[1].y0 + TIERS[1].h
    for (let i = 0; i < CANDLES; i += 1) {
      const a = ((i + 0.5) / CANDLES) * Math.PI * 2 + Math.PI / 2
      beads.push({ p: [Math.cos(a) * 0.66, top1 + 0.05, Math.sin(a) * 0.66], s: [0.075, 0.07, 0.075], c: '#B0123A' })
    }
    beads.push({ p: [0, top1 + 0.06, 0], s: [0.11, 0.08, 0.11], c: '#FFF6EC' })
    return { drips, beads, o }
  }, [])

  const dripRefs = useRef([])
  const beadRef = useRef(null)
  useEffect(() => {
    decor.drips.forEach((list, k) => {
      const m = dripRefs.current[k]
      if (!m) return
      list.forEach((mat, i) => m.setMatrixAt(i, mat))
      m.instanceMatrix.needsUpdate = true
    })
    const b = beadRef.current
    const c = new THREE.Color()
    decor.beads.forEach((bd, i) => {
      decor.o.position.set(...bd.p)
      decor.o.scale.set(...bd.s)
      decor.o.updateMatrix()
      b.setMatrixAt(i, decor.o.matrix)
      b.setColorAt(i, c.set(bd.c))
    })
    b.instanceMatrix.needsUpdate = true
    if (b.instanceColor) b.instanceColor.needsUpdate = true
  }, [decor, res])

  // Hào quang lửa (additive) + khói (normal blending) + bokeh nền
  const halo = useGlowPoints(CANDLES, { soft: 2 })
  const smokeN = budget({ desktop: 220, mobile: 150, preview: 60 }, preview)
  const smoke = useGlowPoints(smokeN, { additive: false, soft: 1 })
  const bokehN = preview ? 12 : 28
  const bokeh = useGlowPoints(bokehN, { soft: 0.9 })
  const sim = useMemo(() => {
    const rnd = seededRandom(9)
    const warm = ['#FFC48A', '#FF9FB0', '#FFE0B0'].map((h) => new THREE.Color(h))
    for (let i = 0; i < bokehN; i += 1) {
      bokeh.pos.set([(rnd() - 0.5) * 16, -1 + rnd() * 6, -7 - rnd() * 5], i * 3)
      const c = warm[i % 3]
      bokeh.col.set([c.r, c.g, c.b], i * 3)
      bokeh.size[i] = 0.8 + rnd() * 1.2
      bokeh.alpha[i] = 0.12 + rnd() * 0.18
    }
    bokeh.update()
    const hc = new THREE.Color('#FFB060')
    for (let i = 0; i < CANDLES; i += 1) {
      halo.pos.set([candlePos[i][0], FLAME_Y + 0.12, candlePos[i][1]], i * 3)
      halo.col.set([hc.r, hc.g, hc.b], i * 3)
    }
    const sc = new THREE.Color('#D9CFCA')
    for (let i = 0; i < smokeN; i += 1) smoke.col.set([sc.r, sc.g, sc.b], i * 3)
    return {
      blowAt: -1,
      cursor: 0,
      vel: new Float32Array(smokeN * 3),
      life: new Float32Array(smokeN),
      max: new Float32Array(smokeN),
      revealed: false,
      sndOut: new Uint8Array(CANDLES), // sfx: nến nào đã phát tiếng tắt
      cheered: false,
      look: new THREE.Vector3(0, -0.2, 0),
      target: new THREE.Vector3(0, 2, 0),
    }
  }, [bokeh, bokehN, halo, smoke, smokeN])

  const flameRefs = useRef([])
  const titleRef = useRef(null)
  const lightRef = useRef(null)
  const hemiRef = useRef(null)
  const keyRef = useRef(null)
  const [burst, setBurst] = useState(false)
  const confettiN = Math.round(budget({ desktop: 200, mobile: 120, preview: 50 }, preview) * (reducedMotion ? 0.5 : 1))

  useFrame((state, delta) => {
    const { camera, size } = state
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle

    if (started && live.current.blown && sim.blowAt < 0) {
      sim.blowAt = t
      sfx.play('candle_blow')
    }
    const b = sim.blowAt < 0 ? -1 : t - sim.blowAt

    // Lửa
    const wind = Math.min(1, level.current) * (reducedMotion ? 0.4 : 1)
    let lit = 0
    blowOrder.forEach((ci, k) => {
      const m = res.flames[ci]
      const at = reducedMotion ? 0 : k * 0.12
      const out = b < 0 ? 0 : easeOutCubic(progress(b, at, 0.35))
      m.uniforms.uTime.value = time
      m.uniforms.uOut.value = out
      m.uniforms.uWind.value = b < 0 ? wind + Math.sin(time * 0.7 + ci) * 0.08 : 1.2
      lit += 1 - out
      if (b >= at + 0.05 && !sim.sndOut[ci]) {
        sim.sndOut[ci] = 1
        sfx.play('flame_out', { pan: candlePos[ci][0] * 1.4, volume: 0.6, rate: rand(0.9, 1.15) })
      }
      const f = flameRefs.current[ci]
      if (f) f.rotation.y = Math.atan2(camera.position.x - candlePos[ci][0], camera.position.z - candlePos[ci][1])
      halo.size[ci] = 0.9 + 0.08 * Math.sin(time * 11 + ci)
      halo.alpha[ci] = 0.5 * (1 - out)
      // Khói từ bấc sau khi tắt
      if (b >= at + 0.15 && b < at + 1.6 && Math.random() < (preview ? 0.35 : 0.7)) {
        const i = sim.cursor
        sim.cursor = (sim.cursor + 1) % smokeN
        smoke.pos.set([candlePos[ci][0], FLAME_Y, candlePos[ci][1]], i * 3)
        sim.vel.set([rand(-0.05, 0.05) + 0.12, rand(0.45, 0.7), rand(-0.05, 0.05)], i * 3)
        sim.life[i] = rand(1.6, 2.3)
        sim.max[i] = sim.life[i]
      }
    })
    halo.update()
    for (let i = 0; i < smokeN; i += 1) {
      if (sim.life[i] <= 0) {
        smoke.alpha[i] = 0
        continue
      }
      sim.life[i] -= dt
      const f = Math.max(0, sim.life[i] / sim.max[i])
      const j = i * 3
      smoke.pos[j] += (sim.vel[j] + Math.sin(time * 2.2 + i) * 0.12) * dt
      smoke.pos[j + 1] += sim.vel[j + 1] * dt
      smoke.pos[j + 2] += sim.vel[j + 2] * dt
      smoke.size[i] = 0.08 + (1 - f) * 0.5
      smoke.alpha[i] = 0.3 * f * Math.min(1, (1 - f) * 6)
    }
    smoke.update()

    // Ánh nến → đèn phòng
    const room = b < 0 ? 0 : easeOutCubic(progress(b, 0.7, 1.0))
    if (lightRef.current) lightRef.current.intensity = (lit / CANDLES) * (5 + Math.sin(time * 9) * 0.5 + Math.sin(time * 17) * 0.3)
    if (hemiRef.current) hemiRef.current.intensity = 0.45 + room * 0.85
    if (keyRef.current) keyRef.current.intensity = 0.5 + room * 1.4

    // Bokeh trôi chậm
    for (let i = 0; i < bokehN; i += 1) bokeh.pos[i * 3] += Math.sin(time * 0.1 + i) * 0.002
    bokeh.geometry.attributes.position.needsUpdate = true

    // Camera: lùi lại trên màn dọc cho vừa bánh; sau khi thổi thì ngước lên
    const aspect = size.width / Math.max(1, size.height)
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const dist = Math.max(6.4, TOTAL_WIDTH / aspect / (2 * tanHalf))
    const tilt = b < 0 ? 0 : easeOutCubic(progress(b, 0.8, reducedMotion ? 1.4 : 2))
    camera.position.set(0, 1.4 + tilt * 0.8, dist)
    sim.look.set(0, -0.2 + tilt * 1.3, 0)
    camera.lookAt(sim.look)

    // Chữ chúc mừng
    const tm = res.titleMat
    const tex = title?.texture ?? null
    if (tm.map !== tex) {
      tm.map = tex
      tm.needsUpdate = true
    }
    const show = b < 0 ? 0 : progress(b, 1.0, 0.9)
    tm.opacity = show
    const tr = titleRef.current
    if (tr) {
      tr.visible = show > 0 && Boolean(title)
      if (title) {
        const vp = state.viewport.getCurrentViewport(camera, sim.target)
        const w = Math.min(vp.width * 0.88, 5.4)
        const s = reducedMotion ? 1 : Math.max(0.001, easeOutBack(show))
        tr.scale.set(w * s, (w / title.aspect) * s, 1)
      }
    }

    if (b >= 0.9 && !burst) setBurst(true)
    if (b >= 0.9 && !sim.cheered) {
      sim.cheered = true
      sfx.play('cheer', { volume: 0.7 })
      sfx.play('pop', { volume: 0.5, delay: 0.05 })
    }
    if (b >= 2.2 && !sim.revealed) {
      sim.revealed = true
      onReveal()
    }
  })

  return (
    <>
      <hemisphereLight ref={hemiRef} args={['#FFE6D6', '#2A1210', 0.45]} />
      <directionalLight ref={keyRef} position={[2, 4, 3]} intensity={0.5} color="#FFE9D6" />
      <pointLight ref={lightRef} position={[0, 1.3, 0.2]} color="#FFB56B" intensity={5} distance={7} decay={2} />

      {/* Bàn + đĩa */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -1.35, 0]}>
        <circleGeometry args={[14, 48]} />
        <meshStandardMaterial color="#3B1E1E" roughness={0.95} />
      </mesh>
      <mesh position={[0, -1.3, 0]}>
        <cylinderGeometry args={[1.62, 1.5, 0.08, 64]} />
        <meshStandardMaterial color="#FAF3EE" roughness={0.4} />
      </mesh>

      {TIERS.map((tier, k) => (
        <group key={k}>
          <mesh position={[0, tier.y0 + tier.h / 2, 0]}>
            <cylinderGeometry args={[tier.r, tier.r, tier.h, 64]} />
            <meshStandardMaterial color={tier.body} roughness={0.6} />
          </mesh>
          <mesh position={[0, tier.y0 + tier.h + 0.01, 0]} material={res.dripMats[k]}>
            <cylinderGeometry args={[tier.r + 0.03, tier.r + 0.03, 0.07, 64]} />
          </mesh>
          <instancedMesh
            ref={(el) => {
              dripRefs.current[k] = el
            }}
            args={[res.drip, res.dripMats[k], tier.drips]}
          />
        </group>
      ))}
      <instancedMesh ref={beadRef} args={[res.bead, res.beadMat, decor.beads.length]} />

      {candlePos.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, CANDLE_BASE + CANDLE_H / 2, 0]} material={res.candleMat}>
            <cylinderGeometry args={[0.045, 0.045, CANDLE_H, 16]} />
          </mesh>
          <mesh position={[0, CANDLE_BASE + CANDLE_H + 0.03, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.06, 6]} />
            <meshBasicMaterial color="#2A1A14" />
          </mesh>
          <mesh
            ref={(el) => {
              flameRefs.current[i] = el
            }}
            geometry={res.flameGeo}
            material={res.flames[i]}
            position={[0, FLAME_Y - 0.02, 0]}
            renderOrder={2}
          />
        </group>
      ))}

      <points geometry={halo.geometry} material={halo.material} frustumCulled={false} renderOrder={3} />
      <points geometry={smoke.geometry} material={smoke.material} frustumCulled={false} renderOrder={4} />
      <points geometry={bokeh.geometry} material={bokeh.material} frustumCulled={false} />

      <mesh ref={titleRef} position={[0, 2.05, 0.4]} material={res.titleMat} visible={false} renderOrder={5}>
        <planeGeometry args={[1, 1]} />
      </mesh>

      <Confetti geometry={res.paper} material={res.paperMat} count={confettiN} active={burst} origin={[0, 0.4, 0]} colors={CONFETTI} power={0.9} floorY={-1.3} />
    </>
  )
}

/** Micro: chỉ mở sau khi người xem bấm nút; luôn tắt track khi xong. */
function useBlowDetector(onBlow) {
  const level = useRef(0)
  const mic = useRef(null)
  const alive = useRef(true)
  const [status, setStatus] = useState('off') // off | asking | listening
  const [note, setNote] = useState('')

  const stop = useCallback(() => {
    const m = mic.current
    mic.current = null
    level.current = 0
    if (!m) return
    cancelAnimationFrame(m.raf)
    m.stream?.getTracks().forEach((track) => track.stop())
    m.ctx?.close?.().catch(() => {})
  }, [])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      stop()
    }
  }, [stop])

  const start = useCallback(async () => {
    if (mic.current) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setNote('Trình duyệt này không dùng được micro. Chạm vào bánh để thổi nến nhé.')
      return
    }
    setNote('')
    setStatus('asking')
    const m = { stream: null, ctx: null, raf: 0 }
    mic.current = m
    try {
      // Tạo AudioContext ngay trong cú chạm (iOS Safari chỉ cho resume trong user gesture)
      const Ctx = window.AudioContext || window.webkitAudioContext
      m.ctx = new Ctx()
      m.ctx.resume?.().catch(() => {})
      m.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      if (!alive.current || mic.current !== m) {
        m.stream.getTracks().forEach((track) => track.stop())
        return
      }
      await m.ctx.resume?.()
      const analyser = m.ctx.createAnalyser()
      analyser.fftSize = 1024
      m.ctx.createMediaStreamSource(m.stream).connect(analyser)
      const buf = new Uint8Array(analyser.fftSize)
      const since = performance.now()
      let loud = 0
      setStatus('listening')
      const tick = () => {
        if (mic.current !== m) return
        analyser.getByteTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i += 1) {
          const v = (buf[i] - 128) / 128
          sum += v * v
        }
        const rms = Math.sqrt(sum / buf.length)
        level.current = Math.min(1, rms * 4)
        // Tiếng thổi = ồn rộng dải, to và kéo dài ~130ms
        loud = rms > 0.15 ? loud + 1 : Math.max(0, loud - 1)
        if (loud > 8) {
          stop()
          setStatus('off')
          onBlow()
          return
        }
        if (performance.now() - since > 20000) {
          stop()
          setStatus('off')
          setNote('Chưa nghe thấy tiếng thổi. Chạm vào bánh để thổi nến nhé.')
          return
        }
        m.raf = requestAnimationFrame(tick)
      }
      tick()
    } catch {
      stop()
      if (!alive.current) return
      setStatus('off')
      setNote('Không mở được micro. Chạm vào bánh để thổi nến nhé.')
    }
  }, [onBlow, stop])

  return { level, status, note, start, stop }
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const name = String(data.recipientName || '').trim() || 'bạn'
  const live = started || preview
  const [blown, setBlown] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const blow = useCallback(() => setBlown(true), [])
  const mic = useBlowDetector(blow)
  const { stop } = mic

  useEffect(() => {
    if (blown) stop()
  }, [blown, stop])

  useEffect(() => {
    if (!preview) return undefined
    const timer = setTimeout(blow, 2500)
    return () => clearTimeout(timer)
  }, [preview, blow])

  const onRevealOnce = useCallback(() => {
    setRevealed(true)
    reveal()
  }, [reveal])

  const showPrompt = !preview && started && !blown && !revealed

  return (
    <div
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#2A1316' }}
      onPointerDown={() => {
        if (live && !blown) blow()
      }}
    >
      <StageCanvas preview={preview} background="#2A1316" camera={{ position: [0, 1.4, 6.4], fov: 42, near: 0.1, far: 60 }}>
        <Backdrop stops={BG} />
        <Cake
          name={name}
          headline={data.occasion?.headline || 'Chúc mừng sinh nhật'}
          started={live}
          preview={preview}
          reducedMotion={reducedMotion}
          blown={blown}
          level={mic.level}
          onReveal={onRevealOnce}
        />
        <SceneBloom preview={preview} intensity={0.9} threshold={0.8} radius={0.5} />
      </StageCanvas>
      {showPrompt ? (
        <div style={overlayDock} onPointerDown={(e) => e.stopPropagation()}>
          <p style={{ margin: 0, fontSize: 17, fontWeight: 600, lineHeight: 1.35, textShadow: '0 2px 12px rgba(0,0,0,0.5)' }}>
            Thổi vào micro hoặc chạm để thổi nến
          </p>
          {mic.note ? (
            <p role="status" style={{ margin: 0, fontSize: 13, opacity: 0.85, maxWidth: 320 }}>
              {mic.note}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" style={pillButton} onClick={mic.start} disabled={mic.status !== 'off'} aria-live="polite">
              {mic.status === 'asking' ? 'Đang mở micro…' : mic.status === 'listening' ? 'Đang nghe, thổi mạnh nào' : 'Dùng micro'}
            </button>
            <button type="button" style={{ ...pillButton, background: 'rgba(255, 214, 170, 0.28)' }} onClick={blow}>
              Chạm để thổi
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
