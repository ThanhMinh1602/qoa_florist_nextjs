/**
 * Helper dùng chung cho các scene 3D của thiệp (scenes/<id>/Scene.jsx).
 * Chỉ import file này từ trong scene (đã lazy) — KHÔNG import từ GreetingStage / trang admin,
 * vì nó kéo theo three + r3f.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/* ------------------------------------------------------------------ */
/* Số học / easing                                                     */
/* ------------------------------------------------------------------ */

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
export const lerp = (a, b, t) => a + (b - a) * t
export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** Tiến độ 0..1 của một đoạn [start, start+duration] trên timeline (giây). */
export const progress = (t, start, duration) => clamp01((t - start) / duration)
export const easeOutCubic = (t) => 1 - (1 - t) ** 3
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const easeOutBack = (t, s = 1.70158) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2
export const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2

/** Hash chuỗi → seed 32-bit (FNV-1a). Dùng tên người nhận làm seed để mỗi thiệp "riêng". */
export function hashString(str) {
  let h = 2166136261
  const s = String(str ?? '')
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** PRNG có seed (mulberry32) → hàm trả số [0,1). */
export function seededRandom(seed = 1) {
  let a = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function isCoarsePointer() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}

/** Số lượng particle theo thiết bị: preview < mobile < desktop. */
export function budget({ desktop, mobile, preview }, isPreview) {
  if (isPreview) return preview
  return isCoarsePointer() ? mobile : desktop
}

/* ------------------------------------------------------------------ */
/* Timeline                                                            */
/* ------------------------------------------------------------------ */

/**
 * Đồng hồ riêng của scene (giây kể từ khi `started`), gọi bên trong <Canvas>.
 * Không dùng state.clock.elapsedTime: r3f reset nó về 0 mỗi khi đổi frameloop
 * (StageCanvas tạm dừng khi tab ẩn). Delta bị kẹp để quay lại tab không nhảy cóc.
 * Trả về object sống (mutable): { t: giây kể từ started, idle: giây kể từ mount } — đọc trong useFrame.
 */
export function useTimeline(started, speed = 1) {
  const clock = useRef({ t: 0, idle: 0 }).current
  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20) * speed
    clock.idle += dt
    if (started) clock.t += dt
  })
  return clock
}

/* ------------------------------------------------------------------ */
/* Dispose                                                             */
/* ------------------------------------------------------------------ */

/**
 * Tạo geometry/material/texture bằng tay và tự dispose khi deps đổi hoặc unmount.
 * r3f chỉ tự dispose object khai báo bằng JSX; object truyền qua prop (geometry={geo})
 * thì không. three cho phép dùng lại object đã dispose (upload lại GPU) nên an toàn với StrictMode.
 */
export function useDisposable(factory, deps) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps)
  useEffect(
    () => () => {
      const list = Array.isArray(value) ? value : [value]
      list.forEach((item) => item?.dispose?.())
    },
    [value],
  )
  return value
}

/* ------------------------------------------------------------------ */
/* Texture / geometry                                                  */
/* ------------------------------------------------------------------ */

