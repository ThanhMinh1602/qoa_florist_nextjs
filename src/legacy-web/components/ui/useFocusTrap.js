import { useEffect } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Giữ Tab/Shift+Tab trong `ref` khi `active`; trả focus về phần tử trước đó khi tắt.
 * initialFocus: selector hoặc ref muốn focus đầu tiên (mặc định chính container).
 */
export function useFocusTrap(ref, active, { initialFocus } = {}) {
  useEffect(() => {
    if (!active) return undefined
    const previous = document.activeElement
    const node = ref.current
    const target =
      typeof initialFocus === 'string' ? node?.querySelector(initialFocus) : initialFocus?.current
    ;(target || node)?.focus({ preventScroll: true })

    function onKeyDown(event) {
      if (event.key !== 'Tab' || !node) return
      const items = [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement)
      if (!items.length) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    node?.addEventListener('keydown', onKeyDown)
    return () => {
      node?.removeEventListener('keydown', onKeyDown)
      previous?.focus?.({ preventScroll: true })
    }
    // initialFocus chỉ đọc lúc mở
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ref])
}
