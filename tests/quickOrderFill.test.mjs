import test from 'node:test'
import assert from 'node:assert/strict'
import { parseQuickOrderFill } from '../src/legacy-web/utils/quickOrderFill.js'
import { resolveAiCatalog } from '../src/lib/quick-order-ai.js'

const catalog = {
  products: [{ id: 'p1', name: 'Bó hoa hồng đỏ', sellPrice: 350000, costPrice: 200000 }],
  accessories: [{ id: 'a1', name: 'Thiệp viết tay', price: 15000 }],
}

test('điền nhanh liên kết sản phẩm và thiệp có trong danh mục', () => {
  const result = parseQuickOrderFill(
    'Tên: Minh\nSản phẩm: Bó hoa hồng đỏ - SL: 2\nYêu cầu thêm: Thiệp viết tay',
    catalog.products,
    catalog.accessories,
    2026,
  )
  assert.deepEqual(result.errors, [])
  assert.equal(result.items[0].productId, 'p1')
  assert.equal(result.items[0].quantity, 2)
  assert.equal(result.money.addOnItems[0].accessoryId, 'a1')
})

test('giá nhập tay không cho phép tên ngoài danh mục', () => {
  const result = parseQuickOrderFill(
    'Tên: Minh\nSản phẩm: Hoa lạ - Giá: 50000\nYêu cầu thêm: Thiệp lạ - Giá: 10000',
    catalog.products,
    catalog.accessories,
    2026,
  )
  assert.equal(result.errors.length, 2)
  assert.equal(result.items.length, 0)
  assert.equal(result.money.addOnItems, undefined)
})

test('AI không thể dùng catalogProductId bịa hoặc thay tên ngoài danh mục', () => {
  const result = resolveAiCatalog({
    products: [{ sourceName: 'Hoa lạ', name: 'Hoa lạ', catalogProductId: 'p1' }],
    addOns: [{ sourceName: 'Thiệp lạ', name: 'Thiệp lạ', catalogAccessoryId: 'a1' }],
  }, 'Hoa lạ và Thiệp lạ', catalog)
  assert.equal(result.errors.length, 2)
})
