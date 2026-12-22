import test from 'node:test'
import assert from 'node:assert/strict'
import { findAdminNavTrail } from '../src/legacy-web/features/admin/constants/adminNavItems.js'

const labels = (path) => findAdminNavTrail(path).map((crumb) => crumb.label)

test('exact menu match wins over detail-route patterns', () => {
  assert.deepEqual(labels('/admin/orders/new'), ['Bán hàng', 'Tạo đơn hàng'])
  assert.deepEqual(labels('/admin/products/inventory'), ['Sản phẩm', 'Tồn kho & ưu tiên'])
})

test('detail routes get readable trails', () => {
  assert.deepEqual(labels('/admin/orders/abc123'), ['Bán hàng', 'Chi tiết đơn'])
  assert.deepEqual(labels('/admin/orders/abc123/edit'), ['Bán hàng', 'Sửa đơn'])
  assert.deepEqual(labels('/admin/products/p1'), ['Sản phẩm', 'Chi tiết sản phẩm'])
})

test('prefix match picks the longest menu item; Hôm nay has no group', () => {
  assert.deepEqual(labels('/admin'), ['Hôm nay'])
  assert.deepEqual(labels('/admin/settings/hero'), ['Hệ thống', 'Cài đặt web'])
  assert.deepEqual(labels('/admin/settings/guide'), ['Hệ thống', 'Hướng dẫn'])
  assert.deepEqual(labels('/somewhere-else'), [])
})
