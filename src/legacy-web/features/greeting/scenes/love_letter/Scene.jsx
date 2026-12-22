/**
 * "Thư tình": phong bì giấy (lót hoa văn tim) niêm sáp đỏ nằm trên khăn bàn linen dưới ánh đèn ấm.
 * Mở thiệp: dấu sáp phồng lên rồi nứt đôi (pop), nắp lật, lá thư gấp ba trượt ra, nhấc lên phía
 * camera và mở từng nếp (plane bẻ gập trong vertex shader); chữ viết tay hiện dần theo thứ tự nét
 * (mỗi pixel mực mang "chữ thứ mấy + tiến độ trong chữ" ở kênh R/G) → tim nhỏ bay lên → onReveal.
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import {
  budget,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  makeGlowTexture,
  makePetalGeometry,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { useSfx } from '../../stage/sfx'
import { HAND_FONT, SceneBloom, safeColor, useFontReady, useRevealOnce } from '../fireworks/kit'

const BG = '#3a201d'
const ENV_W = 2.4
const ENV_H = 1.6
const ENV_Y = -0.95
const LETTER_W = 2.2
const LETTER_H = 2.97 // tỉ lệ ~1 : 1.35, gấp ba còn 0.99 — vừa túi phong bì
const FLAP_L = 0.95
const LOOK_Y = 0.35
const SEAL_Y = ENV_Y + ENV_H / 2 - FLAP_L + 0.1 // trên mũi nắp phong bì

// Mốc (giây sau khi mở). reducedMotion: nhanh gấp TIME_REDUCED.
const T = {
  swell: 0.15,
  crack: 0.5,
  flap: [0.75, 0.8],
  slide: [1.55, 1.0],
  lift: [2.5, 1.3],
  unfoldTop: [3.2, 0.9],
  unfoldBottom: [3.75, 0.9],
  write: 4.75,
}
const TIME_REDUCED = 3

/* ------------------------------------------------------------------ */
/* Texture canvas                                                      */
/* ------------------------------------------------------------------ */

function canvasTex(canvas, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Khăn bàn linen hồng đất: sợi ngang dọc + quầng đèn ấm ở giữa. */
function tableTexture() {
  const S = 1024
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#c99d92'
  ctx.fillRect(0, 0, S, S)
  const rnd = seededRandom(14)
  for (let i = 0; i < 2600; i += 1) {
    const horizontal = rnd() < 0.5
    ctx.strokeStyle = rnd() < 0.5 ? `rgba(255,240,232,${0.04 + rnd() * 0.06})` : `rgba(90,40,35,${0.04 + rnd() * 0.05})`
    ctx.lineWidth = 0.6 + rnd() * 1.2
    ctx.beginPath()
    const x = rnd() * S
    const y = rnd() * S
    const len = 20 + rnd() * 90
    ctx.moveTo(x, y)
    ctx.lineTo(horizontal ? x + len : x + rnd() * 2, horizontal ? y + rnd() * 2 : y + len)
    ctx.stroke()
  }
  const g = ctx.createRadialGradient(S * 0.5, S * 0.46, S * 0.05, S * 0.5, S * 0.5, S * 0.72)
  g.addColorStop(0, 'rgba(255,226,200,0.35)')
  g.addColorStop(0.5, 'rgba(255,226,200,0)')
  g.addColorStop(1, 'rgba(30,8,8,0.75)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  return canvasTex(c)
}

/** Giấy lót phong bì: nền accent + tim nhỏ xếp lưới chéo. */
function linerTexture(accent) {
  const S = 512
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const ctx = c.getContext('2d')
  const base = new THREE.Color(accent)
  ctx.fillStyle = `#${base.clone().multiplyScalar(0.75).getHexString()}`
  ctx.fillRect(0, 0, S, S)
  ctx.fillStyle = `#${base.clone().lerp(new THREE.Color('#ffd5dc'), 0.55).getHexString()}`
  const heart = (x, y, r) => {
    ctx.beginPath()
    ctx.moveTo(x, y + r * 0.9)
    ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.45)
    ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9)
    ctx.fill()
  }
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) heart((x + (y % 2) * 0.5) * 64 + 16, y * 64 + 32, 11)
  }
  const tex = canvasTex(c)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2.5, 2.5)
  return tex
}

