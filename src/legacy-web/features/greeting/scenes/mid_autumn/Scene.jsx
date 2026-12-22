/**
 * Trăng rằm & đèn ông sao — trăng tròn lớn (shader: vết mờ fbm, viền tối dần, bóng thỏ giã thuốc rất nhẹ),
 * mây trôi, sao lấp lánh, đèn lồng nhỏ bay lên xa xa, đèn ông sao giấy kính đỏ đung đưa trên cán tre.
 * Sau `started`: đèn ông sao xoay chậm, sáng rực và bay lên góc trái; bụi ánh trăng chảy từ trăng xuống,
 * headline + tên hiện ra dưới trăng → onReveal.
 */
import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import { budget, easeInOutCubic, easeOutCubic, lerp, progress, seededRandom, useDisposable, useTimeline } from '../../stage/three-utils'
import { Backdrop, SceneBloom, rand, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'
import { fitPlane, headlineOf, nameOf, useCues, useTitle } from '../tet_blossoms/festiveKit'

const CAM_Z = 10
const CAMERA = { position: [0, 0, CAM_Z], fov: 50, near: 0.1, far: 100 }
const BG = [
  [0, '#060B22'],
  [0.5, '#0F1A3C'],
  [0.85, '#1C2A50'],
  [1, '#27345E'],
]
const MOON_Z = -4
const T = { glow: 2.4, motes: 1.6, title: 2.8, reveal: 4.9 }
// Kích thước theo viewport ở z=0 → đổi sang mặt phẳng z
const atZ = (v, z) => (v * (CAM_Z - z)) / CAM_Z

const PLANE_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const MOON_FRAG = /* glsl */ `
uniform sampler2D uRabbit;
uniform float uGlow;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main() {
  vec2 p = (vUv - 0.5) * 2.0 * 1.7; // đĩa trăng bán kính 1, phần còn lại là quầng
  float d = length(p);
  float disk = smoothstep(1.0, 0.985, d);
  float maria = smoothstep(0.45, 0.75, fbm(p * 1.6 + 3.0));
  float grain = fbm(p * 9.0) * 0.08;
  float limb = 0.82 + 0.18 * sqrt(max(0.0, 1.0 - d * d));
  float rabbit = texture2D(uRabbit, p / 1.5 + 0.5).a;
  vec3 surf = mix(vec3(1.0, 0.95, 0.8), vec3(0.86, 0.8, 0.64), maria * 0.6) - grain;
  surf *= limb * (1.0 - rabbit * 0.12);
  surf *= 0.95 + 0.2 * uGlow;
  float o = max(d - 1.0, 0.0);
  float halo = (exp(-o * 3.5) * 0.38 + exp(-o * 0.9) * 0.14) * (0.85 + 0.4 * uGlow);
  vec3 haloCol = vec3(1.0, 0.9, 0.7);
  gl_FragColor = vec4(mix(haloCol, surf, disk), max(disk, halo * (1.0 - disk)));
  #include <colorspace_fragment>
}`

// Giấy kính đỏ: sáng ở tâm (đèn cầy bên trong), tối dần ra mũi sao, mặt nghiêng tối hơn
const STAR_VERT = /* glsl */ `
attribute float aShade;
varying float vShade;
varying vec3 vN;
void main() { vShade = aShade; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const STAR_FRAG = /* glsl */ `
uniform float uGlow;
uniform float uTime;
varying float vShade;
varying vec3 vN;
void main() {
  float flick = 1.0 + 0.06 * sin(uTime * 11.0) + 0.04 * sin(uTime * 17.0 + 1.3);
  vec3 deep = vec3(0.45, 0.03, 0.05);
  vec3 hot = vec3(1.0, 0.42, 0.18);
  vec3 c = mix(deep, hot, pow(vShade, 1.4)) * (0.7 + 0.3 * abs(vN.z));
  gl_FragColor = vec4(c * (0.9 + uGlow * 1.1) * flick, 1.0);
  #include <colorspace_fragment>
}`

/** Sao 5 cánh dạng 2 chóp (mặt trước/sau), không index → mặt phẳng như giấy dán khung tre. */
function starGeometry() {
  const rim = []
  for (let k = 0; k < 10; k += 1) {
    const a = Math.PI / 2 + (k * Math.PI) / 5
    const r = k % 2 ? 0.42 : 1
    rim.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  const pos = []
  const shade = []
  ;[0.34, -0.34].forEach((z) => {
    for (let k = 0; k < 10; k += 1) {
      const a = rim[k]
      const b = rim[(k + 1) % 10]
      const tri = z > 0 ? [[0, 0, z], [...a, 0], [...b, 0]] : [[0, 0, z], [...b, 0], [...a, 0]]
      tri.forEach((v, n) => {
        pos.push(...v)
        shade.push(n === 0 ? 1 : 0.15 + (Math.hypot(v[0], v[1]) < 0.5 ? 0.3 : 0))
      })
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 1))
  g.computeVertexNormals()
  const path = new THREE.CurvePath()
  for (let k = 0; k < 10; k += 1) {
    const a = rim[k]
    const b = rim[(k + 1) % 10]
    path.add(new THREE.LineCurve3(new THREE.Vector3(a[0], a[1], 0), new THREE.Vector3(b[0], b[1], 0)))
  }
  const frame = new THREE.TubeGeometry(path, 60, 0.03, 5, true)
  const ribs = []
  ;[0.34, -0.34].forEach((z) => rim.forEach((p, k) => k % 2 === 0 && ribs.push(0, 0, z, p[0], p[1], 0)))
  const rib = new THREE.BufferGeometry()
  rib.setAttribute('position', new THREE.Float32BufferAttribute(ribs, 3))
  return { star: g, frame, rib, tips: rim.filter((_, k) => k % 2 === 0), dispose: () => [g, frame, rib].forEach((x) => x.dispose()) }
}

function canvasTex(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Bóng thỏ ngồi giã thuốc bên cối — chỉ dùng kênh alpha, phủ rất nhẹ lên mặt trăng. */
const rabbitTexture = () =>
  canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = '#fff'
    const blob = (x, y, rx, ry, rot = 0) => {
      ctx.beginPath()
      ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
      ctx.fill()
    }
    blob(150, 160, 44, 38) // thân
    blob(112, 124, 24, 21) // đầu
    blob(104, 82, 7, 26, -0.25) // tai
    blob(120, 80, 7, 28, 0.12)
    blob(193, 176, 10, 10) // đuôi
    blob(118, 186, 16, 8) // chân
    ctx.fillRect(66, 170, 30, 26) // cối
    ctx.save()
    ctx.translate(98, 150)
    ctx.rotate(-0.6)
    ctx.fillRect(-3, -34, 6, 44) // chày
    ctx.restore()
  })

const cloudTexture = () =>
  canvasTex(256, 112, (ctx, W, H) => {
    const rnd = seededRandom(5)
    for (let i = 0; i < 26; i += 1) {
      const x = W * (0.15 + rnd() * 0.7)
      const y = H * (0.5 + (rnd() - 0.5) * 0.35)
      const r = 18 + rnd() * 30
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, 'rgba(255,255,255,0.32)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
  })

function StarLantern({ clock, started, reducedMotion, sfx, cue }) {
  const { viewport } = useThree()
  const geos = useDisposable(starGeometry, [])
  const mats = useDisposable(() => {
    const m = {
      star: new THREE.ShaderMaterial({ uniforms: { uGlow: { value: 0 }, uTime: { value: 0 } }, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG }),
      frame: new THREE.MeshBasicMaterial({ color: '#5A3A18' }),
      rib: new THREE.LineBasicMaterial({ color: '#4A2E12' }),
      tassel: new THREE.MeshBasicMaterial({ color: '#F5C04A' }),
      stick: new THREE.MeshBasicMaterial({ color: '#3B2A16' }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture || v?.isBufferGeometry) && v.dispose()) // không gọi lại chính m.dispose
    return m
  }, [])
  const glow = useGlowPoints(1, { soft: 2.2 })
  const root = useRef(null)
  const swing = useRef(null)
  const spin = useRef(null)
  const motion = reducedMotion ? 0 : 1

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const { width: vw, height: vh } = viewport
    const time = clock.idle
    const s = clock.t
    const size = Math.min(vw * 0.2, 1.05)
    const move = easeInOutCubic(progress(s, 0.2, 2.2))
    const hangX = lerp(-vw * 0.06, -vw * 0.22, move)
    const hangY = lerp(vh * 0.1, vh * 0.38, move)
    root.current.position.set(hangX, hangY, 0)
    root.current.scale.setScalar(size * lerp(1, 0.82, move))
    swing.current.rotation.z = Math.sin(time * 1.3) * (0.12 - 0.06 * move) * motion
    if (started) spin.current.rotation.y += dt * 0.7 * Math.min(1, s / 1.5) * (reducedMotion ? 0.4 : 1)
    else spin.current.rotation.y = Math.sin(time * 0.6) * 0.25 * motion
    const g = easeOutCubic(progress(s, 0, T.glow))
    mats.star.uniforms.uGlow.value = 0.25 + g * 0.75 + (started ? 0 : 0.08 * Math.sin(time * 2))
    mats.star.uniforms.uTime.value = time
    glow.pos.set([0, 0, 0.4], 0)
    glow.col.set([1.6, 0.6, 0.25], 0)
    glow.size[0] = 2.2 + g * 1.6
    glow.alpha[0] = 0.35 + g * 0.35
    glow.update()
    cue('chime', s, 0.3, () => sfx.play('chime', { volume: 0.55 }))
    cue('glow', s, 1.2, () => sfx.play('magic', { volume: 0.5 }))
  })

  return (
    <group ref={root}>
      {/* cán tre chéo lên phải, dây treo */}
      <mesh material={mats.stick} position={[1.6, 1.3, -0.1]} rotation-z={-0.95}>
        <cylinderGeometry args={[0.04, 0.05, 4.4, 6]} />
      </mesh>
      <group ref={swing}>
        <mesh material={mats.frame} position={[0, -0.25, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.5, 4]} />
        </mesh>
        <group ref={spin} position={[0, -1.5, 0]}>
          <mesh geometry={geos.star} material={mats.star} />
          <mesh geometry={geos.frame} material={mats.frame} />
          <lineSegments geometry={geos.rib} material={mats.rib} />
          {geos.tips.slice(1).map(([x, y]) => (
            <mesh key={`${x}`} material={mats.tassel} position={[x * 1.02, y - 0.2, 0]} rotation-x={Math.PI}>
              <coneGeometry args={[0.07, 0.42, 6]} />
            </mesh>
          ))}
          <points geometry={glow.geometry} material={glow.material} frustumCulled={false} />
        </group>
      </group>
    </group>
  )
}

function Sky({ clock, started, preview, reducedMotion }) {
  const { viewport } = useThree()
  const vp = useLatest(viewport)
  const nStars = budget({ desktop: 160, mobile: 100, preview: 45 }, preview)
  const nClouds = preview ? 3 : 6
  const nLanterns = Math.round(budget({ desktop: 18, mobile: 12, preview: 6 }, preview) * (reducedMotion ? 0.6 : 1))
  const stars = useGlowPoints(nStars, { soft: 1.2 })
  const halos = useGlowPoints(nLanterns, { soft: 2 })
  const tex = useDisposable(() => {
    const t = { rabbit: rabbitTexture(), cloud: cloudTexture() }
    t.dispose = () => {
      t.rabbit.dispose()
      t.cloud.dispose()
    }
    return t
  }, [])
  const mats = useDisposable(() => {
    const m = {
      moon: new THREE.ShaderMaterial({ uniforms: { uRabbit: { value: tex.rabbit }, uGlow: { value: 0 } }, vertexShader: PLANE_VERT, fragmentShader: MOON_FRAG, transparent: true, depthWrite: false }),
      cloud: new THREE.MeshBasicMaterial({ map: tex.cloud, color: '#9DB0D6', transparent: true, opacity: 0.55, depthWrite: false }),
      lantern: new THREE.MeshBasicMaterial({ toneMapped: false }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture || v?.isBufferGeometry) && v.dispose()) // không gọi lại chính m.dispose
    return m
  }, [tex])

  const sim = useMemo(() => {
    const rnd = seededRandom(21)
    const st = Array.from({ length: nStars }, () => ({ x: rnd() - 0.5, y: rnd() * 0.5 - 0.1, s: 0.03 + rnd() * 0.05, ph: rnd() * 6.28 }))
    const cl = Array.from({ length: nClouds }, (_, i) => ({ x: rnd() * 2 - 1, y: 0.05 + rnd() * 0.38, z: -1.2 - i * 0.45, v: 0.05 + rnd() * 0.08, w: 2.6 + rnd() * 1.8 }))
    const ln = Array.from({ length: nLanterns }, () => ({ x: rnd() - 0.5, y: rnd() * 1.2 - 0.6, z: -1.5 - rnd() * 5, v: 0.06 + rnd() * 0.06, ph: rnd() * 6.28, s: 0.1 + rnd() * 0.06 }))
    return { st, cl, ln }
  }, [nStars, nClouds, nLanterns])

  const moon = useRef(null)
  const clouds = useRef([])
  const lanterns = useRef(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  const colorsSet = useRef(false)

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const { width: vw, height: vh } = vp.current
    const time = clock.idle
    const mw = atZ(vw, MOON_Z)
    const mh = atZ(vh, MOON_Z)
    const R = Math.min(mw * 0.3, atZ(1.6, MOON_Z))
    moon.current.position.set(mw * 0.2, mh * 0.29, MOON_Z)
    moon.current.scale.setScalar(R * 2 * 1.7)
    mats.moon.uniforms.uGlow.value = started ? easeOutCubic(progress(clock.t, 0.5, 2.5)) : 0

    sim.st.forEach((p, i) => {
      stars.pos.set([p.x * atZ(vw, -8), p.y * atZ(vh, -8) + atZ(vh, -8) * 0.1, -8], i * 3)
      stars.col.set([1, 0.95, 0.85], i * 3)
      stars.size[i] = p.s * 1.8
      stars.alpha[i] = 0.35 + 0.35 * Math.sin(time * (reducedMotion ? 0.5 : 1.6) + p.ph)
    })
    stars.update()

    sim.cl.forEach((c, i) => {
      const m = clouds.current[i]
      if (!m) return
      const half = atZ(vw, c.z) / 2 + c.w
      c.x += (c.v * dt * (reducedMotion ? 0.4 : 1)) / half
      if (c.x > 1) c.x = -1
      m.position.set(c.x * half, c.y * atZ(vh, c.z), c.z)
      m.scale.set(c.w, c.w * 0.44, 1)
    })

    const m = lanterns.current
    if (!colorsSet.current) {
      const col = new THREE.Color()
      sim.ln.forEach((_, i) => m.setColorAt(i, col.set(i % 3 ? '#FF8A3D' : '#FFC24D').multiplyScalar(1.3)))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      colorsSet.current = true
    }
    sim.ln.forEach((l, i) => {
      const w = atZ(vw, l.z)
      const h = atZ(vh, l.z)
      l.y += (l.v * dt) / h
      if (l.y > 0.6) l.y = -0.6
      const x = l.x * w + Math.sin(time * 0.4 + l.ph) * 0.2
      const y = l.y * h
      o.position.set(x, y, l.z)
      o.scale.set(l.s, l.s * 0.85, l.s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      halos.pos.set([x, y, l.z], i * 3)
      halos.col.set([1, 0.55, 0.2], i * 3)
      halos.size[i] = l.s * 6
      halos.alpha[i] = 0.4 + 0.1 * Math.sin(time * 3 + l.ph)
    })
    m.instanceMatrix.needsUpdate = true
    halos.update()
  })

  return (
    <>
      <points geometry={stars.geometry} material={stars.material} frustumCulled={false} />
      <mesh ref={moon} material={mats.moon}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <instancedMesh args={[undefined, mats.lantern, nLanterns]} ref={lanterns} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
      </instancedMesh>
      <points geometry={halos.geometry} material={halos.material} frustumCulled={false} />
      {sim.cl.map((_, i) => (
        <mesh key={i} ref={(el) => { clouds.current[i] = el }} material={mats.cloud}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      ))}
    </>
  )
}

/** Bụi ánh trăng: từ trăng chảy theo đường cong xuống vùng tiêu đề rồi lấp lánh quanh chữ. */
function Motes({ count, clock }) {
  const { viewport } = useThree()
  const gp = useGlowPoints(count, { soft: 1.5 })
  const seeds = useMemo(() => Array.from({ length: count }, () => ({ d: rand(0, 1.2), ox: rand(-0.5, 0.5), oy: rand(-0.5, 0.5), arc: rand(0.4, 1.4), ph: rand(0, 6.28) })), [count])
  useFrame(() => {
    const { width: vw, height: vh } = viewport
    const s = clock.t
    const moonX = vw * 0.2 // trăng ở 20% bề rộng màn hình
    const moonY = vh * 0.29
    const tw = Math.min(vw * 0.86, 6)
    seeds.forEach((m, i) => {
      const p = easeInOutCubic(progress(s, T.motes + m.d, 1.8))
      const tx = m.ox * tw
      const ty = vh * 0.06 + m.oy * 1.1
      const x = lerp(moonX, tx, p) + Math.sin(p * Math.PI) * m.arc * 0.6
      const y = lerp(moonY, ty, p) + Math.sin(p * Math.PI) * m.arc * 0.3
      gp.pos.set([x, y, 0.6], i * 3)
      gp.col.set([1.4, 1.35, 1.1], i * 3)
      gp.size[i] = 0.07
      gp.alpha[i] = p > 0 ? (0.4 + 0.6 * Math.abs(Math.sin(clock.idle * 3 + m.ph))) * Math.min(1, p * 4) * (1 - progress(s, T.motes + 4 + m.d, 1.5) * 0.7) : 0
    })
    gp.update()
  })
  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} renderOrder={5} />
}

function MoonScene({ name, headline, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const K = reducedMotion ? 0.6 : 1
  const base = useTimeline(started)
  // reducedMotion: nén timeline reveal, giữ nhịp idle
  const clock = useMemo(() => ({ get t() { return base.t / K }, get idle() { return base.idle } }), [base, K])
  const cue = useCues()
  const title = useTitle({ headline, name, headlineColor: '#F3E3BC', nameColor: '#FFF8E8', glow: 'rgba(170,195,255,0.85)', blur: 26, shine: '#E8F0FF' })
  const titleRef = useRef(null)

  useFrame(() => {
    const { width: vw, height: vh } = viewport
    const s = clock.t
    const tm = titleRef.current
    tm.visible = Boolean(title.tex) && started
    if (title.tex) fitPlane(tm, title.tex.aspect, Math.min(vw * 0.86, 6), vh * 0.17)
    tm.position.set(0, vh * 0.06, 0.5)
    title.material.uniforms.uProgress.value = progress(s, T.title, 1.6)
    title.material.uniforms.uOpacity.value = progress(s, T.title - 0.2, 0.6)
    cue('bell', s, T.title, () => sfx.play('bell', { volume: 0.45 }))
    cue('reveal', s, T.reveal, onReveal)
  })

  return (
    <>
      <Sky clock={clock} started={started} preview={preview} reducedMotion={reducedMotion} />
      <StarLantern clock={clock} started={started} reducedMotion={reducedMotion} sfx={sfx} cue={cue} />
      <Motes count={budget({ desktop: 90, mobile: 60, preview: 30 }, preview)} clock={clock} />
      <mesh ref={titleRef} material={title.material} visible={false} renderOrder={10}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <SceneBloom preview={preview} intensity={0.8} threshold={0.82} radius={0.6} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  useSfxLoop('wind', started && !preview, { volume: 0.14 })
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#0F1A3C' }}>
      <StageCanvas preview={preview} background="#0F1A3C" camera={CAMERA}>
        <Backdrop stops={BG} />
        <MoonScene
          name={nameOf(data)}
          headline={headlineOf(data, 'Trung thu đoàn viên')}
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
