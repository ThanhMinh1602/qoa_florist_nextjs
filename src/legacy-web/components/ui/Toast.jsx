import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../common/MaterialIcon'
import { toastEnter } from '../../lib/motion'
import { cx } from './cx'

const TONES = {
  success: { icon: 'check_circle', iconClass: 'text-success', duration: 4000 },
  error: { icon: 'error', iconClass: 'text-danger', duration: 7000 },
  info: { icon: 'info', iconClass: 'text-info', duration: 4000 },
}
const MAX_VISIBLE = 4

const noop = () => undefined
const fallback = Object.assign(noop, { success: noop, error: noop, info: noop, dismiss: noop })
const ToastContext = createContext(fallback)

let seq = 0

/**
 * Bọc 1 lần ở gốc khu vực (AdminLayout đã mount). viewportClassName: đổi vị trí chồng toast.
 * Mặc định: góc phải dưới (desktop, chừa chỗ nút trợ lý), sát đáy trên bottom nav (mobile).
 */
export function ToastProvider({ children, viewportClassName }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), [])

  const api = useMemo(() => {
    const show = (input, options = {}) => {
      const data = typeof input === 'string' ? { title: input, ...options } : { ...input }
      const id = data.id || `t${++seq}`
      const tone = TONES[data.tone] ? data.tone : 'info'
      const toast = { ...data, id, tone, duration: data.duration ?? TONES[tone].duration }
      setToasts((list) => [...list.filter((item) => item.id !== id), toast].slice(-MAX_VISIBLE))
      return id
    }
    return Object.assign(show, {
      success: (title, options) => show(title, { ...options, tone: 'success' }),
      error: (title, options) => show(title, { ...options, tone: 'error' }),
      info: (title, options) => show(title, { ...options, tone: 'info' }),
      dismiss,
    })
  }, [dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      {typeof document !== 'undefined'
        ? createPortal(
            <section
              aria-label="Thông báo nhanh"
              className={cx(
                'pointer-events-none fixed inset-x-3 bottom-[calc(var(--admin-bottom-nav-offset,0px)+0.75rem)] z-[160] flex flex-col items-stretch gap-2 font-ui sm:inset-x-auto sm:right-4 sm:w-[22rem] lg:bottom-24 lg:right-6',
                viewportClassName,
              )}
            >
              <AnimatePresence initial={false}>
                {toasts.map((toast) => (
                  <ToastItem key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
                ))}
              </AnimatePresence>
            </section>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  )
}

function ToastItem({ toast, onDismiss }) {
  const tone = TONES[toast.tone]
  const remaining = useRef(toast.duration)
  const startedAt = useRef(0)
  const timer = useRef(0)
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss

  // startedAt > 0 = đang đếm; hover và focus cùng lúc không trừ thời gian 2 lần
  const start = useCallback(() => {
    if (startedAt.current || !Number.isFinite(remaining.current)) return
    startedAt.current = Date.now()
    timer.current = window.setTimeout(() => dismissRef.current(), Math.max(800, remaining.current))
  }, [])
  const pause = useCallback(() => {
    if (!startedAt.current) return
    window.clearTimeout(timer.current)
    remaining.current -= Date.now() - startedAt.current
    startedAt.current = 0
  }, [])

  useEffect(() => {
    start()
    return () => {
      window.clearTimeout(timer.current)
      startedAt.current = 0
    }
  }, [start])

  return (
    <motion.div
      layout
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onPointerEnter={pause}
      onPointerLeave={start}
      onFocus={pause}
      onBlur={start}
      className="pointer-events-auto flex items-start gap-3 rounded-field bg-surface-container-lowest py-3 pl-3.5 pr-2 shadow-e2"
      {...toastEnter}
    >
      <MaterialIcon name={tone.icon} filled className={cx('mt-px shrink-0 text-[1.2rem]', tone.iconClass)} />
      <div className="min-w-0 flex-1 py-px">
        <p className="text-body font-medium text-on-surface">{toast.title}</p>
        {toast.description ? <p className="mt-0.5 text-dense text-warm-600">{toast.description}</p> : null}
      </div>
      {toast.action ? (
        <button
          type="button"
          onClick={() => {
            toast.action.onClick?.()
            onDismiss()
          }}
          className="-my-0.5 h-7 shrink-0 rounded-item px-2 text-dense font-semibold text-primary hover:bg-warm-100"
        >
          {toast.action.label}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Đóng thông báo"
        className="-my-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-item text-warm-500 hover:bg-warm-100 hover:text-on-surface"
      >
        <MaterialIcon name="close" className="text-[1.05rem]" />
      </button>
    </motion.div>
  )
}

/**
 * const toast = useToast()
 * toast.success('Đã lưu đơn')
 * toast.error('Không lưu được đơn', { description: err.message, action: { label: 'Thử lại', onClick: retry } })
 * toast({ title, description, tone: 'info', duration: Infinity })  → trả id; toast.dismiss(id)
 * Ngoài ToastProvider: gọi an toàn, không làm gì.
 */
export function useToast() {
  return useContext(ToastContext)
}

export default ToastProvider
