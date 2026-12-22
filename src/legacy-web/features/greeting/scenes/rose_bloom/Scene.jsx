/**
 * "Hoa hồng nở": nụ hồng procedural (cánh cong + morph nở) hé dần dưới rim light,
 * sương lấp lánh, cánh rơi lơ lửng, camera dolly vào; tên người nhận kết từ hạt sáng bên dưới.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Sparkles } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  easeInOutCubic,
  easeInOutSine,
  easeOutCubic,
  lerp,
  makeGlowTexture,
  makePetalGeometry,
  progress,
  seededRandom,
  smoothstep,
  useDisposable,
  useTextPoints,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx } from '../../stage/sfx'

const HEAD_Y = 0.45 // gốc cánh hoa
const NAME_Y = -0.05
const LOOK_Y = 0.12
const LAYERS = 7
const PETALS_PER_LAYER = [3, 4, 5, 5, 6, 7, 8]

// Mốc thời gian (giây sau khi mở thiệp). reducedMotion chạy nhanh gấp TIME_REDUCED.
const T_BLOOM = [0.4, 6.4]
const T_NAME = [5.0, 2.6]
const TIME_REDUCED = 4

function layerShape(l) {
  const k = l / (LAYERS - 1)
  return {
    k,
    length: 0.42 + 0.62 * k,
    width: 0.46 + 0.55 * k,
    radius: 0.015 + 0.05 * l,
    closedTilt: -0.12 + 0.05 * k,
    openTilt: lerp(0.08, 1.38, k ** 1.25),
    // Lớp ngoài nở trước, lõi nở sau cùng
    delay: (1 - k) * 0.45,
  }
}

function Rose({ accent, clock, reducedMotion }) {
  const head = useRef()
  const petals = useRef([])

  const geometries = useDisposable(() => {
    const base = new THREE.Color(accent)
    const deep = base.clone().multiplyScalar(0.28)
    const edge = base.clone().lerp(new THREE.Color('#ffe4ec'), 0.28)
    return Array.from({ length: LAYERS }, (_, l) => {
      const s = layerShape(l)
      return makePetalGeometry({
        width: s.width,
        length: s.length,
        cup: 0.95 - 0.25 * s.k,
        curl: 0.02,
        openCup: 0.55 - 0.3 * s.k,
        openCurl: 0.1 + 0.55 * s.k,
        wave: 0.015 + 0.02 * s.k,
        colors: [deep, base.clone().multiplyScalar(0.75 + 0.2 * s.k), edge.clone().lerp(base, 0.4 * (1 - s.k))],
      })
    })
  }, [accent])

  const sepalGeometry = useDisposable(
    () => makePetalGeometry({ width: 0.22, length: 0.55, cup: 0.4, curl: 0.5, colors: ['#1f3d1a', '#2f5a24', '#4c7a33'] }),
    [],
  )
  const leafGeometry = useDisposable(
    () => makePetalGeometry({ width: 0.42, length: 0.8, cup: 0.25, curl: 0.25, wave: 0.03, colors: ['#1d3a16', '#2e5f23', '#5b8f3b'] }),
    [],
  )
  const petalMaterial = useDisposable(
    () =>
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.48,
        sheen: 1,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color('#ffc9d6'),
      }),
    [],
  )
  const greenMaterial = useDisposable(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 }),
    [],
  )

  const layout = useMemo(() => {
    const items = []
    for (let l = 0; l < LAYERS; l += 1) {
      const n = PETALS_PER_LAYER[l]
      for (let i = 0; i < n; i += 1) {
        items.push({ l, angle: (i / n) * Math.PI * 2 + l * 0.92, jitter: ((i * 7 + l * 3) % 5) * 0.012 })
      }
    }
    return items
  }, [])

  const stemCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, HEAD_Y + 0.05, 0),
        new THREE.Vector3(0.03, -0.6, 0.02),
        new THREE.Vector3(-0.05, -1.8, 0.05),
        new THREE.Vector3(0.08, -3.4, 0),
      ]),
    [],
  )

  useFrame(() => {
    const speed = reducedMotion ? TIME_REDUCED : 1
    const bloom = easeInOutSine(progress(clock.t * speed, T_BLOOM[0], T_BLOOM[1]))
    petals.current.forEach((mesh, idx) => {
      if (!mesh) return
      const { l, jitter } = layout[idx]
      const s = layerShape(l)
      const o = smoothstep(s.delay, s.delay + 0.55, bloom)
      // Thở nhẹ khi đang là nụ
      const breathe = Math.sin(clock.idle * 1.3 + l) * 0.015 * (1 - o)
      mesh.rotation.x = lerp(s.closedTilt, s.openTilt, o) + jitter + breathe
      mesh.morphTargetInfluences[0] = o
    })
    if (head.current) {
      head.current.rotation.z = reducedMotion ? 0 : Math.sin(clock.idle * 0.55) * 0.035
      head.current.rotation.y = clock.idle * 0.05
      const s = lerp(0.82, 1, easeOutCubic(bloom))
      head.current.scale.setScalar(s)
    }
  })

  return (
    <group>
      <group ref={head} position={[0, HEAD_Y, 0]}>
        {layout.map((item, idx) => {
          const s = layerShape(item.l)
          return (
            <group key={idx} rotation={[0, item.angle, 0]}>
              <mesh
                ref={(m) => {
                  petals.current[idx] = m
                }}
                args={[geometries[item.l], petalMaterial]}
                position={[0, -0.02 * item.l, s.radius]}
                rotation={[s.closedTilt, 0, 0]}
              />
            </group>
          )
        })}
        {Array.from({ length: 5 }, (_, i) => (
          <group key={`sepal-${i}`} rotation={[0, (i / 5) * Math.PI * 2 + 0.3, 0]}>
            <mesh args={[sepalGeometry, greenMaterial]} position={[0, -0.04, 0.08]} rotation={[2.05, 0, 0]} />
          </group>
        ))}
      </group>

      <mesh>
        <tubeGeometry args={[stemCurve, 48, 0.04, 8, false]} />
        <meshStandardMaterial color="#2c5222" roughness={0.7} />
      </mesh>
      <mesh args={[leafGeometry, greenMaterial]} position={[0.02, -0.75, 0.02]} rotation={[0.2, 0.6, -1.05]} />
      <mesh args={[leafGeometry, greenMaterial]} position={[-0.03, -1.35, 0.03]} rotation={[0.15, -2.4, 1.1]} scale={0.85} />
    </group>
  )
}

/** Quầng sáng mềm sau bông hoa (rim glow giả, rẻ). */
function Halo({ accent, clock }) {
  const ref = useRef()
  const texture = useDisposable(() => makeGlowTexture(128, { hardness: 0.05 }), [])
  useFrame(() => {
    if (!ref.current) return
    const k = smoothstep(0, 6, clock.t)
    ref.current.material.opacity = 0.32 + 0.28 * k + Math.sin(clock.idle * 0.8) * 0.04
    ref.current.scale.setScalar(lerp(2.6, 3.6, k))
  })
  return (
    <sprite ref={ref} position={[0, HEAD_Y + 0.4, -0.9]}>
      <spriteMaterial map={texture} color={accent} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </sprite>
  )
}

