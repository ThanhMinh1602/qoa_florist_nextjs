/**
 * Đèn lồng ước nguyện — hồ nước lúc hoàng hôn, hàng chục đèn giấy bay lên (lập loè, trôi nhẹ),
 * phản chiếu bằng bản sao lật ngược dưới mặt nước bán trong suốt. Một số đèn viết keyword.
 * Sau `started`: chạm để thả đèn chính mang tên người nhận → bay lên giữa nửa trên → onReveal.
 * Tất cả đèn = 1 InstancedMesh (+1 bản phản chiếu dùng chung instanceMatrix), chữ lấy từ 1 atlas.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { budget, easeInOutSine, seededRandom, useDisposable, useTimeline } from '../../stage/three-utils'
import {
  Backdrop,
  HAND_FONT,
  SceneBloom,
  overlayDock,
  pillButton,
  rand,
  useFontReady,
  useGlowPoints,
  useLatest,
  useRevealOnce,
} from '../fireworks/kit'
import { useSfx, useSfxLoop } from '../../stage/sfx'

const SKY = [
  [0, '#141638'],
  [0.32, '#2E2455'],
  [0.5, '#6B3F6B'],
  [0.585, '#D9886E'],
  [0.6, '#F3B07C'],
  [1, '#2A1C3A'],
]
const DEFAULT_WORDS = ['Bình an', 'Hạnh phúc', 'Yêu thương']
const CAMERA = { position: [0, 1.2, 10], fov: 55, near: 0.1, far: 400 }
const LOOK = new THREE.Vector3(0, 3.2, -10)
const HERO_FROM = new THREE.Vector3(0, 0.62, 5)
const HERO_TO = new THREE.Vector3(0, 4.6, -1)
const RISE_TIME = 4.6

const LANTERN_VERT = /* glsl */ `
attribute float aPhase;
attribute float aWord;
varying vec2 vUv;
varying vec3 vN;
varying float vPhase;
varying float vWord;
void main() {
  vUv = uv;
  vN = normal;
  vPhase = aPhase;
  vWord = aWord;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}`

const LANTERN_FRAG = /* glsl */ `
uniform float uTime;
uniform float uDim;
uniform float uFlicker;
uniform float uRows;
uniform float uHasAtlas;
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vN;
varying float vPhase;
varying float vWord;
void main() {
  float flick = 1.0 - uFlicker * (0.1 + 0.08 * sin(uTime * 9.0 + vPhase * 7.0) + 0.05 * sin(uTime * 23.0 + vPhase * 3.0));
  vec3 hot = vec3(1.0, 0.82, 0.5);
  vec3 warm = vec3(1.0, 0.42, 0.14);
  vec3 deep = vec3(0.5, 0.1, 0.05);
  float y = vUv.y;
  vec3 c = mix(hot * 2.1, warm * 1.25, smoothstep(0.0, 0.8, y));
  c = mix(c, deep, smoothstep(0.72, 1.0, y) * 0.55);
  c *= mix(vec3(1.0), vec3(1.0, 0.8, 0.88), fract(vPhase * 3.7) * 0.6);
  c *= 0.88 + 0.12 * abs(cos(vUv.x * 31.4159));
  float band = step(y, 0.05) + step(0.95, y);
  c = mix(c, vec3(0.3, 0.07, 0.04), clamp(band, 0.0, 1.0) * 0.85);
  if (vN.y < -0.5) c = hot * 2.6;
  if (vN.y > 0.5) c = deep * 0.7;
  if (vWord >= 0.0 && abs(vN.y) < 0.5) {
    float s = (vUv.x - 0.3) / 0.4;
    float t = (y - 0.18) / 0.64;
    if (s > 0.0 && s < 1.0 && t > 0.0 && t < 1.0) {
      float ink = texture2D(uAtlas, vec2(s, (uRows - vWord - 1.0 + t) / uRows)).a * uHasAtlas;
      c = mix(c, vec3(0.3, 0.04, 0.05), ink * 0.92);
    }
  }
  gl_FragColor = vec4(c * flick * uDim, 1.0);
}`

