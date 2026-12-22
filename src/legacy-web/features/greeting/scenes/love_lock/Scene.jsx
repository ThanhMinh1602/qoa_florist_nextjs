/**
 * "Khoá tình yêu": lan can cầu sắt lúc hoàng hôn trên sông, hàng trăm ổ khoá nhỏ đung đưa.
 * Mở thiệp → ổ khoá đồng hình tim (tên hai người khắc chìm trên mặt) đu vào lan can, càng khoá
 * sập "cạch", chìa xoay – rút ra rồi bay vòng cung rơi tõm xuống sông (gợn sóng tròn) → onReveal.
 * Chữ: serif nghiêng khắc chìm (canvas → map + bumpMap), không chữ phát sáng.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  lerp,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { SceneBloom, useGlowPoints, useRevealOnce } from '../fireworks/kit'
import { useRoomEnvironment } from '../wedding_rings/kit'

const RAIL_Y = 2.5
const BARS = [RAIL_Y, 1.3, 0.15]
const DECK_Y = -1.95
const WATER_Y = -2.6
const SPLASH = new THREE.Vector3(0.9, WATER_Y, -13)
const SUN_DIR = new THREE.Vector3(-0.32, 0.07, -1).normalize()
const ENGRAVE_FONT = 'Georgia, "Times New Roman", "Noto Serif", serif'

// Mốc (giây sau khi mở thiệp; reducedMotion chạy nhanh gấp đôi, không lắc)
const T_SWING = [0.25, 1.45]
const T_CLOSE = [1.85, 0.28]
const T_TURN = [2.5, 0.3]
const T_PULL = [2.85, 0.35]
const T_THROW = [3.25, 1.45]
const T_REVEAL = 5.6

/* ------------------------------------------------------------------ */
/* Bầu trời + mặt nước (cùng một hàm màu trời → phản chiếu khớp)          */
/* ------------------------------------------------------------------ */

