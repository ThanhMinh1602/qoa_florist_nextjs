/**
 * Âm thanh hiệu ứng (SFX) cho thiệp — tổng hợp 100% bằng Web Audio API (không file âm thanh, không dependency).
 *
 *   GreetingStage ─ unlockSfx() trong cú chạm mở phong bì (user gesture)
 *                 └ <SfxProvider enabled duck> ─ Scene: const sfx = useSfx(); sfx.play('pop', { pan })
 *
 * Đồ thị: voice (gain → pan) → bus one-shot / bus loop → master gain → DynamicsCompressor → loa.
 * Một AudioContext dùng chung; tab ẩn thì suspend. Mọi hàm là no-op an toàn khi: chưa có cú chạm,
 * provider tắt (preview / người xem tắt), tab ẩn, trình duyệt không có AudioContext.
 * File này không import three — GreetingStage (nằm trong bundle admin) import được.
 * Danh sách tên âm thanh + khi nào dùng: stage/README.md.
 */
import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState } from 'react'

/* ------------------------------------------------------------------ */
/* Pure: giới hạn voice + rate limit theo tên (test được trong node)   */
/* ------------------------------------------------------------------ */

/**
 * Cổng cấp voice. `acquire(name, now, duration, { gap, perName })` → true nếu được phát.
 * Chặn khi: cùng tên gọi lại trong < `gap` giây, đã có `perName` voice cùng tên đang kêu,
 * hoặc tổng voice đang kêu ≥ `maxVoices`. Thời gian tính bằng giây (AudioContext.currentTime).
 */
export function createVoiceGate({ maxVoices = 24 } = {}) {
  const voices = []
  const last = new Map()
  return {
    acquire(name, now, duration, { gap = 0.04, perName = 6 } = {}) {
      for (let i = voices.length - 1; i >= 0; i -= 1) if (voices[i].end <= now) voices.splice(i, 1)
      const prev = last.get(name)
      if (prev !== undefined && now - prev < gap) return false
      if (voices.length >= maxVoices) return false
      let same = 0
      for (const v of voices) if (v.name === name) same += 1
      if (same >= perName) return false
      last.set(name, now)
      voices.push({ name, end: now + duration })
      return true
    },
    get active() {
      return voices.length
    },
  }
}

/* ------------------------------------------------------------------ */
/* Engine (module scope: một AudioContext cho cả trang)                */
/* ------------------------------------------------------------------ */

const BASE_LEVEL = 0.8
const DUCK_LEVEL = 0.55 // nhạc nền đang phát → SFX lùi xuống dưới nhạc
const MAX_LOOPS = 6

const engine = {
  ctx: null,
  master: null,
  shots: null,
  loops: null,
  noise: null,
  unlocked: false,
  userVol: 1,
  duck: false,
  loopCount: 0,
  gate: createVoiceGate({ maxVoices: 24 }),
}
const unlockListeners = new Set()
const warned = new Set()

const rnd = (a, b) => a + Math.random() * (b - a)
const jit = (x, amt = 0.05) => x * rnd(1 - amt, 1 + amt)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const semi = (f, n) => f * 2 ** (n / 12)
const PENTA = [0, 2, 4, 7, 9]

function applyMaster() {
  const { ctx, master } = engine
  if (!ctx || !master) return
  const v = BASE_LEVEL * engine.userVol * (engine.duck ? DUCK_LEVEL : 1)
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.12)
}

