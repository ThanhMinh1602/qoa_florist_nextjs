import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildOrderMessage,
  buildOrderMessageShort,
  clampQuantity,
  isProductInStock,
  pushRecent,
  suggestCategoriesForOccasion,
} from '../src/legacy-web/features/shop/shopUtils.js'

test('isProductInStock: không có màu thì còn hàng, hết mọi màu thì hết', () => {
  assert.equal(isProductInStock({ colors: [] }), true)
  assert.equal(isProductInStock({}), true)
  assert.equal(isProductInStock({ colors: [{ inStock: false }, { inStock: true }] }), true)
  assert.equal(isProductInStock({ colors: [{ inStock: false }, { inStock: false }] }), false)
})

test('clampQuantity giữ trong 1..99', () => {
  assert.equal(clampQuantity(0), 1)
  assert.equal(clampQuantity('abc'), 1)
  assert.equal(clampQuantity(250), 99)
  assert.equal(clampQuantity(3.7), 3)
})

test('tin đặt hàng có sản phẩm, màu, số lượng, link', () => {
  const product = { name: 'Bó hồng đỏ', code: 'H01', price: 350000 }
  const url = 'https://qoa.vn/shop/product/p1'
  const full = buildOrderMessage({ product, color: { name: 'Đỏ', hex: '#c00' }, quantity: 2, url, withCard: true })
  assert.match(full, /Bó hồng đỏ/)
  assert.match(full, /Số lượng: 2/)
  assert.match(full, /Màu: Đỏ #c00/)
  assert.match(full, /thiệp QR 3D/)
  assert.ok(full.includes(url))
})

test('tin ngắn luôn giữ link ở cuối và không vượt 280 ký tự', () => {
  const product = { name: 'Bó hoa '.repeat(40), code: 'H01', price: 350000 }
  const url = 'https://qoa.vn/shop/product/p1'
  const short = buildOrderMessageShort({ product, color: { name: 'Đỏ' }, quantity: 3, url, withCard: true })
  assert.ok(short.length <= 280, `dài ${short.length}`)
  assert.ok(short.endsWith(url))
})

test('gợi ý danh mục theo dịp khớp không dấu và nguyên từ cho từ ngắn', () => {
  const categories = [
    { id: 'a', name: 'Hoa Sinh Nhật' },
    { id: 'b', name: 'Hoa Hồng' },
    { id: 'c', name: 'Hoa tặng Cha Mẹ' },
    { id: 'd', name: 'Hoa Tetra' },
  ]
  assert.deepEqual(suggestCategoriesForOccasion('sinh_nhat', categories).map((c) => c.id), ['a'])
  assert.deepEqual(suggestCategoriesForOccasion('tinh_yeu', categories).map((c) => c.id), ['b'])
  assert.deepEqual(suggestCategoriesForOccasion('me_cha', categories).map((c) => c.id), ['c'])
  assert.deepEqual(suggestCategoriesForOccasion('tet', categories), [])
  assert.ok(suggestCategoriesForOccasion('khong_co', categories).length === 0)
})

test('pushRecent đưa lên đầu, bỏ trùng, giới hạn độ dài', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(pushRecent(list, { id: 'b' }).map((x) => x.id), ['b', 'a', 'c'])
  assert.equal(pushRecent(list, { id: 'z' }, 3).length, 3)
})
