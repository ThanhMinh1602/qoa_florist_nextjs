import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPendingWorkProducts, filterPendingWorkProducts, isBoxProductName } from '../src/lib/pending-work-products.js'

test('Nhận diện tên hộp / box', () => {
  assert.equal(isBoxProductName('Hộp hoa tulip nhỏ'), true)
  assert.equal(isBoxProductName('Box 99'), true)
  assert.equal(isBoxProductName('Bó hồng đỏ'), false)
})

test('Gom sản phẩm chưa làm & chưa ship theo ngày', () => {
  const result = buildPendingWorkProducts([
    {
      id: 'a',
      status: 'pending',
      shippingStatus: 'pending',
      shipDate: '2026-10-24',
      items: [
        { productName: 'Hộp hoa tulip nhỏ', quantity: 2, color: 'hồng', note: 'thêm led' },
        { productName: 'Bó hồng', quantity: 1 },
      ],
      addOnItems: [{ name: 'Thiệp', amount: 10000 }],
    },
    {
      id: 'b',
      status: 'arranging',
      shippingStatus: 'booking',
      deliveryDate: '25/10/2026',
      items: [{ productName: 'Hộp tulip lớn', quantity: 1 }],
    },
    {
      id: 'done',
      status: 'ready',
      shippingStatus: 'pending',
      shipDate: '2026-10-24',
      items: [{ productName: 'Hộp bỏ qua', quantity: 9 }],
    },
    {
      id: 'shipped',
      status: 'pending',
      shippingStatus: 'delivered',
      shipDate: '2026-10-24',
      items: [{ productName: 'Hộp đã giao', quantity: 3 }],
    },
    {
      id: 'cancelled',
      status: 'cancelled',
      shippingStatus: 'pending',
      shipDate: '2026-10-24',
      items: [{ productName: 'Hộp hủy', quantity: 4 }],
    },
  ])

  assert.equal(result.totalQuantity, 4)
  assert.equal(result.boxQuantity, 3)
  assert.equal(result.orderCount, 2)
  assert.equal(result.byDate.length, 2)
  assert.equal(result.byDate[0].date, '2026-10-24')
  assert.equal(result.byDate[0].totalQuantity, 3)
  assert.equal(result.byDate[0].boxQuantity, 2)
  assert.equal(result.byDate[0].products[0].color, 'hồng')
  assert.equal(result.byDate[0].products[0].note, 'thêm led')
  assert.equal(result.byDate[0].addOns[0].name, 'Thiệp')
  assert.equal(result.byDate[1].date, '2026-10-25')
  assert.equal(result.byDate[1].boxQuantity, 1)
})

test('Lọc theo ngày, loại hộp và tên sản phẩm', () => {
  const base = buildPendingWorkProducts([
    {
      id: 'a',
      status: 'pending',
      shippingStatus: 'pending',
      shipDate: '2026-10-24',
      items: [
        { productName: 'Hộp hoa tulip nhỏ', quantity: 2 },
        { productName: 'Bó hồng', quantity: 1 },
      ],
    },
    {
      id: 'b',
      status: 'arranging',
      shippingStatus: 'booking',
      shipDate: '2026-10-25',
      items: [{ productName: 'Hộp tulip lớn', quantity: 1 }],
    },
  ])

  const byDate = filterPendingWorkProducts(base, { from: '2026-10-24', to: '2026-10-24' })
  assert.equal(byDate.dayCount, 1)
  assert.equal(byDate.totalQuantity, 3)

  const boxes = filterPendingWorkProducts(base, { kind: 'box' })
  assert.equal(boxes.totalQuantity, 3)
  assert.equal(boxes.boxQuantity, 3)

  const search = filterPendingWorkProducts(base, { q: 'hong' })
  assert.equal(search.totalQuantity, 1)
  assert.equal(search.byDate[0].products[0].productName, 'Bó hồng')
})
