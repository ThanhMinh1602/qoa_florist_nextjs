/**
 * Đường hầm trái tim — camera bay về phía trước qua đường hầm vô tận gồm các vòng tim đùn khối
 * (1 InstancedMesh, shader tự chiếu sáng + sương theo độ sâu), màu trôi hồng → tím → vàng, nhịp tim
 * lan dọc đường hầm, vệt tốc độ (LineSegments). Mở thiệp: tăng tốc (whoosh + gió), giảm tốc rồi
 * lướt ra khỏi miệng hầm sáng rực vào bầu trời bình minh; tên người nhận được "viết bằng ánh sáng"
 * ngang trời (Be Vietnam Pro, quét sáng trái → phải) → onReveal.
 * Hợp đồng scene: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import { budget, clamp01, easeOutCubic, makeGlowTexture, progress, seededRandom, useDisposable, useTimeline } from '../../stage/three-utils'
import { SceneBloom, makeTextTexture, useFontReady, useLatest, useRevealOnce } from '../fireworks/kit'
import { fitPlane, headlineOf, titleFont } from '../tet_blossoms/festiveKit'

const FOV0 = 50
const GAP = 1.7 // khoảng cách giữa hai vòng
const RADIUS = 2.25
const FOG = '#170A2C'
const PALETTE = ['#FF5C9A', '#A66BFF', '#FFC861'] // hồng, tím, vàng
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV0 / 2))

const HEART_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
varying vec3 vCol;
varying float vDepth;
void main() {
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vV = normalize(-mv.xyz);
  vCol = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  vCol = instanceColor;
  #endif
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`

const HEART_FRAG = /* glsl */ `
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vN;
varying vec3 vV;
varying vec3 vCol;
varying float vDepth;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float diff = 0.35 + 0.65 * max(dot(n, normalize(vec3(0.3, 0.5, 1.0))), 0.0);
  float fres = pow(1.0 - max(dot(n, vV), 0.0), 2.5);
  float spec = pow(max(dot(reflect(-normalize(vec3(0.2, 0.6, 1.0)), n), vV), 0.0), 24.0);
  vec3 col = vCol * diff + vCol * fres * 1.4 + vec3(1.0, 0.95, 0.9) * spec * 0.8;
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, vDepth));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

const SKY_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

// Bình minh + "lỗ mở" tròn: ngoài miệng hầm vẫn là màu sương, trong lỗ là trời.
const SKY_FRAG = /* glsl */ `
uniform vec3 uFog;
uniform vec3 uLow;
uniform vec3 uMid;
uniform vec3 uHigh;
uniform vec3 uTop;
uniform vec3 uSun;
uniform float uHole;
uniform float uFade;
uniform float uTime;
uniform float uSunY;
varying vec2 vP;
void main() {
  float y = vP.y;
  vec3 col = mix(uLow, uMid, smoothstep(uSunY - 0.5, uSunY + 5.0, y));
  col = mix(col, uHigh, smoothstep(uSunY + 4.0, uSunY + 10.0, y));
  col = mix(col, uTop, smoothstep(uSunY + 9.0, uSunY + 18.0, y));
  float band = sin(y * 1.6 + sin(vP.x * 0.13 + uTime * 0.04) * 1.8 + vP.x * 0.02);
  float cloud = smoothstep(0.55, 1.0, band) * smoothstep(uSunY - 1.0, uSunY + 1.5, y) * (1.0 - smoothstep(uSunY + 6.0, uSunY + 10.0, y));
  col = mix(col, col * vec3(1.12, 0.9, 0.95), cloud * 0.6);
  float d = length(vP - vec2(0.0, uSunY));
  col += uSun * (exp(-d * 0.2) * 0.8 + (1.0 - smoothstep(2.2, 2.5, d)) * 1.4);
  float below = smoothstep(uSunY + 0.4, uSunY - 0.8, y);
  col = mix(col, uLow * 0.45 + uSun * 0.08, below * 0.8);
  float open = 1.0 - smoothstep(uHole * 0.82, uHole * 1.02, length(vP));
  gl_FragColor = vec4(mix(uFog, col, open * uFade), 1.0);
  #include <colorspace_fragment>
}`

const TEXT_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

// Chữ "viết bằng ánh sáng": hiện dần trái → phải, đầu bút sáng chạy theo mép.
const TEXT_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uProgress;
uniform float uOpacity;
uniform vec3 uShine;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  float x = vUv.x + (vUv.y - 0.5) * 0.12;
  float edge = uProgress * 1.3 - 0.15;
  float m = smoothstep(edge + 0.06, edge - 0.02, x);
  float pen = exp(-pow((x - edge) * 18.0, 2.0)) * (1.0 - smoothstep(0.85, 1.0, uProgress));
  gl_FragColor = vec4(c.rgb + uShine * pen * 1.5, c.a * (m + pen * 0.6) * uOpacity);
  #include <colorspace_fragment>
}`