/** Giấy viết thư: kem ngà, sợi giấy, vết gấp ba mờ, tim nhỏ góc phải. */
function paperTexture(accent) {
  const W = 1024
  const H = Math.round(W * (LETTER_H / LETTER_W))
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#fffaf1')
  g.addColorStop(1, '#f6e8d6')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const rnd = seededRandom(8)
  for (let i = 0; i < 900; i += 1) {
    ctx.strokeStyle = `rgba(150,110,80,${0.02 + rnd() * 0.04})`
    ctx.lineWidth = 0.5 + rnd()
    ctx.beginPath()
    const x = rnd() * W
    const y = rnd() * H
    const a = rnd() * Math.PI
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.cos(a) * (6 + rnd() * 18), y + Math.sin(a) * (6 + rnd() * 18))
    ctx.stroke()
  }
  // nếp gấp
  for (const fy of [H / 3, (2 * H) / 3]) {
    const fold = ctx.createLinearGradient(0, fy - 10, 0, fy + 10)
    fold.addColorStop(0, 'rgba(120,80,50,0)')
    fold.addColorStop(0.5, 'rgba(120,80,50,0.09)')
    fold.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = fold
    ctx.fillRect(0, fy - 10, W, 20)
  }
  // viền tối nhẹ
  const v = ctx.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.9)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(120,70,40,0.16)')
  ctx.fillStyle = v
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = accent
  ctx.globalAlpha = 0.75
  const x = W - 120
  const y = 120
  const r = 22
  ctx.beginPath()
  ctx.moveTo(x, y + r * 0.9)
  ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.2, x, y - r * 0.45)
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9)
  ctx.fill()
  ctx.globalAlpha = 1
  return canvasTex(c)
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  words.forEach((w) => {
    const test = line ? `${line} ${w}` : w
    if (!line || ctx.measureText(test).width <= maxWidth) line = test
    else {
      lines.push(line)
      line = w
    }
  })
  if (line) lines.push(line)
  return lines
}

/**
 * Chữ viết tay trên lá thư + bản đồ thứ tự viết.
 * ink: alpha = mực. order: R = chỉ số ký tự (0..254), G = tiến độ trái→phải trong ký tự.
 * Trả { ink, order, units } — units = số ký tự (không tính khoảng trắng).
 */
function buildHandwriting({ name, message, sender }) {
  const W = 1024
  const H = Math.round(W * (LETTER_H / LETTER_W))
  const pad = 120
  const font = (s, w = 700) => `${w} ${s}px ${HAND_FONT}`
  const ink = document.createElement('canvas')
  ink.width = W
  ink.height = H
  const ctx = ink.getContext('2d')
  const ord = document.createElement('canvas')
  ord.width = W
  ord.height = H
  const octx = ord.getContext('2d')
  octx.fillStyle = '#000'
  octx.fillRect(0, 0, W, H)

  // Dòng: [chữ, cỡ, căn, y]
  const rows = []
  ctx.font = font(96)
  const greet = `Gửi ${name},`
  let size = 96
  while (size > 56 && ctx.measureText(greet).width > W - pad * 2) {
    size -= 6
    ctx.font = font(size)
  }
  rows.push({ text: greet, size, align: 'left', y: pad + 110 })
  ctx.font = font(62, 600)
  let y = pad + 250
  const body = wrap(ctx, message, W - pad * 2 - 20).slice(0, 6)
  body.forEach((line, i) => {
    rows.push({ text: line, size: 62, weight: 600, align: 'left', y, indent: i === 0 ? 40 : 0 })
    y += 92
  })
  if (sender) rows.push({ text: `Thương, ${sender}`, size: 72, align: 'right', y: Math.max(y + 70, H * 0.74) })

  let k = 0
  const MAX = 254
  rows.forEach((row) => {
    ctx.font = font(row.size, row.weight)
    ctx.textBaseline = 'alphabetic'
    const chars = Array.from(row.text)
    const width = ctx.measureText(row.text).width
    const x0 = row.align === 'right' ? W - pad - width : pad + (row.indent || 0)
    ctx.fillStyle = '#fff'
    ctx.fillText(row.text, x0, row.y)
    const top = row.y - row.size * 1.05
    const bottom = row.y + row.size * 0.45
    let prefix = ''
    chars.forEach((ch, i) => {
      const a = x0 + ctx.measureText(prefix).width
      prefix += ch
      const b = x0 + ctx.measureText(prefix).width
      if (!ch.trim()) return
      const idx = Math.min(k, MAX)
      k += 1
      // Ký tự đầu dòng ôm cả phần nét lấn sang trái; ký tự cuối ôm phần đuôi bên phải.
      const left = i === 0 ? a - row.size * 0.3 : a
      const right = i === chars.length - 1 ? b + row.size * 0.4 : b
      const grad = octx.createLinearGradient(left, 0, right, 0)
      grad.addColorStop(0, `rgb(${idx},0,0)`)
      grad.addColorStop(1, `rgb(${idx},255,0)`)
      octx.fillStyle = grad
      octx.fillRect(left, top, right - left, bottom - top)
    })
  })
  const inkTex = canvasTex(ink, false)
  const orderTex = canvasTex(ord, false)
  orderTex.magFilter = THREE.NearestFilter
  orderTex.minFilter = THREE.NearestFilter
  orderTex.generateMipmaps = false
  orderTex.anisotropy = 1
  return {
    ink: inkTex,
    order: orderTex,
    units: Math.max(1, Math.min(k, MAX + 1)),
    dispose() {
      inkTex.dispose()
      orderTex.dispose()
    },
  }
}

