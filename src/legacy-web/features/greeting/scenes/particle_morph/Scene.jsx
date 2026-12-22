/**
 * "Hạt biến hình": 4k–18k hạt GPU, toàn bộ chuyển động trong vertex shader.
 * Mỗi hạt mang sẵn 4 vị trí đích (ngân hà xoắn → trái tim → tên người nhận → tiêu đề / "Anh yêu em");
 * uStage (0..3) nội suy giữa hai trạng thái kề nhau, trễ riêng từng hạt, giữa đường bị cuốn theo
 * trường dòng chảy không phân kỳ (kiểu curl noise) nên hạt xoáy chứ không bay thẳng.
 * Màu chuyển hồng → vàng theo chiều cao; bloom. Kết ở tiêu đề (không quay lại trái tim) → onReveal.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { budget, easeInOutSine, progress, seededRandom, useDisposable, useTextPoints, useTimeline } from '../../stage/three-utils'
import { useSfx } from '../../stage/sfx'
import { Backdrop, SceneBloom, safeColor, useRevealOnce } from '../fireworks/kit'
import { headlineOf } from '../wedding_rings/kit'
import { heartVolumePoints } from '../beating_heart/heart'

const BG = '#070312'
const GROUP_Y = 1.3
const LOOK_Y = 1.2
// Lệch dọc từng trạng thái (world): chữ cuối đặt cao hơn để không bị thẻ lời chúc che.
const OFFSET = { heart: 0.1, name: 0.25, head: 0.45 }

// Lịch biến hình (giây sau khi mở): [bắt đầu, độ dài] cho chuyển 0→1, 1→2, 2→3.
const MORPHS = [
  [0.2, 2.4],
  [3.8, 2.4],
  [7.4, 2.4],
]
const T_REVEAL = 10.2
const TIME_REDUCED = 3

/** Thiên hà 3 nhánh xoắn (mặt phẳng xz, dày theo y). Quay + nghiêng làm trong shader. */
function galaxyPoints(count, seed = 5) {
  const rand = seededRandom(seed)
  const gauss = () => (rand() + rand() + rand() - 1.5) / 1.5
  const out = new Float32Array(count * 3)
  const R = 3.4
  for (let i = 0; i < count; i += 1) {
    const r = R * rand() ** 0.65
    const arm = Math.floor(rand() * 3)
    const a = (arm * Math.PI * 2) / 3 + r * 1.55 + gauss() * (0.55 / (r + 0.35))
    out[i * 3] = Math.cos(a) * r + gauss() * 0.08
    out[i * 3 + 1] = gauss() * 0.16 * (1 - r / (R * 1.2))
    out[i * 3 + 2] = Math.sin(a) * r + gauss() * 0.08
  }
  return out
}

