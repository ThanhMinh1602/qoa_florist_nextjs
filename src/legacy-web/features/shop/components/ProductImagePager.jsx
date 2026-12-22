import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ShopImage from '../../../components/common/ShopImage'
import { SHOP_IMAGES } from '../../../constants/shopImagery'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'

/**
 * Gallery vuốt ngang (CSS scroll-snap).
 * Khung aspect bên ngoài + scroller absolute → tránh height 0 / màn trắng trên mobile.
 */
function ProductImagePager({
  images = [],
  activeIndex = 0,
  onIndexChange,
  alt = '',
  layoutId,
  placeholderUrl = '',
  onOpen,
  frameClassName = 'aspect-[4/5] sm:aspect-[5/6]',
}) {
  const scrollerRef = useRef(null)
  const skipScrollSync = useRef(false)
  const activeIndexRef = useRef(activeIndex)
  activeIndexRef.current = activeIndex

  useEffect(() => {
    const el = scrollerRef.current
    if (!el || images.length === 0) return undefined

    const width = el.clientWidth
    if (width <= 0) return undefined

    const target = activeIndex * width
    if (Math.abs(el.scrollLeft - target) < 4) return undefined

    skipScrollSync.current = true
    el.scrollTo({ left: target, behavior: 'smooth' })
    const timer = window.setTimeout(() => {
      skipScrollSync.current = false
    }, 420)
    return () => window.clearTimeout(timer)
  }, [activeIndex, images.length])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el || images.length < 2) return undefined

    let debounce = 0

    const commitIndex = () => {
      if (skipScrollSync.current) return
      const width = el.clientWidth
      if (width <= 0) return
      const next = Math.max(0, Math.min(images.length - 1, Math.round(el.scrollLeft / width)))
      if (next !== activeIndexRef.current) onIndexChange?.(next)
    }

    const onScroll = () => {
      window.clearTimeout(debounce)
      debounce = window.setTimeout(commitIndex, 60)
    }

    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('scrollend', commitIndex)
    return () => {
      window.clearTimeout(debounce)
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', commitIndex)
    }
  }, [images.length, onIndexChange])

  if (!images.length) {
    return (
      <div className={['relative bg-linen', frameClassName].join(' ')}>
        <div className="relative flex h-full items-center justify-center">
          <img
            src={SHOP_IMAGES.moodPink}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-50"
            aria-hidden="true"
            draggable={false}
          />
          <MaterialIcon name="local_florist" className="relative text-5xl text-white sm:text-6xl" />
        </div>
      </div>
    )
  }

  return (
    <motion.div
      layoutId={layoutId}
      transition={{ type: 'spring', stiffness: 260, damping: 32 }}
      className={['relative overflow-hidden bg-linen', frameClassName].join(' ')}
    >
      {placeholderUrl ? (
        <img
          src={cloudinaryUrl(placeholderUrl, { width: 800 })}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          draggable={false}
        />
      ) : null}
      <div
        ref={scrollerRef}
        className={[
          'absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden',
          'overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          '[-webkit-overflow-scrolling:touch]',
        ].join(' ')}
      >
        {images.map((image, index) => (
          <div
            key={image.id || `${image.url}-${index}`}
            className={['relative h-full w-full min-w-full shrink-0 snap-center snap-always', onOpen ? 'cursor-zoom-in' : ''].join(' ')}
            onClick={onOpen ? () => onOpen(index) : undefined}
          >
            <ShopImage
              src={cloudinaryUrl(image.url, { width: 1600 })}
              srcSet={cloudinarySrcSet(image.url, [800, 1200, 1600, 2000])}
              sizes="(min-width: 1280px) 640px, (min-width: 1024px) 50vw, 100vw"
              alt={index === activeIndex ? alt : ''}
              draggable={false}
              fetchPriority={index === 0 ? 'high' : 'auto'}
              decoding="async"
              loading={index === 0 ? 'eager' : 'lazy'}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
        ))}
      </div>
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(activeIndex)}
          className="absolute right-2 bottom-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-paper/90 text-ink shadow-card backdrop-blur-sm transition active:scale-90 sm:right-3 sm:bottom-3"
          aria-label="Xem ảnh lớn, phóng to"
        >
          <MaterialIcon name="zoom_in" className="text-[22px]" />
        </button>
      ) : null}
    </motion.div>
  )
}

export default ProductImagePager