/* ------------------------------------------------------------------ */
/* Lá thư: plane gập ba, mở trong vertex shader                         */
/* ------------------------------------------------------------------ */

const LETTER_VERT = /* glsl */ `
uniform float uA1; // nếp trên: PI = gập kín, 0 = phẳng
uniform float uA2; // nếp dưới
uniform float uH;
varying vec2 vUv;
varying vec3 vView;
void main() {
  vUv = uv;
  vec3 p = position;
  float h3 = uH / 6.0;
  if (p.y > h3) {
    float d = p.y - h3;
    float curl = sin(clamp(d / (2.0 * h3), 0.0, 1.0) * 3.14159) * 0.05 * sin(uA1);
    p = vec3(p.x, h3 + d * cos(uA1), d * sin(uA1) + 0.008 * (uA1 / 3.14159) + curl);
  } else if (p.y < -h3) {
    float d = -h3 - p.y;
    float curl = sin(clamp(d / (2.0 * h3), 0.0, 1.0) * 3.14159) * 0.05 * sin(uA2);
    p = vec3(p.x, -h3 - d * cos(uA2), d * sin(uA2) + 0.004 * (uA2 / 3.14159) + curl);
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`

const LETTER_FRAG = /* glsl */ `
uniform sampler2D uPaper;
uniform sampler2D uInk;
uniform sampler2D uOrder;
uniform float uP;
uniform float uUnits;
uniform vec3 uInkColor;
varying vec2 vUv;
varying vec3 vView;
void main() {
  vec3 N = normalize(cross(dFdx(vView), dFdy(vView)));
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(vec3(-0.35, 0.55, 1.0));
  float diff = 0.72 + 0.32 * abs(dot(N, L));
  vec3 paper = texture2D(uPaper, vUv).rgb;
  vec3 col;
  if (gl_FrontFacing) {
    float ink = texture2D(uInk, vUv).a;
    vec4 o = texture2D(uOrder, vUv);
    float at = o.r * 255.0 + o.g; // chỉ số ký tự + tiến độ trong ký tự
    float vis = clamp((uP * uUnits - at) * 5.0, 0.0, 1.0);
    // Mực ướt sáng hơn ở đầu bút rồi khô dần
    float wet = clamp(1.0 - (uP * uUnits - at) * 0.8, 0.0, 1.0) * vis;
    vec3 inkCol = mix(uInkColor, uInkColor * 2.2, wet * 0.6);
    col = mix(paper, inkCol, ink * vis);
  } else {
    col = paper * 0.93;
  }
  gl_FragColor = vec4(col * diff, 1.0);
  #include <colorspace_fragment>
}`