/** Texture tròn mờ (glow/bokeh) cho Points/Sprite. Nhớ dispose (dùng useDisposable). */
export function makeGlowTexture(size = 64, { hardness = 0.25 } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(hardness, 'rgba(255,255,255,0.85)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.22)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/**
 * Cánh hoa cong (BufferGeometry, gốc ở (0,0,0), dài theo +y, lòng cánh hướng -z).
 * - cup: độ khum ngang (0 phẳng → 1 cuộn gần nửa ống)
 * - curl: độ cong ngược ở mép trên (đầu cánh uốn ra ngoài, +z)
 * - openCup/openCurl: nếu truyền, thêm morph target "nở" (morphTargetInfluences[0]).
 * - colors: [gốc, giữa, mép] → thuộc tính color (bật vertexColors trên material).
 */
export function makePetalGeometry({
  width = 1,
  length = 1.2,
  cup = 0.5,
  curl = 0.15,
  openCup,
  openCurl,
  wave = 0.02,
  segmentsX = 10,
  segmentsY = 14,
  colors,
} = {}) {
  const geometry = new THREE.PlaneGeometry(1, 1, segmentsX, segmentsY)
  const base = geometry.attributes.position
  const count = base.count

  function shape(cupAmount, curlAmount) {
    const out = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      const u = base.getX(i) * 2 // -1..1 ngang
      const v = base.getY(i) + 0.5 // 0..1 dọc
      // Viền cánh: hẹp ở gốc, phình ở 2/3, bo tròn đầu
      const profile = Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.06)) ** 0.62 * (0.45 + 0.55 * v)
      const halfW = (width / 2) * profile
      const x0 = u * halfW
      // Khum ngang: uốn x lên cung tròn bán kính R
      const R = width / (0.4 + cupAmount * 3.2)
      const theta = x0 / R
      let x = R * Math.sin(theta)
      let z = -R * (1 - Math.cos(theta))
      // Uốn dọc: đầu cánh cong ra ngoài
      const bend = curlAmount * v ** 2.6
      let y = v * length * (1 - bend * 0.35)
      z += bend * length * 0.6
      // Mép lượn sóng nhẹ
      z += wave * Math.sin(u * 5.5 + v * 3.1) * v * Math.abs(u)
      out[i * 3] = x
      out[i * 3 + 1] = y
      out[i * 3 + 2] = z
    }
    return out
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(shape(cup, curl), 3))
  if (openCup !== undefined || openCurl !== undefined) {
    // Morph "nở": vị trí + normal riêng để ánh sáng đúng khi cánh mở.
    const open = new THREE.BufferGeometry()
    open.setIndex(geometry.index)
    open.setAttribute('position', new THREE.BufferAttribute(shape(openCup ?? cup, openCurl ?? curl), 3))
    open.computeVertexNormals()
    geometry.morphAttributes.position = [open.attributes.position]
    geometry.morphAttributes.normal = [open.attributes.normal]
  }

  if (colors) {
    const [c0, c1, c2] = colors.map((c) => new THREE.Color(c))
    const col = new Float32Array(count * 3)
    const tmp = new THREE.Color()
    for (let i = 0; i < count; i += 1) {
      const u = Math.abs(base.getX(i) * 2)
      const v = base.getY(i) + 0.5
      const t = clamp01(v * 0.85 + u * 0.25)
      if (t < 0.5) tmp.copy(c0).lerp(c1, t / 0.5)
      else tmp.copy(c1).lerp(c2, (t - 0.5) / 0.5)
      col[i * 3] = tmp.r
      col[i * 3 + 1] = tmp.g
      col[i * 3 + 2] = tmp.b
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(col, 3))
  }

  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

/* ------------------------------------------------------------------ */
/* Điểm từ chữ / hình                                                  */
/* ------------------------------------------------------------------ */

const NAME_FONT = '"Dancing Script", "Segoe Script", cursive'

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word
    if (!line || ctx.measureText(test).width <= maxWidth) line = test
    else {
      lines.push(line)
      line = word
    }
  })
  if (line) lines.push(line)
  return lines.slice(0, maxLines)
}

/**
 * Lấy mẫu đúng `count` điểm nằm trên nét chữ (canvas 2D) → Float32Array xyz,
 * tâm (0,0,0), rộng tối đa `width` đơn vị world, z = ±depth/2 ngẫu nhiên.
 * Gọi sau khi font đã tải (xem useTextPoints). Chữ dài tự xuống dòng (tối đa 2 dòng).
 * Trả thêm { width, height } thực tế.
 */
export function sampleTextPoints(text, {
  count = 2000,
  width = 6,
  maxHeight = Infinity,
  depth = 0.15,
  font = NAME_FONT,
  weight = 700,
  fontSize = 140,
  seed,
  maxLines = 2,
} = {}) {
  const display = String(text ?? '').trim() || 'Gửi bạn'
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const fontSpec = `${weight} ${fontSize}px ${font}`
  ctx.font = fontSpec
  const lines = wrapLines(ctx, display, fontSize * 7, maxLines)
  const lineH = fontSize * 1.15
  const textW = Math.max(...lines.map((l) => ctx.measureText(l).width), 1)
  const pad = Math.ceil(fontSize * 0.3)
  canvas.width = Math.ceil(textW + pad * 2)
  canvas.height = Math.ceil(lines.length * lineH + pad * 2)
  ctx.font = fontSpec
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  lines.forEach((l, i) => ctx.fillText(l, canvas.width / 2, pad + lineH * (i + 0.5)))

  const { data, width: w, height: h } = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const ink = []
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      if (data[(y * w + x) * 4 + 3] > 128) ink.push(x, y)
    }
  }
  const scale = Math.min(width / w, maxHeight / h)
  const rand = seededRandom(seed ?? hashString(display))
  const out = new Float32Array(count * 3)
  const inkCount = ink.length / 2
  for (let i = 0; i < count; i += 1) {
    if (inkCount === 0) break
    const k = Math.floor(rand() * inkCount) * 2
    out[i * 3] = (ink[k] + rand() * 2 - w / 2) * scale
    out[i * 3 + 1] = -(ink[k + 1] + rand() * 2 - h / 2) * scale
    out[i * 3 + 2] = (rand() - 0.5) * depth
  }
  return { points: out, width: w * scale, height: h * scale }
}

