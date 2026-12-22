import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useScrollLock } from '../../hooks/useScrollLock'
import IconButton from './IconButton'
import { cx } from './cx'

const SIZES = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }

/**
 * <Modal open={open} onClose={close} title="Sửa đơn" footer={<Button>Lưu</Button>}>…</Modal>
 * Mobile: tự dock đáy như bottom sheet; ≥640px: hộp giữa màn hình.
 * Esc / bấm nền để đóng; focus vào hộp khi mở và trả focus khi đóng.
 */
function Modal({ open, onClose, title, description, footer, size = 'md', placement = 'auto', dismissible = true, className, children }) {
  const titleId = useId()
  const panelRef = useRef(null)
  const reduceMotion = useReducedMotion()
  const sheet = placement === 'bottom'
  // ref để effect không chạy lại khi cha truyền onClose inline (tránh giật focus khỏi ô đang gõ)
  const closeRef = useRef(onClose)
  closeRef.current = dismissible ? onClose : undefined
  useScrollLock(open)

  useEffect(() => {
    if (!open) return undefined
    const previous = document.activeElement
    panelRef.current?.focus()
    function onKeyDown(event) {
      if (event.key === 'Escape') closeRef.current?.()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previous?.focus?.()
    }
  }, [open])

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className={cx('fixed inset-0 z-[90] flex justify-center', sheet ? 'items-end' : 'items-end sm:items-center sm:p-4')}>
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 bg-inverse-surface/40"
            onClick={dismissible ? onClose : undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            tabIndex={-1}
            className={cx(
              'glass-popover relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl outline-none',
              sheet ? 'sm:max-w-lg' : cx('sm:rounded-2xl', SIZES[size] || SIZES.md),
              className,
            )}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={cx('flex justify-center pt-2', !sheet && 'sm:hidden')} aria-hidden="true">
              <span className="h-1 w-9 rounded-full bg-outline-variant" />
            </div>
            {title ? (
              <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-3 sm:pt-5">
                <div className="min-w-0">
                  <h2 id={titleId} className="text-base font-semibold leading-snug text-on-surface">{title}</h2>
                  {description ? <p className="mt-1 text-sm text-on-surface-variant">{description}</p> : null}
                </div>
                {dismissible ? <IconButton icon="close" label="Đóng" size="sm" onClick={onClose} className="-mr-1.5" /> : null}
              </div>
            ) : null}
            <div data-scroll-lock-scrollable className={cx('min-h-0 flex-1 overflow-y-auto px-5', footer ? 'pb-5' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]', !title && 'pt-5')}>
              {children}
            </div>
            {footer ? (
              <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {footer}
              </div>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

/** Sheet trượt từ đáy (mọi kích thước màn hình) — chọn nhanh, menu hành động trên mobile. */
export function BottomSheet(props) {
  return <Modal {...props} placement="bottom" />
}

export default Modal
