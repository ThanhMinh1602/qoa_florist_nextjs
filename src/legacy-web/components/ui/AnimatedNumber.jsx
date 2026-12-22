import { useEffect, useLayoutEffect, useRef } from 'react'
import { animate, useReducedMotion } from 'framer-motion'
import { easings } from '../../lib/motion'
import { formatVnd } from './MoneyText'
import { cx } from './cx'

const plain = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 })
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Số đếm chạy từ giá trị cũ (lần đầu: 0) đến `value`. Giảm chuyển động → hiện thẳng.
 *   <AnimatedNumber value={12} />                 → 12
 *   <AnimatedNumber value={1250000} money />      → 1.250.000₫ (âm tô đỏ)
 *   <AnimatedNumber value={0.4} format={(v) => `${Math.round(v * 100)}%`} />
 * Chữ chạy là aria-hidden; bản cuối nằm trong sr-only nên trình đọc màn hình không đọc từng bước.
 */
function AnimatedNumber({ value, money = false, format, duration = 0.9, className }) {
  const reduced = useReducedMotion()
  const textRef = useRef(null)
  const shownRef = useRef(null)
  const fmt = format || (money ? (v) => formatVnd(v) : (v) => plain.format(Math.round(v)))
  const target = Number.isFinite(Number(value)) ? Number(value) : 0
  const fmtRef = useRef(fmt)
  fmtRef.current = fmt

  useIsoLayoutEffect(() => {
    const node = textRef.current
    if (!node) return undefined
    const from = shownRef.current ?? 0
    if (reduced || from === target) {
      node.textContent = fmtRef.current(target)
      shownRef.current = target
      return undefined
    }
    node.textContent = fmtRef.current(from)
    const controls = animate(from, target, {
      duration,
      ease: easings.emphasized,
      onUpdate: (latest) => {
        shownRef.current = latest
        node.textContent = fmtRef.current(latest)
      },
      onComplete: () => {
        shownRef.current = target
        node.textContent = fmtRef.current(target)
      },
    })
    return () => controls.stop()
  }, [target, reduced, duration])

  return (
    <span className={cx('font-num tabular-nums', money && target < 0 && 'text-danger', className)}>
      <span ref={textRef} aria-hidden="true" />
      <span className="sr-only">{fmt(target)}</span>
    </span>
  )
}

export default AnimatedNumber
