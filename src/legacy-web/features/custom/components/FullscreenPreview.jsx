import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { useFocusTrap } from '../../../components/ui'
import { getEffectById } from '../../../constants/effects'
import { getOccasionById } from '../../../constants/occasions'
import { useScrollLock } from '../../../hooks/useScrollLock'
import TopicGreetingScreen from '../../greeting/TopicGreetingScreen'

const SWIPE_MIN_PX = 60

/**
 * Xem thử toàn màn hình: đúng thiệp người nhận sẽ thấy (màn mở thiệp, âm thanh, thẻ lời chúc)
 * với tên/lời chúc khách vừa gõ. Portal ra body — tránh tổ tiên có transform làm lệch position: fixed.
 * Không dùng animation transform ở lớp ngoài vì BirthdayScreen dùng position: fixed.
 */
function FullscreenPreview({ previewProps, onClose, onStep }) {
  const rootRef = useRef(null)
  const touchRef = useRef(null)
  const occasion = getOccasionById(previewProps.topicId)
  const effect = getEffectById(previewProps.effectId)
  const list = occasion?.effects ?? []
  const index = list.indexOf(previewProps.effectId)
  const canStep = list.length > 1

  useScrollLock(true)
  useFocusTrap(rootRef, true, { initialFocus: '.qc-full__close' })

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose()
      else if (canStep && event.key === 'ArrowRight') onStep(1)
      else if (canStep && event.key === 'ArrowLeft') onStep(-1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, onStep, canStep])

  function onTouchStart(event) {
    const touch = event.touches[0]
    touchRef.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY, t: Date.now() } : null
  }

  function onTouchEnd(event) {
    const start = touchRef.current
    touchRef.current = null
    if (!start || !canStep) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    // Vuốt ngang nhanh, rõ ràng — tránh nhầm với kéo xoay cảnh / cuộn thẻ lời chúc.
    if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - start.t < 700) {
      onStep(dx < 0 ? 1 : -1)
    }
  }

  return createPortal(
    <div
      ref={rootRef}
      className="qc-full"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem thử toàn màn hình: ${effect?.name ?? ''}`}
      tabIndex={-1}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <TopicGreetingScreen key={previewProps.effectId} {...previewProps} />

      <button type="button" className="qc-full__close" onClick={onClose} aria-label="Đóng xem thử">
        <MaterialIcon name="close" className="text-xl" />
      </button>

      <p className="qc-full__caption" aria-live="polite">
        <span>{effect?.name}</span>
        {canStep ? <span className="qc-full__count">{index + 1}/{list.length}</span> : null}
      </p>

      {canStep ? (
        <>
          <button type="button" className="qc-full__nav qc-full__nav--prev" onClick={() => onStep(-1)} aria-label="Hiệu ứng trước">
            <MaterialIcon name="chevron_left" className="text-2xl" />
          </button>
          <button type="button" className="qc-full__nav qc-full__nav--next" onClick={() => onStep(1)} aria-label="Hiệu ứng tiếp theo">
            <MaterialIcon name="chevron_right" className="text-2xl" />
          </button>
        </>
      ) : null}
    </div>,
    document.body,
  )
}

export default FullscreenPreview