/** Gọi trong handler của cú chạm (user gesture): tạo/resume AudioContext. Gọi nhiều lần không sao. */
export function unlockSfx() {
  if (typeof window === 'undefined') return
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  try {
    if (!engine.ctx) {
      const ctx = new AC()
      const comp = ctx.createDynamicsCompressor()
      comp.threshold.value = -18
      comp.knee.value = 12
      comp.ratio.value = 4
      comp.attack.value = 0.004
      comp.release.value = 0.25
      const master = ctx.createGain()
      master.gain.value = 0
      master.connect(comp)
      comp.connect(ctx.destination)
      const shots = ctx.createGain()
      const loops = ctx.createGain()
      shots.connect(master)
      loops.connect(master)
      const len = Math.floor(ctx.sampleRate * 2)
      const noise = ctx.createBuffer(1, len, ctx.sampleRate)
      const ch = noise.getChannelData(0)
      for (let i = 0; i < len; i += 1) ch[i] = Math.random() * 2 - 1
      Object.assign(engine, { ctx, master, shots, loops, noise })
      // iOS: phát 1 buffer câm ngay trong gesture để "mở khoá" loa.
      const s = ctx.createBufferSource()
      s.buffer = ctx.createBuffer(1, 1, 22050)
      s.connect(ctx.destination)
      s.start(0)
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) ctx.suspend?.().catch(() => {})
        else ctx.resume?.().catch(() => {})
      })
      applyMaster()
    }
    if (engine.ctx.state !== 'running') engine.ctx.resume?.().catch(() => {})
    if (!engine.unlocked) {
      engine.unlocked = true
      unlockListeners.forEach((fn) => fn())
    }
  } catch (err) {
    console.warn('[sfx] không khởi tạo được AudioContext:', err)
  }
}

/** 0..1, nhân với mức nền của engine. */
export function setMasterVolume(v) {
  engine.userVol = Math.min(1, Math.max(0, Number(v) || 0))
  applyMaster()
}

function setDuck(on) {
  engine.duck = Boolean(on)
  applyMaster()
}

/* ---------- khối dựng âm ---------- */

/** Gain với envelope attack → hold → decay (exponential), nối sẵn vào dest. */
function envGain(c, dest, t, { a = 0.005, peak = 0.3, hold = 0, d = 0.3 }) {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(peak, t + a)
  if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d)
  g.connect(dest)
  return g
}

function tone(c, dest, t, { type = 'sine', f, f2, glide, detune = 0, a = 0.005, peak = 0.2, hold = 0, d = 0.3 }) {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + (glide ?? a + hold + d))
  if (detune) o.detune.value = detune
  o.connect(envGain(c, dest, t, { a, peak, hold, d }))
  o.start(t)
  o.stop(t + a + hold + d + 0.05)
  return o
}

/** Noise lọc. `sweep: [[freq, giâySauT], …]` thay cho f2 khi cần nhiều chặng. */
function noise(c, dest, t, { type = 'bandpass', f = 1000, f2, glide, sweep, q = 1, a = 0.005, peak = 0.2, hold = 0, d = 0.3 }) {
  const s = c.createBufferSource()
  s.buffer = engine.noise
  s.loop = true
  const fl = c.createBiquadFilter()
  fl.type = type
  fl.Q.value = q
  fl.frequency.setValueAtTime(f, t)
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + (glide ?? a + hold + d))
  if (sweep) for (const [fr, at] of sweep) fl.frequency.exponentialRampToValueAtTime(fr, t + at)
  s.connect(fl)
  fl.connect(envGain(c, dest, t, { a, peak, hold, d }))
  s.start(t, Math.random() * 1.5)
  s.stop(t + a + hold + d + 0.05)
  return fl
}

function sparkleNotes(c, out, t, r, { n = 5, base = 2093, peak = 0.07, spread = 0.045 }) {
  for (let i = 0; i < n; i += 1) {
    const f = semi(jit(base * r, 0.01), pick(PENTA) + (Math.random() < 0.4 ? 12 : 0))
    tone(c, out, t + i * rnd(spread * 0.6, spread * 1.2), { f, a: 0.003, peak: peak * rnd(0.6, 1), d: rnd(0.18, 0.4) })
  }
}

/* ---------- thư viện one-shot ----------
 * fn(ctx, out, t, rate, volume). dur ≈ độ dài (s) cho voice gate. gap/perName: rate limit theo tên. */
