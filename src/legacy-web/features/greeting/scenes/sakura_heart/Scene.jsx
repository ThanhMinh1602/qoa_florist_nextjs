/**
 * "Hoa anh đào bên hồ": cây anh đào procedural (cành nhánh đệ quy, chùm hoa instanced) trên bờ
 * một hồ phẳng lặng lúc chạng vạng, bóng cây soi xuống nước. Gió nhẹ làm vài cánh rơi.
 * Mở thiệp → cơn gió giật, cánh hoa bay xuống hồ, camera nghiêng dần nhìn xuống mặt nước;
 * cánh đậu xuống tạo gợn tròn rồi trôi vào nét chữ, tên người nhận hiện như nét bút lông ngòi
 * dẹt quét trên mặt nước; đèn lồng ánh sáng từ mặt hồ bay lên → onReveal.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  makePetalGeometry,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { HAND_FONT, SceneBloom, useFontReady, useGlowPoints, useRevealOnce } from '../fireworks/kit'

const TREE_POS = new THREE.Vector3(0, 0.22, -8)
const TREE_H = 4.4
const NAME_Z = -3.2
const RIPPLES = 12

// Camera: nhìn ngang cây + hồ → nghiêng nhìn xuống mặt nước
const CAM_FRONT = { pos: [0, 1.4, 4.5], look: [0, 2.3, -7] }
const CAM_TOP = { pos: [0, 7.2, 3.2], look: [0, 0, -1.6] }

// Mốc (giây sau khi mở thiệp; reducedMotion nhanh 1.6×, camera đứng ở góc nhìn xuống)
const T_GUST = 0.3
const T_CAM = [0.6, 3.0]
const T_LAUNCH = [0.4, 1.2] // cánh rời cành trong khoảng này
const T_INK = [2.4, 2.0]
const T_LANTERN = 4.4
const T_REVEAL = 5.4

const PETAL_COLORS = ['#ffc4d4', '#ffb0c6', '#ffd9e3', '#f7a3bd', '#fff0f4']
const BLOSSOM_TINTS = ['#ffd6e2', '#ffbfd0', '#fff1f5', '#f6a9c0', '#ffe3ea']

/* ------------------------------------------------------------------ */
/* Trời + nước (chung hàm màu trời → phản chiếu khớp)                    */
/* ------------------------------------------------------------------ */

