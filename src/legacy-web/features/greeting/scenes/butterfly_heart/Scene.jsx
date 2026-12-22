/**
 * Bướm ánh sáng — vài trăm con bướm phát sáng (1 InstancedMesh: 2 cánh/con, hoa văn cánh + vỗ cánh
 * trong vertex/fragment shader) lượn boids-lite trên đồng cỏ đêm trăng, trước bức tường thường xuân.
 * Mở thiệp: đàn bướm xoáy lên (whoosh) rồi lần lượt TRÁI → PHẢI đáp lên tường, cánh xoè phẳng và
 * hoá thành các ô khảm sáng ghép ra tên người nhận (chữ khảm Be Vietnam Pro đậm, không phải chữ viết tay),
 * sparkle khi đủ chữ; sau đó cả đàn cùng cất cánh, để lại tên khảm sáng trên tường → onReveal.
 * Hợp đồng scene: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import { budget, clamp01, lerp, makeGlowTexture, seededRandom, smoothstep, useDisposable, useTimeline } from '../../stage/three-utils'
import { Backdrop, SceneBloom, useFontReady, useGlowPoints, useLatest, useRevealOnce } from '../fireworks/kit'
import { titleFont } from '../tet_blossoms/festiveKit'

const CAM_Z = 9
const FOV = 45
const WALL_Z = -0.6
const NAME_Y = 1.6 // tâm tên khảm — nằm trong ~55% phía trên (thẻ lời chúc che phần dưới)
const SKY = [
  [0, '#1A2150'],
  [0.45, '#2B2C62'],
  [1, '#3B3468'],
]
const WING = ['#7FF5E6', '#C9A7FF', '#FFD98A', '#FF9EC7', '#A5D8FF']
const FLOWER = ['#F6E7FF', '#FFD6EA', '#DDF6FF', '#FFF1C9']

// Mốc (giây sau khi mở thiệp)
const T = { land: 1.2, spread: 1.8, landDur: 1.1, lift: 5.4 }

/* ------------------------------------------------------------------ */
/* Khảm chữ                                                           */
/* ------------------------------------------------------------------ */

function splitName(text) {
  const s = text.trim()
  if (s.length <= 11 || !s.includes(' ')) return [s]
  let best = -1
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === ' ' && (best < 0 || Math.abs(i - s.length / 2) < Math.abs(best - s.length / 2))) best = i
  }
  return [s.slice(0, best), s.slice(best + 1)]
}

/**
 * Lưới ô vuông phủ nét chữ: mịn nhất mà vẫn ≤ maxTiles ô (bảng tổng tích luỹ → độ phủ ô O(1)).
 * cells: [x, y, …] chuẩn hoá theo bề rộng ảnh chữ (x ∈ [-0.5, 0.5]); tile: cạnh ô / bề rộng.
 */
function buildMosaic(text, font, maxTiles) {
  const lines = splitName(text)
  const fs = 150
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const spec = `700 ${fs}px ${font}`
  ctx.font = spec
  const lineH = fs * 1.18
  const pad = Math.ceil(fs * 0.12)
  const W = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width), fs) + pad * 2)
  const H = Math.ceil(lines.length * lineH + pad * 2)
  canvas.width = W
  canvas.height = H
  ctx.font = spec
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  lines.forEach((l, i) => ctx.fillText(l, W / 2, pad + lineH * (i + 0.5)))
  const data = ctx.getImageData(0, 0, W, H).data
  const S = new Uint32Array((W + 1) * (H + 1))
  for (let y = 0; y < H; y += 1) {
    let row = 0
    for (let x = 0; x < W; x += 1) {
      row += data[(y * W + x) * 4 + 3] > 110 ? 1 : 0
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row
    }
  }
  const sum = (x0, y0, x1, y1) => S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]
  let cells = []
  let cell = W
  for (let cols = 110; cols >= 6; cols -= 2) {
    cell = W / cols
    const rows = Math.ceil(H / cell)
    cells = []
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x0 = Math.floor(c * cell)
        const x1 = Math.min(W, Math.floor((c + 1) * cell))
        const y0 = Math.floor(r * cell)
        const y1 = Math.min(H, Math.floor((r + 1) * cell))
        const area = (x1 - x0) * (y1 - y0)
        if (area > 0 && sum(x0, y0, x1, y1) / area > 0.38) cells.push(((c + 0.5) * cell - W / 2) / W, -((r + 0.5) * cell - H / 2) / W)
      }
    }
    if (cells.length / 2 <= maxTiles) break
  }
  return { cells: Float32Array.from(cells), count: cells.length / 2, tile: cell / W, aspect: W / H, lines: lines.length }
}

