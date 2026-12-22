/**
 * Sidebar / drawer — nhóm accordion.
 * type: 'link' = 1 mục, click chuyển trang (không dropdown)
 * type: 'group' = click tên nhóm để xổ menu con
 */
/** Sổ đơn theo tháng (dạng bảng giống Google Sheet). Route/page do agent khác thêm. */
export const ADMIN_LEDGER_ITEM = {
  to: '/admin/ledger',
  label: 'Sổ đơn tháng',
  icon: 'table_view',
}

export const ADMIN_CUSTOMERS_ITEM = {
  to: '/admin/customers',
  label: 'Khách hàng',
  icon: 'groups',
}

export const ADMIN_TODAY_ITEM = {
  to: '/admin',
  label: 'Hôm nay',
  icon: 'today',
  end: true,
}

const MARKETING_SECTION = {
  id: 'marketing',
  label: 'Marketing',
  type: 'group',
  icon: 'campaign',
  children: [
    {
      to: '/admin/qr/new',
      label: 'Tạo QR mới',
      icon: 'qr_code_2',
    },
    {
      to: '/admin/qr',
      label: 'Danh sách QR',
      icon: 'list_alt',
      end: true,
    },
  ],
}

export const ADMIN_SIDEBAR_SECTIONS = [
  {
    id: 'overview',
    label: 'Tổng quan',
    type: 'link',
    item: ADMIN_TODAY_ITEM,
  },
  {
    id: 'sales',
    label: 'Bán hàng',
    type: 'group',
    icon: 'storefront',
    children: [
      {
        to: '/admin/manage',
        label: 'Đơn hàng',
        icon: 'receipt_long',
      },
      ADMIN_CUSTOMERS_ITEM,
      ADMIN_LEDGER_ITEM,
      {
        to: '/admin/calendar',
        label: 'Lịch giao hàng',
        icon: 'calendar_month',
      },
      {
        to: '/admin/orders/new',
        label: 'Tạo đơn hàng',
        icon: 'edit_note',
      },
      {
        to: '/admin/orders/import',
        label: 'Import từ Sheet',
        icon: 'upload_file',
      },
      {
        to: '/admin/orders/trash',
        label: 'Đơn đã xóa',
        icon: 'delete',
      },
    ],
  },
  {
    id: 'catalog',
    label: 'Sản phẩm',
    type: 'group',
    icon: 'local_florist',
    children: [
      {
        to: '/admin/products',
        label: 'Sản phẩm',
        icon: 'inventory_2',
        end: true,
      },
      {
        to: '/admin/products/inventory',
        label: 'Tồn kho & ưu tiên',
        icon: 'warehouse',
      },
      {
        to: '/admin/categories',
        label: 'Danh mục',
        icon: 'category',
      },
      {
        to: '/admin/accessories',
        label: 'Phụ kiện',
        icon: 'redeem',
      },
    ],
  },
  {
    id: 'finance',
    label: 'Tài chính',
    type: 'group',
    icon: 'account_balance',
    children: [
      {
        to: '/admin/cashbook',
        label: 'Sổ quỹ',
        icon: 'account_balance_wallet',
      },
      {
        to: '/admin/reports',
        label: 'Báo cáo',
        icon: 'monitoring',
      },
    ],
  },
  MARKETING_SECTION,
  {
    id: 'system',
    label: 'Hệ thống',
    type: 'group',
    icon: 'settings',
    children: [
      {
        to: '/admin/settings',
        label: 'Cài đặt web',
        icon: 'tune',
      },
      {
        to: '/admin/settings/guide',
        label: 'Hướng dẫn',
        icon: 'menu_book',
      },
      {
        to: '/admin/change-password',
        label: 'Đổi mật khẩu',
        icon: 'lock',
      },
    ],
  },
]

/**
 * Sidebar v2: nhóm phẳng (nhãn nhóm + mục), "Hôm nay" đứng đầu không nhãn.
 * Suy ra từ ADMIN_SIDEBAR_SECTIONS để chỉ sửa 1 chỗ.
 */
export const ADMIN_NAV_GROUPS = ADMIN_SIDEBAR_SECTIONS.map((section) => ({
  id: section.id,
  label: section.id === 'overview' ? null : section.label,
  items: section.type === 'link' ? [section.item] : section.children,
}))

/** Hành động nhanh cho Command Palette (⌘K). `to` có query được trang đích đọc (vd. ledger ?import=vtp mở hộp nhập VTP). */
export const ADMIN_QUICK_ACTIONS = [
  { id: 'act-new-order', label: 'Tạo đơn', icon: 'add', to: '/admin/orders/new', keywords: ['len don', 'don moi', 'order'] },
  { id: 'act-vtp-import', label: 'Nhập file VTP', icon: 'local_shipping', to: '/admin/ledger?import=vtp', keywords: ['viettel post', 'trang thai giao', 'excel'] },
  { id: 'act-ledger', label: 'Sổ đơn tháng', icon: 'table_view', to: '/admin/ledger', keywords: ['so don', 'doi soat', 'thang'] },
  { id: 'act-import-sheet', label: 'Import đơn từ Sheet', icon: 'upload_file', to: '/admin/orders/import', keywords: ['google sheet', 'nhap don'] },
  { id: 'act-new-product', label: 'Thêm sản phẩm', icon: 'add_box', to: '/admin/products/new', keywords: ['san pham moi', 'hoa'] },
  { id: 'act-new-qr', label: 'Tạo QR mới', icon: 'qr_code_2', to: '/admin/qr/new', keywords: ['thiep', 'qr'] },
]

