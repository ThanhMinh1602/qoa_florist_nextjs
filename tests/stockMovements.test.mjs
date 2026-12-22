import assert from 'node:assert/strict'
import test from 'node:test'
import { Product } from '../src/legacy-api/models/Product.js'
import { StockMovement } from '../src/legacy-api/models/StockMovement.js'
import { deductOrderStock, diffProductStock, restoreOrderStock, syncOrderStockChange } from '../src/legacy-api/utils/orderStock.js'

let db
let writes
let moves
function reset() {
  db = [
    { id: 'multi', name: 'Hoa', stock: 15, colors: [{ id: 'c1', name: 'Đỏ', stock: 10 }, { id: 'c2', name: 'Trắng', stock: 5 }] },
    { id: 'single', name: 'Nến', stock: 4, colors: [] },
  ]
  writes = []
  moves = []
}
Product.find = () => ({ select: () => ({ lean: async () => db }) })
Product.bulkWrite = async (ops) => {
  writes.push(ops)
  for (const { updateOne: { filter, update, arrayFilters } } of ops) {
    const product = db.find((p) => p.id === filter.id)
    product.stock += update.$inc.stock
    if (arrayFilters) product.colors.find((c) => c.id === arrayFilters[0]['color.id']).stock += update.$inc['colors.$[color].stock']
  }
}
StockMovement.insertMany = async (rows) => { moves.push(...rows) }

test('trừ kho ghi movement theo màu: delta âm, reason order, balanceAfter, orderId/by', async () => {
  reset()
  await deductOrderStock([{ productId: 'multi', color: 'Đỏ', quantity: 3 }, { productId: 'single', quantity: 1 }], { orderId: 'o1', by: 'minh' })
  assert.deepEqual(moves.map(({ at, ...m }) => m), [
    { productId: 'multi', colorId: 'c1', colorName: 'Đỏ', delta: -3, reason: 'order', orderId: 'o1', by: 'minh', balanceAfter: 7 },
    { productId: 'single', colorId: '', colorName: '', delta: -1, reason: 'order', orderId: 'o1', by: 'minh', balanceAfter: 3 },
  ])
})

test('hoàn kho → order_cancel; reason tùy chọn (import); không ctx vẫn ghi', async () => {
  reset()
  await restoreOrderStock([{ productId: 'single', quantity: 2 }], { orderId: 'o1' })
  await deductOrderStock([{ productId: 'single', quantity: 1 }], { reason: 'import' })
  assert.deepEqual(moves.map((m) => [m.delta, m.reason, m.orderId]), [[2, 'order_cancel', 'o1'], [-1, 'import', '']])
  reset()
  await deductOrderStock([{ productId: 'single', quantity: 1 }])
  assert.equal(moves[0].orderId, '')
})

test('đổi SL đơn đang giữ kho: chỉ ghi phần chênh, 1 lần bulkWrite', async () => {
  reset()
  await syncOrderStockChange({
    previousShippingStatus: 'booked', nextShippingStatus: 'booked',
    previousItems: [{ productId: 'multi', color: 'Đỏ', quantity: 2 }, { productId: 'single', quantity: 1 }],
    nextItems: [{ productId: 'multi', color: 'Đỏ', quantity: 5 }, { productId: 'single', quantity: 1 }],
    orderId: 'o9', by: 'VTP',
  })
  assert.equal(writes.length, 1)
  assert.deepEqual(moves.map((m) => [m.productId, m.delta, m.balanceAfter, m.by]), [['multi', -3, 7, 'VTP']])
  assert.equal(db[0].stock, 12)
})

test('không giữ kho trước/sau → không ghi gì', async () => {
  reset()
  await syncOrderStockChange({ previousShippingStatus: 'pending', nextShippingStatus: 'booking', nextItems: [{ productId: 'single', quantity: 1 }] })
  assert.equal(moves.length, 0)
  assert.equal(writes.length, 0)
})

test('lỗi ghi movement không làm hỏng việc trừ kho', async () => {
  reset()
  StockMovement.insertMany = async () => { throw new Error('db down') }
  await deductOrderStock([{ productId: 'single', quantity: 1 }])
  assert.equal(db[1].stock, 3)
  StockMovement.insertMany = async (rows) => { moves.push(...rows) }
})

test('diffProductStock: theo màu hoặc tổng', () => {
  const before = { stock: 15, colors: [{ id: 'c1', name: 'Đỏ', stock: 10 }, { id: 'c2', name: 'Trắng', stock: 5 }] }
  const after = { stock: 18, colors: [{ id: 'c1', name: 'Đỏ', stock: 10 }, { id: 'c2', name: 'Trắng', stock: 8 }] }
  assert.deepEqual(diffProductStock(before, after), [{ colorId: 'c2', colorName: 'Trắng', delta: 3, balanceAfter: 8 }])
  assert.deepEqual(diffProductStock({ stock: 4 }, { stock: 1 }), [{ colorId: '', colorName: '', delta: -3, balanceAfter: 1 }])
  assert.deepEqual(diffProductStock({ stock: 4 }, { stock: 4 }), [])
})
