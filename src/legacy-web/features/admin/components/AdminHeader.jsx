import NotificationBell from './NotificationBell'

function AdminHeader() {
  return (
    <header className="glass-chrome sticky top-0 z-40 flex items-center justify-end border-b px-6 py-3">
      <NotificationBell />
    </header>
  )
}

export default AdminHeader
