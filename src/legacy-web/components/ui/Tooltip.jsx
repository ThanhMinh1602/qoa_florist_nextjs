import { cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFloatingPosition } from './floating'
import Kbd from './Kbd'
import { cx } from './cx'

/**
 * <Tooltip content="Thu gọn" shortcut={['mod', '\\']}><IconButton … /></Tooltip>
 * Hiện khi hover (trễ 400ms) hoặc focus bàn phím; Esc ẩn. Gắn aria-describedby vào phần tử con.
 * Chỉ cho gợi ý ngắn — nội dung quan trọng phải nằm trên giao diện.
 */
function Tooltip({ content, shortcut, placement = 'top', align = 'center', delay = 400, disabled = false, className, children }) {
  const id = useId()
  const triggerRef = useRef(null)
  const floatingRef = useRef(null)
  const timer = useRef(0)
  const [open, setOpen] = useState(false)
  const style = useFloatingPosition(triggerRef, floatingRef, open, { placement, align, offset: 8 })
  const visible = open && !disabled && Boolean(content)

  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!visible) return undefined
    const onKey = (event) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [visible])

  const show = (wait) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(true), wait)
  }
  const hide = () => {
    window.clearTimeout(timer.current)
    setOpen(false)
  }

  const child = isValidElement(children)
    ? // bỏ title gốc (IconButton tự đặt title) để không hiện 2 tooltip
      cloneElement(children, { title: undefined, 'aria-describedby': visible ? id : children.props['aria-describedby'] })
    : children

  return (
    <span
      ref={triggerRef}
      className={cx('inline-flex', className)}
      onPointerEnter={(event) => event.pointerType === 'mouse' && show(delay)}
      onPointerLeave={hide}
      onPointerDown={hide}
      onFocus={(event) => event.target.matches?.(':focus-visible') && show(0)}
      onBlur={hide}
    >
      {child}
      {visible && typeof document !== 'undefined'
        ? createPortal(
            <span
              ref={floatingRef}
              id={id}
              role="tooltip"
              style={style}
              className="pointer-events-none z-[200] flex max-w-64 items-center gap-2 rounded-item bg-warm-900 px-2 py-1 font-ui text-caption font-medium text-warm-50 shadow-e2"
            >
              {content}
              {shortcut ? <Kbd keys={shortcut} tone="onDark" /> : null}
            </span>,
            document.body,
          )
        : null}
    </span>
  )
}

export default Tooltip
