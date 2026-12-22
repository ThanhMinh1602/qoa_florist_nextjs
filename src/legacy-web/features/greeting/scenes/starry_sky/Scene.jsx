/**
 * "Bầu trời sao": trời đêm sâu, sao lấp lánh, dải ngân hà, sao băng.
 * Mở thiệp → sao sáng dần và nối từng nét thành chòm sao mang tên người nhận,
 * keyword thành những ngôi sao nhỏ có tên, rồi một sao băng lớn băng ngang (onReveal).
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  constellationFromPoints,
  easeInOutCubic,
  lerp,
  makeGlowTexture,
  progress,
  seededRandom,
  useDisposable,
  useTextPoints,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx } from '../../stage/sfx'

const FOV = 55
const CONST_Z = -12
const NAME_Y = 1.6
const SKY_R = 50

// Mốc (giây sau khi mở thiệp)
const T_LIGHT = 0.9 // sao của chòm bắt đầu sáng
const T_DRAW = 1.4 // bắt đầu nối nét
const DRAW_MAX = 4.2 // tổng thời gian nối tối đa

const STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aLit;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uNow;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float speed = 0.8 + fract(aPhase * 7.13) * 2.6;
    float tw = 0.62 + 0.38 * sin(uTime * speed + aPhase * 6.2831);
    float lit = smoothstep(aLit, aLit + 0.4, uNow);
    // Sao vừa sáng thì loé to rồi dịu lại
    float flare = 1.0 + 1.6 * smoothstep(aLit, aLit + 0.15, uNow) * (1.0 - smoothstep(aLit + 0.15, aLit + 0.8, uNow));
    gl_PointSize = aSize * uScale * (0.8 + 0.35 * tw) * flare;
    vColor = aColor;
    vAlpha = tw * lit;
  }
`
const STAR_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float core = smoothstep(0.5, 0.0, d);
    // Tia chữ thập mảnh cho sao sáng
    float cross = max(smoothstep(0.06, 0.0, abs(uv.x)), smoothstep(0.06, 0.0, abs(uv.y))) * smoothstep(0.5, 0.1, d) * 0.5;
    float a = core * core + cross;
    gl_FragColor = vec4(vColor * (1.0 + core * 1.8), a * vAlpha);
  }
`

function makeStarMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uNow: { value: 0 }, uScale: { value: 1 } },
  })
}

function starGeometry(positions, { sizes, colors, lit, phases }) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  g.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
  g.setAttribute('aLit', new THREE.BufferAttribute(lit, 1))
  g.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  return g
}

const STAR_TINTS = ['#ffffff', '#dbeafe', '#e0e7ff', '#fef3c7', '#fce7f3']

/** Sao nền + dải ngân hà (một Points, quay rất chậm). */
function Sky({ count, bandCount, clock }) {
  const ref = useRef()
  const { gl } = useThree()
  const material = useDisposable(makeStarMaterial, [])
  const geometry = useDisposable(() => {
    const total = count + bandCount
    const rand = seededRandom(2024)
    const pos = new Float32Array(total * 3)
    const sizes = new Float32Array(total)
    const colors = new Float32Array(total * 3)
    const lit = new Float32Array(total).fill(-10)
    const phases = new Float32Array(total)
    const c = new THREE.Color()
    // Dải ngân hà: vòng tròn lớn nghiêng, rải gauss quanh vòng
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.9, 0.3, 0.55))
    const v = new THREE.Vector3()
    for (let i = 0; i < total; i += 1) {
      const band = i >= count
      if (band) {
        const theta = rand() * Math.PI * 2
        const g = (rand() + rand() + rand() - 1.5) * 0.16
        v.set(Math.cos(theta), g, Math.sin(theta)).normalize().applyQuaternion(tilt)
      } else {
        const u = rand() * 2 - 1
        const a = rand() * Math.PI * 2
        const r = Math.sqrt(1 - u * u)
        v.set(r * Math.cos(a), u, r * Math.sin(a))
      }
      v.multiplyScalar(SKY_R)
      pos.set([v.x, v.y, v.z], i * 3)
      const bright = rand() ** 3
      sizes[i] = band ? 0.9 + bright * 1.6 : 1.1 + bright * 3.4
      c.set(STAR_TINTS[Math.floor(rand() * STAR_TINTS.length)])
      if (band) c.lerp(new THREE.Color(rand() > 0.5 ? '#a5b4fc' : '#f5d0fe'), 0.35)
      c.multiplyScalar(band ? 0.45 + rand() * 0.35 : 0.55 + bright * 0.6)
      colors.set([c.r, c.g, c.b], i * 3)
      phases[i] = rand()
    }
    return starGeometry(pos, { sizes, colors, lit, phases })
  }, [count, bandCount])

  useFrame(() => {
    material.uniforms.uTime.value = clock.idle
    material.uniforms.uNow.value = clock.idle
    material.uniforms.uScale.value = gl.getPixelRatio()
    if (ref.current) ref.current.rotation.y = clock.idle * 0.006
  })

  return <points ref={ref} args={[geometry, material]} frustumCulled={false} />
}