const SKY_GLSL = /* glsl */ `
uniform vec3 uMoonDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec3 skyColor(vec3 d) {
  float h = d.y;
  if (h < 0.0) return vec3(0.02, 0.015, 0.035);
  vec3 col = mix(vec3(0.95, 0.4, 0.3), vec3(0.3, 0.11, 0.27), smoothstep(0.0, 0.2, h));
  col = mix(col, vec3(0.02, 0.018, 0.065), smoothstep(0.16, 0.72, h));
  col += step(0.9965, hash(floor(d.xz / (d.y + 0.25) * 180.0))) * smoothstep(0.3, 0.65, h) * 0.7;
  float m = dot(d, uMoonDir);
  col += vec3(1.0, 0.93, 0.86) * smoothstep(0.99935, 0.99965, m) * 1.3 + vec3(0.45, 0.3, 0.4) * pow(max(m, 0.0), 80.0) * 0.35;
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
uniform vec3 uRip[${RIPPLES}];
varying vec3 vWorld;
float breeze(vec2 p) { return noise(p * 2.2 + uTime * 0.15) * 0.5 + noise(p * vec2(5.1, 3.3) - uTime * 0.2) * 0.25; }
void main() {
  vec2 p = vWorld.xz;
  float e = 0.05;
  float h0 = breeze(p);
  vec3 n = vec3(-(breeze(p + vec2(e, 0.0)) - h0) / e * 0.06, 1.0, -(breeze(p + vec2(0.0, e)) - h0) / e * 0.06);
  float rings = 0.0;
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec3 r = uRip[i];
    if (r.z < 0.0 || r.z > 3.5) continue;
    vec2 dv = p - r.xy;
    float d = length(dv);
    float outer = r.z * 0.55 + 0.05;
    float band = smoothstep(outer, outer - 0.08, d) * smoothstep(outer - 0.6, outer - 0.25, d);
    float ring = cos(d * 40.0 - r.z * 22.0) * band * exp(-r.z * 1.2);
    n.xz += dv / max(d, 0.001) * ring * 0.4;
    rings += abs(ring);
  }
  n = normalize(n);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 R = reflect(-V, n);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  vec3 col = mix(vec3(0.03, 0.022, 0.055), skyColor(normalize(R)), fres);
  col += vec3(0.55, 0.42, 0.6) * rings * 0.22;
  col = mix(col, vec3(0.5, 0.2, 0.25), smoothstep(14.0, 24.0, length(vWorld - cameraPosition)) * 0.6);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

const DIR_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const WORLD_VERT = /* glsl */ `
varying vec3 vWorld;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`

/** Nét bút lông trên mặt nước: alpha chữ × vệt khô của lông bút, quét dần trái → phải. */
const INK_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const INK_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uReveal;
uniform vec3 uColor;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {
  float a = texture2D(uMap, vUv).a;
  float hair = noise(vec2(vUv.x * 10.0, vUv.y * 140.0));
  float dry = smoothstep(0.12, 0.5, hair + a * 0.3);
  float edge = uReveal * 1.2 - 0.1 + (noise(vUv * vec2(5.0, 40.0)) - 0.5) * 0.08;
  float shown = smoothstep(edge + 0.02, edge - 0.05, vUv.x);
  float wet = smoothstep(0.07, 0.0, abs(vUv.x - edge)) * a;
  gl_FragColor = vec4(uColor * (0.82 + 0.25 * hair) + wet * 0.35, a * dry * shown * 0.92);
  #include <colorspace_fragment>
}`

/* ------------------------------------------------------------------ */
/* Cây                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Cây anh đào: nhánh đệ quy, mỗi nhánh một ống thuôn (tự dựng vòng theo khung Frenet) gộp vào
 * MỘT BufferGeometry. Trả { geometry, tips } — tips là đầu cành nhỏ (đặt chùm hoa), toạ độ local.
 */
function growTree(seed, depth) {
  const rand = seededRandom(seed)
  const pos = []
  const nor = []
  const idx = []
  const tips = []
  const tmp = new THREE.Vector3()

  function tube(curve, r0, r1, segs, radial) {
    const frames = curve.computeFrenetFrames(segs, false)
    const base = pos.length / 3
    for (let i = 0; i <= segs; i += 1) {
      const u = i / segs
      const P = curve.getPointAt(u)
      const r = lerp(r0, r1, u)
      for (let j = 0; j <= radial; j += 1) {
        const v = (j / radial) * Math.PI * 2
        tmp.copy(frames.normals[i]).multiplyScalar(Math.cos(v)).addScaledVector(frames.binormals[i], Math.sin(v))
        nor.push(tmp.x, tmp.y, tmp.z)
        pos.push(P.x + tmp.x * r, P.y + tmp.y * r, P.z + tmp.z * r)
      }
    }
    for (let i = 0; i < segs; i += 1) {
      for (let j = 0; j < radial; j += 1) {
        const a = base + i * (radial + 1) + j
        const b = a + radial + 1
        idx.push(a, b, a + 1, b, b + 1, a + 1)
      }
    }
  }

  function branch(p0, dir, len, r0, level) {
    const d = dir.clone()
    const p = p0.clone()
    const pts = [p0.clone()]
    for (let k = 0; k < 3; k += 1) {
      d.x += (rand() - 0.5) * 0.35
      d.z += (rand() - 0.5) * 0.35
      d.y += (rand() - 0.5) * 0.2 - (level < depth ? 0.05 : 0) // cành anh đào xoè ngang
      d.normalize()
      p.addScaledVector(d, len / 3)
      pts.push(p.clone())
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    const r1 = r0 * 0.62
    tube(curve, r0, r1, level === depth ? 8 : 4, level >= depth - 1 ? 7 : 5)
    if (level <= 1) {
      tips.push(p.clone(), curve.getPointAt(0.5))
      return
    }
    const n = level >= depth ? 3 : rand() < 0.45 ? 3 : 2
    for (let c = 0; c < n; c += 1) {
      const axis = new THREE.Vector3(rand() - 0.5, rand() * 0.3, rand() - 0.5).cross(d).normalize()
      const child = d.clone().applyAxisAngle(axis, 0.45 + rand() * 0.5)
      child.y = child.y * 0.75 + 0.14
      child.normalize()
      const from = curve.getPointAt(level >= depth ? 0.7 + rand() * 0.3 : 0.6 + rand() * 0.4)
      branch(from, child, len * (0.7 + rand() * 0.12), r1 * 0.95, level - 1)
    }
  }

  branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, 1, 0), 1.25, 0.17, depth)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geometry.setIndex(idx)
  geometry.computeBoundingBox()
  return { geometry, tips }
}

