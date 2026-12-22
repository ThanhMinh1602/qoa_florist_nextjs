import test from 'node:test'
import assert from 'node:assert/strict'
import {
  constellationFromPoints,
  makePetalGeometry,
} from '../src/legacy-web/features/greeting/stage/three-utils.js'

test('chòm sao: mỗi nét liền thành một cây, điểm lẻ bị bỏ, cạnh ngắn', () => {
  const pts = []
  for (let i = 0; i < 300; i += 1) pts.push(i / 100, 0, 0) // nét 1: x 0..3
  for (let i = 0; i < 300; i += 1) pts.push(5 + i / 100, 1, 0) // nét 2: x 5..8
  pts.push(10, 10, 0) // nhiễu
  const { stars, edges } = constellationFromPoints(new Float32Array(pts), { cell: 0.4 })
  const n = stars.length / 3
  assert.equal(edges.length, n - 2) // 2 cây
  for (const [a, b] of edges) {
    assert.ok(Math.hypot(stars[a * 3] - stars[b * 3], stars[a * 3 + 1] - stars[b * 3 + 1]) <= 0.4 * 1.75)
  }
  // Vẽ trái → phải: cạnh đầu thuộc nét 1
  assert.ok(stars[edges[0][0] * 3] < 1)
})

test('cánh hoa có morph nở và không NaN', () => {
  const g = makePetalGeometry({ cup: 0.9, openCup: 0.4, openCurl: 0.6, colors: ['#300', '#e11d48', '#fde'] })
  assert.equal(g.morphAttributes.position.length, 1)
  assert.equal(g.morphAttributes.normal[0].count, g.attributes.position.count)
  assert.ok(![...g.attributes.position.array, ...g.morphAttributes.position[0].array].some(Number.isNaN))
})
