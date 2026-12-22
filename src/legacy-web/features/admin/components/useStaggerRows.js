import { useEffect } from 'react'

/**
 * Hàng/thẻ trong `containerRef` hiện lần lượt (mờ → rõ, trượt nhẹ). Chạy lại khi `trigger` đổi.
 * Dùng Web Animations API nên áp được cho <tr> của DataTable mà không sửa component dùng chung.
 * Tôn trọng prefers-reduced-motion; chỉ làm cho `limit` phần tử đầu để tránh tốn khi bảng dài.
 */
export function useStaggerRows(containerRef, selector, trigger, { limit = 14, step = 24 } = {}) {
  useEffect(() => {
    const root = containerRef.current
    if (!root || typeof window === 'undefined') return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const nodes = [...root.querySelectorAll(selector)].slice(0, limit)
    const animations = nodes.map((node, index) =>
      node.animate?.(
        [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 260, delay: index * step, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' },
      ),
    )
    return () => animations.forEach((animation) => animation?.cancel())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger])
}