/**
 * Mỗi bướm nhận một ô "neo" (lấy mẫu điểm xa nhất → phủ đều chữ), đáp theo thứ tự trái → phải.
 * Mỗi ô sáng lên sau khi bướm neo gần nhất đáp, trễ theo khoảng cách (lan ra từ cánh bướm).
 */
function planLanding(mosaic, n, rand) {
  const { cells, count } = mosaic
  const k = Math.min(n, count)
  const anchors = []
  const d = new Float32Array(count).fill(Infinity)
  let cur = 0
  let x0 = Infinity
  let x1 = -Infinity
  for (let i = 0; i < count; i += 1) {
    if (cells[i * 2] < cells[cur * 2]) cur = i
    x0 = Math.min(x0, cells[i * 2])
    x1 = Math.max(x1, cells[i * 2])
  }
  for (let a = 0; a < k; a += 1) {
    anchors.push(cur)
    let far = 0
    let best = -1
    for (let i = 0; i < count; i += 1) {
      const dd = (cells[i * 2] - cells[cur * 2]) ** 2 + (cells[i * 2 + 1] - cells[cur * 2 + 1]) ** 2
      if (dd < d[i]) d[i] = dd
      if (d[i] > best) {
        best = d[i]
        far = i
      }
    }
    cur = far
  }
  const span = Math.max(x1 - x0, 1e-3)
  const landAt = anchors.map((c) => T.land + ((cells[c * 2] - x0) / span) * T.spread + rand() * 0.25)
  const owner = new Uint16Array(count)
  const lightAt = new Float32Array(count)
  let formed = 0
  for (let i = 0; i < count; i += 1) {
    let best = Infinity
    let who = 0
    for (let a = 0; a < k; a += 1) {
      const c = anchors[a]
      const dd = (cells[i * 2] - cells[c * 2]) ** 2 + (cells[i * 2 + 1] - cells[c * 2 + 1]) ** 2
      if (dd < best) {
        best = dd
        who = a
      }
    }
    owner[i] = who
    lightAt[i] = landAt[who] + T.landDur * 0.85 + Math.sqrt(best) * 4
    formed = Math.max(formed, lightAt[i] + 0.3)
  }
  return { k, anchors, landAt, owner, lightAt, formed, xMin: x0, span }
}

/* ------------------------------------------------------------------ */
/* Shader                                                             */
/* ------------------------------------------------------------------ */

const BUTTERFLY_VERT = /* glsl */ `
attribute vec2 aStatic; // pha, tần số vỗ
attribute vec3 aDyn;    // góc gốc, biên độ vỗ, độ sáng
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying float vGlow;
void main() {
  float u = abs(position.x);
  float side = position.x < 0.0 ? -1.0 : 1.0;
  float ang = (aDyn.x + sin(uTime * aStatic.y + aStatic.x) * aDyn.y) * (0.8 + 0.35 * u);
  vec3 p = vec3(side * u * cos(ang), u * sin(ang), position.z);
  vUv = vec2(u, position.z + 0.5);
  vCol = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  vCol = instanceColor;
  #endif
  vGlow = aDyn.z;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}`

