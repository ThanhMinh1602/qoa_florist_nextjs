/**
 * Bitmap chữ → các nét đơn (polyline) để uốn ống neon.
 * Thuần JS (không DOM, không three) — chạy được trong node để tự kiểm.
 * img: Uint8Array w*h (1 = mực). Viền ảnh phải trống (≥ 1 px).
 */

/** Làm mảnh Zhang–Suen tại chỗ: nét dày → khung xương rộng 1 px. */
export function thin(img, w, h) {
  const del = []
  let changed = true
  let guard = 0
  while (changed && guard < 64) {
    changed = false
    guard += 1
    for (let step = 0; step < 2; step += 1) {
      del.length = 0
      for (let y = 1; y < h - 1; y += 1) {
        for (let x = 1; x < w - 1; x += 1) {
          const i = y * w + x
          if (!img[i]) continue
          const p2 = img[i - w]
          const p3 = img[i - w + 1]
          const p4 = img[i + 1]
          const p5 = img[i + w + 1]
          const p6 = img[i + w]
          const p7 = img[i + w - 1]
          const p8 = img[i - 1]
          const p9 = img[i - w - 1]
          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9
          if (b < 2 || b > 6) continue
          const a =
            (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2)
          if (a !== 1) continue
          if (step === 0 ? p2 * p4 * p6 || p4 * p6 * p8 : p2 * p4 * p8 || p2 * p6 * p8) continue
          del.push(i)
        }
      }
      for (let k = 0; k < del.length; k += 1) img[del[k]] = 0
      if (del.length) changed = true
    }
  }
  return img
}

// 4-láng giềng trước để đường đi không cắt góc chéo.
const N8 = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
]

/**
 * Dò khung xương thành các nét: bắt đầu từ đầu mút (1 láng giềng), rồi các vòng kín còn lại.
 * Đầu/cuối nét chạm nét đã dò (ngã ba) thì nối vào để ống liền nhau.
 * Trả [[x0,y0,x1,y1,…], …] (pixel), đã lấy thưa `stride` và làm mượt.
 */
export function tracePaths(img, w, h, { stride = 3, minPixels = 1 } = {}) {
  const seen = new Uint8Array(w * h)
  const neighbours = (i) => {
    const x = i % w
    const y = (i / w) | 0
    const out = []
    for (const [dx, dy] of N8) {
      const j = (y + dy) * w + x + dx
      if (img[j]) out.push(j)
    }
    return out
  }
  const order = []
  for (let i = 0; i < w * h; i += 1) if (img[i] && neighbours(i).length === 1) order.push(i)
  for (let i = 0; i < w * h; i += 1) if (img[i]) order.push(i)

  const raw = []
  order.forEach((start) => {
    if (seen[start]) return
    const path = []
    const joinStart = neighbours(start).find((j) => seen[j])
    if (joinStart !== undefined) path.push(joinStart)
    path.push(start)
    seen[start] = 1
    let cur = start
    for (;;) {
      const next = neighbours(cur).find((j) => !seen[j])
      if (next === undefined) break
      seen[next] = 1
      path.push(next)
      cur = next
    }
    const recent = new Set(path.slice(-4))
    const joinEnd = neighbours(cur).find((j) => seen[j] && !recent.has(j))
    if (joinEnd !== undefined && path.length > 3) path.push(joinEnd)
    if (path.length >= minPixels) raw.push(path)
  })

  return raw.map((path) => {
    let pts = []
    path.forEach((i, k) => {
      if (k % stride === 0 || k === path.length - 1) pts.push(i % w, (i / w) | 0)
    })
    if (pts.length === 2) pts = [pts[0] - 1.5, pts[1], pts[0] + 1.5, pts[1]] // chấm (dấu) → đoạn ngắn
    // Mượt 2 lượt [¼ ½ ¼], giữ hai đầu
    for (let pass = 0; pass < 2; pass += 1) {
      const src = pts.slice()
      for (let k = 2; k < pts.length - 2; k += 2) {
        pts[k] = src[k - 2] * 0.25 + src[k] * 0.5 + src[k + 2] * 0.25
        pts[k + 1] = src[k - 1] * 0.25 + src[k + 1] * 0.5 + src[k + 3] * 0.25
      }
    }
    return pts
  })
}