const SOUNDS = {
  whoosh: {
    dur: 0.8,
    fn(c, out, t, r) {
      noise(c, out, t, { f: 320 * r, sweep: [[jit(1700) * r, 0.3], [550 * r, 0.75]], q: 1.2, a: 0.25, d: 0.5, peak: 0.35 })
    },
  },
  pop: {
    dur: 0.15,
    gap: 0.03,
    perName: 8,
    fn(c, out, t, r) {
      tone(c, out, t, { f: jit(700) * r, f2: 170 * r, glide: 0.07, a: 0.002, d: 0.1, peak: 0.45 })
      noise(c, out, t, { type: 'highpass', f: 2200, a: 0.001, d: 0.03, peak: 0.12 })
    },
  },
  sparkle: {
    dur: 0.7,
    gap: 0.06,
    perName: 4,
    fn(c, out, t, r) {
      sparkleNotes(c, out, t, r, { n: 5 })
    },
  },
  chime: {
    dur: 1.4,
    gap: 0.06,
    fn(c, out, t, r) {
      const f = semi(jit(880, 0.01) * r, pick(PENTA))
      tone(c, out, t, { f, a: 0.003, d: 1.2, peak: 0.22 })
      tone(c, out, t, { f: f * 2.76, a: 0.002, d: 0.6, peak: 0.07 })
      tone(c, out, t, { f: f * 5.4, a: 0.002, d: 0.3, peak: 0.035 })
    },
  },
  bell: {
    dur: 2.6,
    gap: 0.15,
    perName: 3,
    fn(c, out, t, r) {
      const f = jit(392, 0.02) * r
      const parts = [[1, 0.2, 2.3], [2.01, 0.09, 1.6], [3.0, 0.05, 1.0], [4.16, 0.035, 0.7], [5.43, 0.02, 0.5]]
      for (const [k, peak, d] of parts) tone(c, out, t, { f: f * k, a: 0.004, d, peak })
    },
  },
  firework_launch: {
    dur: 1.3,
    gap: 0.08,
    perName: 4,
    fn(c, out, t, r) {
      tone(c, out, t, { type: 'triangle', f: jit(620) * r, f2: jit(2100) * r, glide: 1.05, a: 0.1, hold: 0.65, d: 0.35, peak: 0.045 })
      noise(c, out, t, { type: 'highpass', f: 2800, f2: 5500, a: 0.04, hold: 0.45, d: 0.6, peak: 0.07 })
    },
  },
  firework_burst: {
    dur: 2,
    gap: 0.08,
    perName: 4,
    fn(c, out, t, r, vol) {
      // Xa = nhỏ + tối (lowpass thấp): dùng volume làm khoảng cách.
      const bright = 500 + 3000 * Math.min(1, vol)
      tone(c, out, t, { f: jit(110) * r, f2: 38, glide: 0.5, a: 0.005, d: 0.9, peak: 0.55 })
      noise(c, out, t, { type: 'lowpass', f: bright, f2: 200, glide: 1.2, q: 0.6, a: 0.004, d: 1.3, peak: 0.45 })
      noise(c, out, t + 0.02, { type: 'bandpass', f: 4200, q: 0.7, a: 0.01, d: 1.4, peak: 0.06 * Math.min(1, vol) })
    },
  },
  crackle: {
    dur: 1.6,
    gap: 0.15,
    perName: 3,
    fn(c, out, t) {
      const n = Math.round(rnd(16, 26))
      for (let i = 0; i < n; i += 1) {
        const at = t + 0.08 + Math.random() ** 1.7 * 1.4 // dày lúc đầu, thưa dần
        noise(c, out, at, { type: 'highpass', f: jit(3500, 0.2), q: 0.7, a: 0.001, d: rnd(0.006, 0.02), peak: rnd(0.08, 0.22) })
      }
    },
  },
  firecracker: {
    dur: 1.6,
    gap: 0.2,
    perName: 2,
    fn(c, out, t, r) {
      let at = t
      const n = Math.round(rnd(8, 14))
      for (let i = 0; i < n; i += 1) {
        noise(c, out, at, { f: jit(1800, 0.2) * r, q: 0.8, a: 0.001, d: 0.05, peak: rnd(0.3, 0.5) })
        tone(c, out, at, { f: 140 * r, f2: 60, glide: 0.05, a: 0.001, d: 0.06, peak: 0.25 })
        at += rnd(0.05, 0.14)
      }
    },
  },
  rain_stop: {
    dur: 1.8,
    gap: 0.5,
    perName: 1,
    fn(c, out, t) {
      noise(c, out, t, { f: 3000, f2: 1200, q: 0.4, a: 0.01, d: 1.6, peak: 0.16 })
    },
  },
  thunder_soft: {
    dur: 3.6,
    gap: 1,
    perName: 2,
    fn(c, out, t, r) {
      noise(c, out, t, { type: 'lowpass', f: 160 * r, q: 0.5, a: 0.35, d: 3, peak: 0.7 })
      noise(c, out, t + rnd(0.4, 0.8), { type: 'lowpass', f: 90 * r, q: 0.5, a: 0.2, d: 2.4, peak: 0.5 })
      tone(c, out, t, { f: 45 * r, a: 0.4, d: 2.5, peak: 0.14 })
    },
  },
  paper_flap: {
    dur: 0.5,
    gap: 0.08,
    perName: 3,
    fn(c, out, t, r) {
      let at = t
      for (let i = 0; i < 3; i += 1) {
        noise(c, out, at, { f: jit(2400, 0.15) * r, f2: jit(1400) * r, q: 0.9, a: 0.008, d: 0.07, peak: 0.2 })
        noise(c, out, at, { type: 'lowpass', f: 600 * r, q: 0.7, a: 0.006, d: 0.06, peak: 0.1 })
        at += jit(0.075, 0.25)
      }
    },
  },
  chalk: {
    dur: 0.4,
    gap: 0.08,
    perName: 3,
    fn(c, out, t, r) {
      const am = chalkChain(c, out, r)
      const env = am.env
      env.gain.setValueAtTime(0.0001, t)
      env.gain.linearRampToValueAtTime(0.12, t + 0.02)
      env.gain.setValueAtTime(0.12, t + 0.22)
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.34)
      am.start(t)
      am.stop(t + 0.4)
    },
  },
  unroll: {
    dur: 1,
    gap: 0.2,
    perName: 2,
    fn(c, out, t, r) {
      tone(c, out, t, { f: 90 * r, a: 0.003, d: 0.15, peak: 0.2 })
      noise(c, out, t, { type: 'lowpass', f: 700 * r, f2: 2600 * r, glide: 0.9, q: 0.7, a: 0.15, hold: 0.5, d: 0.35, peak: 0.22 })
    },
  },
  ribbon: {
    dur: 0.6,
    gap: 0.1,
    perName: 3,
    fn(c, out, t, r) {
      noise(c, out, t, { f: jit(1200) * r, f2: jit(4200) * r, q: 2.5, a: 0.18, d: 0.4, peak: 0.25 })
      noise(c, out, t + 0.03, { f: 1800 * r, f2: 5000 * r, q: 2.5, a: 0.16, d: 0.38, peak: 0.12 })
    },
  },
  lid_pop: {
    dur: 0.5,
    gap: 0.2,
    perName: 2,
    fn(c, out, t, r) {
      tone(c, out, t, { f: jit(170) * r, f2: 70 * r, glide: 0.12, a: 0.003, d: 0.18, peak: 0.5 })
      tone(c, out, t + 0.01, { f: jit(520) * r, f2: 220 * r, glide: 0.06, a: 0.002, d: 0.06, peak: 0.18 })
      noise(c, out, t, { f: 900 * r, f2: 400 * r, q: 0.7, a: 0.01, d: 0.35, peak: 0.22 })
    },
  },
  candle_blow: {
    dur: 0.7,
    gap: 0.15,
    perName: 2,
    fn(c, out, t, r) {
      noise(c, out, t, { f: jit(1100) * r, f2: 600 * r, q: 0.6, a: 0.08, hold: 0.15, d: 0.4, peak: 0.28 })
      noise(c, out, t, { type: 'lowpass', f: 400 * r, q: 0.5, a: 0.08, hold: 0.1, d: 0.35, peak: 0.14 })
    },
  },
  flame_out: {
    dur: 0.35,
    gap: 0.06,
    perName: 4,
    fn(c, out, t, r) {
      noise(c, out, t, { type: 'lowpass', f: jit(700) * r, f2: 180 * r, q: 0.8, a: 0.01, d: 0.28, peak: 0.3 })
    },
  },
  cheer: {
    // Fanfare sáng (arpeggio trưởng + hợp âm ngân) thay cho tiếng đám đông.
    dur: 2.2,
    gap: 1,
    perName: 1,
    fn(c, out, t, r) {
      const f = jit(523.25, 0.01) * r
      ;[0, 4, 7, 12].forEach((n, i) => {
        tone(c, out, t + i * 0.09, { type: 'triangle', f: semi(f, n), a: 0.01, d: 0.5, peak: 0.13 })
        tone(c, out, t + i * 0.09, { f: semi(f, n + 12), a: 0.01, d: 0.3, peak: 0.04 })
      })
      for (const n of [0, 4, 7, 12, 16]) {
        tone(c, out, t + 0.38, { type: 'triangle', f: semi(f, n), detune: rnd(-6, 6), a: 0.03, hold: 0.3, d: 1.4, peak: 0.06 })
      }
      sparkleNotes(c, out, t + 0.45, r, { n: 4, base: 2093, peak: 0.05 })
    },
  },
  heartbeat: {
    dur: 0.8,
    gap: 0.4,
    perName: 2,
    fn(c, out, t, r) {
      tone(c, out, t, { f: 70 * r, f2: 42 * r, glide: 0.1, a: 0.01, d: 0.18, peak: 0.7 })
      tone(c, out, t + 0.26, { f: 64 * r, f2: 40 * r, glide: 0.1, a: 0.01, d: 0.2, peak: 0.5 })
    },
  },
  bloom: {
    dur: 3.2,
    gap: 0.8,
    perName: 2,
    fn(c, out, t, r) {
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.Q.value = 0.8
      lp.frequency.setValueAtTime(250, t)
      lp.frequency.exponentialRampToValueAtTime(1800, t + 1.2)
      lp.frequency.exponentialRampToValueAtTime(600, t + 3)
      lp.connect(envGain(c, out, t, { a: 0.9, hold: 0.3, d: 1.8, peak: 0.5 }))
      const f = jit(220, 0.01) * r
      for (const n of [0, 4, 7, 11]) {
        for (const det of [-7, 7]) {
          const o = c.createOscillator()
          o.type = 'sawtooth'
          o.frequency.value = semi(f, n)
          o.detune.value = det
          const g = c.createGain()
          g.gain.value = 0.05
          o.connect(g)
          g.connect(lp)
          o.start(t)
          o.stop(t + 3.1)
        }
      }
    },
  },
  snow_chime: {
    dur: 0.9,
    gap: 0.05,
    perName: 5,
    fn(c, out, t, r) {
      const f = semi(jit(1568, 0.01) * r, pick(PENTA) + (Math.random() < 0.3 ? 12 : 0))
      tone(c, out, t, { f, a: 0.002, d: rnd(0.5, 0.8), peak: 0.12 })
      tone(c, out, t, { f: f * 2, a: 0.002, d: 0.3, peak: 0.03 })
    },
  },
  lantern_whoosh: {
    dur: 1.9,
    gap: 0.3,
    perName: 2,
    fn(c, out, t, r) {
      noise(c, out, t, { type: 'lowpass', f: 200 * r, f2: 900 * r, glide: 1.3, q: 0.8, a: 0.5, hold: 0.3, d: 1, peak: 0.3 })
      tone(c, out, t, { f: 220 * r, f2: 330 * r, glide: 1.4, a: 0.6, d: 1, peak: 0.05 })
      tone(c, out, t, { type: 'triangle', f: 330 * r, f2: 495 * r, glide: 1.4, a: 0.6, d: 1, peak: 0.03 })
    },
  },
  balloon_pop: {
    dur: 0.3,
    gap: 0.04,
    perName: 5,
    fn(c, out, t, r) {
      noise(c, out, t, { type: 'highpass', f: jit(900, 0.2) * r, q: 0.5, a: 0.001, d: 0.09, peak: 0.55 })
      tone(c, out, t, { f: 180 * r, f2: 60, glide: 0.08, a: 0.001, d: 0.1, peak: 0.3 })
    },
  },
  balloon_rub: {
    dur: 0.45,
    gap: 0.25,
    perName: 2,
    fn(c, out, t, r) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = jit(420, 0.1) * r
      const lfo = c.createOscillator()
      lfo.frequency.value = rnd(11, 16)
      const depth = c.createGain()
      depth.gain.value = 30 * r
      lfo.connect(depth)
      depth.connect(o.frequency)
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 900 * r
      bp.Q.value = 4
      o.connect(bp)
      bp.connect(envGain(c, out, t, { a: 0.05, hold: 0.15, d: 0.15, peak: 0.06 }))
      o.start(t)
      lfo.start(t)
      o.stop(t + 0.4)
      lfo.stop(t + 0.4)
    },
  },
  coin: {
    dur: 0.9,
    gap: 0.08,
    perName: 4,
    fn(c, out, t, r) {
      tone(c, out, t, { f: 1975.5 * r, a: 0.002, d: 0.12, peak: 0.12 })
      tone(c, out, t + 0.07, { f: 2637 * r, a: 0.002, d: 0.6, peak: 0.12 })
      tone(c, out, t + 0.07, { type: 'triangle', f: 3951 * r, a: 0.002, d: 0.3, peak: 0.03 })
      for (let i = 0; i < 3; i += 1) tone(c, out, t + rnd(0.1, 0.35), { f: rnd(3000, 5000) * r, a: 0.001, d: 0.15, peak: 0.035 })
    },
  },
  magic: {
    dur: 1.5,
    gap: 0.3,
    perName: 2,
    fn(c, out, t, r) {
      const f = jit(784, 0.01) * r
      const steps = [0, 2, 4, 7, 9, 12, 14]
      steps.forEach((n, i) => {
        tone(c, out, t + i * 0.06, { f: semi(f, n), a: 0.004, d: 0.5, peak: 0.08 })
        tone(c, out, t + i * 0.06, { type: 'triangle', f: semi(f, n + 12), a: 0.004, d: 0.25, peak: 0.025 })
      })
      sparkleNotes(c, out, t + 0.42, r, { n: 4, base: 2637, peak: 0.045 })
    },
  },
  reveal: {
    dur: 3.6,
    gap: 1.5,
    perName: 1,
    fn(c, out, t, r) {
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(700, t)
      lp.frequency.exponentialRampToValueAtTime(2000, t + 0.8)
      lp.connect(envGain(c, out, t, { a: 0.7, hold: 0.4, d: 2.3, peak: 0.5 }))
      const f = jit(261.63, 0.01) * r
      for (const n of [-12, 0, 4, 7, 12]) {
        const o = c.createOscillator()
        o.type = n < 0 ? 'sine' : 'triangle'
        o.frequency.value = semi(f, n)
        o.detune.value = rnd(-5, 5)
        const g = c.createGain()
        g.gain.value = n < 0 ? 0.16 : 0.1
        o.connect(g)
        g.connect(lp)
        o.start(t)
        o.stop(t + 3.5)
      }
      sparkleNotes(c, out, t + 0.5, r, { n: 3, base: 2093, peak: 0.035, spread: 0.09 })
    },
  },
}