function Letter({ data, accent, clock, reducedMotion, onWritten }) {
  const ref = useRef()
  const name = data.recipientName || 'em'
  const firstLine = (data.message || '').split(/\n+/)[0].trim()
  const message = firstLine.length > 150 ? `${firstLine.slice(0, 147).trim()}…` : firstLine || 'Anh nhớ em nhiều lắm.'
  const sender = data.senderName
  const ready = useFontReady(`${name} ${message} ${sender}`)
  const paper = useDisposable(() => paperTexture(accent), [accent])
  const writing = useDisposable(
    () => (ready ? buildHandwriting({ name, message, sender }) : null),
    [ready, name, message, sender],
  )
  const geometry = useDisposable(() => new THREE.PlaneGeometry(LETTER_W, LETTER_H, 1, 90), [])
  const material = useDisposable(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: LETTER_VERT,
        fragmentShader: LETTER_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uA1: { value: Math.PI },
          uA2: { value: Math.PI },
          uH: { value: LETTER_H },
          uPaper: { value: paper },
          uInk: { value: null },
          uOrder: { value: null },
          uP: { value: 0 },
          uUnits: { value: 1 },
          uInkColor: { value: new THREE.Color(accent).lerp(new THREE.Color('#3b0a16'), 0.55) },
        },
      }),
    [paper, accent],
  )
  useEffect(() => {
    material.uniforms.uInk.value = writing?.ink ?? null
    material.uniforms.uOrder.value = writing?.order ?? null
    material.uniforms.uUnits.value = writing?.units ?? 1
  }, [material, writing])

  const writeDur = writing ? Math.min(6.5, Math.max(2.6, writing.units * 0.06)) : 4
  const sent = useRef(false)

  useFrame(() => {
    const g = ref.current
    if (!g) return
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    const slide = easeInOutCubic(progress(s, ...T.slide))
    const lift = easeInOutCubic(progress(s, ...T.lift))
    // Trong túi (z thấp hơn mặt trước phong bì) → trượt lên → nhấc về phía camera
    g.position.set(0, lerp(ENV_Y, ENV_Y + 1.35, slide), 0.015)
    g.position.y = lerp(g.position.y, 1.15, lift)
    g.position.z = lerp(0.015, 0.6, lift)
    g.rotation.z = lerp(0, -0.03, lift) + (reducedMotion ? 0 : Math.sin(clock.idle * 0.5) * 0.008 * lift)
    g.rotation.x = Math.sin(lift * Math.PI) * -0.25
    // ẩn khi còn nằm trong phong bì (mặt trước phong bì che), tránh z-fight
    g.visible = s > T.slide[0] - 0.05
    const u = material.uniforms
    u.uA1.value = Math.PI * (1 - easeOutCubic(progress(s, ...T.unfoldTop)))
    u.uA2.value = Math.PI * (1 - easeOutCubic(progress(s, ...T.unfoldBottom)))
    const wp = writing ? progress(s, T.write, writeDur) : 0
    u.uP.value = wp
    if (wp >= 1 && !sent.current) {
      sent.current = true
      onWritten()
    }
  })

  return <mesh ref={ref} args={[geometry, material]} position={[0, ENV_Y, 0.015]} />
}

/* ------------------------------------------------------------------ */
/* Phong bì + dấu sáp                                                  */
/* ------------------------------------------------------------------ */

function heartHalfShape(side, r) {
  const s = new THREE.Shape()
  s.moveTo(0, -r)
  s.bezierCurveTo(side * r * 0.2, -r * 0.6, side * r, -r * 0.2, side * r, r * 0.3)
  s.bezierCurveTo(side * r, r * 0.85, side * r * 0.35, r * 0.95, 0, r * 0.5)
  s.lineTo(0, -r)
  return s
}

/** Nửa dấu sáp: nửa đĩa viền gợn + nửa trái tim nổi. side = -1 trái, 1 phải. */
function makeSealHalf(side) {
  const R = 0.22
  const disc = new THREE.CylinderGeometry(R, R * 1.04, 0.05, 28, 1, false, side > 0 ? 0 : Math.PI, Math.PI)
  const p = disc.attributes.position
  const rand = seededRandom(side > 0 ? 3 : 4)
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const r = Math.hypot(x, z)
    if (r > R * 0.5) {
      const wob = 1 + Math.sin(Math.atan2(z, x) * 7) * 0.04 + (rand() - 0.5) * 0.03
      p.setX(i, x * wob)
      p.setZ(i, z * wob)
    }
  }
  disc.rotateX(Math.PI / 2) // trục trụ → z (mặt hướng camera); theta 0..π = nửa x ≥ 0
  const heart = new THREE.ExtrudeGeometry(heartHalfShape(side, 0.1), {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 10,
  })
  heart.translate(0, -0.01, 0.025)
  disc.computeVertexNormals()
  return [disc, heart]
}

