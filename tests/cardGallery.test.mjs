import test from 'node:test'
import assert from 'node:assert/strict'
import {
  LIMITS,
  SAMPLE_RECIPIENT,
  buildOrderMessage,
  buildOrderMessageShort,
  buildPreviewProps,
  clampText,
  resolveGalleryTheme,
  stepEffect,
  stripDiacritics,
} from '../src/legacy-web/features/custom/cardGallery.js'
import { OCCASIONS } from '../src/legacy-web/constants/occasions.js'

test('resolveGalleryTheme: param hợp lệ, effect lạ, chỉ có effect, rỗng', () => {
  assert.deepEqual(resolveGalleryTheme('tet', 'lanterns'), { occasionId: 'tet', effectId: 'lanterns' })
  assert.deepEqual(resolveGalleryTheme('tet', 'cake'), { occasionId: 'tet', effectId: 'tet_blossoms' })
  assert.deepEqual(resolveGalleryTheme(null, 'chalkboard'), { occasionId: 'nha_giao', effectId: 'chalkboard' })
  assert.deepEqual(resolveGalleryTheme('xyz', 'xyz'), { occasionId: OCCASIONS[0].id, effectId: OCCASIONS[0].effects[0] })
})

test('stepEffect vòng tròn trong dịp', () => {
  const { id, effects } = OCCASIONS.find((o) => o.id === 'tot_nghiep')
  assert.equal(stepEffect(id, effects.at(-1), 1), effects[0])
  assert.equal(stepEffect(id, effects[0], -1), effects.at(-1))
})

test('clampText cắt theo ký tự, tên một dòng', () => {
  assert.equal(clampText('a'.repeat(40), LIMITS.recipientName).length, LIMITS.recipientName)
  assert.equal(clampText('  Mai\n  Anh', 24, { singleLine: true }), 'Mai Anh')
  assert.equal(Array.from(clampText('😀'.repeat(30), 5)).length, 5)
})

test('buildPreviewProps điền tên mẫu + lời chúc theo dịp khi trống', () => {
  const props = buildPreviewProps({ occasionId: 'tet', effectId: 'fireworks' }, {})
  assert.equal(props.recipientName, SAMPLE_RECIPIENT)
  assert.ok(props.message.length > 0)
  assert.equal(props.headline, 'Chúc mừng năm mới')
})

test('tin nhắn đặt hoa có dịp + hiệu ứng + tên; bản ngắn một dòng', () => {
  const theme = { occasionId: 'sinh_nhat', effectId: 'cake' }
  const typed = { recipientName: 'Lan', senderName: 'Minh', message: 'Vui nhé' }
  const full = buildOrderMessage(theme, typed)
  assert.match(full, /Sinh nhật/)
  assert.match(full, /Người nhận: Lan/)
  const short = buildOrderMessageShort(theme, typed)
  assert.ok(!short.includes('\n'))
  assert.match(short, /gửi Lan, từ Minh/)
  assert.equal(stripDiacritics('Đặt hoa sinh nhật'), 'Dat hoa sinh nhat')
})