/** Cánh hồng rơi lơ lửng (InstancedMesh). */
function FloatingPetals({ count, accent, clock, reducedMotion }) {
  const ref = useRef()
  const geometry = useDisposable(() => makePetalGeometry({ width: 0.14, length: 0.17, cup: 0.6, curl: 0.3, segmentsX: 4, segmentsY: 5 }), [])
  const material = useDisposable(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(accent).lerp(new THREE.Color('#ffd1dc'), 0.25),
        side: THREE.DoubleSide,
        roughness: 0.6,
      }),
    [accent],
  )
  const state = useMemo(() => {
    const rand = seededRandom(42)
    return Array.from({ length: count }, () => ({
      x: (rand() - 0.5) * 4,
      y: rand() * 5 - 2,
      z: -2.2 + rand() * 3,
      fall: 0.08 + rand() * 0.12,
      phase: rand() * Math.PI * 2,
      spin: 0.4 + rand() * 0.8,
    }))
  }, [count])
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const dt = Math.min(delta, 1 / 20) * (reducedMotion ? 0.3 : 1)
    const t = clock.idle
    state.forEach((p, i) => {
      p.y -= p.fall * dt
      if (p.y < -2.4) p.y = 2.8
      dummy.position.set(p.x + Math.sin(t * 0.5 + p.phase) * 0.25, p.y, p.z)
      dummy.rotation.set(t * p.spin + p.phase, t * p.spin * 0.7, Math.sin(t + p.phase))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

const NAME_VERTEX = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform float uSize;
  attribute vec3 aStart;
  attribute float aSeed;
  varying float vAlpha;
  void main() {
    float local = clamp((uProgress - aSeed * 0.4) / 0.6, 0.0, 1.0);
    float e = 1.0 - pow(1.0 - local, 3.0);
    vec3 p = mix(aStart, position, e);
    // Đường bay cong xoáy, tắt dần khi tới đích
    float swirl = (1.0 - e) * 0.45;
    p.x += sin(aSeed * 31.0 + e * 5.0) * swirl;
    p.z += cos(aSeed * 17.0 + e * 5.0) * swirl;
    // Lấp lánh sau khi thành chữ
    p.y += sin(uTime * 2.0 + aSeed * 40.0) * 0.006 * e;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.75 + 0.25 * sin(uTime * 3.0 + aSeed * 60.0);
    gl_PointSize = uSize * (0.6 + 0.6 * fract(aSeed * 13.0)) * (1.0 / -mv.z);
    vAlpha = smoothstep(0.0, 0.15, local) * twinkle;
  }
`
const NAME_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor * (1.0 + a * 1.4), a * vAlpha);
  }
`

/** Tên người nhận kết từ hạt sáng bay ra từ bông hoa. */
function ParticleName({ name, count, accent, clock, reducedMotion, onFormed }) {
  const { size, gl } = useThree()
  // Bề rộng chữ theo khung hình cuối của camera (z = 5.2, fov theo CameraRig)
  const fov = size.width / size.height < 0.75 ? 46 : 36
  const visibleW = 2 * 5.2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (size.width / size.height)
  const width = Math.round(Math.min(visibleW * 0.84, 3.4) * 10) / 10
  const text = useTextPoints(name, { count, width, maxHeight: 0.8, depth: 0.08 })
  const formed = useRef(false)

  const geometry = useDisposable(() => {
    if (!text) return null
    const g = new THREE.BufferGeometry()
    const rand = seededRandom(9)
    const start = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      const r = 0.15 + rand() * 0.55
      const a = rand() * Math.PI * 2
      start[i * 3] = Math.cos(a) * r
      start[i * 3 + 1] = HEAD_Y + 0.5 + (rand() - 0.3) * 0.6 - NAME_Y
      start[i * 3 + 2] = Math.sin(a) * r
      seed[i] = rand()
    }
    g.setAttribute('position', new THREE.BufferAttribute(text.points, 3))
    g.setAttribute('aStart', new THREE.BufferAttribute(start, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [text, count])

  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: NAME_VERTEX,
        fragmentShader: NAME_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uProgress: { value: 0 },
          uTime: { value: 0 },
          uSize: { value: 20 },
          uColor: { value: new THREE.Color(accent).lerp(new THREE.Color('#fff1f4'), 0.55) },
        },
      }),
    [accent],
  )

  useFrame(() => {
    const speed = reducedMotion ? TIME_REDUCED : 1
    const p = progress(clock.t * speed, T_NAME[0], T_NAME[1])
    material.uniforms.uProgress.value = p
    material.uniforms.uTime.value = clock.idle
    material.uniforms.uSize.value = 20 * gl.getPixelRatio() * (size.height / 700)
    if (p >= 1 && !formed.current && geometry) {
      formed.current = true
      onFormed()
    }
  })

  if (!geometry) return null
  return <points args={[geometry, material]} position={[0, NAME_Y, 0.35]} frustumCulled={false} />
}

