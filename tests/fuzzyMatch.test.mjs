import test from 'node:test'
import assert from 'node:assert/strict'
import { fuzzyScore, normalizeVi, rankFuzzy } from '../src/legacy-web/components/ui/fuzzy.js'

test('normalizeVi strips Vietnamese diacritics and đ', () => {
  assert.equal(normalizeVi('Sổ Đơn Tháng'), 'so don thang')
  assert.equal(normalizeVi('  Nhập file VTP '), 'nhap file vtp')
})

test('fuzzyScore: every token must match', () => {
  assert.equal(fuzzyScore('so quy xyz', 'Sổ quỹ'), null)
  assert.notEqual(fuzzyScore('so quy', 'Sổ quỹ'), null)
  assert.equal(fuzzyScore('', 'anything'), 0)
})

test('fuzzyScore: prefix > word start > substring > subsequence', () => {
  const prefix = fuzzyScore('don', 'Đơn hàng')
  const wordStart = fuzzyScore('don', 'Sổ đơn tháng')
  const subsequence = fuzzyScore('sdt', 'Sổ đơn tháng')
  assert.ok(prefix > wordStart)
  assert.ok(wordStart > subsequence)
  assert.ok(subsequence > 0)
  assert.equal(fuzzyScore('zq', 'Sổ đơn tháng'), null)
})

test('fuzzyScore matches keywords but weights label higher', () => {
  const byLabel = fuzzyScore('vtp', ['Nhập file VTP'])
  const byKeyword = fuzzyScore('vtp', ['Nhập trạng thái giao', 'vtp viettel'])
  assert.ok(byKeyword !== null && byLabel > byKeyword)
})

test('rankFuzzy keeps order for empty query and ranks otherwise', () => {
  const items = [{ label: 'Đơn đã xoá' }, { label: 'Sổ đơn tháng' }, { label: 'Sổ quỹ' }]
  assert.deepEqual(rankFuzzy('', items, (i) => [i.label]), items)
  assert.deepEqual(rankFuzzy('so', items, (i) => [i.label]).map((i) => i.label), ['Sổ quỹ', 'Sổ đơn tháng'])
})

test('fuzzyScore only matches at word starts (no false hits after stripping diacritics)', () => {
  assert.equal(fuzzyScore('hồng', 'Hướng dẫn'), null)
  assert.equal(fuzzyScore('hong', 'Hệ thống'), null)
  assert.notEqual(fuzzyScore('hồng', 'Hoa hồng Ecuador'), null)
  assert.notEqual(fuzzyScore('1204', 'QOA-1204'), null)
  assert.notEqual(fuzzyScore('204', 'QOA1204'), null)
})