/** Tim đùn khối, cao ~1, mũi tim hướng -y, tâm (0,0,0). */
function makeHeartGeometry() {
  const s = new THREE.Shape()
  s.moveTo(5, 5)
  s.bezierCurveTo(5, 5, 4, 0, 0, 0)
  s.bezierCurveTo(-6, 0, -6, 7, -6, 7)
  s.bezierCurveTo(-6, 11, -3, 15.4, 5, 19)
  s.bezierCurveTo(12, 15.4, 16, 11, 16, 7)
  s.bezierCurveTo(16, 7, 16, 0, 10, 0)
  s.bezierCurveTo(7, 0, 5, 5, 5, 5)
  const g = new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1, bevelSegments: 2, curveSegments: 10 })
  g.center()
  g.rotateZ(Math.PI)
  g.scale(1 / 19, 1 / 19, 1 / 19)
  return g
}

function TunnelScene({ name, headline, started, preview, reducedMotion, onReveal, sfx }) {
  const { camera, size } = useThree()
  const clock = useTimeline(started)
  const sfxRef = useLatest(sfx)
  const RINGS = budget({ desktop: 26, mobile: 20, preview: 12 }, preview)
  const PER = budget({ desktop: 14, mobile: 12, preview: 10 }, preview)
  const LINES = budget({ desktop: 260, mobile: 160, preview: 60 }, preview)
  const TRAVEL = reducedMotion ? 26 : 110
  const DUR = reducedMotion ? 3.2 : 5
  const T_NAME = DUR - 0.7
  const T_REVEAL = T_NAME + 1.7
  const SPAN = 40

  const heartGeo = useDisposable(makeHeartGeometry, [])
  const lines = useDisposable(() => {
    const rand = seededRandom(LINES)
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(LINES * 6)
    const col = new Float32Array(LINES * 6)
    const c = new THREE.Color()
    const meta = []
    for (let i = 0; i < LINES; i += 1) {
      meta.push({ a: rand() * Math.PI * 2, r: 0.5 + rand() * 1.6, off: rand() * SPAN })
      c.set(rand() < 0.5 ? '#FFE9F2' : '#FFD9A8')
      col.set([c.r, c.g, c.b, c.r * 0.2, c.g * 0.2, c.b * 0.2], i * 6)
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.userData.meta = meta
    return g
  }, [LINES])

  const font = useMemo(titleFont, [])
  const ready = useFontReady(`${headline} ${name}`, `600 120px ${font}`)
  const tex = useDisposable(() => {
    if (!ready) return null
    const rows = []
    if (headline) rows.push({ text: headline, size: 64, font, weight: 400, color: '#FFE7D6' })
    rows.push({ text: name, size: 170, font, weight: 600, color: '#FFF8EE' })
    return makeTextTexture(rows, { maxWidth: 1300, glow: 'rgba(255,196,140,0.95)', blur: 30 })
  }, [ready, headline, name, font])

  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64, { hardness: 0.2 })
    const m = {
      glow,
      heart: new THREE.ShaderMaterial({
        uniforms: { uFog: { value: new THREE.Color(FOG) }, uFogNear: { value: 6 }, uFogFar: { value: 40 } },
        vertexShader: HEART_VERT,
        fragmentShader: HEART_FRAG,
        side: THREE.DoubleSide,
      }),
      sky: new THREE.ShaderMaterial({
        uniforms: {
          uFog: { value: new THREE.Color(FOG) },
          uLow: { value: new THREE.Color('#FFD08F') },
          uMid: { value: new THREE.Color('#F27A9B') },
          uHigh: { value: new THREE.Color('#6A2F8E') },
          uTop: { value: new THREE.Color('#23104C') },
          uSun: { value: new THREE.Color('#FFE6B0') },
          uHole: { value: 0 },
          uFade: { value: 0 },
          uTime: { value: 0 },
          uSunY: { value: -1.7 },
        },
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        depthWrite: false,
      }),
      text: new THREE.ShaderMaterial({
        uniforms: { uMap: { value: null }, uProgress: { value: 0 }, uOpacity: { value: 0 }, uShine: { value: new THREE.Color('#FFF1C8') } },
        vertexShader: TEXT_VERT,
        fragmentShader: TEXT_FRAG,
        transparent: true,
        depthWrite: false,
      }),
      pen: new THREE.MeshBasicMaterial({ map: glow, color: '#FFE9C4', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      lines: new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }),
    }
    m.dispose = () => {
      glow.dispose()
      ;['heart', 'sky', 'text', 'pen', 'lines'].forEach((k) => m[k].dispose())
    }
    return m
  }, [])

  useEffect(() => {
    mats.text.uniforms.uMap.value = tex?.texture ?? null
  }, [tex, mats])

  const ref = { hearts: useRef(null), sky: useRef(null), text: useRef(null), pen: useRef(null) }
  const sim = useMemo(
    () => ({ camZ: 6, prevZ: 6, z0: null, exitZ: -Infinity, skyZ: 0, o: new THREE.Object3D(), c: new THREE.Color(), c2: new THREE.Color(), warm: new THREE.Color('#FFF1D6'), pal: PALETTE.map((p) => new THREE.Color(p)), cues: new Set(), windStop: null }),
    [],
  )
  useEffect(() => () => sim.windStop?.(), [sim])

  useFrame((_, delta) => {
    const dt = Math.max(Math.min(delta, 1 / 20), 1e-4)
    const t = clock.t
    const time = clock.idle
    const cue = (key, ok, fn) => {
      if (ok && !sim.cues.has(key)) {
        sim.cues.add(key)
        fn()
      }
    }

    // Quãng bay: smoothstep → tăng tốc rồi giảm tốc, sau đó trôi rất chậm
    if (!started) sim.camZ -= dt * (reducedMotion ? 0.5 : 1.2)
    else {
      if (sim.z0 === null) {
        sim.z0 = sim.camZ
        sim.exitZ = sim.z0 - TRAVEL + 4
        sim.skyZ = sim.exitZ - 34
      }
      const x = clamp01(t / DUR)
      sim.camZ = sim.z0 - TRAVEL * x * x * (3 - 2 * x) - Math.max(0, t - DUR) * 0.35
    }
    const camZ = sim.camZ
    const speed = Math.max(0, (sim.prevZ - camZ) / dt)
    sim.prevZ = camZ
    const sn = clamp01(speed / ((1.5 * TRAVEL) / DUR))
    const still = reducedMotion ? 0 : 1
    camera.position.set(Math.sin(time * 0.23) * 0.12 * still, Math.cos(time * 0.19) * 0.1 * still, camZ)
    camera.rotation.set(0, 0, still * (Math.sin(time * 0.2) * 0.04 + sn * 0.12 * Math.sin(time * 0.7)))
    camera.fov = FOV0 + still * sn * 18
    camera.updateProjectionMatrix()

    // Vòng tim: RINGS ô quấn quanh camera; sau khi mở thiệp, vòng nào quá miệng hầm thì ẩn
    const hm = ref.hearts.current
    if (hm) {
      const { o, c, c2, warm, pal } = sim
      const baseIdx = Math.floor(camZ / GAP)
      for (let k = 0; k < RINGS; k += 1) {
        const gi = baseIdx + 1 - k
        const zk = gi * GAP
        const hidden = zk < sim.exitZ - 0.01
        const nearExit = started ? clamp01(1 - (zk - sim.exitZ) / (GAP * 4)) : 0
        const u = (((gi * 0.09 + time * 0.12) % 1) + 1) % 1
        const seg = Math.floor(u * 3)
        c.copy(pal[seg]).lerp(pal[(seg + 1) % 3], u * 3 - seg)
        const pulse = Math.max(0, Math.sin(time * 2.4 - gi * 0.55)) ** 6
        const dir = (((gi % 2) + 2) % 2) * 2 - 1
        c.lerp(warm, nearExit * 0.5).multiplyScalar(1 + pulse * 0.6 + nearExit * 1.2)
        for (let j = 0; j < PER; j += 1) {
          const th = (j / PER) * Math.PI * 2 + gi * 0.37 + time * 0.15 * dir
          o.position.set(Math.cos(th) * RADIUS, Math.sin(th) * RADIUS, zk)
          o.rotation.set(0, Math.sin(time * 1.3 + gi + j) * 0.5, th + Math.PI / 2, 'ZYX')
          o.scale.setScalar(hidden ? 0 : 0.42 * (1 + 0.14 * pulse) * (1 + nearExit * 0.25))
          o.updateMatrix()
          const idx = k * PER + j
          hm.setMatrixAt(idx, o.matrix)
          hm.setColorAt(idx, c2.copy(c).multiplyScalar(0.9 + 0.2 * Math.sin(j * 2.1 + gi)))
        }
      }
      hm.instanceMatrix.needsUpdate = true
      if (hm.instanceColor) hm.instanceColor.needsUpdate = true
    }
    mats.heart.uniforms.uFogFar.value = RINGS * GAP * 0.95

    // Vệt tốc độ: cố định trong không gian, kéo dài theo tốc độ
    const lp = lines.attributes.position.array
    const len = Math.min(4, 0.05 + speed * 0.07)
    lines.userData.meta.forEach((m, i) => {
      const ahead = (((m.off + camZ) % SPAN) + SPAN) % SPAN
      const z = camZ - 0.5 - ahead
      const x = Math.cos(m.a) * m.r
      const y = Math.sin(m.a) * m.r
      lp.set([x, y, z, x, y, z + len], i * 6)
    })
    lines.attributes.position.needsUpdate = true
    mats.lines.opacity = 0.15 + 0.85 * sn

    // Trời bình minh sau miệng hầm
    const sky = ref.sky.current
    if (sky) {
      sky.visible = started
      sky.position.z = sim.skyZ
      const dExit = camZ - sim.exitZ
      const dSky = camZ - sim.skyZ
      const u = mats.sky.uniforms
      u.uHole.value = dExit > 0.05 ? (RADIUS * 0.92 * dSky) / dExit : 1e4
      u.uFade.value = started ? easeOutCubic(progress(t, 0, 1)) : 0
      u.uTime.value = time
    }

    // Tên viết bằng ánh sáng, ngang trời (trong ~55% phía trên)
    const tm = ref.text.current
    if (tm) {
      const p = started ? progress(t, T_NAME, 1.6) : 0
      tm.visible = Boolean(tex) && p > 0
      if (tm.visible) {
        const D = 12
        const fz = sim.z0 - TRAVEL // neo theo điểm dừng; camera trôi chậm tới gần → chữ lớn dần rất nhẹ
        const halfH = D * TAN
        const maxW = 2 * halfH * (size.width / size.height) * 0.86
        const h = fitPlane(tm, tex.aspect, maxW, halfH * 0.52)
        tm.position.set(0, halfH * 0.36, fz - D)
        mats.text.uniforms.uProgress.value = p
        mats.text.uniforms.uOpacity.value = clamp01(p * 4)
        const pen = ref.pen.current
        const edge = clamp01(p * 1.3 - 0.15)
        pen.position.set((edge - 0.5) * tm.scale.x, tm.position.y, fz - D + 0.05)
        pen.scale.setScalar(h * 0.9)
        mats.pen.opacity = Math.sin(Math.PI * clamp01(p / 0.9)) * 0.9
      }
    }

    if (started) {
      cue('go', true, () => {
        sfxRef.current?.play('whoosh', { volume: 0.85, rate: 0.9 })
        if (!reducedMotion) sim.windStop = sfxRef.current?.loop('wind', { volume: 0.4 }) ?? null
      })
      cue('peak', t >= DUR * 0.45, () => sfxRef.current?.play('whoosh', { volume: 0.55, rate: 1.3 }))
      cue('calm', t >= DUR - 0.8, () => {
        sim.windStop?.()
        sim.windStop = null
      })
      cue('out', camZ <= sim.exitZ, () => sfxRef.current?.play('bloom', { volume: 0.8 }))
      cue('name', t >= T_NAME, () => sfxRef.current?.play('sparkle', { volume: 0.6 }))
      cue('reveal', t >= T_REVEAL, onReveal)
    }
  })

  return (
    <>
      <fog attach="fog" args={[FOG, 10, 60]} />
      <mesh ref={ref.sky} material={mats.sky} visible={false} frustumCulled={false}>
        <planeGeometry args={[400, 400]} />
      </mesh>
      <instancedMesh key={`${RINGS}x${PER}`} ref={ref.hearts} args={[heartGeo, mats.heart, RINGS * PER]} frustumCulled={false} />
      <lineSegments geometry={lines} material={mats.lines} frustumCulled={false} />
      <mesh ref={ref.text} material={mats.text} visible={false} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={ref.pen} material={mats.pen} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <SceneBloom preview={preview} intensity={0.9} threshold={0.72} radius={0.6} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  const headline = headlineOf(data, '')
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: FOG }}>
      <StageCanvas preview={preview} background={FOG} camera={{ position: [0, 0, 6], fov: FOV0, near: 0.05, far: 200 }}>
        <TunnelScene
          name={name}
          headline={headline}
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
