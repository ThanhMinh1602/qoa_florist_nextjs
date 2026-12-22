/** Chuyển động public "Atelier hoa" — chậm, êm, chỉ transform/opacity. Reduced-motion: MotionConfig reducedMotion="user" (LegacyApplication) tự bỏ transform. */
export const atelierEase = [0.16, 1, 0.3, 1]

/** Hiện khi phần tử vào ~12% dưới mép màn hình, chỉ một lần */
export const revealViewport = { once: true, margin: '0px 0px -12% 0px' }

export const revealItem = (y = 24) => ({
  hidden: { opacity: 0, y },
  show: { opacity: 1, y: 0, transition: { duration: 0.8, ease: atelierEase } },
})

export const revealGroup = (stagger = 0.08, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
})

/** Màn hình có chuột thật (không phải cảm ứng) — điều kiện cho magnetic/hover-tilt */
export const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)'
