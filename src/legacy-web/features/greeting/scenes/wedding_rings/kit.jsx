/**
 * Helper dùng chung cho 4 scene wedding_rings / paper_cranes / balloons / rainbow_after_rain.
 * Bổ sung cho stage/three-utils.js và scenes/fireworks/kit.jsx (không sửa hai file đó).
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { lerp, makeGlowTexture, seededRandom, useDisposable } from '../../stage/three-utils'
import { makeTextTexture, useFontReady } from '../fireworks/kit'

/** Tiêu đề lớn: headline của dịp (nếu có) hoặc mặc định của scene. */
export function headlineOf(data, fallback) {
  const h = typeof data?.occasion?.headline === 'string' ? data.occasion.headline.trim() : ''
  return h || fallback
}

/**
 * Ánh sáng môi trường cho kim loại/bóng bóng mà không cần file HDR:
 * RoomEnvironment → PMREM → scene.environment. Gỡ + dispose khi unmount.
 */
export function useRoomEnvironment() {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const room = new RoomEnvironment()
    const env = pmrem.fromScene(room, 0.04).texture
    room.dispose()
    pmrem.dispose()
    const prev = scene.environment
    scene.environment = env
    return () => {
      scene.environment = prev
      env.dispose()
    }
  }, [gl, scene])
}

/**
 * Chữ vẽ canvas → material cho một plane 1×1. Chờ font viết tay rồi mới có map.
 * lines: như makeTextTexture. Trả { material, aspect } (aspect = 0 khi chưa sẵn sàng).
 */
export function useTextSprite(lines, { glow = 'rgba(255,200,150,0.7)', blur = 18, maxWidth = 1400 } = {}) {
  const key = JSON.stringify(lines)
  const ready = useFontReady(lines.map((l) => l.text).join(' '))
  const tex = useDisposable(
    () => (ready ? makeTextTexture(lines, { glow, blur, maxWidth }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, key, glow, blur, maxWidth],
  )
  const material = useDisposable(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
    [],
  )
  useEffect(() => {
    material.map = tex?.texture ?? null
    material.needsUpdate = true
  }, [material, tex])
  return { material, aspect: tex?.aspect ?? 0 }
}

/** Đặt kích thước/độ mờ cho plane chữ: rộng tối đa `width`, cao tối đa `maxHeight` (world). */
export function placeText(mesh, sprite, { width, maxHeight = Infinity, opacity }) {
  if (!mesh) return
  const ok = sprite.aspect > 0 && opacity > 0.001
  mesh.visible = ok
  if (!ok) return
  sprite.material.opacity = opacity
  const w = Math.min(width, maxHeight * sprite.aspect)
  mesh.scale.set(w, w / sprite.aspect, 1)
}

/** Texture mây mềm (glow tròn, viền rộng). Dispose qua useDisposable. */
export function useCloudTexture() {
  return useDisposable(() => makeGlowTexture(128, { hardness: 0.45 }), [])
}

/**
 * Dải mây: mỗi đám mây là 5–7 "cụm" glow, tất cả một InstancedMesh (1 draw call).
 * area = [xMin, xMax, yMin, yMax, z]. partRef.current (0..1) đẩy mây trái/phải tách ra hai bên.
 * material do caller tạo (MeshBasicMaterial map=cloud, transparent) để đổi màu/độ mờ theo cảnh.
 */
export function Clouds({ clouds = 5, area, material, drift = 0.08, partRef, seed = 3, shade = 0.08 }) {
  const ref = useRef(null)
  const [x0, x1, y0, y1, z] = area
  const puffs = useMemo(() => {
    const rand = seededRandom(seed)
    const out = []
    for (let c = 0; c < clouds; c += 1) {
      const cx = lerp(x0, x1, (c + rand() * 0.8) / clouds)
      const cy = lerp(y0, y1, rand())
      const cz = z - rand() * 2
      const w = 1.4 + rand() * 1.6
      const n = 5 + Math.floor(rand() * 3)
      for (let i = 0; i < n; i += 1) {
        const u = (i / (n - 1) - 0.5) * 2
        out.push({
          cx,
          dx: u * w * 0.5 + (rand() - 0.5) * 0.3,
          y: cy + (1 - Math.abs(u)) * w * 0.18 + rand() * 0.15,
          z: cz + rand() * 0.1,
          s: w * (0.55 + (1 - Math.abs(u)) * 0.45) * (0.8 + rand() * 0.4),
          k: 1 - shade + rand() * shade,
        })
      }
    }
    return out
  }, [clouds, x0, x1, y0, y1, z, seed, shade])
  const clock = useRef(0)
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), c: new THREE.Color() }), [])

  useEffect(() => {
    const m = ref.current
    if (!m) return
    puffs.forEach((p, i) => m.setColorAt(i, tmp.c.setScalar(p.k)))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  }, [puffs, tmp])

  useFrame((_, delta) => {
    const m = ref.current
    if (!m) return
    clock.current += Math.min(delta, 1 / 20)
    const part = partRef?.current ?? 0
    const span = x1 - x0 + 6
    puffs.forEach((p, i) => {
      // Trôi ngang, quấn vòng; khi tách: mây bên trái đi trái, bên phải đi phải.
      let cx = ((p.cx - x0 + 3 + clock.current * drift) % span) + x0 - 3
      cx += Math.sign(cx || 1) * part * 5
      tmp.o.position.set(cx + p.dx, p.y + part * 0.6, p.z)
      tmp.o.scale.set(p.s, p.s * 0.62, 1)
      tmp.o.updateMatrix()
      m.setMatrixAt(i, tmp.o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={ref} args={[undefined, material, puffs.length]} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </instancedMesh>
  )
}
