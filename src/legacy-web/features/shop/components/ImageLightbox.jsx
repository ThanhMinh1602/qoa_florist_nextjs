import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import MaterialIcon from '../../../components/common/MaterialIcon'
import ShopImage from '../../../components/common/ShopImage'
import { useScrollLock } from '../../../hooks/useScrollLock'
import { overlayFade } from '../../../lib/motion'
import { cloudinarySrcSet, cloudinaryUrl } from '../../../utils/cloudinaryUrl'

const MAX_SCALE = 4
const SWIPE_PX = 56
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/**
 * Xem ảnh toàn màn hình. Cảm ứng: chụm 2 ngón để phóng, chạm đúp phóng/thu, kéo khi đã phóng, vuốt ngang để đổi ảnh.
 * Chuột: lăn để phóng, nhấp đúp, kéo để di chuyển, phím ← → Esc.
 */
function ImageLightbox({ open, images = [], index = 0, onIndexChange, onClose, alt = '' }) {
  useScrollLock(open)
  const stageRef = useRef(null)
  const pointers = useRef(new Map())
  const gesture = useRef({ startDist: 0, startScale: 1, startX: 0, startY: 0, originTx: 0, originTy: 0, moved: false, t: 0 })
  const lastTap = useRef(0)
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  const [dragX, setDragX] = useState(0)
  const [interacting, setInteracting] = useState(false)
  const count = images.length

  const resetView = useCallback(() => {
    setView({ scale: 1, x: 0, y: 0 })
    setDragX(0)
  }, [])

  useEffect(() => {
    resetView()
  }, [index, open, resetView])

  const go = useCallback(
    (direction) => {
      if (count < 2) return
      onIndexChange?.((index + direction + count) % count)
    },
    [count, index, onIndexChange],
  )

  useEffect(() => {
    if (!open) return undefined
    function onKey(event) {
      if (event.key === 'Escape') onClose?.()
      if (event.key === 'ArrowRight') go(1)
      if (event.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, go, onClose])

  const limitPan = useCallback((scale, x, y) => {
    const box = stageRef.current?.getBoundingClientRect()
    if (!box || scale <= 1) return { x: 0, y: 0 }
    const maxX = (box.width * (scale - 1)) / 2
    const maxY = (box.height * (scale - 1)) / 2
    return { x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) }
  }, [])

  const zoomTo = useCallback(
    (nextScale) => {
      setView((current) => {
        const scale = clamp(nextScale, 1, MAX_SCALE)
        return { scale, ...limitPan(scale, current.x, current.y) }
      })
    },
    [limitPan],
  )

  function distance() {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  function onPointerDown(event) {
    if (event.target.closest('[data-lightbox-ui]')) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const g = gesture.current
    setInteracting(true)
    if (pointers.current.size === 2) {
      g.startDist = distance() || 1
      g.startScale = view.scale
      g.moved = true
    } else {
      g.startX = event.clientX
      g.startY = event.clientY
      g.originTx = view.x
      g.originTy = view.y
      g.moved = false
      g.t = Date.now()
    }
  }

  function onPointerMove(event) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const g = gesture.current
    if (pointers.current.size >= 2) {
      const scale = clamp((g.startScale * distance()) / g.startDist, 1, MAX_SCALE)
      setView((current) => ({ scale, ...limitPan(scale, current.x, current.y) }))
      return
    }
    const dx = event.clientX - g.startX
    const dy = event.clientY - g.startY
    if (Math.hypot(dx, dy) > 6) g.moved = true
    if (view.scale > 1) {
      setView((current) => ({ ...current, ...limitPan(current.scale, g.originTx + dx, g.originTy + dy) }))
    } else if (Math.abs(dx) > Math.abs(dy)) {
      setDragX(dx)
    }
  }

  function onPointerUp(event) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.delete(event.pointerId)
    const g = gesture.current
    if (pointers.current.size > 0) return
    setInteracting(false)
    const dx = event.clientX - g.startX
    const dy = event.clientY - g.startY

    if (!g.moved && Date.now() - g.t < 300) {
      const now = Date.now()
      if (now - lastTap.current < 300) {
        lastTap.current = 0
        view.scale > 1 ? resetView() : zoomTo(2.5)
      } else {
        lastTap.current = now
      }
      return
    }
    if (view.scale <= 1.02) {
      setView({ scale: 1, x: 0, y: 0 })
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.2) go(dx < 0 ? 1 : -1)
      setDragX(0)
    }
  }

  function onWheel(event) {
    zoomTo(view.scale * (event.deltaY < 0 ? 1.15 : 1 / 1.15))
  }

  if (typeof document === 'undefined') return null
  const image = images[index]

  return createPortal(
    <AnimatePresence>
      {open && image ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh lớn"
          className="fixed inset-0 z-[110] flex flex-col bg-[#150d09]/95 text-white backdrop-blur-sm"
          {...overlayFade}
        >
          <div
            data-lightbox-ui
            className="relative z-10 flex items-center justify-between gap-3 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-5"
          >
            <p className="rounded-full bg-white/10 px-3 py-1.5 text-sm tabular-nums">
              {index + 1} / {count}
            </p>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => zoomTo(view.scale - 0.75)} disabled={view.scale <= 1} className="hidden h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30 sm:flex" aria-label="Thu nhỏ">
                <MaterialIcon name="remove" className="text-[22px]" />
              </button>
              <button type="button" onClick={() => zoomTo(view.scale + 0.75)} disabled={view.scale >= MAX_SCALE} className="hidden h-11 w-11 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30 sm:flex" aria-label="Phóng to">
                <MaterialIcon name="add" className="text-[22px]" />
              </button>
              <button type="button" onClick={onClose} autoFocus className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Đóng">
                <MaterialIcon name="close" className="text-[24px]" />
              </button>
            </div>
          </div>

          <div
            ref={stageRef}
            className="relative min-h-0 flex-1 touch-none select-none overflow-hidden"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onWheel={onWheel}
            style={{ cursor: view.scale > 1 ? 'grab' : 'zoom-in' }}
          >
            <div
              className="absolute inset-0 flex items-center justify-center p-2 sm:p-6"
              style={{
                transform: `translate3d(${view.x + dragX}px, ${view.y}px, 0) scale(${view.scale})`,
                transition: interacting ? 'none' : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <ShopImage
                key={image.url}
                src={cloudinaryUrl(image.url, { width: 1800 })}
                srcSet={cloudinarySrcSet(image.url, [900, 1400, 1800, 2400])}
                sizes="100vw"
                alt={alt}
                draggable={false}
                className="max-h-full max-w-full object-contain"
              />
            </div>

            {count > 1 ? (
              <>
                <button data-lightbox-ui type="button" onClick={() => go(-1)} className="absolute top-1/2 left-3 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex" aria-label="Ảnh trước">
                  <MaterialIcon name="chevron_left" className="text-[28px]" />
                </button>
                <button data-lightbox-ui type="button" onClick={() => go(1)} className="absolute top-1/2 right-3 hidden h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex" aria-label="Ảnh sau">
                  <MaterialIcon name="chevron_right" className="text-[28px]" />
                </button>
              </>
            ) : null}
          </div>

          {count > 1 ? (
            <ul data-lightbox-ui className="relative z-10 flex justify-center gap-2 overflow-x-auto px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {images.map((item, i) => (
                <li key={item.id || item.url} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onIndexChange?.(i)}
                    aria-label={`Ảnh ${i + 1}`}
                    aria-current={i === index}
                    className={['relative block h-14 w-11 overflow-hidden rounded-md border-2 transition sm:h-16 sm:w-12', i === index ? 'border-white' : 'border-transparent opacity-55'].join(' ')}
                  >
                    <img src={cloudinaryUrl(item.url, { width: 160 })} alt="" className="h-full w-full object-cover" draggable={false} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pb-[max(0.75rem,env(safe-area-inset-bottom))]" />
          )}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

export default ImageLightbox
