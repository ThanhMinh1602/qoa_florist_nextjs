// Bản đồ quyền theo vai trò — module thuần, dùng chung cho API (Express + Route Handlers) và UI.
export const ROLES = ['owner', 'manager', 'staff']
export const ROLE_LABELS = { owner: 'Chủ shop', manager: 'Quản lý', staff: 'Nhân viên' }

const STAFF = ['orders', 'qr', 'customers', 'products.read', 'stock.restock']
const MANAGER = [...STAFF, 'products.write', 'categories.write', 'cashbook', 'ledger', 'reports']
const OWNER = [...MANAGER, 'settings', 'backups', 'staff', 'audit', 'vtp.settings', 'payments']

export const ROLE_PERMISSIONS = {
  staff: Object.freeze(STAFF),
  manager: Object.freeze(MANAGER),
  owner: Object.freeze(OWNER),
}

/** Thiếu role (tài khoản cũ trước khi có phân quyền) = owner; giá trị lạ = staff (ít quyền nhất). */
export function normalizeRole(role) {
  if (role == null || role === '') return 'owner'
  return ROLES.includes(role) ? role : 'staff'
}

export function can(role, permission) {
  return ROLE_PERMISSIONS[normalizeRole(role)].includes(permission)
}

export function permissionsOf(role) {
  return [...ROLE_PERMISSIONS[normalizeRole(role)]]
}
