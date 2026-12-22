/**
 * Pháo hoa — đêm thành phố, pháo bắn lên có vệt đuôi, nổ nhiều kiểu (peony, willow, ring, heart),
 * màn kết: tia lửa tụ thành tên người nhận ở nửa trên màn hình → onReveal.
 * Toàn bộ tia lửa = 1 Points (1 draw call), mô phỏng CPU trên mảng Float32.
 */
import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { budget, isCoarsePointer, seededRandom, useDisposable, useTextPoints, useTimeline } from '../../stage/three-utils'
import { Backdrop, SceneBloom, rand, safeColor, useGlowPoints, useLatest, useRevealOnce } from './kit'
import { useSfx } from '../../stage/sfx'

const SKY = [
  [0, '#0D0920'],
  [0.5, '#1E1233'],
  [0.82, '#3E1B3B'],
  [1, '#6A2C44'],
]

const PALETTES = [
  ['#FFD9A0', '#FFF4DC'], // champagne
  ['#FF6F93', '#FFC4D3'], // hồng
  ['#FFAA7A', '#FFE3C4'], // đào
  ['#BFA0FF', '#F2E8FF'], // tím nhạt
  ['#FF5470', '#FFD3A3'], // đỏ hồng - vàng
]
const GOLD = ['#FFC46B', '#FFE7B8']
const TRAIL = new THREE.Color('#FFB979')

const toRGB = (hex) => new THREE.Color(hex)

const NORMAL_SHOW = [
  [0.2, 'peony'],
  [0.9, 'ring'],
  [1.6, 'willow'],
  [2.4, 'heart'],
  [2.8, 'peony'],
  [3.6, 'peony'],
  [4.3, 'ring'],
  [4.7, 'heart'],
  [5.5, 'willow'],
  [6.2, 'peony'],
]
const REDUCED_SHOW = [
  [0.4, 'peony'],
  [2.0, 'heart'],
  [3.6, 'willow'],
]

function Skyline() {
  const { geometries, windows } = useMemo(() => {
    const rnd = seededRandom(20241224)
    function layer(base, minH, maxH, collectWindows) {
      const s = new THREE.Shape()
      const pts = []
      let x = -24
      s.moveTo(x, base - 3)
      while (x < 24) {
        const w = 0.5 + rnd() * 1.3
        const h = minH + rnd() * (maxH - minH)
        s.lineTo(x, base + h)
        if (rnd() < 0.14) {
          s.lineTo(x + w / 2 - 0.07, base + h)
          s.lineTo(x + w / 2, base + h + 0.4 + rnd() * 0.6)
          s.lineTo(x + w / 2 + 0.07, base + h)
        }
        s.lineTo(x + w, base + h)
        if (collectWindows) {
          for (let wy = base + 0.35; wy < base + h - 0.2; wy += 0.32) {
            for (let wx = x + 0.15; wx < x + w - 0.1; wx += 0.22) {
              if (rnd() < 0.22) pts.push(wx, wy)
            }
          }
        }
        x += w
      }
      s.lineTo(x, base - 3)
      s.closePath()
      return { geo: new THREE.ShapeGeometry(s), pts }
    }
    const far = layer(-6.6, 1.6, 4.2, false)
    const near = layer(-7.4, 0.8, 3.0, true)
    return { geometries: [far.geo, near.geo], windows: near.pts }
  }, [])
  useDisposable(() => geometries, [geometries])

  const gp = useGlowPoints(windows.length / 2, { soft: 0.8 })
  useMemo(() => {
    const warm = [toRGB('#FFC98A'), toRGB('#FFE4B8'), toRGB('#FF9F7A')]
    for (let i = 0; i < gp.count; i += 1) {
      gp.pos.set([windows[i * 2], windows[i * 2 + 1], 0.52], i * 3)
      const c = warm[i % 3]
      gp.col.set([c.r * 0.8, c.g * 0.8, c.b * 0.8], i * 3)
      gp.size[i] = 0.09
      gp.alpha[i] = 0.35 + (i % 5) * 0.1
    }
    gp.update()
  }, [gp, windows])

  return (
    <group>
      <mesh geometry={geometries[0]} position={[0, 0, -3]}>
        <meshBasicMaterial color="#1C1130" />
      </mesh>
      <mesh geometry={geometries[1]} position={[0, 0, 0.5]}>
        <meshBasicMaterial color="#09060F" />
      </mesh>
      <points geometry={gp.geometry} material={gp.material} frustumCulled={false} />
    </group>
  )
}

