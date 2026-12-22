/**
 * "Neon trái tim": tường gạch ướt về đêm, biển neon trái tim + tên người nhận uốn bằng ống.
 * Chờ: ống thuỷ tinh tắt, đèn đường lạnh. Mở thiệp → khí neon chạy dọc ống trái tim rồi tới tên,
 * bật nguồn chập chờn (tick điện), sáng đều + nhịp "hum" khẽ → onReveal. Ánh neon hắt lên gạch,
 * vệt phản chiếu chảy dọc mặt tường ướt.
 * Ống tên: chữ viết tay → bitmap → làm mảnh (strokes.js) → nét → TubeGeometry. Không dùng font 3D.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import { easeInOutSine, lerp, makeGlowTexture, progress, useDisposable, useTimeline } from '../../stage/three-utils'
import { HAND_FONT, SceneBloom, safeColor, useFontReady, useRevealOnce } from '../fireworks/kit'
import { thin, tracePaths } from './strokes'

const CAM_Z = 9
const HEART_Y = 1.85
const TUBE_Z = 0.28
const GLOW_RES = 256

// Mốc (giây sau khi mở thiệp)
const NORMAL = { heart: [0.5, 1.9], name: [2.1, 2.0], flick: 4.4, steady: 5.75, reveal: 6.3 }
const REDUCED = { heart: [0.2, 0.7], name: [0.7, 0.7], flick: null, steady: 1.5, reveal: 2.1 }
// Chập chờn khi bật nguồn: [giây kể từ flick, công suất] — đổi bậc, không nội suy (neon tắt/bật dứt khoát)
const FLICKER = [
  [0, 0.12],
  [0.08, 1],
  [0.13, 0.05],
  [0.31, 0.95],
  [0.36, 0.18],
  [0.52, 1],
  [0.58, 0.3],
  [0.64, 1],
  [0.98, 0.55],
  [1.03, 1],
]
const DRAW_POWER = 0.5

function stepAt(keys, t) {
  let v = keys[0][1]
  for (let i = 0; i < keys.length && keys[i][0] <= t; i += 1) v = keys[i][1]
  return v
}

/* ------------------------------------------------------------------ */
/* Hình học                                                            */
/* ------------------------------------------------------------------ */

/** Viền trái tim (pixel-free): bắt đầu ở chỗ lõm trên, chạy vòng. Trả Vector3[] tâm (0,0). */
function heartCurvePoints(width, n = 140) {
  const k = width / 32
  const pts = []
  for (let i = 0; i < n; i += 1) {
    const t = (i / n) * Math.PI * 2
    const s = Math.sin(t)
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    pts.push(new THREE.Vector3(16 * s * s * s * k, (y + 2.6) * k, 0))
  }
  return pts
}

