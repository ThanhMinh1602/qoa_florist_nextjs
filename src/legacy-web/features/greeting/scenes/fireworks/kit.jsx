/**
 * Helper dùng chung cho 4 scene fireworks / lanterns / giftbox / cake.
 * Bổ sung cho stage/three-utils.js (không sửa file đó): điểm sáng shader, nền gradient,
 * texture chữ, confetti, bloom, reveal-một-lần, style nút DOM.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { isCoarsePointer, useDisposable } from '../../stage/three-utils'

export const HAND_FONT = '"Dancing Script", "Segoe Script", cursive'
export const UI_FONT = 'var(--font-be-vietnam), var(--font-inter), system-ui, sans-serif'

export const rand = (a, b) => a + Math.random() * (b - a)

/** Màu accent hợp lệ (#rgb / #rrggbb) hoặc fallback. */
export function safeColor(value, fallback) {
  return typeof value === 'string' && /^#([0-9a-f]{3}){1,2}$/i.test(value.trim()) ? value.trim() : fallback
}

/** Gọi onReveal đúng một lần dù useFrame gọi nhiều lần. */
export function useRevealOnce(onReveal) {
  const done = useRef(false)
  const cb = useRef(onReveal)
  useEffect(() => {
    cb.current = onReveal
  })
  return useCallback(() => {
    if (done.current) return
    done.current = true
    cb.current?.()
  }, [])
}

/** Ref luôn giữ giá trị mới nhất (đọc trong useFrame mà không tạo lại closure). */
export function useLatest(value) {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  })
  return ref
}

/* ------------------------------------------------------------------ */
/* Điểm sáng: 1 draw call, màu/size/alpha từng hạt, tròn mềm không cần texture */
/* ------------------------------------------------------------------ */

const GLOW_VERT = /* glsl */ `
attribute vec3 aColor;
attribute float aSize;
attribute float aAlpha;
uniform float uScale;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(-mv.z, 0.001);
  gl_Position = projectionMatrix * mv;
}`

const GLOW_FRAG = /* glsl */ `
uniform float uSoft;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0 || vAlpha <= 0.0) discard;
  float a = pow(1.0 - d, uSoft);
  gl_FragColor = vec4(vColor, a * vAlpha);
}`

/** aSize tính theo đơn vị world (đường kính). Gọi update() sau khi ghi mảng. */
export function createGlowPoints(count, { additive = true, soft = 1.6 } = {}) {
  const geometry = new THREE.BufferGeometry()
  const pos = new Float32Array(count * 3)
  const col = new Float32Array(count * 3)
  const size = new Float32Array(count)
  const alpha = new Float32Array(count)
  const attrs = [
    ['position', pos, 3],
    ['aColor', col, 3],
    ['aSize', size, 1],
    ['aAlpha', alpha, 1],
  ].map(([name, arr, n]) => {
    const attr = new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attr)
    return attr
  })
  const material = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 800 }, uSoft: { value: soft } },
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  })
  return {
    geometry,
    material,
    pos,
    col,
    size,
    alpha,
    count,
    update() {
      attrs.forEach((a) => {
        a.needsUpdate = true
      })
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

/** createGlowPoints + tự dispose + cập nhật uScale theo kích thước canvas/fov. */
export function useGlowPoints(count, opts = {}) {
  const gp = useDisposable(() => createGlowPoints(count, opts), [count, opts.additive, opts.soft])
  useFrame(({ size, viewport, camera }) => {
    gp.material.uniforms.uScale.value =
      (size.height * viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad((camera.fov || 50) / 2)))
  })
  return gp
}

/* ------------------------------------------------------------------ */
/* Nền gradient (scene.background), texture chữ                         */
/* ------------------------------------------------------------------ */

/** stops: [[0, '#top'], ..., [1, '#bottom']] */
export function Backdrop({ stops }) {
  const key = stops.join('|')
  const texture = useDisposable(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 4
    canvas.height = 512
    const ctx = canvas.getContext('2d')
    const g = ctx.createLinearGradient(0, 0, 0, 512)
    stops.forEach(([o, c]) => g.addColorStop(o, c))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 4, 512)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return <primitive attach="background" object={texture} />
}

/** Chờ font chữ viết tay (tối đa 1.5s, lỗi vẫn true để vẽ bằng font dự phòng). */
export function useFontReady(text, spec = `700 120px ${HAND_FONT}`) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    const done = () => alive && setReady(true)
    const timer = setTimeout(done, 1500)
    if (document.fonts?.load) document.fonts.load(spec, String(text || 'a')).then(done, done)
    else done()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [text, spec])
  return ready
}

/**
 * Vẽ các dòng chữ lên canvas → CanvasTexture (sRGB). Tự thu nhỏ font để vừa maxWidth px.
 * lines: [{ text, size, font?, weight?, color? }]. Trả { texture, aspect }.
 */
export function makeTextTexture(lines, { maxWidth = 1400, pad = 48, glow = 'rgba(255,190,120,0.75)', blur = 18 } = {}) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const spec = (l, s) => `${l.weight ?? 700} ${s}px ${l.font ?? HAND_FONT}`
  const sized = lines.map((l) => {
    ctx.font = spec(l, l.size)
    const w = ctx.measureText(l.text).width
    const s = w > maxWidth ? Math.floor((l.size * maxWidth) / w) : l.size
    ctx.font = spec(l, s)
    return { ...l, s, w: ctx.measureText(l.text).width }
  })
  const lineH = sized.map((l) => l.s * 1.25)
  canvas.width = Math.ceil(Math.max(...sized.map((l) => l.w), 10) + pad * 2)
  canvas.height = Math.ceil(lineH.reduce((a, b) => a + b, 0) + pad * 2)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let y = pad
  sized.forEach((l, i) => {
    ctx.font = spec(l, l.s)
    ctx.shadowColor = glow
    ctx.shadowBlur = blur
    ctx.fillStyle = l.color ?? '#FFF3E2'
    ctx.fillText(l.text, canvas.width / 2, y + lineH[i] / 2)
    y += lineH[i]
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, aspect: canvas.width / canvas.height, dispose: () => texture.dispose() }
}