/* ---------- loop (âm nền) ----------
 * start(ctx, out, rate, keep) → hàm dọn timer (nếu có). Mọi nguồn chạy mãi phải qua keep() để stop được. */

function lfo(c, keep, freq, depth, target) {
  const o = c.createOscillator()
  o.frequency.value = freq
  const g = c.createGain()
  g.gain.value = depth
  o.connect(g)
  g.connect(target)
  o.start()
  keep(o)
}

function noiseSrc(c, keep) {
  const s = c.createBufferSource()
  s.buffer = engine.noise
  s.loop = true
  s.start(c.currentTime, Math.random() * 1.5)
  keep(s)
  return s
}

function filter(c, type, f, q = 0.7) {
  const fl = c.createBiquadFilter()
  fl.type = type
  fl.frequency.value = f
  fl.Q.value = q
  return fl
}

/** Noise → bandpass → gain điều biên (vuông ~20 Hz = tiếng phấn rít). Dùng cho chalk one-shot và loop. */
function chalkChain(c, out, r) {
  const s = c.createBufferSource()
  s.buffer = engine.noise
  s.loop = true
  const bp = filter(c, 'bandpass', jit(3200, 0.1) * r, 3)
  const am = c.createGain()
  am.gain.value = 0.55
  const mod = c.createOscillator()
  mod.type = 'square'
  mod.frequency.value = rnd(17, 26)
  const depth = c.createGain()
  depth.gain.value = 0.45
  mod.connect(depth)
  depth.connect(am.gain)
  const env = c.createGain()
  s.connect(bp)
  bp.connect(am)
  am.connect(env)
  env.connect(out)
  return {
    env,
    start(t) {
      s.start(t, Math.random() * 1.5)
      mod.start(t)
    },
    stop(t) {
      s.stop(t)
      mod.stop(t)
    },
  }
}