const WATER_VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uCam;
varying vec3 vW;
void main() {
  float dist = length(vW.xz - uCam.xz);
  float far = smoothstep(4.0, 90.0, dist);
  vec3 col = mix(vec3(0.07, 0.06, 0.15), vec3(0.62, 0.34, 0.36), far * far);
  float rip = sin(vW.z * 3.2 + uTime * 1.1 + sin(vW.x * 0.8 + uTime * 0.4) * 1.6) * sin(vW.x * 1.3 - uTime * 0.6 + vW.z * 0.4);
  float glint = smoothstep(0.72, 1.0, rip) * (0.12 + 0.35 * far);
  col += vec3(1.0, 0.66, 0.42) * glint;
  float a = mix(0.8, 0.5, far) - glint * 0.2;
  gl_FragColor = vec4(col, a);
}`

function makeAtlas(rows) {
  const cellW = 512
  const cellH = 288
  const canvas = document.createElement('canvas')
  canvas.width = cellW
  canvas.height = cellH * rows.length
  const ctx = canvas.getContext('2d')
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  rows.forEach((text, k) => {
    let size = 150
    ctx.font = `700 ${size}px ${HAND_FONT}`
    const w = ctx.measureText(text).width
    if (w > cellW * 0.92) size = Math.floor((size * cellW * 0.92) / w)
    ctx.font = `700 ${size}px ${HAND_FONT}`
    ctx.fillText(text, cellW / 2, cellH * (k + 0.5))
  })
  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 4
  return tex
}

function Hills() {
  const geo = useDisposable(() => {
    const s = new THREE.Shape()
    s.moveTo(-160, -1)
    for (let x = -160; x <= 160; x += 4) {
      s.lineTo(x, 2.2 + Math.sin(x * 0.045) * 2.2 + Math.sin(x * 0.13 + 1) * 0.9 + (Math.abs(x) > 40 ? 2 : 0))
    }
    s.lineTo(160, -1)
    s.closePath()
    return new THREE.ShapeGeometry(s)
  }, [])
  return (
    <mesh geometry={geo} position={[0, 0, -110]}>
      <meshBasicMaterial color="#2B1D3D" />
    </mesh>
  )
}

function Lake({ started, released, preview, reducedMotion, name, words, onRevealOnce }) {
  const count = Math.round(budget({ desktop: 46, mobile: 30, preview: 16 }, preview) * (reducedMotion ? 0.65 : 1))
  const nWords = Math.min(words.length, count - 2)
  const clock = useTimeline(started)
  const live = useLatest({ started, released })
  const fontReady = useFontReady(`${name}${words.join('')}`)

  const geometry = useDisposable(() => {
    const g = new THREE.CylinderGeometry(0.3, 0.24, 0.62, 20, 1, false, -Math.PI, Math.PI * 2)
    const phase = new Float32Array(count)
    const word = new Float32Array(count).fill(-1)
    const rnd = seededRandom(11)
    for (let i = 0; i < count; i += 1) phase[i] = rnd() * 10
    for (let k = 0; k <= nWords; k += 1) word[k] = k // 0 = tên (đèn chính), 1..n = keyword
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1))
    g.setAttribute('aWord', new THREE.InstancedBufferAttribute(word, 1))
    return g
  }, [count, nWords])

  const atlas = useDisposable(() => (fontReady ? makeAtlas([name, ...words.slice(0, nWords)]) : null), [fontReady, name, words.join('|'), nWords])

  const [mat, matRefl] = useDisposable(
    () =>
      [1, 0.42].map(
        (dim) =>
          new THREE.ShaderMaterial({
            uniforms: {
              uTime: { value: 0 },
              uDim: { value: dim },
              uFlicker: { value: reducedMotion ? 0.35 : 1 },
              uRows: { value: nWords + 1 },
              uHasAtlas: { value: 0 },
              uAtlas: { value: null },
            },
            vertexShader: LANTERN_VERT,
            fragmentShader: LANTERN_FRAG,
            side: THREE.DoubleSide,
          }),
      ),
    [reducedMotion, nWords],
  )
  useEffect(() => {
    ;[mat, matRefl].forEach((m) => {
      m.uniforms.uAtlas.value = atlas
      m.uniforms.uHasAtlas.value = atlas ? 1 : 0
    })
  }, [atlas, mat, matRefl])

  const water = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
        vertexShader: WATER_VERT,
        fragmentShader: WATER_FRAG,
        transparent: true,
        depthWrite: false,
      }),
    [],
  )

  const halo = useGlowPoints(count, { soft: 2.2 })
  const main = useRef(null)
  const refl = useRef(null)

  // Trạng thái từng đèn. 0 = đèn chính; 1..nWords = đèn chữ, ở gần cho dễ đọc.
  const sim = useMemo(() => {
    const items = []
    for (let i = 0; i < count; i += 1) {
      const near = i > 0 && i <= nWords
      items.push({
        z: near ? rand(-7, -2) : rand(-60, -4),
        xr: rand(-1, 1),
        y: rand(0.3, 18),
        speed: rand(0.18, 0.34),
        sway: rand(0.15, 0.4),
        freq: rand(0.2, 0.45),
        ph: rand(0, 10),
        scale: near ? rand(1.05, 1.2) : rand(0.75, 1.05),
      })
    }
    const halo0 = new THREE.Color('#FF9A4D')
    for (let i = 0; i < count; i += 1) {
      halo.col.set([halo0.r, halo0.g, halo0.b], i * 3)
      halo.alpha[i] = 0.5
    }
    return { items, heroStart: -1, revealed: false }
  }, [count, nWords, halo])

  const tmp = useMemo(() => new THREE.Object3D(), [])

  useFrame(({ camera, size }, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const time = clock.idle
    const aspect = size.width / Math.max(1, size.height)
    if (!reducedMotion && !preview) {
      camera.position.x = Math.sin(time * 0.12) * 0.25
      camera.position.y = CAMERA.position[1] + Math.sin(time * 0.17) * 0.08
    }
    camera.lookAt(LOOK)

    mat.uniforms.uTime.value = time
    matRefl.uniforms.uTime.value = time
    water.uniforms.uTime.value = time
    water.uniforms.uCam.value.copy(camera.position)

    const riseMul = reducedMotion ? 0.6 : 1
    for (let i = 0; i < count; i += 1) {
      const it = sim.items[i]
      let x
      let y
      let z
      let s = it.scale
      let tilt = 0
      if (i === 0) {
        s = 1.7
        const { released: rel } = live.current
        if (rel && sim.heroStart < 0) sim.heroStart = time
        if (sim.heroStart < 0) {
          x = HERO_FROM.x
          y = HERO_FROM.y + Math.sin(time * 1.4) * 0.04
          z = HERO_FROM.z
          tilt = Math.sin(time * 1.1) * 0.05
        } else {
          const p = Math.min(1, (time - sim.heroStart) / (RISE_TIME / riseMul))
          const e = easeInOutSine(p)
          x = HERO_FROM.x + (HERO_TO.x - HERO_FROM.x) * e + Math.sin(time * 0.6) * 0.12 * e
          y = HERO_FROM.y + (HERO_TO.y - HERO_FROM.y) * e + Math.sin(time * 0.9) * 0.08 * p
          z = HERO_FROM.z + (HERO_TO.z - HERO_FROM.z) * e
          tilt = Math.sin(time * 0.8) * 0.06
          if (p > 0.85 && !sim.revealed) {
            sim.revealed = true
            onRevealOnce()
          }
        }
      } else {
        it.y += it.speed * riseMul * dt
        if (it.y > 22) {
          it.y = 0.4
          it.z = i <= nWords ? rand(-7, -2) : rand(-60, -4)
          it.xr = rand(-1, 1)
        }
        const spread = (10 - it.z) * 0.52 * Math.max(aspect, 0.5) * 1.05
        x = it.xr * spread + Math.sin(time * it.freq + it.ph) * it.sway
        y = it.y
        z = it.z
        tilt = Math.sin(time * it.freq * 1.3 + it.ph) * 0.07 * riseMul
        // vừa rời mặt nước thì to dần, lên cao thì nhỏ dần (tắt)
        s *= Math.min(1, (it.y - 0.3) * 2.5) * Math.min(1, (22 - it.y) / 4)
      }
      tmp.position.set(x, y, z)
      tmp.rotation.set(0, Math.sin(time * 0.3 + i) * 0.25, tilt)
      tmp.scale.setScalar(Math.max(0, s))
      tmp.updateMatrix()
      main.current.setMatrixAt(i, tmp.matrix)
      halo.pos[i * 3] = x
      halo.pos[i * 3 + 1] = y - 0.15 * s
      halo.pos[i * 3 + 2] = z
      halo.size[i] = 2.2 * Math.max(0, s)
    }
    main.current.instanceMatrix.needsUpdate = true
    halo.update()
  })

  useEffect(() => {
    // Bản phản chiếu dùng chung buffer ma trận với đèn thật
    if (main.current && refl.current) refl.current.instanceMatrix = main.current.instanceMatrix
  }, [geometry, mat, matRefl, count])

  return (
    <group>
      <group scale={[1, -1, 1]}>
        <instancedMesh ref={refl} args={[geometry, matRefl, count]} frustumCulled={false} />
        <points geometry={halo.geometry} material={halo.material} frustumCulled={false} />
        <Hills />
      </group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -150]} material={water} renderOrder={1}>
        <planeGeometry args={[500, 330]} />
      </mesh>
      <Hills />
      <instancedMesh ref={main} args={[geometry, mat, count]} frustumCulled={false} renderOrder={2} />
      <points geometry={halo.geometry} material={halo.material} frustumCulled={false} renderOrder={3} />
    </group>
  )
}

function Stars({ count }) {
  const gp = useGlowPoints(count, { soft: 1.2 })
  useMemo(() => {
    const rnd = seededRandom(3)
    for (let i = 0; i < count; i += 1) {
      const a = rnd() * Math.PI - Math.PI / 2
      gp.pos.set([Math.sin(a) * 140, 30 + rnd() * 90, -Math.cos(a) * 140], i * 3)
      gp.col.set([1, 0.92, 0.85], i * 3)
      gp.size[i] = 0.5 + rnd() * 0.7
      gp.alpha[i] = 0.25 + rnd() * 0.5
    }
    gp.update()
  }, [count, gp])
  return <points geometry={gp.geometry} material={gp.material} frustumCulled={false} />
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  const words = useMemo(() => {
    const list = (Array.isArray(data.keywords) ? data.keywords : [])
      .map((k) => String(k || '').trim())
      .filter(Boolean)
      .slice(0, 6)
    return list.length ? list : DEFAULT_WORDS
  }, [data.keywords])
  const live = started || preview
  const [released, setReleased] = useState(false)
  const [revealed, setRevealed] = useState(false)

  // sfx: sóng hồ suốt thiệp, tiếng gió ấm khi thả đèn chính
  const sfx = useSfx()
  useSfxLoop('water_lap', live, { volume: 0.6 })
  useEffect(() => {
    if (released) sfx.play('lantern_whoosh')
  }, [released]) // eslint-disable-line react-hooks/exhaustive-deps

  // Preview: tự thả. Thiệp thật: nếu người xem chưa chạm sau 12s thì tự thả để không kẹt.
  useEffect(() => {
    if (!live || released) return undefined
    const timer = setTimeout(() => setReleased(true), preview ? 1500 : 12000)
    return () => clearTimeout(timer)
  }, [live, released, preview])

  const onRevealOnce = () => {
    setRevealed(true)
    reveal()
  }
  const release = () => {
    if (live && !released) setReleased(true)
  }

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#1E1A40' }} onPointerDown={release}>
      <StageCanvas preview={preview} background="#1E1A40" camera={CAMERA}>
        <Backdrop stops={SKY} />
        <Stars count={preview ? 40 : 110} />
        <Lake
          started={live}
          released={released}
          preview={preview}
          reducedMotion={reducedMotion}
          name={name}
          words={words}
          onRevealOnce={onRevealOnce}
        />
        <SceneBloom preview={preview} intensity={0.85} threshold={0.75} radius={0.55} />
      </StageCanvas>
      {!preview && started && !revealed ? (
        <div style={{ ...overlayDock, opacity: released ? 0 : 1, transition: 'opacity 600ms ease' }}>
          <button type="button" style={pillButton} onClick={release} disabled={released}>
            Thả đèn lồng ước nguyện
          </button>
          <span style={{ fontSize: 13, opacity: 0.75 }}>hoặc chạm vào mặt hồ</span>
        </div>
      ) : null}
    </div>
  )
}