/** Tiêu đề cho route không có trong menu (breadcrumb top bar) */
const EXTRA_ROUTE_TRAILS = [
  { test: /^\/admin\/orders\/[^/]+\/edit$/, trail: ['Bán hàng', 'Sửa đơn'] },
  { test: /^\/admin\/orders\/[^/]+$/, trail: ['Bán hàng', 'Chi tiết đơn'] },
  { test: /^\/admin\/products\/new$/, trail: ['Sản phẩm', 'Thêm sản phẩm'] },
  { test: /^\/admin\/products\/[^/]+(\/edit)?$/, trail: ['Sản phẩm', 'Chi tiết sản phẩm'] },
  { test: /^\/admin\/ui-kit$/, trail: ['Hệ thống', 'UI kit'] },
]

/**
 * Breadcrumb mặc định cho pathname: [{ label: 'Bán hàng' }, { label: 'Đơn hàng', to }].
 * Ưu tiên: mục menu khớp đúng → route chi tiết (EXTRA_ROUTE_TRAILS) → mục menu khớp tiền tố dài nhất.
 */
export function findAdminNavTrail(pathname) {
  let best = null
  for (const group of ADMIN_NAV_GROUPS) {
    for (const item of group.items) {
      if (isAdminNavItemActive(pathname, item) && (!best || item.to.length > best.item.to.length)) best = { group, item }
    }
  }
  const extra = EXTRA_ROUTE_TRAILS.find((entry) => entry.test.test(pathname))
  if (extra && best?.item.to !== pathname) return extra.trail.map((label) => ({ label }))
  if (!best) return []
  return [...(best.group.label ? [{ label: best.group.label }] : []), { label: best.item.label, to: best.item.to }]
}

/** 4 tab chính trên mobile bottom nav — nút nổi "Tạo đơn" chen giữa tab 2 và 3 (AdminMobileBottomNav) */
export const ADMIN_MOBILE_TABS = [
  {
    id: 'today',
    label: 'Hôm nay',
    shortLabel: 'Hôm nay',
    icon: 'today',
    to: '/admin',
    end: true,
  },
  {
    id: 'sales',
    label: 'Đơn hàng',
    shortLabel: 'Đơn hàng',
    icon: 'receipt_long',
    to: '/admin/manage',
    defaultTo: '/admin/manage',
    matchPrefixes: ['/admin/manage', '/admin/orders', '/admin/calendar', '/admin/orders/trash', '/admin/ledger', '/admin/customers'],
  },
  {
    id: 'catalog',
    label: 'Sản phẩm',
    shortLabel: 'Sản phẩm',
    icon: 'local_florist',
    to: '/admin/products',
    defaultTo: '/admin/products',
    matchPrefixes: ['/admin/products', '/admin/categories', '/admin/accessories'],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    shortLabel: 'Marketing',
    icon: 'campaign',
    defaultTo: '/admin/qr',
    matchPrefixes: ['/admin/qr'],
    children: [
      { to: '/admin/qr', label: 'Danh sách QR', icon: 'list_alt', end: true },
      { to: '/admin/qr/new', label: 'Tạo QR mới', icon: 'qr_code_2' },
    ],
  },
]

/** Mục phụ trong menu góc phải (không nằm 4 tab) */
export const ADMIN_MOBILE_MORE_SECTIONS = [
  { id: 'ledger', label: 'Sổ đơn tháng', type: 'link', item: ADMIN_LEDGER_ITEM },
  { id: 'customers', label: 'Khách hàng', type: 'link', item: ADMIN_CUSTOMERS_ITEM },
  ...ADMIN_SIDEBAR_SECTIONS.filter(
    (section) => section.id === 'finance' || section.id === 'system',
  ),
]

export function isAdminNavItemActive(pathname, item) {
  if (!item) return false

  if (item.matchPrefixes?.length) {
    return item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  }

  if (!item.to) return false
  if (item.end) return pathname === item.to
  return pathname === item.to || pathname.startsWith(`${item.to}/`)
}

export function isAdminMobileTabActive(pathname, tab) {
  if (!tab) return false
  if (tab.children?.length) {
    return tab.children.some((item) => isAdminNavItemActive(pathname, item))
      || (tab.matchPrefixes || []).some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
      )
  }
  return isAdminNavItemActive(pathname, tab)
}

export function isAdminSectionActive(pathname, section) {
  if (section.type === 'link') {
    return isAdminNavItemActive(pathname, section.item)
  }
  return (section.children || []).some((item) => isAdminNavItemActive(pathname, item))
}

export const PAYMENT_STATUS_LABELS = {
  unpaid: {
    label: 'Chưa thanh toán',
    className: 'bg-secondary-fixed text-on-secondary-container ring-secondary-fixed-dim/40',
  },
  deposit: {
    label: 'Đã cọc',
    className: 'bg-primary-fixed/50 text-primary ring-primary-fixed-dim/40',
  },
  paid: {
    label: 'Đã thanh toán',
    className: 'bg-surface-container-high text-primary ring-primary/15',
  },
}
