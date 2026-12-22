import PageHeader from '../../../components/ui/PageHeader'
import NotificationBell from './NotificationBell'

/**
 * Page header dùng chung admin — compact trên mobile, giữ desktop.
 * Bọc ui/PageHeader + chuông thông báo (desktop). Trang mới có thể dùng thẳng ui/PageHeader.
 */
function AdminPageHeader({ title, subtitle, actions, breadcrumbs, bordered = false, className = '', showNotifications = true }) {
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      breadcrumbs={breadcrumbs}
      className={[bordered ? 'glass-chrome border-b' : '', 'px-4 py-3 lg:px-8 lg:py-5', className].filter(Boolean).join(' ')}
      actions={
        showNotifications || actions ? (
          <>
            {showNotifications ? (
              <div className="hidden lg:block">
                <NotificationBell compact />
              </div>
            ) : null}
            {actions}
          </>
        ) : null
      }
    />
  )
}

export default AdminPageHeader