const LOOPS = {
  wind(c, out, r, keep) {
    const bp = filter(c, 'bandpass', 500 * r, 0.7)
    const lp = filter(c, 'lowpass', 1400 * r)
    const g = c.createGain()
    g.gain.value = 0.35
    noiseSrc(c, keep).connect(bp)
    bp.connect(lp)
    lp.connect(g)
    g.connect(out)
    lfo(c, keep, 0.13, 250 * r, bp.frequency)
    lfo(c, keep, 0.21, 0.15, g.gain)
  },
  rain(c, out, r, keep) {
    const hp = filter(c, 'highpass', 1000 * r)
    const lp = filter(c, 'lowpass', 7000)
    const g = c.createGain()
    g.gain.value = 0.16
    noiseSrc(c, keep).connect(hp)
    hp.connect(lp)
    lp.connect(g)
    g.connect(out)
    const body = filter(c, 'lowpass', 500 * r)
    const gb = c.createGain()
    gb.gain.value = 0.1
    noiseSrc(c, keep).connect(body)
    body.connect(gb)
    gb.connect(out)
    const id = setInterval(() => {
      if (Math.random() < 0.5 || c.state !== 'running') return
      tone(c, out, c.currentTime + Math.random() * 0.08, { f: rnd(2000, 4500) * r, f2: rnd(1200, 1800) * r, glide: 0.03, a: 0.001, d: 0.03, peak: rnd(0.02, 0.06) })
    }, 90)
    return () => clearInterval(id)
  },
  water_lap(c, out, r, keep) {
    const lp = filter(c, 'lowpass', 450 * r, 0.9)
    const g = c.createGain()
    g.gain.value = 0.22
    noiseSrc(c, keep).connect(lp)
    lp.connect(g)
    g.connect(out)
    lfo(c, keep, 0.22, 0.14, g.gain)
    lfo(c, keep, 0.09, 150 * r, lp.frequency)
    const id = setInterval(() => {
      if (Math.random() < 0.45 || c.state !== 'running') return
      noise(c, out, c.currentTime, { f: rnd(500, 700) * r, f2: 280 * r, q: 0.8, a: 0.3, d: 0.8, peak: 0.1 })
    }, 1800)
    return () => clearInterval(id)
  },
  chalk(c, out, r, keep) {
    const ch = chalkChain(c, out, r)
    ch.env.gain.value = 0.1
    ch.start(c.currentTime)
    keep(ch)
  },
}

