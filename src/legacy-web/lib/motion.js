export const easeOut = [0.22, 1, 0.36, 1]

export const viewportOnce = { once: true, margin: '-12% 0px -8% 0px' }

export const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: easeOut },
  },
}

export const fadeIn = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { duration: 0.4, ease: easeOut },
  },
}

export const stagger = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.07, delayChildren: 0.06 },
  },
}

export const staggerFast = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.05, delayChildren: 0.04 },
  },
}

export const shopPageTransition = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.34, ease: easeOut },
}

export const adminPageTransition = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.2, ease: easeOut },
}

/** Mobile admin: forward = từ phải vào, back = từ trái vào */
export const adminMobileSlideVariants = {
  enter: (direction) => ({
    x: direction >= 0 ? '100%' : '-32%',
    opacity: direction >= 0 ? 1 : 0.9,
  }),
  center: {
    x: 0,
    opacity: 1,
    position: 'relative',
    zIndex: 1,
  },
  exit: (direction) => ({
    x: direction >= 0 ? '-28%' : '100%',
    opacity: direction >= 0 ? 0.9 : 1,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 0,
  }),
}

export const adminMobileSlideTransition = {
  type: 'tween',
  duration: 0.3,
  ease: easeOut,
}

export const overlayFade = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.2 },
}

export const sheetEnter = {
  initial: { opacity: 0, y: 28 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 16 },
  transition: { duration: 0.28, ease: easeOut },
}

/** Dialog giữa màn hình (mobile + desktop) */
export const modalEnter = {
  initial: { opacity: 0, scale: 0.94, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: 4 },
  transition: { duration: 0.22, ease: easeOut },
}

export const drawerEnter = {
  initial: { x: '100%' },
  animate: { x: 0 },
  exit: { x: '100%' },
  transition: { duration: 0.28, ease: easeOut },
}

/** Chuyển màn mobile (list → edit) */
export const pageSlideIn = {
  initial: { x: '18%', opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: '12%', opacity: 0 },
  transition: { duration: 0.28, ease: easeOut },
}

export const pageSlideOut = {
  initial: { x: '-8%', opacity: 0 },
  animate: { x: 0, opacity: 1 },
  exit: { x: '-6%', opacity: 0 },
  transition: { duration: 0.24, ease: easeOut },
}

export const popoverEnter = {
  initial: { opacity: 0, y: -8, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.98 },
  transition: { duration: 0.18, ease: easeOut },
}

/*
 * ─── Design system v2 (admin) — khớp token CSS trong globals.css ───
 * durations/easings = --motion-* / --ease-*; spring dùng cho phản hồi thao tác (mở sheet, chọn tab, toast).
 * Giảm chuyển động: AdminLayout bọc <MotionConfig reducedMotion="user">, framer tự bỏ transform.
 */
export const durations = { instant: 0.08, fast: 0.14, base: 0.2, slow: 0.32 }

export const easings = {
  standard: [0.2, 0, 0, 1],
  emphasized: easeOut,
  exit: [0.4, 0, 1, 1],
}

export const springs = {
  /** Chỉ báo trượt (tab, segmented, nav active) — nhanh, không nảy */
  snappy: { type: 'spring', stiffness: 520, damping: 38, mass: 0.7 },
  /** Panel/sheet trượt vào */
  panel: { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 },
  /** Popover/menu/toast nhỏ — nảy rất nhẹ */
  pop: { type: 'spring', stiffness: 460, damping: 30, mass: 0.6 },
  /** Layout co giãn (sidebar thu gọn, hàng danh sách đổi chỗ) */
  layout: { type: 'spring', stiffness: 300, damping: 34 },
}

export const sideSheetSlide = {
  initial: { x: '100%' },
  animate: { x: 0, transition: springs.panel },
  exit: { x: '100%', transition: { duration: durations.base, ease: easings.exit } },
}

export const mobileSheetSlide = {
  initial: { y: '100%' },
  animate: { y: 0, transition: springs.panel },
  exit: { y: '100%', transition: { duration: durations.base, ease: easings.exit } },
}

export const paletteEnter = {
  initial: { opacity: 0, scale: 0.98, y: -6 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { duration: durations.fast, ease: easings.standard } },
  exit: { opacity: 0, scale: 0.98, transition: { duration: durations.instant, ease: easings.exit } },
}

export const toastEnter = {
  initial: { opacity: 0, y: 12, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: springs.pop },
  exit: { opacity: 0, x: 24, transition: { duration: durations.fast, ease: easings.exit } },
}

export const menuEnter = {
  initial: { opacity: 0, y: -4, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1, transition: { duration: durations.fast, ease: easings.standard } },
  exit: { opacity: 0, transition: { duration: durations.instant } },
}
