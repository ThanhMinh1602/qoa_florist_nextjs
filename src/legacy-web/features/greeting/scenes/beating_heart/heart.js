/**
 * Trái tim 3D procedural từ mặt ẩn cổ điển (Taubin):
 *   (x² + 9/4·y² + z² − 1)³ − x²·z³ − 9/80·y²·z³ = 0   (z hướng lên)
 * Dùng chung cho beating_heart (mesh) và particle_morph (điểm trong khối).
 * Không giữ object three ở module scope — caller tự dispose (useDisposable).
 */
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../stage/three-utils.js'

/** < 0: trong tim. Toạ độ three (y lên, z ra màn hình) → hoán đổi sang hệ của công thức. */
export function heartField(x, y, z) {
  const X = x
  const Y = z * 1.15 // độ dày trước-sau (tim hơi dẹt)
  const Z = y
  const a = X * X + 2.25 * Y * Y + Z * Z - 1
  return a * a * a - X * X * Z * Z * Z - 0.1125 * Y * Y * Z * Z * Z
}

const CENTER_Y = 0.1 // tâm hình hộp bao (công thức lệch lên ~0.1)

/**
 * Mesh tim: chiếu từng đỉnh của một hình cầu ra mặt ẩn (tìm nghiệm theo tia từ tâm, chia đôi).
 * Trả BufferGeometry đã gộp đỉnh trùng (normal mượt), cao ~ size, tâm (0,0,0).
 */
export function makeHeartGeometry(size = 2, { widthSegments = 96, heightSegments = 72 } = {}) {
  const sphere = new THREE.SphereGeometry(1, widthSegments, heightSegments)
  sphere.deleteAttribute('uv')
  sphere.deleteAttribute('normal')
  const pos = sphere.attributes.position
  const k = size / 2.2
  const dir = new THREE.Vector3()
  for (let i = 0; i < pos.count; i += 1) {
    dir.fromBufferAttribute(pos, i).normalize()
    // Đi dọc tia tới lần đầu ra khỏi khối, rồi chia đôi cho chính xác.
    let lo = 0
    let hi = 0
    for (let r = 0.02; r <= 2; r += 0.02) {
      if (heartField(dir.x * r, dir.y * r + CENTER_Y, dir.z * r) > 0) {
        hi = r
        break
      }
      lo = r
    }
    if (hi === 0) hi = 2
    for (let it = 0; it < 18; it += 1) {
      const mid = (lo + hi) / 2
      if (heartField(dir.x * mid, dir.y * mid + CENTER_Y, dir.z * mid) > 0) hi = mid
      else lo = mid
    }
    const r = (lo + hi) / 2
    pos.setXYZ(i, dir.x * r * k, dir.y * r * k, dir.z * r * k)
  }
  const merged = mergeVertices(sphere, 1e-5)
  sphere.dispose()
  merged.computeVertexNormals()
  merged.computeBoundingSphere()
  return merged
}

/**
 * `count` điểm trong khối tim (70% dồn sát vỏ cho rõ hình), cao ~ size, tâm (0,0,0) → Float32Array xyz.
 */
export function heartVolumePoints(count, size = 2, { seed = 11, shell = 0.7 } = {}) {
  const rand = seededRandom(seed)
  const out = new Float32Array(count * 3)
  const k = size / 2.2
  let i = 0
  let guard = 0
  while (i < count && guard < count * 60) {
    guard += 1
    const x = (rand() * 2 - 1) * 1.2
    const y = rand() * 2.3 - 1.05
    const z = (rand() * 2 - 1) * 0.62
    const f = heartField(x, y, z)
    if (f > 0) continue
    // Điểm vỏ: chỉ nhận khi gần mặt (f gần 0)
    if (i < count * shell && f < -0.06) continue
    out[i * 3] = x * k
    out[i * 3 + 1] = (y - CENTER_Y) * k
    out[i * 3 + 2] = z * k
    i += 1
  }
  return out
}
