/**
 * "Trái tim đập": trái tim thuỷ tinh procedural (mặt ẩn → mesh, shader fresnel + lõi sáng) đập
 * theo nhịp lub-dub thật; mỗi nhịp toả vòng sáng hình tim (SDF trong shader) + tia lửa.
 * Mở thiệp: tim đập nhanh dần, một đường điện tim (ECG) chạy ngang màn hình rồi
 * co lại thành nét chữ tên người nhận (mỗi điểm trên đường ECG bay về đúng vị trí theo trục x) → onReveal.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  easeInOutCubic,
  lerp,
  makeGlowTexture,
  progress,
  seededRandom,
  smoothstep,
  useDisposable,
  useTextPoints,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx } from '../../stage/sfx'
import { Backdrop, SceneBloom, safeColor, useGlowPoints, useRevealOnce } from '../fireworks/kit'
import { makeHeartGeometry } from './heart'

const BG = '#12030a'
const HEART_Y = 1.85
const HEART_SIZE = 1.85
const NAME_Y = 0.45
const RINGS = 6

// Mốc (giây sau khi mở). reducedMotion: nhanh gấp TIME_REDUCED, bỏ chạy ECG.
const T_TRACE = [1.4, 3.2]
const T_MORPH = [4.9, 2.2]
const T_REVEAL = 7.3
const TIME_REDUCED = 4

const gauss = (x, c, w) => Math.exp(-(((x - c) / w) ** 2))

/** Nhịp lub-dub: tb = giây kể từ đầu nhịp. Khớp sfx 'heartbeat' (dub sau ~0.26 s). */
function beatPulse(tb) {
  return gauss(tb, 0.035, 0.05) + 0.62 * gauss(tb, 0.29, 0.065)
}

/** Khung hình theo tỉ lệ màn: dọc thì lùi camera + fov rộng. */
function frameFor(aspect) {
  const portrait = aspect < 0.8
  const fov = portrait ? 50 : 40
  const z = portrait ? 6.6 : 7.2
  const visibleH = 2 * z * Math.tan(THREE.MathUtils.degToRad(fov / 2))
  return { fov, z, visibleW: visibleH * aspect }
}

/* ------------------------------------------------------------------ */
/* Trái tim thuỷ tinh                                                  */
/* ------------------------------------------------------------------ */

const GLASS_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
void main() {
  vObj = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`

const GLASS_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uDeep;
uniform float uBeat;
uniform float uGlow;
uniform float uTime;
varying vec3 vN;
varying vec3 vV;
varying vec3 vObj;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(vV);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 3.0);
  // Thân: chỗ dày (nhìn thẳng) đậm màu, rìa mỏng trong — giả tán xạ trong thuỷ tinh màu
  vec3 body = mix(uDeep, uColor, pow(ndv, 1.4));
  // Lõi sáng bên trong, bùng theo nhịp
  float core = pow(ndv, 3.5) * (0.3 + 1.1 * uBeat) * uGlow;
  // Vân khúc xạ giả: dải sáng mảnh trôi chậm trong khối
  float caustic = smoothstep(0.82, 0.98, sin(vObj.y * 7.0 + vObj.x * 3.0 + N.x * 4.0 + uTime * 0.6) * 0.5 + 0.5);
  vec3 R = reflect(-V, N);
  vec3 L1 = normalize(vec3(-0.45, 0.75, 0.6));
  vec3 L2 = normalize(vec3(0.75, 0.1, 0.45));
  float spec = pow(max(dot(R, L1), 0.0), 90.0) * 2.2 + pow(max(dot(R, L2), 0.0), 22.0) * 0.4;
  vec3 col = body * 0.8
    + uColor * core * 1.7
    + vec3(1.0, 0.82, 0.88) * fres * (0.75 + 0.5 * uBeat)
    + uColor * caustic * 0.18 * ndv
    + vec3(spec);
  float a = 0.74 + 0.26 * fres;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`

function GlassHeart({ accent, beat, geometry }) {
  const ref = useRef()
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLASS_VERT,
        fragmentShader: GLASS_FRAG,
        transparent: true,
        uniforms: {
          uColor: { value: new THREE.Color(accent) },
          uDeep: { value: new THREE.Color(accent).multiplyScalar(0.18) },
          uBeat: { value: 0 },
          uGlow: { value: 0.6 },
          uTime: { value: 0 },
        },
      }),
    [accent],
  )
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const p = beat.pulse
    // Co bóp: phình ngang nhiều hơn dọc một chút
    g.scale.set(1 + 0.085 * p * beat.amp, 1 + 0.065 * p * beat.amp, 1 + 0.08 * p * beat.amp)
    g.rotation.y = Math.sin(beat.time * 0.45) * 0.38
    g.rotation.z = Math.sin(beat.time * 0.31) * 0.04
    g.position.y = HEART_Y + Math.sin(beat.time * 0.7) * 0.04
    material.uniforms.uBeat.value = p
    material.uniforms.uGlow.value = beat.glow
    material.uniforms.uTime.value = beat.time
  })
  return (
    <group ref={ref} position={[0, HEART_Y, 0]}>
      <mesh args={[geometry, material]} />
    </group>
  )
}

