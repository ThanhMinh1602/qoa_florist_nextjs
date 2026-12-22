/**
 * Mưa tạnh, cầu vồng — chạng vạng mưa (vệt mưa LineSegments, gợn nước InstancedMesh trên mặt đất ướt,
 * mây xám, chớp xa + sấm khẽ). Sau `started`: mưa ngừng rơi (giọt cuối rơi nốt), mây tách hai bên,
 * trời ấm dần, nắng chiếu tia, cầu vồng vẽ từ trái sang phải, một bông hoa nhỏ nhú lên và nở;
 * tiêu đề + tên hiện nhẹ trong lòng cầu vồng → onReveal. Mọi thứ chính nằm trong ~55% phía trên.
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx, useSfxLoop } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  makeGlowTexture,
  makePetalGeometry,
  progress,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { SceneBloom, useLatest, useRevealOnce } from '../fireworks/kit'
import { Clouds, headlineOf, placeText, useCloudTexture, useTextSprite } from '../wedding_rings/kit'

const GROUND_Y = -0.4
const RAINBOW_Z = -8
const SUN = [1.2, 6.8, -12] // chiếu ra màn hình ≈ (0.5, 2.9)

const T_PART = 0.3
const T_SUN = 1.2
const T_ARC = 1.8
const T_SPROUT = 2.2
const T_BLOOM = 3.0
const T_TEXT = 3.6
const T_REVEAL = 5.2

const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const SKY_FRAG = /* glsl */ `
uniform vec3 uDusk0; uniform vec3 uDusk1; uniform vec3 uDusk2;
uniform vec3 uDay0; uniform vec3 uDay1; uniform vec3 uDay2;
uniform float uMix; uniform float uFlash;
varying vec2 vUv;
vec3 grad(vec3 top, vec3 mid, vec3 bot, float y) {
  return y > 0.5 ? mix(mid, top, (y - 0.5) * 2.0) : mix(bot, mid, y * 2.0);
}
void main() {
  float y = vUv.y;
  vec3 c = mix(grad(uDusk0, uDusk1, uDusk2, y), grad(uDay0, uDay1, uDay2, y), uMix);
  c += vec3(0.55, 0.6, 0.75) * uFlash * smoothstep(0.3, 1.0, y);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`

const ARC_VERT = /* glsl */ `
varying vec2 vPos;
void main() { vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const ARC_FRAG = /* glsl */ `
uniform float uInner; uniform float uOuter; uniform float uDraw; uniform float uOpacity;
varying vec2 vPos;
void main() {
  float r = length(vPos);
  float band = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
  float a = atan(vPos.y, vPos.x);
  float along = (3.14159265 - a) / 3.14159265; // 0 ở chân trái → 1 ở chân phải
  float h = (1.0 - band) * 0.78; // ngoài đỏ → trong tím
  vec3 c = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  c = mix(vec3(1.0), c, 0.78);
  float alpha = smoothstep(0.0, 0.2, band) * (1.0 - smoothstep(0.8, 1.0, band));
  alpha *= 1.0 - smoothstep(uDraw - 0.04, uDraw, along);
  alpha *= smoothstep(0.0, 0.12, sin(a)); // chân cầu vồng tan vào chân trời
  gl_FragColor = vec4(pow(c, vec3(2.2)), alpha * uOpacity);
  #include <colorspace_fragment>
}`

const RAY_FRAG = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
void main() {
  // uv.y = 1 ở mặt trời, nhạt dần xuống dưới
  float a = pow(vUv.y, 1.4) * smoothstep(0.0, 0.5, vUv.x) * (1.0 - smoothstep(0.5, 1.0, vUv.x));
  gl_FragColor = vec4(vec3(1.0, 0.88, 0.66), a * uOpacity);
}`
const RAY_VERT = SKY_VERT