function Stars({ count }) {
  const gp = useGlowPoints(count, { soft: 1.2 })
  const phase = useMemo(() => {
    const rnd = seededRandom(7)
    const ph = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      gp.pos.set([(rnd() - 0.5) * 60, -2 + rnd() * 18, -24], i * 3)
      gp.col.set([1, 0.92, 0.85], i * 3)
      gp.size[i] = 0.06 + rnd() * 0.1
      ph[i] = rnd() * 10
    }
    return ph
  }, [count, gp])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < count; i += 1) gp.alpha[i] = 0.35 + 0.3 * Math.sin(t * 0.8 + phase[i])
    gp.geometry.attributes.aAlpha.needsUpdate = true
  })
  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} />
}

function Show({ name, accent, started, preview, reducedMotion, onReveal }) {
  const { viewport } = useThree()
  const coarse = useMemo(isCoarsePointer, [])
  const total = budget({ desktop: 6500, mobile: 3800, preview: 1500 }, preview)
  const nameMax = budget({ desktop: 1700, mobile: 1100, preview: 500 }, preview)
  const density = (preview ? 0.35 : coarse ? 0.6 : 1) * (reducedMotion ? 0.7 : 1)
  const gp = useGlowPoints(total)
  const clock = useTimeline(started)
  const latest = useLatest({ viewport, started })
  const sfx = useSfx()
  // sfx: pan theo vị trí x trên màn hình (engine tự rate-limit khi nhiều pháo cùng lúc)
  const panOf = (x) => Math.max(-1, Math.min(1, x / (latest.current.viewport.width / 2))) * 0.8

  const nameWidth = Math.min(viewport.width * 0.84, 9)
  const nameText = useTextPoints(name, { count: nameMax, width: nameWidth, maxHeight: viewport.height * 0.22, depth: 0.3 })
  const nameRef = useLatest(nameText)

  const palettes = useMemo(
    () => [...PALETTES, [safeColor(accent, '#FF6F93'), '#FFF4DC']].map((p) => p.map(toRGB)),
    [accent],
  )
  const gold = useMemo(() => GOLD.map(toRGB), [])
  const rose = useMemo(() => toRGB('#FF7FA0'), [])

  const sim = useMemo(
    () => ({
      vel: new Float32Array(total * 3),
      life: new Float32Array(total),
      max: new Float32Array(total),
      base: new Float32Array(total * 3),
      bsize: new Float32Array(total),
      drag: new Float32Array(total),
      grav: new Float32Array(total),
      kind: new Uint8Array(total), // 0 tia thường, 1 willow (tắt chậm), 2 tên, 3 lóe sáng
      twinkle: new Uint8Array(total),
      cursor: 0,
      rockets: [],
      showIdx: 0,
      idleNext: 0.8,
      ambientNext: 0,
      nameAt: -1,
      revealAt: -1,
    }),
    [total],
  )

  function spawn(i, x, y, z, vx, vy, vz, life, c, size, drag, grav, kind, twinkle, intensity = 1.5) {
    gp.pos[i * 3] = x
    gp.pos[i * 3 + 1] = y
    gp.pos[i * 3 + 2] = z
    sim.vel[i * 3] = vx
    sim.vel[i * 3 + 1] = vy
    sim.vel[i * 3 + 2] = vz
    sim.life[i] = life
    sim.max[i] = life
    sim.base[i * 3] = c.r * intensity
    sim.base[i * 3 + 1] = c.g * intensity
    sim.base[i * 3 + 2] = c.b * intensity
    sim.bsize[i] = size
    sim.drag[i] = drag
    sim.grav[i] = grav
    sim.kind[i] = kind
    sim.twinkle[i] = twinkle ? 1 : 0
  }

  const alloc = () => {
    const i = nameMax + sim.cursor
    sim.cursor = (sim.cursor + 1) % (total - nameMax)
    return i
  }

  const tmpC = new THREE.Color()
  function mixColor(pal) {
    return tmpC.copy(pal[0]).lerp(pal[1], Math.random() * 0.6)
  }

  function burst(r) {
    const scale = Math.min(1, Math.max(0.5, latest.current.viewport.width / 12)) * r.scale
    const pal = r.palette
    const n = Math.round((r.type === 'willow' ? 120 : r.type === 'ring' ? 90 : 150) * density * r.scale)
    const intensity = r.dim ? 0.8 : 1.6
    // sfx: tiếng nổ (pháo xa/mờ thì nhỏ + tối hơn) + lách tách cho peony/willow
    sfx.play('firework_burst', { pan: panOf(r.x), volume: r.dim ? 0.3 : 0.55 + 0.35 * r.scale })
    if (!r.dim && r.type !== 'ring') sfx.play('crackle', { pan: panOf(r.x), volume: 0.45, delay: r.type === 'willow' ? 0.6 : 0.4 })
    // lóe sáng tâm
    spawn(alloc(), r.x, r.y, r.z, 0, 0, 0, 0.22, pal[1], 1.8 * scale, 0, 0, 3, false, intensity)

    if (r.type === 'ring') {
      const nrm = new THREE.Vector3(rand(-0.5, 0.5), rand(-0.5, 0.5), 1).normalize()
      const u = new THREE.Vector3(0, 1, 0).cross(nrm).normalize()
      const v = nrm.clone().cross(u)
      for (let k = 0; k < n; k += 1) {
        const a = (k / n) * Math.PI * 2
        const sp = 3.3 * scale
        const dx = (Math.cos(a) * u.x + Math.sin(a) * v.x) * sp
        const dy = (Math.cos(a) * u.y + Math.sin(a) * v.y) * sp
        const dz = (Math.cos(a) * u.z + Math.sin(a) * v.z) * sp
        spawn(alloc(), r.x, r.y, r.z, dx, dy, dz, rand(1.3, 1.6), mixColor(pal), 0.15 * scale, 1.2, 1.1, 0, false, intensity)
      }
      const inner = palettes[(palettes.indexOf(pal) + 2) % palettes.length]
      for (let k = 0; k < n / 3; k += 1) {
        const d = new THREE.Vector3().randomDirection().multiplyScalar(rand(1.0, 1.4) * scale)
        spawn(alloc(), r.x, r.y, r.z, d.x, d.y, d.z, rand(0.9, 1.2), mixColor(inner), 0.12 * scale, 1.4, 1, 0, true, intensity)
      }
      return
    }

    for (let k = 0; k < n; k += 1) {
      let dx
      let dy
      let dz
      if (r.type === 'heart') {
        const t = (k / n) * Math.PI * 2
        const s = Math.sin(t)
        const sp = 0.19 * scale
        dx = 16 * s * s * s * sp
        dy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * sp
        dz = rand(-0.2, 0.2)
      } else {
        const d = new THREE.Vector3().randomDirection()
        const sp = (r.type === 'willow' ? rand(2.4, 2.9) : rand(3.1, 3.5)) * scale
        dx = d.x * sp
        dy = d.y * sp
        dz = d.z * sp
      }
      if (r.type === 'willow') {
        spawn(alloc(), r.x, r.y, r.z, dx, dy, dz, rand(2.6, 3.2), mixColor(gold), 0.13 * scale, 1.7, 1.0, 1, false, intensity)
      } else if (r.type === 'heart') {
        spawn(alloc(), r.x, r.y, r.z, dx, dy, dz, rand(1.5, 1.8), mixColor(pal), 0.15 * scale, 1.25, 0.45, 0, false, intensity)
      } else {
        spawn(alloc(), r.x, r.y, r.z, dx, dy, dz, rand(1.3, 1.9), mixColor(pal), 0.15 * scale, 1.1, 1.3, 0, !reducedMotion && Math.random() < 0.3, intensity)
      }
    }
  }

  function nameBurst(r) {
    const pts = nameRef.current?.points
    if (!pts) return burst({ ...r, type: 'heart' })
    const left = -nameWidth / 2
    for (let k = 0; k < nameMax; k += 1) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(rand(2.5, 4.5))
      const t = (pts[k * 3] - left) / nameWidth
      tmpC.copy(rose).lerp(gold[1], Math.min(1, Math.max(0, t)))
      spawn(k, r.x, r.y, r.z, d.x, d.y, d.z, 1e9, tmpC, 0.12, 1.6, 0, 2, false, 1.7)
    }
    spawn(alloc(), r.x, r.y, r.z, 0, 0, 0, 0.3, gold[1], 3, 0, 0, 3, false, 2)
    sfx.play('firework_burst', { volume: 1 })
    sfx.play('sparkle', { delay: 0.5 })
  }

  function launch(type, { x, y, z = rand(-2.5, -0.5), fuse = rand(1.3, 1.6), scale = 1, dim = false, isName = false } = {}) {
    const { viewport: vp } = latest.current
    const startX = x ?? rand(-0.35, 0.35) * vp.width
    const targetY = y ?? rand(0.15, 0.36) * vp.height
    const g = 3.5
    const y0 = -vp.height / 2 - 0.5
    sfx.play('firework_launch', { pan: panOf(startX), volume: dim ? 0.25 : 0.6, rate: rand(0.9, 1.1) })
    sim.rockets.push({
      x: startX + rand(-0.6, 0.6),
      y: y0,
      z,
      vx: (-startX * 0.08) / fuse, // hơi chụm vào giữa
      vy: (targetY - y0) / fuse + 0.5 * g * fuse,
      vz: 0,
      fuse,
      type,
      scale,
      dim,
      isName,
      palette: palettes[Math.floor(Math.random() * palettes.length)],
    })
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const vp = latest.current.viewport

    // --- Kịch bản ---
    if (!latest.current.started) {
      if (time > sim.idleNext) {
        launch(['peony', 'ring', 'willow'][Math.floor(Math.random() * 3)], { z: rand(-9, -6), scale: 0.55, dim: true })
        sim.idleNext = time + rand(1.8, 3.2)
      }
    } else {
      const show = reducedMotion ? REDUCED_SHOW : NORMAL_SHOW
      const finaleAt = reducedMotion ? 5.0 : 7.1
      while (sim.showIdx < show.length && t >= show[sim.showIdx][0]) {
        launch(show[sim.showIdx][1])
        sim.showIdx += 1
      }
      if (sim.showIdx === show.length && t >= finaleAt) {
        sim.showIdx += 1
        launch('name', { x: 0, y: vp.height * 0.2, z: 0, fuse: 1.6, isName: true })
        if (!reducedMotion) {
          launch('willow', { x: -vp.width * 0.3, y: vp.height * 0.3, fuse: 1.4 })
          launch('willow', { x: vp.width * 0.3, y: vp.height * 0.3, fuse: 1.4 })
        }
      }
      if (sim.revealAt > 0 && t >= sim.revealAt) {
        sim.revealAt = -1
        sim.ambientNext = t + 1.5
        onReveal()
      }
      // Sau reveal: thỉnh thoảng một phát nhỏ ở hai bên trên cao
      if (sim.nameAt > 0 && sim.revealAt < 0 && t > sim.ambientNext) {
        const side = Math.random() < 0.5 ? -1 : 1
        launch(['peony', 'ring', 'heart'][Math.floor(Math.random() * 3)], {
          x: side * rand(0.22, 0.4) * vp.width,
          y: vp.height * rand(0.3, 0.4),
          z: rand(-5, -3),
          scale: 0.7,
        })
        sim.ambientNext = t + rand(reducedMotion ? 4 : 2.4, reducedMotion ? 6 : 3.8)
      }
    }

    // --- Rocket ---
    for (let k = sim.rockets.length - 1; k >= 0; k -= 1) {
      const r = sim.rockets[k]
      r.vy -= 3.5 * dt
      r.x += r.vx * dt
      r.y += r.vy * dt
      r.fuse -= dt
      const trailN = preview ? 1 : 2
      for (let q = 0; q < trailN; q += 1) {
        spawn(alloc(), r.x + rand(-0.03, 0.03), r.y - q * 0.04, r.z, rand(-0.15, 0.15), rand(-0.6, -0.2), 0, rand(0.35, 0.6), TRAIL, (r.dim ? 0.08 : 0.12) * r.scale, 2, 1.5, 0, false, r.dim ? 0.6 : 1.1)
      }
      if (r.fuse <= 0) {
        if (r.isName) {
          nameBurst(r)
          sim.nameAt = t
          sim.revealAt = t + 1.5
        } else burst(r)
        sim.rockets.splice(k, 1)
      }
    }

    // --- Tia lửa ---
    const { pos, col, size, alpha } = gp
    const pts = nameRef.current?.points
    const nameY = vp.height * 0.2
    const pull = 1 - Math.exp(-4 * dt)
    for (let i = 0; i < total; i += 1) {
      const life = sim.life[i]
      if (life <= 0) {
        if (alpha[i] !== 0) {
          alpha[i] = 0
          size[i] = 0
        }
        continue
      }
      const j = i * 3
      const kind = sim.kind[i]
      let b
      if (kind === 2) {
        const age = sim.max[i] - life
        if (age < 0.35 || !pts) {
          const dr = Math.exp(-sim.drag[i] * dt)
          sim.vel[j] *= dr
          sim.vel[j + 1] *= dr
          sim.vel[j + 2] *= dr
          pos[j] += sim.vel[j] * dt
          pos[j + 1] += sim.vel[j + 1] * dt
          pos[j + 2] += sim.vel[j + 2] * dt
        } else {
          pos[j] += (pts[j] - pos[j]) * pull
          pos[j + 1] += (pts[j + 1] + nameY - pos[j + 1]) * pull
          pos[j + 2] += (pts[j + 2] - pos[j + 2]) * pull
        }
        b = reducedMotion ? 0.95 : 0.8 + 0.3 * Math.sin(time * 4 + i * 1.7)
        size[i] = sim.bsize[i] * (age < 0.35 ? 1.4 : 1)
      } else {
        sim.life[i] = life - dt
        const dr = Math.exp(-sim.drag[i] * dt)
        sim.vel[j] *= dr
        sim.vel[j + 1] = sim.vel[j + 1] * dr - sim.grav[i] * dt
        sim.vel[j + 2] *= dr
        pos[j] += sim.vel[j] * dt
        pos[j + 1] += sim.vel[j + 1] * dt
        pos[j + 2] += sim.vel[j + 2] * dt
        const f = Math.max(0, sim.life[i] / sim.max[i])
        b = kind === 1 ? f ** 0.7 : kind === 3 ? f * f : f ** 1.4
        if (sim.twinkle[i] && f < 0.6 && Math.sin(time * 28 + i * 13) < 0) b *= 0.2
        size[i] = sim.bsize[i] * (kind === 3 ? f : 0.45 + 0.55 * f)
      }
      col[j] = sim.base[j] * b
      col[j + 1] = sim.base[j + 1] * b
      col[j + 2] = sim.base[j + 2] * b
      alpha[i] = 1
    }
    gp.update()
  })

  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} />
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#140C26' }}>
      <StageCanvas preview={preview} background="#140C26" camera={{ position: [0, 0, 16], fov: 50, near: 0.1, far: 120 }}>
        <Backdrop stops={SKY} />
        <Stars count={preview ? 60 : 160} />
        <Show
          name={name}
          accent={data.accent}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
        />
        <Skyline />
        <SceneBloom preview={preview} intensity={1.15} threshold={0.55} radius={0.6} />
      </StageCanvas>
    </div>
  )
}
