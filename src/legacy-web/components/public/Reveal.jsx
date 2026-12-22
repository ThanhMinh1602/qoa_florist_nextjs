import { motion } from 'framer-motion'
import { atelierEase, revealGroup, revealItem, revealViewport } from './motion'

/** Hiện dần khi cuộn tới (IntersectionObserver qua whileInView, một lần). `as`: thẻ HTML. */
export function Reveal({ as = 'div', delay = 0, y = 24, className, children, ...rest }) {
  const M = motion[as] ?? motion.div
  return (
    <M
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={revealViewport}
      transition={{ duration: 0.8, ease: atelierEase, delay }}
      {...rest}
    >
      {children}
    </M>
  )
}

/** Nhóm hiện lần lượt — con dùng <RevealItem>. */
export function RevealGroup({ as = 'div', stagger = 0.08, delay = 0, className, children, ...rest }) {
  const M = motion[as] ?? motion.div
  return (
    <M
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={revealViewport}
      variants={revealGroup(stagger, delay)}
      {...rest}
    >
      {children}
    </M>
  )
}

export function RevealItem({ as = 'div', y = 24, className, children, ...rest }) {
  const M = motion[as] ?? motion.div
  return (
    <M className={className} variants={revealItem(y)} {...rest}>
      {children}
    </M>
  )
}