const BUTTERFLY_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vCol;
varying float vGlow;
float ell(vec2 p, vec2 c, vec2 r, float a) {
  p -= c;
  float cs = cos(a), sn = sin(a);
  p = vec2(cs * p.x + sn * p.y, -sn * p.x + cs * p.y);
  return length(p / r);
}
void main() {
  vec2 p = vUv; // x: bản lề → mép cánh, y: đuôi → đầu
  float fw = ell(p, vec2(0.46, 0.64), vec2(0.56, 0.30), 0.5);
  float hw = ell(p, vec2(0.30, 0.30), vec2(0.36, 0.26), -0.45);
  float d = min(fw, hw);
  float mask = 1.0 - smoothstep(0.88, 1.0, d);
  float body = (1.0 - smoothstep(0.02, 0.05, p.x)) * smoothstep(0.12, 0.2, p.y) * (1.0 - smoothstep(0.82, 0.9, p.y));
  mask = max(mask, body);
  if (mask < 0.01) discard;
  float ang = atan(p.y - 0.48, p.x + 0.04);
  float vein = smoothstep(0.82, 1.0, abs(sin(ang * 5.0))) * smoothstep(0.15, 0.45, p.x);
  float rim = smoothstep(0.66, 0.9, d);
  float dots = smoothstep(0.55, 0.95, sin(ang * 24.0)) * smoothstep(0.74, 0.8, d) * (1.0 - smoothstep(0.88, 0.94, d));
  float er = length((p - vec2(0.6, 0.7)) * vec2(1.0, 1.3));
  float eye = smoothstep(0.085, 0.06, er) * (0.4 + 0.6 * smoothstep(0.03, 0.05, er));
  float core = 1.0 - smoothstep(0.0, 0.95, length(p - vec2(0.0, 0.5)));
  vec3 col = vCol * (0.3 + 0.95 * core) * (1.0 - 0.5 * vein) * (1.0 - 0.75 * rim);
  col += vec3(1.0, 0.96, 0.88) * (dots * 0.7 + eye * 0.8) * (0.5 + 0.5 * vGlow);
  col += vec3(1.0, 0.92, 0.8) * body * 0.6;
  col *= 0.55 + 1.5 * vGlow;
  gl_FragColor = vec4(col, mask);
  #include <colorspace_fragment>
}`

const TILE_VERT = /* glsl */ `
attribute vec2 aTile; // thời điểm sáng, seed
uniform float uT;
varying vec2 vUv;
varying vec3 vCol;
varying float vOn;
varying float vSeed;
void main() {
  float k = clamp((uT - aTile.x) / 0.45, 0.0, 1.0);
  vOn = k;
  vSeed = aTile.y;
  vUv = uv;
  vCol = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  vCol = instanceColor;
  #endif
  vec3 p = position * mix(0.35, 1.0, 1.0 - pow(1.0 - k, 3.0));
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
}`

const TILE_FRAG = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec3 vCol;
varying float vOn;
varying float vSeed;
void main() {
  if (vOn <= 0.0) discard;
  vec2 q = abs(vUv - 0.5) * 2.0;
  float r = 0.32;
  float box = max(q.x, q.y);
  float corner = length(max(q - vec2(1.0 - r), 0.0)) / r;
  float mask = (1.0 - smoothstep(0.86, 1.0, box)) * (1.0 - smoothstep(0.8, 1.0, corner));
  // ánh vảy cánh: vệt sáng chéo trôi chậm, lệch pha từng ô
  float sheen = pow(0.5 + 0.5 * sin((vUv.x + vUv.y) * 3.0 - uTime * 1.6 + vSeed * 6.283), 6.0);
  float center = 1.0 - 0.4 * length(vUv - 0.5);
  float flash = (1.0 - vOn) * vOn * 4.0;
  vec3 col = vCol * (0.85 + 0.7 * sheen) * center * (0.9 + 0.15 * sin(uTime * 2.0 + vSeed * 9.0)) + vec3(1.0, 0.97, 0.9) * flash;
  gl_FragColor = vec4(col * 1.25, mask * vOn);
  #include <colorspace_fragment>
}`

const GRASS_VERT = /* glsl */ `
attribute vec2 aBlade; // nghiêng, pha
uniform float uTime;
varying float vH;
varying float vDepth;
void main() {
  vec3 p = position;
  vH = p.y;
  vec4 wp = instanceMatrix * vec4(p, 1.0);
  wp.x += (aBlade.x + sin(uTime * 1.1 + aBlade.y) * 0.1 + sin(uTime * 2.3 + aBlade.y * 1.7) * 0.03) * p.y * p.y;
  vDepth = clamp((wp.z + 0.5) / 3.2, 0.0, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * wp;
}`