/** Tinh vân mờ dọc dải ngân hà. */
function Nebula({ preview }) {
  const texture = useDisposable(() => makeGlowTexture(128, { hardness: 0.02 }), [])
  const blobs = useMemo(() => {
    const rand = seededRandom(5)
    return Array.from({ length: preview ? 5 : 9 }, (_, i) => ({
      x: -26 + i * (52 / (preview ? 5 : 9)) + rand() * 4,
      y: 10 - i * 2.4 + rand() * 4,
      s: 14 + rand() * 12,
      color: i % 2 ? '#6d28d9' : '#1d4ed8',
    }))
  }, [preview])
  return (
    <group position={[0, 0, -40]}>
      {blobs.map((b, i) => (
        <sprite key={i} position={[b.x, b.y, 0]} scale={[b.s, b.s * 0.6, 1]}>
          <spriteMaterial map={texture} color={b.color} opacity={0.16} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      ))}
    </group>
  )
}

const METEOR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const METEOR_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float tail = pow(vUv.x, 2.6);
    float across = smoothstep(0.5, 0.0, abs(vUv.y - 0.5));
    float head = smoothstep(0.9, 1.0, vUv.x) * 1.5;
    gl_FragColor = vec4(uColor * (1.0 + head * 2.0), (tail + head) * across * uOpacity);
  }
