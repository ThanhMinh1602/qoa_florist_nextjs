import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import BrandLogo from '../../../components/common/BrandLogo'
import { useAuth } from '../../../context/AuthContext'
import { useDialog } from '../../../context/DialogContext'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { drawerEnter, overlayFade } from '../../../lib/motion'
import AdminNavMenu from '../components/AdminNavMenu'
import { ADMIN_MOBILE_MORE_SECTIONS } from '../constants/adminNavItems'

function AdminMobileDrawer({ isOpen, onClose, sections = ADMIN_MOBILE_MORE_SECTIONS }) {
  const { logout, username } = useAuth()
  const { confirm } = useDialog()
  useScrollLock(isOpen)

  async function handleLogout() {
    const ok = await confirm({
      title: 'Đăng xuất',
      message: 'Bạn có chắc muốn đăng xuất khỏi trang quản trị?',
      confirmLabel: 'Đăng xuất',
      cancelLabel: 'Ở lại',
      variant: 'danger',
    })
    if (!ok) return
    onClose()
    logout()
  }

  return (
    <AnimatePresence>
      {isOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <motion.button
            type="button"
            onClick={onClose}
            className="absolute inset-0 bg-inverse-surface/40"
            aria-label="Đóng menu"
            {...overlayFade}
          />

          <motion.aside
            className="glass-popover absolute inset-y-0 right-0 flex w-[min(100vw-4rem,20rem)] flex-col pt-[env(safe-area-inset-top)]"
            {...drawerEnter}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo size="sm" />
                <p className="font-display truncate text-lg leading-none text-primary">QOA Florist</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-low hover:text-primary"
                aria-label="Đóng"
              >
                <MaterialIcon name="close" />
              </button>
            </div>

            <div className="border-b border-line px-4 py-3">
              {username ? (
                <p className="text-xs text-on-surface-variant">
                  Đăng nhập: <span className="font-medium text-on-surface">{username}</span>
                </p>
              ) : null}
              <p className="mt-0.5 text-xs text-outline">Sổ đơn, sổ quỹ & cài đặt hệ thống</p>
            </div>

            <AdminNavMenu onNavigate={onClose} sections={sections} className="min-h-0" />

            <div className="border-t border-line p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line-strong text-sm font-medium text-on-surface-variant transition-colors hover:border-danger/30 hover:bg-danger-soft hover:text-danger"
              >
                <MaterialIcon name="logout" className="text-[1.15rem]" />
                Đăng xuất
              </button>
            </div>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  )
}

export default AdminMobileDrawer
