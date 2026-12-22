import { useLayoutEffect, useState } from 'react'

/**
 * Vị trí `position: fixed` cho popup render qua portal (tooltip, menu), bám theo trigger.
 * placement: 'bottom' | 'top' | 'right'; align: 'start' | 'center' | 'end'.
 * Tự lật lên trên khi thiếu chỗ phía dưới và kẹp trong viewport (lề 8px).
 */
export function useFloatingPosition(triggerRef, floatingRef, open, { placement = 'bottom', align = 'start', offset = 6 } = {}) {
  const [style, setStyle] = useState({ position: 'fixed', top: -9999, left: -9999 })

  useLayoutEffect(() => {
    if (!open) return undefined
    function update() {
      const trigger = triggerRef.current
      const floating = floatingRef.current
      if (!trigger || !floating) return
      const t = trigger.getBoundingClientRect()
      const f = floating.getBoundingClientRect()
      const vw = window.innerWidth
      const vh = window.innerHeight
      let top
      let left
      if (placement === 'right') {
        left = t.right + offset
        top = t.top + t.height / 2 - f.height / 2
      } else {
        const below = t.bottom + offset
        const above = t.top - offset - f.height
        const wantTop = placement === 'top'
        top = wantTop ? (above >= 8 ? above : below) : below + f.height > vh - 8 && above >= 8 ? above : below
        if (align === 'end') left = t.right - f.width
        else if (align === 'center') left = t.left + t.width / 2 - f.width / 2
        else left = t.left
      }
      left = Math.min(Math.max(8, left), vw - f.width - 8)
      top = Math.min(Math.max(8, top), vh - f.height - 8)
      setStyle({ position: 'fixed', top, left })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, placement, align, offset, triggerRef, floatingRef])

  return style
}