const GRASS_FRAG = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uTip;
varying float vH;
varying float vDepth;
void main() {
  vec3 col = mix(uBase, uTip, smoothstep(0.1, 1.0, vH)) * mix(1.0, 0.55, vDepth);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

const WALL_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vP = wp.xy;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`

// Tường thường xuân: lá elip xoay ngẫu nhiên theo ô voronoi, ánh trăng rọi từ trên.
const WALL_FRAG = /* glsl */ `
uniform vec3 uGap;
uniform vec3 uLeaf;
uniform vec3 uMoon;
uniform float uMoonX;
varying vec2 vP;
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
void main() {
  float top = 3.05 + 0.12 * sin(vP.x * 2.3) + 0.07 * sin(vP.x * 5.9 + 1.0) + 0.04 * sin(vP.x * 13.0);
  if (vP.y > top) discard;
  vec2 g = vP * 3.2;
  vec2 ip = floor(g);
  vec2 fp = fract(g);
  float leaf = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 o = vec2(float(i), float(j));
      vec2 h = hash2(ip + o);
      vec2 c = o + h - fp;
      float a = h.x * 6.2831;
      vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * c;
      float e = length(q * vec2(1.0, 1.9));
      float l = 1.0 - smoothstep(0.52, 0.62, e);
      float vein = 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.05, abs(q.y)));
      leaf = max(leaf, l * (0.55 + 0.45 * h.y) * vein * (0.8 + 0.4 * q.x));
    }
  }
  float moon = smoothstep(-4.0, 3.2, vP.y) * (0.55 + 0.45 * exp(-abs(vP.x - uMoonX) * 0.35));
  float edge = smoothstep(top - 0.35, top, vP.y);
  vec3 col = mix(uGap, uLeaf * (0.45 + 0.9 * moon), leaf) + uMoon * edge * leaf * 0.35;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

/* ------------------------------------------------------------------ */
/* Geometry                                                           */
/* ------------------------------------------------------------------ */

/** Hai cánh (mỗi cánh 1×1, bản lề ở x = 0, đầu bướm +z) + thuộc tính instance. */
function makeButterflyGeometry(n, rand) {
  const SEG = 4
  const pos = []
  const idx = []
  ;[-1, 1].forEach((side) => {
    const base = pos.length / 3
    for (let i = 0; i <= SEG; i += 1) {
      const x = (side * i) / SEG
      pos.push(x, 0, -0.5, x, 0, 0.5)
    }
    for (let i = 0; i < SEG; i += 1) {
      const a = base + i * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  const st = new Float32Array(n * 2)
  for (let i = 0; i < n; i += 1) {
    st[i * 2] = rand() * Math.PI * 2
    st[i * 2 + 1] = 15 + rand() * 7
  }
  g.setAttribute('aStatic', new THREE.InstancedBufferAttribute(st, 2))
  g.setAttribute('aDyn', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))
  return g
}

function makeBladeGeometry(n) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.03, 0, 0, 0.03, 0, 0, -0.018, 0.55, 0, 0.018, 0.55, 0, 0, 1, 0], 3))
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4])
  g.setAttribute('aBlade', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2))
  return g
}

/* ------------------------------------------------------------------ */
/* Scene                                                              */
/* ------------------------------------------------------------------ */

