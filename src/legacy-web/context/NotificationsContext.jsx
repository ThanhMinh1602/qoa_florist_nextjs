import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import {
  fetchNotificationsApi,
  fetchUnreadCountApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from '../api/notificationsApi'
import { logger } from '../utils/logger'
import { useAuth } from './AuthContext'

const NotificationsContext = createContext(null)

export function NotificationsProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const lastUnreadRef = useRef(null)

  const loadNotifications = useCallback(async () => {
    try {
      // Đếm trước: server quét cảnh báo ở lần gọi này, danh sách lấy sau sẽ có thông báo mới.
      const countResult = await fetchUnreadCountApi()
      const listResult = await fetchNotificationsApi(15)
      setNotifications(listResult.data)
      const nextUnread = countResult.data.count
      // Có thông báo mới (polling) → báo các danh sách đơn tự refresh.
      if (lastUnreadRef.current !== null && nextUnread > lastUnreadRef.current) {
        window.dispatchEvent(new CustomEvent('qoa:request:new'))
      }
      lastUnreadRef.current = nextUnread
      setUnreadCount(nextUnread)
      logger.debug('Notifications loaded', {
        count: listResult.data?.length,
        unread: countResult.data.count,
      })
    } catch (err) {
      logger.warn('Failed to load notifications', err?.message || err)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      lastUnreadRef.current = null
      return undefined
    }

    loadNotifications()

    // Chỉ poll REST (30s); lần poll cũng kích hoạt quét cảnh báo phía server.
    const pollId = window.setInterval(() => {
      void loadNotifications()
    }, 30000)

    return () => {
      window.clearInterval(pollId)
    }
  }, [isAuthenticated, loadNotifications])

  const markRead = useCallback(async (id) => {
    await markNotificationReadApi(id)
    lastUnreadRef.current = Math.max(0, (lastUnreadRef.current ?? 1) - 1)
    setUnreadCount((count) => Math.max(0, count - 1))
    setNotifications((items) =>
      items.map((item) => (item.id === id ? { ...item, read: true } : item)),
    )
  }, [])

  const markAllRead = useCallback(async () => {
    await markAllNotificationsReadApi()
    lastUnreadRef.current = 0
    lastUnreadRef.current = 0
    setUnreadCount(0)
    setNotifications((items) => items.map((item) => ({ ...item, read: true })))
  }, [])

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      isConnected: false, // realtime socket đã gỡ — chỉ polling
      isLoading: false,
      loadNotifications,
      markRead,
      markAllRead,
    }),
    [notifications, unreadCount, loadNotifications, markRead, markAllRead],
  )

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useNotifications() {
  const context = useContext(NotificationsContext)

  if (!context) {
    throw new Error('useNotifications must be used within NotificationsProvider')
  }

  return context
}
