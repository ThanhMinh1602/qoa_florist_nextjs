import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EFFECT_IDS,
  LEGACY_TOPICS as API_LEGACY_TOPICS,
  OCCASION_EFFECTS,
  SCENE_TOPIC_IDS,
  topicIdsForFilter,
  validateTopicPayload,
} from '../src/legacy-api/utils/cardPayload.js'
import { EFFECTS, STAGE_CARD_STYLES, STAGE_INTROS, getEffectById } from '../src/legacy-web/constants/effects.js'
import { LEGACY_TOPICS, OCCASIONS, resolveCardTheme } from '../src/legacy-web/constants/occasions.js'
import { TOPIC_QR_FORMS, carryFormValues, getCardQrForm, getEmptyFormValues } from '../src/legacy-web/constants/topicQrForms.js'
import { SCENES } from '../src/legacy-web/features/greeting/stage/sceneRegistry.js'

const sorted = (list) => [...list].sort()

test('mọi hiệu ứng của dịp có trong registry; registry đều được dùng', () => {
  for (const occasion of OCCASIONS) {
    assert.ok(occasion.effects.length >= 2 && new Set(occasion.effects).size === occasion.effects.length, occasion.id)
    assert.ok(occasion.name && occasion.icon && occasion.accent && occasion.thumb && occasion.defaultMessage && occasion.headline, occasion.id)
    for (const id of occasion.effects) assert.ok(getEffectById(id), `${occasion.id} → ${id}`)
  }
  const used = new Set(OCCASIONS.flatMap((o) => o.effects))
  assert.deepEqual(sorted(EFFECTS.map((e) => e.id)), sorted(used))
})

test('hiệu ứng: stage ↔ sceneRegistry, còn lại có màn riêng; mỗi hiệu ứng có form', () => {
  const stage = EFFECTS.filter((e) => e.renderer === 'stage').map((e) => e.id)
  assert.deepEqual(sorted(stage), sorted(Object.keys(SCENES)))
  for (const e of EFFECTS) {
    assert.ok(['stage', 'galaxy', 'particles'].includes(e.renderer), e.id)
    assert.ok(e.name && e.icon && e.accent && e.thumb, e.id)
    assert.ok(TOPIC_QR_FORMS[e.id], `form ${e.id}`)
    assert.equal(Boolean(TOPIC_QR_FORMS[e.id].scene), e.renderer === 'stage', `form.scene ${e.id}`)
  }
  assert.deepEqual(sorted(Object.keys(TOPIC_QR_FORMS)), sorted(EFFECTS.map((e) => e.id)))
})

test('stage: intro + kiểu thẻ hợp lệ; trong một dịp không hiệu ứng nào trùng cả cặp', () => {
  for (const e of EFFECTS.filter((x) => x.renderer === 'stage')) {
    assert.ok(STAGE_INTROS.includes(e.intro), `intro ${e.id}`)
    assert.ok(STAGE_CARD_STYLES.includes(e.cardStyle), `cardStyle ${e.id}`)
  }
  for (const occasion of OCCASIONS) {
    const looks = occasion.effects
      .map(getEffectById)
      .filter((e) => e.renderer === 'stage')
      .map((e) => `${e.intro}+${e.cardStyle}`)
    assert.equal(new Set(looks).size, looks.length, `${occasion.id}: ${looks.join(', ')}`)
  }
})

test('backend whitelist khớp frontend', () => {
  assert.deepEqual(
    OCCASION_EFFECTS,
    Object.fromEntries(OCCASIONS.map((o) => [o.id, o.effects])),
  )
  assert.deepEqual(API_LEGACY_TOPICS, LEGACY_TOPICS)
  assert.deepEqual(sorted(EFFECT_IDS), sorted(EFFECTS.map((e) => e.id)))
  assert.deepEqual(sorted(SCENE_TOPIC_IDS), sorted(Object.keys(SCENES)))
})

