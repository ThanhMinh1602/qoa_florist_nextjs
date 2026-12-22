import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { Button, Kbd } from '../../../components/ui'
import NotificationBell from './NotificationBell'

/** Nút mở Command Palette dạng ô tìm kiếm — "Tìm… ⌘K" */
export function SearchTrigger({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Tìm nhanh"
      aria-keyshortcuts="Meta+K Control+K"
      className="flex h-8 w-56 items-center gap-2 rounded-field border border-line-strong bg-surface-container-lowest pl-2.5 pr-1.5 text-body text-warm-600 transition-colors duration-(--motion-fast) hover:border-warm-400 hover:text-on-surface xl:w-64"
    >
      <MaterialIcon name="search" className="text-[1.1rem] text-warm-500" />
      <span className="flex-1 text-left">Tìm…</span>
      <Kbd keys={['mod', 'K']} />
    </button>
  )
}

/**
 * Top bar desktop (≥1024px): breadcrumb bên trái; tìm nhanh, thông báo, "Tạo đơn" bên phải.
 * Breadcrumb mặc định suy từ menu (findAdminNavTrail); trang ghi đè bằng useAdminBreadcrumbs().
 */
function AdminHeader({ breadcrumbs = [], onOpenSearch }) {
  return (
    <header className="hidden h-topbar shrink-0 items-center gap-3 border-b border-line bg-background px-5 font-ui lg:flex">
      <nav aria-label="Breadcrumb" className="flex min-w-0 flex-1 items-center gap-1 text-body">
        {breadcrumbs.map((crumb, index) => {
          const last = index === breadcrumbs.length - 1
          return (
            <Fragment key={`${crumb.label}-${index}`}>
              {index > 0 ? <MaterialIcon name="chevron_right" className="shrink-0 text-[1rem] text-warm-400" /> : null}
              {last ? (
                <span aria-current="page" className="truncate font-medium text-on-surface">{crumb.label}</span>
              ) : crumb.to ? (
                <Link to={crumb.to} className="truncate rounded-item text-warm-600 hover:text-on-surface">{crumb.label}</Link>
              ) : (
                <span className="truncate text-warm-600">{crumb.label}</span>
              )}
            </Fragment>
          )
        })}
      </nav>
      <div className="flex shrink-0 items-center gap-2">
        <SearchTrigger onClick={onOpenSearch} />
        <NotificationBell compact />
        <Button as={Link} to="/admin/orders/new" size="sm" icon="add">Tạo đơn</Button>
      </div>
    </header>
  )
}

export default AdminHeader