const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 hor = vec3(1.0, 0.5, 0.22);
  vec3 mid = vec3(0.78, 0.26, 0.2);
  vec3 top = vec3(0.07, 0.06, 0.2);
  vec3 col = mix(hor, mid, smoothstep(0.0, 0.14, h));
  col = mix(col, top, smoothstep(0.1, 0.62, h));
  vec2 cuv = d.xz / (d.y + 0.09);
  float cloud = smoothstep(0.55, 0.85, noise(cuv * vec2(0.9, 5.0)) * 0.7 + noise(cuv * 2.7) * 0.3);
  col = mix(col, vec3(1.0, 0.42, 0.34), cloud * smoothstep(0.02, 0.07, h) * smoothstep(0.32, 0.12, h) * 0.55);
  float s = max(dot(d, uSunDir), 0.0);
  col += vec3(1.0, 0.6, 0.25) * (pow(s, 7.0) * 0.4 + pow(s, 60.0) * 0.8);
  col += vec3(1.0, 0.9, 0.7) * smoothstep(0.9991, 0.9996, s) * 5.0;
  return col;
}`

const SKY_FRAG = /* glsl */ `
${SKY_GLSL}
varying vec3 vDir;
void main() {
  gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);
  #include <colorspace_fragment>
}`

const WATER_FRAG = /* glsl */ `
${SKY_GLSL}
uniform float uTime;
uniform vec3 uRip;
varying vec3 vWorld;
float waves(vec2 p) {
  return noise(p * vec2(0.55, 1.7) + vec2(uTime * 0.25, uTime * 0.4)) * 0.6
       + noise(p * vec2(1.4, 3.6) - vec2(uTime * 0.35, -uTime * 0.2)) * 0.3
       + noise(p * vec2(3.0, 7.0) + uTime * 0.6) * 0.1;
}
void main() {
  vec2 p = vWorld.xz;
  float dist = length(vWorld - cameraPosition);
  float e = 0.06;
  float k = 0.55 * (1.0 - smoothstep(10.0, 60.0, dist));
  float h0 = waves(p);
  vec3 n = normalize(vec3(-(waves(p + vec2(e, 0.0)) - h0) / e * k, 1.0, -(waves(p + vec2(0.0, e)) - h0) / e * k));
  // Gợn tròn nơi chìa rơi: vài vòng lan ra, tắt dần
  if (uRip.z >= 0.0) {
    vec2 dv = p - uRip.xy;
    float d = length(dv);
    float outer = uRip.z * 1.5 + 0.15;
    float band = smoothstep(outer, outer - 0.35, d) * smoothstep(outer - 2.4, outer - 1.2, d);
    float ring = cos(d * 13.0 - uRip.z * 10.0) * band * exp(-uRip.z * 0.55);
    n = normalize(n + vec3(dv.x, 0.0, dv.y) / max(d, 0.001) * ring * 0.55);
  }
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 R = reflect(-V, n);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 refl = skyColor(normalize(vec3(R.x, abs(R.y), R.z)));
  vec3 deep = vec3(0.05, 0.025, 0.06);
  vec3 col = mix(deep, refl, clamp(fres * 1.15 + 0.12, 0.0, 1.0));
  col += vec3(1.0, 0.75, 0.45) * pow(max(dot(R, uSunDir), 0.0), 700.0) * 22.0;
  col = mix(col, vec3(1.0, 0.5, 0.22) * 0.9, smoothstep(28.0, 82.0, dist));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

const DIR_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const WORLD_VERT = /* glsl */ `
varying vec3 vWorld;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

/* ------------------------------------------------------------------ */
/* Hình học ổ khoá                                                     */
/* ------------------------------------------------------------------ */

/** Hình tim cho thân khoá, rộng `w`, đỉnh trái tim hướng lên. */
function heartShape(w) {
  const s = w / 22
  const P = (x, y) => [(x - 5) * s, -y * s]
  const shape = new THREE.Shape()
  shape.moveTo(...P(5, 5))
  shape.bezierCurveTo(...P(5, 5), ...P(4, 0), ...P(0, 0))
  shape.bezierCurveTo(...P(-6, 0), ...P(-6, 7), ...P(-6, 7))
  shape.bezierCurveTo(...P(-6, 11), ...P(-3, 15.4), ...P(5, 19))
  shape.bezierCurveTo(...P(12, 15.4), ...P(16, 11), ...P(16, 7))
  shape.bezierCurveTo(...P(16, 7), ...P(16, 0), ...P(10, 0))
  shape.bezierCurveTo(...P(7, 0), ...P(5, 5), ...P(5, 5))
  return shape
}

/** Extrude + căn giữa + UV phẳng theo khung (để texture khắc phủ đúng mặt trước). */
function heartBody(w, depth, bevel, curveSegments) {
  const g = new THREE.ExtrudeGeometry(heartShape(w), {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments,
  })
  g.center()
  g.computeBoundingBox()
  const { min, max } = g.boundingBox
  const pos = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, (pos.getX(i) - min.x) / (max.x - min.x), (pos.getY(i) - min.y) / (max.y - min.y))
  }
  return g
}

/** Càng khoá chữ U: tâm cung tại (0, cy), hai chân dài `leg`. */
function shackleCurve(r, cy, leg) {
  const pts = []
  for (let i = 0; i <= 4; i += 1) pts.push(new THREE.Vector3(-r, cy - leg + (leg * i) / 4, 0))
  for (let i = 1; i < 16; i += 1) {
    const a = Math.PI - (i / 16) * Math.PI
    pts.push(new THREE.Vector3(Math.cos(a) * r, cy + Math.sin(a) * r, 0))
  }
  for (let i = 0; i <= 4; i += 1) pts.push(new THREE.Vector3(r, cy - (leg * i) / 4, 0))
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal')
}

/** Mặt khắc: nền trắng (cao), chữ + viền xám (chìm). Dùng chung làm map và bumpMap. */
function engravingTexture(names, outline) {
  const S = 512
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, S, S)
  // Viền tim khắc mảnh, thu vào 86% quanh tâm
  ctx.strokeStyle = '#8a8a8a'
  ctx.lineWidth = 5
  ctx.beginPath()
  outline.forEach(([u, v], i) => {
    const x = (0.5 + (u - 0.5) * 0.86) * S
    const y = (0.5 - (v - 0.5) * 0.86) * S
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  })
  ctx.closePath()
  ctx.stroke()

  ctx.fillStyle = '#4a4a4a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const fit = (text, size, maxW) => {
    let s = size
    ctx.font = `italic 600 ${s}px ${ENGRAVE_FONT}`
    while (s > 20 && ctx.measureText(text).width > maxW) {
      s -= 2
      ctx.font = `italic 600 ${s}px ${ENGRAVE_FONT}`
    }
  }
  if (names.length > 1) {
    fit(names[0], 62, S * 0.6)
    ctx.fillText(names[0], S / 2, 176)
    ctx.font = `italic 400 40px ${ENGRAVE_FONT}`
    ctx.fillText('&', S / 2, 228)
    fit(names[1], 52, S * 0.52)
    ctx.fillText(names[1], S / 2, 276)
  } else {
    fit(names[0], 70, S * 0.6)
    ctx.fillText(names[0], S / 2, 210)
  }
  // Lỗ khoá
  ctx.fillStyle = '#121212'
  ctx.beginPath()
  ctx.arc(S / 2, 352, 15, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(S / 2 - 7, 356)
  ctx.lineTo(S / 2 + 7, 356)
  ctx.lineTo(S / 2 + 11, 398)
  ctx.lineTo(S / 2 - 11, 398)
  ctx.closePath()
  ctx.fill()
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function keyGeometry() {
  const parts = [
    new THREE.TorusGeometry(0.06, 0.017, 8, 22),
    new THREE.CylinderGeometry(0.014, 0.014, 0.26, 8).translate(0, -0.19, 0),
    new THREE.BoxGeometry(0.05, 0.03, 0.012).translate(0.028, -0.28, 0),
    new THREE.BoxGeometry(0.034, 0.02, 0.012).translate(0.02, -0.235, 0),
  ]
  const g = mergeGeometries(parts)
  parts.forEach((p) => p.dispose())
  return g
}

/** Ổ khoá nhỏ trên lan can: thân + cung càng + 2 chân, gốc tại tâm thanh treo. */
function smallLockGeometry(kind) {
  const body =
    kind === 'heart'
      ? heartBody(0.17, 0.035, 0.012, 6).translate(0, -0.165, 0)
      : new THREE.BoxGeometry(0.15, 0.125, 0.05).translate(0, -0.15, 0)
  const parts = [
    body,
    new THREE.TorusGeometry(0.058, 0.01, 5, 10, Math.PI).translate(0, -0.02, 0),
    new THREE.CylinderGeometry(0.01, 0.01, 0.08, 5).translate(-0.058, -0.06, 0),
    new THREE.CylinderGeometry(0.01, 0.01, 0.08, 5).translate(0.058, -0.06, 0),
  ].map((g) => (g.index ? g.toNonIndexed() : g))
  const g = mergeGeometries(parts)
  body.dispose()
  parts.forEach((p) => p.dispose())
  return g
}

const LOCK_COLORS = ['#c99a4a', '#e0b860', '#b9bec6', '#a8232f', '#d9577e', '#b8683e', '#3d5a99', '#c99a4a', '#8f9399']

/* ------------------------------------------------------------------ */
/* Phần cảnh                                                           */
/* ------------------------------------------------------------------ */

function Skyline() {
  const tex = useDisposable(() => {
    const W = 2048
    const H = 96
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    const rand = seededRandom(31)
    ctx.fillStyle = '#fff'
    let x = 0
    while (x < W) {
      const bw = 14 + rand() * 46
      const bh = 10 + rand() * 38
      const r = rand()
      if (r < 0.22) {
        ctx.beginPath() // tán cây
        ctx.ellipse(x + bw / 2, H - bh * 0.5, bw * 0.7, bh * 0.55, 0, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillRect(x, H - bh, bw, bh)
        if (r > 0.93) {
          ctx.beginPath() // mái vòm
          ctx.arc(x + bw / 2, H - bh, bw / 2, Math.PI, 0)
          ctx.fill()
        } else if (r > 0.88) ctx.fillRect(x + bw / 2 - 2, H - bh - 30, 4, 30) // tháp chuông
      }
      x += bw * (0.6 + rand() * 0.5)
    }
    ctx.fillRect(0, H - 6, W, 6)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  return (
    <mesh position={[0, WATER_Y + 3.2, -72]}>
      <planeGeometry args={[150, 6.8]} />
      <meshBasicMaterial map={tex} color="#7d4a5e" transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

function Railing({ width }) {
  const posts = useMemo(() => {
    const n = Math.ceil(width / 1.7) + 2
    return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * 1.7 + 0.85)
  }, [width])
  const postRef = useRef(null)
  useEffect(() => {
    const m = postRef.current
    if (!m) return
    const o = new THREE.Object3D()
    posts.forEach((x, i) => {
      o.position.set(x, (RAIL_Y + DECK_Y) / 2, -0.02)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  }, [posts])
  return (
    <group>
      {BARS.map((y, i) => (
        <mesh key={y} position={[0, y, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[i === 0 ? 0.048 : 0.022, i === 0 ? 0.048 : 0.022, width + 6, 10]} />
          <meshStandardMaterial color="#2e2522" metalness={0.75} roughness={0.42} />
        </mesh>
      ))}
      <instancedMesh ref={postRef} args={[undefined, undefined, posts.length]} key={posts.length}>
        <boxGeometry args={[0.07, RAIL_Y - DECK_Y, 0.07]} />
        <meshStandardMaterial color="#2a211f" metalness={0.7} roughness={0.45} />
      </instancedMesh>
      <mesh position={[0, DECK_Y - 0.2, 0.15]}>
        <boxGeometry args={[width + 6, 0.42, 0.7]} />
        <meshStandardMaterial color="#5c4846" roughness={0.85} />
      </mesh>
    </group>
  )
}

/** Hàng ổ khoá nhỏ trên 3 thanh, đung đưa theo gió (2 InstancedMesh: chữ nhật + tim). */
function SmallLocks({ width, count, clearX, clock, calm }) {
  const geos = useDisposable(() => [smallLockGeometry('rect'), smallLockGeometry('heart')], [])
  const mat = useDisposable(() => new THREE.MeshStandardMaterial({ metalness: 0.78, roughness: 0.34 }), [])
  const refs = [useRef(null), useRef(null)]
  const locks = useMemo(() => {
    const rand = seededRandom(77)
    const list = [[], []]
    for (let guard = 0; guard < count * 4 && list[0].length + list[1].length < count; guard += 1) {
      const bar = rand() < 0.5 ? 0 : rand() < 0.6 ? 1 : 2
      const x = (rand() - 0.5) * (width + 1)
      if (bar === 0 && Math.abs(x) < clearX) continue
      const kind = rand() < 0.35 ? 1 : 0
      list[kind].push({
        x,
        y: BARS[bar],
        z: (rand() - 0.5) * 0.03,
        ry: (rand() - 0.5) * 0.7,
        s: (bar === 0 ? 1.05 : 0.85) * (0.8 + rand() * 0.45),
        ph: rand() * Math.PI * 2,
        w: 1.3 + rand() * 1.2,
        color: LOCK_COLORS[Math.floor(rand() * LOCK_COLORS.length)],
      })
    }
    return list
  }, [width, count, clearX])
  useEffect(() => {
    const c = new THREE.Color()
    locks.forEach((list, k) => {
      const m = refs[k].current
      if (!m) return
      list.forEach((l, i) => m.setColorAt(i, c.set(l.color)))
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    })
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const time = clock.idle
    locks.forEach((list, k) => {
      const m = refs[k].current
      if (!m) return
      list.forEach((l, i) => {
        o.position.set(l.x, l.y, l.z)
        o.rotation.set(Math.sin(time * l.w + l.ph) * 0.09 * calm, l.ry, Math.sin(time * l.w * 0.7 + l.ph) * 0.035 * calm)
        o.scale.setScalar(l.s)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      })
      m.instanceMatrix.needsUpdate = true
    })
  })
  return locks.map((list, k) =>
    list.length ? (
      <instancedMesh key={`${k}-${list.length}`} ref={refs[k]} args={[geos[k], mat, list.length]} frustumCulled={false} />
    ) : null,
  )
}

/* ------------------------------------------------------------------ */
/* World                                                               */
/* ------------------------------------------------------------------ */

function LockWorld({ names, started, preview, reducedMotion, onReveal }) {
  const { viewport, camera } = useThree()
  const sfx = useSfx()
  const clock = useTimeline(started, reducedMotion ? 2 : 1)
  useRoomEnvironment()
  useSfxLoop('water_lap', started && !preview, { volume: 0.35 })

  const lockScale = Math.min(1.25, Math.max(0.85, (viewport.width * 0.38) / 0.95))
  const calm = reducedMotion ? 0.3 : 1

  const geos = useDisposable(() => {
    const body = heartBody(0.95, 0.2, 0.05, preview ? 16 : 28)
    body.computeBoundingBox()
    const g = {
      body,
      shackle: new THREE.TubeGeometry(shackleCurve(0.2, -0.115, 0.36), 56, 0.038, 10, false),
      key: keyGeometry(),
      bodyH: body.boundingBox.max.y - body.boundingBox.min.y,
      bodyFront: body.boundingBox.max.z,
    }
    g.dispose = () => [g.body, g.shackle, g.key].forEach((x) => x.dispose())
    return g
  }, [preview])

  const engraving = useDisposable(() => {
    const shape = heartShape(0.95)
    const pts = shape.getPoints(24)
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const outline = pts.map((p) => [(p.x - x0) / (x1 - x0), (p.y - y0) / (y1 - y0)])
    return engravingTexture(names, outline)
  }, [names.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps

  const mats = useDisposable(() => {
    const m = {
      brass: new THREE.MeshPhysicalMaterial({ color: '#d6a24a', metalness: 1, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.2, envMapIntensity: 1.15, bumpScale: 3 }),
      steel: new THREE.MeshPhysicalMaterial({ color: '#d2d6dc', metalness: 1, roughness: 0.2, envMapIntensity: 1.2 }),
      key: new THREE.MeshPhysicalMaterial({ color: '#e2b65c', metalness: 1, roughness: 0.25, envMapIntensity: 1.3 }),
      sky: new THREE.ShaderMaterial({ vertexShader: DIR_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, uniforms: { uSunDir: { value: SUN_DIR } } }),
      water: new THREE.ShaderMaterial({
        vertexShader: WORLD_VERT,
        fragmentShader: WATER_FRAG,
        uniforms: { uSunDir: { value: SUN_DIR }, uTime: { value: 0 }, uRip: { value: new THREE.Vector3(SPLASH.x, SPLASH.z, -1) } },
      }),
    }
    m.dispose = () => Object.values(m).forEach((v) => v?.isMaterial && v.dispose())
    return m
  }, [])
  useEffect(() => {
    mats.brass.map = engraving
    mats.brass.bumpMap = engraving
    mats.brass.needsUpdate = true
  }, [mats, engraving])

  const drops = useGlowPoints(preview ? 16 : 36)
  const r = { lock: useRef(null), body: useRef(null), shackle: useRef(null), key: useRef(null) }
  const sim = useMemo(
    () => ({
      v: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      q: new THREE.Quaternion(),
      qKey: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
      qTurn: new THREE.Quaternion(),
      e: new THREE.Euler(),
      keyFrom: new THREE.Vector3(),
      drops: Array.from({ length: 36 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3() })),
      fired: {},
    }),
    [],
  )
  const once = (key, fn) => {
    if (sim.fired[key]) return
    sim.fired[key] = true
    fn()
  }

  // Lỗ khoá (local của thân): v ≈ 0.26 trên khung UV
  const bodyY = -0.42 - geos.bodyH / 2
  const keyholeLocal = useMemo(
    () => new THREE.Vector3(0, -geos.bodyH / 2 + geos.bodyH * 0.28, geos.bodyFront),
    [geos],
  )

  useFrame((_, delta) => {
    const t = clock.t
    const on = started
    mats.water.uniforms.uTime.value = clock.idle

    /* Ổ khoá: đu vào lan can theo cung, càng mở */
    const lock = r.lock.current
    const swing = on ? easeOutCubic(progress(t, ...T_SWING)) : 0
    const settle = on ? easeOutBack(progress(t, T_SWING[0] + 0.3, T_SWING[1] - 0.3), 1.2) : 0
    const u = 1 - swing
    // Bezier bậc 2: ngoài màn hình phải-trước → điểm treo
    sim.a.set(viewport.width * 0.7 + 1, RAIL_Y - 1.6, 2.6)
    sim.b.set(viewport.width * 0.3, RAIL_Y + 1.1, 1.4)
    lock.position.set(
      u * u * sim.a.x + 2 * u * swing * sim.b.x,
      u * u * sim.a.y + 2 * u * swing * sim.b.y + swing * swing * RAIL_Y,
      u * u * sim.a.z + 2 * u * swing * sim.b.z,
    )
    lock.visible = on && swing > 0
    // Lắc như con lắc quanh thanh (trục x) sau tiếng "cạch"
    const since = t - (T_CLOSE[0] + T_CLOSE[1])
    const pend = on && since > 0 && !reducedMotion ? Math.exp(-since * 1.1) * Math.sin(since * 4.4) : 0
    lock.rotation.set(lerp(0.5, 0, settle) + pend * 0.22, lerp(-1.1, 0, settle), lerp(0.6, 0, settle) + pend * 0.05)
    lock.scale.setScalar(lockScale)

    /* Càng khoá: nâng + xoay quanh chân trái khi mở, sập lại ở T_CLOSE */
    const close = on ? easeInOutCubic(progress(t, ...T_CLOSE)) : 0
    const sh = r.shackle.current
    sh.position.set(-0.2, 0.16 * (1 - close), 0)
    sh.rotation.y = -1.25 * (1 - Math.min(1, close * 1.6))

    /* Chìa: xoay trong ổ, rút ra, rồi bay vòng cung xuống sông */
    const key = r.key.current
    const turn = on ? easeInOutSine(progress(t, ...T_TURN)) : 0
    const pull = on ? easeOutCubic(progress(t, ...T_PULL)) : 0
    const flyRaw = on ? progress(t, ...T_THROW) : 0
    lock.updateMatrixWorld()
    if (flyRaw <= 0) {
      sim.v.copy(keyholeLocal)
      sim.v.z += 0.02 + pull * 0.26
      r.body.current.localToWorld(sim.v)
      key.position.copy(sim.v)
      lock.getWorldQuaternion(sim.q)
      sim.e.set(0, turn * Math.PI * 0.5, 0) // xoay quanh thân chìa
      key.quaternion.copy(sim.q).multiply(sim.qKey).multiply(sim.qTurn.setFromEuler(sim.e))
      key.scale.setScalar(lockScale * 1.15)
      key.visible = on && t > T_CLOSE[0]
      sim.keyFrom.copy(sim.v)
    } else {
      // Bezier: từ tay → đỉnh cung trên lan can → mặt sông; xoay lộn vòng
      const f = flyRaw
      const g = 1 - f
      const apex = sim.a.set(lerp(sim.keyFrom.x, SPLASH.x, 0.35), RAIL_Y + 1.9, -3)
      key.position.set(
        g * g * sim.keyFrom.x + 2 * g * f * apex.x + f * f * SPLASH.x,
        g * g * sim.keyFrom.y + 2 * g * f * apex.y + f * f * SPLASH.y,
        g * g * sim.keyFrom.z + 2 * g * f * apex.z + f * f * SPLASH.z,
      )
      key.rotation.set(f * 9, f * 4, f * 6)
      key.visible = f < 1
    }

    /* Bắn nước + gợn tròn */
    const splashT = T_THROW[0] + T_THROW[1]
    mats.water.uniforms.uRip.value.z = on && t >= splashT ? t - splashT : -1
    const dt = Math.min(delta, 1 / 20)
    sim.drops.slice(0, drops.count).forEach((d, i) => {
      if (on && t >= splashT && !sim.fired.drops) {
        const a = (i / drops.count) * Math.PI * 2
        d.p.copy(SPLASH)
        d.v.set(Math.cos(a) * (0.6 + Math.random() * 0.8), 2.2 + Math.random() * 2.2, Math.sin(a) * (0.6 + Math.random() * 0.8))
      }
      const live = on && t >= splashT && d.p.y >= WATER_Y - 0.01
      if (live) {
        d.v.y -= 9.8 * dt
        d.p.addScaledVector(d.v, dt)
      }
      drops.pos.set([d.p.x, d.p.y, d.p.z], i * 3)
      drops.col.set([1.4, 1.15, 0.85], i * 3)
      drops.size[i] = live ? 0.09 : 0
      drops.alpha[i] = live ? 0.9 : 0
    })
    if (on && t >= splashT) sim.fired.drops = true
    drops.update()

    /* Camera: tiến nhẹ về ổ khoá */
    const push = reducedMotion ? 0 : easeInOutSine(on ? progress(t, 0.2, 3) : 0)
    camera.position.set(reducedMotion ? 0 : Math.sin(clock.idle * 0.15) * 0.1, 1.25 + push * 0.1, 8.2 - push * 1.0)
    camera.lookAt(0, 1.3, -1)

    /* sfx theo mốc */
    if (on) {
      if (t >= T_SWING[0]) once('swing', () => sfx.play('whoosh', { volume: 0.4, rate: 0.9, pan: 0.6 }))
      if (t >= T_CLOSE[0] + T_CLOSE[1]) {
        once('click', () => {
          sfx.play('lid_pop', { volume: 0.75, rate: 1.25 })
          sfx.play('bell', { volume: 0.38, delay: 0.12 })
        })
      }
      if (t >= T_TURN[0] + T_TURN[1] * 0.8) once('turn', () => sfx.play('pop', { volume: 0.3, rate: 0.75 }))
      if (t >= T_THROW[0]) once('throw', () => sfx.play('whoosh', { volume: 0.6, rate: 1.25, pan: 0.2 }))
      if (t >= splashT) {
        once('splash', () => {
          sfx.play('pop', { volume: 0.7, rate: 0.42, pan: 0.25 })
          sfx.play('sparkle', { volume: 0.25, delay: 0.15, pan: 0.25 })
        })
      }
      if (t >= T_REVEAL) once('reveal', onReveal)
    }
  })

  const width = viewport.width + 2

  return (
    <>
      <hemisphereLight args={['#ffd2a6', '#3a2633', 0.55]} />
      <directionalLight position={[1.5, 3, 6]} intensity={1.5} color="#ffd8b0" />
      <directionalLight position={[-3.2, 2.4, -9]} intensity={2.4} color="#ffae66" />

      <mesh material={mats.sky}>
        <sphereGeometry args={[95, 32, 16]} />
      </mesh>
      <mesh material={mats.water} rotation-x={-Math.PI / 2} position={[0, WATER_Y, -40]}>
        <planeGeometry args={[180, 92]} />
      </mesh>
      <Skyline />
      <Railing width={width} />
      <SmallLocks
        width={width}
        count={budget({ desktop: 150, mobile: 95, preview: 45 }, preview)}
        clearX={0.55 * lockScale}
        clock={clock}
        calm={calm}
      />

      <group ref={r.lock} visible={false}>
        <mesh ref={r.body} geometry={geos.body} material={mats.brass} position={[0, bodyY, 0]} />
        <group ref={r.shackle}>
          <mesh geometry={geos.shackle} material={mats.steel} position={[0.2, 0, 0]} />
        </group>
      </group>
      <mesh ref={r.key} geometry={geos.key} material={mats.key} visible={false} />
      <points geometry={drops.geometry} material={drops.material} frustumCulled={false} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const recipient = String(data.recipientName || '').trim()
  const sender = String(data.senderName || '').trim()
  const names = useMemo(() => {
    const list = [recipient, sender].filter(Boolean).map((n) => Array.from(n).slice(0, 24).join(''))
    return list.length ? list : ['Mãi bên nhau']
  }, [recipient, sender])
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#2a1830' }}>
      <StageCanvas preview={preview} background="#2a1830" camera={{ position: [0, 1.25, 8.2], fov: 42, near: 0.1, far: 220 }}>
        <LockWorld names={names} started={started || preview} preview={preview} reducedMotion={reducedMotion} onReveal={reveal} />
        <SceneBloom preview={preview} intensity={0.75} threshold={0.88} radius={0.55} />
      </StageCanvas>
    </div>
  )
}
