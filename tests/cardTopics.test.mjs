import test from 'node:test'
import assert from 'node:assert/strict'
import { SCENE_TOPIC_IDS, validateTopicPayload } from '../src/legacy-api/utils/cardPayload.js'
import { TOPICS } from '../src/legacy-web/constants/topics.js'
import { TOPIC_QR_FORMS } from '../src/legacy-web/constants/topicQrForms.js'
import { SCENES } from '../src/legacy-web/features/greeting/stage/sceneRegistry.js'

test('scene 3D khai báo khớp: registry ↔ backend ↔ form ↔ topics', () => {
  const registry = Object.keys(SCENES).sort()
  assert.deepEqual([...SCENE_TOPIC_IDS].sort(), registry)
  assert.deepEqual(
    Object.keys(TOPIC_QR_FORMS).filter((id) => TOPIC_QR_FORMS[id].scene).sort(),
    registry,
  )
  for (const id of registry) {
    const topic = TOPICS.find((t) => t.id === id)
    assert.ok(topic?.available && topic.effect === '3d' && topic.accent && topic.thumb, id)
  }
})

test('scene topic: cần label + người nhận + lời chúc; giữ messages/keywords/music', () => {
  assert.equal(validateTopicPayload('rose_bloom', { recipientName: 'Mai', message: 'x' }).ok, false)
  assert.equal(validateTopicPayload('rose_bloom', { label: 'a', message: 'x' }).ok, false)
  assert.equal(validateTopicPayload('rose_bloom', { label: 'a', recipientName: 'Mai' }).ok, false)

  const r = validateTopicPayload('starry_sky', {
    label: ' QR Mai ',
    recipientName: ' Mai ',
    senderName: ' Minh ',
    message: ' Chúc ',
    messages: 'câu 1\n\ncâu 2',
    keywords: '[Đà Lạt][]',
    music: ' Tìm em ',
  })
  assert.equal(r.ok, true)
  assert.equal(r.label, 'QR Mai')
  assert.deepEqual(r.fields, {
    senderName: 'Minh',
    recipientName: 'Mai',
    message: 'Chúc',
    keywords: ['Đà Lạt'],
    messages: ['câu 1', 'câu 2'],
    music: 'Tìm em',
  })
})

test('scene topic: quá 10 lời nhắn bị từ chối', () => {
  const messages = Array.from({ length: 11 }, (_, i) => `m${i}`)
  const r = validateTopicPayload('petal_rain', { label: 'a', recipientName: 'b', message: 'c', messages })
  assert.equal(r.ok, false)
})

test('birthday & galaxy giữ hành vi cũ', () => {
  const b = validateTopicPayload('birthday', {
    label: 'a', recipientName: 'b', message: 'c', messages: ['x'], music: 'y',
  })
  assert.deepEqual(b.fields, { senderName: '', recipientName: 'b', message: 'c', keywords: [], messages: [], music: '' })
  assert.equal(validateTopicPayload('birthday', { label: 'a', recipientName: 'b' }).ok, false)

  const g = validateTopicPayload('galaxy_love', { label: 'Lan', keywords: '[A]', messages: '[m1][m2]' })
  assert.deepEqual(g.fields, {
    senderName: '', recipientName: 'Lan', message: 'm1\nm2', keywords: ['A'], messages: ['m1', 'm2'], music: '',
  })
  assert.equal(validateTopicPayload('galaxy_love', { label: 'Lan', messages: '[m]' }).ok, false)
})
