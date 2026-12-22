import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useLocation, useNavigate } from 'react-router-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { useNotifications } from '../../../context/NotificationsContext'
import { useIsLgUp } from '../../../hooks/useMediaQuery'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { popoverEnter } from '../../../lib/motion'
import { formatTimeAgo } from '../../../utils/formatTimeAgo'

function NotificationBell({ mobile = false, compact = false }) {
  const navigate = useNavigate()
  const location = useLocation()
  const panelRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const isLgUp = useIsLgUp()
  useScrollLock(isOpen && !isLgUp)
  const { notifications, unreadCount, isConnected, loadNotifications, markRead, markAllRead } =
    useNotifications()
  const notificationView = new URLSearchParams(location.search).get('notifications')
  const visibleNotifications = notificationView === 'unread'
    ? notifications.filter((notification) => !notification.read)
    : notifications

  useEffect(() => {
    if (mobile === !isLgUp && location.pathname === '/admin' && notificationView) {
      setIsOpen(true)
      setIsLoading(true)
      void loadNotifications().finally(() => setIsLoading(false))
    }
  }, [location.pathname, notificationView, isLgUp, mobile])

  useEffect(() => {
    function handleClickOutside(event) {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isOpen])

  const handleToggle = useCallback(async () => {
    const nextOpen = !isOpen
    setIsOpen(nextOpen)

    if (nextOpen) {
      setIsLoading(true)
      await loadNotifications()
      setIsLoading(false)
    }
  }, [isOpen, loadNotifications])

  async function handleNotificationClick(notification) {
    if (!notification.read) {
      try {
        await markRead(notification.id)
      } catch {
        // Lỗi đánh dấu đã đọc không được chặn điều hướng.
      }
    }

    setIsOpen(false)
    // Cảnh báo kho trỏ tới sản phẩm/kho, không phải đơn.
    if (notification.type === 'low_stock') {
      navigate(notification.referenceId && notification.referenceId !== 'summary'
        ? `/admin/products/${notification.referenceId}`
        : '/admin/products/inventory')
      return
    }
    navigate(`/admin/manage?highlight=${notification.referenceId}`)
  }

  async function handleMarkAllRead() {
    await markAllRead()
  }

  return (
    <div ref={panelRef} className={`relative flex items-center ${compact ? '' : 'gap-2'}`}>
      {!compact && isConnected ? (
        <span className="hidden text-[10px] font-medium text-emerald-600 sm:inline" title="Realtime đang bật">
          ● Live
        </span>
      ) : null}

      <button
        type="button"
        onClick={handleToggle}
        className={
          compact
            ? 'relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant/40 text-primary transition hover:bg-surface-container-low'
            : 'relative flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-low hover:text-primary'
        }
        aria-label="Thông báo"
        aria-expanded={isOpen}
        title="Thông báo"
      >
        <MaterialIcon name="notifications" className={compact ? 'text-lg' : 'text-[1.4rem]'} />
        {unreadCount > 0 ? (
          <motion.span
            key={unreadCount}
            initial={{ scale: 0.7 }}
            animate={{ scale: 1 }}
            className={`absolute flex items-center justify-center rounded-full bg-primary font-bold text-white ${
              compact
                ? '-right-1.5 -top-1.5 h-4 min-w-4 px-0.5 text-[9px]'
                : '-right-0.5 -top-0.5 h-5 min-w-5 px-1 text-[10px]'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </motion.span>
        ) : null}
      </button>

      <AnimatePresence>
      {isOpen ? (
        <motion.div
          className="absolute right-0 top-12 z-50 w-[min(100vw-2rem,22rem)] overflow-hidden rounded-2xl border border-outline-variant/25 bg-surface-container-lowest shadow-2xl shadow-primary/10 max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[calc(var(--admin-bottom-nav-offset)+0.75rem)] max-lg:top-auto max-lg:w-auto"
          {...popoverEnter}
        >
          <div className="flex items-center justify-between border-b border-surface-container px-4 py-3">
            <h3 className="text-sm font-semibold text-on-surface">{notificationView === 'unread' ? 'Thông báo chưa đọc' : 'Thông báo'}</h3>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs font-medium text-primary transition hover:text-primary"
              >
                Đánh dấu đã đọc
              </button>
            ) : null}
          </div>

          <div data-scroll-lock-scrollable className="max-h-96 overflow-y-auto overscroll-contain">
            {isLoading ? (
              <p className="px-4 py-8 text-center text-sm text-on-surface-variant">Đang tải...</p>
            ) : visibleNotifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-on-surface-variant">Không có thông báo trong bộ lọc này.</p>
            ) : (
              <ul>
                {visibleNotifications.map((notification) => (
                  <li key={notification.id}>
                    <button
                      type="button"
                      onClick={() => handleNotificationClick(notification)}
                      className={[
                        'flex w-full gap-3 px-4 py-3 text-left transition hover:bg-surface-container-low/70',
                        notification.read ? 'bg-surface-container-lowest' : 'bg-surface-container-low/40',
                      ].join(' ')}
                    >
                      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container/20 text-primary">
                        <MaterialIcon name="local_florist" className="text-[1.25rem]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span
                            className={[
                              'text-sm leading-5',
                              notification.read
                                ? 'font-medium text-on-surface'
                                : 'font-semibold text-on-surface',
                            ].join(' ')}
                          >
                            {notification.title}
                          </span>
                          {!notification.read ? (
                            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-xs leading-5 text-on-surface-variant">
                          {notification.body}
                        </span>
                        <span className="mt-1 block text-[11px] text-outline">
                          {formatTimeAgo(notification.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-surface-container px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                navigate('/admin/manage')
              }}
              className="w-full rounded-lg py-2 text-center text-xs font-medium text-primary transition hover:bg-surface-container-low"
            >
              Xem tất cả đơn hàng
            </button>
          </div>
        </motion.div>
      ) : null}
      </AnimatePresence>
    </div>
  )
}

export default NotificationBell