const VERT = /* glsl */ `
attribute vec3 aHeart;
attribute vec3 aName;
attribute vec3 aHead;
attribute vec4 aSeed; // x: trễ, y: cỡ, z: lệch màu, w: pha
uniform float uStage;
uniform float uTime;
uniform float uPulse;
uniform float uSize;
uniform vec3 uPink;
uniform vec3 uGold;
uniform vec3 uViolet;
varying vec3 vColor;
varying float vAlpha;

// Trường dòng chảy không phân kỳ: mỗi thành phần chỉ phụ thuộc hai trục còn lại.
vec3 flow(vec3 p, float t) {
  return vec3(
    sin(p.y * 1.7 + t) + cos(p.z * 1.3 - t * 0.7),
    sin(p.z * 1.9 + t * 0.8) + cos(p.x * 1.1 + t * 0.5),
    sin(p.x * 1.5 + t * 1.1) + cos(p.y * 1.4 - t * 0.6)
  );
}

vec3 galaxy() {
  vec3 p = position;
  float r = length(p.xz);
  float a = uTime * 0.22 / (0.45 + r * 0.6); // quay vi sai: lõi nhanh, rìa chậm
  float c = cos(a), s = sin(a);
  p.xz = mat2(c, -s, s, c) * p.xz;
  float tilt = 1.08;
  float ct = cos(tilt), st = sin(tilt);
  p.yz = mat2(ct, -st, st, ct) * p.yz;
  return p + vec3(0.0, 0.2, -0.6);
}

vec3 stateP(float i) {
  if (i < 0.5) return galaxy();
  if (i < 1.5) return aHeart * (1.0 + 0.07 * uPulse);
  if (i < 2.5) return aName;
  return aHead;
}

void main() {
  float from = min(floor(uStage), 3.0);
  float k = uStage - from;
  float local = clamp((k - aSeed.x * 0.35) / 0.65, 0.0, 1.0);
  float e = local * local * (3.0 - 2.0 * local);
  if (from >= 3.0) e = 0.0;
  vec3 a = stateP(from);
  vec3 b = stateP(min(from + 1.0, 3.0));
  vec3 p = mix(a, b, e);
  float bump = sin(e * 3.14159);
  p += flow(p * 0.55 + aSeed.w, uTime * 0.6) * bump * 0.6;
  p += flow(p * 1.4 + aSeed.w * 3.0, uTime * 0.35) * 0.012; // run nhẹ khi đứng yên

  // Màu: ngân hà theo bán kính (lõi vàng, nhánh hồng, rìa tím); hình theo chiều cao hồng → vàng.
  float galW = from < 0.5 ? 1.0 - e : 0.0;
  float rg = length(position.xz) / 3.4;
  vec3 gCol = mix(uGold, uPink, smoothstep(0.05, 0.45, rg));
  gCol = mix(gCol, uViolet, smoothstep(0.55, 1.0, rg));
  float hy = clamp((p.y + 1.3) / 2.6 + (aSeed.z - 0.5) * 0.35, 0.0, 1.0);
  vec3 sCol = mix(uPink, uGold, hy);
  vColor = mix(sCol, gCol, galW) * (1.0 + bump * 0.6);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * aSeed.y * (1.0 + bump * 0.8) / -mv.z;
  vAlpha = 0.4 + 0.4 * fract(aSeed.w * 7.13); // nhiều hạt chồng nhau (additive) → giữ thấp để chữ không cháy trắng
}`

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d);
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor * (1.0 + (1.0 - d * 2.0) * 0.8), a * vAlpha);
  #include <colorspace_fragment>
}`

/** Ghi điểm chữ vào attribute (chữ tải font xong mới có), lệch dọc theo `dy`. */
function fillAttr(attr, points, dy) {
  if (!points) return
  const arr = attr.array
  for (let i = 0; i < arr.length; i += 3) {
    arr[i] = points[i]
    arr[i + 1] = points[i + 1] + dy
    arr[i + 2] = points[i + 2]
  }
  attr.needsUpdate = true
}

function Morph({ name, headline, count, accent, clock, reducedMotion, textWidth, onDone }) {
  const { size, gl } = useThree()
  const sfx = useSfx()
  const done = useRef({})
  const nameText = useTextPoints(name, { count, width: textWidth, maxHeight: 1.25, depth: 0.12, seed: 3 })
  const headText = useTextPoints(headline, { count, width: textWidth * 1.05, maxHeight: 1.45, depth: 0.12, seed: 4 })

  const geometry = useDisposable(() => {
    const g = new THREE.BufferGeometry()
    const heart = heartVolumePoints(count, 2.5, { seed: 11 })
    for (let i = 1; i < heart.length; i += 3) heart[i] += OFFSET.heart
    const rand = seededRandom(19)
    const seed = new Float32Array(count * 4)
    for (let i = 0; i < count; i += 1) {
      seed[i * 4] = rand()
      seed[i * 4 + 1] = 0.6 + rand() * 0.9
      seed[i * 4 + 2] = rand()
      seed[i * 4 + 3] = rand() * 6.283
    }
    g.setAttribute('position', new THREE.BufferAttribute(galaxyPoints(count), 3))
    g.setAttribute('aHeart', new THREE.BufferAttribute(heart, 3))
    // Chữ chưa sẵn sàng → tạm dùng trái tim (không bao giờ bay về gốc toạ độ).
    g.setAttribute('aName', new THREE.BufferAttribute(heart.slice(), 3))
    g.setAttribute('aHead', new THREE.BufferAttribute(heart.slice(), 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
    return g
  }, [count])

  useEffect(() => fillAttr(geometry.attributes.aName, nameText?.points, OFFSET.name), [geometry, nameText])
  useEffect(() => fillAttr(geometry.attributes.aHead, headText?.points, OFFSET.head), [geometry, headText])

  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uStage: { value: 0 },
          uTime: { value: 0 },
          uPulse: { value: 0 },
          uSize: { value: 10 },
          uPink: { value: new THREE.Color(accent).lerp(new THREE.Color('#ff7eb6'), 0.4) },
          uGold: { value: new THREE.Color('#ffc861') },
          uViolet: { value: new THREE.Color('#8b5cf6') },
        },
      }),
    [accent],
  )

  useFrame(() => {
    const speed = reducedMotion ? TIME_REDUCED : 1
    const s = clock.t * speed
    const u = material.uniforms
    let stage = 0
    MORPHS.forEach(([at, dur]) => {
      stage += easeInOutSine(progress(s, at, dur))
    })
    u.uStage.value = stage
    u.uTime.value = clock.idle
    // Trái tim đập lub-dub khi đang là trái tim
    const tb = clock.idle % 0.9
    u.uPulse.value = Math.exp(-(((tb - 0.04) / 0.05) ** 2)) + 0.6 * Math.exp(-(((tb - 0.3) / 0.06) ** 2))
    u.uSize.value = 26 * gl.getPixelRatio() * (size.height / 800)

    if (clock.t <= 0) return
    const once = (key, at, fn) => {
      if (s >= at && !done.current[key]) {
        done.current[key] = true
        fn()
      }
    }
    once('collapse', MORPHS[0][0], () => sfx.play('whoosh', { volume: 0.45, rate: 0.8 }))
    once('heart', MORPHS[0][0] + MORPHS[0][1] * 0.8, () => {
      sfx.play('bloom', { volume: 0.6 })
      sfx.play('heartbeat', { volume: 0.6, delay: 0.3 })
    })
    once('name', MORPHS[1][0] + MORPHS[1][1] * 0.8, () => {
      sfx.play('sparkle', { volume: 0.6, pan: -0.2 })
      sfx.play('chime', { volume: 0.5, delay: 0.15 })
    })
    once('head', MORPHS[2][0] + MORPHS[2][1] * 0.75, () => sfx.play('magic', { volume: 0.75 }))
    if (s >= T_REVEAL && nameText && headText) onDone()
  })

  return <points args={[geometry, material]} position={[0, GROUP_Y, 0]} frustumCulled={false} />
}

/** Sao nền tĩnh, rất mờ — cho chiều sâu khi hạt đã co thành chữ. */
function Stars({ count }) {
  const geometry = useDisposable(() => {
    const rand = seededRandom(91)
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      p[i * 3] = (rand() - 0.5) * 30
      p[i * 3 + 1] = (rand() - 0.5) * 22 + 1
      p[i * 3 + 2] = -8 - rand() * 10
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [count])
  return (
    <points args={[geometry]} frustumCulled={false}>
      <pointsMaterial size={0.045} color="#c7b8ff" transparent opacity={0.55} depthWrite={false} sizeAttenuation />
    </points>
  )
}

function CameraRig({ clock, reducedMotion, frame }) {
  const { camera } = useThree()
  useEffect(() => {
    camera.fov = frame.fov
    camera.updateProjectionMatrix()
  }, [camera, frame.fov])
  useFrame(() => {
    const sway = reducedMotion ? 0 : Math.sin(clock.idle * 0.15) * 0.4
    camera.position.set(sway, LOOK_Y + 0.25, frame.z)
    camera.lookAt(0, LOOK_Y, 0)
  })
  return null
}

function MorphWorld({ data, preview, reducedMotion, started, onReveal }) {
  const clock = useTimeline(started)
  const accent = safeColor(data.accent, '#f9a8d4')
  const { size } = useThree()
  const reveal = useRevealOnce(onReveal)
  const frame = useMemo(() => {
    const aspect = size.width / size.height
    const portrait = aspect < 0.8
    const fov = portrait ? 50 : 40
    const z = portrait ? 7.5 : 8
    const visibleW = 2 * z * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect
    return { fov, z, textWidth: Math.round(Math.min(visibleW * 0.86, 4.6) * 10) / 10 }
  }, [size.width, size.height])

  return (
    <>
      <Backdrop stops={[[0, '#030108'], [0.6, BG], [1, '#1c0726']]} />
      <CameraRig clock={clock} reducedMotion={reducedMotion} frame={frame} />
      <Stars count={budget({ desktop: 500, mobile: 300, preview: 120 }, preview)} />
      <Morph
        name={data.recipientName || 'Em yêu'}
        headline={headlineOf(data, 'Anh yêu em')}
        count={budget({ desktop: 18000, mobile: 10000, preview: 4000 }, preview)}
        accent={accent}
        clock={clock}
        reducedMotion={reducedMotion}
        textWidth={frame.textWidth}
        onDone={reveal}
      />
      <SceneBloom preview={preview} intensity={0.95} threshold={0.5} radius={0.55} />
    </>
  )
}

export default function Scene(props) {
  return (
    <StageCanvas preview={props.preview} background={BG} camera={{ position: [0, 1.45, 7.5], fov: 50, near: 0.1, far: 60 }}>
      <MorphWorld {...props} />
    </StageCanvas>
  )
}