function voiceOut(c, bus, volume, pan) {
  const g = c.createGain()
  g.gain.value = Math.min(2, Math.max(0, volume))
  if (pan && c.createStereoPanner) {
    const p = c.createStereoPanner()
    p.pan.value = Math.min(1, Math.max(-1, pan))
    g.connect(p)
    p.connect(bus)
  } else {
    g.connect(bus)
  }
  return g
}

const clampRate = (r) => Math.min(4, Math.max(0.25, Number(r) || 1))

function warnUnknown(name) {
  if (warned.has(name)) return
  warned.add(name)
  console.warn(`[sfx] không có âm thanh tên "${name}"`)
}

/** Low-level (stage dùng trực tiếp). Scene dùng useSfx().play để tôn trọng nút tắt âm. */
export function playSfx(name, { volume = 1, pan = 0, rate = 1, delay = 0 } = {}) {
  const c = engine.ctx
  if (!c || c.state === 'closed' || (typeof document !== 'undefined' && document.hidden) || !(volume > 0)) return
  const s = SOUNDS[name]
  if (!s) return warnUnknown(name)
  const wait = Math.max(0, Number(delay) || 0)
  // Gate theo thời điểm bắt đầu thật → các lần gọi có delay giãn nhau vẫn được phát.
  if (!engine.gate.acquire(name, c.currentTime + wait, s.dur, s)) return
  try {
    const out = voiceOut(c, engine.shots, volume, pan)
    s.fn(c, out, c.currentTime + wait + 0.005, clampRate(rate) * jit(1, 0.03), volume)
    setTimeout(() => out.disconnect(), (wait + s.dur + 0.5) * 1000)
  } catch (err) {
    console.warn('[sfx] lỗi phát', name, err)
  }
}