function Envelope({ accent, clock, reducedMotion }) {
  const sfx = useSfx()
  const done = useRef({})
  const flapPivot = useRef()
  const sealL = useRef()
  const sealR = useRef()
  const liner = useDisposable(() => linerTexture(accent), [accent])
  const parts = useDisposable(() => {
    const pocket = new THREE.Shape()
    pocket.moveTo(-ENV_W / 2, -ENV_H / 2)
    pocket.lineTo(ENV_W / 2, -ENV_H / 2)
    pocket.lineTo(ENV_W / 2, ENV_H / 2)
    pocket.lineTo(0, -0.02)
    pocket.lineTo(-ENV_W / 2, ENV_H / 2)
    pocket.lineTo(-ENV_W / 2, -ENV_H / 2)
    const flap = new THREE.Shape()
    flap.moveTo(-ENV_W / 2, 0)
    flap.lineTo(ENV_W / 2, 0)
    flap.quadraticCurveTo(0.12, -FLAP_L + 0.05, 0, -FLAP_L)
    flap.quadraticCurveTo(-0.12, -FLAP_L + 0.05, -ENV_W / 2, 0)
    const [discL, heartL] = makeSealHalf(-1)
    const [discR, heartR] = makeSealHalf(1)
    return [new THREE.ShapeGeometry(pocket), new THREE.ShapeGeometry(flap, 16), discL, heartL, discR, heartR]
  }, [])
  const [pocketGeo, flapGeo, discL, heartL, discR, heartR] = parts
  const mats = useDisposable(() => {
    const paperCol = new THREE.Color('#f3e2d3').lerp(new THREE.Color(accent), 0.06)
    return [
      new THREE.MeshStandardMaterial({ color: paperCol, roughness: 0.85 }), // ngoài
      new THREE.MeshStandardMaterial({ map: liner, roughness: 0.8, side: THREE.BackSide }), // lót trong nắp
      new THREE.MeshStandardMaterial({ map: liner, roughness: 0.8 }), // lót đáy
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(accent).multiplyScalar(0.55),
        roughness: 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.2,
        side: THREE.DoubleSide,
      }),
    ]
  }, [accent, liner])
  const [outer, linerBack, linerFlat, wax] = mats

  useFrame(() => {
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    const open = easeInOutCubic(progress(s, ...T.flap))
    const pivot = flapPivot.current
    if (pivot) {
      pivot.rotation.x = -Math.PI * open
      pivot.position.z = lerp(0.04, 0.006, open)
    }
    // Dấu sáp: chờ thì "thở" nhẹ, phồng lên rồi nứt đôi, hai nửa văng sang hai bên rơi xuống khăn
    const swell = progress(s, T.swell, T.crack - T.swell)
    const fly = easeOutCubic(progress(s, T.crack, 0.7))
    const breathe = clock.t > 0 ? 0 : Math.sin(clock.idle * 1.6) * 0.02
    const scale = 1 + breathe + Math.sin(swell * Math.PI * 0.5) * 0.14 * (1 - fly)
    for (const [m, side] of [
      [sealL.current, -1],
      [sealR.current, 1],
    ]) {
      if (!m) continue
      m.scale.setScalar(scale)
      m.position.set(side * (0.012 * swell + 0.55 * fly), SEAL_Y - 0.25 * fly + Math.sin(fly * Math.PI) * 0.1, 0.07 + Math.sin(fly * Math.PI) * 0.5)
      m.rotation.z = side * -0.9 * fly
      m.rotation.y = side * Math.sin(fly * Math.PI) * 0.6
    }
    if (s >= T.crack && !done.current.cracked) {
      done.current.cracked = true
      sfx.play('pop', { volume: 0.85 })
      sfx.play('lid_pop', { volume: 0.35, delay: 0.05 })
    }
    if (s >= T.flap[0] && !done.current.flapped) {
      done.current.flapped = true
      sfx.play('paper_flap', { volume: 0.7 })
    }
  })

  return (
    <group>
      {/* đáy phong bì (lót hoa văn) — thấy được khi nắp mở */}
      <mesh position={[0, ENV_Y, 0]} material={linerFlat}>
        <planeGeometry args={[ENV_W, ENV_H]} />
      </mesh>
      <mesh args={[pocketGeo, outer]} position={[0, ENV_Y, 0.03]} />
      <group ref={flapPivot} position={[0, ENV_Y + ENV_H / 2, 0.04]}>
        <mesh args={[flapGeo, outer]} />
        <mesh args={[flapGeo, linerBack]} />
      </group>
      <group ref={sealL} position={[0, SEAL_Y, 0.07]}>
        <mesh args={[discL, wax]} />
        <mesh args={[heartL, wax]} />
      </group>
      <group ref={sealR} position={[0, SEAL_Y, 0.07]}>
        <mesh args={[discR, wax]} />
        <mesh args={[heartR, wax]} />
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Khăn bàn, cánh hồng rải, bóng mềm, tim bay                           */
/* ------------------------------------------------------------------ */

function Table({ accent, petals }) {
  const map = useDisposable(() => tableTexture(), [])
  const petalGeo = useDisposable(
    () =>
      makePetalGeometry({
        width: 0.34,
        length: 0.4,
        cup: 0.35,
        curl: 0.2,
        segmentsX: 6,
        segmentsY: 7,
        colors: [new THREE.Color(accent).multiplyScalar(0.5), accent, new THREE.Color(accent).lerp(new THREE.Color('#ffd6de'), 0.35)],
      }),
    [accent],
  )
  const petalMat = useDisposable(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), [])
  const ref = useRef()
  useEffect(() => {
    const m = ref.current
    if (!m) return
    const rand = seededRandom(23)
    const o = new THREE.Object3D()
    for (let i = 0; i < petals; i += 1) {
      // rải quanh mép, tránh giữa (nơi phong bì / lá thư)
      const a = rand() * Math.PI * 2
      const r = 1.9 + rand() * 1.6
      o.position.set(Math.cos(a) * r * 0.75, ENV_Y + 0.6 + Math.sin(a) * r * 1.15, 0.02 + rand() * 0.02)
      o.rotation.set(0, 0, rand() * Math.PI * 2)
      o.scale.setScalar(0.7 + rand() * 0.6)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  }, [petals])
  return (
    <>
      <mesh position={[0, 0.3, -0.01]}>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial map={map} roughness={0.95} />
      </mesh>
      <instancedMesh ref={ref} args={[petalGeo, petalMat, petals]} />
    </>
  )
}

/** Bóng mềm dưới phong bì và dưới lá thư (lá thư nhấc lên → bóng to, nhạt, lệch). */
function Shadows({ clock, reducedMotion }) {
  const tex = useDisposable(() => makeGlowTexture(64, { hardness: 0.35 }), [])
  const letter = useRef()
  useFrame(() => {
    const m = letter.current
    if (!m) return
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    const lift = easeInOutCubic(progress(s, ...T.lift))
    const unfold = progress(s, T.unfoldTop[0], 1.4)
    m.position.set(0.25 * lift, lerp(ENV_Y + 1.1, 0.85, lift), 0.012)
    m.scale.set(LETTER_W * (1.4 + 0.3 * lift), (LETTER_H / 3) * 1.5 * (1 + 2 * unfold), 1)
    m.material.opacity = (s > T.slide[0] ? 0.35 : 0) * (1 - 0.45 * lift)
  })
  return (
    <>
      <mesh position={[0.06, ENV_Y - 0.08, 0.005]} scale={[ENV_W * 1.35, ENV_H * 1.45, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={tex} color="#2a0a08" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh ref={letter} position={[0, ENV_Y, 0.012]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={tex} color="#2a0a08" transparent opacity={0} depthWrite={false} />
      </mesh>
    </>
  )
}

function FloatingHearts({ count, accent, clock, startRef }) {
  const ref = useRef()
  const geometry = useDisposable(() => {
    const s = new THREE.Shape()
    const r = 0.07
    s.moveTo(0, -r)
    s.bezierCurveTo(-r * 1.4, r * 0.1, -r * 0.7, r * 1.2, 0, r * 0.45)
    s.bezierCurveTo(r * 0.7, r * 1.2, r * 1.4, r * 0.1, 0, -r)
    return new THREE.ShapeGeometry(s, 8)
  }, [])
  const material = useDisposable(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(accent).lerp(new THREE.Color('#ff9fb8'), 0.4).multiplyScalar(2.2),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [accent],
  )
  const seeds = useMemo(() => {
    const rand = seededRandom(5)
    // bay lên dọc hai mép lá thư, không che chữ
    return Array.from({ length: count }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (0.85 + rand() * 0.5), delay: rand() * 4, speed: 0.35 + rand() * 0.35, phase: rand() * 6.28, s: 0.6 + rand() * 0.9 }))
  }, [count])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const t0 = startRef.current
    m.visible = t0 !== null
    if (t0 === null) return
    const t = clock.idle - t0
    seeds.forEach((p, i) => {
      const life = ((t - p.delay) * p.speed) % 3.2
      const alive = t > p.delay
      o.position.set(p.x + Math.sin(t * 1.2 + p.phase) * 0.12, 0.1 + life * 1.2, 0.95 + life * 0.2)
      o.rotation.set(0, 0, Math.sin(t * 2 + p.phase) * 0.3)
      o.scale.setScalar(alive ? p.s * Math.sin(Math.min(1, life / 3.2) * Math.PI) : 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} visible={false} />
}

function CameraRig({ clock, reducedMotion }) {
  const { camera, size } = useThree()
  const portrait = size.width / size.height < 0.8
  useEffect(() => {
    camera.fov = portrait ? 46 : 38
    camera.updateProjectionMatrix()
  }, [camera, portrait])
  useFrame(() => {
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    const k = reducedMotion ? 1 : easeInOutCubic(progress(s, 1.2, 3.4))
    const breathe = reducedMotion ? 0 : Math.sin(clock.idle * 0.3) * 0.06
    camera.position.set(breathe, lerp(-1.6, -0.7, k), lerp(8.6, 7.8, k) + (portrait ? 0.4 : 0))
    camera.lookAt(0, lerp(-0.4, LOOK_Y, k), 0)
  })
  return null
}

function LetterWorld({ data, started, preview, reducedMotion, onReveal }) {
  const clock = useTimeline(started)
  const accent = safeColor(data.accent, '#c0264b')
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const sfxRef = useRef({}) // cờ "đã phát" cho từng mốc
  const heartsStart = useRef(null) // clock.idle lúc viết xong

  function handleWritten() {
    heartsStart.current = clock.idle
    sfx.play('magic', { volume: 0.7 })
  }

  // sfx: trải lá thư khi mở nếp; lấp lánh khi bắt đầu viết
  useFrame(() => {
    if (clock.t <= 0) return
    if (heartsStart.current !== null && clock.idle - heartsStart.current >= (reducedMotion ? 0.2 : 0.9)) reveal()
    const s = clock.t * (reducedMotion ? TIME_REDUCED : 1)
    const r = sfxRef.current
    if (s >= T.slide[0] && !r.slid) {
      r.slid = true
      sfx.play('whoosh', { volume: 0.25, rate: 1.6 })
    }
    if (s >= T.unfoldTop[0] && !r.unrolled) {
      r.unrolled = true
      sfx.play('unroll', { volume: 0.65 })
    }
    if (s >= T.write && !r.wrote) {
      r.wrote = true
      sfx.play('sparkle', { volume: 0.4 })
    }
  })

  return (
    <>
      <ambientLight intensity={0.35} color="#ffe2d4" />
      <directionalLight position={[-2.5, 3, 7]} intensity={1.6} color="#fff1e2" />
      <pointLight position={[0, 1.2, 2.5]} intensity={2.2} distance={7} color="#ffc9a8" />
      <CameraRig clock={clock} reducedMotion={reducedMotion} />
      <Table accent={accent} petals={budget({ desktop: 14, mobile: 10, preview: 6 }, preview)} />
      <Shadows clock={clock} reducedMotion={reducedMotion} />
      <Envelope accent={accent} clock={clock} reducedMotion={reducedMotion} />
      <Letter data={data} accent={accent} clock={clock} reducedMotion={reducedMotion} onWritten={handleWritten} />
      <FloatingHearts count={budget({ desktop: 26, mobile: 18, preview: 10 }, preview)} accent={accent} clock={clock} startRef={heartsStart} />
      <SceneBloom preview={preview} intensity={0.6} threshold={0.95} radius={0.5} />
    </>
  )
}

export default function Scene(props) {
  return (
    <StageCanvas preview={props.preview} background={BG} camera={{ position: [0, -1.6, 8.6], fov: 44, near: 0.1, far: 40 }}>
      <LetterWorld {...props} />
    </StageCanvas>
  )
}
