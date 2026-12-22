import { useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import BrandLogo from '../../../components/common/BrandLogo'
import { useAuth } from '../../../context/AuthContext'
import { useDialog } from '../../../context/DialogContext'
import AdminNavMenu from './AdminNavMenu'

function AdminSidebar() {
  const [expanded, setExpanded] = useState(false)
  const { logout, username } = useAuth()
  const { confirm } = useDialog()

  async function handleLogout() {
    const ok = await confirm({
      title: 'Đăng xuất',
      message: 'Bạn có chắc muốn đăng xuất khỏi trang quản trị?',
      confirmLabel: 'Đăng xuất',
      cancelLabel: 'Ở lại',
      variant: 'danger',
    })
    if (ok) logout()
  }

  return (
    <div className="sticky top-0 z-50 hidden h-dvh w-[4.5rem] shrink-0 overflow-visible lg:block">
      <aside
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocusCapture={() => setExpanded(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false)
        }}
        className={`absolute inset-y-0 left-0 glass-chrome flex h-dvh flex-col overflow-hidden border-r transition-[width,box-shadow] duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${expanded ? 'w-64 shadow-[12px_0_40px_-12px_rgba(74,48,32,0.22)]' : 'w-[4.5rem]'}`}
      >
        <div className="flex h-[4.5rem] w-64 shrink-0 items-center gap-3 border-b border-line px-4">
          <div className={`transition-transform duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${expanded ? 'translate-x-0' : '-translate-x-1'}`}>
            <BrandLogo size="sm" />
          </div>
          <p className={`font-display whitespace-nowrap text-lg leading-none text-primary transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none ${expanded ? 'translate-x-0 opacity-100 delay-100' : '-translate-x-2 opacity-0'}`}>QOA Florist</p>
        </div>

        <AdminNavMenu compact={!expanded} animatedCompact className="w-64 shrink-0" />

        <div
          aria-hidden={!expanded}
          className={`grid w-64 shrink-0 transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${expanded ? 'grid-rows-[1fr] opacity-100 delay-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'}`}
        >
          <div className="overflow-hidden">
            <div className="border-t border-line p-3">
              {username ? (
                <div className="mb-2 rounded-xl bg-surface-container-low px-3 py-2.5">
                  <p className="truncate text-sm font-semibold text-on-surface">{username}</p>
                  <p className="mt-0.5 text-xs text-outline">Quản lý</p>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => void handleLogout()}
                tabIndex={expanded ? 0 : -1}
                className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-on-surface-variant transition-colors hover:bg-danger-soft hover:text-danger"
                aria-label="Đăng xuất"
              >
                <MaterialIcon name="logout" className="shrink-0 text-[1.15rem]" />
                <span className="whitespace-nowrap">Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}

export default AdminSidebar