const noop = () => {}

/** Low-level. Trả hàm stop() (fade 0.3 s, gọi nhiều lần không sao). */
export function loopSfx(name, { volume = 1, pan = 0, rate = 1, delay = 0 } = {}) {
  const c = engine.ctx
  if (!c || c.state === 'closed' || !(volume > 0)) return noop
  const start = LOOPS[name]
  if (!start) {
    warnUnknown(name)
    return noop
  }
  if (engine.loopCount >= MAX_LOOPS) return noop
  try {
    const out = voiceOut(c, engine.loops, 1, pan)
    const t0 = c.currentTime + Math.max(0, Number(delay) || 0)
    out.gain.setValueAtTime(0.0001, c.currentTime)
    out.gain.setValueAtTime(0.0001, t0)
    out.gain.linearRampToValueAtTime(Math.min(2, volume), t0 + 1.2)
    const nodes = []
    const cleanup = start(c, out, clampRate(rate), (n) => nodes.push(n))
    engine.loopCount += 1
    let stopped = false
    return () => {
      if (stopped) return
      stopped = true
      engine.loopCount -= 1
      const now = c.currentTime
      out.gain.cancelScheduledValues(now)
      out.gain.setValueAtTime(out.gain.value, now)
      out.gain.linearRampToValueAtTime(0, now + 0.3)
      setTimeout(() => {
        cleanup?.()
        for (const n of nodes) {
          try {
            n.stop()
          } catch {
            /* đã dừng */
          }
        }
        out.disconnect()
      }, 400)
    }
  } catch (err) {
    console.warn('[sfx] lỗi loop', name, err)
    return noop
  }
}

