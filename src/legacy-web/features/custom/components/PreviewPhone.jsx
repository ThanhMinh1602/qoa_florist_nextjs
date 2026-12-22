import { useEffect, useRef, useState } from 'react'
import MaterialIcon from '../../../components/common/MaterialIcon'
import { getEffectById } from '../../../constants/effects'
import TopicGreetingScreen from '../../greeting/TopicGreetingScreen'

/** Chỉ dựng WebGL khi khung đang trong màn hình và tab đang hiện. */
function useLiveWhenVisible(ref) {
  const [inView, setInView] = useState(false)
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden)

  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return undefined
    }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.15 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])

  useEffect(() => {
    const onChange = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  return inView && !hidden
}

/**
 * Màn xem trước (chế độ preview của stage). `paused` (đang mở toàn màn hình) hoặc ra khỏi
 * màn hình → gỡ hẳn canvas, chỉ còn ảnh nền gradient: lúc nào cũng tối đa MỘT WebGL.
 * bezel=false: lấp đầy khung cha (điện thoại thật).
 */
function PreviewPhone({ previewProps, paused = false, bezel = true, replayKey = 0, onOpenFullscreen }) {
  const screenRef = useRef(null)
  const live = useLiveWhenVisible(screenRef) && !paused
  const effect = getEffectById(previewProps.effectId)

  const screen = (
    <div
      ref={screenRef}
      className="qc-phone__screen"
      style={{ '--thumb': effect?.thumb }}
    >
      {live ? (
        <TopicGreetingScreen key={`${previewProps.effectId}-${replayKey}`} {...previewProps} preview autoStart />
      ) : (
        <div className="qc-phone__poster" aria-hidden>
          <MaterialIcon name={effect?.icon || 'auto_awesome'} className="qc-phone__poster-icon" />
        </div>
      )}
      {onOpenFullscreen ? (
        <button type="button" className="qc-phone__expand" onClick={onOpenFullscreen}>
          <MaterialIcon name="fullscreen" className="text-lg" />
          Xem toàn màn hình
        </button>
      ) : null}
    </div>
  )

  if (!bezel) return <div className="qc-phone qc-phone--bare">{screen}</div>

  return (
    <div className="qc-phone">
      <span className="qc-phone__notch" aria-hidden />
      {screen}
    </div>
  )
}

export default PreviewPhone