/** Hoa anh đào 5 cánh có khía, trắng → hồng (màu instance nhân thêm). */
function makeBlossomTexture() {
  const S = 128
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')
  ctx.translate(S / 2, S / 2)
  const r = S * 0.47
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
  g.addColorStop(0, '#ff9fbf')
  g.addColorStop(0.3, '#fff3f7')
  g.addColorStop(1, '#ffd0de')
  ctx.fillStyle = g
  for (let i = 0; i < 5; i += 1) {
    ctx.save()
    ctx.rotate((i / 5) * Math.PI * 2)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.bezierCurveTo(-r * 0.5, -r * 0.3, -r * 0.48, -r * 0.95, -r * 0.13, -r)
    ctx.lineTo(0, -r * 0.86)
    ctx.lineTo(r * 0.13, -r)
    ctx.bezierCurveTo(r * 0.48, -r * 0.95, r * 0.5, -r * 0.3, 0, 0)
    ctx.fill()
    ctx.restore()
  }
  ctx.fillStyle = '#c2185b'
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2
    ctx.beginPath()
    ctx.arc(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2, 2.6, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Tên kiểu ngòi bút dẹt: vẽ chữ nhiều lần dọc nét ngòi 45° → nét dày-mảnh như thư pháp. */
function makeBrushName(text) {
  const fontSize = 140
  const nib = 9
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const font = `600 ${fontSize}px ${HAND_FONT}`
  ctx.font = font
  const label = Array.from(text).slice(0, 26).join('')
  const pad = 40
  canvas.width = Math.ceil(ctx.measureText(label).width + pad * 2 + nib * 2)
  canvas.height = Math.ceil(fontSize * 1.6)
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  for (let k = -nib; k <= nib; k += 1.5) ctx.fillText(label, canvas.width / 2 + k * 0.7, canvas.height / 2 - k * 0.7)
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const ink = []
  for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) if (data[(y * width + x) * 4 + 3] > 140) ink.push(x / width, y / height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, aspect: width / height, ink, dispose: () => texture.dispose() }
}

function TreeView({ tree, mats, mirror, swayRef }) {
  const ref = useRef(null)
  const group = useRef(null)
  useEffect(() => {
    const m = ref.current
    if (!m) return
    m.instanceMatrix.array.set(tree.matrices)
    m.instanceMatrix.needsUpdate = true
    const c = new THREE.Color()
    for (let i = 0; i < tree.count; i += 1) m.setColorAt(i, c.set(BLOSSOM_TINTS[i % BLOSSOM_TINTS.length]))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [tree])
  useFrame(() => {
    if (group.current) group.current.rotation.z = swayRef.current
  })
  return (
    <group scale={mirror ? [1, -1, 1] : 1} renderOrder={mirror ? -1 : 0}>
      <group ref={group} position={TREE_POS} scale={tree.scale}>
        <mesh geometry={tree.geometry} material={mirror ? mats.barkMirror : mats.bark} renderOrder={mirror ? -1 : 0} />
        <instancedMesh
          ref={ref}
          args={[mats.blossomGeo, mirror ? mats.blossomMirror : mats.blossom, tree.count]}
          frustumCulled={false}
          renderOrder={mirror ? -1 : 0}
        />
      </group>
      <mesh position={[0, -0.25, -8.3]} scale={[3.6, 0.55, 2.2]} material={mirror ? mats.bankMirror : mats.bank} renderOrder={mirror ? -1 : 0}>
        <sphereGeometry args={[1, 24, 12]} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* World                                                               */
/* ------------------------------------------------------------------ */

function PondWorld({ name, started, preview, reducedMotion, onReveal }) {
  const { size, camera } = useThree()
  const sfx = useSfx()
  const clock = useTimeline(started, reducedMotion ? 1.6 : 1)
  const fontReady = useFontReady(name, `600 140px ${HAND_FONT}`)
  useSfxLoop('wind', started && !preview, { volume: 0.4 })
  useSfxLoop('water_lap', started && !preview, { volume: 0.22 })
  const aspect = size.width / size.height

  /* Cây + chùm hoa */
  const blossomTotal = budget({ desktop: 2200, mobile: 1300, preview: 520 }, preview)
  const tree = useDisposable(() => {
    const { geometry, tips } = growTree(20251, preview ? 5 : 6)
    const box = geometry.boundingBox
    const scale = TREE_H / Math.max(0.1, box.max.y - box.min.y)
    const rand = seededRandom(4)
    const per = Math.max(1, Math.floor(blossomTotal / tips.length))
    const count = per * tips.length
    const matrices = new Float32Array(count * 16)
    const o = new THREE.Object3D()
    let k = 0
    tips.forEach((tip) => {
      for (let i = 0; i < per; i += 1) {
        const rr = Math.cbrt(rand())
        const a = rand() * Math.PI * 2
        const b = Math.acos(rand() * 2 - 1)
        o.position.set(
          tip.x + Math.sin(b) * Math.cos(a) * 0.34 * rr,
          tip.y + Math.cos(b) * 0.22 * rr + 0.05,
          tip.z + Math.sin(b) * Math.sin(a) * 0.34 * rr,
        )
        o.rotation.set((rand() - 0.5) * 1.4, (rand() - 0.5) * 1.4, rand() * Math.PI * 2)
        o.scale.setScalar((0.085 + rand() * 0.05) / scale)
        o.updateMatrix()
        o.matrix.toArray(matrices, k * 16)
        k += 1
      }
    })
    // Điểm rời cành (world) cho cánh hoa
    const worldTips = tips.map((t) => t.clone().multiplyScalar(scale).add(TREE_POS))
    return { geometry, matrices, count, scale, worldTips, dispose: () => geometry.dispose() }
  }, [preview, blossomTotal])

  const mats = useDisposable(() => {
    const blossomTex = makeBlossomTexture()
    const m = {
      blossomTex,
      blossomGeo: new THREE.PlaneGeometry(1, 1),
      petalGeo: makePetalGeometry({ width: 0.085, length: 0.1, cup: 0.35, curl: 0.2, segmentsX: 4, segmentsY: 4 }),
      bark: new THREE.MeshLambertMaterial({ color: '#3b2a2e' }),
      barkMirror: new THREE.MeshBasicMaterial({ color: '#1b1220', transparent: true, opacity: 0.55, depthWrite: false }),
      blossom: new THREE.MeshLambertMaterial({ map: blossomTex, alphaTest: 0.45, side: THREE.DoubleSide, emissive: '#3a1626' }),
      blossomMirror: new THREE.MeshBasicMaterial({ map: blossomTex, alphaTest: 0.45, side: THREE.DoubleSide, color: '#8a5a72', transparent: true, opacity: 0.5, depthWrite: false }),
      bank: new THREE.MeshLambertMaterial({ color: '#2a2034' }),
      bankMirror: new THREE.MeshBasicMaterial({ color: '#130d1a', transparent: true, opacity: 0.6, depthWrite: false }),
      hills: new THREE.MeshBasicMaterial({ color: '#3a2448' }),
      petal: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: '#4a1e2e' }),
      lantern: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc27a').multiplyScalar(2.2), toneMapped: false }),
      sky: new THREE.ShaderMaterial({
        vertexShader: DIR_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uMoonDir: { value: new THREE.Vector3(0.35, 0.42, -1).normalize() } },
      }),
      water: new THREE.ShaderMaterial({
        vertexShader: WORLD_VERT,
        fragmentShader: WATER_FRAG,
        depthWrite: false,
        uniforms: {
          uMoonDir: { value: new THREE.Vector3(0.35, 0.42, -1).normalize() },
          uTime: { value: 0 },
          uRip: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector3(0, 0, -1)) },
        },
      }),
      ink: new THREE.ShaderMaterial({
        vertexShader: INK_VERT,
        fragmentShader: INK_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: { uMap: { value: null }, uReveal: { value: 0 }, uColor: { value: new THREE.Color('#fff1e6') } },
      }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture || v?.isBufferGeometry) && v.dispose()) // không gọi lại chính m.dispose
    return m
  }, [])

  /* Tên bút lông trên mặt nước */
  const brush = useDisposable(() => (fontReady ? makeBrushName(name) : null), [fontReady, name])
  const inkW = Math.min(7.95 * aspect * 0.84, 4.4)
  const inkH = brush ? inkW / brush.aspect : 1
  useEffect(() => {
    mats.ink.uniforms.uMap.value = brush?.texture ?? null
  }, [mats, brush])

  /* Cánh hoa: N cánh viết tên + vài cánh rơi lác đác (ambient) */
  const nameN = budget({ desktop: 640, mobile: 420, preview: 200 }, preview)
  const ambientN = budget({ desktop: 46, mobile: 30, preview: 14 }, preview)
  const total = nameN + ambientN
  const petalRef = useRef(null)
  const petals = useMemo(() => {
    const rand = seededRandom(9)
    const tips = tree.worldTips
    const list = []
    for (let i = 0; i < total; i += 1) {
      const tip = tips[Math.floor(rand() * tips.length)]
      const isName = i < nameN
      list.push({
        isName,
        start: tip.clone(),
        land: new THREE.Vector3(),
        target: new THREE.Vector3(),
        launch: T_LAUNCH[0] + rand() * T_LAUNCH[1],
        flight: 1.4 + rand() * 0.5,
        drift: 1.0 + rand() * 0.4,
        yaw: rand() * Math.PI * 2,
        spin: [rand() * 6 - 3, rand() * 6 - 3, rand() * 6 - 3],
        ph: rand() * 10,
        s: 0.8 + rand() * 0.5,
        // ambient: rơi chậm từ cành rồi trôi trên mặt nước
        p: tip.clone(),
        age: -rand() * 9,
        rippled: false,
      })
    }
    return list
  }, [tree, total, nameN])

  // Đích của cánh theo nét chữ (chờ font). Điểm đậu = đích + lệch ngẫu nhiên → trôi vào nét.
  useEffect(() => {
    if (!brush || !brush.ink.length) return
    const rand = seededRandom(13)
    petals.forEach((p) => {
      if (!p.isName) return
      const k = Math.floor(rand() * (brush.ink.length / 2)) * 2
      p.target.set((brush.ink[k] - 0.5) * inkW, 0.018, NAME_Z + (brush.ink[k + 1] - 0.5) * inkH)
      const a = rand() * Math.PI * 2
      const d = 0.25 + rand() * 0.6
      p.land.set(p.target.x + Math.cos(a) * d, 0.018, p.target.z + Math.sin(a) * d)
    })
  }, [brush, petals, inkW, inkH])

  useEffect(() => {
    const m = petalRef.current
    if (!m) return
    const c = new THREE.Color()
    for (let i = 0; i < total; i += 1) m.setColorAt(i, c.set(PETAL_COLORS[i % PETAL_COLORS.length]))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [total])

  /* Đèn lồng ánh sáng bay lên từ mặt hồ (lặp mãi sau reveal) + bóng sáng dưới nước */
  const lanternN = budget({ desktop: 12, mobile: 9, preview: 6 }, preview)
  const lanternRef = useRef(null)
  const glow = useGlowPoints(lanternN * 2)
  const lanterns = useMemo(() => {
    const rand = seededRandom(21)
    return Array.from({ length: lanternN }, (_, i) => {
      const side = i % 2 ? 1 : -1
      return {
        x: side * (0.4 + rand() * 1.6),
        z: NAME_Z + (rand() - 0.3) * 2.4,
        delay: i * 0.28 + rand() * 0.2,
        speed: 0.32 + rand() * 0.18,
        ph: rand() * 6,
      }
    })
  }, [lanternN])
  useEffect(() => {
    lanterns.forEach((_, i) => glow.col.set([1.6, 1.0, 0.5], i * 3))
    lanterns.forEach((_, i) => glow.col.set([0.9, 0.5, 0.25], (lanternN + i) * 3))
  }, [lanterns, glow, lanternN])

  const swayRef = useRef(0)
  const sim = useMemo(
    () => ({ o: new THREE.Object3D(), v: new THREE.Vector3(), look: new THREE.Vector3(), rip: 0, lastRip: -1, lastDrip: -1, fired: {} }),
    [],
  )
  const once = (key, fn) => {
    if (sim.fired[key]) return
    sim.fired[key] = true
    fn()
  }
  const addRipple = (x, z, now) => {
    if (now - sim.lastRip < 0.09) return
    sim.lastRip = now
    mats.water.uniforms.uRip.value[sim.rip].set(x, z, 0)
    sim.rip = (sim.rip + 1) % RIPPLES
  }

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const on = started
    const now = clock.idle
    mats.water.uniforms.uTime.value = now
    mats.water.uniforms.uRip.value.forEach((r) => {
      if (r.z >= 0) r.z += dt
    })

    /* Gió: cây rung nhẹ, mạnh hơn lúc giật */
    const gust = on ? Math.sin(progress(t, T_GUST, 2.2) * Math.PI) : 0
    swayRef.current = (Math.sin(now * 0.7) * 0.006 + gust * 0.02 * Math.sin(now * 3.1)) * (reducedMotion ? 0.3 : 1)

    /* Camera */
    const k = reducedMotion ? 1 : easeInOutCubic(on ? progress(t, ...T_CAM) : 0)
    camera.position.set(lerp(CAM_FRONT.pos[0], CAM_TOP.pos[0], k), lerp(CAM_FRONT.pos[1], CAM_TOP.pos[1], k), lerp(CAM_FRONT.pos[2], CAM_TOP.pos[2], k))
    sim.look.set(lerp(CAM_FRONT.look[0], CAM_TOP.look[0], k), lerp(CAM_FRONT.look[1], CAM_TOP.look[1], k), lerp(CAM_FRONT.look[2], CAM_TOP.look[2], k))
    camera.lookAt(sim.look)

    /* Cánh hoa */
    const m = petalRef.current
    const o = sim.o
    if (m) {
      for (let i = 0; i < total; i += 1) {
        const p = petals[i]
        let visible = true
        if (p.isName && on && brush) {
          const ft = t - p.launch
          if (ft < 0) visible = false
          else if (ft < p.flight) {
            // Bay: rời cành → gió đẩy về phía trước → đậu mặt nước; lộn vòng
            const f = ft / p.flight
            const e = easeInOutCubic(f)
            sim.v.set(lerp(p.start.x, p.land.x, 0.5) + Math.sin(p.ph) * 0.8, Math.max(p.start.y, 2) + 0.6, lerp(p.start.z, p.land.z, 0.55))
            const g = 1 - e
            o.position.set(
              g * g * p.start.x + 2 * g * e * sim.v.x + e * e * p.land.x,
              g * g * p.start.y + 2 * g * e * sim.v.y + e * e * p.land.y,
              g * g * p.start.z + 2 * g * e * sim.v.z + e * e * p.land.z,
            )
            o.rotation.set(p.spin[0] * ft, p.spin[1] * ft, p.spin[2] * ft)
          } else {
            // Đậu: gợn tròn, rồi trôi vào nét chữ và nằm phẳng
            if (!p.rippled) {
              p.rippled = true
              addRipple(p.land.x, p.land.z, now)
              if (now - sim.lastDrip > 0.22) {
                sim.lastDrip = now
                sfx.play('pop', { volume: 0.12, rate: 1.9 + Math.random() * 0.5, pan: (p.land.x / 2.5) * 0.7 }) // giọt chạm nước
              }
            }
            const d = easeOutCubic(Math.min(1, (ft - p.flight) / p.drift))
            const bob = Math.sin(now * 1.3 + p.ph) * 0.006
            o.position.set(lerp(p.land.x, p.target.x, d), p.target.y + bob, lerp(p.land.z, p.target.z, d))
            o.rotation.set(-Math.PI / 2 + Math.sin(now + p.ph) * 0.05, 0, p.yaw + Math.sin(now * 0.4 + p.ph) * 0.1)
          }
        } else if (p.isName) {
          visible = false
        } else {
          // Ambient: rơi lả tả xuống hồ, trôi một lúc rồi chìm (mờ = thu nhỏ), quay lại cành
          p.age += dt
          if (p.age < 0) visible = false
          else if (p.p.y > 0.02) {
            p.p.y -= (0.45 + gust * 0.4) * dt
            p.p.z += (0.35 + gust * 1.6) * dt
            p.p.x += Math.sin(now * 0.9 + p.ph) * 0.25 * dt
            o.position.copy(p.p)
            o.rotation.set(p.spin[0] * now, p.spin[1] * now, p.spin[2] * now)
          } else {
            if (!p.rippled) {
              p.rippled = true
              p.floatAt = p.age
              addRipple(p.p.x, p.p.z, now)
            }
            p.p.y = 0.016
            p.p.z += 0.05 * dt
            o.position.copy(p.p)
            o.rotation.set(-Math.PI / 2, 0, p.yaw + now * 0.05)
            if (p.age - p.floatAt > 7) {
              p.p.copy(tree.worldTips[Math.floor(Math.random() * tree.worldTips.length)])
              p.age = -Math.random() * 3
              p.rippled = false
            }
          }
        }
        o.scale.setScalar(visible ? p.s : 0)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      }
      m.instanceMatrix.needsUpdate = true
    }

    /* Nét bút lông */
    mats.ink.uniforms.uReveal.value = on ? easeInOutCubic(progress(t, ...T_INK)) : 0

    /* Đèn lồng */
    const lm = lanternRef.current
    if (lm) {
      lanterns.forEach((l, i) => {
        const age = on ? t - T_LANTERN - l.delay : -1
        let y = -1
        let s = 0
        if (age >= 0) {
          const life = 9
          const a = age % life
          y = 0.05 + a * l.speed
          s = Math.min(1, a * 1.5) * (1 - progress(a, life - 1.2, 1.2))
        }
        o.position.set(l.x + Math.sin(now * 0.6 + l.ph) * 0.12, y, l.z + Math.cos(now * 0.5 + l.ph) * 0.1)
        o.rotation.set(0, now * 0.3 + l.ph, 0)
        o.scale.setScalar(s)
        o.updateMatrix()
        lm.setMatrixAt(i, o.matrix)
        glow.pos.set([o.position.x, y + 0.02, o.position.z], i * 3)
        glow.size[i] = 0.55 * s
        glow.alpha[i] = 0.75 * s
        // Bóng sáng trên nước: mờ dần khi đèn lên cao
        glow.pos.set([o.position.x, 0.02, o.position.z], (lanternN + i) * 3)
        glow.size[lanternN + i] = 0.5 * s
        glow.alpha[lanternN + i] = 0.5 * s * Math.max(0, 1 - y / 3)
      })
      lm.instanceMatrix.needsUpdate = true
      glow.update()
    }

    /* sfx theo mốc */
    if (on) {
      if (t >= T_GUST) once('gust', () => sfx.play('whoosh', { volume: 0.5, rate: 0.8 }))
      if (t >= T_INK[0]) once('ink', () => sfx.play('sparkle', { volume: 0.3, rate: 0.8 }))
      if (t >= T_INK[0] + T_INK[1] * 0.9) once('inkDone', () => sfx.play('chime', { volume: 0.4 }))
      if (t >= T_LANTERN) once('lantern', () => sfx.play('lantern_whoosh', { volume: 0.45 }))
      if (t >= T_REVEAL) once('reveal', onReveal)
    }
  })

  return (
    <>
      <hemisphereLight args={['#f6b9c4', '#2a1f36', 0.95]} />
      <directionalLight position={[4, 5, -12]} intensity={1.1} color="#ffb08a" />
      <directionalLight position={[-2, 4, 6]} intensity={0.75} color="#ffd6e0" />

      <mesh material={mats.sky} renderOrder={-3}>
        <sphereGeometry args={[60, 32, 16]} />
      </mesh>
      <mesh material={mats.water} rotation-x={-Math.PI / 2} position={[0, 0, -6]} renderOrder={-2}>
        <planeGeometry args={[60, 40]} />
      </mesh>
      {/* Đồi xa */}
      <mesh position={[-7, -1.2, -24]} scale={[11, 3.2, 3]} material={mats.hills}>
        <sphereGeometry args={[1, 24, 12]} />
      </mesh>
      <mesh position={[8, -1.6, -26]} scale={[12, 3.4, 3]} material={mats.hills}>
        <sphereGeometry args={[1, 24, 12]} />
      </mesh>

      <TreeView tree={tree} mats={mats} swayRef={swayRef} />
      {!preview && <TreeView tree={tree} mats={mats} swayRef={swayRef} mirror />}

      {brush && (
        <mesh material={mats.ink} rotation-x={-Math.PI / 2} position={[0, 0.006, NAME_Z]} scale={[inkW, inkH, 1]} renderOrder={1}>
          <planeGeometry args={[1, 1]} />
        </mesh>
      )}
      <instancedMesh key={total} ref={petalRef} args={[mats.petalGeo, mats.petal, total]} frustumCulled={false} />
      <instancedMesh key={`l${lanternN}`} ref={lanternRef} args={[undefined, mats.lantern, lanternN]} frustumCulled={false}>
        <cylinderGeometry args={[0.07, 0.06, 0.13, 8]} />
      </instancedMesh>
      <points geometry={glow.geometry} material={glow.material} frustumCulled={false} renderOrder={2} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#1a1230' }}>
      <StageCanvas preview={preview} background="#1a1230" camera={{ position: CAM_FRONT.pos, fov: 45, near: 0.1, far: 140 }}>
        <PondWorld name={name} started={started || preview} preview={preview} reducedMotion={reducedMotion} onReveal={reveal} />
        <SceneBloom preview={preview} intensity={0.8} threshold={0.82} radius={0.6} />
      </StageCanvas>
    </div>
  )
}
