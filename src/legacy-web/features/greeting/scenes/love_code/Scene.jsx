/**
 * "Love code": cửa sổ terminal tối (bo góc, scanline CRT) tự gõ một đoạn JS ngắn từng ký tự,
 * chạy `node love.js` → "Running..." → trái tim ASCII bằng chữ "love" in ra từng dòng màu hồng.
 * Rồi các ký tự bứt khỏi màn hình thành glyph 3D, kết lại thành trái tim ASCII 3D xoay
 * (đổ bóng bằng bảng ký tự .,-~:;=!*#$@ như donut.c), dưới là `love("Tên")` gõ ra → onReveal.
 * Toàn bộ chữ là canvas texture monospace (không drei <Html>).
 * Hợp đồng: features/greeting/stage/README.md
 */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import StageCanvas from '../../stage/StageCanvas'
import { useSfx } from '../../stage/sfx'
import {
  budget,
  easeInOutCubic,
  easeOutCubic,
  lerp,
  makeGlowTexture,
  progress,
  seededRandom,
  useDisposable,
  useTimeline,
} from '../../stage/three-utils'
import { Backdrop, SceneBloom, useGlowPoints, useRevealOnce } from '../fireworks/kit'
import { headlineOf } from '../wedding_rings/kit'

const MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace'
const CW = 720
const CH = 936
const HEADER = 52
const PAD = 28
const LH = 30
const FONT_PX = 19
const HEART_Y = 1.85
const NAME_Y = 0.15
const RAMP = '.,-~:;=!*#$@'
const ATLAS = `${RAMP}love`
const PINK = '#ff6fae'
const COLORS = { text: '#d6deeb', keyword: '#c792ea', string: '#c3e88d', number: '#f78c6c', comment: '#676e95', fn: '#82aaff', prompt: '#7fdbca' }

/* ------------------------------------------------------------------ */
/* Kịch bản gõ                                                         */
/* ------------------------------------------------------------------ */

const TOKEN = /(\/\/.*$)|("(?:\\.|[^"\\])*")|\b(const|let|function|for|return)\b|\b(\d+(?:\.\d+)?)\b|([A-Za-z_]\w*)(?=\()/g

/** Một dòng code → mảng màu từng ký tự (tô cú pháp tối giản). */
function colorize(line) {
  const colors = Array.from(line, () => COLORS.text)
  for (const m of line.matchAll(TOKEN)) {
    const kind = m[1] ? 'comment' : m[2] ? 'string' : m[3] ? 'keyword' : m[4] ? 'number' : 'fn'
    for (let i = m.index; i < m.index + m[0].length; i += 1) colors[i] = COLORS[kind]
  }
  return colors
}

