import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import ShopImage from '../common/ShopImage'

/**
 * Lớp trượt chậm hơn trang khi cuộn (chỉ translateY). Khung cắt overflow-hidden; lớp con cao hơn khung 2×strength px.
 * Giảm chuyển động → đứng yên.
 */
export function Parallax({ strength = 48, className = '', layerClassName = '', children }) {
  const ref = useRef(null)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [-strength, strength])

  return (
    <div ref={ref} className={['relative isolate overflow-hidden', className].join(' ')}>
      <motion.div
        className={['absolute inset-x-0', layerClassName].join(' ')}
        style={{ y, top: -strength, bottom: -strength }}
      >
        {children}
      </motion.div>
    </div>
  )
}

/** Ảnh parallax (ShopImage: shimmer + fade-in). `overlay`: nội dung đè lên ảnh, không trượt. */
export function ParallaxImage({
  src,
  srcSet,
  sizes,
  alt = '',
  strength = 48,
  className = '',
  imgClassName = '',
  loading = 'lazy',
  fetchPriority,
  overlay,
}) {
  return (
    <div className={['relative', className].join(' ')}>
      <Parallax strength={strength} className="absolute inset-0">
        <ShopImage
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={alt}
          loading={loading}
          decoding="async"
          fetchPriority={fetchPriority}
          className={['h-full w-full object-cover', imgClassName].join(' ')}
        />
      </Parallax>
      {overlay}
    </div>
  )
}