`

/**
 * Sao băng: vài sao nhỏ ngẫu nhiên + một sao băng lớn tại `heroAt` (giây timeline).
 * Plane có đầu ở gốc, đuôi kéo về -x; xoay theo hướng bay.
 */
function Meteors({ clock, heroAt, ambient, onHero }) {
  const { size } = useThree()
  const sfx = useSfx()
  const aspect = size.width / size.height
  const pool = useRef([])
  const geometry = useDisposable(() => new THREE.PlaneGeometry(1, 1).translate(-0.5, 0, 0), [])
  const materials = useDisposable(
    () =>
      Array.from({ length: 4 }, () =>
        new THREE.ShaderMaterial({
          vertexShader: METEOR_VERTEX,
          fragmentShader: METEOR_FRAGMENT,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color('#e0f2fe') } },
        }),
      ),
    [],
  )
  const state = useMemo(
    () => ({
      rand: seededRandom(99),
      next: 2.5,
      heroFired: false,
      items: Array.from({ length: 4 }, () => ({ hero: false, active: false, born: 0, life: 1, x: 0, y: 0, z: -30, dx: 0, dy: 0, len: 4, width: 0.06 })),
    }),
    [],
  )

  function launch(item, opts) {
    Object.assign(item, { active: true, born: clock.idle }, opts)
  }

  useFrame(() => {
    const now = clock.idle
    if (ambient && now > state.next) {
      const item = state.items.slice(0, 3).find((m) => !m.active)
      if (item) {
        const r = state.rand
        const dir = r() > 0.5 ? 1 : -1
        const angle = -0.35 - r() * 0.4
        launch(item, {
          life: 0.8 + r() * 0.5,
          x: (r() - 0.5) * 30,
          y: 6 + r() * 10,
          z: -30,
          dx: Math.cos(angle) * dir * 28,
          dy: Math.sin(angle) * 28,
          len: 3 + r() * 3,
          width: 0.05 + r() * 0.04,
        })
        sfx.play('whoosh', { volume: 0.18, rate: 1.6, pan: item.x / 15 }) // sfx: sao băng nhỏ, rất khẽ
      }
      state.next = now + 2.5 + state.rand() * 4
    }
    if (heroAt !== null && clock.t > heroAt && !state.heroFired) {
      state.heroFired = true
      // Sao băng lớn: từ mép phải bay ngang qua phía trên chòm sao sang mép trái
      const halfW = 20 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * aspect
      launch(state.items[3], { hero: true, life: 1.6, x: halfW + 3, y: 8.5, z: -20, dx: -(2 * halfW + 6), dy: -5, len: 9, width: 0.16 })
      sfx.play('whoosh', { volume: 0.7, rate: 1.1, pan: 0.6 }) // sfx: sao băng lớn phải → trái
      sfx.play('sparkle', { volume: 0.6, delay: 0.6, pan: -0.5 })
      onHero?.()
    }
    state.items.forEach((item, i) => {
      const mesh = pool.current[i]
      if (!mesh) return
      const age = (now - item.born) / item.life
      if (!item.active || age >= 1) {
        item.active = false
        mesh.visible = false
        return
      }
      const e = item.hero ? age : easeInOutCubic(age)
      mesh.visible = true
      mesh.position.set(item.x + item.dx * e, item.y + item.dy * e, item.z)
      mesh.rotation.z = Math.atan2(item.dy, item.dx)
      // Đuôi dài dần lúc đầu, mờ dần lúc cuối
      mesh.scale.set(item.len * Math.min(1, age * 3), item.width, 1)
      materials[i].uniforms.uOpacity.value = Math.min(1, age * 6) * (1 - age ** 3)
    })
  })

  return materials.map((m, i) => (
    <mesh
      key={i}
      ref={(el) => {
        pool.current[i] = el
      }}
      args={[geometry, m]}
      visible={false}
      frustumCulled={false}
    />
  ))
}

/** Chòm sao tên người nhận + sao keyword. Báo thời điểm nối xong qua onDrawn(timeline giây). */
function Constellation({ name, keywords, accent, clock, reducedMotion, preview, onDrawn }) {
  const { size, gl } = useThree()
  const aspect = size.width / size.height
  const viewH = 2 * Math.abs(CONST_Z) * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  const viewW = viewH * aspect
  const width = Math.round(Math.min(viewW * 0.84, 9) * 10) / 10
  const text = useTextPoints(name, { count: 3500, width, maxHeight: 3.2, depth: 0 })
  const [keywordsOn, setKeywordsOn] = useState(false)
  const drawnRef = useRef(false)
  const sfx = useSfx()
  const sfxEdge = useRef(0) // sfx: cạnh kế tiếp được phát tiếng
  const lineRef = useRef()

  const shape = useMemo(() => {
    if (!text) return null
    const cell = Math.min(Math.max(width / 16, 0.26), 0.55)
    const { stars, edges } = constellationFromPoints(text.points, { cell, minPerCell: 4 })
    const n = stars.length / 3
    const per = reducedMotion ? 0 : Math.min(0.14, DRAW_MAX / Math.max(1, edges.length))
    // Mỗi sao sáng khi nét đầu tiên chạm tới; sao lẻ (không cạnh) sáng theo thứ tự trái → phải
    const lit = new Float32Array(n).fill(-1)
    edges.forEach(([a, b], i) => {
      const at = T_DRAW + i * per
      if (lit[a] < 0) lit[a] = at
      if (lit[b] < 0) lit[b] = at + per
    })
    for (let i = 0; i < n; i += 1) if (lit[i] < 0) lit[i] = T_LIGHT + (i / n) * 0.8
    const sizes = new Float32Array(n)
    const colors = new Float32Array(n * 3)
    const phases = new Float32Array(n)
    const rand = seededRandom(n)
    const c = new THREE.Color()
    for (let i = 0; i < n; i += 1) {
      sizes[i] = (preview ? 5 : 6.5) + rand() * 2.5
      c.set('#ffffff').lerp(new THREE.Color(accent), 0.25)
      colors.set([c.r, c.g, c.b], i * 3)
      phases[i] = rand()
    }
    return {
      stars,
      edges,
      per,
      drawEnd: T_DRAW + edges.length * per + (reducedMotion ? 0.4 : 0.2),
      geometry: starGeometry(stars, { sizes, colors, lit, phases }),
      height: text.height,
    }
  }, [text, width, accent, reducedMotion, preview])

  useDisposable(() => shape?.geometry, [shape])
  const material = useDisposable(makeStarMaterial, [])
  const lineGeometry = useDisposable(() => new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), [])
  const lineMaterial = useDisposable(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#bfdbfe').lerp(new THREE.Color(accent), 0.2).multiplyScalar(1.6),
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [accent],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const thickness = Math.max(0.022, viewH / size.height) * (preview ? 1.4 : 1.8)

  const keywordStars = useMemo(() => {
    if (!shape) return []
    const rand = seededRandom(keywords.join('|') || 'k')
    const top = shape.height / 2 + 0.6
    return keywords.map((label, i) => {
      const side = i % 2 === 0 ? 1 : -1
      const row = Math.floor(i / 2)
      return {
        label,
        x: side * (viewW * (0.12 + rand() * 0.22)),
        // Hàng 0–1 phía trên tên, hàng 2 ngay dưới (vẫn ở nửa trên màn hình)
        y: row === 0 ? top + rand() * 0.8 : row === 1 ? top + 1.2 + rand() * 0.5 : -(top + rand() * 0.4),
        at: shape.drawEnd + 0.3 + i * 0.35,
      }
    })
  }, [shape, keywords, viewW])

  // sfx: mỗi sao keyword hiện kèm một tiếng chuông (đúng nhịp delay của nhãn)
  useEffect(() => {
    if (!keywordsOn) return
    keywordStars.forEach((k, i) => sfx.play('chime', { volume: 0.4, delay: i * 0.35, pan: (k.x / (viewW / 2)) * 0.7 }))
  }, [keywordsOn]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(() => {
    if (!shape) return
    const s = clock.t
    material.uniforms.uTime.value = clock.idle
    material.uniforms.uNow.value = clock.t > 0 ? s : -100
    material.uniforms.uScale.value = gl.getPixelRatio()

    const lines = lineRef.current
    if (lines) {
      shape.edges.forEach(([a, b], i) => {
        const start = T_DRAW + i * shape.per
        const p = clock.t > 0 ? (shape.per === 0 ? progress(s, T_DRAW, 0.6) : progress(s, start, shape.per)) : 0
        const ax = shape.stars[a * 3]
        const ay = shape.stars[a * 3 + 1]
        const dx = shape.stars[b * 3] - ax
        const dy = shape.stars[b * 3 + 1] - ay
        dummy.position.set(ax, ay, 0)
        dummy.rotation.set(0, 0, Math.atan2(dy, dx))
        dummy.scale.set(Math.hypot(dx, dy) * (shape.per === 0 ? 1 : p) + 1e-4, thickness, 1)
        dummy.updateMatrix()
        lines.setMatrixAt(i, dummy.matrix)
      })
      lines.instanceMatrix.needsUpdate = true
      lineMaterial.opacity = shape.per === 0 ? 0.7 * progress(s, T_DRAW, 0.6) : 0.7
    }

    // sfx: chuông tuyết theo nét đang nối (thưa ≥ 0.12 s dù có hàng trăm cạnh), pan theo x
    if (clock.t > 0 && s >= T_DRAW && sfxEdge.current < shape.edges.length) {
      if (shape.per === 0) {
        sfxEdge.current = shape.edges.length
        sfx.play('chime', { volume: 0.5 })
      } else {
        const k = Math.floor((s - T_DRAW) / shape.per)
        if (k >= sfxEdge.current && k < shape.edges.length) {
          sfxEdge.current = k + Math.max(1, Math.ceil(0.12 / shape.per))
          sfx.play('snow_chime', { volume: 0.45, pan: (shape.stars[shape.edges[k][0] * 3] / (viewW / 2)) * 0.7 })
        }
      }
    }

    if (clock.t > shape.drawEnd && !drawnRef.current) {
      drawnRef.current = true
      onDrawn(shape.drawEnd)
    }
    if (!keywordsOn && keywordStars.length && clock.t > (keywordStars[0]?.at ?? Infinity)) setKeywordsOn(true)
  })

  if (!shape) return null
  return (
    <group position={[0, NAME_Y, CONST_Z]}>
      <instancedMesh
        key={shape.edges.length}
        ref={lineRef}
        args={[lineGeometry, lineMaterial, Math.max(1, shape.edges.length)]}
        frustumCulled={false}
      />
      <points args={[shape.geometry, material]} frustumCulled={false} />
      {keywordStars.map((k, i) => (
        <group key={`${k.label}-${i}`} position={[k.x, k.y, 0]}>
          <KeywordLabel label={k.label} accent={accent} visible={keywordsOn} delay={i * 0.35} small={preview} />
        </group>
      ))}
    </group>
  )
}

// Nhãn keyword vẽ bằng sprite + canvas (không dùng drei <Html>: gỡ cảnh khi đổi chủ đề gây lỗi removeChild).
function KeywordLabel({ label, accent, visible, delay, small }) {
  const spriteRef = useRef()
  const shownAt = useRef(null)
  const { texture, aspect } = useMemo(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const font = '500 44px "Be Vietnam Pro", system-ui, sans-serif'
    ctx.font = font
    const text = label.length > 22 ? `${label.slice(0, 21)}…` : label
    const w = Math.ceil(ctx.measureText(text).width) + 40
    canvas.width = Math.max(w, 64)
    canvas.height = 120
    ctx.font = font
    ctx.textAlign = 'center'
    ctx.shadowColor = accent || '#93c5fd'
    ctx.shadowBlur = 16
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(canvas.width / 2, 18, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(224, 236, 255, 0.92)'
    ctx.fillText(text, canvas.width / 2, 92)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return { texture: tex, aspect: canvas.width / canvas.height }
  }, [label, accent])
  useEffect(() => () => texture.dispose(), [texture])
  useFrame((state) => {
    const sprite = spriteRef.current
    if (!sprite) return
    if (visible && shownAt.current == null) shownAt.current = state.clock.elapsedTime + delay
    const t = shownAt.current == null ? 0 : Math.min(1, Math.max(0, (state.clock.elapsedTime - shownAt.current) / 0.9))
    sprite.material.opacity = t
  })
  const h = small ? 0.55 : 0.75
  return (
    <sprite ref={spriteRef} scale={[h * aspect, h, 1]} position={[0, -h * 0.25, 0]}>
      <spriteMaterial map={texture} transparent opacity={0} depthWrite={false} toneMapped={false} />
    </sprite>
  )
}

function CameraRig({ clock, reducedMotion }) {
  const { camera } = useThree()
  useFrame(() => {
    const k = reducedMotion ? 1 : easeInOutCubic(progress(clock.t, 0, 2.4))
    const sway = reducedMotion ? 0 : Math.sin(clock.idle * 0.1) * 0.35
    camera.lookAt(sway, lerp(5, NAME_Y * 0.35, k), CONST_Z)
  })
  return null
}

function SkyWorld({ data, started, preview, reducedMotion, onReveal }) {
  const clock = useTimeline(started)
  const accent = data.accent || '#93c5fd'
  const [heroAt, setHeroAt] = useState(null)
  const revealed = useRef(false)

  function handleDrawn(drawEnd) {
    if (reducedMotion) {
      revealed.current = true
      onReveal()
      return
    }
    setHeroAt(drawEnd + (data.keywords.length ? 1.2 + data.keywords.length * 0.35 : 0.8))
  }

  function handleHero() {
    if (revealed.current) return
    revealed.current = true
    onReveal()
  }

  return (
    <>
      <mesh>
        <sphereGeometry args={[SKY_R + 10, 32, 16]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          vertexShader={/* glsl */ `
            varying vec3 vDir;
            void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
          `}
          fragmentShader={/* glsl */ `
            varying vec3 vDir;
            void main() {
              float h = vDir.y;
              vec3 zenith = vec3(0.008, 0.012, 0.05);
              vec3 horizon = vec3(0.05, 0.08, 0.2);
              vec3 col = mix(horizon, zenith, smoothstep(-0.2, 0.7, h));
              col += vec3(0.12, 0.05, 0.16) * smoothstep(0.3, -0.3, h) * 0.6;
              gl_FragColor = vec4(col, 1.0);
            }
          `}
        />
      </mesh>
      <CameraRig clock={clock} reducedMotion={reducedMotion} />
      <Nebula preview={preview} />
      <Sky
        count={budget({ desktop: 3200, mobile: 2000, preview: 1100 }, preview)}
        bandCount={budget({ desktop: 6000, mobile: 3500, preview: 1600 }, preview)}
        clock={clock}
      />
      <Meteors clock={clock} heroAt={heroAt} ambient={!reducedMotion} onHero={handleHero} />
      <Constellation
        name={data.recipientName}
        keywords={data.keywords}
        accent={accent}
        clock={clock}
        reducedMotion={reducedMotion}
        preview={preview}
        onDrawn={handleDrawn}
      />
      <EffectComposer multisampling={0}>
        <Bloom luminanceThreshold={0.55} intensity={0.9} radius={0.55} mipmapBlur />
      </EffectComposer>
    </>
  )
}

export default function Scene(props) {
  return (
    <StageCanvas preview={props.preview} background="#02040f" camera={{ position: [0, 0, 0.01], fov: FOV, near: 0.1, far: 200 }}>
      <SkyWorld {...props} />
    </StageCanvas>
  )
}
