import test from 'node:test'
import assert from 'node:assert/strict'
import { can, normalizeRole, permissionsOf, ROLE_PERMISSIONS } from '../src/lib/permissions.js'
import { permissionGate } from '../src/legacy-api/middleware/requireAuth.js'

test('thiếu role = owner, role lạ = staff', () => {
  assert.equal(normalizeRole(undefined), 'owner')
  assert.equal(normalizeRole(''), 'owner')
  assert.equal(normalizeRole('manager'), 'manager')
  assert.equal(normalizeRole('hacker'), 'staff')
})

test('staff chỉ có quyền cơ bản, không sửa sản phẩm/sổ quỹ/cài đặt', () => {
  for (const p of ['orders', 'qr', 'customers', 'products.read', 'stock.restock']) assert.ok(can('staff', p), p)
  for (const p of ['products.write', 'cashbook', 'ledger', 'reports', 'settings', 'backups', 'staff', 'vtp.settings']) {
    assert.equal(can('staff', p), false, p)
  }
})

test('manager = staff + catalog/tài chính, nhưng không có quyền owner', () => {
  for (const p of ROLE_PERMISSIONS.staff) assert.ok(can('manager', p), p)
  for (const p of ['products.write', 'categories.write', 'cashbook', 'ledger', 'reports']) assert.ok(can('manager', p), p)
  for (const p of ['settings', 'backups', 'staff', 'audit', 'vtp.settings', 'payments']) assert.equal(can('manager', p), false, p)
})

test('owner có mọi quyền; quyền lạ bị từ chối', () => {
  for (const p of ROLE_PERMISSIONS.owner) assert.ok(can('owner', p), p)
  assert.equal(can('owner', 'khong-ton-tai'), false)
  assert.ok(can(undefined, 'settings')) // tài khoản cũ = owner
  assert.deepEqual(permissionsOf('staff'), [...ROLE_PERMISSIONS.staff])
})

function fakeRes() {
  return {
    code: 0, body: null,
    status(c) { this.code = c; return this },
    json(b) { this.body = b; return this },
  }
}

test('permissionGate: đủ quyền -> next, thiếu -> 403', () => {
  let called = 0
  const ok = fakeRes()
  permissionGate('products.write', { user: { role: 'manager' } }, ok, () => { called += 1 })
  assert.equal(called, 1)
  const denied = fakeRes()
  permissionGate('settings', { user: { role: 'staff' } }, denied, () => { called += 1 })
  assert.equal(called, 1)
  assert.equal(denied.code, 403)
  assert.equal(denied.body.success, false)
  const legacy = fakeRes()
  permissionGate('backups', { user: {} }, legacy, () => { called += 1 })
  assert.equal(called, 2) // token cũ không có role = owner
})
