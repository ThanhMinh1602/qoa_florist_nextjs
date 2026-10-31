import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInventoryOverview } from '../src/lib/inventory-overview.js'

test('Ưu tiên: thiếu hàng ship hôm nay > mai > sau; đủ hàng không ưu tiên', () => {
  const products = [
    {
      id: 'p1',
      name: 'Hộp hồng',
      code: 'H1',
      stock: 1,
      colors: [{ name: 'hồng', stock: 1, hex: '#f00' }],
    },
    {
      id: 'p2',
      name: 'Bó tulip',
      code: 'T1',
      stock: 10,
      colors: [],
    },
  ]

  const result = buildInventoryOverview(products, [
    {
      id: 'o1',
      status: 'pending',
      shippingStatus: 'pending',
      shipDate: '2026-10-24',
      items: [{ productId: 'p1', productName: 'Hộp hồng', color: 'hồng', quantity: 5 }],
    },
    {
      id: 'o2',
      status: 'pending',
      shippingStatus: 'booking',
      shipDate: '2026-10-25',
      items: [{ productId: 'p2', productName: 'Bó tulip', quantity: 3 }],
    },
    {
      id: 'ignored',
      status: 'pending',
      shippingStatus: 'booked',
      shipDate: '2026-10-24',
      items: [{ productId: 'p1', productName: 'Hộp hồng', color: 'hồng', quantity: 99 }],
    },
  ], new Date('2026-10-24T08:00:00+07:00'))

  assert.equal(result.summary.totalNeedToMake, 4)
  assert.equal(result.rows[0].productName, 'Hộp hồng')
  assert.equal(result.rows[0].needToMake, 4)
  assert.equal(result.rows[0].priority, 'critical')
  const tulip = result.rows.find((row) => row.productId === 'p2')
  assert.equal(tulip.needToMake, 0)
  assert.equal(tulip.priority, 'ok')
})