/** Quầng sáng sau tim (sprite additive), bùng theo nhịp. */
function HeartHalo({ accent, beat }) {
  const ref = useRef()
  const texture = useDisposable(() => makeGlowTexture(128, { hardness: 0.08 }), [])
  useFrame(() => {
    const s = ref.current
    if (!s) return
    s.material.opacity = (0.28 + 0.4 * beat.pulse) * beat.glow
    s.scale.setScalar(3.4 + 0.5 * beat.pulse)
  })
  return (
    <sprite ref={ref} position={[0, HEART_Y, -0.8]}>
      <spriteMaterial map={texture} color={accent} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  )
}

/* ------------------------------------------------------------------ */
/* Vòng sáng hình tim (SDF) — một plane, tối đa RINGS vòng cùng lúc      */
/* ------------------------------------------------------------------ */

const RING_VERT = /* glsl */ `
varying vec2 vP;
uniform float uHalf;
void main() {
  vP = (uv - 0.5) * 2.0 * uHalf;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const RING_FRAG = /* glsl */ `
uniform float uAges[${RINGS}];
uniform float uHeight;
uniform vec3 uColor;
varying vec2 vP;
float dot2(vec2 v) { return dot(v, v); }
// SDF trái tim 2D (Inigo Quilez): đáy nhọn ở (0,0), cao ~1.1
float sdHeart(vec2 p) {
  p.x = abs(p.x);
  if (p.y + p.x > 1.0) return sqrt(dot2(p - vec2(0.25, 0.75))) - sqrt(2.0) / 4.0;
  return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
}
void main() {
  float glow = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    float age = uAges[i];
    if (age < 0.0 || age >= 1.0) continue;
    float s = uHeight * (1.0 + age * 1.7) / 1.1;
    vec2 p = vP / s + vec2(0.0, 0.55);
    float d = abs(sdHeart(p)) * s;
    float width = 0.018 + 0.05 * age;
    float fade = (1.0 - age) * (1.0 - age);
    glow += exp(-d / width) * fade;
  }
  if (glow < 0.004) discard;
  gl_FragColor = vec4(uColor * glow * 1.6, glow);
  #include <colorspace_fragment>
}`

function HeartRings({ accent, beat }) {
  const half = 4.5
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uAges: { value: new Array(RINGS).fill(-1) },
          uHeight: { value: HEART_SIZE },
          uHalf: { value: half },
          uColor: { value: new THREE.Color(accent).lerp(new THREE.Color('#ffd6e0'), 0.25) },
        },
      }),
    [accent],
  )
  useFrame(() => {
    const ages = material.uniforms.uAges.value
    for (let i = 0; i < RINGS; i += 1) ages[i] = beat.rings[i]
  })
  return (
    <mesh position={[0, HEART_Y, -0.35]} material={material}>
      <planeGeometry args={[half * 2, half * 2]} />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/* Tia lửa mỗi nhịp (CPU sim, glow points)                              */
/* ------------------------------------------------------------------ */

function Sparks({ count, accent, beat, surface }) {
  const gp = useGlowPoints(count, { soft: 1.4 })
  const sim = useMemo(
    () => ({ v: new Float32Array(count * 3), life: new Float32Array(count), next: 0, seen: -1 }),
    [count],
  )
  const colors = useMemo(() => [new THREE.Color(accent), new THREE.Color('#ffd1dc'), new THREE.Color('#ffe8b0')], [accent])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const { v, life } = sim
    if (beat.index !== sim.seen) {
      sim.seen = beat.index
      if (beat.emit > 0) {
        const n = Math.min(count, Math.round(beat.emit))
        for (let k = 0; k < n; k += 1) {
          const i = sim.next
          sim.next = (sim.next + 1) % count
          const s = Math.floor(Math.random() * (surface.length / 3)) * 3
          const x = surface[s]
          const y = surface[s + 1]
          const z = surface[s + 2]
          const len = Math.hypot(x, y, z) || 1
          const speed = 0.6 + Math.random() * 1.6
          gp.pos[i * 3] = x * 1.05
          gp.pos[i * 3 + 1] = y * 1.05 + HEART_Y
          gp.pos[i * 3 + 2] = z * 1.05
          v[i * 3] = (x / len) * speed
          v[i * 3 + 1] = (y / len) * speed + 0.3
          v[i * 3 + 2] = (z / len) * speed
          life[i] = 1
          const c = colors[k % colors.length]
          gp.col[i * 3] = c.r
          gp.col[i * 3 + 1] = c.g
          gp.col[i * 3 + 2] = c.b
          gp.size[i] = 0.03 + Math.random() * 0.05
        }
      }
    }
    const drag = Math.exp(-1.8 * dt)
    for (let i = 0; i < count; i += 1) {
      if (life[i] <= 0) {
        gp.alpha[i] = 0
        continue
      }
      life[i] -= dt / 1.5
      v[i * 3] *= drag
      v[i * 3 + 1] = v[i * 3 + 1] * drag + 0.25 * dt
      v[i * 3 + 2] *= drag
      gp.pos[i * 3] += v[i * 3] * dt
      gp.pos[i * 3 + 1] += v[i * 3 + 1] * dt
      gp.pos[i * 3 + 2] += v[i * 3 + 2] * dt
      gp.alpha[i] = Math.max(0, life[i]) ** 1.5
    }
    gp.update()
  })

  return <points args={[gp.geometry, gp.material]} frustumCulled={false} />
}

/** Bụi sáng trôi chậm làm nền (cố định, chỉ nhấp nháy theo nhịp). */
function Dust({ count, accent, beat }) {
  const gp = useGlowPoints(count, { soft: 2 })
  const seeds = useMemo(() => {
    const rand = seededRandom(31)
    return Array.from({ length: count }, () => [rand() * 12 - 6, rand() * 9 - 3.5, -4 - rand() * 6, rand() * 6.28, 0.04 + rand() * 0.08])
  }, [count])
  useEffect(() => {
    const c = new THREE.Color(accent).lerp(new THREE.Color('#ffffff'), 0.5)
    seeds.forEach((s, i) => {
      gp.col[i * 3] = c.r
      gp.col[i * 3 + 1] = c.g
      gp.col[i * 3 + 2] = c.b
      gp.size[i] = s[4]
    })
  }, [gp, seeds, accent])
  useFrame(() => {
    const t = beat.time
    seeds.forEach((s, i) => {
      gp.pos[i * 3] = s[0] + Math.sin(t * 0.1 + s[3]) * 0.3
      gp.pos[i * 3 + 1] = s[1] + ((t * 0.05 + s[3]) % 1) * 0.6
      gp.pos[i * 3 + 2] = s[2]
      gp.alpha[i] = (0.25 + 0.2 * Math.sin(t * 0.8 + s[3] * 3)) * (0.7 + 0.5 * beat.pulse)
    })
    gp.update()
  })
  return <points args={[gp.geometry, gp.material]} frustumCulled={false} />
}

/* ------------------------------------------------------------------ */
/* Đường ECG → chữ viết tay                                            */
/* ------------------------------------------------------------------ */

/** Một chu kỳ điện tim u∈[0,1): P nhỏ, QRS nhọn, T tròn. */
function ecgWave(u) {
  return (
    0.12 * gauss(u, 0.14, 0.035) -
    0.1 * gauss(u, 0.3, 0.012) +
    0.95 * gauss(u, 0.335, 0.014) -
    0.28 * gauss(u, 0.37, 0.014) +
    0.24 * gauss(u, 0.58, 0.055)
  )
}

/** N điểm đều theo độ dài cung trên đường ECG rộng `width` → { pos, u } (u = tiến độ 0..1 dọc đường). */
function ecgPoints(count, width, amp, cycles) {
  const S = 3000
  const xs = new Float32Array(S)
  const ys = new Float32Array(S)
  const acc = new Float32Array(S)
  for (let i = 0; i < S; i += 1) {
    const f = i / (S - 1)
    xs[i] = (f - 0.5) * width
    ys[i] = ecgWave((f * cycles + 0.55) % 1) * amp
    if (i > 0) acc[i] = acc[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])
  }
  const total = acc[S - 1]
  const pos = new Float32Array(count * 3)
  const u = new Float32Array(count)
  let j = 0
  for (let i = 0; i < count; i += 1) {
    const target = (i / (count - 1)) * total
    while (j < S - 2 && acc[j + 1] < target) j += 1
    const f = (target - acc[j]) / Math.max(acc[j + 1] - acc[j], 1e-6)
    pos[i * 3] = lerp(xs[j], xs[j + 1], f)
    pos[i * 3 + 1] = lerp(ys[j], ys[j + 1], f)
    pos[i * 3 + 2] = 0
    u[i] = (pos[i * 3] / width) + 0.5 // tiến độ theo x: đầu quét đi ngang đều
  }
  return { pos, u }
}

const ECG_VERT = /* glsl */ `
attribute vec3 aEcg;
attribute float aU;
attribute float aSeed;
uniform float uHead;
uniform float uMorph;
uniform float uBeat;
uniform float uTime;
uniform float uSize;
varying float vAlpha;
varying float vHot;
varying float vName;
void main() {
  float shown = 1.0 - smoothstep(uHead - 0.012, uHead, aU);
  float local = clamp((uMorph - aU * 0.45) / 0.55, 0.0, 1.0);
  float e = local * local * (3.0 - 2.0 * local);
  vec3 p = mix(aEcg, position, e);
  // Bay vòng cung nhẹ khi co về nét chữ
  p.y += sin(e * 3.14159) * (aSeed - 0.5) * 0.5;
  p.z += sin(e * 3.14159) * 0.25;
  p.y += sin(uTime * 2.0 + aSeed * 40.0) * 0.004 * e;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float head = exp(-pow((uHead - aU) * 60.0, 2.0)) * (1.0 - uMorph);
  vHot = head;
  vName = e;
  float trail = mix(0.55, 1.0, exp(-(uHead - aU) * 8.0));
  vAlpha = shown * mix(trail, 0.75 + 0.25 * uBeat, e);
  gl_PointSize = uSize * (0.7 + 0.5 * fract(aSeed * 13.0) + head * 3.5) / -mv.z;
}`

const ECG_FRAG = /* glsl */ `
uniform vec3 uLine;
uniform vec3 uInk;
varying float vAlpha;
varying float vHot;
varying float vName;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  vec3 c = mix(uLine, uInk, vName) * (1.0 + a * 1.2) + vec3(vHot);
  gl_FragColor = vec4(c, a * vAlpha);
  if (gl_FragColor.a < 0.01) discard;
  #include <colorspace_fragment>
}`

function EcgName({ name, count, accent, beat, clock, reducedMotion, visibleW, onFormed }) {
  const { size, gl } = useThree()
  const width = Math.round(Math.min(visibleW * 0.84, 3.8) * 10) / 10
  const text = useTextPoints(name, { count, width, maxHeight: 0.85, depth: 0.05 })
  const lineW = Math.round(visibleW * 0.96 * 10) / 10
  const formed = useRef(false)

  const geometry = useDisposable(() => {
    if (!text) return null
    const ecg = ecgPoints(count, lineW, 0.5, Math.max(2, Math.round(lineW / 1.15)))
    // Ghép điểm ECG (theo x) với điểm chữ (sắp theo x) → đường "co" thành chữ từ trái sang phải.
    const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => text.points[a * 3] - text.points[b * 3])
    const target = new Float32Array(count * 3)
    order.forEach((src, i) => {
      target[i * 3] = text.points[src * 3]
      target[i * 3 + 1] = text.points[src * 3 + 1]
      target[i * 3 + 2] = text.points[src * 3 + 2]
    })
    const rand = seededRandom(77)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i += 1) seed[i] = rand()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(target, 3))
    g.setAttribute('aEcg', new THREE.BufferAttribute(ecg.pos, 3))
    g.setAttribute('aU', new THREE.BufferAttribute(ecg.u, 1))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [text, count, lineW])

  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ECG_VERT,
        fragmentShader: ECG_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uHead: { value: 0 },
          uMorph: { value: 0 },
          uBeat: { value: 0 },
          uTime: { value: 0 },
          uSize: { value: 20 },
          uLine: { value: new THREE.Color(accent).lerp(new THREE.Color('#ff9fb6'), 0.35) },
          uInk: { value: new THREE.Color('#fff0f4') },
        },
      }),
    [accent],
  )

  useFrame(() => {
    const speed = reducedMotion ? TIME_REDUCED : 1
    const s = clock.t * speed
    const u = material.uniforms
    // reducedMotion: không quét — hiện cả đường rồi co thành chữ
    u.uHead.value = reducedMotion ? (clock.t > 0 ? 1.05 : 0) : lerp(-0.02, 1.05, progress(s, T_TRACE[0], T_TRACE[1]))
    u.uMorph.value = easeInOutCubic(progress(s, T_MORPH[0], T_MORPH[1]))
    u.uBeat.value = beat.pulse
    u.uTime.value = beat.time
    u.uSize.value = 17 * gl.getPixelRatio() * (size.height / 700)
    if (!formed.current && geometry && s >= T_REVEAL) {
      formed.current = true
      onFormed()
    }
  })

  if (!geometry) return null
  return <points args={[geometry, material]} position={[0, NAME_Y, 0.3]} frustumCulled={false} />
}

/* ------------------------------------------------------------------ */
/* Nhịp tim + âm thanh + camera                                        */
/* ------------------------------------------------------------------ */

/** Đồng hồ nhịp: cập nhật object `beat` (đọc trong các useFrame khác) + phát sfx mỗi nhịp. */
function BeatEngine({ beat, clock, started, reducedMotion, sparksPerBeat }) {
  const sfx = useSfx()
  const done = useRef({})
  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    beat.time += dt
    const speed = reducedMotion ? TIME_REDUCED : 1
    const s = clock.t * speed
    const intensity = started ? smoothstep(0, 3.6, s) : 0
    const bpm = started ? lerp(64, 92, intensity) - 14 * smoothstep(T_MORPH[0], T_REVEAL + 1, s) : 56
    beat.glow = lerp(0.55, 1.05, intensity)
    beat.amp = reducedMotion ? 0.5 : lerp(0.8, 1.25, intensity)
    beat.acc += (dt * bpm) / 60
    if (beat.acc >= 1) {
      beat.acc -= 1
      beat.index += 1
      beat.emit = started ? sparksPerBeat * lerp(0.5, 1.2, intensity) : sparksPerBeat * 0.25
      // vòng sáng: ghi đè vòng cũ nhất
      let slot = beat.rings.indexOf(-1)
      if (slot < 0) slot = beat.rings.indexOf(Math.max(...beat.rings))
      beat.rings[slot] = 0
      if (started) sfx.play('heartbeat', { volume: lerp(0.45, 0.85, intensity), rate: lerp(1, 1.08, intensity) })
    }
    beat.pulse = beatPulse((beat.acc * 60) / bpm)
    for (let i = 0; i < RINGS; i += 1) {
      if (beat.rings[i] >= 0) {
        beat.rings[i] += dt / 1.7
        if (beat.rings[i] >= 1) beat.rings[i] = -1
      }
    }

    if (!started) return
    const once = (key, at, fn) => {
      if (s >= at && !done.current[key]) {
        done.current[key] = true
        fn()
      }
    }
    if (!reducedMotion) once('trace', T_TRACE[0], () => sfx.play('whoosh', { volume: 0.3, rate: 1.5, pan: -0.6 }))
    once('morph', T_MORPH[0], () => sfx.play('magic', { volume: 0.7 }))
    once('name', T_MORPH[0] + T_MORPH[1] * 0.8, () => sfx.play('sparkle', { volume: 0.6, pan: 0.2 }))
  })
  return null
}

function CameraRig({ clock, reducedMotion, frame }) {
  const { camera } = useThree()
  useEffect(() => {
    camera.fov = frame.fov
    camera.updateProjectionMatrix()
  }, [camera, frame.fov])
  useFrame(() => {
    const k = reducedMotion ? 1 : easeInOutCubic(progress(clock.t, 0, 5))
    const sway = reducedMotion ? 0 : Math.sin(clock.idle * 0.2) * 0.25
    camera.position.set(sway, 0.35 + 0.15 * (1 - k), frame.z + 0.9 * (1 - k))
    camera.lookAt(0, 0.35, 0)
  })
  return null
}

function HeartWorld({ data, started, preview, reducedMotion, onReveal }) {
  const clock = useTimeline(started)
  const accent = safeColor(data.accent, '#ff3d6e')
  const { size } = useThree()
  const frame = useMemo(() => frameFor(size.width / size.height), [size.width, size.height])
  const reveal = useRevealOnce(onReveal)
  const beat = useMemo(
    () => ({ acc: 0.6, index: 0, pulse: 0, glow: 0.55, amp: 0.8, time: 0, emit: 0, rings: new Array(RINGS).fill(-1) }),
    [],
  )
  const geometry = useDisposable(
    () => makeHeartGeometry(HEART_SIZE, preview ? { widthSegments: 64, heightSegments: 48 } : undefined),
    [preview],
  )
  // Điểm phát tia lửa: lấy thưa từ đỉnh mesh tim
  const surface = useMemo(() => {
    const p = geometry.attributes.position.array
    const out = []
    for (let i = 0; i < p.length; i += 3 * 7) out.push(p[i], p[i + 1], p[i + 2])
    return new Float32Array(out)
  }, [geometry])
  const name = data.recipientName || 'Em yêu'

  return (
    <>
      <Backdrop stops={[[0, '#05010a'], [0.55, BG], [1, '#2a0614']]} />
      <BeatEngine
        beat={beat}
        clock={clock}
        started={started}
        reducedMotion={reducedMotion}
        sparksPerBeat={budget({ desktop: 70, mobile: 45, preview: 20 }, preview)}
      />
      <CameraRig clock={clock} reducedMotion={reducedMotion} frame={frame} />
      <Dust count={budget({ desktop: 140, mobile: 90, preview: 40 }, preview)} accent={accent} beat={beat} />
      <HeartHalo accent={accent} beat={beat} />
      <HeartRings accent={accent} beat={beat} />
      <GlassHeart accent={accent} beat={beat} geometry={geometry} />
      <Sparks count={budget({ desktop: 700, mobile: 420, preview: 160 }, preview)} accent={accent} beat={beat} surface={surface} />
      <EcgName
        name={name}
        count={budget({ desktop: 2600, mobile: 1700, preview: 900 }, preview)}
        accent={accent}
        beat={beat}
        clock={clock}
        reducedMotion={reducedMotion}
        visibleW={frame.visibleW}
        onFormed={reveal}
      />
      <SceneBloom preview={preview} intensity={1.05} threshold={0.55} radius={0.6} />
    </>
  )
}

export default function Scene(props) {
  return (
    <StageCanvas preview={props.preview} background={BG} camera={{ position: [0, 0.5, 7.5], fov: 46, near: 0.1, far: 40 }}>
      <HeartWorld {...props} />
    </StageCanvas>
  )
}