function ButterflyScene({ name, started, preview, reducedMotion, onReveal, sfx }) {
  const { viewport } = useThree()
  const clock = useTimeline(started, reducedMotion ? 1.4 : 1)
  const sfxRef = useLatest(sfx)
  const N = budget({ desktop: 280, mobile: 180, preview: 70 }, preview)
  const MAX_TILES = budget({ desktop: 760, mobile: 520, preview: 260 }, preview)
  const GRASS = budget({ desktop: 520, mobile: 340, preview: 140 }, preview)
  const FLOWERS = Math.floor(GRASS / 7)
  const STARS = preview ? 60 : 140
  const MOTES = preview ? 16 : 44

  const font = useMemo(titleFont, [])
  const fontReady = useFontReady(name, `700 120px ${font}`)
  const mosaic = useMemo(() => (fontReady ? buildMosaic(name, font, MAX_TILES) : null), [fontReady, name, font, MAX_TILES])
  const plan = useMemo(() => (mosaic ? planLanding(mosaic, N, seededRandom(`bf:${name}`)) : null), [mosaic, N, name])

  const bflyGeo = useDisposable(() => makeButterflyGeometry(N, seededRandom(N)), [N])
  const tileGeo = useDisposable(() => {
    const g = new THREE.PlaneGeometry(1, 1)
    g.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(MAX_TILES * 2), 2))
    return g
  }, [MAX_TILES])
  const bladeGeo = useDisposable(() => makeBladeGeometry(GRASS), [GRASS])
  const mats = useDisposable(() => {
    const glow = makeGlowTexture(64, { hardness: 0.3 })
    const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
    const m = {
      glow,
      bfly: new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: BUTTERFLY_VERT,
        fragmentShader: BUTTERFLY_FRAG,
        side: THREE.DoubleSide,
        ...additive,
      }),
      tile: new THREE.ShaderMaterial({
        uniforms: { uT: { value: -100 }, uTime: { value: 0 } },
        vertexShader: TILE_VERT,
        fragmentShader: TILE_FRAG,
        ...additive,
      }),
      grass: new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uBase: { value: new THREE.Color('#040F10') }, uTip: { value: new THREE.Color('#2C5656') } },
        vertexShader: GRASS_VERT,
        fragmentShader: GRASS_FRAG,
        side: THREE.DoubleSide,
      }),
      wall: new THREE.ShaderMaterial({
        uniforms: {
          uGap: { value: new THREE.Color('#050D12') },
          uLeaf: { value: new THREE.Color('#1B3F48') },
          uMoon: { value: new THREE.Color('#BFD9E6') },
          uMoonX: { value: 1 },
        },
        vertexShader: WALL_VERT,
        fragmentShader: WALL_FRAG,
      }),
      moonHalo: new THREE.MeshBasicMaterial({ map: glow, color: '#CFE0FF', transparent: true, opacity: 0.55, depthWrite: false }),
      moon: new THREE.MeshBasicMaterial({ color: '#FFF6DE', toneMapped: false }),
    }
    m.dispose = () => {
      glow.dispose()
      ;['bfly', 'tile', 'grass', 'wall', 'moonHalo', 'moon'].forEach((k) => m[k].dispose())
    }
    return m
  }, [])

  const dots = useGlowPoints(STARS + FLOWERS + MOTES, { soft: 1.5 })
  const ref = { bfly: useRef(null), tile: useRef(null), grass: useRef(null), moon: useRef(null) }

  const sim = useMemo(() => {
    const rand = seededRandom(`bfly:${N}`)
    const b = Array.from({ length: N }, () => ({
      p: new THREE.Vector3((rand() - 0.5) * 4, -2.4 + rand() * 2.6, rand() * 2),
      v: new THREE.Vector3(rand() - 0.5, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.4),
      prev: new THREE.Vector3(),
      dir: new THREE.Vector3(1, 0, 0),
      home: new THREE.Vector3(rand() * 2 - 1, rand(), rand()),
      ph: rand() * Math.PI * 2,
      size: 0.8 + rand() * 0.45,
      roll: (rand() - 0.5) * 0.7,
      liftJit: rand() * 0.35,
      kick: new THREE.Vector3((rand() - 0.5) * 1.6, 1.8 + rand() * 1.2, 0.8 + rand() * 1.2),
      landed: false,
      lifted: false,
      liftT: 0,
    }))
    const qBase = new THREE.Quaternion().setFromRotationMatrix(
      // đầu bướm (+z) hướng lên, lưng (+y) hướng camera → cánh xoè phẳng trên tường
      new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)),
    )
    return {
      b,
      qBase,
      qL: new THREE.Quaternion(),
      zAxis: new THREE.Vector3(0, 0, 1),
      o: new THREE.Object3D(),
      tmp: new THREE.Vector3(),
      acc: new THREE.Vector3(),
      sep: new THREE.Vector3(),
      target: new THREE.Vector3(),
      layoutW: -1,
      chimeAt: -1,
      cues: new Set(),
    }
  }, [N])

  // Cỏ + hoa: bố cục theo bề rộng khung (đổi khi xoay máy)
  const spanKey = Math.ceil(Math.max(viewport.width, 4) + 2)
  const meadow = useMemo(() => {
    const rand = seededRandom(`meadow:${GRASS}`)
    const blades = Array.from({ length: GRASS }, () => {
      const z = -0.3 + rand() * 2.9
      const halfH = (CAM_Z - z) * Math.tan(THREE.MathUtils.degToRad(FOV / 2))
      return { x: (rand() - 0.5) * spanKey, y: -halfH - 0.15, z, h: 0.7 + rand() * 1.5, lean: (rand() - 0.5) * 0.35, ph: rand() * Math.PI * 2 }
    })
    return { blades }
  }, [GRASS, spanKey])

  useEffect(() => {
    const m = ref.grass.current
    if (!m) return
    const o = new THREE.Object3D()
    const attr = bladeGeo.attributes.aBlade
    meadow.blades.forEach((bl, i) => {
      o.position.set(bl.x, bl.y, bl.z)
      o.scale.set(1, bl.h, 1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      attr.array[i * 2] = bl.lean
      attr.array[i * 2 + 1] = bl.ph
    })
    attr.needsUpdate = true
    m.instanceMatrix.needsUpdate = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meadow, bladeGeo])

  useEffect(() => {
    const m = ref.bfly.current
    if (!m) return
    const c = new THREE.Color()
    for (let i = 0; i < N; i += 1) m.setColorAt(i, c.set(WING[i % WING.length]))
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [N, bflyGeo])

  useEffect(() => {
    const m = ref.tile.current
    if (!m || !plan) return
    const rand = seededRandom(`tile:${name}`)
    const attr = tileGeo.attributes.aTile
    const c = new THREE.Color()
    for (let j = 0; j < mosaic.count; j += 1) {
      attr.array[j * 2] = plan.lightAt[j]
      attr.array[j * 2 + 1] = rand()
      m.setColorAt(j, c.set(WING[plan.owner[j] % WING.length]).multiplyScalar(0.85 + rand() * 0.3))
    }
    attr.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    sim.layoutW = -1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, tileGeo])

  // Sao (tĩnh) — ghi một lần
  useEffect(() => {
    const rand = seededRandom(11)
    for (let i = 0; i < STARS; i += 1) {
      dots.pos.set([(rand() - 0.5) * 16, 3.2 + rand() * 3.5, -5 - rand() * 3], i * 3)
      dots.col.set([0.85, 0.9, 1], i * 3)
      dots.size[i] = 0.03 + rand() * 0.05
    }
    const c = new THREE.Color()
    for (let i = 0; i < FLOWERS + MOTES; i += 1) {
      const k = STARS + i
      c.set(i < FLOWERS ? FLOWER[i % FLOWER.length] : '#FFF3B0')
      dots.col.set([c.r, c.g, c.b], k * 3)
      dots.size[k] = i < FLOWERS ? 0.09 + rand() * 0.08 : 0.05 + rand() * 0.04
    }
  }, [dots, STARS, FLOWERS, MOTES])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = clock.t
    const time = clock.idle
    const calm = reducedMotion ? 0.6 : 1
    const halfW = viewport.width / 2
    const wallW = (viewport.width * (CAM_Z - WALL_Z)) / CAM_Z
    const W = mosaic ? Math.min(wallW * 0.84, (mosaic.lines > 1 ? 2.0 : 1.3) * mosaic.aspect) : 1
    const tileW = mosaic ? mosaic.tile * W : 0.1
    const landScale = THREE.MathUtils.clamp(tileW * 1.25, 0.06, 0.22)
    const liftBase = plan ? Math.max(T.lift, plan.formed + 0.9) : T.lift
    const { b, o, tmp, acc, sep, target, qL } = sim
    const cue = (key, ok, fn) => {
      if (ok && !sim.cues.has(key)) {
        sim.cues.add(key)
        fn()
      }
    }

    mats.bfly.uniforms.uTime.value = time
    mats.grass.uniforms.uTime.value = time
    mats.tile.uniforms.uTime.value = time
    mats.tile.uniforms.uT.value = started ? t : -100
    const moonX = Math.min(halfW * 0.55, 2.4)
    mats.wall.uniforms.uMoonX.value = moonX * ((CAM_Z - WALL_Z) / (CAM_Z + 3))
    if (ref.moon.current) ref.moon.current.position.x = moonX

    // Ô khảm: đặt lại khi đổi bề rộng
    const tm = ref.tile.current
    if (tm) {
      tm.count = plan ? mosaic.count : 0
      if (plan && Math.abs(W - sim.layoutW) > 1e-4) {
        sim.layoutW = W
        for (let j = 0; j < mosaic.count; j += 1) {
          o.position.set(mosaic.cells[j * 2] * W, NAME_Y + mosaic.cells[j * 2 + 1] * W, WALL_Z + 0.02)
          o.quaternion.identity()
          o.scale.setScalar(tileW * 0.9)
          o.updateMatrix()
          tm.setMatrixAt(j, o.matrix)
        }
        tm.instanceMatrix.needsUpdate = true
      }
    }

    const k = plan && started ? plan.k : 0
    const dyn = bflyGeo.attributes.aDyn
    const mesh = ref.bfly.current
    if (!mesh) return
    for (let i = 0; i < N; i += 1) {
      const bf = b[i]
      bf.prev.copy(bf.p)
      const hasTarget = i < k
      const landAt = hasTarget ? plan.landAt[i] : Infinity
      const liftAt = liftBase + bf.liftJit
      let land = 0

      if (hasTarget && t >= landAt && t < liftAt) {
        const c = plan.anchors[i]
        target.set(mosaic.cells[c * 2] * W, NAME_Y + mosaic.cells[c * 2 + 1] * W, WALL_Z + 0.05)
        const g = clamp01((t - landAt) / T.landDur)
        if (g >= 1) bf.p.copy(target)
        else bf.p.lerp(target, 1 - Math.exp(-dt * (2.5 + 16 * g * g)))
        land = smoothstep(0.35, 1, g)
        if (g >= 1 && !bf.landed) {
          bf.landed = true
          // nốt lanh canh lên dần theo chiều viết tên, giãn ≥ 0.2 s
          if (time - sim.chimeAt > 0.2) {
            sim.chimeAt = time
            const xn = (mosaic.cells[c * 2] - plan.xMin) / plan.span
            sfxRef.current?.play('snow_chime', { volume: 0.22, pan: (xn - 0.5) * 1.4, rate: 0.85 + xn * 0.4 })
          }
        }
      } else {
        if (bf.landed && !bf.lifted && t >= liftAt) {
          bf.lifted = true
          bf.liftT = t
          bf.v.copy(bf.kick)
        }
        const swirl = started && t < (hasTarget ? landAt : liftBase)
        // Điểm "nhà" riêng từng con → đàn phủ khắp đồng cỏ, không dồn thành một cục
        if (!started) {
          target.set(
            bf.home.x * halfW * 0.85 + Math.sin(time * 0.21 + bf.ph) * 0.6,
            -2.6 + bf.home.y * 2.4 + Math.sin(time * 0.3 + bf.ph) * 0.5,
            0.2 + bf.home.z * 2,
          )
        } else {
          const th = bf.ph + time * 0.12
          target.set(Math.cos(th) * halfW * 0.92, NAME_Y + 0.2 + Math.sin(th) * 2, 0.6 + bf.home.z * 1.4)
        }
        acc.subVectors(target, bf.p).multiplyScalar(0.6)
        acc.x += Math.sin(time * 1.9 + bf.ph * 3) * 1.6
        acc.y += Math.sin(time * 2.3 + bf.ph * 5) * 1.4
        acc.z += Math.sin(time * 1.3 + bf.ph * 7) * 0.8
        sep.set(0, 0, 0)
        for (let q = 0; q < 8; q += 1) {
          const j = (i + 1 + q * 29) % N
          const d2 = bf.p.distanceToSquared(b[j].p)
          if (d2 < 0.04) sep.add(tmp.subVectors(bf.p, b[j].p).divideScalar(d2 + 0.005))
        }
        acc.addScaledVector(sep, 0.02)
        if (bf.p.z < WALL_Z + 0.3) acc.z += (WALL_Z + 0.3 - bf.p.z) * 6
        bf.v.addScaledVector(acc, dt)
        const maxSp = bf.lifted && t - bf.liftT < 1.2 ? 3.2 : 1.3
        const sp = bf.v.length()
        if (sp > maxSp) bf.v.multiplyScalar(maxSp / sp)
        else if (sp < 0.25) bf.v.multiplyScalar(0.25 / Math.max(sp, 1e-4))
        bf.p.addScaledVector(bf.v, dt * calm)

        if (swirl) {
          // Xoáy: vòng elip quanh chỗ sẽ hiện tên
          const th = bf.ph + t * 1.7 * calm
          target.set(
            Math.cos(th) * (W * 0.55 + 0.35),
            NAME_Y + Math.sin(th) * (0.9 + 0.2 * Math.sin(bf.ph * 3)),
            0.5 + 0.6 * Math.sin(th * 2 + bf.ph),
          )
          bf.p.lerp(target, 1 - Math.exp(-dt * 2.6 * smoothstep(0, 0.7, t)))
          bf.v.subVectors(bf.p, bf.prev).divideScalar(Math.max(dt, 1e-4))
        }
      }

      // Hướng bay theo dịch chuyển thực; đáp → xoay dần về tư thế xoè trên tường
      tmp.subVectors(bf.p, bf.prev)
      if (tmp.lengthSq() > 1e-9) bf.dir.lerp(tmp.normalize(), 1 - Math.exp(-dt * 7)).normalize()
      o.position.copy(bf.p)
      o.lookAt(tmp.copy(bf.p).add(bf.dir))
      const lb = bf.lifted ? 1 - clamp01((t - bf.liftT) / 0.5) : land
      qL.setFromAxisAngle(sim.zAxis, bf.roll).multiply(sim.qBase)
      o.quaternion.slerp(qL, lb)
      o.scale.setScalar(lerp(0.12 * bf.size, landScale, lb))
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)

      const breathe = 0.05 + 0.3 * Math.max(0, Math.sin(time * 1.4 + bf.ph)) ** 2
      dyn.array[i * 3] = lerp(0.42, breathe, lb)
      dyn.array[i * 3 + 1] = lerp(0.95 * calm, 0, lb)
      dyn.array[i * 3 + 2] = lerp(started ? 0.45 : 0.3, 1 + 0.25 * Math.sin(time * 2.2 - bf.p.x * 2), lb)
    }
    mesh.instanceMatrix.needsUpdate = true
    dyn.needsUpdate = true

    // Sao lấp lánh, hoa trên ngọn cỏ (lắc cùng cỏ), đom đóm trôi
    for (let i = 0; i < STARS; i += 1) dots.alpha[i] = 0.45 + 0.35 * Math.sin(time * (0.8 + (i % 7) * 0.2) + i)
    const blades = meadow.blades
    for (let i = 0; i < FLOWERS; i += 1) {
      const bl = blades[(i * 7) % blades.length]
      const sway = bl.lean + Math.sin(time * 1.1 + bl.ph) * 0.1 + Math.sin(time * 2.3 + bl.ph * 1.7) * 0.03
      const kk = STARS + i
      dots.pos.set([bl.x + sway, bl.y + bl.h, bl.z], kk * 3)
      dots.alpha[kk] = 0.55 + 0.25 * Math.sin(time * 1.5 + i)
    }
    for (let i = 0; i < MOTES; i += 1) {
      const kk = STARS + FLOWERS + i
      const s = i * 1.37
      dots.pos.set(
        [Math.sin(time * 0.11 + s) * halfW * 1.1, -1.2 + Math.sin(time * 0.17 + s * 2.1) * 2.2, 0.4 + Math.sin(s * 3.1) * 1.6],
        kk * 3,
      )
      dots.alpha[kk] = Math.max(0, Math.sin(time * 0.9 + s * 4)) * 0.8
    }
    dots.update()

    if (started) {
      cue('swirl', true, () => sfxRef.current?.play('whoosh', { volume: 0.6 }))
      cue('formed', plan && t >= plan.formed, () => sfxRef.current?.play('sparkle', { volume: 0.85 }))
      cue('lift', t >= liftBase, () => sfxRef.current?.play('whoosh', { volume: 0.45, rate: 1.25 }))
      cue('reveal', t >= liftBase + 0.8, onReveal)
    }
  })

  return (
    <>
      <points geometry={dots.geometry} material={dots.material} frustumCulled={false} />
      <group ref={ref.moon} position={[1, 4.35, -3]}>
        <mesh scale={3.2} material={mats.moonHalo}>
          <planeGeometry args={[1, 1]} />
        </mesh>
        <mesh material={mats.moon} position={[0, 0, 0.01]}>
          <circleGeometry args={[0.34, 40]} />
        </mesh>
      </group>
      <mesh position={[0, -0.75, WALL_Z]} material={mats.wall}>
        <planeGeometry args={[30, 8.5]} />
      </mesh>
      <instancedMesh key={`t${MAX_TILES}`} ref={ref.tile} args={[tileGeo, mats.tile, MAX_TILES]} frustumCulled={false} />
      <instancedMesh key={`g${GRASS}`} ref={ref.grass} args={[bladeGeo, mats.grass, GRASS]} frustumCulled={false} />
      <instancedMesh key={`b${N}`} ref={ref.bfly} args={[bflyGeo, mats.bfly, N]} frustumCulled={false} />
      <SceneBloom preview={preview} intensity={1} threshold={0.62} radius={0.6} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const sfx = useSfx()
  const name = String(data.recipientName || '').trim() || 'Gửi bạn'
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#2B2C62' }}>
      <StageCanvas preview={preview} background="#2B2C62" camera={{ position: [0, 0, CAM_Z], fov: FOV, near: 0.1, far: 60 }}>
        <Backdrop stops={SKY} />
        <ButterflyScene
          name={name}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
          sfx={sfx}
        />
      </StageCanvas>
    </div>
  )
}