test('thiệp cũ (không effectId) giải ra đúng dịp + hiệu ứng, không tiêu đề', () => {
  for (const [topicId, [occasionId, effectId]] of Object.entries(LEGACY_TOPICS)) {
    const theme = resolveCardTheme({ topicId })
    assert.equal(theme.occasion?.id, occasionId, topicId)
    assert.equal(theme.effectId, effectId, topicId)
    assert.equal(theme.headline, '')
    assert.ok(getEffectById(effectId) && getCardQrForm({ topicId }), topicId)
    // trước đây birthday → BirthdayScreen, galaxy_love → Galaxy, còn lại → scene cùng id
    if (topicId === 'birthday') assert.equal(effectId, 'birthday_particles')
    else assert.equal(effectId, topicId)
  }
  assert.equal(resolveCardTheme({ topicId: 'tet', effectId: 'fireworks', headline: ' Xuân ' }).headline, 'Xuân')
  assert.equal(resolveCardTheme({ topicId: 'tet' }).effectId, 'tet_blossoms')
  assert.equal(resolveCardTheme({}).effectId, 'birthday_particles')
})

test('backend: dịp/hiệu ứng hợp lệ, lọc dịp gồm topicId cũ', () => {
  const base = { label: 'a', recipientName: 'b', message: 'c' }
  assert.equal(validateTopicPayload('valentine', base).ok, false)
  assert.equal(validateTopicPayload('tet', { ...base, effectId: 'nope' }).ok, false)
  assert.equal(validateTopicPayload('tet', { ...base, effectId: 'cake' }).ok, false)
  const r = validateTopicPayload('tet', { ...base, effectId: 'fireworks', headline: ' Chúc mừng năm mới ' })
  assert.equal(r.ok, true)
  assert.equal(r.fields.effectId, 'fireworks')
  assert.equal(r.fields.headline, 'Chúc mừng năm mới')
  assert.equal(validateTopicPayload('tet', { ...base, effectId: 'fireworks', headline: 'x'.repeat(61) }).ok, false)
  assert.equal(validateTopicPayload('tet', base).fields.effectId, 'tet_blossoms')
  // hiệu ứng quyết định trường bắt buộc
  assert.equal(validateTopicPayload('tinh_yeu', { label: 'Lan', effectId: 'galaxy_love', keywords: '[A]', messages: '[m]' }).ok, true)
  assert.equal(validateTopicPayload('tinh_yeu', { ...base, effectId: 'galaxy_love' }).ok, false)
  assert.deepEqual(sorted(topicIdsForFilter('sinh_nhat')), sorted(['sinh_nhat', 'birthday', 'giftbox', 'cake']))
  assert.deepEqual(topicIdsForFilter('tet'), ['tet'])
})

test('form: mặc định theo dịp, đổi hiệu ứng giữ chữ đã gõ', () => {
  const v = getEmptyFormValues('fireworks', 'tot_nghiep')
  assert.equal(v.headline, 'Chúc mừng tốt nghiệp')
  assert.equal(v.message, OCCASIONS.find((o) => o.id === 'tot_nghiep').defaultMessage)
  assert.equal(getEmptyFormValues('lanterns', 'tet').headline, 'Đón xuân an lành')

  const typed = { ...v, recipientName: 'Mai', message: 'Lời riêng' }
  const next = carryFormValues(typed, { occasionId: 'tot_nghiep', effectId: 'fireworks' }, { occasionId: 'tet', effectId: 'tet_blossoms' })
  assert.equal(next.recipientName, 'Mai')
  assert.equal(next.message, 'Lời riêng')
  assert.equal(next.headline, 'Chúc mừng năm mới')
  const untouched = carryFormValues(v, { occasionId: 'tot_nghiep', effectId: 'fireworks' }, { occasionId: 'tet', effectId: 'fireworks' })
  assert.equal(untouched.message, OCCASIONS.find((o) => o.id === 'tet').defaultMessage)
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
    effectId: 'starry_sky',
    headline: '',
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
  assert.deepEqual(b.fields, { effectId: 'birthday_particles', headline: '', senderName: '', recipientName: 'b', message: 'c', keywords: [], messages: [], music: '' })
  assert.equal(validateTopicPayload('birthday', { label: 'a', recipientName: 'b' }).ok, false)

  const g = validateTopicPayload('galaxy_love', { label: 'Lan', keywords: '[A]', messages: '[m1][m2]' })
  assert.deepEqual(g.fields, {
    effectId: 'galaxy_love', headline: '', senderName: '', recipientName: 'Lan', message: 'm1\nm2', keywords: ['A'], messages: ['m1', 'm2'], music: '',
  })
  assert.equal(validateTopicPayload('galaxy_love', { label: 'Lan', messages: '[m]' }).ok, false)
})