function CameraRig({ clock, reducedMotion }) {
  const { camera, size } = useThree()
  useEffect(() => {
    camera.fov = size.width / size.height < 0.75 ? 46 : 36
    camera.updateProjectionMatrix()
  }, [camera, size])
  useFrame(() => {
    const k = reducedMotion ? 1 : easeInOutCubic(progress(clock.t, 0, 7.5))
    const sway = reducedMotion ? 0 : Math.sin(clock.idle * 0.18) * 0.35
    camera.position.set(sway, lerp(1.5, 0.75, k), lerp(8.2, 5.2, k))
    camera.lookAt(0, LOOK_Y, 0)
  })
  return null
}

/** sfx: pad "nở" khi nụ hé, sương lấp lánh giữa chừng, chuông + lấp lánh khi tên kết hạt. */
function RoseSfx({ clock, reducedMotion }) {
  const sfx = useSfx()
  const done = useRef({})
  useFrame(() => {
    if (clock.t <= 0) return
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    const once = (key, at, fn) => {
      if (s >= at && !done.current[key]) {
        done.current[key] = true
        fn()
      }
    }
    once('bloom', T_BLOOM[0], () => sfx.play('bloom', { volume: 0.8 }))
    once('dew', T_BLOOM[0] + 2.2, () => sfx.play('sparkle', { volume: 0.5, pan: 0.3 }))
    once('name', T_NAME[0], () => {
      sfx.play('chime', { volume: 0.6 })
      sfx.play('sparkle', { volume: 0.7, delay: 0.3, pan: -0.3 })
    })
  })
  return null
}

