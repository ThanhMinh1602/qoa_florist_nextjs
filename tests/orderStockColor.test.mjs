import test from 'node:test'
import assert from 'node:assert/strict'
import { Product } from '../src/legacy-api/models/Product.js'
import { getColorMismatches, syncOrderStockChange } from '../src/legacy-api/utils/orderStock.js'

const products = [
  { id: 'multi', name: 'Hoa', colors: [{ name: 'Đỏ' }, { name: 'Trắng' }] },
  { id: 'single', name: 'Nến', colors: [{ name: 'Vàng' }] },
]
Product.find = () => ({ select: () => ({ lean: async () => products }) })

test('nhiều màu mà màu trống/lạ → mismatch; khớp hoặc 1 màu → ok', async () => {
  const bad = await getColorMismatches([
    { productId: 'multi', color: '', quantity: 1 },
    { productId: 'multi', color: 'Xanh', quantity: 1 },
    { productId: 'multi', color: 'do', quantity: 1 },
    { productId: 'single', color: '', quantity: 1 },
  ])
  assert.deepEqual(bad.map((m) => m.color), ['', 'xanh'])
})

test('syncOrderStockChange ném COLOR_NOT_MATCHED trừ khi confirmColorFallback', async () => {
  const args = { previousShippingStatus: 'pending', nextShippingStatus: 'booked', nextItems: [{ productId: 'multi', color: '', quantity: 1 }] }
  await assert.rejects(syncOrderStockChange(args), { code: 'COLOR_NOT_MATCHED', status: 409 })
})
