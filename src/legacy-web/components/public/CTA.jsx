import { Link } from 'react-router-dom'
import { motion, useReducedMotion, useSpring } from 'framer-motion'
import MaterialIcon from '../common/MaterialIcon'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { FINE_POINTER_QUERY } from './motion'

/**
 * Nút "hút" theo con trỏ — chỉ khi có chuột thật và không bật giảm chuyển động (cảm ứng: tắt hẳn).
 * Trả props gắn vào motion.* bọc ngoài.
 */
export function useMagnetic(strength = 0.28) {
  const finePointer = useMediaQuery(FINE_POINTER_QUERY)
  const reduceMotion = useReducedMotion()
  const enabled = finePointer && !reduceMotion
  const spring = { stiffness: 220, damping: 16, mass: 0.4 }
  const x = useSpring(0, spring)
  const y = useSpring(0, spring)

  if (!enabled) return { style: undefined }
  return {
    style: { x, y },
    onPointerMove(event) {
      const rect = event.currentTarget.getBoundingClientRect()
      x.set((event.clientX - rect.left - rect.width / 2) * strength)
      y.set((event.clientY - rect.top - rect.height / 2) * strength)
    },
    onPointerLeave() {
      x.set(0)
      y.set(0)
    },
  }
}

const SIZE = {
  sm: 'h-11 px-5 text-sm',
  md: 'h-12 px-6 text-[0.9375rem]',
  lg: 'h-14 px-8 text-base',
}

const LOOK = {
  primary: {
    ink: 'bg-ink text-paper hover:bg-petal-deep',
    paper: 'bg-paper text-ink hover:bg-petal-soft',
  },
  secondary: {
    ink: 'border border-ink/25 text-ink hover:border-ink hover:bg-ink/[0.04]',
    paper: 'border border-paper/35 text-paper hover:border-paper hover:bg-paper/10',
  },
}

function CtaBase({
  variant,
  tone = 'ink',
  size = 'md',
  to,
  href,
  external = false,
  icon,
  iconPosition = 'start',
  magnetic = true,
  block = false,
  className = '',
  children,
  ...rest
}) {
  const magnet = useMagnetic()
  const cls = [
    'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium',
    'transition-[background-color,border-color,color,scale] duration-300 active:scale-[0.97]',
    SIZE[size] ?? SIZE.md,
    LOOK[variant][tone] ?? LOOK[variant].ink,
    block ? 'w-full' : '',
    className,
  ].join(' ')

  const iconEl = icon ? <MaterialIcon name={icon} className="text-[1.15em]" /> : null
  const content = (
    <>
      {iconPosition === 'start' ? iconEl : null}
      <span>{children}</span>
      {iconPosition === 'end' ? iconEl : null}
    </>
  )

  let el
  if (to) {
    el = (
      <Link to={to} className={cls} {...rest}>
        {content}
      </Link>
    )
  } else if (href) {
    el = (
      <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})} {...rest}>
        {content}
      </a>
    )
  } else {
    el = (
      <button type="button" className={cls} {...rest}>
        {content}
      </button>
    )
  }

  if (!magnetic || !magnet.style) return el
  return (
    <motion.span
      className={block ? 'flex w-full' : 'inline-flex'}
      style={magnet.style}
      onPointerMove={magnet.onPointerMove}
      onPointerLeave={magnet.onPointerLeave}
    >
      {el}
    </motion.span>
  )
}

/** Nút chính (nền mực / nền giấy khi tone="paper"). `to` → Link, `href` → <a>, còn lại <button>. */
export function PrimaryCTA(props) {
  return <CtaBase variant="primary" {...props} />
}

/** Nút phụ viền mảnh. Cùng API PrimaryCTA. */
export function SecondaryCTA(props) {
  return <CtaBase variant="secondary" {...props} />
}