function RainScene({ name, headline, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const clock = useTimeline(started, reducedMotion ? 1.6 : 1)
  const sfxRef = useLatest(sfx)

  const rainN = budget({ desktop: 700, mobile: 420, preview: 160 }, preview)
  const rippleN = budget({ desktop: 40, mobile: 26, preview: 10 }, preview)

  const nameSprite = useTextSprite([{ text: name, size: 150, color: '#FFF6E6' }], { glow: 'rgba(255,170,90,0.8)', blur: 22 })
  const headSprite = useTextSprite([{ text: headline, size: 104, color: '#FFFFFF' }], { glow: 'rgba(120,90,140,0.55)', blur: 16 })

  const cloudTex = useCloudTexture()
  const geos = useDisposable(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.04, 0.3, 0),
      new THREE.Vector3(-0.03, 0.6, 0.02),
      new THREE.Vector3(0.01, 0.82, 0.04),
    ])
    const ray = new THREE.PlaneGeometry(1.6, 16)
    ray.translate(0, -8, 0)
    const g = {
      rain: new THREE.BufferGeometry(),
      ripple: new THREE.RingGeometry(0.86, 1, 40),
      arc: new THREE.RingGeometry(5.0, 5.9, 128, 1, 0, Math.PI),
      stem: new THREE.TubeGeometry(curve, 24, 0.018, 6, false),
      leaf: makePetalGeometry({ width: 0.14, length: 0.26, cup: 0.3, curl: 0.2, segmentsX: 4, segmentsY: 6, colors: ['#3E7A3A', '#5FA34E', '#8CCB6A'] }),
      petal: makePetalGeometry({ width: 0.17, length: 0.24, cup: 0.55, curl: 0.3, segmentsX: 6, segmentsY: 8, colors: ['#FFD3B5', '#FF9C8A', '#FF6F7F'] }),
      ray,
    }
    g.ripple.rotateX(-Math.PI / 2)
    const pos = new Float32Array(rainN * 6)
    const col = new Float32Array(rainN * 6)
    for (let i = 0; i < rainN; i += 1) {
      // Đầu vệt sáng, đuôi đen → additive nên đuôi tan dần
      col.set([0.75, 0.82, 0.95, 0, 0, 0], i * 6)
    }
    g.rain.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.rain.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.dispose = () => Object.values(g).forEach((v) => v?.isBufferGeometry && v.dispose())
    return g
  }, [rainN])

  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64, { hardness: 0.2 })
    const c = (hex) => new THREE.Color(hex)
    const m = {
      glow,
      sky: new THREE.ShaderMaterial({
        uniforms: {
          uDusk0: { value: c('#1F2638') },
          uDusk1: { value: c('#3A4257') },
          uDusk2: { value: c('#5E6074') },
          uDay0: { value: c('#5D9AD6') },
          uDay1: { value: c('#E9C6B0') },
          uDay2: { value: c('#FFD9A6') },
          uMix: { value: 0 },
          uFlash: { value: 0 },
        },
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        depthWrite: false,
      }),
      arc: new THREE.ShaderMaterial({
        uniforms: { uInner: { value: 5.0 }, uOuter: { value: 5.9 }, uDraw: { value: 0 }, uOpacity: { value: 0.62 } },
        vertexShader: ARC_VERT,
        fragmentShader: ARC_FRAG,
        transparent: true,
        depthWrite: false,
      }),
      ray: new THREE.ShaderMaterial({ uniforms: { uOpacity: { value: 0 } }, vertexShader: RAY_VERT, fragmentShader: RAY_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      sun: new THREE.MeshBasicMaterial({ map: glow, color: '#FFE2A8', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      cloud: new THREE.MeshBasicMaterial({ map: cloudTex, color: '#4B5266', transparent: true, opacity: 0.96, depthWrite: false, fog: false }),
      rain: new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
      ripple: new THREE.MeshBasicMaterial({ color: '#AFC2DC', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
      ground: new THREE.MeshStandardMaterial({ color: '#262C36', roughness: 0.3, metalness: 0.25 }),
      stem: new THREE.MeshStandardMaterial({ color: '#4E8F43', roughness: 0.6 }),
      leaf: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6 }),
      petal: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.5, emissive: '#FF6F7F', emissiveIntensity: 0.12 }),
      heart: new THREE.MeshStandardMaterial({ color: '#FFC93C', emissive: '#FFB020', emissiveIntensity: 0.6, roughness: 0.5 }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture) && v.dispose())
    return m
  }, [cloudTex])
  const colors = useMemo(
    () => ({
      cloudDusk: new THREE.Color('#4B5266'),
      cloudDay: new THREE.Color('#FFF4EC'),
      groundDusk: new THREE.Color('#262C36'),
      groundDay: new THREE.Color('#5E7B4E'),
    }),
    [],
  )

  const sim = useMemo(() => {
    const drops = new Float32Array(rainN * 4) // x, y, z, speed
    for (let i = 0; i < rainN; i += 1) {
      drops[i * 4] = (Math.random() - 0.5) * 12
      drops[i * 4 + 1] = Math.random() * 8 + GROUND_Y
      drops[i * 4 + 2] = -9 + Math.random() * 12
      drops[i * 4 + 3] = 9 + Math.random() * 4
    }
    return {
      drops,
      ripples: Array.from({ length: rippleN }, () => ({ x: 0, z: 0, age: 9, life: 1 })),
      nextRipple: 0,
      o: new THREE.Object3D(),
      c: new THREE.Color(),
      part: { current: 0 },
      flash: 0,
      nextThunder: 1.2,
      chimed: false,
      bloomed: false,
      revealed: false,
    }
  }, [rainN, rippleN])

  const r = {
    rain: useRef(null),
    ripple: useRef(null),
    hemi: useRef(null),
    sunLight: useRef(null),
    rays: useRef(null),
    sun: useRef(null),
    stem: useRef(null),
    leafL: useRef(null),
    leafR: useRef(null),
    head: useRef(null),
    petals: useRef([]),
    name: useRef(null),
    title: useRef(null),
  }

  useEffect(() => {
    const m = r.ripple.current
    if (!m) return
    for (let i = 0; i < rippleN; i += 1) m.setColorAt(i, sim.c.setScalar(0))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, rippleN])

  const petalCount = 7

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const halfW = viewport.width / 2
    const raining = !started

    // Chớp xa + sấm khẽ khi đang mưa
    if (raining && time > sim.nextThunder && !reducedMotion) {
      sim.nextThunder = time + 9 + Math.random() * 6
      sim.flash = 1
      sfxRef.current?.play('thunder_soft', { volume: 0.4, delay: 0.35, pan: (Math.random() - 0.5) * 0.8 })
    }
    sim.flash = Math.max(0, sim.flash - dt * 2.2)
    const flicker = sim.flash > 0 ? sim.flash * (0.6 + 0.4 * Math.sin(time * 60)) : 0

    // Trời: tối → ấm; mây tách + sáng màu; nắng + tia
    const day = started ? easeInOutSine(progress(t, 0.5, 2.6)) : 0
    mats.sky.uniforms.uMix.value = day
    mats.sky.uniforms.uFlash.value = flicker * 0.35
    sim.part.current = started ? easeInOutCubic(progress(t, T_PART, 2.4)) : 0
    mats.cloud.color.copy(colors.cloudDusk).lerp(colors.cloudDay, day)
    mats.cloud.opacity = 0.96 - day * 0.2
    mats.ground.color.copy(colors.groundDusk).lerp(colors.groundDay, day)
    const sun = started ? easeOutCubic(progress(t, T_SUN, 1.8)) : 0
    mats.sun.opacity = sun * 0.95
    r.sun.current.scale.setScalar(5 + sun * 2 + Math.sin(time * 0.8) * 0.2)
    mats.ray.uniforms.uOpacity.value = sun * (reducedMotion ? 0.12 : 0.2) * (0.85 + 0.15 * Math.sin(time * 0.7))
    if (!reducedMotion) r.rays.current.rotation.z = Math.sin(time * 0.15) * 0.05
    r.hemi.current.intensity = 0.55 + day * 0.9 + flicker * 0.8
    r.sunLight.current.intensity = 0.25 + sun * 2.2

    // Cầu vồng vẽ dần
    const arc = started ? easeInOutCubic(progress(t, T_ARC, reducedMotion ? 1.2 : 2)) : 0
    mats.arc.uniforms.uDraw.value = arc * 1.05
    if (started && t >= T_ARC && !sim.chimed) {
      sim.chimed = true
      sfxRef.current?.play('chime', { volume: 0.5 })
    }

    // Mưa: đang mưa thì giọt chạm đất sinh lại; tạnh thì giọt rơi nốt rồi biến mất
    const pos = geos.rain.attributes.position.array
    const d = sim.drops
    const slant = 0.06
    for (let i = 0; i < rainN; i += 1) {
      const j = i * 4
      d[j + 1] -= d[j + 3] * dt
      d[j] -= d[j + 3] * dt * slant
      if (d[j + 1] < GROUND_Y && d[j + 1] > -50) {
        if (raining) {
          // Gợn nước: chỉ một phần giọt chạm đất, chỉ vùng gần camera
          if (d[j + 2] > -6 && Math.random() < 0.06) {
            const rp = sim.ripples[sim.nextRipple]
            sim.nextRipple = (sim.nextRipple + 1) % rippleN
            rp.x = d[j]
            rp.z = d[j + 2]
            rp.age = 0
            rp.life = 0.6 + Math.random() * 0.5
          }
          d[j] = (Math.random() - 0.5) * (halfW * 2 + 6)
          d[j + 1] = 6 + Math.random() * 3
          d[j + 2] = -9 + Math.random() * 12
        } else {
          d[j + 1] = -100
        }
      }
      const k = i * 6
      const len = 0.28
      pos[k] = d[j]
      pos[k + 1] = d[j + 1]
      pos[k + 2] = d[j + 2]
      pos[k + 3] = d[j] + len * slant
      pos[k + 4] = d[j + 1] + len
      pos[k + 5] = d[j + 2]
    }
    geos.rain.attributes.position.needsUpdate = true

    const rm = r.ripple.current
    for (let i = 0; i < rippleN; i += 1) {
      const rp = sim.ripples[i]
      rp.age += dt
      const f = rp.age / rp.life
      const alive = f < 1
      sim.o.position.set(rp.x, GROUND_Y + 0.002, rp.z)
      sim.o.scale.setScalar(alive ? 0.03 + f * 0.32 : 0)
      sim.o.updateMatrix()
      rm.setMatrixAt(i, sim.o.matrix)
      rm.setColorAt(i, sim.c.setScalar(alive ? (1 - f) ** 1.5 : 0))
    }
    rm.instanceMatrix.needsUpdate = true
    if (rm.instanceColor) rm.instanceColor.needsUpdate = true

    // Hoa: thân mọc → lá xoè → nụ nở
    const grow = started ? easeOutCubic(progress(t, T_SPROUT, 1.3)) : 0
    r.stem.current.scale.set(1, Math.max(0.001, grow), 1)
    r.stem.current.visible = grow > 0
    const leaf = started ? easeOutBack(progress(t, T_SPROUT + 0.5, 0.9)) : 0
    r.leafL.current.scale.setScalar(Math.max(0.001, leaf))
    r.leafR.current.scale.setScalar(Math.max(0.001, leaf * 0.85))
    const head = r.head.current
    head.position.set(0.01, 0.82 * grow, 0.04)
    head.scale.setScalar(Math.max(0.001, easeOutCubic(progress(t, T_SPROUT + 0.6, 0.8))))
    head.rotation.z = Math.sin(time * 0.9) * 0.04
    const open = started ? easeOutCubic(progress(t, T_BLOOM, reducedMotion ? 0.8 : 1.4)) : 0
    r.petals.current.forEach((p) => {
      if (p) p.rotation.x = 0.18 + open * 1.05
    })
    if (started && t >= T_BLOOM && !sim.bloomed) {
      sim.bloomed = true
      sfxRef.current?.play('bloom', { volume: 0.55 })
    }

    // Chữ
    const tf = started ? easeOutCubic(progress(t, T_TEXT, 1.4)) : 0
    placeText(r.title.current, headSprite, { width: Math.min(viewport.width * 0.88, 5), maxHeight: 0.6, opacity: tf })
    r.title.current.position.set(0, 2.0 - (1 - tf) * 0.12, 0.5)
    const nf = started ? easeOutCubic(progress(t, T_TEXT + 0.5, 1.4)) : 0
    placeText(r.name.current, nameSprite, { width: Math.min(viewport.width * 0.72, 4), maxHeight: 0.62, opacity: nf })
    r.name.current.position.set(0, 1.25 - (1 - nf) * 0.12, 0.5)

    if (started && t >= T_REVEAL && !sim.revealed) {
      sim.revealed = true
      onReveal()
    }
  })

  return (
    <>
      <hemisphereLight ref={r.hemi} args={['#DCE6FF', '#30343F', 0.55]} />
      <directionalLight ref={r.sunLight} position={[SUN[0], SUN[1], 4]} intensity={0.25} color="#FFE1B0" />

      <mesh position={[0, 7, -30]} material={mats.sky} renderOrder={-10}>
        <planeGeometry args={[90, 20]} />
      </mesh>
      <mesh ref={r.sun} position={SUN} material={mats.sun}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <group ref={r.rays} position={SUN}>
        {[-0.5, -0.28, -0.1, 0.08, 0.26, 0.45].map((a, i) => (
          <mesh key={a} geometry={geos.ray} material={mats.ray} rotation-z={a} scale={[0.6 + (i % 3) * 0.35, 1, 1]} />
        ))}
      </group>

      <mesh geometry={geos.arc} material={mats.arc} position={[0, GROUND_Y - 0.3, RAINBOW_Z]} />

      <Clouds clouds={preview ? 3 : 5} area={[-8, 8, 5.6, 8.6, -11]} material={mats.cloud} partRef={sim.part} drift={0.05} seed={6} shade={0.18} />
      <Clouds clouds={preview ? 3 : 4} area={[-7, 7, 3.6, 5.8, -7]} material={mats.cloud} partRef={sim.part} drift={0.08} seed={13} shade={0.18} />

      <mesh position={[0, GROUND_Y, -10]} rotation-x={-Math.PI / 2} material={mats.ground}>
        <planeGeometry args={[80, 38]} />
      </mesh>
      <instancedMesh key={rippleN} ref={r.ripple} args={[geos.ripple, mats.ripple, rippleN]} frustumCulled={false} />
      <lineSegments ref={r.rain} geometry={geos.rain} material={mats.rain} frustumCulled={false} />

      {/* Hoa */}
      <group position={[0, GROUND_Y, 1.2]}>
        <mesh ref={r.stem} geometry={geos.stem} material={mats.stem} visible={false} />
        <group position={[0.02, 0.22, 0]}>
          <mesh ref={r.leafL} geometry={geos.leaf} material={mats.leaf} rotation={[0.3, 0.4, 1.0]} scale={0.001} />
        </group>
        <group position={[0.0, 0.36, 0]}>
          <mesh ref={r.leafR} geometry={geos.leaf} material={mats.leaf} rotation={[0.3, -0.4, -0.95]} scale={0.001} />
        </group>
        <group ref={r.head} scale={0.001} rotation-x={0.55}>
          {Array.from({ length: petalCount }, (_, i) => (
            <group key={i} rotation-y={(i / petalCount) * Math.PI * 2}>
              <mesh
                ref={(el) => {
                  r.petals.current[i] = el
                }}
                geometry={geos.petal}
                material={mats.petal}
                rotation-x={0.18}
              />
            </group>
          ))}
          <mesh material={mats.heart} position={[0, 0.02, 0]}>
            <sphereGeometry args={[0.055, 16, 12]} />
          </mesh>
        </group>
      </group>

      <mesh ref={r.title} material={headSprite.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={r.name} material={nameSprite.material} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const live = started || preview
  useSfxLoop('rain', !live, { volume: 0.5 })
  useEffect(() => {
    if (live) sfx?.play('rain_stop', { volume: 0.5 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live])
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  const headline = headlineOf(data, 'Mọi chuyện rồi sẽ ổn')
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#2E3547' }}>
      <StageCanvas preview={preview} background="#2E3547" camera={{ position: [0, 0, 9], fov: 45, near: 0.1, far: 80 }}>
        <RainScene
          name={name}
          headline={headline}
          started={live}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
          sfx={sfx}
        />
        <SceneBloom preview={preview} intensity={0.6} threshold={0.88} radius={0.55} />
      </StageCanvas>
    </div>
  )
}
