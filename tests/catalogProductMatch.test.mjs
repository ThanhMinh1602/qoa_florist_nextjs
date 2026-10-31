import test from 'node:test'
import assert from 'node:assert/strict'
import {
  findCatalogProduct,
  linkOrderItemsToCatalog,
  resolveOrderItemCatalog,
} from '../src/lib/catalog-product-match.js'
import { buildInventoryOverview } from '../src/lib/inventory-overview.js'

const catalog = [
  {
    id: 'p1',
    name: 'Hộp hồng',
    code: 'H1',
    sellPrice: 350000,
    costPrice: 200000,
    colors: [{ name: 'Hồng', stock: 2, hex: '#f66' }, { name: 'Trắng', stock: 1, hex: '#fff' }],
  },
  {
    id: 'p2',
    name: 'Bó tulip',
    sellPrice: 250000,
    costPrice: 120000,
    colors: [],
  },
]

test('khớp tên catalog dù thiếu productId', () => {
  const resolved = resolveOrderItemCatalog({ productName: 'hop hong', color: 'hong' }, catalog)
  assert.equal(resolved.productId, 'p1')
  assert.equal(resolved.productName, 'Hộp hồng')
  assert.equal(resolved.color, 'Hồng')
  assert.equal(resolved.linked, true)
})

test('linkOrderItemsToCatalog gắn id và giữ giá người dùng đã nhập', () => {
  const [item] = linkOrderItemsToCatalog(
    [{ productId: '', productName: 'Hộp hồng', quantity: 2, unitPrice: 399000, unitCost: 0, color: 'trang' }],
    catalog,
  )
  assert.equal(item.productId, 'p1')
  assert.equal(item.color, 'Trắng')
  assert.equal(item.unitPrice, 399000)
  assert.equal(item.unitCost, 200000)
})

test('findCatalogProduct nhận mã sản phẩm', () => {
  assert.equal(findCatalogProduct(catalog, 'H1')?.id, 'p1')
})

test('inventory gom nhu cầu thiếu productId vào đúng dòng catalog', () => {
  const result = buildInventoryOverview(catalog, [
    {
      id: 'o1',
      status: 'pending',
      shippingStatus: 'pending',
      shipDate: '2026-10-24',
      items: [{ productId: '', productName: 'Hộp hồng', color: 'hong', quantity: 3 }],
    },
  ], new Date('2026-10-24T08:00:00+07:00'))

  const row = result.rows.find((item) => item.productId === 'p1' && item.color === 'Hồng')
  assert.ok(row)
  assert.equal(row.demand, 3)
  assert.equal(row.needToMake, 1)
  assert.equal(result.rows.some((item) => item.custom), false)
})