/** Trái tim ASCII bằng chữ "love" (bỏ dòng trống). */
function asciiHeart(R = 12, C = 29) {
  const rows = []
  for (let r = 0; r < R; r += 1) {
    let s = ''
    let k = 0
    for (let c = 0; c < C; c += 1) {
      const x = ((c - (C - 1) / 2) / ((C - 1) / 2)) * 1.2
      const y = 1.22 - (r / (R - 1)) * 2.28
      s += (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0 ? 'love'[k++ % 4] : ' '
    }
    if (s.trim()) rows.push(s)
  }
  return rows
}

/** Lịch gõ: thời điểm từng ký tự code xuất hiện (nhịp gõ có lệch nhẹ, dừng ở cuối dòng). */
function buildScript(name, headline, reduced) {
  const safe = Array.from(name).slice(0, 20).join('').replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  const head = Array.from(headline).slice(0, 44).join('')
  const code = [
    `// ${head}`,
    'const love = (you) => heart(you)',
    '',
    'function heart(name) {',
    '  for (let t = 0; t < TAU; t += 0.05)',
    '    drawHeart(t, name)',
    '  return name',
    '}',
    '',
    `love("${safe}")`,
  ]
  const rand = seededRandom(name || 'love')
  const times = []
  let t = 0.45
  code.forEach((line) => {
    for (let i = 0; i < line.length; i += 1) {
      times.push(reduced ? 0.2 : t)
      t += 0.011 + rand() * 0.012
    }
    times.push(reduced ? 0.2 : t) // xuống dòng
    t += 0.08
  })
  const cmd = 'node love.js'
  const codeDone = reduced ? 0.2 : t
  const cmdStart = codeDone + (reduced ? 0 : 0.35)
  const cmdTimes = Array.from(cmd, (_, i) => cmdStart + (reduced ? 0 : i * 0.045))
  const runAt = cmdStart + (reduced ? 0.05 : cmd.length * 0.045 + 0.15)
  const heart = asciiHeart()
  const heartAt = runAt + (reduced ? 0.3 : 0.75)
  const rowGap = reduced ? 0 : 0.07
  const liftAt = heartAt + heart.length * rowGap + (reduced ? 0.4 : 0.45)
  const label = `love("${safe}")`
  return {
    code,
    colors: code.map(colorize),
    times,
    cmd,
    cmdTimes,
    runAt,
    heart,
    heartAt,
    rowGap,
    liftAt,
    label,
    heartTop: code.length + 3, // dòng: code, trống, prompt, Running
  }
}

/* ------------------------------------------------------------------ */
/* Vẽ terminal                                                          */
/* ------------------------------------------------------------------ */

function drawTerminal(ctx, s, st, charW) {
  ctx.fillStyle = '#0c0b16'
  ctx.fillRect(0, 0, CW, CH)
  // Thanh tiêu đề
  ctx.fillStyle = '#17152a'
  ctx.fillRect(0, 0, CW, HEADER)
  ;['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(26 + i * 22, HEADER / 2, 7, 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.font = `500 16px ${MONO}`
  ctx.fillStyle = '#8b89a8'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('~/love — zsh', CW / 2, HEADER / 2)

  ctx.font = `500 ${FONT_PX}px ${MONO}`
  ctx.textAlign = 'left'
  const at = (row, col, ch, color) => {
    ctx.fillStyle = color
    ctx.fillText(ch, PAD + col * charW, HEADER + PAD + row * LH + LH / 2)
  }
  // Code đã gõ
  let left = st.typed
  let cursor = null
  s.code.forEach((line, row) => {
    if (left <= 0) return
    const n = Math.min(line.length, left)
    for (let i = 0; i < n; i += 1) if (line[i] !== ' ') at(row, i, line[i], s.colors[row][i])
    if (left <= line.length) cursor = [row, n]
    left -= line.length + 1
  })
  if (st.typed === 0 && st.prompt < 0) cursor = [0, 0] // chờ: con trỏ nháy ở dòng đầu
  // Prompt
  const pRow = s.code.length + 1
  if (st.prompt >= 0) {
    at(pRow, 0, '$', COLORS.prompt)
    for (let i = 0; i < st.prompt; i += 1) at(pRow, 2 + i, s.cmd[i], COLORS.text)
    if (!st.running) cursor = [pRow, 2 + st.prompt]
  }
  if (st.running) {
    const label = `Running${'.'.repeat(st.dots)}`
    for (let i = 0; i < label.length; i += 1) at(pRow + 1, i, label[i], '#8b89a8')
  }
  // Trái tim ASCII (các dòng đã bứt lên thì xoá)
  const col0 = Math.floor((st.cols - s.heart[0].length) / 2)
  for (let r = st.erased; r < st.rows; r += 1) {
    const line = s.heart[r]
    for (let i = 0; i < line.length; i += 1) if (line[i] !== ' ') at(s.heartTop + r, col0 + i, line[i], PINK)
  }
  // Con trỏ khối nhấp nháy
  if (cursor && st.blink) {
    ctx.fillStyle = 'rgba(214, 222, 235, 0.85)'
    ctx.fillRect(PAD + cursor[1] * charW, HEADER + PAD + cursor[0] * LH + 5, charW, LH - 10)
  }
}

const CRT_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

const CRT_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform float uOpacity;
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec2 c = vUv - 0.5;
  vec2 uv = 0.5 + c * (1.0 + 0.025 * dot(c, c));
  // Bo góc (SDF), khử răng cưa bằng fwidth
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 b = vec2(uAspect, 1.0) * 0.5 - 0.035;
  float d = length(max(abs(p) - b, 0.0)) - 0.035;
  float mask = 1.0 - smoothstep(-fwidth(d), fwidth(d), d);
  vec3 col = vec3(texture2D(uMap, uv + vec2(0.0008, 0.0)).r, texture2D(uMap, uv).g, texture2D(uMap, uv - vec2(0.0008, 0.0)).b);
  float scan = 0.9 + 0.1 * sin(vUv.y * ${CH.toFixed(1)} * 3.14159);
  float flicker = 0.975 + 0.025 * sin(uTime * 53.0);
  float vig = 1.0 - 0.35 * dot(c, c) * 2.0;
  col *= scan * flicker * vig * 1.25;
  gl_FragColor = vec4(col, mask * uOpacity * 0.96);
  #include <colorspace_fragment>
}`

/* Glyph 3D: InstancedMesh quad, mỗi instance chọn ô ký tự trong atlas */
const GLYPH_VERT = /* glsl */ `
attribute float aGlyph;
attribute vec3 aTint;
attribute float aAlpha;
varying vec2 vUv;
varying vec3 vTint;
varying float vAlpha;
void main() {
  vUv = vec2((uv.x + aGlyph) / ${ATLAS.length.toFixed(1)}, uv.y);
  vTint = aTint;
  vAlpha = aAlpha;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`
const GLYPH_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vTint;
varying float vAlpha;
void main() {
  float a = texture2D(uAtlas, vUv).a;
  if (a * vAlpha < 0.01) discard;
  gl_FragColor = vec4(vTint, a * vAlpha);
  #include <colorspace_fragment>
}`

function makeAtlas() {
  const cell = 64
  const canvas = document.createElement('canvas')
  canvas.width = cell * ATLAS.length
  canvas.height = cell
  const ctx = canvas.getContext('2d')
  ctx.font = `700 46px ${MONO}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#fff'
  ctx.shadowColor = 'rgba(255,255,255,0.8)'
  ctx.shadowBlur = 6
  Array.from(ATLAS).forEach((ch, i) => ctx.fillText(ch, cell * i + cell / 2, cell / 2 + 2))
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Điểm trên vỏ trái tim 3D (x² + 9/4 z² + y² − 1)³ − x²y³ − 9/80 z²y³ = 0, kèm pháp tuyến. */
function heartShell(count, seed) {
  const f = (x, y, z) => (x * x + 2.25 * z * z + y * y - 1) ** 3 - x * x * y ** 3 - 0.1125 * z * z * y ** 3
  const rand = seededRandom(seed)
  const pts = []
  const e = 0.01
  for (let guard = 0; pts.length < count && guard < count * 400; guard += 1) {
    const x = (rand() * 2 - 1) * 1.25
    const y = rand() * 2.5 - 1.15
    const z = (rand() * 2 - 1) * 0.8
    if (f(x, y, z) > 0 || f(x * 1.07, y * 1.07, z * 1.07) <= 0) continue
    const n = new THREE.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize()
    pts.push({ p: new THREE.Vector3(x, y, z), n })
  }
  return pts
}

/** Nhãn `love("Tên")` monospace, gõ dần (n ký tự đầu), canh trái cố định. */
function drawLabel(ctx, label, n, w, h) {
  ctx.clearRect(0, 0, w, h)
  ctx.font = `600 64px ${MONO}`
  ctx.textBaseline = 'middle'
  const cw = ctx.measureText('M').width
  const x0 = (w - cw * label.length) / 2
  const q = label.indexOf('"')
  const q2 = label.lastIndexOf('"')
  Array.from(label)
    .slice(0, n)
    .forEach((ch, i) => {
      const color = i < 4 ? COLORS.fn : i >= q && i <= q2 ? '#ffb3d1' : COLORS.text
      ctx.shadowColor = color
      ctx.shadowBlur = 18
      ctx.fillStyle = color
      ctx.fillText(ch, x0 + i * cw, h / 2)
    })
}

/* ------------------------------------------------------------------ */
/* World                                                               */
/* ------------------------------------------------------------------ */

function CodeWorld({ name, headline, started, preview, reducedMotion, onReveal }) {
  const { viewport } = useThree()
  const sfx = useSfx()
  const clock = useTimeline(started)
  const s = useMemo(() => buildScript(name, headline, reducedMotion), [name, headline, reducedMotion])

  const W = Math.min(viewport.width * 0.9, 4.4)
  const H = W * (CH / CW)
  const winY = Math.min(0.2, 3.5 - H / 2)

  /* Canvas terminal */
  const term = useDisposable(() => {
    const canvas = document.createElement('canvas')
    canvas.width = CW
    canvas.height = CH
    const ctx = canvas.getContext('2d')
    ctx.font = `500 ${FONT_PX}px ${MONO}`
    const charW = ctx.measureText('M').width
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return { canvas, ctx, charW, cols: Math.floor((CW - PAD * 2) / charW), texture, key: '', last: -1, dispose: () => texture.dispose() }
  }, [])

  const label = useDisposable(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    ctx.font = `600 64px ${MONO}`
    canvas.width = Math.ceil(ctx.measureText('M').width * s.label.length + 80)
    canvas.height = 110
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return { canvas, ctx, texture, n: -1, aspect: canvas.width / canvas.height, dispose: () => texture.dispose() }
  }, [s.label])

  const mats = useDisposable(() => {
    const glowTex = makeGlowTexture(128, { hardness: 0.05 })
    const atlas = makeAtlas()
    const m = {
      glowTex,
      atlas,
      crt: new THREE.ShaderMaterial({
        vertexShader: CRT_VERT,
        fragmentShader: CRT_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: { uMap: { value: null }, uTime: { value: 0 }, uOpacity: { value: 1 }, uAspect: { value: 1 } },
      }),
      shadow: new THREE.MeshBasicMaterial({ map: glowTex, color: '#6d28d9', transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }),
      core: new THREE.MeshBasicMaterial({ map: glowTex, color: '#ff4f9a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
      glyph: new THREE.ShaderMaterial({
        vertexShader: GLYPH_VERT,
        fragmentShader: GLYPH_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uAtlas: { value: atlas } },
      }),
      label: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }),
    }
    m.dispose = () => Object.values(m).forEach((v) => (v?.isMaterial || v?.isTexture) && v.dispose())
    return m
  }, [])
  useEffect(() => {
    mats.crt.uniforms.uMap.value = term.texture
    mats.crt.uniforms.uAspect.value = CW / CH
    mats.label.map = label.texture
    mats.label.needsUpdate = true
  }, [mats, term, label])

  /* Glyph 3D */
  const G = budget({ desktop: 900, mobile: 600, preview: 320 }, preview)
  const glyphGeo = useDisposable(() => {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1))
    g.setAttribute('aGlyph', new THREE.InstancedBufferAttribute(new Float32Array(G), 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(G * 3), 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(new Float32Array(G), 1).setUsage(THREE.DynamicDrawUsage))
    return g
  }, [G])
  const glyphs = useMemo(() => {
    const shell = heartShell(G, 7)
    const rand = seededRandom(3)
    // Nguồn: từng ký tự của trái tim ASCII (hàng, cột trong terminal)
    const sources = []
    s.heart.forEach((line, r) => Array.from(line).forEach((ch, c) => ch !== ' ' && sources.push({ r, c, ch })))
    return shell.map((sp, i) => {
      const src = sources[i % sources.length]
      return {
        ...sp,
        src,
        letter: RAMP.length + 'love'.indexOf(src.ch),
        jx: rand() - 0.5,
        jy: rand() - 0.5,
        rowDelay: (src.r / s.heart.length) * 0.55, // trùng lúc dòng ASCII bị xoá
        delay: (src.r / s.heart.length) * 0.55 + rand() * 0.25,
        start: new THREE.Vector3(),
        lift: new THREE.Vector3((rand() - 0.5) * 0.6, 0.3 + rand() * 0.5, 1.2 + rand() * 1.2),
      }
    })
  }, [G, s])

  const dust = useGlowPoints(preview ? 20 : 46)
  const dustSeed = useMemo(() => {
    const rand = seededRandom(5)
    return Array.from({ length: dust.count }, () => ({ x: (rand() - 0.5) * 10, y: (rand() - 0.5) * 9, z: -2 - rand() * 4, s: 0.06 + rand() * 0.14, ph: rand() * 6, c: rand() }))
  }, [dust])

  const r = { win: useRef(null), shadow: useRef(null), glyph: useRef(null), core: useRef(null), label: useRef(null) }
  const sim = useMemo(
    () => ({ o: new THREE.Object3D(), v: new THREE.Vector3(), n: new THREE.Vector3(), promptCount: 0, q: new THREE.Quaternion(), e: new THREE.Euler(), m: new THREE.Matrix4(), tint: new THREE.Color(), pink: new THREE.Color(PINK), white: new THREE.Color('#fff4fa'), light: new THREE.Vector3(0.35, 0.55, 0.76).normalize(), typedIdx: 0, lastTick: -1, rowsPrinted: 0, captured: false, fired: {} }),
    [],
  )
  const once = (key, fn) => {
    if (sim.fired[key]) return
    sim.fired[key] = true
    fn()
  }
  const tick = (now, volume = 0.09) => {
    if (now - sim.lastTick < 0.06) return
    sim.lastTick = now
    sfx.play('pop', { volume, rate: 2.1 + Math.random() * 0.5 })
  }

  const HS = Math.min(viewport.width * 0.33, 1.3)
  const formedAt = s.liftAt + (reducedMotion ? 0.7 : 0.8 + 1.3)
  const labelAt = formedAt + 0.1
  const labelStep = reducedMotion ? 0 : 0.055
  const revealAt = labelAt + s.label.length * labelStep + 0.45

  useFrame(() => {
    const t = clock.t
    const on = started
    const now = clock.idle
    mats.crt.uniforms.uTime.value = now

    /* Trạng thái terminal */
    while (on && sim.typedIdx < s.times.length && s.times[sim.typedIdx] <= t) {
      sim.typedIdx += 1
      if (!reducedMotion) tick(now)
    }
    const prompt = on && t >= s.cmdTimes[0] - 0.2 ? s.cmdTimes.filter((x) => x <= t).length : -1
    const running = on && t >= s.runAt
    const rows = !on || t < s.heartAt ? 0 : Math.min(s.heart.length, s.rowGap ? Math.floor((t - s.heartAt) / s.rowGap) + 1 : s.heart.length)
    const liftT = on ? t - s.liftAt : -1
    let erased = 0
    if (liftT >= 0) for (let row = 0; row < s.heart.length; row += 1) if (liftT >= (row / s.heart.length) * 0.55) erased = row + 1
    const st = {
      typed: sim.typedIdx,
      prompt: Math.max(-1, prompt),
      running,
      dots: running && t < s.heartAt ? Math.floor((t - s.runAt) / 0.18) % 4 : 3,
      rows,
      erased,
      cols: term.cols,
      blink: Math.floor(now * 1.9) % 2 === 0 && liftT < 0,
    }
    const key = `${st.typed}|${st.prompt}|${st.running}|${st.dots}|${st.rows}|${st.erased}|${st.blink}`
    if (key !== term.key && now - term.last > 1 / 30) {
      term.key = key
      term.last = now
      drawTerminal(term.ctx, s, st, term.charW)
      term.texture.needsUpdate = true
    }

    /* sfx: Enter, compile, từng dòng tim */
    if (on) {
      if (prompt > sim.promptCount) {
        sim.promptCount = prompt
        if (!reducedMotion) tick(now, 0.08)
      }
      if (running) once('enter', () => sfx.play('pop', { volume: 0.2, rate: 1.4 }))
      if (t >= s.heartAt) once('compile', () => sfx.play('magic', { volume: 0.55 }))
      if (rows > sim.rowsPrinted) {
        sim.rowsPrinted = rows
        if (!reducedMotion) sfx.play('pop', { volume: 0.07, rate: 1.6 + rows * 0.05 })
      }
      if (liftT >= 0) once('lift', () => sfx.play('whoosh', { volume: 0.35, rate: 1.3 }))
      if (t >= formedAt) once('formed', () => sfx.play('heartbeat', { volume: 0.6 }))
    }

    /* Cửa sổ: lơ lửng; khi glyph bứt lên thì lùi xuống + mờ đi */
    const back = reducedMotion ? progress(liftT, 0, 0.6) : easeInOutCubic(progress(liftT, 0.35, 1.6))
    const win = r.win.current
    win.position.set(0, lerp(winY, -1.9, back), lerp(0, -2.6, back))
    win.rotation.set(-0.04 - back * 0.25, reducedMotion ? 0 : Math.sin(now * 0.3) * 0.06 * (1 - back), 0)
    win.scale.set(W, H, 1)
    mats.crt.uniforms.uOpacity.value = lerp(1, 0.32, back)
    r.shadow.current.position.set(win.position.x, win.position.y, win.position.z - 0.05)
    r.shadow.current.scale.set(W * 1.5, H * 1.3, 1)
    mats.shadow.opacity = 0.35 * (1 - back * 0.6)

    /* Chụp vị trí world từng ký tự lúc bứt lên (một lần) */
    win.updateMatrixWorld()
    if (liftT >= 0 && !sim.captured) {
      sim.captured = true
      const col0 = Math.floor((term.cols - s.heart[0].length) / 2)
      glyphs.forEach((g) => {
        const px = PAD + (col0 + g.src.c + 0.5 + g.jx * 0.6) * term.charW
        const py = HEADER + PAD + (s.heartTop + g.src.r + 0.5 + g.jy * 0.5) * LH
        g.start.set(px / CW - 0.5, 0.5 - py / CH, 0.01)
        win.localToWorld(g.start)
      })
    }

    /* Trái tim glyph 3D: xoay, nhịp đập, chọn ký tự theo độ sáng */
    const gm = r.glyph.current
    if (gm) {
      const beatPh = now % 1.1
      const beat = on && t > formedAt ? Math.exp(-((beatPh - 0.05) ** 2) * 120) + 0.6 * Math.exp(-((beatPh - 0.27) ** 2) * 120) : 0
      const scale = HS * (1 + beat * 0.05)
      sim.e.set(0.22, now * (reducedMotion ? 0.25 : 0.75), 0)
      sim.q.setFromEuler(sim.e)
      const aG = glyphGeo.attributes.aGlyph.array
      const aT = glyphGeo.attributes.aTint.array
      const aA = glyphGeo.attributes.aAlpha.array
      const size = HS * 0.12
      glyphs.forEach((g, i) => {
        sim.v.copy(g.p).applyQuaternion(sim.q).multiplyScalar(scale)
        sim.v.y += HEART_Y
        const nx = sim.n.copy(g.n).applyQuaternion(sim.q)
        const lum = Math.max(0, nx.dot(sim.light))
        const front = nx.z > -0.1
        const fly = liftT < 0 || (!reducedMotion && liftT < g.rowDelay) ? -1 : reducedMotion ? 1 : progress(liftT, g.delay, 1.3)
        let alpha = 0
        let glyph = g.letter
        sim.tint.copy(sim.pink)
        if (fly >= 0) {
          const e = reducedMotion ? 1 : easeInOutCubic(fly)
          if (!reducedMotion && fly < 1) {
            // Bezier: chữ trên màn hình → nhô ra phía trước → điểm trên vỏ tim (đang xoay)
            const u = 1 - e
            const mx = g.start.x + g.lift.x
            const my = g.start.y + g.lift.y
            const mz = g.start.z + g.lift.z
            sim.v.set(u * u * g.start.x + 2 * u * e * mx + e * e * sim.v.x, u * u * g.start.y + 2 * u * e * my + e * e * sim.v.y, u * u * g.start.z + 2 * u * e * mz + e * e * sim.v.z)
          }
          const landed = reducedMotion ? 1 : progress(fly, 0.85, 0.15)
          if (landed >= 1) glyph = front ? Math.min(RAMP.length - 1, Math.floor(lum * RAMP.length)) : 0
          sim.tint.lerp(sim.white, landed * lum * lum * 0.85)
          alpha = reducedMotion ? progress(liftT, 0, 0.6) : 1
          alpha *= lerp(1, front ? 0.35 + 0.65 * lum : 0.1, landed)
        }
        sim.o.position.copy(sim.v)
        sim.o.rotation.set(0, 0, 0)
        sim.o.scale.setScalar(alpha > 0 ? size : 0)
        sim.o.updateMatrix()
        gm.setMatrixAt(i, sim.o.matrix)
        aG[i] = glyph
        aT[i * 3] = sim.tint.r * 1.6
        aT[i * 3 + 1] = sim.tint.g * 1.6
        aT[i * 3 + 2] = sim.tint.b * 1.6
        aA[i] = alpha
      })
      gm.instanceMatrix.needsUpdate = true
      glyphGeo.attributes.aGlyph.needsUpdate = true
      glyphGeo.attributes.aTint.needsUpdate = true
      glyphGeo.attributes.aAlpha.needsUpdate = true
      const coreK = on ? easeOutCubic(progress(t, formedAt - 0.6, 1)) : 0
      mats.core.opacity = coreK * (0.32 + beat * 0.2)
      r.core.current.position.set(0, HEART_Y + HS * 0.05, -0.4)
      r.core.current.scale.setScalar(HS * 3.2)
    }

    /* Nhãn love("Tên") gõ dần */
    const n = on && t >= labelAt ? Math.min(s.label.length, labelStep ? Math.floor((t - labelAt) / labelStep) + 1 : s.label.length) : 0
    if (n !== label.n) {
      label.n = n
      drawLabel(label.ctx, s.label, n, label.canvas.width, label.canvas.height)
      label.texture.needsUpdate = true
      if (n > 0 && !reducedMotion) tick(now, 0.1)
    }
    const lw = Math.min(viewport.width * 0.86, 3.8, 0.42 * label.aspect)
    r.label.current.scale.set(lw, lw / label.aspect, 1)
    r.label.current.position.set(0, NAME_Y, 0.3)
    r.label.current.visible = n > 0

    /* Bụi sáng trôi */
    dustSeed.forEach((d, i) => {
      dust.pos.set([d.x + Math.sin(now * 0.1 + d.ph) * 0.4, d.y + Math.sin(now * 0.13 + d.ph * 2) * 0.3, d.z], i * 3)
      sim.tint.set(d.c > 0.5 ? '#7c3aed' : '#db2777')
      dust.col.set([sim.tint.r, sim.tint.g, sim.tint.b], i * 3)
      dust.size[i] = d.s
      dust.alpha[i] = 0.12 + 0.1 * Math.sin(now * 0.7 + d.ph)
    })
    dust.update()

    if (on && t >= revealAt) once('reveal', onReveal)
  })

  return (
    <>
      <mesh ref={r.shadow} material={mats.shadow}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={r.win} material={mats.crt}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={r.core} material={mats.core}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <instancedMesh key={G} ref={r.glyph} args={[glyphGeo, mats.glyph, G]} frustumCulled={false} />
      <mesh ref={r.label} material={mats.label} visible={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <points geometry={dust.geometry} material={dust.material} frustumCulled={false} />
    </>
  )
}

export default function Scene({ data = {}, started = false, preview = false, reducedMotion = false, onReveal }) {
  const reveal = useRevealOnce(onReveal)
  const name = String(data.recipientName || '').trim() || 'em'
  const headline = headlineOf(data, 'viết cho người thương')
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#0a0718' }}>
      <StageCanvas preview={preview} background="#0a0718" camera={{ position: [0, 0, 9], fov: 45, near: 0.1, far: 60 }}>
        <Backdrop
          stops={[
            [0, '#07051a'],
            [0.55, '#120a2a'],
            [1, '#1d0b26'],
          ]}
        />
        <CodeWorld
          name={name}
          headline={headline}
          started={started || preview}
          preview={preview}
          reducedMotion={reducedMotion}
          onReveal={reveal}
        />
        <SceneBloom preview={preview} intensity={0.9} threshold={0.78} radius={0.55} />
      </StageCanvas>
    </div>
  )
}