/** Như sampleTextPoints nhưng chờ font Dancing Script tải xong. null cho tới khi sẵn sàng. */
export function useTextPoints(text, options) {
  const [result, setResult] = useState(null)
  const key = JSON.stringify([text, options])
  useEffect(() => {
    let alive = true
    const font = options?.font ?? NAME_FONT
    const spec = `${options?.weight ?? 700} 140px ${font}`
    const ready = document.fonts?.load ? document.fonts.load(spec, String(text || 'Gửi bạn')) : Promise.resolve()
    // Font lỗi/timeout vẫn vẽ bằng font dự phòng.
    Promise.race([ready, new Promise((r) => setTimeout(r, 1500))])
      .catch(() => {})
      .then(() => {
        if (alive) setResult(sampleTextPoints(text, options))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return result
}

/** `count` điểm đều trên viền trái tim, cao ~ size, tâm (0,0). */
export function heartOutlinePoints(count, size = 3, { jitter = 0.04, seed = 7 } = {}) {
  const rand = seededRandom(seed)
  const out = new Float32Array(count * 3)
  const k = size / 30
  for (let i = 0; i < count; i += 1) {
    const t = (i / count) * Math.PI * 2
    const s = Math.sin(t)
    out[i * 3] = 16 * s * s * s * k + (rand() - 0.5) * jitter
    out[i * 3 + 1] =
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k +
      size * 0.08 +
      (rand() - 0.5) * jitter
    out[i * 3 + 2] = (rand() - 0.5) * jitter * 2
  }
  return out
}

/**
 * Biến đám điểm (vd. từ sampleTextPoints) thành chòm sao: gom theo lưới ô `cell`
 * (mỗi ô ≥ minPerCell điểm → 1 sao, lấy điểm gần tâm ô nhất), rồi nối bằng cây khung nhỏ nhất
 * chỉ với cạnh ngắn hơn cell × maxLink. Cạnh trả về theo thứ tự vẽ: từng cụm trái → phải, BFS.
 * → { stars: Float32Array xyz, edges: [[a, b], …] }
 */
export function constellationFromPoints(points, { cell = 0.4, minPerCell = 3, maxLink = 1.75 } = {}) {
  const cells = new Map()
  for (let i = 0; i < points.length; i += 3) {
    const key = `${Math.floor(points[i] / cell)},${Math.floor(points[i + 1] / cell)}`
    const entry = cells.get(key) || { sx: 0, sy: 0, n: 0, idx: [] }
    entry.sx += points[i]
    entry.sy += points[i + 1]
    entry.n += 1
    entry.idx.push(i)
    cells.set(key, entry)
  }
  const stars = []
  cells.forEach((entry) => {
    if (entry.n < minPerCell) return
    const cx = entry.sx / entry.n
    const cy = entry.sy / entry.n
    let best = entry.idx[0]
    let bestD = Infinity
    entry.idx.forEach((i) => {
      const d = (points[i] - cx) ** 2 + (points[i + 1] - cy) ** 2
      if (d < bestD) {
        bestD = d
        best = i
      }
    })
    stars.push([points[best], points[best + 1], points[best + 2]])
  })
  stars.sort((a, b) => a[0] - b[0])

  // Prim trên đồ thị cạnh ngắn → rừng cây khung
  const n = stars.length
  const limit = (cell * maxLink) ** 2
  const dist2 = (a, b) => (stars[a][0] - stars[b][0]) ** 2 + (stars[a][1] - stars[b][1]) ** 2
  const inTree = new Array(n).fill(false)
  const adjacency = Array.from({ length: n }, () => [])
  const components = []
  for (let root = 0; root < n; root += 1) {
    if (inTree[root]) continue
    inTree[root] = true
    const members = [root]
    const best = new Array(n).fill(Infinity)
    const from = new Array(n).fill(-1)
    let last = root
    for (;;) {
      for (let j = 0; j < n; j += 1) {
        if (inTree[j]) continue
        const d = dist2(last, j)
        if (d < best[j] && d <= limit) {
          best[j] = d
          from[j] = last
        }
      }
      let next = -1
      let nextD = Infinity
      for (let j = 0; j < n; j += 1) {
        if (!inTree[j] && best[j] < nextD) {
          nextD = best[j]
          next = j
        }
      }
      if (next === -1) break
      inTree[next] = true
      members.push(next)
      adjacency[next].push(from[next])
      adjacency[from[next]].push(next)
      last = next
    }
    components.push(members)
  }

  const edges = []
  components.forEach((members) => {
    const start = members.reduce((m, i) => (stars[i][0] < stars[m][0] ? i : m), members[0])
    const seen = new Set([start])
    const queue = [start]
    while (queue.length) {
      const a = queue.shift()
      adjacency[a]
        .slice()
        .sort((p, q) => stars[p][0] - stars[q][0])
        .forEach((b) => {
          if (seen.has(b)) return
          seen.add(b)
          edges.push([a, b])
          queue.push(b)
        })
    }
  })

  return { stars: new Float32Array(stars.flat()), edges }
}