/** Tên → nét khung xương (pixel) bằng canvas. Gọi sau khi font đã tải. */
function nameStrokes(text) {
  const fontSize = 96
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const font = `700 ${fontSize}px ${HAND_FONT}`
  ctx.font = font
  const label = Array.from(String(text || 'Gửi bạn')).slice(0, 22).join('')
  const pad = 24
  const w = Math.ceil(ctx.measureText(label).width + pad * 2)
  const h = Math.ceil(fontSize * 1.75)
  canvas.width = w
  canvas.height = h
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.fillText(label, w / 2, h / 2)
  const data = ctx.getImageData(0, 0, w, h).data
  const img = new Uint8Array(w * h)
  let minY = h
  let maxY = 0
  for (let i = 0; i < w * h; i += 1) {
    if (data[i * 4 + 3] > 110) {
      img[i] = 1
      const y = (i / w) | 0
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  thin(img, w, h)
  return { paths: tracePaths(img, w, h), w, h: Math.max(1, maxY - minY), midY: (minY + maxY) / 2 }
}

/** Ống từ đường cong + thuộc tính aDraw (0..1 dọc tổng chiều dài) để "khí" chạy dần. */
function tubeWithDraw(curve, segments, radius, closed, from, total, len) {
  const g = new THREE.TubeGeometry(curve, segments, radius, 7, closed)
  const uv = g.attributes.uv
  const draw = new Float32Array(uv.count)
  for (let i = 0; i < uv.count; i += 1) draw[i] = (from + uv.getX(i) * len) / total
  g.setAttribute('aDraw', new THREE.BufferAttribute(draw, 1))
  return g
}

/* ------------------------------------------------------------------ */
/* Shader                                                              */
/* ------------------------------------------------------------------ */

const NEON_VERT = /* glsl */ `
attribute float aDraw;
varying float vDraw;
varying vec3 vN;
varying vec3 vView;
void main() {
  vDraw = aDraw;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`

const NEON_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uDraw;
uniform float uPower;
uniform float uHead;
varying float vDraw;
varying vec3 vN;
varying vec3 vView;
void main() {
  float facing = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
  float lit = smoothstep(uDraw + 0.002, uDraw - 0.002, vDraw);
  // Ống tắt: thuỷ tinh hơi ánh màu, viền bắt sáng đèn đường
  vec3 glass = uColor * 0.05 + vec3(0.035, 0.04, 0.05) + vec3(0.12) * pow(1.0 - facing, 3.0);
  // Ống sáng: lõi trắng nóng, viền màu đậm
  vec3 hot = mix(uColor, vec3(1.0, 0.96, 0.98), pow(facing, 4.0) * 0.55) * (1.0 + 2.2 * uPower);
  vec3 col = mix(glass, hot, lit * clamp(uPower * 1.4, 0.0, 1.0));
  float head = smoothstep(0.035, 0.0, abs(vDraw - uDraw)) * uHead;
  col += vec3(1.0, 0.92, 0.96) * head * 3.5;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

const WALL_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const WALL_FRAG = /* glsl */ `
uniform sampler2D uGlow;
uniform vec3 uRect;
uniform vec3 uHeartCol;
uniform vec3 uNameCol;
uniform float uHeart;
uniform float uName;
varying vec3 vWorld;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5; float s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
vec3 neon(vec2 uv) { vec4 g = texture2D(uGlow, uv); return g.r * uHeartCol * uHeart + g.g * uNameCol * uName; }
void main() {
  vec2 p = vWorld.xy;
  vec2 b = vec2(0.46, 0.19);
  vec2 q = p / b;
  float row = floor(q.y);
  q.x += mod(row, 2.0) * 0.5;
  vec2 cell = floor(q);
  vec2 f = fract(q);
  vec2 e = min(f, 1.0 - f) * b;
  float edge = min(e.x, e.y);
  float brick = smoothstep(0.008, 0.02, edge + (noise(p * 40.0) - 0.5) * 0.008);
  float h1 = hash(cell);
  vec3 albedo = mix(vec3(0.17, 0.07, 0.06), vec3(0.33, 0.13, 0.1), h1);
  albedo *= 0.65 + 0.7 * fbm(p * 9.0 + h1 * 10.0);
  albedo = mix(vec3(0.09, 0.085, 0.085), albedo, brick);
  albedo *= 0.72 + 0.4 * fbm(p * 2.3);
  float bevel = mix(0.4, 1.0, smoothstep(0.0, 0.035, edge));

  vec2 g = (p - uRect.xy) / uRect.z + 0.5;
  vec3 L = neon(g) * 0.5 + 0.25 * (neon(g + vec2(0.014, 0.0)) + neon(g - vec2(0.014, 0.0)));
  vec3 amb = vec3(0.03, 0.036, 0.055) * (0.55 + 0.9 * smoothstep(-5.0, 6.0, p.y + p.x * 0.3));
  vec3 col = albedo * (amb + L * 2.4) * bevel;

  // Tường ướt: vệt dọc bắt ánh neon từ phía trên chảy xuống
  float streak = smoothstep(0.5, 0.92, noise(vec2(p.x * 7.0, p.y * 0.3)));
  float wet = (0.3 + 0.7 * streak) * mix(0.6, 1.0, brick);
  vec3 refl = vec3(0.0);
  for (int i = 1; i <= 4; i++) refl += neon(g + vec2(0.0, float(i) * 0.032));
  col += refl * 0.2 * wet * (0.55 + 0.45 * fbm(p * 14.0));
  // Giọt nước li ti
  float drop = step(0.988, hash(floor(p * 46.0))) * brick;
  col += drop * (L * 1.6 + amb * 3.0);
  // Tối dần về đáy và hai mép
  col *= mix(0.55, 1.0, smoothstep(-5.5, 1.0, p.y)) * (1.0 - 0.25 * smoothstep(1.5, 5.0, abs(p.x)));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

function makeNeonMaterial(color) {
  return new THREE.ShaderMaterial({
    vertexShader: NEON_VERT,
    fragmentShader: NEON_FRAG,
    uniforms: { uColor: { value: new THREE.Color(color) }, uDraw: { value: 0 }, uPower: { value: 0 }, uHead: { value: 0 } },
  })
}

/* ------------------------------------------------------------------ */
/* Scene                                                               */
/* ------------------------------------------------------------------ */

function NeonWorld({ name, accent, started, preview, reducedMotion, onReveal }) {
  const { viewport, camera } = useThree()
  const sfx = useSfx()
  const clock = useTimeline(started)
  const fontReady = useFontReady(name)
  const T = reducedMotion ? REDUCED : NORMAL

  const heartColor = useMemo(() => new THREE.Color(accent), [accent])
  const nameColor = useMemo(() => new THREE.Color(accent).lerp(new THREE.Color('#fff4f8'), 0.62), [accent])

  const heartW = Math.min(viewport.width * 0.8, 3.8)
  const heartH = heartW * 0.9
  const nameMaxW = heartW * 0.6
  const nameMaxH = heartH * 0.28
  const nameY = heartH * 0.06

  /* Ống trái tim */
  const heart = useDisposable(() => {
    const pts = heartCurvePoints(heartW, preview ? 90 : 140)
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
    const len = curve.getLength()
    const geometry = tubeWithDraw(curve, preview ? 160 : 260, heartW * 0.017, true, 0, len, len)
    return { curve, geometry, dispose: () => geometry.dispose() }
  }, [heartW, preview])

  /* Ống tên (chờ font) */
  const nameTube = useDisposable(() => {
    if (!fontReady) return null
    const s = nameStrokes(name)
    const scale = Math.min(nameMaxW / s.w, nameMaxH / s.h)
    const items = s.paths
      .map((flat) => {
        const pts = []
        let minX = Infinity
        for (let k = 0; k < flat.length; k += 2) {
          const x = (flat[k] - s.w / 2) * scale
          minX = Math.min(minX, x)
          pts.push(new THREE.Vector3(x, -(flat[k + 1] - s.midY) * scale + nameY, 0))
        }
        const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
        return { curve, len: Math.max(curve.getLength(), 1e-3), minX, mid: curve.getPointAt(0.5) }
      })
      .sort((a, b) => a.minX - b.minX)
    if (!items.length) return null
    const total = items.reduce((sum, it) => sum + it.len, 0)
    const radius = heartW * 0.0105
    let from = 0
    const parts = items.map((it) => {
      const segs = Math.max(2, Math.min(200, Math.ceil(it.len / (radius * 1.4))))
      const g = tubeWithDraw(it.curve, segs, radius, false, from, total, it.len)
      g.deleteAttribute('uv')
      from += it.len
      return g
    })
    const geometry = mergeGeometries(parts)
    parts.forEach((g) => g.dispose())
    // Kẹp giữ ống: ở giữa những nét dài nhất
    const clips = items
      .slice()
      .sort((a, b) => b.len - a.len)
      .slice(0, 8)
      .map((it) => it.mid)
    return { geometry, items, scale, clips, dispose: () => geometry?.dispose() }
  }, [fontReady, name, nameMaxW, nameMaxH, nameY, heartW])

  /* Bản đồ ánh sáng hắt lên tường: R = tim, G = tên (đã nhoè sẵn bằng shadowBlur) */
  const region = heartW * 2.6
  const glowMap = useDisposable(() => {
    const canvas = document.createElement('canvas')
    canvas.width = GLOW_RES
    canvas.height = GLOW_RES
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, GLOW_RES, GLOW_RES)
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const px = (v) => (v.x / region + 0.5) * GLOW_RES
    const py = (v) => (0.5 - v.y / region) * GLOW_RES
    const strokePath = (pts, closed, rgb) => {
      ;[
        [14, 0.22, 34],
        [5, 0.55, 12],
      ].forEach(([lw, a, blur]) => {
        ctx.strokeStyle = `rgba(${rgb},${a})`
        ctx.shadowColor = `rgba(${rgb},1)`
        ctx.shadowBlur = blur
        ctx.lineWidth = lw
        ctx.beginPath()
        pts.forEach((v, i) => (i ? ctx.lineTo(px(v), py(v)) : ctx.moveTo(px(v), py(v))))
        if (closed) ctx.closePath()
        ctx.stroke()
      })
    }
    strokePath(heart.curve.getSpacedPoints(120), true, '255,0,0')
    nameTube?.items.forEach((it) => strokePath(it.curve.getSpacedPoints(Math.max(2, Math.ceil(it.len * 30))), false, '0,255,0'))
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.NoColorSpace
    return tex
  }, [heart, nameTube, region])

  const mats = useDisposable(() => {
    const glow = makeGlowTexture(128, { hardness: 0.05 })
    const m = {
      glow,
      heart: makeNeonMaterial(heartColor),
      name: makeNeonMaterial(nameColor),
      wall: new THREE.ShaderMaterial({
        vertexShader: WALL_VERT,
        fragmentShader: WALL_FRAG,
        uniforms: {
          uGlow: { value: null },
          uRect: { value: new THREE.Vector3(0, HEART_Y, region) },
          uHeartCol: { value: heartColor.clone() },
          uNameCol: { value: nameColor.clone() },
          uHeart: { value: 0 },
          uName: { value: 0 },
        },
      }),
      haze: new THREE.MeshBasicMaterial({ map: glow, color: heartColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      clip: new THREE.MeshStandardMaterial({ color: '#4a4a50', metalness: 0.6, roughness: 0.4 }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture) && v.dispose())
    return m
  }, [heartColor, nameColor])

  useEffect(() => {
    mats.wall.uniforms.uGlow.value = glowMap
    mats.wall.uniforms.uRect.value.set(0, HEART_Y, region)
  }, [mats, glowMap, region])

  /* Kẹp giữ ống (InstancedMesh, trục z: từ tường ra ống) */
  const clipRef = useRef(null)
  const clipPoints = useMemo(() => {
    const list = Array.from({ length: 10 }, (_, i) => heart.curve.getPointAt((i + 0.5) / 10))
    return nameTube ? list.concat(nameTube.clips) : list
  }, [heart, nameTube])
  useEffect(() => {
    const m = clipRef.current
    if (!m) return
    const o = new THREE.Object3D()
    clipPoints.forEach((p, i) => {
      o.position.set(p.x, p.y + HEART_Y, TUBE_Z / 2)
      o.rotation.set(Math.PI / 2, 0, 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.count = clipPoints.length
    m.instanceMatrix.needsUpdate = true
  }, [clipPoints])

  const light = useRef(null)
  const sim = useRef({ heartLit: false, nameLit: false, flickIdx: -1, steady: false, revealed: false }).current

  useFrame(() => {
    const t = clock.t
    const on = started
    const heartDraw = on ? progress(t, T.heart[0], T.heart[1]) : 0
    const nameDraw = on ? progress(t, T.name[0], T.name[1]) : 0
    const flickT = T.flick == null ? -1 : t - T.flick

    // Công suất: lúc khí chạy = DRAW_POWER; chập chờn; rồi sáng đều + hum
    let power = DRAW_POWER
    let namePower = DRAW_POWER
    if (on && t >= T.steady) {
      const hum = 1 + 0.035 * Math.sin(clock.idle * 5.2) + 0.015 * Math.sin(clock.idle * 31)
      power = hum
      namePower = hum
    } else if (on && flickT >= 0) {
      power = stepAt(FLICKER, flickT)
      namePower = stepAt(FLICKER, Math.max(0, flickT - 0.06) * 1.12)
    } else if (on && reducedMotion && t >= T.name[0] + T.name[1]) {
      power = lerp(DRAW_POWER, 1, progress(t, T.name[0] + T.name[1], T.steady - T.name[0] - T.name[1]))
      namePower = power
    }

    const hu = mats.heart.uniforms
    hu.uDraw.value = heartDraw > 0 ? heartDraw * 1.01 : -0.05
    hu.uPower.value = power
    hu.uHead.value = heartDraw > 0 && heartDraw < 1 ? 1 : 0
    const nu = mats.name.uniforms
    nu.uDraw.value = nameDraw > 0 ? nameDraw * 1.01 : -0.05
    nu.uPower.value = namePower
    nu.uHead.value = nameDraw > 0 && nameDraw < 1 ? 1 : 0

    const wu = mats.wall.uniforms
    wu.uHeart.value = power * (0.35 + 0.65 * heartDraw) * (heartDraw > 0 ? 1 : 0)
    wu.uName.value = namePower * (0.3 + 0.7 * nameDraw) * (nameDraw > 0 ? 1 : 0)
    mats.haze.opacity = (preview ? 0.22 : 0.14) * wu.uHeart.value
    if (light.current) light.current.intensity = 1.5 + 5 * wu.uHeart.value

    // Camera: lùi nhẹ rồi tiến vào khi sáng, lắc rất chậm
    const push = reducedMotion ? 1 : easeInOutSine(on ? progress(t, 0, 4.5) : 0)
    camera.position.set(reducedMotion ? 0 : Math.sin(clock.idle * 0.17) * 0.12, 0.2, CAM_Z + 1.1 * (1 - push))
    camera.lookAt(0, HEART_Y * 0.45, 0)

    // sfx: khí mồi (sparkle khẽ), tick điện khi bật lên (pop trầm), hum ấm khi sáng đều
    if (on && heartDraw > 0 && !sim.heartLit) {
      sim.heartLit = true
      sfx.play('sparkle', { volume: 0.22, rate: 0.7 })
      sfx.play('whoosh', { volume: 0.12, rate: 0.55 })
    }
    if (on && nameDraw > 0 && !sim.nameLit) {
      sim.nameLit = true
      sfx.play('sparkle', { volume: 0.2, rate: 0.85 })
    }
    if (on && flickT >= 0 && t < T.steady) {
      for (let i = sim.flickIdx + 1; i < FLICKER.length && FLICKER[i][0] <= flickT; i += 1) {
        sim.flickIdx = i
        if (FLICKER[i][1] > 0.8) sfx.play('pop', { volume: 0.16, rate: 0.5 })
      }
    }
    if (on && t >= T.steady && !sim.steady) {
      sim.steady = true
      sfx.play('bloom', { volume: 0.4, rate: 0.9 })
    }
    if (on && t >= T.reveal && !sim.revealed) {
      sim.revealed = true
      onReveal()
    }
  })

  const hazeScale = heartW * 2.4

  return (
    <>
      <ambientLight intensity={0.15} color="#8aa0c8" />
      <pointLight ref={light} position={[0, HEART_Y, 1.2]} color={heartColor} intensity={1.5} distance={6} decay={2} />
      <mesh material={mats.wall} position={[0, 0, 0]}>
        <planeGeometry args={[18, 22]} />
      </mesh>
      <group position={[0, HEART_Y, TUBE_Z]}>
        <mesh geometry={heart.geometry} material={mats.heart} />
        {nameTube?.geometry && <mesh geometry={nameTube.geometry} material={mats.name} />}
      </group>
      <instancedMesh ref={clipRef} args={[undefined, mats.clip, 18]} key={clipPoints.length}>
        <cylinderGeometry args={[heartW * 0.006, heartW * 0.006, TUBE_Z, 6]} />
      </instancedMesh>
      <mesh material={mats.haze} position={[0, HEART_Y, TUBE_Z + 0.4]} scale={[hazeScale, hazeScale * 0.9, 1]}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const accent = safeColor(data.accent, '#ff2e88')
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#07060a' }}>
      <StageCanvas preview={preview} background="#07060a" camera={{ position: [0, 0.2, CAM_Z], fov: 45, near: 0.1, far: 60 }}>
        <NeonWorld
          name={name}
          accent={accent}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
        />
        <SceneBloom preview={preview} intensity={1.15} threshold={0.72} radius={0.6} />
      </StageCanvas>
    </div>
  )
}