function RoseWorld({ data, started, preview, reducedMotion, onReveal }) {
  const clock = useTimeline(started)
  const accent = data.accent || '#e11d48'

  return (
    <>
      <fog attach="fog" args={['#0d0408', 7, 14]} />
      <hemisphereLight args={['#ffd9e2', '#1a0a10', 0.35]} />
      <directionalLight position={[2.5, 3, 4]} intensity={1.8} color="#fff0e6" />
      {/* Rim light phía sau: viền cánh sáng lên */}
      <directionalLight position={[-1.5, 2.2, -4]} intensity={3.2} color="#ffc4d2" />
      <pointLight position={[0, HEAD_Y + 0.5, 1.4]} intensity={1.2} distance={4} color={accent} />

      <CameraRig clock={clock} reducedMotion={reducedMotion} />
      <RoseSfx clock={clock} reducedMotion={reducedMotion} />
      <Halo accent={accent} clock={clock} />
      <Rose accent={accent} clock={clock} reducedMotion={reducedMotion} />
      <Sparkles
        count={budget({ desktop: 60, mobile: 40, preview: 24 }, preview)}
        scale={[1.8, 1.5, 1.8]}
        position={[0, HEAD_Y + 0.45, 0]}
        size={3}
        speed={reducedMotion ? 0 : 0.25}
        opacity={0.9}
        color="#fff6f8"
      />
      <FloatingPetals
        count={budget({ desktop: 40, mobile: 26, preview: 14 }, preview)}
        accent={accent}
        clock={clock}
        reducedMotion={reducedMotion}
      />
      <ParticleName
        name={data.recipientName}
        count={budget({ desktop: 2600, mobile: 1700, preview: 900 }, preview)}
        accent={accent}
        clock={clock}
        reducedMotion={reducedMotion}
        onFormed={onReveal}
      />

      <EffectComposer multisampling={0}>
        <Bloom luminanceThreshold={0.62} intensity={0.85} radius={0.6} mipmapBlur />
      </EffectComposer>
    </>
  )
}

export default function Scene(props) {
  return (
    <StageCanvas preview={props.preview} background="#0d0408" camera={{ position: [0, 1.5, 8.2], fov: 40, near: 0.1, far: 40 }}>
      <RoseWorld {...props} />
    </StageCanvas>
  )
}
