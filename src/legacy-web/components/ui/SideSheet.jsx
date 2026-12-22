import { useCallback, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useSearchParams } from 'react-router-dom'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { useScrollLock } from '../../hooks/useScrollLock'
import { durations, mobileSheetSlide, sideSheetSlide } from '../../lib/motion'
import IconButton from './IconButton'
import { useFocusTrap } from './useFocusTrap'
import { cx } from './cx'

const WIDTHS = { sm: 'sm:w-[min(400px,55vw)]', md: 'sm:w-[min(560px,65vw)]', lg: 'sm:w-[min(760px,75vw)]' }

/**
 * Ngăn kéo bên phải — xem/sửa nhanh mà không rời danh sách.
 *   <SideSheet open={open} onClose={close} title="Đơn #QOA-1204" description="Nguyễn An · 0901…"
 *     size="md" actions={<IconButton …/>} footer={<Button>Lưu</Button>}>…</SideSheet>
 * ≥640px: trượt từ phải, rộng sm 400 / md 560 / lg 760. <640px: toàn màn hình, trượt từ đáy.
 * Esc / bấm nền đóng (dismissible=false để chặn), giữ focus bên trong, trả focus khi đóng, khoá cuộn nền.
 */
function SideSheet({ open, onClose, title, description, size = 'md', actions, footer, dismissible = true, initialFocus, className, bodyClassName, children }) {
  const titleId = useId()
  const descId = useId()
  const panelRef = useRef(null)
  const desktop = useMediaQuery('(min-width: 640px)')
  useScrollLock(open)
  useFocusTrap(panelRef, open, { initialFocus })

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[85] flex justify-end font-ui">
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 bg-warm-900/30"
            onClick={dismissible ? onClose : undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: durations.base }}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && dismissible) {
                event.stopPropagation()
                onClose?.()
              }
            }}
            className={cx(
              'relative flex h-full w-full flex-col bg-surface-container-lowest shadow-e3 outline-none sm:border-l sm:border-line',
              'pt-[env(safe-area-inset-top)] sm:pt-0',
              WIDTHS[size] || WIDTHS.md,
              'sm:max-w-[calc(100vw-3rem)]',
              className,
            )}
            {...(desktop ? sideSheetSlide : mobileSheetSlide)}
          >
            <header className="flex min-h-14 shrink-0 items-start gap-3 border-b border-line px-5 py-3">
              <div className="min-w-0 flex-1 py-0.5">
                {title ? <h2 id={titleId} className="truncate text-title-sm font-semibold text-on-surface">{title}</h2> : null}
                {description ? <p id={descId} className="mt-0.5 truncate text-dense text-warm-600">{description}</p> : null}
              </div>
              {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
              {dismissible ? <IconButton icon="close" label="Đóng" size="sm" onClick={onClose} className="-mr-1.5 shrink-0" /> : null}
            </header>
            <div data-scroll-lock-scrollable className={cx('min-h-0 flex-1 overflow-y-auto px-5 py-4', bodyClassName)}>
              {children}
            </div>
            {footer ? (
              <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line bg-warm-50 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {footer}
              </footer>
            ) : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

/**
 * Trạng thái mở/đóng cho SideSheet.
 *   const sheet = useSideSheet()                    // state cục bộ
 *   const sheet = useSideSheet({ param: 'sheet' })  // đồng bộ ?sheet=<value> — F5/copy link vẫn mở đúng sheet
 *   sheet.open(order.id)  →  <SideSheet {...sheet.props} title=…>{sheet.value && <OrderPeek id={sheet.value} />}</SideSheet>
 * Với param: mở = push history (nút Back đóng sheet), đóng = replace.
 */
export function useSideSheet({ param } = {}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [local, setLocal] = useState(null)
  const value = param ? searchParams.get(param) : local

  const open = useCallback(
    (next = '1') => {
      if (!param) return setLocal(String(next))
      setSearchParams((prev) => {
        const params = new URLSearchParams(prev)
        params.set(param, String(next))
        return params
      })
    },
    [param, setSearchParams],
  )

  const close = useCallback(() => {
    if (!param) return setLocal(null)
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev)
        params.delete(param)
        return params
      },
      { replace: true },
    )
  }, [param, setSearchParams])

  return { isOpen: value !== null, value, open, close, props: { open: value !== null, onClose: close } }
}

export default SideSheet