/** Tên hợp lệ (README + test kiểm). */
export const SFX_NAMES = Object.keys(SOUNDS)
export const SFX_LOOP_NAMES = Object.keys(LOOPS)

/* ------------------------------------------------------------------ */
/* React API                                                           */
/* ------------------------------------------------------------------ */

const SILENT = Object.freeze({ play: noop, loop: () => noop, setMasterVolume, enabled: false })
const SfxContext = createContext(SILENT)

/**
 * Bọc scene. `enabled=false` (preview / người xem tắt) → mọi lời gọi là no-op, loop đang chạy dừng.
 * `duck` = nhạc nền đang phát → hạ SFX xuống dưới nhạc. Không render gì thêm.
 */
export function SfxProvider({ enabled = true, duck = false, children }) {
  const [ready, setReady] = useState(engine.unlocked)
  useEffect(() => {
    if (engine.unlocked) {
      setReady(true)
      return undefined
    }
    const fn = () => setReady(true)
    unlockListeners.add(fn)
    return () => unlockListeners.delete(fn)
  }, [])

  const on = Boolean(enabled) && ready
  const loops = useRef(new Set())
  const api = useMemo(() => {
    if (!on) return SILENT
    return {
      enabled: true,
      play: playSfx,
      loop(name, opts) {
        const stop = loopSfx(name, opts)
        const tracked = () => {
          loops.current.delete(tracked)
          stop()
        }
        loops.current.add(tracked)
        return tracked
      },
      setMasterVolume,
    }
  }, [on])

  useEffect(() => {
    const set = loops.current
    return () => [...set].forEach((stop) => stop())
  }, [on])

  useEffect(() => {
    if (enabled) setDuck(duck)
  }, [duck, enabled])

  return createElement(SfxContext.Provider, { value: api }, children)
}

/** `{ play(name, opts?), loop(name, opts?) => stop, setMasterVolume(v), enabled }` — luôn an toàn để gọi. */
export function useSfx() {
  return useContext(SfxContext)
}

/**
 * Chạy loop `name` khi `active` (và âm thanh đang bật); tự dừng khi inactive / unmount / bị tắt.
 * opts đọc như giá trị tĩnh: đổi volume/pan/rate → loop khởi động lại.
 */
export function useSfxLoop(name, active, opts) {
  const { loop, enabled } = useSfx()
  const volume = opts?.volume ?? 1
  const pan = opts?.pan ?? 0
  const rate = opts?.rate ?? 1
  useEffect(() => {
    if (!active || !enabled) return undefined
    return loop(name, { volume, pan, rate })
  }, [loop, enabled, active, name, volume, pan, rate])
}
