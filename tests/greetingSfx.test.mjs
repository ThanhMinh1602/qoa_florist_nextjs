import test from 'node:test'
import assert from 'node:assert/strict'

// Fake Web Audio tối thiểu: bắt lỗi gõ sai node/param và giá trị mà trình duyệt thật sẽ throw.
function param() {
  const check = (v) => assert.ok(Number.isFinite(v), `giá trị param không hữu hạn: ${v}`)
  return {
    value: 1,
    setValueAtTime: (v, t) => (check(v), check(t)),
    linearRampToValueAtTime: (v, t) => (check(v), check(t)),
    exponentialRampToValueAtTime: (v, t) => (check(v), check(t), assert.ok(v > 0, `exp ramp về ${v}`)),
    setTargetAtTime: (v, t) => (check(v), check(t)),
    cancelScheduledValues: () => {},
  }
}
const PARAMS = ['gain', 'frequency', 'detune', 'Q', 'pan', 'threshold', 'knee', 'ratio', 'attack', 'release']
function node() {
  const n = { connect: (d) => d, disconnect() {}, start() {}, stop() {} }
  for (const k of PARAMS) n[k] = param()
  return n
}
class FakeCtx {
  constructor() {
    FakeCtx.last = this
  }

  currentTime = 0
  state = 'running'
  sampleRate = 8000
  destination = node()
  gains = 0
  createGain = () => ((this.gains += 1), node())
  createOscillator = node
  createBiquadFilter = node
  createBufferSource = node
  createStereoPanner = node
  createDynamicsCompressor = node
  createBuffer = (ch, len) => ({ getChannelData: () => new Float32Array(len) })
  resume = async () => {}
  suspend = async () => {}
}
globalThis.window = { AudioContext: FakeCtx }
globalThis.document = { hidden: false, addEventListener() {} }

const { createVoiceGate, unlockSfx, playSfx, loopSfx, SFX_NAMES, SFX_LOOP_NAMES } = await import(
  '../src/legacy-web/features/greeting/stage/sfx.js'
)

test('voice gate: rate limit theo tên, giới hạn cùng tên và tổng voice', () => {
  const g = createVoiceGate({ maxVoices: 3 })
  assert.ok(g.acquire('pop', 0, 1, { gap: 0.1 }))
  assert.ok(!g.acquire('pop', 0.05, 1, { gap: 0.1 })) // quá dày
  assert.ok(g.acquire('pop', 0.1, 1, { gap: 0.1, perName: 2 }))
  assert.ok(!g.acquire('pop', 0.3, 1, { gap: 0.1, perName: 2 })) // đủ 2 voice pop
  assert.ok(g.acquire('chime', 0.3, 1))
  assert.ok(!g.acquire('bell', 0.3, 1)) // đủ 3 voice tổng
  assert.equal(g.active, 3)
  assert.ok(g.acquire('bell', 1.05, 1)) // pop đầu đã tắt
})

test('thư viện đủ tên theo hợp đồng README', () => {
  const required = 'whoosh pop sparkle chime bell firework_launch firework_burst crackle firecracker rain_stop thunder_soft paper_flap chalk unroll ribbon lid_pop candle_blow flame_out cheer heartbeat bloom snow_chime lantern_whoosh balloon_pop balloon_rub coin magic reveal'.split(' ')
  for (const n of required) assert.ok(SFX_NAMES.includes(n), n)
  for (const n of ['wind', 'rain', 'water_lap', 'chalk']) assert.ok(SFX_LOOP_NAMES.includes(n), n)
})

test('mọi âm phát/loop không lỗi với opts biên', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
  const warn = t.mock.method(console, 'warn', () => {})
  playSfx('pop') // chưa unlock → no-op
  unlockSfx()
  for (const name of SFX_NAMES) {
    for (const opts of [{}, { volume: 0.2, pan: -1, rate: 0.5, delay: 0.3 }, { volume: 1, pan: 1, rate: 3 }]) {
      FakeCtx.last.currentTime += 5 // qua rate limit + voice cũ đã tắt
      const before = FakeCtx.last.gains
      playSfx(name, opts)
      assert.ok(FakeCtx.last.gains > before, `${name} không phát`)
    }
  }
  for (const name of SFX_LOOP_NAMES) {
    const stop = loopSfx(name, { volume: 0.5, pan: 0.3 })
    t.mock.timers.tick(4000)
    stop()
    stop()
    t.mock.timers.tick(500)
  }
  assert.equal(warn.mock.callCount(), 0, warn.mock.calls.map((c) => c.arguments.join(' ')).join('\n'))
  t.mock.timers.tick(10000)
})
