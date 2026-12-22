import { useCallback, useEffect, useMemo, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { useLocation } from 'react-router-dom'
import { NotificationsProvider } from '../../../context/NotificationsContext'
import AnimatedOutlet from '../../../components/motion/AnimatedOutlet'
import { CommandPalette, IconButton, ToastProvider, useCommandPaletteHotkey } from '../../../components/ui'
import { DEFAULT_THEME_COLOR, setThemeColor } from '../../../utils/themeColor'
import { fetchCustomRequestsApi } from '../../../api/notificationsApi'
import { fetchProductsApi } from '../../../api/productsApi'
import { useAuth } from '../../../context/AuthContext'
import AdminSidebar from '../components/AdminSidebar'
import AdminHeader from '../components/AdminHeader'
import AdminMobileBottomNav from '../mobile/AdminMobileBottomNav'
import AdminMobileDrawer from '../mobile/AdminMobileDrawer'
import BrandLogo from '../../../components/common/BrandLogo'
import NotificationBell from '../components/NotificationBell'
import AdminAssistant from '../components/AdminAssistant'
import { ADMIN_MOBILE_MORE_SECTIONS, ADMIN_NAV_GROUPS, ADMIN_QUICK_ACTIONS, findAdminNavTrail } from '../constants/adminNavItems'
import { AdminShellContext } from './AdminShellContext'

/** Gần màu topbar mobile (trắng 75% trên nền kem) — status bar liền với header */
const ADMIN_HEADER_THEME = '#fefdfb'

function AdminMobileTopBar({ onOpenMenu, onOpenSearch }) {
  // Màu glass nhưng KHÔNG backdrop-filter: blur biến header thành containing block cho popup
  // position:fixed của NotificationBell (mobile) → popup lệch. Nội dung không cuộn dưới thanh này nên blur cũng vô ích.
  return (
    <header className="admin-mobile-topbar flex items-center justify-between border-b border-line bg-white/75 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:hidden">
      <div className="flex min-w-0 items-center gap-2">
        <BrandLogo size="xs" />
        <p className="truncate text-title-sm font-semibold text-on-surface">QOA Florist</p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <IconButton icon="search" label="Tìm nhanh" onClick={onOpenSearch} />
        <NotificationBell mobile />
        <IconButton icon="menu" label="Mở menu thêm" onClick={onOpenMenu} />
      </div>
    </header>
  )
}

/** Nguồn tìm kiếm ⌘K: đơn (mã đơn, khách, SĐT, mã vận đơn — API /custom-requests?q=) và sản phẩm */
const PALETTE_SOURCES = [
  {
    id: 'orders',
    group: 'Đơn hàng',
    minLength: 2,
    search: async (q) => {
      const result = await fetchCustomRequestsApi({ q, limit: 6 })
      return (result.data || []).map((order) => ({
        id: `order-${order.id}`,
        label: order.customerName || order.deliveryRecipientName || 'Khách chưa có tên',
        meta: order.invoiceCode || undefined,
        description: [order.customerPhone, order.shippingTrackingCode ? `Vận đơn ${order.shippingTrackingCode}` : ''].filter(Boolean).join(' · '),
        icon: 'receipt_long',
        to: `/admin/orders/${order.id}`,
      }))
    },
  },
  {
    id: 'products',
    group: 'Sản phẩm',
    minLength: 2,
    search: async (q) => {
      const result = await fetchProductsApi({ q, page: 1, limit: 5 })
      return (result.data || []).map((product) => ({
        id: `product-${product.id}`,
        label: product.name,
        meta: product.code || undefined,
        description: product.active === false ? 'Đang ẩn' : `Tồn ${product.stock ?? 0}`,
        icon: 'local_florist',
        to: `/admin/products/${product.id}`,
      }))
    },
  },
]

function AdminLayout() {
  const { pathname } = useLocation()
  const { logout } = useAuth()
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [crumbOverride, setCrumbOverride] = useState(null)

  const openCommandPalette = useCallback(() => setPaletteOpen(true), [])
  useCommandPaletteHotkey(() => setPaletteOpen((open) => !open))
  const shell = useMemo(() => ({ openCommandPalette, setBreadcrumbs: setCrumbOverride }), [openCommandPalette])
  const breadcrumbs = crumbOverride || findAdminNavTrail(pathname)

  const paletteItems = useMemo(() => {
    const actionTargets = new Set(ADMIN_QUICK_ACTIONS.map((action) => action.to.split('?')[0]))
    const nav = ADMIN_NAV_GROUPS.flatMap((group) =>
      group.items
        .filter((item) => !actionTargets.has(item.to))
        .map((item) => ({
          id: `nav-${item.to}`,
          group: 'Điều hướng',
          label: item.label,
          description: group.label || undefined,
          icon: item.icon,
          to: item.to,
        })),
    )
    return [
      ...ADMIN_QUICK_ACTIONS.map((action) => ({ ...action, group: 'Hành động' })),
      ...nav,
      { id: 'act-logout', group: 'Hành động', label: 'Đăng xuất', icon: 'logout', keywords: ['thoat', 'logout'], perform: logout },
    ]
  }, [logout])

  useEffect(() => {
    document.documentElement.classList.remove('admin-chrome-hidden')
  }, [])

  useEffect(() => {
    setThemeColor(ADMIN_HEADER_THEME)
    return () => setThemeColor(DEFAULT_THEME_COLOR)
  }, [])

  useEffect(() => {
    const html = document.documentElement
    const { body } = document
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyOverscroll: body.style.overscrollBehavior,
    }
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
    return () => {
      html.style.overflow = prev.htmlOverflow
      body.style.overflow = prev.bodyOverflow
      body.style.overscrollBehavior = prev.bodyOverscroll
    }
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <NotificationsProvider>
        <ToastProvider>
          <AdminShellContext.Provider value={shell}>
            <div className="admin-ui flex h-dvh overflow-hidden overscroll-none bg-background">
              <AdminSidebar />

              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <AdminMobileTopBar onOpenMenu={() => setIsDrawerOpen(true)} onOpenSearch={openCommandPalette} />
                <AdminHeader breadcrumbs={breadcrumbs} onOpenSearch={openCommandPalette} />

                <main
                  data-scroll-root
                  className="admin-mobile-main relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain touch-pan-y [-webkit-overflow-scrolling:touch] [scrollbar-gutter:stable] pb-[var(--admin-bottom-nav-offset)] lg:pb-0"
                >
                  <AnimatedOutlet variant="admin" />
                </main>
              </div>

              <AdminMobileBottomNav />
              <AdminAssistant />
              <AdminMobileDrawer
                isOpen={isDrawerOpen}
                onClose={() => setIsDrawerOpen(false)}
                sections={ADMIN_MOBILE_MORE_SECTIONS}
              />
            </div>
            <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} items={paletteItems} sources={PALETTE_SOURCES} />
          </AdminShellContext.Provider>
        </ToastProvider>
      </NotificationsProvider>
    </MotionConfig>
  )
}

export default AdminLayout