/* ------------------------------------------------------------------ */
/* Confetti / cánh hoa: InstancedMesh, mô phỏng CPU một lần bắn           */
/* ------------------------------------------------------------------ */

/**
 * Bắn một lần khi `active` chuyển sang true. geometry do caller tạo (và dispose).
 * Hạt bay lên theo nón, rơi lả tả, ẩn khi xuống dưới floorY.
 */
export function Confetti({ geometry, material, count, active, origin = [0, 0, 0], colors, power = 1, spread = 1, floorY = -8, scale = 1 }) {
  const mesh = useRef(null)
  const sim = useMemo(
    () => ({
      p: new Float32Array(count * 3),
      v: new Float32Array(count * 3),
      r: new Float32Array(count * 3),
      w: new Float32Array(count * 3),
      s: new Float32Array(count),
      alive: false,
      t: 0,
    }),
    [count],
  )
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), c: new THREE.Color() }), [])
  const colorKey = colors.join('|')

  useEffect(() => {
    const m = mesh.current
    if (!m) return
    for (let i = 0; i < count; i += 1) {
      tmp.c.set(colors[i % colors.length])
      m.setColorAt(i, tmp.c)
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorKey, count])

  useEffect(() => {
    if (!active) return
    const { p, v, r, w, s } = sim
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2
      const h = Math.sqrt(Math.random()) * 2.6 * spread
      p[i * 3] = origin[0] + (Math.random() - 0.5) * 0.4
      p[i * 3 + 1] = origin[1] + Math.random() * 0.2
      p[i * 3 + 2] = origin[2] + (Math.random() - 0.5) * 0.4
      v[i * 3] = Math.cos(a) * h * power
      v[i * 3 + 1] = rand(4.5, 8.5) * power
      v[i * 3 + 2] = Math.sin(a) * h * power
      for (let k = 0; k < 3; k += 1) {
        r[i * 3 + k] = Math.random() * Math.PI * 2
        w[i * 3 + k] = rand(-7, 7)
      }
      s[i] = rand(0.7, 1.25) * scale
    }
    sim.alive = true
    sim.t = 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active])

  useFrame((_, delta) => {
    const m = mesh.current
    if (!m) return
    m.visible = sim.alive
    if (!sim.alive) return
    const dt = Math.min(delta, 1 / 20)
    sim.t += dt
    const { p, v, r, w, s } = sim
    const drag = Math.exp(-2.2 * dt)
    let any = false
    for (let i = 0; i < count; i += 1) {
      const j = i * 3
      v[j] = v[j] * drag + Math.sin(sim.t * 2.3 + i) * 1.2 * dt
      v[j + 1] = (v[j + 1] - 5.5 * dt) * drag
      v[j + 2] = v[j + 2] * drag + Math.cos(sim.t * 1.9 + i * 0.7) * 1.2 * dt
      p[j] += v[j] * dt
      p[j + 1] += v[j + 1] * dt
      p[j + 2] += v[j + 2] * dt
      r[j] += w[j] * dt
      r[j + 1] += w[j + 1] * dt
      r[j + 2] += w[j + 2] * dt
      if (p[j + 1] > floorY) any = true
      tmp.o.position.set(p[j], p[j + 1], p[j + 2])
      tmp.o.rotation.set(r[j], r[j + 1], r[j + 2])
      tmp.o.scale.setScalar(p[j + 1] > floorY ? s[i] : 0)
      tmp.o.updateMatrix()
      m.setMatrixAt(i, tmp.o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
    if (!any) sim.alive = false
  })

  return <instancedMesh ref={mesh} args={[geometry, material, count]} frustumCulled={false} visible={false} />
}

/** Bloom chung; tắt ở preview cho nhẹ. MSAA chỉ trên desktop. */
export function SceneBloom({ preview, intensity = 0.9, threshold = 0.8, radius = 0.55 }) {
  if (preview) return null
  return (
    <EffectComposer multisampling={isCoarsePointer() ? 0 : 4}>
      <Bloom mipmapBlur luminanceThreshold={threshold} luminanceSmoothing={0.2} intensity={intensity} radius={radius} />
    </EffectComposer>
  )
}

/* ------------------------------------------------------------------ */
/* DOM overlay                                                         */
/* ------------------------------------------------------------------ */

export const overlayDock = {
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: 'calc(28px + env(safe-area-inset-bottom, 0px))',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 12,
  padding: '0 20px',
  pointerEvents: 'none',
  fontFamily: UI_FONT,
  color: '#FFF4E6',
  textAlign: 'center',
}

export const pillButton = {
  pointerEvents: 'auto',
  minHeight: 46,
  padding: '0 22px',
  borderRadius: 999,
  border: '1px solid rgba(255, 228, 200, 0.45)',
  background: 'rgba(255, 244, 230, 0.14)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
  color: '#FFF4E6',
  font: `500 15px/1.2 ${UI_FONT}`,
  letterSpacing: '0.01em',
  cursor: 'pointer',
}
