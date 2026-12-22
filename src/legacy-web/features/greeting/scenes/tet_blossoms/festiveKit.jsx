/**
 * Helper dùng chung cho 3 scene lễ hội: tet_blossoms / mid_autumn / christmas_snow.
 * Tiêu đề (headline + tên) vẽ bằng canvas texture, hiện bằng shader quét sáng trái → phải;
 * pháo sáng nhỏ (bursts) bằng glow points. Không dùng drei <Html>.
 */
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useDisposable } from '../../stage/three-utils'
import { HAND_FONT, makeTextTexture, rand, useFontReady, useGlowPoints } from '../fireworks/kit'

export function headlineOf(data, fallback) {
  const h = data?.occasion?.headline
  return (typeof h === 'string' && h.trim()) || fallback
}

export const nameOf = (data) => String(data?.recipientName || '').trim()

/** Canvas 2D không hiểu var(--…) → đọc tên family thật mà next/font gắn vào <html>. */
export function titleFont() {
  const v =
    typeof document !== 'undefined'
      ? getComputedStyle(document.documentElement).getPropertyValue('--font-be-vietnam').trim()
      : ''
  return `${v ? `${v}, ` : ''}"Be Vietnam Pro", system-ui, sans-serif`
}

const TITLE_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const TITLE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uProgress;
uniform float uOpacity;
uniform vec3 uShine;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uMap, vUv);
  float x = vUv.x + (vUv.y - 0.5) * 0.18;
  float edge = uProgress * 1.4 - 0.2;
  float m = smoothstep(edge + 0.12, edge - 0.04, x);
  float rim = smoothstep(0.1, 0.0, abs(x - edge)) * (1.0 - smoothstep(0.9, 1.0, uProgress));
  gl_FragColor = vec4(c.rgb + uShine * rim, c.a * m * uOpacity);
  #include <colorspace_fragment>
}`

/**
 * Texture tiêu đề (headline Be Vietnam Pro 600 + tên Dancing Script) + ShaderMaterial quét sáng.
 * name rỗng → chỉ headline (cỡ lớn hơn). Đặt material.uniforms.uProgress/uOpacity trong useFrame.
 * → { tex: { texture, aspect } | null, material }
 */
export function useTitle({ headline, name, headlineColor = '#FFF3E2', nameColor = '#FFF8EC', glow, blur = 20, shine = '#FFF1C8' }) {
  const font = useMemo(titleFont, [])
  const handReady = useFontReady(name || headline)
  const headReady = useFontReady(headline, `600 80px ${font}`)
  const ready = handReady && headReady
  const tex = useDisposable(() => {
    if (!ready) return null
    const lines = [{ text: headline, size: name ? 84 : 120, font, weight: 600, color: headlineColor }]
    if (name) lines.push({ text: name, size: 176, font: HAND_FONT, weight: 700, color: nameColor })
    return makeTextTexture(lines, { maxWidth: 1300, glow, blur })
  }, [ready, headline, name, headlineColor, nameColor, glow, blur, font])
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: null },
          uProgress: { value: 0 },
          uOpacity: { value: 0 },
          uShine: { value: new THREE.Color(shine) },
        },
        vertexShader: TITLE_VERT,
        fragmentShader: TITLE_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [shine],
  )
  useEffect(() => {
    material.uniforms.uMap.value = tex?.texture ?? null
  }, [tex, material])
  return { tex, material }
}

/** Sự kiện một lần trên timeline (âm thanh, pháo sáng): cue('key', now, at, fn). */
export function useCues() {
  return useMemo(() => {
    const fired = new Set()
    return (key, now, at, fn) => {
      if (now >= at && !fired.has(key)) {
        fired.add(key)
        fn()
      }
    }
  }, [])
}

/** Scale plane 1×1 cho vừa khung maxW × maxH, giữ tỉ lệ texture. */
export function fitPlane(mesh, aspect, maxW, maxH) {
  let w = maxW
  let h = w / aspect
  if (h > maxH) {
    h = maxH
    w = h * aspect
  }
  mesh.scale.set(w, h, 1)
  return h
}

/**
 * Pháo sáng nhỏ: pool glow points, burst(x,y,z,n,colors) bắn tia toả tròn, step(dt) mỗi frame.
 * Không setState — chỉ ghi buffer.
 */
export function useBursts(count) {
  const gp = useGlowPoints(count, { soft: 1.3 })
  const sim = useMemo(
    () => ({
      v: new Float32Array(count * 3),
      life: new Float32Array(count),
      max: new Float32Array(count).fill(1),
      base: new Float32Array(count),
      next: 0,
      c: new THREE.Color(),
    }),
    [count],
  )
  return useMemo(
    () => ({
      gp,
      burst(x, y, z, n, colors, { speed = 2.2, size = 0.1, life = 1.1 } = {}) {
        for (let k = 0; k < n; k += 1) {
          const i = sim.next
          sim.next = (i + 1) % count
          const a = Math.random() * Math.PI * 2
          const e = Math.acos(rand(-1, 1))
          const s = speed * rand(0.45, 1)
          sim.v.set([Math.sin(e) * Math.cos(a) * s, Math.sin(e) * Math.sin(a) * s, Math.cos(e) * s * 0.4], i * 3)
          gp.pos.set([x, y, z], i * 3)
          sim.c.set(colors[k % colors.length]).multiplyScalar(1.7)
          gp.col.set([sim.c.r, sim.c.g, sim.c.b], i * 3)
          sim.base[i] = size * rand(0.7, 1.3)
          sim.max[i] = life * rand(0.6, 1)
          sim.life[i] = sim.max[i]
        }
      },
      step(dt, gravity = 1.4) {
        const drag = Math.exp(-2.4 * dt)
        for (let i = 0; i < count; i += 1) {
          if (sim.life[i] <= 0) {
            gp.alpha[i] = 0
            continue
          }
          sim.life[i] -= dt
          const j = i * 3
          sim.v[j] *= drag
          sim.v[j + 1] = sim.v[j + 1] * drag - gravity * dt
          sim.v[j + 2] *= drag
          gp.pos[j] += sim.v[j] * dt
          gp.pos[j + 1] += sim.v[j + 1] * dt
          gp.pos[j + 2] += sim.v[j + 2] * dt
          const f = Math.max(0, sim.life[i] / sim.max[i])
          gp.alpha[i] = f * (0.75 + 0.25 * Math.sin(sim.life[i] * 40 + i))
          gp.size[i] = sim.base[i] * (0.5 + 0.5 * f)
        }
        gp.update()
      },
    }),
    [gp, sim, count],
  )
}
